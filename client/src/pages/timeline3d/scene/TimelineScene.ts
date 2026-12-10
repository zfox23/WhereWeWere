/**
 * The 3D timeline scene: renderer, camera, the curved track built a day at
 * a time, input (wheel, drag, pinch) and picking.
 *
 * The track is built straight, a day at a time, in track space (see
 * track.ts), and bent onto its curve as it's drawn (scene/bend.ts), so
 * zooming out can swell the curve into switchbacks smoothly without
 * rebuilding anything. Track space has a floating origin: the camera's
 * moment sits at z = 0. Each day's geometry is built relative to that
 * day's midnight and its group is moved every frame to where that midnight
 * is relative to the camera's moment, so numbers stay small however far
 * back you scroll.
 *
 * Zoom moves the camera (zoom.ts): back and up, tilting toward looking down
 * on the track, always facing the way the track runs at the camera's
 * moment, which a thin white bar marks across the track.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { SkyBackdrop } from './sky';
import { Floor, type LaneLightSource } from './floor';
import { skyMix, type SkyConditions } from '../sky/skyState';
import { worldToGalactic } from '../sky/astro';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  nextLocalDay,
  startOfLocalDay,
  DAY_MS,
  DEFAULT_UNITS_PER_HOUR,
  HOUR_MS,
  NEAR_UNITS,
  nearHours,
} from '../timeScale';
import { CURVE_MIN_RADIUS, CURVE_MIN_SPACING, trackEnergyVersion, LANE_WIDTH, pointOnTrack, SAFE_HALF_WIDTH, setTrackEnergy, trackFrame, trackWidth, withSink, type Vec3 } from '../track';
import { CurveTable } from '../curve';
import type { MosaicLevel } from './mosaic';
import { pickOnScreen } from './picking';
import {
  clampZoom,
  DEFAULT_ZOOM,
  exaggerationFor,
  LABELS_UNTIL_ZOOM,
  MAX_WIDEN,
  OVERVIEW_FROM_ZOOM,
  overheadFor,
  pitchFor,
  photoFlatness,
  fixedHeadingFor,
  MIN_ZOOM,
  MOSAIC_LEVELS,
  mosaicLevel,
  widenFor,
} from '../zoom';
import { bendObject, CurveTexture } from './bend';
import { emptyLayout, laneChanges, LaneLayout, mergeIntervals, type Interval, type LaneGroup } from '../laneLayout';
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
import { crossbarGeometry, mergeParts, paintGeometry, setTrackDetail, stripGeometry } from './geometry';
import { futurePathSpec, futureStripGeometry } from './futurePaths';
import { clearIdleLabels, cssToColor, disposeLabel, LABEL_LAYER, makeLabel } from './labels';
import { PHONE_START_LEVEL, pixelRatioFor, QualityGovernor, type QualityLevel } from './quality';
import { framedWidthTarget, stepFramedWidth } from './framing';
import { PhotoCloud, type CloudPhoto } from './photoCloud';
import { chooseLabels, LABEL_CLASS, spriteRect, type LabelCandidate } from './declutter';
import { ItemLayer, type ItemLayerContext } from './itemLayer';
import type { TrackItem } from '../items';
import type { SceneExtras } from './extras';

/** Someone else's lanes are `@<personId>/<laneId>`; this is the `<laneId>`. */
export function baseLaneId(id: string): string {
  return id.startsWith('@') ? id.slice(id.indexOf('/') + 1) : id;
}

/** The lane id for `laneId` on `personId`'s track (beside the main one). */
export function personLaneId(personId: string, laneId: string): string {
  return `@${personId}/${laneId}`;
}

export interface LaneSpec {
  id: string;
  /** CSS color of the lane. */
  color: string;
  title: string;
  /** No lane surface: only what's drawn on it (the heart rate line), in a thin slot. */
  bare?: boolean;
}

/**
 * Someone else's track beside the main one (see LaneLayout groups): its
 * lanes, which side it's on and how far out it sits over time (closer when
 * you were nearer each other: level and right alongside while together).
 */
export interface TrackGroupSpec {
  /** Their account id. */
  id: string;
  /** Their name, floated over their track. */
  name: string;
  /** Their colour (CSS), for their name. */
  color: string;
  /** Their lanes' ids, in order; every one must be in the lanes given with them. */
  laneIds: string[];
  side: 1 | -1;
  /** Gap (world units) out from what's inside it, over time. */
  gap: (t: number) => number;
  maxGap: number;
  /** How far below the main track it sits over time (0: level, while together). */
  depth?: (t: number) => number;
  /** The most `depth` ever is (for working out what's on screen). */
  maxDepth?: number;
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
  /** Zoom to open at (see zoom.ts; default 1, the chase view about a day long). */
  initialZoom?: number;
  /** A check-in (or cluster) was clicked or tapped; null for empty space. */
  onPick?: (pick: PickResult | null) => void;
  /** The camera's moment, reported a few times a second while it moves. */
  onCameraTime?: (ms: number) => void;
  /** The zoom changed (see zoom.ts). */
  onZoom?: (zoom: number) => void;
  /** Thumbnail URL for a photo (Immich), for the photo cloud. */
  photoUrl?: (id: string) => string;
  /** A headset session started (its mode) or ended (null). */
  onXRChange?: (mode: XRMode | null) => void;
  /** Autoplay (see setDrift) reached the present and stopped. */
  onDriftEnd?: () => void;
}

const BACKGROUND = 0x05060f;
/**
 * The glow: plain (threshold on brightness, the same look as ever), and
 * with HDR, where only over-bright light glows (any colour, by its
 * brightest channel), wider, and the neon is drawn over-bright to feed it.
 */
const BLOOM_PLAIN = { strength: 0.32, radius: 0.3, threshold: 0.5 };
const BLOOM_HDR = { strength: 0.38, radius: 0.5, threshold: 1.0 };
/** How over-bright (HDR) the lane edges, the Now line and the cursor are. */
const HDR_EDGE = 1.1;
const HDR_NOW = 2.6;
const HDR_CURSOR = 1.6;
/** The floor sits this far below the lowest the track's hills reach (plus how far other people's tracks sink). */
const FLOOR_BELOW = 3.6;
/** How far either side of the camera's moment the sky looks for images to fetch ahead. */
const SKY_AHEAD_MS = 90 * 60 * 1000;
/** How far the distant ground's haze goes from the ground's dark toward the sky's horizon colour. */
const HAZE = 0.55;
/** How brightly the neon lights the ground around the track: at night, and in full daylight. */
const NEON_SPILL = { night: 0.1, day: 0.025 };

const VERTICAL_FOV = 55;
/** How far ahead (in time) the camera may see at most in a headset, so chunk counts stay bounded. */
const MAX_AHEAD_MS = 21 * DAY_MS;
/** Most days on screen at once (zoomed all the way out). */
const MAX_DAYS = 60;
/** How far below the screen's centre the camera's moment sits (as a share of the half-height): chase, overhead. */
const CHASE_MOMENT_NDC = 0.54;
const OVERHEAD_MOMENT_NDC = 0.3;
/** Distance from the camera to its moment in the chase view, as a share of the framing distance. */
const CHASE_DISTANCE = 0.8;
/** The overview switches on past OVERVIEW_FROM_ZOOM and off again a little closer in, so a pinch there doesn't flicker. */
const OVERVIEW_HYSTERESIS = 1.08;
/** Drawing order of the future paths' fills and edges (see buildFuture). */
const FUTURE_FILL_ORDER = 10;
const FUTURE_EDGE_ORDER = 20;
/** How bright a tinted lane's surface is, as a share of its colour, and a plain one's. */
const TINT_FILL = 0.22;
const PLAIN_FILL = 0.16;
/** How opaque lane surfaces are. */
const FILL_ALPHA = 0.9;
/** Colours of the day line and hour ticks. */
const DAY_LINE_COLOR = new THREE.Color(0xdbe4ff);
const TICK_COLOR = new THREE.Color(0x8b93b8);
/** Where album covers stand upright: a third of the way up the screen (normalised device coordinates). */
const READING_SPOT_NDC = new THREE.Vector2(0, -1 / 3);
/** Width of the heart rate line's future thread. */
const HEART_THREAD_WIDTH = 0.14;
/** Width of the bright line along each lane edge. */
const EDGE = 0.035;
/** Hours between hour ticks (6am, noon, 6pm; midnight has the day line). */
const TICK_HOURS = 6;
/** The camera's hour, shown faintly above the left end of the bar at the camera's moment. */
const CURSOR_HOUR_STYLE = { color: '#9aa3c7', halo: 'rgba(5, 6, 15, 0.85)', weight: 400, height: 0.3, anchorX: 0 } as const;
const CURSOR_HOUR_OPACITY = 0.7;
/** Height of the hour's bottom edge above the track (the bar is a few hundredths up). */
const CURSOR_HOUR_GAP = 0.09;
/** How quickly labels fade in and out (per second). */
const LABEL_FADE_RATE = 10;
/** While nothing changes, the scene is drawn again this often anyway (for the clock: Now, ongoing spans). */
const IDLE_REDRAW_MS = 1000;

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


/** An hour as "6am", "12pm", "2pm". */
export function hourText(ms: number): string {
  const h = new Date(ms).getHours();
  return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
}

interface Chunk {
  start: number;
  end: number;
  /** Track: lanes, day line, hour ticks. Rebuilt on lane or zoom changes. */
  track: THREE.Group;
  /** Check-ins and extras. Rebuilt when the items change. */
  items: THREE.Group;
  trackVersion: number;
  itemsVersion: number;
  geometries: THREE.BufferGeometry[];
  sprites: THREE.Sprite[];
}

export class TimelineScene {
  private host: HTMLElement;
  private opts: SceneOptions;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private smaa: SMAAPass;
  /** Whether the HDR look is on (see applyQuality). */
  private hdr = false;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private scroller: TimeScroller;
  private quality: QualityGovernor;
  /** The time scale never changes (zoom moves the camera). */
  private readonly unitsPerHour = DEFAULT_UNITS_PER_HOUR;
  private zoomLevel = DEFAULT_ZOOM;
  /** The curve's shape around the camera, on the CPU and the GPU. */
  private curve = new CurveTable(DEFAULT_UNITS_PER_HOUR);
  private curveTexture = new CurveTexture();
  /** The track's shape for the photo mosaic's level (see mosaicLevelView). */
  private levelCurve = new CurveTable(DEFAULT_UNITS_PER_HOUR);
  private levelIndex = -1;
  /** Where each day lies (world bounds), for the curve as last worked out. */
  private dayBounds = new Map<number, THREE.Box3>();
  private dayBoundsVersion = -1;
  private frustum = new THREE.Frustum();
  private frustumMatrix = new THREE.Matrix4();
  /** Days drawn last frame (start of the first, end of the last), for visibleRange. */
  private shownFrom = 0;
  private shownTo = 0;
  /** The thin white bar across the track at the camera's moment. */
  private cursor: THREE.Mesh;
  /** The camera's hour over the bar's left end (see updateCursor). */
  private cursorHour: THREE.Sprite | null = null;
  /** The future paths past Now (not bent: they wander off straight from Now). */
  private futureGroup = new THREE.Group();
  private lanes: LaneSpec[] = [];
  /** Other people's tracks beside the main one. */
  private groups: TrackGroupSpec[] = [];
  /** Their names, floated over their tracks near the camera. */
  private groupLabels = new Map<string, THREE.Sprite>();
  private groupLabelGroup = new THREE.Group();
  /** Their photos, floating around their tracks. */
  private groupClouds = new Map<string, PhotoCloud>();
  private groupPhotosVisible = true;
  private laneColors = new Map<string, THREE.Color>();
  private chunks = new Map<number, Chunk>();
  private trackVersion = 0;
  private itemsVersion = 0;
  private items: ItemLayer;
  private extras: SceneExtras | null = null;
  private nowGroup = new THREE.Group();
  private nowBuiltAt = 0;
  private nowGeometries: THREE.BufferGeometry[] = [];
  private nowLabel: THREE.Sprite | null = null;
  private materials: Record<string, THREE.Material> = {};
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
  /**
   * Drawing on demand: something changed that the next frame must draw
   * (data, settings, a texture loading, the size), whether anything was
   * still moving at the last frame drawn, and what that frame showed.
   */
  private invalidated = true;
  private animating = false;
  private drawnTime = Number.NaN;
  private drawnZoom = Number.NaN;
  private drawnAt = 0;
  /** Whether the last animation frame drew (the quality governor only times back-to-back frames). */
  private drewLast = false;
  private previousOnProgress: THREE.LoadingManager['onProgress'] | undefined;
  /** Privacy mode (see setPrivate). */
  private privateMode = false;
  /** Autoplay speed: timeline ms per second, 0 when off (see setDrift). */
  private driftMsPerSecond = 0;
  private lastReported = 0;
  private reportedTime = Number.NaN;
  private reportedShown = '';
  private resizeObserver: ResizeObserver;
  private bentScratch: Vec3 = { x: 0, y: 0, z: 0 };
  private width = 1;
  /** Track width the camera frames (smoothed, see framing.ts); 0 until the first frame. */
  private framedWidth = 0;
  private height = 1;
  private disposed = false;
  // Input state.
  private pointers = new Map<number, { x: number; y: number; startX: number; startY: number; at: number }>();
  private pinchDistance = 0;
  /** A tap waiting for its click (see onClick). */
  private tap: { x: number; y: number } | null = null;
  private raycaster = new THREE.Raycaster();
  private scratch = new THREE.Vector3();
  /** The world group's inverse matrix, worked out once a frame (see declutter). */
  private worldInverse = new THREE.Matrix4();
  private spotRay = new THREE.Raycaster();
  /** Fade state by label identity, so a label rebuilt with its day keeps its opacity. */
  private labelFade = new Map<string, { alpha: number; shown: boolean }>();
  private layout: LaneLayout = emptyLayout(0, DEFAULT_UNITS_PER_HOUR);
  /** Each lane's busy stretches (merged) the layout was made from. */
  private busy: Interval[][] = [];
  /** Whether the overview is on (gems as dots). */
  private overview = false;
  /** The sky and the ground (see sky.ts, floor.ts). */
  private sky: SkyBackdrop;
  private floor: Floor;
  private skyConditions: ((ms: number) => SkyConditions | null) | null = null;
  private galactic: number[] = new Array(9).fill(0);
  private floorContours = true;
  private floorBase = new THREE.Color();
  private floorLine = new THREE.Color();
  private scratchColour = new THREE.Color();
  /** Bumped whenever the lane layout changes (the ground's neon light follows it). */
  private layoutVersion = 0;
  private laneLights: { key: string; sources: LaneLightSource[] } = { key: '', sources: [] };
  /** Lane colour over time for tinted lanes (e.g. mood), by lane id. */
  private tints = new Map<string, (t: number) => THREE.Color | null>();

  constructor(host: HTMLElement, opts: SceneOptions = {}) {
    this.host = host;
    this.opts = opts;
    const now = Date.now();
    if (opts.initialZoom !== undefined) this.zoomLevel = clampZoom(opts.initialZoom);
    const start = opts.initialTime ?? now - nearHours(this.unitsPerHour) * HOUR_MS * 0.55;
    this.scroller = new TimeScroller(start, HOUR_MS / 2, {
      reducedMotion: opts.reducedMotion,
    });
    // Never open past the present.
    this.scroller.goTo(start, now);
    this.scroller.current = this.scroller.target;

    // On the page everything is drawn through the composer's own buffers,
    // which the canvas's multisampling never touches: it would only cost
    // memory and a resolve every frame. A headset draws straight to its
    // own layer, which takes its smoothing from this, so keep it where
    // there may be one.
    const mayPresent = typeof navigator !== 'undefined' && 'xr' in navigator && /OculusBrowser|Quest|Pico|Wolvic|VisionOS|Vision Pro/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({ antialias: mayPresent, powerPreference: 'high-performance' });
    this.renderer.setClearColor(BACKGROUND);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(VERTICAL_FOV, 1, 0.1, 400);
    this.scene.fog = new THREE.Fog(BACKGROUND, 40, 200);
    // The sky (behind everything) and the ground under the track.
    this.sky = new SkyBackdrop({
      renderer: this.renderer,
      large: !window.matchMedia?.('(pointer: coarse)').matches && Math.max(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1) >= 1800,
      onLoad: () => this.invalidate(),
    });
    this.scene.add(this.sky.mesh);
    this.floor = new Floor();
    this.scene.add(this.floor.mesh);
    // Matrices are brought up to date once a frame (see declutter), not by
    // each of the render passes walking the whole scene again.
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x10121f, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-3, 8, 4);
    this.camera.add(key);
    this.scene.add(this.camera);
    this.scene.add(this.world);
    this.world.add(this.nowGroup, this.futureGroup, this.groupLabelGroup);
    bendObject(this.groupLabelGroup);
    this.photoCloud = new PhotoCloud(opts.photoUrl ?? ((id) => `/api/v1/immich/thumbnail/${id}`));
    this.world.add(this.photoCloud.group);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // A soft glow on the brightest things only (lane edges, the now line).
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.3, 0.5);
    // Only what has alpha glows: the sky writes none, so a bright day
    // doesn't glow (see sky.ts).
    // With HDR, brightness is the brightest channel (so blue and red neon
    // glow as readily as yellow).
    const highPass = this.bloom.materialHighPassFilter;
    highPass.uniforms.byChannel = { value: 0 };
    highPass.fragmentShader = highPass.fragmentShader
      .replace('uniform float smoothWidth;', 'uniform float smoothWidth;\nuniform float byChannel;')
      .replace('float v = luminance( texel.xyz );', 'float v = mix( luminance( texel.xyz ), max( max( texel.r, texel.g ), texel.b ), byChannel );')
      .replace('gl_FragColor = mix( outputColor, texel, alpha );', 'gl_FragColor = mix( outputColor, texel, alpha * clamp( texel.a, 0.0, 1.0 ) );');
    highPass.needsUpdate = true;
    // Picture cards are drawn on the text layer; they must still be clickable.
    this.raycaster.layers.enableAll();
    this.composer.addPass(this.bloom);
    this.composer.addPass(new LabelPass(this.scene, this.camera));
    this.composer.addPass(new OutputPass());
    // Smoothing for what multisampling misses, on the finished picture.
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);

    // A texture finishing loading (photos, posters, covers) needs drawing.
    this.previousOnProgress = THREE.DefaultLoadingManager.onProgress;
    THREE.DefaultLoadingManager.onProgress = (...args) => {
      this.invalidate();
      this.previousOnProgress?.(...args);
    };

    // Desktops start at the top (smooth edges, supersampled); phones where they always have.
    const finePointer = !window.matchMedia?.('(pointer: coarse)').matches;
    // Desktops build the track twice as finely (smoother bends and edges).
    setTrackDetail(finePointer);
    this.quality = new QualityGovernor((level) => this.applyQuality(level), finePointer ? 0 : PHONE_START_LEVEL);
    this.applyQuality(this.quality.level);

    this.items = new ItemLayer();
    // Soft contact shadows under gems and covers on desktops.
    this.items.setShadows(finePointer);

    // A day's track draws in three calls, colour (and see-through-ness)
    // from the vertices: lane surfaces, lane edges, and day and hour lines.
    this.materials.trackFill = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
    this.materials.trackEdge = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.materials.trackMarks = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
    this.materials.now = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.materials.cursor = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
    this.applyHdrMaterials();
    // A bar one unit either side of the centreline, stretched to the track's width each frame.
    this.cursor = new THREE.Mesh(crossbarGeometry(0, 0, DEFAULT_UNITS_PER_HOUR, 1, 0.05, 0.03), this.materials.cursor);
    this.cursor.renderOrder = 5;
    bendObject(this.cursor);
    this.world.add(this.cursor);
    // Future paths: colour and fade come from the vertices.
    const future = { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide } as const;
    this.materials.futureFill = new THREE.MeshBasicMaterial({ ...future, opacity: 0.9 });
    this.materials.futureLine = new THREE.MeshBasicMaterial(future);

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

  /**
   * The lanes, left to right: the main track's, then each group's (other
   * people's tracks, see TrackGroupSpec), in the groups' order.
   */
  setLanes(lanes: LaneSpec[], groups: TrackGroupSpec[] = []) {
    this.invalidate();
    this.lanes = lanes;
    this.setGroups(groups);
    this.laneColors = new Map(lanes.map((l) => [l.id, cssToColor(l.color)]));
    this.items.setLaneColors(this.laneColors);
    this.relayout('all');
    this.resize();
  }

  private setGroups(groups: TrackGroupSpec[]) {
    this.groups = groups;
    // Name labels: one per group.
    for (const [id, sprite] of this.groupLabels) {
      if (!groups.some((g) => g.id === id)) {
        this.groupLabelGroup.remove(sprite);
        disposeLabel(sprite);
        this.groupLabels.delete(id);
      }
    }
    for (const g of groups) {
      const old = this.groupLabels.get(g.id);
      if (old && old.userData.text === g.name && old.userData.color === g.color) continue;
      if (old) {
        this.groupLabelGroup.remove(old);
        disposeLabel(old);
      }
      const label = makeLabel(g.name, { color: '#05060f', background: g.color, weight: 600, height: 0.36 });
      label.userData.text = g.name;
      label.userData.color = g.color;
      label.userData.labelClass = LABEL_CLASS.day;
      label.userData.labelKey = `person:${g.id}`;
      this.groupLabels.set(g.id, label);
      this.groupLabelGroup.add(label);
    }
    // Clouds of people no longer beside the track go.
    for (const [id, cloud] of this.groupClouds) {
      if (!groups.some((g) => g.id === id)) {
        this.world.remove(cloud.group);
        cloud.disposeAll();
        this.groupClouds.delete(id);
      }
    }
  }

  /**
   * Someone's photos (null: none) floating around their track; `url` gives a
   * photo's thumbnail, picks come back as `photo:<personId>:<photoId>`.
   */
  setGroupPhotos(personId: string, photos: CloudPhoto[] | null, url: (id: string) => string, borderColor: string = '#ffffff') {
    this.invalidate();
    let cloud = this.groupClouds.get(personId);
    if (!photos) {
      if (cloud) {
        this.world.remove(cloud.group);
        cloud.disposeAll();
        this.groupClouds.delete(personId);
      }
      return;
    }
    if (!cloud) {
      cloud = new PhotoCloud(url, undefined, (id) => `photo:${personId}:${id}`);
      cloud.setBlurred(this.privateMode);
      this.groupClouds.set(personId, cloud);
      this.world.add(cloud.group);
    }
    cloud.setBorderColor(borderColor);
    cloud.setPhotos(photos);
  }

  /** Frame colour for the main track's photos: white for yours, theirs when someone else is in the middle. */
  setPhotoBorderColor(color: string) {
    this.invalidate();
    this.photoCloud.setBorderColor(color);
  }

  /** Show or hide other people's photos. */
  setGroupPhotosVisible(visible: boolean) {
    this.invalidate();
    this.groupPhotosVisible = visible;
  }

  setItems(items: TrackItem[]) {
    this.relayout(this.items.setItems(items));
  }

  /** Heart rate, sleep stages, album covers: anything drawn per day beyond check-ins. */
  setExtras(extras: SceneExtras | null) {
    if (extras === this.extras) return;
    this.extras = extras;
    this.relayout('all');
  }

  /** Photos for the cloud around the track (all loaded ones; it samples them). */
  setPhotos(photos: CloudPhoto[]) {
    this.invalidate();
    this.photoCloud.setPhotos(photos);
  }

  /**
   * Privacy mode, for showing the timeline to others: no check-in names or
   * people's names, and every photo blurred.
   */
  setPrivate(on: boolean) {
    this.invalidate();
    this.privateMode = on;
    this.photoCloud.setBlurred(on);
    for (const cloud of this.groupClouds.values()) cloud.setBlurred(on);
    this.groupLabelGroup.visible = !on;
  }

  /** Show or hide the photo cloud. */
  setPhotosVisible(visible: boolean) {
    this.invalidate();
    this.photoCloud.visible = visible;
  }

  /**
   * Something the extras depend on changed (e.g. new heart rate data),
   * over the stretches `changed` (all of it when not given).
   */
  refreshExtras(changed?: Interval[]) {
    this.relayout(changed ?? 'all');
  }

  /**
   * Work out lane widths again (lanes swell around their check-ins) and
   * rebuild what sits on the lanes: everything (`'all'`), or only the days
   * near the stretches that `changed` and where lanes changed width. When
   * no lane changed, the layout is kept as it was (so what depends on it,
   * like the photo mosaic, isn't worked out again).
   */
  private relayout(changed: Interval[] | 'all') {
    this.invalidate();
    const ids = this.lanes.map((l) => l.id);
    const raw = this.items.busyIntervals(ids, Date.now());
    ids.forEach((id, i) => {
      const extra = this.extras?.laneIntervals?.(id);
      if (extra) raw[i].push(...extra);
    });
    // A bare lane stays a thin slot (its line is drawn, not a surface).
    const busy = raw.map((list, i) => (this.lanes[i].bare ? [] : mergeIntervals(list)));
    const before = this.busy;
    this.busy = busy;
    if (changed !== 'all') {
      const widths = busy.length === before.length ? laneChanges(before, busy) : null;
      if (!widths) changed = 'all';
      else {
        const dirty = [...changed, ...widths];
        if (widths.length) {
          this.layout = this.buildLayout(ids, busy);
          this.layoutVersion++;
        }
        if (dirty.length) this.markDirty(dirty);
        return;
      }
    }
    this.layout = this.buildLayout(ids, busy);
    this.layoutVersion++;
    this.dayBounds.clear();
    this.dayBoundsVersion = -1;
    this.tints = new Map();
    for (const id of ids) {
      const tint = this.items.tintFor(id);
      if (tint) this.tints.set(id, tint);
    }
    this.trackVersion++;
    this.itemsVersion++;
    this.nowBuiltAt = 0;
  }

  /** Rebuild the days (and Now) within reach of the stretches `dirty`: lanes swell this far around what's on them. */
  private markDirty(dirty: Interval[]) {
    const ids = this.lanes.map((l) => l.id);
    // A tinted item may have changed the lane's colours.
    this.tints = new Map();
    for (const id of ids) {
      const tint = this.items.tintFor(id);
      if (tint) this.tints.set(id, tint);
    }
    const pad = this.layout.reachMs;
    const near = (from: number, to: number) => dirty.some((r) => r.start - pad < to && r.end + pad > from);
    for (const chunk of this.chunks.values()) {
      if (!near(chunk.start, chunk.end)) continue;
      chunk.trackVersion = -1;
      chunk.itemsVersion = -1;
    }
    const now = Date.now();
    if (near(now - DAY_MS, now + DAY_MS)) this.nowBuiltAt = 0;
  }

  private buildLayout(ids: string[], busy: Interval[][]): LaneLayout {
    const groups: LaneGroup[] = [];
    for (const g of this.groups) {
      const indices = g.laneIds.map((id) => ids.indexOf(id)).filter((i) => i >= 0);
      if (indices.length === 0) continue;
      groups.push({ first: Math.min(...indices), count: indices.length, side: g.side, gap: g.gap, maxGap: g.maxGap, depth: g.depth, maxDepth: g.maxDepth });
    }
    return new LaneLayout(busy, this.unitsPerHour, groups);
  }

  /** How energetic each day was: shapes the track's turns and hills. */
  setEnergy(fn: EnergyFn | null) {
    this.invalidate();
    setTrackEnergy(fn);
    // The track's shape changes (the curve follows the energy, see
    // CurveTable.follow); what's on it doesn't (it's built straight).
    this.nowBuiltAt = 0;
  }

  get cameraTime(): number {
    return this.scroller.current;
  }

  get zoom(): number {
    return this.zoomLevel;
  }

  /** Time ahead of and behind the camera that is on screen. */
  visibleRange(): { aheadMs: number; behindMs: number } {
    // In a headset the past runs behind you too.
    if (this.xrMode) return { aheadMs: this.aheadMs(), behindMs: this.aheadMs() };
    if (!(this.shownTo > this.shownFrom)) return { aheadMs: this.aheadMs(), behindMs: DAY_MS };
    const camTime = this.scroller.current;
    return { aheadMs: Math.max(DAY_MS, this.shownTo - camTime), behindMs: Math.max(DAY_MS, camTime - this.shownFrom) };
  }

  zoomBy(factor: number) {
    this.setZoom(this.zoomLevel * factor);
  }

  setZoom(zoom: number) {
    const next = clampZoom(zoom);
    if (next === this.zoomLevel) return;
    this.zoomLevel = next;
    this.invalidate();
    this.updateFog();
    this.opts.onZoom?.(next);
  }

  goNow() {
    this.invalidate();
    const now = Date.now();
    this.scroller.goTo(now - nearHours(this.unitsPerHour) * HOUR_MS * 0.55, now);
  }

  /** Move by a fraction of the near stretch: positive goes back in time (like scrolling down). */
  scrollBy(fraction: number) {
    this.scroller.wheel(fraction * this.height, this.msPerPixel(), Date.now());
  }

  goTo(ms: number) {
    this.invalidate();
    this.scroller.goTo(ms, Date.now());
  }

  /**
   * Autoplay: drift forward through time at `msPerSecond` of timeline per
   * second (0 stops). It stops by itself at the present (onDriftEnd).
   */
  setDrift(msPerSecond: number) {
    this.invalidate();
    this.driftMsPerSecond = Math.max(0, msPerSecond);
  }

  private stepDrift(dt: number, now: number) {
    if (!this.driftMsPerSecond) return;
    if (this.scroller.drift(dt, this.driftMsPerSecond, now)) {
      this.driftMsPerSecond = 0;
      this.opts.onDriftEnd?.();
    }
  }

  /**
   * Where you were and the weather, for the sky at any moment (see
   * sky/skyState.ts); null to guess from the time zone, under a clear sky.
   */
  setSkyConditions(conditions: ((ms: number) => SkyConditions | null) | null) {
    this.skyConditions = conditions;
    this.invalidate();
  }

  /** Something changed that the next frame must draw. */
  invalidate() {
    this.invalidated = true;
  }

  dispose() {
    this.disposed = true;
    THREE.DefaultLoadingManager.onProgress = this.previousOnProgress as THREE.LoadingManager['onProgress'];
    this.renderer.setAnimationLoop(null);
    void this.renderer.xr.getSession()?.end().catch(() => {});
    setTrackEnergy(null);
    this.curveTexture.dispose();
    this.cursor.geometry.dispose();
    if (this.cursorHour) disposeLabel(this.cursorHour);
    this.resizeObserver.disconnect();
    this.detachInput();
    for (const chunk of this.chunks.values()) this.disposeChunk(chunk);
    this.chunks.clear();
    this.clearNow();
    this.items.dispose();
    this.photoCloud.disposeAll();
    for (const cloud of this.groupClouds.values()) cloud.disposeAll();
    for (const sprite of this.groupLabels.values()) disposeLabel(sprite);
    for (const m of Object.values(this.materials)) m.dispose();
    this.sky.dispose();
    this.floor.dispose();
    clearIdleLabels();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------

  private resize() {
    this.invalidate();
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
    const f = this.curve.frame(camTime);
    const ray = this.spotRay.ray;
    if (Math.abs(ray.direction.y) < 1e-6) return 4;
    const k = (f.pos.y - ray.origin.y) / ray.direction.y;
    if (!(k > 0)) return 4;
    // Distance ahead along the track's direction at the camera's moment.
    const dx = ray.origin.x + ray.direction.x * k - f.pos.x;
    const dz = ray.origin.z + ray.direction.z * k - f.pos.z;
    return dx * Math.sin(f.heading) - dz * Math.cos(f.heading);
  }

  /** Text size multiplier: bigger when the camera sits further back. */
  private labelScale(): number {
    return Math.max(1, this.fitDistance() / 8.5) * Math.pow(Math.max(1, 1 / this.zoomLevel), 0.7);
  }

  /** Distance from the camera to the camera's moment on the track. */
  private viewDistance(): number {
    return (this.fitDistance() * CHASE_DISTANCE) / this.zoomLevel;
  }

  /** Every lane at full width, plus margin: the most the camera ever frames. */
  private fullWidth(): number {
    return trackWidth(this.mainLaneCount()) + 1.4;
  }

  /** Lanes of the main track (before other people's). */
  private mainLaneCount(): number {
    const grouped = new Set(this.groups.flatMap((g) => g.laneIds));
    return this.lanes.filter((l) => !grouped.has(l.id)).length;
  }

  private applyQuality(level: QualityLevel) {
    const ratio = pixelRatioFor(level, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);
    // Multisampled scene buffers smooth the track's edges (the canvas's own
    // antialiasing never reaches them: everything goes through these).
    const canMultisample = this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float');
    const samples = canMultisample ? Math.min(level.samples, this.renderer.capabilities.maxSamples) : 0;
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (target.samples === samples) continue;
      target.samples = samples;
      target.dispose();
    }
    this.bloom.enabled = level.bloom;
    this.smaa.enabled = level.smaa;
    // HDR: over-bright neon and sun, a wider glow on only what's over-bright,
    // tone mapped back into range (gently: colours below the highlights
    // stay as they are).
    this.hdr = level.hdr;
    const glow = level.hdr ? BLOOM_HDR : BLOOM_PLAIN;
    this.bloom.strength = glow.strength;
    this.bloom.radius = glow.radius;
    this.bloom.threshold = glow.threshold;
    (this.bloom.materialHighPassFilter.uniforms.byChannel as { value: number }).value = level.hdr ? 1 : 0;
    this.renderer.toneMapping = level.hdr ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    this.sky?.setHdr(level.hdr);
    this.applyHdrMaterials();
    // The lowest level draws the ground plain.
    this.floorContours = level.bloom || level.pixelRatio > 1;
    if (this.width > 1) this.resize();
  }

  /** Draw the neon over-bright with HDR on (it feeds the glow), as plain colour otherwise. */
  private applyHdrMaterials() {
    const m = this.materials as Partial<Record<string, THREE.MeshBasicMaterial>>;
    m.trackEdge?.color.setScalar(this.hdr ? HDR_EDGE : 1);
    m.now?.color.setScalar(this.hdr ? HDR_NOW : 1);
    m.cursor?.color.setScalar(this.hdr ? HDR_CURSOR : 1);
    this.invalidate();
  }

  /** Distance from the camera to the near point that fits the framed width across the screen. */
  private fitDistance(): number {
    return this.fitDistanceFor(this.framedWidth > 0 ? this.framedWidth : this.fullWidth());
  }

  private fitDistanceFor(width: number): number {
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
    const r = this.viewDistance();
    // Pulled back, the fog recedes with the camera.
    const reach = Math.max(1, 1 / this.zoomLevel);
    fog.near = r + NEAR_UNITS * 0.6 * reach;
    fog.far = r + NEAR_UNITS * 3.2 * reach;
    this.camera.far = fog.far + 20;
    // Keeps depth precise when far out (lane edges sit a hair above lanes).
    this.camera.near = Math.min(50, Math.max(0.1, r * 0.04));
    this.camera.updateProjectionMatrix();
  }

  /** Keep the curve worked out around the camera, for the zoom (the plain shape in a headset). */
  private ensureCurve(camTime: number, now: number) {
    this.curve.follow(camTime, now, this.xrMode ? 0 : exaggerationFor(this.zoomLevel));
  }

  /** World bounds of each day on the curve (recomputed when the curve changes). */
  private boundsOfDay(start: number): THREE.Box3 | null {
    if (this.dayBoundsVersion !== this.curve.version) {
      this.dayBoundsVersion = this.curve.version;
      this.dayBounds.clear();
    }
    let box = this.dayBounds.get(start);
    if (box) return box;
    const end = nextLocalDay(start);
    if (!this.curve.covers(start) && !this.curve.covers(end)) return null;
    box = new THREE.Box3();
    const stepMs = this.curve.stepMs * 4;
    for (let t = start; t <= end + stepMs; t += stepMs) {
      const p = this.curve.frame(Math.min(t, end)).pos;
      box.expandByPoint(this.scratch.set(p.x, p.y, p.z));
    }
    // Room for the widest track (widened when zoomed out), and for what stands on it.
    const reach = Math.max(SAFE_HALF_WIDTH, this.layout.maxExtent) * MAX_WIDEN;
    // Other people's tracks may have sunk far below.
    box.expandByVector(this.scratch.set(reach, 3, reach));
    box.min.y -= this.layout.maxDepth;
    this.dayBounds.set(start, box);
    return box;
  }

  /** World position of a point in a bent group (track space, the world group applied). */
  private bentPosition(obj: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    // Matrices are current (see declutter), and worldInverse with them.
    out.setFromMatrixPosition(obj.matrixWorld);
    out.applyMatrix4(this.worldInverse);
    this.curve.bend(out, this.scroller.current, this.bentScratch);
    return out.set(this.bentScratch.x, this.bentScratch.y, this.bentScratch.z).applyMatrix4(this.world.matrixWorld);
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
    this.stepDrift(dt, now);
    this.scroller.step(dt, now);
    const camTime = this.scroller.current;

    // Nothing moved, nothing is fading or loading, nothing changed: don't
    // draw (now and then anyway, for what follows the clock).
    const still =
      !this.invalidated &&
      !this.animating &&
      camTime === this.drawnTime &&
      this.zoomLevel === this.drawnZoom &&
      t - this.drawnAt < IDLE_REDRAW_MS;
    if (still) {
      this.drewLast = false;
      return;
    }
    this.invalidated = false;

    const framedBefore = this.framedWidth;
    this.framedWidth = stepFramedWidth(
      this.framedWidth,
      framedWidthTarget(this.layout, camTime, this.unitsPerHour, this.fullWidth()),
      dt,
    );
    let animating = Math.abs(this.framedWidth - framedBefore) > 1e-4;
    this.updateOverview();
    this.updateFog();
    this.ensureCurve(camTime, now);
    this.curve.widthScale = this.widthScale();
    this.placeCamera(camTime);
    this.camera.updateMatrixWorld();
    this.world.updateMatrixWorld();
    this.curveTexture.update(this.curve, camTime, this.world.matrixWorld);
    if (this.updateChunks(camTime, now)) animating = true;
    this.updateNow(camTime, now);
    this.updateCursor(camTime);
    this.updateGroupLabels(camTime);
    this.items.setOverview(this.overview);
    // Dots grow with the track.
    this.items.setDotScale(Math.sqrt(this.curve.widthScale));
    // Names only while close enough to read them.
    // (None at all in privacy mode.)
    if (this.privateMode) this.items.updateLabels(camTime, this.unitsPerHour, 0, 0);
    else this.items.updateLabels(camTime, this.unitsPerHour, 2, this.zoomLevel > LABELS_UNTIL_ZOOM ? undefined : 0);
    this.items.updateRecords(camTime, this.unitsPerHour, this.readingSpotAhead(camTime));
    if (this.updatePhotos(camTime, now)) animating = true;
    if (this.declutter(dt)) animating = true;
    if (this.updateSkyAndFloor(camTime)) animating = true;
    this.reportCamera(t, camTime);
    this.composer.render(dt);
    this.animating = animating;
    this.drawnTime = camTime;
    this.drawnZoom = this.zoomLevel;
    this.drawnAt = t;
    // Only frames drawn back to back say how fast drawing is.
    if (this.drewLast) this.quality.sample(dt);
    this.drewLast = true;
  };

  /** Float photos round the track close in; zoomed out, lay them flat in the mosaic. Returns whether any is still fading or gliding. */
  private updatePhotos(camTime: number, now: number): boolean {
    const flatness = photoFlatness(this.zoomLevel);
    const flat = flatness > 0.5;
    // Floating, from just behind the camera; lying flat, from all on screen.
    const range = flat ? this.visibleRange() : { aheadMs: this.aheadMs(), behindMs: (2 / this.unitsPerHour) * HOUR_MS };
    let animating = this.photoCloud.update(camTime, this.unitsPerHour, range.aheadMs, range.behindMs, this.layout, this.camera, {
      bend: (p, out) => this.curve.bend(p, camTime, out),
      frameAt: (ms) => this.curve.frame(ms),
      flatness,
      yaw: this.cameraYaw(camTime),
      level: flatness > 0 ? this.currentMosaicLevel(camTime, now) : undefined,
      // Clear of everyone's tracks beside yours, not just your own.
      clearance: (t, side) => this.layout.outerEdge(t, side),
    });
    // Other people's photos float around their tracks (close in only).
    const U = this.unitsPerHour;
    this.groups.forEach((g, gi) => {
      const cloud = this.groupClouds.get(g.id);
      if (!cloud) return;
      cloud.visible = this.groupPhotosVisible && !flat;
      const edges = (t: number) => this.layout.groupEdges(gi, t);
      const around = { half: (t: number) => Math.abs(edges(t).outer - edges(t).inner) / 2 } as unknown as LaneLayout;
      const side = this.layout.groups[gi]?.side ?? 1;
      const shifted: Vec3 = { x: 0, y: 0, z: 0 };
      const moving = cloud.update(camTime, U, this.aheadMs(), (2 / U) * HOUR_MS, around, this.camera, {
        bend: (p, out) => {
          const t = camTime - (p.z / U) * HOUR_MS;
          const e = edges(t);
          shifted.x = p.x + (e.inner + e.outer) / 2;
          // Their photos sink with their track.
          shifted.y = p.y - e.depth;
          shifted.z = p.z;
          return this.curve.bend(shifted, camTime, out);
        },
        frameAt: (ms) => this.curve.frame(ms),
        flatness: 0,
        yaw: this.cameraYaw(camTime),
        // Outside their track, clear of every track out to the furthest on that side.
        side,
        clearance: (t) => {
          const e = edges(t);
          return this.layout.outerEdge(t, side) - Math.abs((e.inner + e.outer) / 2);
        },
      });
      if (moving) animating = true;
    });
    return animating;
  }

  /** Tell the page the camera's moment, when it moves or zooming changes what's on screen (a few times a second at most). */
  private reportCamera(t: number, camTime: number) {
    const shown = `${this.shownFrom}:${this.shownTo}`;
    if (t - this.lastReported <= 200 || (this.reportedTime === camTime && this.reportedShown === shown)) return;
    this.lastReported = t;
    this.reportedTime = camTime;
    this.reportedShown = shown;
    this.opts.onCameraTime?.(camTime);
  }

  /**
   * Which way the camera faces (a heading): along the track at its moment
   * close in, easing to a fixed direction as it pulls back, so the view
   * doesn't swing round as the switchbacks scroll past.
   */
  private cameraYaw(camTime: number): number {
    return this.curve.frame(camTime).heading * (1 - fixedHeadingFor(this.zoomLevel));
  }

  /** Switch the overview (gems as dots) on or off with the zoom. */
  private updateOverview() {
    this.overview = this.overview
      ? this.zoomLevel < OVERVIEW_FROM_ZOOM * OVERVIEW_HYSTERESIS
      : this.zoomLevel < OVERVIEW_FROM_ZOOM / OVERVIEW_HYSTERESIS;
  }

  /**
   * How much wider than built the track is drawn: zoomed out it widens to
   * fill more of the view, as far as the curve leaves room (its tightest
   * turn and the gap between stretches, for every lane at full width).
   */
  private widthScale(zoom = this.zoomLevel): number {
    if (this.xrMode) return 1;
    // With other people's tracks beside it, the whole spread must fit the curve.
    const half = this.groups.length ? Math.max(trackWidth(this.mainLaneCount()) / 2, this.layout.maxExtent) : trackWidth(this.lanes.length) / 2;
    const room = Math.min((CURVE_MIN_SPACING - 1.5) / (2 * half), (CURVE_MIN_RADIUS * 0.95) / half);
    return widenFor(zoom, room);
  }

  /**
   * The photo mosaic's level for this zoom (see zoom.ts MOSAIC_LEVELS):
   * fixed tile size and reach, laid out on the track as it is at the
   * level's most zoomed-out (widest, most winding), so it fits throughout.
   */
  private currentMosaicLevel(camTime: number, now: number): MosaicLevel | undefined {
    if (this.xrMode) return undefined;
    const index = mosaicLevel(this.zoomLevel, this.levelIndex);
    if (index < 0) return undefined;
    const level = MOSAIC_LEVELS[index];
    const outer = level.until || MIN_ZOOM;
    this.levelIndex = index;
    this.levelCurve.follow(camTime, now, exaggerationFor(outer));
    // Sized for a typical view at this level (framing every lane, so a resize is all that changes it).
    const distance = (this.fitDistanceFor(this.fullWidth()) * CHASE_DISTANCE) / level.zoom;
    const tileLong = Math.min(40, distance * level.tile);
    const reach = distance * 0.45;
    const widthScale = this.widthScale(outer);
    return {
      key: `${index}:${tileLong.toFixed(1)}:${widthScale.toFixed(2)}:${trackEnergyVersion()}`,
      tileLong,
      reach,
      widthScale,
      frameAt: (ms) => this.levelCurve.frame(ms),
      // The level's own stretch (moved only when the camera wanders far), so
      // scrolling doesn't change which photos it lays out.
      from: this.levelCurve.startMs + DAY_MS,
      to: Math.min(now, this.levelCurve.endMs - DAY_MS),
      perDay: level.perDay,
      // All of a day's photos near the camera, its best few at the edge of view.
      shownPerDay: (share) => level.perDay + (level.farPerDay - level.perDay) * Math.min(1, Math.max(0, share) / 0.7),
    };
  }

  /** Conditions for the sky at `ms`: the page's, or a guess from the time zone under a clear sky. */
  private skyAt(ms: number): SkyConditions {
    const given = this.skyConditions?.(ms);
    if (given) return given;
    return {
      latitude: 40,
      longitude: (-new Date(ms).getTimezoneOffset() / 60) * 15,
      code: null,
      nextCode: null,
      hourFraction: 0,
    };
  }

  /**
   * The sky for the camera's moment (time of day and weather, the stars
   * turned to the real sky), and the ground tinted by it. Returns whether
   * the ground still has work to finish (draw again).
   */
  private updateSkyAndFloor(camTime: number): boolean {
    const ar = this.xrMode === 'immersive-ar';
    this.sky.mesh.visible = !ar;
    this.floor.mesh.visible = !this.xrMode;
    if (ar) return false;
    const now = performance.now();
    const here = this.skyAt(camTime);
    const mix = skyMix(camTime, here);
    const next = [camTime - SKY_AHEAD_MS, camTime + SKY_AHEAD_MS].flatMap((ms) => skyMix(ms, this.skyAt(ms)).layers.map((l) => l.key));
    worldToGalactic(camTime, here.latitude, here.longitude, this.galactic);
    this.sky.update(mix, this.galactic, now, next);

    if (this.xrMode) return false;

    // The ground: near black, lifted a little by the sky's light.
    const horizon = this.sky.horizon;
    this.floorBase.set(BACKGROUND).multiplyScalar(1.5).add(this.scratchColour.copy(horizon).multiplyScalar(0.025));
    this.floorLine.copy(this.floorBase).multiplyScalar(2.4).add(this.scratchColour.copy(horizon).multiplyScalar(0.03));
    const fog = this.scene.fog as THREE.Fog;
    // By day, far off it fades into a haze of the sky's horizon colour (as
    // distance does), so dark ground meets a bright horizon without a dark
    // band (kept well under the glow's threshold). By night there's no haze:
    // the ground stays darker than the starry sky, a horizon's silhouette.
    const daylight = THREE.MathUtils.smoothstep(mix.sun.altitude, -8, 4);
    fog.color.copy(this.floorBase).lerp(horizon, HAZE * daylight);
    this.sky.setGround(fog.color);
    const moment = this.curve.frame(camTime).pos;
    const { pending } = this.floor.update({
      curve: this.curve,
      moment,
      y: -FLOOR_BELOW - this.layout.maxDepth,
      fogNear: fog.near,
      fogFar: fog.far,
      base: this.floorBase,
      line: this.floorLine,
      fog: fog.color,
      contours: this.floorContours,
      lanes: this.laneLightSources(),
      lanesKey: this.laneLights.key,
      // Neon lights the ground strongly at night, faintly by day.
      lightStrength: this.floorContours ? NEON_SPILL.night + (NEON_SPILL.day - NEON_SPILL.night) * daylight : 0,
      now,
    });
    return pending;
  }

  /** Each lane as a light on the ground (rebuilt only when the lanes or their layout change). */
  private laneLightSources(): LaneLightSource[] {
    const key = `${this.layoutVersion}|${this.lanes.map((l) => `${l.id}:${l.color}`).join(',')}`;
    if (key !== this.laneLights.key) {
      this.laneLights = {
        key,
        sources: this.lanes.map((l, i) => ({
          offset: (t: number) => this.layout.centre(i, t),
          colour: this.laneColors.get(l.id) ?? new THREE.Color(0x9ca3af),
        })),
      };
    }
    return this.laneLights.sources;
  }

  /**
   * The camera sits behind and above its moment on the track, facing its
   * yaw (see cameraYaw). Pulled back, it rises and tilts toward looking
   * down, keeping its moment low on the screen.
   */
  private placeCamera(camTime: number) {
    const f = this.curve.frame(camTime);
    const yaw = this.cameraYaw(camTime);
    const over = overheadFor(this.zoomLevel);
    const pitch = pitchFor(this.zoomLevel);
    const ndc = CHASE_MOMENT_NDC + (OVERHEAD_MOMENT_NDC - CHASE_MOMENT_NDC) * over;
    // The moment sits this far below the line of sight.
    const below = Math.atan(ndc * Math.tan(THREE.MathUtils.degToRad(VERTICAL_FOV) / 2));
    const r = this.viewDistance();
    const down = pitch + below;
    const back = r * Math.cos(down);
    const up = r * Math.sin(down);
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    this.camera.position.set(f.pos.x - fx * back, f.pos.y + up, f.pos.z - fz * back);
    this.camera.up.set(0, 1, 0);
    const look = this.scratch.set(fx * Math.cos(pitch), -Math.sin(pitch), fz * Math.cos(pitch));
    this.camera.lookAt(look.add(this.camera.position));
  }

  /** Each other person's name, over their track a little ahead of the camera. */
  private updateGroupLabels(camTime: number) {
    const U = this.unitsPerHour;
    const ahead = Math.min(nearHours(U) * 0.35, 6) * HOUR_MS;
    const at = Math.min(camTime + ahead, Date.now());
    this.groups.forEach((g, i) => {
      const label = this.groupLabels.get(g.id);
      if (!label) return;
      const { inner, outer } = this.layout.groupEdges(i, at);
      const p = pointOnTrack(trackFrame(at, camTime, U), (inner + outer) / 2, 0.9 - this.layout.groupEdges(i, at).depth);
      label.position.set(p.x, p.y, p.z);
      label.userData.inRange = !this.xrMode && inner !== outer;
    });
  }

  /** The bar at the camera's moment, as wide as the track there. */
  private updateCursor(camTime: number) {
    const reach = this.layout.half(camTime) + 0.45;
    this.cursor.scale.x = reach;
    this.cursor.visible = !this.xrMode;
    // The hour, faintly, just above the bar's left end: time ticking by as you scroll.
    const text = hourText(camTime);
    if (!this.cursorHour || this.cursorHour.userData.text !== text) {
      if (this.cursorHour) {
        this.world.remove(this.cursorHour);
        disposeLabel(this.cursorHour);
      }
      const label = makeLabel(text, CURSOR_HOUR_STYLE);
      label.userData.text = text;
      label.userData.baseScale = { x: label.scale.x, y: label.scale.y };
      label.material.opacity = CURSOR_HOUR_OPACITY;
      bendObject(label);
      this.world.add(label);
      this.cursorHour = label;
    }
    const label = this.cursorHour;
    // Track space: the camera's moment is z = 0 (the bar's own place). The
    // text sits just clear of the bar, its bottom a hair above it.
    const base = label.userData.baseScale as { x: number; y: number };
    const scale = this.xrMode ? 1 : this.labelScale();
    label.scale.set(base.x * scale, base.y * scale, 1);
    label.position.set(-reach, CURSOR_HOUR_GAP + (base.y * scale) / 2, 0);
    // Shown in a headset too (the bar isn't: you stand on it).
    label.visible = true;
  }

  /** Every text label in the scene: Now, hours, and item names. */
  private labelSprites(): THREE.Sprite[] {
    const sprites: THREE.Sprite[] = [];
    if (this.nowLabel) sprites.push(this.nowLabel);
    if (!this.privateMode) sprites.push(...this.groupLabels.values());
    for (const chunk of this.chunks.values()) sprites.push(...chunk.sprites);
    sprites.push(...this.items.labelSprites());
    return sprites;
  }

  /**
   * Show only labels that don't overlap a more important one on screen
   * (see declutter.ts), fading them in and out.
   */
  private declutter(dt: number): boolean {
    const sprites = this.labelSprites();
    // Text keeps a readable size as the camera moves in and out: sprites
    // are built at scale 1 and resized here.
    const textScale = this.labelScale();
    for (const sprite of sprites) {
      const base = sprite.userData.baseScale as { x: number; y: number } | undefined;
      if (!base) sprite.userData.baseScale = { x: sprite.scale.x, y: sprite.scale.y };
      const b = sprite.userData.baseScale as { x: number; y: number };
      sprite.scale.set(b.x * textScale, b.y * textScale, 1);
    }
    // The frame's one matrix update (the render passes don't do their own).
    this.scene.updateMatrixWorld();
    this.worldInverse.copy(this.world.matrixWorld).invert();

    const candidates: LabelCandidate[] = [];
    const at = new THREE.Vector3();
    sprites.forEach((sprite, id) => {
      if (sprite.userData.inRange === false) return;
      const placed = spriteRect(sprite, this.camera, this.width, this.height, this.scratch, this.bentPosition(sprite, at));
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
    let fading = false;
    sprites.forEach((sprite, id) => {
      const key: string = sprite.userData.labelKey ?? sprite.uuid;
      const show = chosen.has(id);
      const alpha = this.labelFade.get(key)?.alpha ?? 0;
      const target = show ? 1 : 0;
      let next = alpha + (target - alpha) * k;
      // Close enough: settle, so a still scene stops drawing.
      if (Math.abs(target - next) < 0.005) next = target;
      else fading = true;
      seen.set(key, { alpha: next, shown: show });
      sprite.material.opacity = next;
      sprite.visible = next > 0.02;
    });
    this.labelFade = seen;
    return fading;
  }

  private layerContext(): ItemLayerContext {
    return {
      lanes: this.lanes,
      laneIndex: (id: string) => this.lanes.findIndex((l) => l.id === id),
      // Someone else's lane takes the gem shape of the same type on the main track.
      shapeIndex: (id: string) => {
        const own = this.lanes.findIndex((l) => l.id === baseLaneId(id));
        return own >= 0 ? own : this.lanes.findIndex((l) => l.id === id);
      },
      unitsPerHour: this.unitsPerHour,
      extras: this.extras,
      layout: this.layout,
    };
  }

  /** Days to draw: those on screen (in a headset, those within reach). */
  private wantedDays(camTime: number, now: number): number[] {
    const last = nextLocalDay(startOfLocalDay(now));
    if (this.xrMode) {
      const out: number[] = [];
      const to = Math.min(camTime + this.aheadMs(), last);
      for (let day = startOfLocalDay(camTime - this.aheadMs()); day < to; day = nextLocalDay(day)) out.push(day);
      return out;
    }
    this.frustumMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.frustumMatrix);
    const fogFar = (this.scene.fog as THREE.Fog).far;
    const eye = this.camera.position;
    const visible = (day: number) => {
      const box = this.boundsOfDay(day);
      return box !== null && this.frustum.intersectsBox(box) && box.distanceToPoint(eye) < fogFar;
    };
    // Outward from the camera's day both ways, stopping a little after
    // days stop showing (the curve can swing back into view, so allow a gap).
    const out: number[] = [];
    const walk = (from: number, step: (day: number) => number, inRange: (day: number) => boolean) => {
      let misses = 0;
      for (let day = from; inRange(day) && misses < 6 && out.length < MAX_DAYS; day = step(day)) {
        if (visible(day)) {
          out.push(day);
          misses = 0;
        } else misses++;
      }
    };
    const today = startOfLocalDay(camTime);
    const prevDay = (day: number) => startOfLocalDay(day - 1);
    walk(today, nextLocalDay, (day) => day < last && this.curve.covers(day));
    walk(prevDay(today), prevDay, (day) => this.curve.covers(nextLocalDay(day)));
    return out;
  }

  /** Returns whether days are still being built (or were this frame). */
  private updateChunks(camTime: number, now: number): boolean {
    const wanted = new Set(this.wantedDays(camTime, now));
    // Keep the day under the camera even if it's off screen (it holds the cursor's lanes).
    wanted.add(startOfLocalDay(Math.min(camTime, now)));
    this.shownFrom = Math.min(...wanted);
    this.shownTo = nextLocalDay(Math.max(...wanted));

    for (const [start, chunk] of this.chunks) {
      if (!wanted.has(start)) {
        this.disposeChunk(chunk);
        this.chunks.delete(start);
      }
    }

    // Build a few days per frame at most, nearest first, so scrolling fast
    // or zooming out never stalls a frame for long.
    let budget = 3;
    let pending = false;
    const ordered = [...wanted].sort((a, b) => Math.abs(a - camTime) - Math.abs(b - camTime));
    for (const start of ordered) {
      let chunk = this.chunks.get(start);
      if (!chunk) {
        pending = true;
        if (budget <= 0) continue;
        budget--;
        chunk = this.createChunk(start);
        this.chunks.set(start, chunk);
      }
      if (chunk.trackVersion !== this.trackVersion) {
        pending = true;
        if (budget > 0) {
          budget--;
          this.buildTrack(chunk);
        }
      }
      if (chunk.itemsVersion !== this.itemsVersion) {
        pending = true;
        if (budget > 0) {
          budget--;
          this.buildItems(chunk, now);
        }
      }
      if (this.items.needsTick(chunk.items, now)) {
        pending = true;
        this.buildItems(chunk, now);
      }
    }

    const U = this.unitsPerHour;
    for (const chunk of this.chunks.values()) {
      const z = -((chunk.start - camTime) / HOUR_MS) * U;
      chunk.track.position.z = z;
      chunk.items.position.z = z;
    }
    return pending;
  }

  private createChunk(start: number): Chunk {
    const chunk: Chunk = {
      start,
      end: nextLocalDay(start),
      track: new THREE.Group(),
      items: new THREE.Group(),
      trackVersion: -1,
      itemsVersion: -1,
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
  }

  private buildTrack(chunk: Chunk) {
    withSink(this.sinkField(), () => this.buildTrackNow(chunk));
  }

  private buildTrackNow(chunk: Chunk) {
    this.clearTrack(chunk);
    const U = this.unitsPerHour;
    chunk.trackVersion = this.trackVersion;
    const layout = this.layout;
    // Built in parts, then merged into one mesh per material (three draw calls a day).
    const fills: THREE.BufferGeometry[] = [];
    const edges: THREE.BufferGeometry[] = [];
    const marks: THREE.BufferGeometry[] = [];
    // Lanes stop at Now; past it they become the future paths (see updateNow).
    const laneEnd = Math.min(chunk.end, this.nowBuiltAt || Date.now());

    this.lanes.forEach((lane, i) => {
      if (lane.bare || laneEnd <= chunk.start) return;
      // The lane's width follows its check-ins (see LaneLayout).
      const left = (t: number) => layout.centre(i, t) - layout.width(i, t) / 2;
      const right = (t: number) => layout.centre(i, t) + layout.width(i, t) / 2;
      // A tinted lane (e.g. mood) takes its colour from its check-ins.
      const tint = this.tints.get(lane.id);
      const base = this.laneColors.get(lane.id) ?? new THREE.Color('#9ca3af');
      const fillAt = tint ? (t: number) => (tint(t) ?? base).clone().multiplyScalar(TINT_FILL) : undefined;
      const edgeAt = tint ? (t: number) => (tint(t) ?? base).clone().multiplyScalar(0.9) : undefined;
      const fillColor = base.clone().multiplyScalar(PLAIN_FILL);
      const edgeColor = base.clone().multiplyScalar(0.9);
      fills.push(paintGeometry(stripGeometry(chunk.start, laneEnd, chunk.start, U, left, right, 0, false, fillAt), fillColor, FILL_ALPHA));
      edges.push(paintGeometry(stripGeometry(chunk.start, laneEnd, chunk.start, U, left, (t) => left(t) + EDGE, 0.01, false, edgeAt), edgeColor));
      edges.push(paintGeometry(stripGeometry(chunk.start, laneEnd, chunk.start, U, (t) => right(t) - EDGE, right, 0.01, false, edgeAt), edgeColor));
    });

    // Other people's tracks: a faint day line across each.
    this.groups.forEach((g, gi) => {
      if (laneEnd <= chunk.start) return;
      const edgesOf = (t: number) => layout.groupEdges(gi, t);
      const lo = (t: number) => Math.min(edgesOf(t).inner, edgesOf(t).outer);
      const hi = (t: number) => Math.max(edgesOf(t).inner, edgesOf(t).outer);
      const dayMs = (0.06 / U) * HOUR_MS;
      marks.push(paintGeometry(stripGeometry(chunk.start, chunk.start + dayMs, chunk.start, U, lo, hi, 0.015), DAY_LINE_COLOR, 0.35));
    });

    const half = layout.half(chunk.start) + 0.25;
    // Day line at midnight (the date and weather are in the page's top bar).
    marks.push(paintGeometry(crossbarGeometry(chunk.start, chunk.start, U, half, 0.1, 0.02), DAY_LINE_COLOR, 0.85));

    // Hour ticks.
    for (let h = TICK_HOURS; h < 24; h += TICK_HOURS) {
      const d = new Date(chunk.start);
      d.setHours(h, 0, 0, 0);
      const at = d.getTime();
      // No hour lines in the future: it isn't measured time.
      if (at >= laneEnd) break;
      const tickHalf = layout.half(at) + 0.25;
      marks.push(paintGeometry(crossbarGeometry(at, chunk.start, U, tickHalf - 0.2, 0.035), TICK_COLOR, 0.35));
    }
    // Surfaces first, then the lines over them (both see-through).
    const parts: [THREE.BufferGeometry[], THREE.Material, number][] = [
      [fills, this.materials.trackFill, 0],
      [edges, this.materials.trackEdge, 0],
      [marks, this.materials.trackMarks, 1],
    ];
    for (const [list, material, order] of parts) {
      const g = mergeParts(list);
      if (!g) continue;
      chunk.geometries.push(g);
      const mesh = new THREE.Mesh(g, material);
      mesh.renderOrder = order;
      chunk.track.add(mesh);
    }
    bendObject(chunk.track);
  }

  private buildItems(chunk: Chunk, now: number) {
    chunk.itemsVersion = this.itemsVersion;
    withSink(this.sinkField(), () => this.items.buildChunk(chunk.items, chunk.start, chunk.end, now, this.layerContext()));
  }

  /** Other people's tracks sink while you were apart (see LaneLayout.sinkAt); null when there are none. */
  private sinkField(): ((x: number, t: number) => number) | null {
    if (this.groups.length === 0) return null;
    const layout = this.layout;
    return (x, t) => layout.sinkAt(x, t);
  }

  private disposeChunk(chunk: Chunk) {
    this.clearTrack(chunk);
    this.items.clearChunk(chunk.items);
    this.world.remove(chunk.track, chunk.items);
  }

  private clearNow() {
    this.nowGroup.clear();
    this.futureGroup.clear();
    for (const g of this.nowGeometries) g.dispose();
    this.nowGeometries = [];
    if (this.nowLabel) disposeLabel(this.nowLabel);
    this.nowLabel = null;
  }

  /** The glowing line at the present, rebuilt every few seconds as it advances. */
  private updateNow(camTime: number, now: number) {
    const U = this.unitsPerHour;
    if (!this.nowBuiltAt || now - this.nowBuiltAt > 10_000) {
      this.invalidate();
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
      bendObject(this.nowGroup);
      this.buildFuture(now);
      // Today's lanes end at Now: rebuild them to meet the paths.
      const today = this.chunks.get(startOfLocalDay(now));
      if (today) today.trackVersion = -1;
    }
    this.nowGroup.position.z = -((this.nowBuiltAt - camTime) / HOUR_MS) * U;
    // The paths leave Now straight along the track's direction there.
    const f = this.curve.frame(this.nowBuiltAt);
    this.futureGroup.position.set(f.pos.x, f.pos.y, f.pos.z);
    this.futureGroup.rotation.set(0, -f.heading, 0);
    // As wide as the lanes it carries on from.
    this.futureGroup.scale.set(this.curve.widthScale, 1, 1);
  }

  /**
   * Past Now each lane fans out and wanders off on its own path, fading
   * into the distance (see futurePaths.ts). Built in the Now group's space.
   */
  private buildFuture(now: number) {
    const frame = trackFrame(now, now, this.unitsPerHour);
    const seedDay = new Date(now).toDateString();
    // Only the main track's lanes carry on past Now.
    const n = this.mainLaneCount();
    this.lanes.slice(0, n).forEach((lane, i) => {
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
        this.futureGroup.add(mesh);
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
    this.world.quaternion.identity();
    this.camera.layers.disable(LABEL_LAYER);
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
    this.stepDrift(dt, now);
    this.scroller.step(dt, now);
    const camTime = this.scroller.current;

    // The track at your moment sits where you stand, at chest height,
    // running straight ahead of you.
    this.ensureCurve(camTime, now);
    const f = this.curve.frame(camTime);
    const s = this.xrMetresPerUnit;
    this.world.quaternion.setFromAxisAngle(this.scratch.set(0, 1, 0), f.heading);
    this.world.position.set(f.pos.x * s, f.pos.y * s, f.pos.z * s).applyQuaternion(this.world.quaternion).negate();
    this.world.position.y += XR_CHEST_HEIGHT;
    this.world.updateMatrixWorld();
    this.curveTexture.update(this.curve, camTime, this.world.matrixWorld);

    this.updateChunks(camTime, now);
    this.updateNow(camTime, now);
    this.updateCursor(camTime);
    if (this.privateMode) this.items.updateLabels(camTime, U, 0, 0);
    else this.items.updateLabels(camTime, U, NEAR_UNITS * 0.6);
    this.items.updateRecords(camTime, U, XR_READING_SPOT_M / s);
    this.photoCloud.update(camTime, U, this.aheadMs(), this.aheadMs(), this.layout, this.renderer.xr.getCamera(), {
      bend: (p, out) => this.curve.bend(p, camTime, out),
      frameAt: (ms) => this.curve.frame(ms),
      flatness: 0,
      yaw: 0,
    });
    // No screen to declutter: every label in range shows.
    for (const sprite of this.labelSprites()) {
      const base = sprite.userData.baseScale as { x: number; y: number } | undefined;
      if (base) sprite.scale.set(base.x, base.y, 1);
      sprite.material.opacity = 1;
      sprite.visible = sprite.userData.inRange !== false;
    }

    this.updateSkyAndFloor(camTime);
    this.reportCamera(t, camTime);
    this.scene.updateMatrixWorld();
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
    el.addEventListener('click', this.onClick);
  }

  private detachInput() {
    const el = this.renderer.domElement;
    el.removeEventListener('wheel', this.onWheel);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerCancel);
    el.removeEventListener('click', this.onClick);
  }

  /** Pulled back, a drag covers more time. */
  private msPerPixel(): number {
    return msPerPixel(nearHours(this.unitsPerHour) / this.zoomLevel, this.height);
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
    this.tap = null;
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
      // A tap: acted on at the click that follows (see onClick).
      this.tap = moved < 8 && performance.now() - tracked.at < 600 ? { x: tracked.x, y: tracked.y } : null;
    } else if (this.pointers.size === 1) {
      // One finger left after a pinch: continue as a drag from here.
      const [rest] = [...this.pointers.values()];
      this.scroller.dragStart(rest.y, performance.now());
      this.pinchDistance = 0;
    }
  };

  /**
   * A tap picks on the canvas's own click, not as the finger lifts: what
   * it opens (a card, the photo grid) appears after the click is spent,
   * so the click can't land on it.
   */
  private onClick = () => {
    const tap = this.tap;
    this.tap = null;
    if (!tap) return;
    const keys = this.pickAt(tap.x, tap.y);
    this.opts.onPick?.(keys ? { keys, x: tap.x, y: tap.y } : null);
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.scroller.dragEnd(performance.now(), Date.now());
  };

  /**
   * Keys of the check-in(s) under a screen point, or null. Check-ins are
   * picked on screen (see picking.ts); photos, placed on the CPU, are ray
   * cast. A photo in front of the nearest check-in wins.
   */
  private pickAt(x: number, y: number): string[] | null {
    const ndc = new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    let photo: { keys: string[]; depth: number } | null = null;
    const clouds = [this.photoCloud.group, ...[...this.groupClouds.values()].map((c) => c.group)];
    for (const hit of this.raycaster.intersectObjects(clouds, true)) {
      const keys = hit.object.userData.keys as string[] | undefined;
      if (keys?.length && hit.object.parent?.visible) {
        photo = { keys, depth: hit.distance };
        break;
      }
    }
    const camTime = this.scroller.current;
    const groups = [...this.chunks.values()].map((chunk) => ({ shapes: this.items.picksIn(chunk.items), dz: chunk.items.position.z }));
    const item = pickOnScreen(
      x,
      y,
      groups,
      (p, out) => {
        this.curve.bend(p, camTime, this.bentScratch);
        return out.set(this.bentScratch.x, this.bentScratch.y, this.bentScratch.z).applyMatrix4(this.world.matrixWorld);
      },
      this.camera,
      this.width,
      this.height,
    );
    if (photo && (!item || photo.depth < item.depth)) return photo.keys;
    return item?.keys ?? null;
  }
}
