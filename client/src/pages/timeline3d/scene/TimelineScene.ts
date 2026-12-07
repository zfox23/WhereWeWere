/**
 * The 3D timeline scene: renderer, camera, the curved track built a day at
 * a time, input (wheel, drag, pinch) and picking.
 *
 * Floating origin: the camera always sits near z = 0. Each day's geometry
 * is built relative to that day's midnight and its group is moved every
 * frame to where that midnight is relative to the camera's moment, so
 * vertex numbers stay small however far back you scroll.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  clampZoom,
  nextLocalDay,
  startOfLocalDay,
  DAY_MS,
  DEFAULT_UNITS_PER_HOUR,
  HOUR_MS,
  NEAR_UNITS,
  nearHours,
} from '../timeScale';
import { centreAt, LANE_WIDTH, pointOnTrack, setTrackEnergy, trackFrame, trackWidth } from '../track';
import { emptyLayout, LaneLayout } from '../laneLayout';
import type { EnergyFn } from '../energy';
import {
  grabDeltaMs,
  stickDeltaMs,
  XR_CHEST_HEIGHT,
  XR_FOG_FAR_M,
  XR_FOG_NEAR_M,
  XR_READING_SPOT_M,
  xrRangeMs,
  xrScale,
  type XRMode,
} from '../xr';
import { msPerPixel, TimeScroller } from '../scrollPhysics';
import { crossbarGeometry, stripGeometry } from './geometry';
import { futurePathSpec, futureStripGeometry } from './futurePaths';
import { cssToColor, disposeLabel, LABEL_LAYER, makeLabel } from './labels';
import { QualityGovernor } from './quality';
import { framedWidthTarget, stepFramedWidth } from './framing';
import { PhotoCloud, type CloudPhoto } from './photoCloud';
import { chooseLabels, LABEL_CLASS, spriteRect, type LabelCandidate } from './declutter';
import { ItemLayer, type ItemLayerContext } from './itemLayer';
import type { TrackItem } from '../items';
import type { SceneExtras } from './extras';

export interface LaneSpec {
  id: string;
  /** CSS color of the lane. */
  color: string;
  title: string;
  /** No lane surface: only what's drawn on it (the heart rate line), in a thin slot. */
  bare?: boolean;
}

export interface PickResult {
  keys: string[];
  /** Screen position (CSS pixels, relative to the canvas) of the pick. */
  x: number;
  y: number;
}

export interface SceneOptions {
  reducedMotion?: boolean;
  /** Where to open: the camera's moment (default: just before now). */
  initialTime?: number;
  /** Zoom to open at, in units per hour (default: about a day near the camera). */
  initialZoom?: number;
  /** A check-in (or cluster) was clicked or tapped; null for empty space. */
  onPick?: (pick: PickResult | null) => void;
  /** The camera's moment, reported a few times a second while it moves. */
  onCameraTime?: (ms: number) => void;
  /** The zoom changed (units per hour). */
  onZoom?: (unitsPerHour: number) => void;
  /** Image URL for a photo (Immich thumbnail or preview), for the photo cloud. */
  photoUrl?: (id: string, size: 'thumbnail' | 'preview') => string;
  /** A headset session started (its mode) or ended (null). */
  onXRChange?: (mode: XRMode | null) => void;
}

const BACKGROUND = 0x05060f;
const VERTICAL_FOV = 55;
/** How far ahead (in time) the camera may see at most, so chunk counts stay bounded. */
const MAX_AHEAD_MS = 21 * DAY_MS;
/** Drawing order of the future paths' fills and edges (see buildFuture). */
const FUTURE_FILL_ORDER = 10;
const FUTURE_EDGE_ORDER = 20;
/** How bright a tinted lane's surface is, as a share of its colour (plain lanes use 0.16). */
const TINT_FILL = 0.22;
/** Where album covers stand upright: a third of the way up the screen (normalised device coordinates). */
const READING_SPOT_NDC = new THREE.Vector2(0, -1 / 3);
/** Width of the heart rate line's future thread. */
const HEART_THREAD_WIDTH = 0.14;
/** Width of the bright line along each lane edge. */
const EDGE = 0.035;
/** Hours between hour ticks. */
const TICK_HOURS = 3;
/** Hours whose tick gets a label. */
const LABELLED_HOURS = new Set([6, 12, 18]);
/** How quickly labels fade in and out (per second). */
const LABEL_FADE_RATE = 10;

/**
 * Draws only the text layer on top of what's already rendered (after the
 * bloom, so text doesn't glow), depth-tested against the scene.
 */
class LabelPass extends RenderPass {
  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    super(scene, camera);
    this.clear = false;
    this.needsSwap = false;
  }

  render(...args: Parameters<RenderPass['render']>) {
    const camera = this.camera;
    const scene = this.scene;
    const layers = camera.layers.mask;
    const background = scene.background;
    camera.layers.set(LABEL_LAYER);
    scene.background = null;
    super.render(...args);
    camera.layers.mask = layers;
    scene.background = background;
  }
}


const HOUR_FORMAT = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });

interface Chunk {
  start: number;
  end: number;
  /** Track: lanes, day line, hour ticks. Rebuilt on lane or zoom changes. */
  track: THREE.Group;
  /** Check-ins and extras. Rebuilt when the items change. */
  items: THREE.Group;
  /** Zoom the track and items were built at (they stretch until rebuilt). */
  trackUnitsPerHour: number;
  itemsUnitsPerHour: number;
  trackVersion: number;
  itemsVersion: number;
  hourLabels: { sprite: THREE.Sprite; at: number }[];
  geometries: THREE.BufferGeometry[];
  sprites: THREE.Sprite[];
}

export class TimelineScene {
  private host: HTMLElement;
  private opts: SceneOptions;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private scroller: TimeScroller;
  private quality: QualityGovernor;
  private unitsPerHour = DEFAULT_UNITS_PER_HOUR;
  private lanes: LaneSpec[] = [];
  private laneColors = new Map<string, THREE.Color>();
  private chunks = new Map<number, Chunk>();
  private trackVersion = 0;
  private itemsVersion = 0;
  private zoomRebuildAt = 0;
  private items: ItemLayer;
  private extras: SceneExtras | null = null;
  private nowGroup = new THREE.Group();
  private nowBuiltAt = 0;
  private nowGeometries: THREE.BufferGeometry[] = [];
  private nowLabel: THREE.Sprite | null = null;
  private materials: Record<string, THREE.Material> = {};
  private laneMaterials = new Map<string, { fill: THREE.MeshBasicMaterial; edge: THREE.MeshBasicMaterial }>();
  /** Everything on the track. Identity on the page; placed and scaled around you in a headset. */
  private world = new THREE.Group();
  private photoCloud: PhotoCloud;
  private xrMode: XRMode | null = null;
  /** Metres per world unit in a headset. */
  private xrMetresPerUnit = 1;
  /** Grips holding the track, with the z they were at last frame. */
  private grabs = new Map<THREE.Object3D, number>();
  private xrGrips: THREE.Group[] = [];
  private lastFrame = 0;
  private lastReported = 0;
  private reportedTime = Number.NaN;
  private resizeObserver: ResizeObserver;
  private width = 1;
  /** Track width the camera frames (smoothed, see framing.ts); 0 until the first frame. */
  private framedWidth = 0;
  private height = 1;
  private disposed = false;
  // Input state.
  private pointers = new Map<number, { x: number; y: number; startX: number; startY: number; at: number }>();
  private pinchDistance = 0;
  private raycaster = new THREE.Raycaster();
  private scratch = new THREE.Vector3();
  private spotRay = new THREE.Raycaster();
  /** Fade state by label identity, so a label rebuilt with its day keeps its opacity. */
  private labelFade = new Map<string, { alpha: number; shown: boolean }>();
  private layout: LaneLayout = emptyLayout(0, DEFAULT_UNITS_PER_HOUR);
  /** Lane colour over time for tinted lanes (e.g. mood), by lane id. */
  private tints = new Map<string, (t: number) => THREE.Color | null>();

  constructor(host: HTMLElement, opts: SceneOptions = {}) {
    this.host = host;
    this.opts = opts;
    const now = Date.now();
    if (opts.initialZoom !== undefined) this.unitsPerHour = clampZoom(opts.initialZoom);
    const start = opts.initialTime ?? now - nearHours(this.unitsPerHour) * HOUR_MS * 0.55;
    this.scroller = new TimeScroller(start, HOUR_MS / 2, {
      reducedMotion: opts.reducedMotion,
    });
    // Never open past the present.
    this.scroller.goTo(start, now);
    this.scroller.current = this.scroller.target;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(BACKGROUND);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(VERTICAL_FOV, 1, 0.1, 400);
    this.scene.background = new THREE.Color(BACKGROUND);
    this.scene.fog = new THREE.Fog(BACKGROUND, 40, 200);
    this.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x10121f, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-3, 8, 4);
    this.camera.add(key);
    this.scene.add(this.camera);
    this.scene.add(this.world);
    this.world.add(this.nowGroup);
    this.photoCloud = new PhotoCloud(opts.photoUrl ?? ((id, size) => `/api/v1/immich/thumbnail/${id}?size=${size}`));
    this.world.add(this.photoCloud.group);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // A soft glow on the brightest things only (lane edges, the now line).
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.3, 0.5);
    // Picture cards are drawn on the text layer; they must still be clickable.
    this.raycaster.layers.enableAll();
    this.composer.addPass(this.bloom);
    this.composer.addPass(new LabelPass(this.scene, this.camera));
    this.composer.addPass(new OutputPass());

    this.quality = new QualityGovernor((level) => this.applyQuality(level));
    this.applyQuality(this.quality.level);

    this.items = new ItemLayer();

    this.materials.dayLine = new THREE.MeshBasicMaterial({ color: 0xdbe4ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    this.materials.tick = new THREE.MeshBasicMaterial({ color: 0x8b93b8, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    this.materials.now = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    // Future paths: colour and fade come from the vertices.
    const future = { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide } as const;
    this.materials.futureFill = new THREE.MeshBasicMaterial({ ...future, opacity: 0.9 });
    this.materials.futureLine = new THREE.MeshBasicMaterial(future);
    // Tinted lanes: colour from the vertices.
    this.materials.tintFill = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    this.materials.tintEdge = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
    this.attachInput();
    this.renderer.xr.enabled = true;
    this.setUpXRInput();
    // The renderer's animation loop (needed for headsets; plain frames otherwise).
    this.renderer.setAnimationLoop(this.frame);
  }

  // ---------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------

  setLanes(lanes: LaneSpec[]) {
    this.lanes = lanes;
    this.laneColors = new Map(lanes.map((l) => [l.id, cssToColor(l.color)]));
    for (const m of this.laneMaterials.values()) {
      m.fill.dispose();
      m.edge.dispose();
    }
    this.laneMaterials.clear();
    for (const [id, color] of this.laneColors) {
      this.laneMaterials.set(id, {
        fill: new THREE.MeshBasicMaterial({
          color: color.clone().multiplyScalar(0.16),
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        }),
        edge: new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.9), side: THREE.DoubleSide }),
      });
    }
    this.items.setLaneColors(this.laneColors);
    this.relayout();
    this.resize();
  }

  setItems(items: TrackItem[]) {
    this.items.setItems(items);
    this.relayout();
  }

  /** Heart rate, photos and weather: anything drawn per day beyond check-ins. */
  setExtras(extras: SceneExtras | null) {
    this.extras = extras;
    this.relayout();
  }

  /** Photos for the cloud around the track (all loaded ones; it samples them). */
  setPhotos(photos: CloudPhoto[]) {
    this.photoCloud.setPhotos(photos);
  }

  /** Show or hide the photo cloud. */
  setPhotosVisible(visible: boolean) {
    this.photoCloud.visible = visible;
  }

  /** Something the extras depend on changed (e.g. new heart rate data). */
  refreshExtras() {
    this.relayout();
  }

  /**
   * Work out lane widths again (lanes swell around their check-ins) and
   * rebuild everything that sits on the lanes.
   */
  private relayout() {
    const ids = this.lanes.map((l) => l.id);
    const busy = this.items.busyIntervals(ids, Date.now());
    ids.forEach((id, i) => {
      const extra = this.extras?.laneIntervals?.(id);
      if (extra) busy[i].push(...extra);
    });
    // A bare lane stays a thin slot (its line is drawn, not a surface).
    this.lanes.forEach((lane, i) => {
      if (lane.bare) busy[i] = [];
    });
    this.layout = new LaneLayout(busy, this.unitsPerHour);
    this.tints = new Map();
    for (const id of ids) {
      const tint = this.items.tintFor(id);
      if (tint) this.tints.set(id, tint);
    }
    this.trackVersion++;
    this.itemsVersion++;
    this.nowBuiltAt = 0;
  }

  /** How energetic each day was: shapes the track's turns and hills. */
  setEnergy(fn: EnergyFn | null) {
    setTrackEnergy(fn);
    this.trackVersion++;
    this.itemsVersion++;
    this.nowBuiltAt = 0;
  }

  get cameraTime(): number {
    return this.scroller.current;
  }

  get zoom(): number {
    return this.unitsPerHour;
  }

  /** Time ahead of and behind the camera that is on screen. */
  visibleRange(): { aheadMs: number; behindMs: number } {
    // In a headset the past runs behind you too.
    return { aheadMs: this.aheadMs(), behindMs: this.xrMode ? this.aheadMs() : DAY_MS };
  }

  zoomBy(factor: number) {
    this.setZoom(this.unitsPerHour * factor);
  }

  setZoom(unitsPerHour: number) {
    const next = clampZoom(unitsPerHour);
    if (next === this.unitsPerHour) return;
    this.unitsPerHour = next;
    // Rebuild once the gesture settles; until then days are stretched.
    this.zoomRebuildAt = performance.now() + 180;
    this.updateFog();
    this.opts.onZoom?.(next);
  }

  goNow() {
    const now = Date.now();
    this.scroller.goTo(now - nearHours(this.unitsPerHour) * HOUR_MS * 0.55, now);
  }

  /** Move by a fraction of the near stretch: positive goes back in time (like scrolling down). */
  scrollBy(fraction: number) {
    this.scroller.wheel(fraction * this.height, this.msPerPixel(), Date.now());
  }

  goTo(ms: number) {
    this.scroller.goTo(ms, Date.now());
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    void this.renderer.xr.getSession()?.end().catch(() => {});
    setTrackEnergy(null);
    this.resizeObserver.disconnect();
    this.detachInput();
    for (const chunk of this.chunks.values()) this.disposeChunk(chunk);
    this.chunks.clear();
    this.clearNow();
    this.items.dispose();
    this.photoCloud.disposeAll();
    for (const m of Object.values(this.materials)) m.dispose();
    for (const m of this.laneMaterials.values()) {
      m.fill.dispose();
      m.edge.dispose();
    }
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------

  private resize() {
    // A headset sets its own size while presenting.
    if (this.renderer.xr.isPresenting) return;
    const rect = this.host.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = `${this.width}px`;
    this.renderer.domElement.style.height = `${this.height}px`;
    this.composer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.updateFog();
  }

  /**
   * How far ahead of the camera's moment (world units along the track) the
   * point a third of the way up the screen lands: where album covers stand
   * fully upright. Found by casting a ray from the screen onto the track's
   * level near the camera.
   */
  private readingSpotAhead(camTime: number): number {
    this.camera.updateMatrixWorld();
    this.spotRay.setFromCamera(READING_SPOT_NDC, this.camera);
    const level = trackFrame(camTime, camTime, this.unitsPerHour).pos.y;
    const ray = this.spotRay.ray;
    if (Math.abs(ray.direction.y) < 1e-6) return 4;
    const k = (level - ray.origin.y) / ray.direction.y;
    if (!(k > 0)) return 4;
    return -(ray.origin.z + ray.direction.z * k);
  }

  /** Text size multiplier: bigger when the camera sits further back. */
  private labelScale(): number {
    return Math.max(1, this.fitDistance() / 8.5);
  }

  /** Every lane at full width, plus margin: the most the camera ever frames. */
  private fullWidth(): number {
    return trackWidth(this.lanes.length) + 1.4;
  }

  private applyQuality(level: { pixelRatio: number; bloom: boolean }) {
    const ratio = Math.min(window.devicePixelRatio || 1, level.pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);
    this.bloom.enabled = level.bloom;
    if (this.width > 1) this.resize();
  }

  /** Distance from the camera to the near point that fits the framed width across the screen. */
  private fitDistance(): number {
    const width = this.framedWidth > 0 ? this.framedWidth : this.fullWidth();
    const vfov = THREE.MathUtils.degToRad(VERTICAL_FOV);
    const hHalf = Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    return Math.max(6, (width / 2 / Math.tan(hHalf)) * 1.05);
  }

  private aheadMs(): number {
    if (this.xrMode) return Math.min(MAX_AHEAD_MS, xrRangeMs(this.xrMetresPerUnit, this.unitsPerHour));
    const fog = this.scene.fog as THREE.Fog;
    return Math.min(MAX_AHEAD_MS, (fog.far / this.unitsPerHour) * HOUR_MS);
  }

  private updateFog() {
    if (this.xrMode) return;
    const fog = this.scene.fog as THREE.Fog;
    const d = this.fitDistance();
    fog.near = d + NEAR_UNITS * 0.6;
    fog.far = d + NEAR_UNITS * 3.2;
    this.camera.far = fog.far + 20;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------------
  // Frame loop
  // ---------------------------------------------------------------------

  private frame = (t: number) => {
    if (this.disposed) return;
    if (this.xrMode) {
      this.xrFrame(t);
      return;
    }
    const dt = this.lastFrame ? Math.min(0.1, (t - this.lastFrame) / 1000) : 1 / 60;
    this.lastFrame = t;
    const now = Date.now();
    this.scroller.step(dt, now);
    const camTime = this.scroller.current;

    if (this.zoomRebuildAt && t >= this.zoomRebuildAt) {
      this.zoomRebuildAt = 0;
      // Lane widths hold and ease over track lengths, so they depend on zoom.
      this.relayout();
    }

    this.framedWidth = stepFramedWidth(
      this.framedWidth,
      framedWidthTarget(this.layout, camTime, this.unitsPerHour, this.fullWidth()),
      dt,
    );
    this.updateFog();
    this.placeCamera(camTime);
    this.updateChunks(camTime, now);
    this.updateNow(camTime, now);
    this.items.updateLabels(camTime, this.unitsPerHour, this.layerContext());
    this.items.updateRecords(camTime, this.unitsPerHour, this.readingSpotAhead(camTime));
    this.camera.updateMatrixWorld();
    this.photoCloud.update(camTime, this.unitsPerHour, this.aheadMs(), (2 / this.unitsPerHour) * HOUR_MS, this.layout, this.camera);
    this.declutter(dt);

    if (t - this.lastReported > 200 && this.reportedTime !== camTime) {
      this.lastReported = t;
      this.reportedTime = camTime;
      this.opts.onCameraTime?.(camTime);
    }

    this.composer.render(dt);
    this.quality.sample(dt);
  };

  private placeCamera(camTime: number) {
    const U = this.unitsPerHour;
    const d = this.fitDistance();
    const back = d * 0.62;
    const height = d * 0.5;
    const behind = trackFrame(camTime - (back / U) * HOUR_MS, camTime, U);
    const pos = pointOnTrack(behind, 0, height);
    const ahead = trackFrame(camTime + ((d * 0.55) / U) * HOUR_MS, camTime, U);
    this.camera.position.set(pos.x, pos.y, pos.z);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(ahead.pos.x, ahead.pos.y, ahead.pos.z);
  }

  /**
   * Show only labels that don't overlap a more important one on screen
   * (see declutter.ts), fading them in and out.
   */
  private declutter(dt: number) {
    this.camera.updateMatrixWorld();
    this.scene.updateMatrixWorld();
    const sprites: THREE.Sprite[] = [];
    if (this.nowLabel) sprites.push(this.nowLabel);
    for (const chunk of this.chunks.values()) sprites.push(...chunk.sprites);
    sprites.push(...this.items.labelSprites());
    // Text keeps a readable size as the camera moves in and out: sprites
    // are built at scale 1 and resized here.
    const textScale = this.labelScale();
    for (const sprite of sprites) {
      const base = sprite.userData.baseScale as { x: number; y: number } | undefined;
      if (!base) sprite.userData.baseScale = { x: sprite.scale.x, y: sprite.scale.y };
      const b = sprite.userData.baseScale as { x: number; y: number };
      sprite.scale.set(b.x * textScale, b.y * textScale, 1);
    }

    const candidates: LabelCandidate[] = [];
    sprites.forEach((sprite, id) => {
      if (sprite.userData.inRange === false) return;
      const placed = spriteRect(sprite, this.camera, this.width, this.height, this.scratch);
      if (!placed) return;
      candidates.push({
        id,
        cls: sprite.userData.labelClass ?? LABEL_CLASS.item,
        depth: placed.depth,
        rect: placed.rect,
        shown: this.labelFade.get(sprite.userData.labelKey ?? sprite.uuid)?.shown ?? false,
      });
    });
    const chosen = chooseLabels(candidates);
    const k = this.scroller.reducedMotion ? 1 : Math.min(1, dt * LABEL_FADE_RATE);
    const seen = new Map<string, { alpha: number; shown: boolean }>();
    sprites.forEach((sprite, id) => {
      const key: string = sprite.userData.labelKey ?? sprite.uuid;
      const show = chosen.has(id);
      const alpha = this.labelFade.get(key)?.alpha ?? 0;
      const next = alpha + ((show ? 1 : 0) - alpha) * k;
      seen.set(key, { alpha: next, shown: show });
      sprite.material.opacity = next;
      sprite.visible = next > 0.02;
    });
    this.labelFade = seen;
  }

  private layerContext(): ItemLayerContext {
    return {
      lanes: this.lanes,
      laneIndex: (id: string) => this.lanes.findIndex((l) => l.id === id),
      unitsPerHour: this.unitsPerHour,
      extras: this.extras,
      layout: this.layout,
    };
  }

  private updateChunks(camTime: number, now: number) {
    const from = startOfLocalDay(camTime - (this.xrMode ? this.aheadMs() : DAY_MS));
    const to = Math.min(camTime + this.aheadMs(), nextLocalDay(startOfLocalDay(now)));
    const wanted = new Set<number>();
    for (let day = from; day < to; day = nextLocalDay(day)) wanted.add(day);

    for (const [start, chunk] of this.chunks) {
      if (!wanted.has(start)) {
        this.disposeChunk(chunk);
        this.chunks.delete(start);
      }
    }

    // Build a few days per frame at most, nearest first, so scrolling fast
    // or zooming never stalls a frame for long.
    let budget = 3;
    const ordered = [...wanted].sort((a, b) => Math.abs(a - camTime) - Math.abs(b - camTime));
    for (const start of ordered) {
      let chunk = this.chunks.get(start);
      if (!chunk) {
        if (budget <= 0) continue;
        budget--;
        chunk = this.createChunk(start);
        this.chunks.set(start, chunk);
      }
      if (chunk.trackVersion !== this.trackVersion && !this.zoomRebuildAt && budget > 0) {
        budget--;
        this.buildTrack(chunk);
      }
      if (chunk.itemsVersion !== this.itemsVersion && !this.zoomRebuildAt && budget > 0) {
        budget--;
        this.buildItems(chunk, now);
      }
      if (this.items.needsTick(chunk.items, now)) this.buildItems(chunk, now);
    }

    const U = this.unitsPerHour;
    for (const chunk of this.chunks.values()) {
      const z = -((chunk.start - camTime) / HOUR_MS) * U;
      chunk.track.position.z = z;
      chunk.track.scale.z = U / chunk.trackUnitsPerHour;
      chunk.items.position.z = z;
      chunk.items.scale.z = U / chunk.itemsUnitsPerHour;
      // Hour labels only close to the camera.
      for (const { sprite, at } of chunk.hourLabels) {
        const ahead = ((at - camTime) / HOUR_MS) * U;
        sprite.userData.inRange = this.xrMode ? Math.abs(ahead) < NEAR_UNITS * 0.9 : ahead > -4 && ahead < NEAR_UNITS * 0.9;
      }
    }
  }

  private createChunk(start: number): Chunk {
    const chunk: Chunk = {
      start,
      end: nextLocalDay(start),
      track: new THREE.Group(),
      items: new THREE.Group(),
      trackUnitsPerHour: this.unitsPerHour,
      itemsUnitsPerHour: this.unitsPerHour,
      trackVersion: -1,
      itemsVersion: -1,
      hourLabels: [],
      geometries: [],
      sprites: [],
    };
    this.world.add(chunk.track, chunk.items);
    this.buildTrack(chunk);
    return chunk;
  }

  private clearTrack(chunk: Chunk) {
    chunk.track.clear();
    for (const g of chunk.geometries) g.dispose();
    for (const s of chunk.sprites) disposeLabel(s);
    chunk.geometries = [];
    chunk.sprites = [];
    chunk.hourLabels = [];
  }

  private buildTrack(chunk: Chunk) {
    this.clearTrack(chunk);
    const U = this.unitsPerHour;
    chunk.trackUnitsPerHour = U;
    chunk.trackVersion = this.trackVersion;
    const layout = this.layout;
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      chunk.geometries.push(g);
      chunk.track.add(new THREE.Mesh(g, m));
    };
    // Lanes stop at Now; past it they become the future paths (see updateNow).
    const laneEnd = Math.min(chunk.end, this.nowBuiltAt || Date.now());

    this.lanes.forEach((lane, i) => {
      const mats = this.laneMaterials.get(lane.id);
      if (!mats || lane.bare || laneEnd <= chunk.start) return;
      // The lane's width follows its check-ins (see LaneLayout).
      const left = (t: number) => layout.centre(i, t) - layout.width(i, t) / 2;
      const right = (t: number) => layout.centre(i, t) + layout.width(i, t) / 2;
      // A tinted lane (e.g. mood) takes its colour from its check-ins.
      const tint = this.tints.get(lane.id);
      const base = this.laneColors.get(lane.id) ?? new THREE.Color('#9ca3af');
      const fillAt = tint ? (t: number) => (tint(t) ?? base).clone().multiplyScalar(TINT_FILL) : undefined;
      const edgeAt = tint ? (t: number) => (tint(t) ?? base).clone().multiplyScalar(0.9) : undefined;
      const fill = tint ? this.materials.tintFill : mats.fill;
      const edge = tint ? this.materials.tintEdge : mats.edge;
      add(stripGeometry(chunk.start, laneEnd, chunk.start, U, left, right, 0, false, fillAt), fill);
      add(stripGeometry(chunk.start, laneEnd, chunk.start, U, left, (t) => left(t) + EDGE, 0.01, false, edgeAt), edge);
      add(stripGeometry(chunk.start, laneEnd, chunk.start, U, (t) => right(t) - EDGE, right, 0.01, false, edgeAt), edge);
    });

    const half = layout.half(chunk.start) + 0.25;
    // Day line at midnight (the date and weather are in the page's top bar).
    add(crossbarGeometry(chunk.start, chunk.start, U, half, 0.1, 0.02), this.materials.dayLine);

    // Hour ticks.
    for (let h = TICK_HOURS; h < 24; h += TICK_HOURS) {
      const d = new Date(chunk.start);
      d.setHours(h, 0, 0, 0);
      const at = d.getTime();
      // No hour lines in the future: it isn't measured time.
      if (at >= laneEnd) break;
      const tickHalf = layout.half(at) + 0.25;
      add(crossbarGeometry(at, chunk.start, U, tickHalf - 0.2, 0.035), this.materials.tick);
      if (!LABELLED_HOURS.has(h)) continue;
      const label = makeLabel(HOUR_FORMAT.format(at), { color: '#9aa3c7', halo: 'rgba(5, 6, 15, 0.85)', weight: 400, height: 0.3, anchorX: 0 });
      const lp = pointOnTrack(trackFrame(at, chunk.start, U), -tickHalf + 0.1, 0.3);
      label.position.set(lp.x, lp.y, lp.z);
      label.userData.labelClass = LABEL_CLASS.hour;
      label.userData.labelKey = `hour:${at}`;
      chunk.sprites.push(label);
      chunk.hourLabels.push({ sprite: label, at });
      chunk.track.add(label);
    }
  }

  private buildItems(chunk: Chunk, now: number) {
    chunk.itemsVersion = this.itemsVersion;
    chunk.itemsUnitsPerHour = this.unitsPerHour;
    this.items.buildChunk(chunk.items, chunk.start, chunk.end, now, this.layerContext());
  }

  private disposeChunk(chunk: Chunk) {
    this.clearTrack(chunk);
    this.items.clearChunk(chunk.items);
    this.world.remove(chunk.track, chunk.items);
  }

  private clearNow() {
    this.nowGroup.clear();
    for (const g of this.nowGeometries) g.dispose();
    this.nowGeometries = [];
    if (this.nowLabel) disposeLabel(this.nowLabel);
    this.nowLabel = null;
  }

  /** The glowing line at the present, rebuilt every few seconds as it advances. */
  private updateNow(camTime: number, now: number) {
    const U = this.unitsPerHour;
    if (!this.nowBuiltAt || now - this.nowBuiltAt > 10_000) {
      this.clearNow();
      this.nowBuiltAt = now;
      const half = this.layout.half(now) + 0.6;
      const g = crossbarGeometry(now, now, U, half, 0.16, 0.05);
      this.nowGeometries.push(g);
      this.nowGroup.add(new THREE.Mesh(g, this.materials.now));
      this.nowLabel = makeLabel('Now', { color: '#05060f', background: '#ffffff', weight: 600, height: 0.39 });
      const p = pointOnTrack(trackFrame(now, now, U), 0, 0.75);
      this.nowLabel.position.set(p.x, p.y, p.z);
      this.nowLabel.userData.labelClass = LABEL_CLASS.now;
      this.nowLabel.userData.labelKey = 'now';
      this.nowGroup.add(this.nowLabel);
      this.buildFuture(now);
      // Today's lanes end at Now: rebuild them to meet the paths.
      const today = this.chunks.get(startOfLocalDay(now));
      if (today) today.trackVersion = -1;
    }
    this.nowGroup.position.z = -((this.nowBuiltAt - camTime) / HOUR_MS) * U;
  }

  /**
   * Past Now each lane fans out and wanders off on its own path, fading
   * into the distance (see futurePaths.ts). Built in the Now group's space.
   */
  private buildFuture(now: number) {
    const frame = trackFrame(now, now, this.unitsPerHour);
    const seedDay = new Date(now).toDateString();
    const n = this.lanes.length;
    this.lanes.forEach((lane, i) => {
      // A tinted lane carries its colour at Now into the future.
      const color = this.tints.get(lane.id)?.(now) ?? this.laneColors.get(lane.id);
      if (!color) return;
      const spec = futurePathSpec(
        `${lane.id}:${seedDay}`,
        i,
        n,
        this.layout.centre(i, now),
        this.layout.width(i, now),
        lane.bare ? HEART_THREAD_WIDTH : LANE_WIDTH,
      );
      // Near Now the paths overlap while they peel apart. They're
      // see-through, and see-through things are re-sorted by distance every
      // frame, so overlaps flickered as the camera moved. A fixed drawing
      // order (all fills, then all edges, lane by lane) and a hair of height
      // per lane keep every overlap blending the same way.
      const lift = i * 0.002;
      const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
        this.nowGeometries.push(g);
        const mesh = new THREE.Mesh(g, m);
        mesh.renderOrder = order + i / 100;
        this.nowGroup.add(mesh);
      };
      if (lane.bare) {
        // The heart rate line goes on as a thin thread in its colour.
        add(futureStripGeometry(spec, frame, -1, 1, color, 0.05 + lift), this.materials.futureLine, FUTURE_EDGE_ORDER);
        return;
      }
      add(futureStripGeometry(spec, frame, -1, 1, color.clone().multiplyScalar(0.16), lift), this.materials.futureFill, FUTURE_FILL_ORDER);
      const edge = color.clone().multiplyScalar(0.9);
      add(futureStripGeometry(spec, frame, -1, -0.86, edge, 0.01 + lift), this.materials.futureLine, FUTURE_EDGE_ORDER);
      add(futureStripGeometry(spec, frame, 0.86, 1, edge, 0.01 + lift), this.materials.futureLine, FUTURE_EDGE_ORDER);
    });
  }

  // ---------------------------------------------------------------------
  // Headset (WebXR): see xr.ts
  // ---------------------------------------------------------------------

  /**
   * Start a headset session. Must be called from a click (browsers only
   * allow it in response to one). Rejects if the device says no.
   */
  async enterXR(mode: XRMode): Promise<void> {
    const xr = navigator.xr;
    if (!xr) throw new Error('This browser has no WebXR');
    // Requested straight away, inside the click.
    const session = await xr.requestSession(mode, {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['hand-tracking'],
    });
    this.renderer.xr.setReferenceSpaceType('local-floor');
    await this.renderer.xr.setSession(session);
    this.startXR(mode);
    session.addEventListener('end', () => this.endXR(), { once: true });
  }

  private startXR(mode: XRMode) {
    this.xrMode = mode;
    this.xrMetresPerUnit = xrScale(trackWidth(this.lanes.length));
    this.world.scale.setScalar(this.xrMetresPerUnit);
    // Text and pictures render in both eyes (layers 1 and 2 are per eye).
    this.camera.layers.enable(LABEL_LAYER);
    if (mode === 'immersive-ar') {
      // Your room shows through: no background, no fog.
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearColor(BACKGROUND, 0);
    } else {
      this.scene.fog = new THREE.Fog(BACKGROUND, XR_FOG_NEAR_M, XR_FOG_FAR_M);
    }
    for (const grip of this.xrGrips) grip.visible = true;
    this.grabs.clear();
    this.lastFrame = 0;
    this.opts.onXRChange?.(mode);
  }

  private endXR() {
    if (!this.xrMode) return;
    this.xrMode = null;
    this.world.scale.setScalar(1);
    this.world.position.set(0, 0, 0);
    this.camera.layers.disable(LABEL_LAYER);
    this.scene.background = new THREE.Color(BACKGROUND);
    this.scene.fog = new THREE.Fog(BACKGROUND, 40, 200);
    this.renderer.setClearColor(BACKGROUND, 1);
    for (const grip of this.xrGrips) grip.visible = false;
    this.grabs.clear();
    this.lastFrame = 0;
    this.resize();
    this.opts.onXRChange?.(null);
  }

  /**
   * Hands and controllers: a small glowing dot at each (no downloaded
   * models), and grabbing the track with the trigger, grip or a pinch.
   */
  private setUpXRInput() {
    const dot = new THREE.SphereGeometry(0.012, 12, 8);
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.materials.xrDot = dotMaterial;
    for (let i = 0; i < 2; i++) {
      const grip = this.renderer.xr.getControllerGrip(i);
      grip.add(new THREE.Mesh(dot, dotMaterial));
      grip.visible = false;
      this.scene.add(grip);
      this.xrGrips.push(grip);
      const controller = this.renderer.xr.getController(i);
      const start = () => this.grabs.set(grip, grip.position.z);
      const end = () => this.grabs.delete(grip);
      controller.addEventListener('selectstart', start);
      controller.addEventListener('selectend', end);
      controller.addEventListener('squeezestart', start);
      controller.addEventListener('squeezeend', end);
      this.scene.add(controller);
    }
  }

  /** One frame in a headset. */
  private xrFrame(t: number) {
    const dt = this.lastFrame ? Math.min(0.1, (t - this.lastFrame) / 1000) : 1 / 72;
    this.lastFrame = t;
    const now = Date.now();
    const U = this.unitsPerHour;

    // Thumbsticks glide along the track.
    const session = this.renderer.xr.getSession();
    for (const source of session?.inputSources ?? []) {
      const axes = source.gamepad?.axes;
      if (!axes || axes.length === 0) continue;
      const y = axes.length >= 4 ? axes[3] : axes[1] ?? 0;
      const delta = stickDeltaMs(y, dt, U);
      if (delta) this.scroller.nudge(delta, now);
    }
    // A held track moves with the hand (the first hand holding it).
    for (const [grip, lastZ] of this.grabs) {
      const dz = grip.position.z - lastZ;
      if (dz) this.scroller.nudge(grabDeltaMs(dz, this.xrMetresPerUnit, U), now);
      this.grabs.set(grip, grip.position.z);
      break;
    }
    this.scroller.step(dt, now);
    const camTime = this.scroller.current;

    // The track at your moment sits where you stand, at chest height.
    const centre = centreAt(camTime, U);
    const s = this.xrMetresPerUnit;
    this.world.position.set(-centre.x * s, XR_CHEST_HEIGHT - centre.y * s, 0);

    this.updateChunks(camTime, now);
    this.updateNow(camTime, now);
    this.items.updateLabels(camTime, U, this.layerContext(), NEAR_UNITS * 0.6);
    this.items.updateRecords(camTime, U, XR_READING_SPOT_M / s);
    this.photoCloud.update(camTime, U, this.aheadMs(), this.aheadMs(), this.layout, this.renderer.xr.getCamera());
    // No screen to declutter: every label in range shows.
    const sprites: THREE.Sprite[] = [...this.items.labelSprites()];
    if (this.nowLabel) sprites.push(this.nowLabel);
    for (const chunk of this.chunks.values()) sprites.push(...chunk.sprites);
    for (const sprite of sprites) {
      const base = sprite.userData.baseScale as { x: number; y: number } | undefined;
      if (base) sprite.scale.set(base.x, base.y, 1);
      sprite.material.opacity = 1;
      sprite.visible = sprite.userData.inRange !== false;
    }

    if (t - this.lastReported > 200 && this.reportedTime !== camTime) {
      this.lastReported = t;
      this.reportedTime = camTime;
      this.opts.onCameraTime?.(camTime);
    }
    // No glow pass in a headset: plain rendering.
    this.renderer.render(this.scene, this.camera);
  }

  // ---------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------

  private attachInput() {
    const el = this.renderer.domElement;
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerCancel);
  }

  private detachInput() {
    const el = this.renderer.domElement;
    el.removeEventListener('wheel', this.onWheel);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerCancel);
  }

  private msPerPixel(): number {
    return msPerPixel(nearHours(this.unitsPerHour), this.height);
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? this.height : 1;
    if (e.ctrlKey || e.metaKey) {
      // Pinch on a trackpad arrives as ctrl+wheel.
      this.zoomBy(Math.exp(-e.deltaY * scale * 0.004));
      return;
    }
    this.scroller.wheel(e.deltaY * scale, this.msPerPixel(), Date.now());
  };

  private localPoint(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onPointerDown = (e: PointerEvent) => {
    // Only the main mouse button drags and picks.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = this.localPoint(e);
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { ...p, startX: p.x, startY: p.y, at: performance.now() });
    if (this.pointers.size === 1) {
      this.scroller.dragStart(p.y, performance.now());
    } else if (this.pointers.size === 2) {
      this.scroller.dragEnd(performance.now(), Date.now());
      this.pinchDistance = this.currentPinchDistance();
    }
  };

  private currentPinchDistance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private onPointerMove = (e: PointerEvent) => {
    const p = this.localPoint(e);
    const tracked = this.pointers.get(e.pointerId);
    if (!tracked) {
      // Hover (mouse without buttons): show a pointer over check-ins.
      if (e.pointerType === 'mouse') {
        this.renderer.domElement.style.cursor = this.pickAt(p.x, p.y) ? 'pointer' : 'grab';
      }
      return;
    }
    tracked.x = p.x;
    tracked.y = p.y;
    if (this.pointers.size === 2) {
      const dist = this.currentPinchDistance();
      if (this.pinchDistance > 0 && dist > 0) this.zoomBy(dist / this.pinchDistance);
      this.pinchDistance = dist;
      return;
    }
    if (this.pointers.size === 1) {
      this.scroller.dragMove(p.y, performance.now(), this.msPerPixel(), Date.now());
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const tracked = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!tracked) return;
    if (this.pointers.size === 0) {
      this.scroller.dragEnd(performance.now(), Date.now());
      const moved = Math.hypot(tracked.x - tracked.startX, tracked.y - tracked.startY);
      if (moved < 8 && performance.now() - tracked.at < 600) {
        const keys = this.pickAt(tracked.x, tracked.y);
        this.opts.onPick?.(keys ? { keys, x: tracked.x, y: tracked.y } : null);
      }
    } else if (this.pointers.size === 1) {
      // One finger left after a pinch: continue as a drag from here.
      const [rest] = [...this.pointers.values()];
      this.scroller.dragStart(rest.y, performance.now());
      this.pinchDistance = 0;
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.scroller.dragEnd(performance.now(), Date.now());
  };

  /** Keys of the check-in(s) under a screen point, or null. */
  private pickAt(x: number, y: number): string[] | null {
    const ndc = new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets: THREE.Object3D[] = [];
    for (const chunk of this.chunks.values()) targets.push(chunk.items);
    targets.push(this.photoCloud.group);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      const keys = this.items.keysForHit(hit);
      if (keys) return keys;
    }
    return null;
  }
}
