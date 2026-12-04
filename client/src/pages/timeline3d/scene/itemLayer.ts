/**
 * Check-ins on the track: gems for moments (merged into clusters when they
 * crowd together), raised bars for spans, and name labels near the camera.
 */

import * as THREE from 'three';
import { clusterMoments, type Cluster } from '../cluster';
import { HOUR_MS, NEAR_UNITS } from '../timeScale';
import { laneOffset, pointOnTrack, trackFrame, type Vec3 } from '../track';
import { slabGeometry } from './geometry';
import { disposeLabel, makeLabel } from './labels';
import type { TrackItem } from '../items';
import type { LaneSpec } from './TimelineScene';
import type { SceneExtras } from './extras';

export interface ItemLayerContext {
  lanes: LaneSpec[];
  laneIndex: (id: string) => number;
  unitsPerHour: number;
  extras: SceneExtras | null;
  /** Text size multiplier, larger when the camera sits further back (narrow screens). */
  labelScale: number;
}

/** Gem length in world units; moments closer than this merge. */
const GEM_SIZE = 0.55;
const GEM_LIFT = 0.42;
const SPAN_HALF_WIDTH = 0.34;
const SPAN_HEIGHT = 0.14;
/** Names show for items this far ahead of the camera (world units). */
const LABEL_RANGE = NEAR_UNITS * 0.6;
const MAX_LABELS = 36;
/** Rebuild a day holding an ongoing span this often, so it grows toward now. */
const ONGOING_TICK_MS = 60_000;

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

interface DayState {
  disposables: { dispose: () => void }[];
  labels: LabelEntry[];
  ongoing: boolean;
  builtAt: number;
  start: number;
}

/** Deterministic small hash, for a stable twist per gem. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

export class ItemLayer {
  private items: TrackItem[] = [];
  private laneColors = new Map<string, THREE.Color>();
  private gems = gemGeometries();
  private gemMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private spanMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private stageMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private days = new Map<THREE.Group, DayState>();

  setItems(items: TrackItem[]) {
    this.items = [...items].sort((a, b) => a.start - b.start);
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
          emissiveIntensity: 0.6,
          roughness: 0.3,
          metalness: 0.25,
          flatShading: true,
        }),
      );
      this.spanMaterials.set(id, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.05), side: THREE.DoubleSide }));
    }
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
    const n = ctx.lanes.length;
    const state: DayState = { disposables: [], labels: [], ongoing: false, builtAt: now, start };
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
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    for (const [type, list] of byLane) {
      const lane = ctx.laneIndex(type);
      const material = this.gemMaterials.get(type);
      if (!material) continue;
      const mesh = new THREE.InstancedMesh(this.gems[lane % this.gems.length], material, list.length);
      list.forEach((c, i) => {
        const frame = trackFrame(c.at, start, U);
        const size = 1 + 0.22 * Math.log2(c.members.length);
        const p = pointOnTrack(frame, laneOffset(lane, n), GEM_LIFT * size);
        const twist = hash(c.members[0].key);
        euler.set(0.35, twist * Math.PI * 2, 0.15);
        quat.setFromEuler(euler);
        matrix.compose(new THREE.Vector3(p.x, p.y, p.z), quat, new THREE.Vector3(size, size, size));
        mesh.setMatrixAt(i, matrix);
        const first = c.members[0];
        state.labels.push({
          key: first.key,
          text: c.members.length > 1 ? `${first.label} +${c.members.length - 1}` : first.label,
          at: c.at,
          pos: pointOnTrack(frame, laneOffset(lane, n), GEM_LIFT * size + 0.55 * size),
          color: '#f8fafc',
          sprite: null,
        });
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.userData.clusterKeys = list.map((c) => c.members.map((m) => m.key));
      group.add(mesh);
      state.disposables.push(mesh);
    }

    // Spans: raised bars from start to end.
    for (const item of spans) {
      const lane = ctx.laneIndex(item.type);
      const endMs = item.ongoing ? Math.max(item.start, now) : (item.end as number);
      if (item.ongoing) state.ongoing = true;
      const colorAt = ctx.extras?.spanColor?.(item) ?? null;
      const material = colorAt ? this.stageMaterial : this.spanMaterials.get(item.type);
      if (!material) continue;
      const geometry = slabGeometry(item.start, endMs, start, U, laneOffset(lane, n), SPAN_HALF_WIDTH, SPAN_HEIGHT, colorAt ?? undefined);
      state.disposables.push(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.keys = [item.key];
      group.add(mesh);
      const labelAt = item.start;
      state.labels.push({
        key: item.key,
        text: item.label,
        at: labelAt,
        pos: pointOnTrack(trackFrame(labelAt, start, U), laneOffset(lane, n), 0.55),
        color: '#f8fafc',
        sprite: null,
      });
    }

    if (ctx.extras?.buildDay) {
      state.disposables.push(
        ctx.extras.buildDay(group, start, end, {
          laneIndex: ctx.laneIndex,
          laneCount: n,
          unitsPerHour: U,
          laneColor: (id) => this.laneColors.get(id),
        }),
      );
    }
  }

  /**
   * Show names for the items nearest the camera (at most MAX_LABELS), and
   * free the sprites of those that moved out of range.
   */
  updateLabels(camTime: number, unitsPerHour: number, ctx: ItemLayerContext) {
    const candidates: { entry: LabelEntry; group: THREE.Group; ahead: number }[] = [];
    for (const [group, state] of this.days) {
      for (const entry of state.labels) {
        const ahead = ((entry.at - camTime) / HOUR_MS) * unitsPerHour;
        if (ahead > -2 && ahead < LABEL_RANGE) candidates.push({ entry, group, ahead });
        else if (entry.sprite) {
          group.remove(entry.sprite);
          disposeLabel(entry.sprite);
          entry.sprite = null;
        }
      }
    }
    candidates.sort((a, b) => a.ahead - b.ahead);
    candidates.forEach(({ entry, group }, i) => {
      if (i < MAX_LABELS) {
        if (!entry.sprite) {
          entry.sprite = makeLabel(entry.text, {
            color: entry.color,
            background: 'rgba(5, 6, 15, 0.6)',
            fontPx: 40,
            weight: 600,
            height: 0.34 * ctx.labelScale,
          });
          entry.sprite.position.set(entry.pos.x, entry.pos.y, entry.pos.z);
          group.add(entry.sprite);
        }
      } else if (entry.sprite) {
        group.remove(entry.sprite);
        disposeLabel(entry.sprite);
        entry.sprite = null;
      }
    });
  }

  /** Item keys behind a raycast hit, or null when it isn't a check-in. */
  keysForHit(hit: THREE.Intersection): string[] | null {
    const obj = hit.object;
    if ((obj as THREE.InstancedMesh).isInstancedMesh && hit.instanceId !== undefined) {
      const keys = (obj.userData.clusterKeys as string[][] | undefined)?.[hit.instanceId];
      if (keys) return keys;
    }
    const keys = obj.userData.keys as string[] | undefined;
    return keys && keys.length ? keys : null;
  }

  dispose() {
    for (const group of [...this.days.keys()]) this.clearChunk(group);
    for (const g of this.gems) g.dispose();
    for (const m of this.gemMaterials.values()) m.dispose();
    for (const m of this.spanMaterials.values()) m.dispose();
    this.stageMaterial.dispose();
  }
}
