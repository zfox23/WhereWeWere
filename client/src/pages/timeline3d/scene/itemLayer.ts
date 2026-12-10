/**
 * Check-ins on the track: gems for moments (merged into clusters when they
 * crowd together), raised bars for spans, and name labels near the camera.
 */

import * as THREE from 'three';
import { clusterMoments, type Cluster } from '../cluster';
import { HOUR_MS, NEAR_UNITS } from '../timeScale';
import { pointOnTrack, trackFrame, type Vec3 } from '../track';
import type { Interval, LaneLayout } from '../laneLayout';
import { recordAngle, recordQuaternion } from '../records';
import { pinHeadImage } from '../glyphs';
import type { TrackFrame } from '../track';
import { mergeParts, paintGeometry, SLAB_LIFT, slabGeometry, stripGeometry } from './geometry';
import { cssToColor, disposeLabel, LABEL_LAYER, makeLabel } from './labels';
import { LABEL_CLASS } from './declutter';
import { bendObject } from './bend';
import { hash01 } from '../seeded';
import type { TrackItem } from '../items';
import type { LaneSpec } from './TimelineScene';
import type { SceneExtras } from './extras';

export interface ItemLayerContext {
  lanes: LaneSpec[];
  laneIndex: (id: string) => number;
  /** Which gem shape a lane's moments get (default: by lane index). */
  shapeIndex?: (id: string) => number;
  unitsPerHour: number;
  extras: SceneExtras | null;
  /** Lane widths and centres along the track. */
  layout: LaneLayout;
}

/** Gem length in world units; moments closer than this merge. */
const GEM_SIZE = 0.55;
const GEM_LIFT = 0.42;
const SPAN_HALF_WIDTH = 0.34;
const SPAN_HEIGHT = 0.14;
/** The soft dark outline round label text (the track's background colour). */
const LABEL_HALO = 'rgba(5, 6, 15, 0.85)';
/** Names show for items this far ahead of the camera (world units). */
const LABEL_RANGE = NEAR_UNITS * 0.6;
const MAX_LABELS = 36;
/** Rebuild a day holding an ongoing span this often, so it grows toward now. */
const ONGOING_TICK_MS = 60_000;
/** Poster card size (2:3, like a film poster) and thickness. */
const POSTER_W = 0.5;
const POSTER_H = 0.75;
const POSTER_D = 0.05;
/** Size of a moment's dot when zoomed out (pixels). */
const DOT_PX = 5;
/** Size of an icon lying flat on the lane. */
const ICON_SIZE = 0.8;

/**
 * Textures shared between days, loaded once per URL and freed when the
 * last day using one is dropped.
 */
class TextureCache {
  private loader = new THREE.TextureLoader();
  private entries = new Map<string, { texture: THREE.Texture; users: number }>();

  /**
   * `tiled` textures repeat along a bar: v counts the bar's length in
   * widths, so one copy spans (height / width) of the image's own shape,
   * set once the image has loaded.
   */
  acquire(url: string, tiled = false): THREE.Texture {
    const key = `${tiled ? 'tiled' : 'card'}:${url}`;
    let entry = this.entries.get(key);
    if (!entry) {
      const texture = this.loader.load(url, (t) => {
        if (!tiled) return;
        const img = t.image as { width?: number; height?: number } | undefined;
        if (img?.width && img.height) t.repeat.set(1, img.width / img.height);
      });
      texture.colorSpace = THREE.SRGBColorSpace;
      if (tiled) {
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        // Until it loads, assume a 2:3 poster.
        texture.repeat.set(1, 2 / 3);
      }
      entry = { texture, users: 0 };
      this.entries.set(key, entry);
    }
    entry.users++;
    return entry.texture;
  }

  private materials = new Map<string, { material: THREE.MeshBasicMaterial; users: number }>();

  /**
   * A material showing `url`, shared by everything that shows it the same
   * way (so they can draw together): `flat` lies on the lane see-through,
   * `front` is a poster's face, `record` a cover seen from both sides,
   * `strip` a cover repeating along a bar.
   */
  material(url: string, kind: 'flat' | 'front' | 'record' | 'strip'): THREE.MeshBasicMaterial {
    const key = `${kind}:${url}`;
    let entry = this.materials.get(key);
    if (!entry) {
      const map = this.acquire(url, kind === 'strip');
      const material =
        kind === 'flat'
          ? new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide })
          : kind === 'record'
            ? new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
            : new THREE.MeshBasicMaterial({ map });
      entry = { material, users: 0 };
      this.materials.set(key, entry);
    }
    entry.users++;
    return entry.material;
  }

  releaseMaterial(url: string, kind: 'flat' | 'front' | 'record' | 'strip') {
    const key = `${kind}:${url}`;
    const entry = this.materials.get(key);
    if (!entry) return;
    entry.users--;
    if (entry.users > 0) return;
    entry.material.dispose();
    this.materials.delete(key);
    this.release(url, kind === 'strip');
  }

  release(url: string, tiled = false) {
    const key = `${tiled ? 'tiled' : 'card'}:${url}`;
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.users--;
    if (entry.users <= 0) {
      entry.texture.dispose();
      this.entries.delete(key);
    }
  }

  dispose() {
    for (const e of this.materials.values()) e.material.dispose();
    this.materials.clear();
    for (const e of this.entries.values()) e.texture.dispose();
    this.entries.clear();
  }
}

/** What about an item shows on the track (an ongoing span's end follows the clock, so it's left out). */
function itemSignature(it: TrackItem): string {
  return [it.type, it.start, it.ongoing ? 'ongoing' : it.end, it.label, it.image, it.icon, it.pin, it.tint].join('|');
}

function gemGeometries(): THREE.BufferGeometry[] {
  return [
    new THREE.OctahedronGeometry(0.3),
    new THREE.BoxGeometry(0.36, 0.36, 0.36),
    new THREE.TetrahedronGeometry(0.36),
    new THREE.IcosahedronGeometry(0.3),
    new THREE.DodecahedronGeometry(0.3),
    new THREE.CylinderGeometry(0, 0.3, 0.46, 6),
    new THREE.TorusGeometry(0.21, 0.08, 8, 18),
    new THREE.CylinderGeometry(0.26, 0.26, 0.26, 6),
    new THREE.OctahedronGeometry(0.3, 1),
    new THREE.CapsuleGeometry(0.16, 0.24, 4, 8),
  ];
}

interface LabelEntry {
  key: string;
  text: string;
  at: number;
  /** Position in the day group's local space. */
  pos: Vec3;
  color: string;
  sprite: THREE.Sprite | null;
}

/** An album cover on a music bar that tilts up as it passes the reading spot. */
interface RecordEntry {
  mesh: THREE.Mesh;
  /** When its run of plays started (where it's hinged). */
  at: number;
  frame: TrackFrame;
}

/**
 * Something tappable, for picking on screen (bent objects can't be ray
 * cast): points in the day group's track space, joined into a line for a
 * bar, and how far around them (world units) still counts as a hit.
 */
export interface PickShape {
  keys: string[];
  points: Vec3[];
  radius: number;
}

interface DayState {
  records: RecordEntry[];
  picks: PickShape[];
  /** Close-up objects (gems, pins, pictures, records) that give way to dots when zoomed out. */
  detail: THREE.Object3D[];
  dots: THREE.Points | null;
  disposables: { dispose: () => void }[];
  labels: LabelEntry[];
  ongoing: boolean;
  builtAt: number;
  start: number;
}

/** A soft round shadow: opaque in the middle, fading to nothing at the rim. */
function shadowTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n * 2 - 1;
      const dy = (y + 0.5) / n * 2 - 1;
      const r2 = Math.min(1, dx * dx + dy * dy);
      const a = (1 - r2) ** 2;
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(a * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** How dark contact shadows are at their middle, and how far above the lane they lie. */
const SHADOW_OPACITY = 0.6;
const SHADOW_LIFT = 0.035;

export class ItemLayer {
  private items: TrackItem[] = [];
  /** Soft contact shadows under gems and covers (desktops; see setShadows). */
  private shadowsOn = false;
  private shadowTex = shadowTexture();
  private shadowGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: this.shadowTex,
    transparent: true,
    opacity: SHADOW_OPACITY,
    depthWrite: false,
  });
  private laneColors = new Map<string, THREE.Color>();
  private gems = gemGeometries();
  private gemMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private spanMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private stageMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private posterGeometry = new THREE.BoxGeometry(POSTER_W, POSTER_H, POSTER_D);
  /** A record: a square as wide as a bar, hinged on its bottom edge. */
  private recordGeometry = new THREE.PlaneGeometry(SPAN_HALF_WIDTH * 2, SPAN_HALF_WIDTH * 2).translate(0, SPAN_HALF_WIDTH, 0);
  private scratchQuat = new THREE.Quaternion();
  private textures = new TextureCache();
  private days = new Map<THREE.Group, DayState>();
  private dotMaterial = new THREE.PointsMaterial({ size: DOT_PX, sizeAttenuation: false, vertexColors: true });
  private overview = false;

  /** Draw soft contact shadows under gems and covers (set before days are built). */
  setShadows(on: boolean) {
    this.shadowsOn = on;
  }

  /** Each item's signature (see itemSignature), by key, as last set. */
  private signatures = new Map<string, string>();

  /**
   * Set the items; returns the stretches of time whose items changed (each
   * added, removed or changed item's own stretch, widened for a tinted one
   * to the tinted items either side, whose blend it changes), so only
   * those days need building again.
   */
  setItems(items: TrackItem[]): Interval[] {
    const before = this.items;
    this.items = [...items].sort((a, b) => a.start - b.start);
    const signatures = new Map(this.items.map((it) => [it.key, itemSignature(it)]));
    const changed: TrackItem[] = [];
    for (const it of this.items) if (this.signatures.get(it.key) !== signatures.get(it.key)) changed.push(it);
    for (const it of before) if (!signatures.has(it.key)) changed.push(it);
    this.signatures = signatures;
    const out: Interval[] = [];
    for (const it of changed) {
      const range = { start: it.start, end: it.ongoing ? Infinity : it.end ?? it.start };
      if (it.tint) {
        // The lane's colour blends between tinted items: from the one before to the one after.
        const stops = [...before, ...this.items].filter((o) => o.type === it.type && o.tint).map((o) => o.start);
        range.start = Math.max(-Infinity, ...stops.filter((t) => t < it.start));
        const after = stops.filter((t) => t > it.start);
        range.end = after.length ? Math.min(...after) : Infinity;
      }
      out.push(range);
    }
    return out;
  }

  setLaneColors(colors: Map<string, THREE.Color>) {
    this.laneColors = colors;
    for (const m of this.gemMaterials.values()) m.dispose();
    for (const m of this.spanMaterials.values()) m.dispose();
    this.gemMaterials.clear();
    this.spanMaterials.clear();
    for (const [id, color] of colors) {
      this.gemMaterials.set(
        id,
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.3,
          roughness: 0.3,
          metalness: 0.25,
          flatShading: true,
        }),
      );
      this.spanMaterials.set(id, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.8), side: THREE.DoubleSide }));
    }
  }

  /**
   * Busy stretches per lane (for the lane layout): each moment, and each
   * span from start to end. An ongoing span stays busy into the future.
   */
  busyIntervals(laneIds: string[], now: number): Interval[][] {
    const index = new Map(laneIds.map((id, i) => [id, i]));
    const out: Interval[][] = laneIds.map(() => []);
    for (const item of this.items) {
      const i = index.get(item.type);
      if (i === undefined) continue;
      const end = item.ongoing ? now + 24 * HOUR_MS : item.end ?? item.start;
      out[i].push({ start: item.start, end });
    }
    return out;
  }

  /**
   * Lane colour over time from tinted items (e.g. moods): each item's colour
   * from its time on, blending toward the next one's; the last holds. Null
   * before the first one (the lane's own colour), or for a lane without any.
   */
  tintFor(laneId: string): ((t: number) => THREE.Color | null) | null {
    const stops = this.items
      .filter((it) => it.type === laneId && it.tint)
      .map((it) => ({ t: it.start, color: cssToColor(it.tint as string) }));
    if (stops.length === 0) return null;
    return (t: number) => {
      if (t < stops[0].t) return null;
      let lo = 0;
      let hi = stops.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (stops[mid].t <= t) lo = mid;
        else hi = mid - 1;
      }
      const a = stops[lo];
      const b = stops[lo + 1];
      if (!b || b.t <= a.t) return a.color;
      return a.color.clone().lerp(b.color, (t - a.t) / (b.t - a.t));
    };
  }

  /** Items starting in [start, end): binary search on the sorted list. */
  private itemsIn(start: number, end: number): TrackItem[] {
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid].start < start) lo = mid + 1;
      else hi = mid;
    }
    const out: TrackItem[] = [];
    for (let i = lo; i < this.items.length && this.items[i].start < end; i++) out.push(this.items[i]);
    return out;
  }

  clearChunk(group: THREE.Group) {
    const state = this.days.get(group);
    if (state) {
      for (const d of state.disposables) d.dispose();
      for (const l of state.labels) if (l.sprite) disposeLabel(l.sprite);
    }
    this.days.delete(group);
    group.clear();
  }

  needsTick(group: THREE.Group, now: number): boolean {
    const state = this.days.get(group);
    return Boolean(state?.ongoing && now - state.builtAt > ONGOING_TICK_MS);
  }

  buildChunk(group: THREE.Group, start: number, end: number, now: number, ctx: ItemLayerContext) {
    this.clearChunk(group);
    const U = ctx.unitsPerHour;
    const layout = ctx.layout;
    const state: DayState = { records: [], picks: [], detail: [], dots: null, disposables: [], labels: [], ongoing: false, builtAt: now, start };
    this.days.set(group, state);

    const dayItems = this.itemsIn(start, end).filter((it) => ctx.laneIndex(it.type) >= 0);
    const moments = dayItems.filter((it) => it.end === null);
    const spans = dayItems.filter((it) => it.end !== null);

    // Moments: one instanced mesh of gems per lane.
    const gapMs = (GEM_SIZE / U) * HOUR_MS;
    const clusters = clusterMoments(moments, gapMs);
    const byLane = new Map<string, Cluster<TrackItem>[]>();
    for (const c of clusters) {
      const list = byLane.get(c.type);
      if (list) list.push(c);
      else byLane.set(c.type, [c]);
    }
    const matrix = new THREE.Matrix4();
    /** Where shadows lie (on the lane under each gem and cover) and their size across and along. */
    const shadows: { p: Vec3; across: number; along: number }[] = [];
    const dotPositions: Vec3[] = [];
    const dotColors: THREE.Color[] = [];
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    for (const [type, list] of byLane) {
      const lane = ctx.laneIndex(type);
      const material = this.gemMaterials.get(type);
      if (!material) continue;
      // Clusters with an image (a poster, a cover) become picture cards;
      // the rest share one instanced mesh of gems.
      const plain: Cluster<TrackItem>[] = [];
      for (const c of list) {
        const size = 1 + 0.22 * Math.log2(c.members.length);
        const frame = trackFrame(c.at, start, U);
        const centre = layout.centre(lane, c.at);
        const first = c.members[0];
        const image = c.members.find((m) => m.image)?.image ?? null;
        const icon = c.members.find((m) => m.icon)?.icon ?? null;
        const pin = c.members.find((m) => m.pin)?.pin ?? null;
        let top: number;
        // A location's pin (its round head: the category icon in white on
        // the lane's colour) or an icon (e.g. a mood face) lies flat on the
        // lane, upright as seen from the camera, instead of a gem.
        const laneColor = this.laneColors.get(type) ?? new THREE.Color('#9ca3af');
        const flatImage = pin ? pinHeadImage(pin, `#${laneColor.getHexString()}`) : icon;
        if (flatImage) {
          const face = this.textures.material(flatImage, 'flat');
          state.disposables.push({ dispose: () => this.textures.releaseMaterial(flatImage, 'flat') });
          const half = (ICON_SIZE * size) / 2;
          const halfMs = (half / U) * HOUR_MS;
          const flat = stripGeometry(c.at - halfMs, c.at + halfMs, start, U, (t) => layout.centre(lane, t) - half, (t) => layout.centre(lane, t) + half, 0.03, true);
          state.disposables.push(flat);
          const mesh = new THREE.Mesh(flat, face);
          // Drawn with the text, after the glow, in its true colours.
          mesh.layers.set(LABEL_LAYER);
          group.add(mesh);
          state.detail.push(mesh);
          state.picks.push({ keys: c.members.map((m) => m.key), points: [pointOnTrack(frame, centre, 0.03)], radius: half });
          top = 0.45;
        } else if (image) {
          const front = this.textures.material(image, 'front');
          state.disposables.push({ dispose: () => this.textures.releaseMaterial(image, 'front') });
          // Picture on the front and back; the edges in the lane's colour.
          // (Unlit edge material: this pass draws without the scene's lights.)
          const edge = this.spanMaterials.get(type) ?? material;
          const mesh = new THREE.Mesh(this.posterGeometry, [edge, edge, edge, edge, front, front]);
          const lift = POSTER_H / 2 + 0.12;
          const p = pointOnTrack(frame, centre, lift);
          mesh.position.set(p.x, p.y, p.z);
          mesh.scale.setScalar(size);
          // Drawn with the text, after the glow, so the picture stays true.
          mesh.layers.set(LABEL_LAYER);
          group.add(mesh);
          state.detail.push(mesh);
          state.picks.push({ keys: c.members.map((m) => m.key), points: [p], radius: (POSTER_H / 2) * size });
          top = lift + (POSTER_H / 2) * size + 0.2;
          shadows.push({ p: pointOnTrack(frame, centre, SHADOW_LIFT), across: POSTER_W * size * 1.5, along: 0.45 * size });
        } else {
          plain.push(c);
          top = GEM_LIFT * size + 0.55 * size;
          shadows.push({ p: pointOnTrack(frame, centre, SHADOW_LIFT), across: 0.85 * size, along: 0.85 * size });
          state.picks.push({ keys: c.members.map((m) => m.key), points: [pointOnTrack(frame, centre, GEM_LIFT * size)], radius: 0.32 * size });
        }
        dotPositions.push(pointOnTrack(frame, centre, 0.1));
        dotColors.push(this.laneColors.get(type) ?? new THREE.Color('#9ca3af'));
        // Name the cluster after its first member that has a name (nothing
        // when none do: the lane already says what type they are).
        const named = c.members.find((m) => m.label);
        if (named?.label) {
          state.labels.push({
            key: first.key,
            text: c.members.length > 1 ? `${named.label} +${c.members.length - 1}` : named.label,
            at: c.at,
            pos: pointOnTrack(frame, centre, top),
            color: '#f8fafc',
            sprite: null,
          });
        }
      }
      if (plain.length === 0) continue;
      const shape = Math.max(0, ctx.shapeIndex?.(type) ?? lane);
      const mesh = new THREE.InstancedMesh(this.gems[shape % this.gems.length], material, plain.length);
      plain.forEach((c, i) => {
        const frame = trackFrame(c.at, start, U);
        const size = 1 + 0.22 * Math.log2(c.members.length);
        const p = pointOnTrack(frame, layout.centre(lane, c.at), GEM_LIFT * size);
        const twist = hash01(`twist:${c.members[0].key}`);
        euler.set(0.35, twist * Math.PI * 2, 0.15);
        quat.setFromEuler(euler);
        matrix.compose(new THREE.Vector3(p.x, p.y, p.z), quat, new THREE.Vector3(size, size, size));
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      state.detail.push(mesh);
      state.disposables.push(mesh);
    }

    // Soft contact shadows, all of a day's in one draw (close in only).
    if (this.shadowsOn && shadows.length) {
      const mesh = new THREE.InstancedMesh(this.shadowGeometry, this.shadowMaterial, shadows.length);
      const scale = new THREE.Vector3();
      const position = new THREE.Vector3();
      const level = new THREE.Quaternion();
      shadows.forEach((sh, i) => {
        matrix.compose(position.set(sh.p.x, sh.p.y, sh.p.z), level, scale.set(sh.across, 1, sh.along));
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      // Over the lane surfaces, under everything standing on them.
      mesh.renderOrder = 3;
      group.add(mesh);
      state.detail.push(mesh);
      state.disposables.push(mesh);
    }

    // Zoomed out, each moment (or cluster) is a dot in its lane's colour.
    if (dotPositions.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(dotPositions.flatMap((p) => [p.x, p.y, p.z]), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(dotColors.flatMap((c) => [c.r, c.g, c.b]), 3));
      const dots = new THREE.Points(g, this.dotMaterial);
      dots.visible = this.overview;
      group.add(dots);
      state.dots = dots;
      state.disposables.push(g);
    }

    // Spans: raised bars from start to end, all of a day's in one mesh
    // (colour from the vertices: the lane's, or e.g. sleep stages').
    const bars: THREE.BufferGeometry[] = [];
    for (const item of spans) {
      const lane = ctx.laneIndex(item.type);
      const endMs = item.ongoing ? Math.max(item.start, now) : (item.end as number);
      if (item.ongoing) state.ongoing = true;
      const colorAt = ctx.extras?.spanColor?.(item) ?? null;
      const laneMaterial = this.spanMaterials.get(item.type);
      if (!laneMaterial) continue;
      const centre = (t: number) => layout.centre(lane, t);
      const halfWidth = (t: number) => Math.max(0.03, Math.min(SPAN_HALF_WIDTH, layout.width(lane, t) / 2 - 0.08));
      bars.push(paintGeometry(slabGeometry(item.start, endMs, start, U, centre, halfWidth, SPAN_HEIGHT, colorAt ?? undefined), laneMaterial.color));
      // Picked along its length (a point every world unit or so).
      const pickEvery = HOUR_MS / U;
      const points: Vec3[] = [];
      for (let t = item.start; ; t += pickEvery) {
        const at = Math.min(t, endMs);
        points.push(pointOnTrack(trackFrame(at, start, U), centre(at), SLAB_LIFT + SPAN_HEIGHT));
        if (at >= endMs) break;
      }
      state.picks.push({ keys: [item.key], points, radius: SPAN_HALF_WIDTH });
      if (item.image) {
        // The image lies flat on the bar's top, repeating along it at its own
        // shape, upright as seen from the camera (its top toward the present).
        const image = item.image;
        const face = this.textures.material(image, 'strip');
        state.disposables.push({ dispose: () => this.textures.releaseMaterial(image, 'strip') });
        const top = stripGeometry(
          item.start,
          endMs,
          start,
          U,
          (t) => centre(t) - halfWidth(t),
          (t) => centre(t) + halfWidth(t),
          SLAB_LIFT + SPAN_HEIGHT + 0.004,
          true,
        );
        state.disposables.push(top);
        const picture = new THREE.Mesh(top, face);
        // Drawn with the text, after the glow, so the picture stays true.
        picture.layers.set(LABEL_LAYER);
        group.add(picture);
      }
      // Album covers along a music session's bar, like records in a crate.
      const records = ctx.extras?.recordsFor?.(item) ?? null;
      if (records) {
        const size = SPAN_HALF_WIDTH * 2;
        const sizeMs = (size / U) * HOUR_MS;
        const topLift = SLAB_LIFT + SPAN_HEIGHT + 0.006;
        records.forEach((rec, idx) => {
          if (!rec.image) return;
          const image = rec.image;
          const recFrame = trackFrame(rec.start, start, U);
          // The record itself, hinged where the run of plays starts. Each
          // sits a hair above the one before, so stacked records don't fight.
          const face = this.textures.material(image, 'record');
          state.disposables.push({ dispose: () => this.textures.releaseMaterial(image, 'record') });
          const record = new THREE.Mesh(this.recordGeometry, face);
          const p = pointOnTrack(recFrame, centre(rec.start), topLift + idx * 0.002);
          record.position.set(p.x, p.y, p.z);
          record.quaternion.copy(recordQuaternion(recFrame, 0));
          record.renderOrder = idx;
          record.layers.set(LABEL_LAYER);
          group.add(record);
          state.detail.push(record);
          state.records.push({ mesh: record, at: rec.start, frame: recFrame });
          // A run longer than the record goes on showing its cover flat.
          const restFrom = rec.start + sizeMs;
          const restTo = Math.min(rec.end, endMs);
          if (restTo - restFrom > sizeMs * 0.25) {
            const stripFace = this.textures.material(image, 'strip');
            state.disposables.push({ dispose: () => this.textures.releaseMaterial(image, 'strip') });
            const strip = stripGeometry(restFrom, restTo, start, U, (t) => centre(t) - halfWidth(t), (t) => centre(t) + halfWidth(t), SLAB_LIFT + SPAN_HEIGHT + 0.004, true);
            state.disposables.push(strip);
            const rest = new THREE.Mesh(strip, stripFace);
            rest.layers.set(LABEL_LAYER);
            group.add(rest);
          }
        });
      }

      const labelAt = item.start;
      if (item.label) {
        state.labels.push({
          key: item.key,
          text: item.label,
          at: labelAt,
          pos: pointOnTrack(trackFrame(labelAt, start, U), layout.centre(lane, labelAt), 0.55),
          color: '#f8fafc',
          sprite: null,
        });
      }
    }

    const barGeometry = mergeParts(bars);
    if (barGeometry) {
      state.disposables.push(barGeometry);
      group.add(new THREE.Mesh(barGeometry, this.stageMaterial));
    }

    if (ctx.extras?.buildDay) {
      state.disposables.push(
        ctx.extras.buildDay(group, start, end, {
          laneIndex: ctx.laneIndex,
          layout,
          unitsPerHour: U,
          laneColor: (id) => this.laneColors.get(id),
          addRecord: (mesh, at, frame) => {
            state.records.push({ mesh, at, frame });
            state.detail.push(mesh);
          },
        }),
      );
    }
    for (const obj of state.detail) obj.visible = !this.overview;
    bendObject(group);
  }

  /**
   * Zoomed out (overview): moments show as dots, and close-up objects
   * (gems, pins, pictures, records) are hidden. Bars stay.
   */
  setOverview(on: boolean) {
    if (on === this.overview) return;
    this.overview = on;
    for (const state of this.days.values()) {
      for (const obj of state.detail) obj.visible = !on;
      if (state.dots) state.dots.visible = on;
    }
  }

  /** Dot size as a multiple of the usual (they grow as the track widens). */
  setDotScale(scale: number) {
    this.dotMaterial.size = DOT_PX * scale;
  }

  /** Tappable shapes in a day's group (track space, see PickShape). */
  picksIn(group: THREE.Group): PickShape[] {
    return this.days.get(group)?.picks ?? [];
  }

  /**
   * Show names for the items nearest the camera (at most MAX_LABELS), and
   * free the sprites of those that moved out of range.
   */
  updateLabels(camTime: number, unitsPerHour: number, behindUnits = 2, range = LABEL_RANGE) {
    const candidates: { entry: LabelEntry; group: THREE.Group; ahead: number }[] = [];
    for (const [group, state] of this.days) {
      for (const entry of state.labels) {
        const ahead = ((entry.at - camTime) / HOUR_MS) * unitsPerHour;
        if (ahead > -behindUnits && ahead < range) candidates.push({ entry, group, ahead });
        else if (entry.sprite) {
          group.remove(entry.sprite);
          disposeLabel(entry.sprite);
          entry.sprite = null;
        }
      }
    }
    candidates.sort((a, b) => Math.abs(a.ahead) - Math.abs(b.ahead));
    candidates.forEach(({ entry, group }, i) => {
      if (i < MAX_LABELS) {
        if (!entry.sprite) {
          entry.sprite = makeLabel(entry.text, {
            color: entry.color,
            halo: LABEL_HALO,
            weight: 500,
            height: 0.29,
          });
          entry.sprite.position.set(entry.pos.x, entry.pos.y, entry.pos.z);
          entry.sprite.userData.labelClass = LABEL_CLASS.item;
          entry.sprite.userData.labelKey = `item:${entry.key}`;
          bendObject(entry.sprite);
          group.add(entry.sprite);
        }
      } else if (entry.sprite) {
        group.remove(entry.sprite);
        disposeLabel(entry.sprite);
        entry.sprite = null;
      }
    });
  }

  /**
   * Tilt each record by how near it is to the reading spot (`spotAhead`
   * world units ahead of the camera's moment): flat away from it, upright at
   * it. Follows the scroll exactly.
   */
  updateRecords(camTime: number, unitsPerHour: number, spotAhead: number) {
    for (const state of this.days.values()) {
      for (const rec of state.records) {
        const ahead = ((rec.at - camTime) / HOUR_MS) * unitsPerHour;
        rec.mesh.quaternion.copy(recordQuaternion(rec.frame, recordAngle(ahead, spotAhead), this.scratchQuat));
      }
    }
  }

  /** The item name sprites currently in the scene. */
  labelSprites(): THREE.Sprite[] {
    const out: THREE.Sprite[] = [];
    for (const state of this.days.values()) for (const l of state.labels) if (l.sprite) out.push(l.sprite);
    return out;
  }

  dispose() {
    for (const group of [...this.days.keys()]) this.clearChunk(group);
    for (const g of this.gems) g.dispose();
    this.posterGeometry.dispose();
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    this.shadowTex.dispose();
    this.recordGeometry.dispose();
    this.textures.dispose();
    for (const m of this.gemMaterials.values()) m.dispose();
    for (const m of this.spanMaterials.values()) m.dispose();
    this.stageMaterial.dispose();
    this.dotMaterial.dispose();
  }
}
