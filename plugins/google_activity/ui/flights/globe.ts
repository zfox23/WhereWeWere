/**
 * The Flights toy's globe (three.js): a night Earth (Natural Earth outlines,
 * every airport a faint light; client/public/toys/earth-*.webp) under the
 * Milky Way, with
 *   - a blue thread for each route on each day it was searched, lifted in an
 *     arc over the great circle (a little jitter per thread, so a route
 *     searched on many days becomes a bundle of threads),
 *   - a gold tube for each trip taken,
 *   - a dot for each place, sized by the days it was searched.
 * Threads and trips carry their day (days since 1970) so the globe can
 * replay them in order (`setReveal`) or single one day out (`setFocusDay`).
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BACKGROUND = '#060b17';
export const THREAD_BLUE = '#3d8fe6';
export const TRIP_GOLD = '#c8912a';

const DEG = Math.PI / 180;
const ARC_STEPS = 48;

export interface GlobePlace {
  id: string;
  label: string;
  lat: number;
  lng: number;
  days: number;
}

export interface GlobeThread {
  a: string;
  b: string;
  /** Days since 1970-01-01. */
  day: number;
}

export interface GlobeTrip {
  id: string;
  a: string;
  b: string;
  day: number;
}

export interface GlobeHover {
  place: GlobePlace;
  x: number;
  y: number;
}

export function dayNumber(iso: string): number {
  return Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
}

export function latLngToVec3(lat: number, lng: number, r = 1): THREE.Vector3 {
  const phi = (90 - lat) * DEG;
  const theta = (lng + 180) * DEG;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

/** Small deterministic noise in [0, 1). */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Points along the arc from a to b (unit vectors), lifted by `lift` at the middle. */
function arcPoints(a: THREE.Vector3, b: THREE.Vector3, lift: number, steps = ARC_STEPS): THREE.Vector3[] {
  const angle = a.angleTo(b);
  const out: THREE.Vector3[] = [];
  const sin = Math.sin(angle);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p =
      sin < 1e-6
        ? a.clone()
        : a.clone().multiplyScalar(Math.sin((1 - t) * angle) / sin).add(b.clone().multiplyScalar(Math.sin(t * angle) / sin));
    p.normalize().multiplyScalar(1.002 + Math.sin(Math.PI * t) * lift);
    out.push(p);
  }
  return out;
}

function liftFor(a: THREE.Vector3, b: THREE.Vector3): number {
  return 0.03 + 0.3 * (a.angleTo(b) / Math.PI);
}

const THREAD_VERTEX = /* glsl */ `
  attribute float aT;
  attribute float aDay;
  attribute float aA;
  attribute float aB;
  varying float vT;
  varying float vDay;
  varying float vHit;
  uniform float uPlace;
  void main() {
    vT = aT;
    vDay = aDay;
    vHit = (uPlace >= 0.0 && (abs(aA - uPlace) < 0.5 || abs(aB - uPlace) < 0.5)) ? 1.0 : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const THREAD_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uReveal;
  uniform float uFocusDay;
  uniform float uFocusOnly;
  uniform float uPlace;
  uniform float uBase;
  varying float vT;
  varying float vDay;
  varying float vHit;
  void main() {
    // Replay: later days are hidden; the current one draws itself along.
    if (vDay > floor(uReveal) + 0.5) discard;
    if (abs(vDay - floor(uReveal)) < 0.5 && vT > fract(uReveal)) discard;
    float a = uBase;
    if (uFocusDay >= 0.0) {
      bool on = abs(vDay - uFocusDay) < 0.5;
      if (!on && uFocusOnly > 0.5) discard;
      a = on ? 0.95 : 0.03;
    } else if (uPlace >= 0.0) {
      a = vHit > 0.5 ? 0.7 : 0.025;
    }
    // Fade toward the ends a little, so threads lift off the ground.
    a *= 0.55 + 0.45 * sin(3.14159 * vT);
    gl_FragColor = vec4(uColor * a, a);
  }
`;

const ATMOSPHERE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const ATMOSPHERE_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float rim = 1.0 - max(dot(vNormal, vView), 0.0);
    float a = pow(rim, 3.0) * 0.9;
    gl_FragColor = vec4(vec3(0.24, 0.45, 0.85) * a, a);
  }
`;

export interface GlobeOptions {
  /** A smaller globe (the day view): no stars, closer framing. */
  compact?: boolean;
  /** Spin slowly until touched. */
  autoRotate?: boolean;
  onHover?: (hover: GlobeHover | null) => void;
  /** Places with permanent labels (ids). */
  labelled?: string[];
}

export class FlightGlobe {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private host: HTMLElement;
  private labelLayer: HTMLDivElement;
  private earth: THREE.Mesh;
  private stars: THREE.Mesh | null = null;
  private atmosphere: THREE.Mesh;
  private threads: THREE.LineSegments | null = null;
  private trips: THREE.Mesh | null = null;
  private dots: THREE.Points | null = null;
  private threadMaterial: THREE.ShaderMaterial;
  private tripMaterial: THREE.ShaderMaterial;
  private places: GlobePlace[] = [];
  private placeIndex = new Map<string, number>();
  private labels: { el: HTMLDivElement; pos: THREE.Vector3 }[] = [];
  private raf = 0;
  private visible = true;
  private observer: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver;
  private tween: { from: THREE.Vector3; to: THREE.Vector3; start: number; ms: number } | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hovered: number = -1;
  private disposed = false;
  private textures: THREE.Texture[] = [];
  private homeDistance: number;

  constructor(host: HTMLElement, private opts: GlobeOptions = {}) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(BACKGROUND);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    host.appendChild(this.renderer.domElement);

    this.labelLayer = document.createElement('div');
    this.labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';
    host.appendChild(this.labelLayer);

    this.homeDistance = opts.compact ? 2.7 : 3.1;
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200);
    this.camera.position.set(0, 0.6, this.homeDistance);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.45;
    this.controls.zoomSpeed = 0.6;
    this.controls.minDistance = 1.35;
    this.controls.maxDistance = 6;
    this.controls.autoRotate = Boolean(opts.autoRotate) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.addEventListener('start', () => {
      this.controls.autoRotate = false;
      this.tween = null;
    });

    // The Earth.
    const loader = new THREE.TextureLoader();
    const big = Math.max(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1) >= 1800 && !opts.compact;
    const earthTexture = loader.load(`/toys/earth-${big ? 4 : 2}k.webp`, () => this.requestFrame());
    earthTexture.colorSpace = THREE.SRGBColorSpace;
    earthTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.push(earthTexture);
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshBasicMaterial({ map: earthTexture }));
    this.scene.add(this.earth);

    this.atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.06, 64, 48),
      new THREE.ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX,
        fragmentShader: ATMOSPHERE_FRAGMENT,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.scene.add(this.atmosphere);

    if (!opts.compact) {
      const starTexture = loader.load('/skies/stars-2k.webp', () => this.requestFrame());
      starTexture.colorSpace = THREE.SRGBColorSpace;
      this.textures.push(starTexture);
      this.stars = new THREE.Mesh(
        new THREE.SphereGeometry(80, 48, 32),
        new THREE.MeshBasicMaterial({ map: starTexture, side: THREE.BackSide, color: new THREE.Color(0.45, 0.45, 0.5), depthWrite: false }),
      );
      this.stars.rotation.set(1.1, 0.4, 0.6);
      this.scene.add(this.stars);
    }

    this.threadMaterial = new THREE.ShaderMaterial({
      vertexShader: THREAD_VERTEX,
      fragmentShader: THREAD_FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color(THREAD_BLUE).multiplyScalar(1.5) },
        uReveal: { value: 1e9 },
        uFocusDay: { value: -1 },
        uFocusOnly: { value: 0 },
        uPlace: { value: -1 },
        uBase: { value: 0.3 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.tripMaterial = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute float aDay;
        varying float vDay;
        varying vec2 vUv;
        void main() { vDay = aDay; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uReveal;
        uniform float uDim;
        varying float vDay;
        varying vec2 vUv;
        void main() {
          if (vDay > floor(uReveal) + 0.5) discard;
          if (abs(vDay - floor(uReveal)) < 0.5 && vUv.x > fract(uReveal)) discard;
          gl_FragColor = vec4(uColor * uDim, 1.0);
        }
      `,
      uniforms: {
        uColor: { value: new THREE.Color(TRIP_GOLD).multiplyScalar(1.35) },
        uReveal: { value: 1e9 },
        uDim: { value: 1 },
      },
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver((entries) => {
        this.visible = entries.some((e) => e.isIntersecting);
        if (this.visible) this.requestFrame();
      });
      this.observer.observe(host);
    }
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeave);
    this.controls.addEventListener('change', () => this.requestFrame());
    this.resize();
    this.requestFrame();
  }

  // --- Data -------------------------------------------------------------------

  setData(places: GlobePlace[], threads: GlobeThread[], trips: GlobeTrip[]): void {
    this.places = places;
    this.placeIndex = new Map(places.map((p, i) => [p.id, i]));
    const pos = new Map(places.map((p) => [p.id, latLngToVec3(p.lat, p.lng)]));

    // Threads.
    if (this.threads) {
      this.scene.remove(this.threads);
      this.threads.geometry.dispose();
    }
    const segments = threads.length * ARC_STEPS;
    const positions = new Float32Array(segments * 6);
    const at = new Float32Array(segments * 2);
    const days = new Float32Array(segments * 2);
    const aIdx = new Float32Array(segments * 2);
    const bIdx = new Float32Array(segments * 2);
    let v = 0;
    threads.forEach((t, i) => {
      const a = pos.get(t.a);
      const b = pos.get(t.b);
      if (!a || !b) return;
      const lift = liftFor(a, b) * (0.75 + 0.5 * hash01(i + t.day));
      const pts = arcPoints(a, b, lift);
      for (let s = 0; s < ARC_STEPS; s++) {
        for (const k of [s, s + 1]) {
          positions.set([pts[k].x, pts[k].y, pts[k].z], v * 3);
          at[v] = k / ARC_STEPS;
          days[v] = t.day;
          aIdx[v] = this.placeIndex.get(t.a) ?? -1;
          bIdx[v] = this.placeIndex.get(t.b) ?? -1;
          v++;
        }
      }
    });
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, v * 3), 3));
    tg.setAttribute('aT', new THREE.BufferAttribute(at.subarray(0, v), 1));
    tg.setAttribute('aDay', new THREE.BufferAttribute(days.subarray(0, v), 1));
    tg.setAttribute('aA', new THREE.BufferAttribute(aIdx.subarray(0, v), 1));
    tg.setAttribute('aB', new THREE.BufferAttribute(bIdx.subarray(0, v), 1));
    this.threads = new THREE.LineSegments(tg, this.threadMaterial);
    this.threads.frustumCulled = false;
    this.scene.add(this.threads);
    // Many threads add up to a glare; fewer can each be brighter.
    this.threadMaterial.uniforms.uBase.value = Math.min(0.6, Math.max(0.12, 6 / Math.sqrt(Math.max(1, threads.length))));

    this.setTrips(trips, pos);

    // Places.
    if (this.dots) {
      this.scene.remove(this.dots);
      this.dots.geometry.dispose();
      (this.dots.material as THREE.Material).dispose();
    }
    const maxDays = Math.max(1, ...places.map((p) => p.days));
    const dotPos = new Float32Array(places.length * 3);
    const sizes = new Float32Array(places.length);
    places.forEach((p, i) => {
      const q = latLngToVec3(p.lat, p.lng, 1.004);
      dotPos.set([q.x, q.y, q.z], i * 3);
      sizes[i] = 5 + 11 * Math.sqrt(p.days / maxDays);
    });
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
    dg.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.dots = new THREE.Points(
      dg,
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          attribute float aSize;
          uniform float uPixelRatio;
          varying float vFacing;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vec3 n = normalize(normalMatrix * normalize(position));
            vFacing = dot(n, normalize(-mv.xyz));
            gl_PointSize = aSize * uPixelRatio;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vFacing;
          void main() {
            if (vFacing < 0.05) discard;
            vec2 c = gl_PointCoord - 0.5;
            float d = length(c);
            if (d > 0.5) discard;
            float core = smoothstep(0.22, 0.12, d);
            float halo = smoothstep(0.5, 0.15, d) * 0.45;
            vec3 col = mix(vec3(0.55, 0.75, 1.0), vec3(1.0), core);
            gl_FragColor = vec4(col, max(core, halo));
          }
        `,
        uniforms: { uPixelRatio: { value: this.renderer.getPixelRatio() } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.dots.renderOrder = 2;
    this.scene.add(this.dots);

    // Labels for the chosen places.
    this.labelLayer.replaceChildren();
    this.labels = [];
    for (const id of this.opts.labelled ?? []) {
      const p = places.find((x) => x.id === id);
      if (!p) continue;
      const el = document.createElement('div');
      el.textContent = p.label;
      el.style.cssText =
        'position:absolute;left:0;top:0;font:500 11px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:.04em;' +
        'color:rgba(226,232,240,.85);text-shadow:0 1px 3px #000,0 0 8px #000;white-space:nowrap;will-change:transform;';
      this.labelLayer.appendChild(el);
      this.labels.push({ el, pos: latLngToVec3(p.lat, p.lng, 1.004) });
    }
    this.requestFrame();
  }

  private setTrips(trips: GlobeTrip[], pos: Map<string, THREE.Vector3>): void {
    if (this.trips) {
      this.scene.remove(this.trips);
      this.trips.geometry.dispose();
      this.trips = null;
    }
    const parts: THREE.BufferGeometry[] = [];
    trips.forEach((t, i) => {
      const a = pos.get(t.a);
      const b = pos.get(t.b);
      if (!a || !b || a.distanceTo(b) < 1e-4) return;
      const lift = liftFor(a, b) * (1.05 + 0.15 * hash01(i + 7));
      const curve = new THREE.CatmullRomCurve3(arcPoints(a, b, lift, 32));
      const g = new THREE.TubeGeometry(curve, 64, this.opts.compact ? 0.004 : 0.0032, 6, false);
      g.setAttribute('aDay', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(t.day), 1));
      parts.push(g);
    });
    if (!parts.length) return;
    const merged = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    if (!merged) return;
    this.trips = new THREE.Mesh(merged, this.tripMaterial);
    this.trips.renderOrder = 1;
    this.scene.add(this.trips);
  }

  /** Trips can arrive after the rest (they're worked out separately). */
  updateTrips(trips: GlobeTrip[]): void {
    this.setTrips(trips, new Map(this.places.map((p) => [p.id, latLngToVec3(p.lat, p.lng)])));
    this.requestFrame();
  }

  // --- State ------------------------------------------------------------------

  /** Show threads and trips up to this day (fraction = how far today's are drawn); Infinity for all. */
  setReveal(day: number): void {
    const v = Number.isFinite(day) ? day : 1e9;
    this.threadMaterial.uniforms.uReveal.value = v;
    this.tripMaterial.uniforms.uReveal.value = v;
    this.requestFrame();
  }

  /** Bring one day's threads forward (null: all equal). `only` hides the others. */
  setFocusDay(day: number | null, only = false): void {
    this.threadMaterial.uniforms.uFocusDay.value = day ?? -1;
    this.threadMaterial.uniforms.uFocusOnly.value = only ? 1 : 0;
    this.tripMaterial.uniforms.uDim.value = day == null ? 1 : only ? 0.0 : 0.25;
    if (this.trips) this.trips.visible = !(day != null && only);
    this.requestFrame();
  }

  private highlightPlace(index: number): void {
    this.threadMaterial.uniforms.uPlace.value = index;
    this.requestFrame();
  }

  /** Turn to face a point (and optionally zoom), smoothly. */
  focusOn(lat: number, lng: number, distance?: number, ms = 1200): void {
    const d = distance ?? this.camera.position.length();
    const to = latLngToVec3(lat, lng, d);
    this.controls.autoRotate = false;
    this.tween = { from: this.camera.position.clone(), to, start: performance.now(), ms };
    this.requestFrame();
  }

  /** Face the middle of these places, far enough out to show them all. */
  frame(points: { lat: number; lng: number }[], ms = 1200): void {
    if (!points.length) return;
    const sum = new THREE.Vector3();
    for (const p of points) sum.add(latLngToVec3(p.lat, p.lng));
    if (sum.length() < 1e-3) sum.set(0, 0, 1);
    const centre = sum.clone().normalize();
    let spread = 0;
    for (const p of points) spread = Math.max(spread, centre.angleTo(latLngToVec3(p.lat, p.lng)));
    const distance = THREE.MathUtils.clamp(1.6 + spread * 1.6, 1.8, this.opts.compact ? 3.4 : 4);
    const lat = Math.asin(centre.y) / DEG;
    const lng = Math.atan2(centre.z, -centre.x) / DEG - 180;
    this.focusOn(lat, lng, distance, ms);
  }

  zoomBy(factor: number): void {
    const d = THREE.MathUtils.clamp(this.camera.position.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.tween = { from: this.camera.position.clone(), to: this.camera.position.clone().setLength(d), start: performance.now(), ms: 300 };
    this.requestFrame();
  }

  reset(): void {
    this.tween = {
      from: this.camera.position.clone(),
      to: this.camera.position.clone().setLength(this.homeDistance),
      start: performance.now(),
      ms: 600,
    };
    this.requestFrame();
  }

  // --- Rendering --------------------------------------------------------------

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    // Keep the whole globe in view on a tall, narrow screen.
    this.camera.fov = w < h ? 40 * Math.min(1.6, h / w) : 40;
    this.camera.updateProjectionMatrix();
    this.requestFrame();
  }

  private requestFrame = (): void => {
    if (this.raf || this.disposed) return;
    this.raf = requestAnimationFrame(this.frameLoop);
  };

  private frameLoop = (now: number): void => {
    this.raf = 0;
    if (this.disposed) return;
    let animating = false;
    if (this.tween) {
      const t = Math.min(1, (now - this.tween.start) / this.tween.ms);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const fromLen = this.tween.from.length();
      const toLen = this.tween.to.length();
      const dir = this.tween.from.clone().normalize().lerp(this.tween.to.clone().normalize(), e);
      if (dir.lengthSq() < 1e-6) dir.copy(this.tween.to).normalize();
      this.camera.position.copy(dir.normalize().multiplyScalar(fromLen + (toLen - fromLen) * e));
      if (t >= 1) this.tween = null;
      animating = true;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
    // Damping keeps going by itself: controls.update() fires 'change' while the camera still moves.
    if (this.visible && (this.controls.autoRotate || animating)) this.requestFrame();
  };

  private placeLabels(): void {
    if (!this.labels.length) return;
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const camDir = this.camera.position.clone().normalize();
    for (const { el, pos } of this.labels) {
      const facing = pos.clone().normalize().dot(camDir);
      if (facing < 0.25) {
        el.style.opacity = '0';
        continue;
      }
      const p = pos.clone().project(this.camera);
      const x = (p.x * 0.5 + 0.5) * w;
      const y = (-p.y * 0.5 + 0.5) * h;
      el.style.opacity = String(Math.min(1, (facing - 0.25) * 4));
      el.style.transform = `translate(${(x + 8).toFixed(1)}px, ${(y - 6).toFixed(1)}px)`;
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dots || !this.opts.onHover) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.raycaster.params.Points = { threshold: 0.02 * this.camera.position.length() };
    const camDir = this.camera.position.clone().normalize();
    const hit = this.raycaster
      .intersectObject(this.dots)
      .find((h) => h.index != null && latLngToVec3(this.places[h.index].lat, this.places[h.index].lng).dot(camDir) > 0.1);
    const index = hit?.index ?? -1;
    if (index !== this.hovered) {
      this.hovered = index;
      this.highlightPlace(index);
      this.renderer.domElement.style.cursor = index >= 0 ? 'pointer' : '';
    }
    this.opts.onHover(index >= 0 ? { place: this.places[index], x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
  };

  private onPointerLeave = (): void => {
    if (this.hovered >= 0) {
      this.hovered = -1;
      this.highlightPlace(-1);
    }
    this.opts.onHover?.(null);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.observer?.disconnect();
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose?.();
    });
    for (const t of this.textures) t.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }
}
