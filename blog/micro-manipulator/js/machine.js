/* The machine: loads the STL files, puts every part in its place and moves it.
 * Units are mm, z is up. Motor a (1, 2, 3) moves the end effector along x, y, z. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, f) => a + (b - a) * f;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const INK = '#24262b', AXIS_COLOR = [null, '#df5530', '#1f7a99', '#7658a6'];
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- parts ---------- */
const STLS = ['base', 'middle_block', 'motor_mount', 'motor_horn', 'ball_plate', 'cord_collet', 'end_effector'];
const COLOR = { base: '#e6dfcf', middle_block: '#d5cab3', motor_mount: '#efeadd', ball_plate: '#fbfaf6', cord_collet: '#fbfaf6', end_effector: '#33363d', motor: '#55565a', board: '#8d9a8f', chip: '#2d2f33', foot: '#3a3d42', dowel: '#c9cbd0', magnet_north: INK, magnet_south: '#ffffff' };
const GEO = {}, EDGE = {}, paint = {};
let PLACES = [];

function addGeometry(name, positions) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.computeVertexNormals();
  GEO[name] = g; EDGE[name] = new THREE.EdgesGeometry(g, 32);
}
function parseSTL(buffer) {                       // binary STL: 80 byte header, count, then 50 bytes per triangle
  const d = new DataView(buffer), n = d.getUint32(80, true), p = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) p[i * 9 + k] = d.getFloat32(84 + i * 50 + 12 + k * 4, true);
  return p;
}
async function loadParts() {
  const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r; };
  const [data] = await Promise.all([get('data/assembly.json').then(r => r.json()),
    ...STLS.map(async n => addGeometry(n, parseSTL(await (await get(`stl/${n}.stl`)).arrayBuffer())))]);
  for (const [n, p] of Object.entries(data.bought)) addGeometry(n, new Float32Array(p));
  GEO.magnet_south = GEO.magnet_north; EDGE.magnet_south = EDGE.magnet_north;
  PLACES = data.parts;
}
const material = c => paint[c] || (paint[c] = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: 0.82, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
const penLine = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.42 });
const BRASS = '#cf9f3c', CORD = '#24262b', STEEL = '#d9dce0', STOP = '#f0b9a6';

function solid(geometry, color, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material(color));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function part(name, parent, color = COLOR[name]) {
  const m = solid(GEO[name], color, parent); m.add(new THREE.LineSegments(EDGE[name], penLine)); return m;
}
const group = parent => { const g = new THREE.Group(); parent.add(g); return g; };
const SPHERE = new THREE.SphereGeometry(1, 28, 18);
const rodGeometry = (r, l) => new THREE.CylinderGeometry(r, r, l, 24).rotateX(Math.PI / 2);
const UNIT_CORD = new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2);

/* ---------- one rod joint, plate back at z = 0 ---------- */
const BALL_Z = 2.066, ROD_Z = 2.727, OVAL_Z = ROD_Z + 10, SEAT = OVAL_Z + 3, HOLE = 2.25, SLOT = 2.45, PITCH = 8.5;

function ballPlate(parent) {
  const g = group(parent); part('ball_plate', g);
  for (const s of [1, -1]) {
    solid(SPHERE, STEEL, g, s * PITCH, 0, BALL_Z);
    const c = solid(UNIT_CORD, CORD, g, s * PITCH, 0, -0.5); c.rotation.x = Math.PI / 2; c.scale.z = 2 * HOLE;
  }
  return g;
}

/* ---------- where the horns must be for a wanted position of the end effector ---------- */
const turn = (v, a) => a === 1 ? V(...v) : a === 2 ? V(v[2], v[0], v[1]) : V(v[1], v[2], v[0]);   // motor 1 -> 2 -> 3
const ARM = [1, 2, 3].map(a => ({
  a, d: turn([1, 0, 0], a), e: turn([0, 1, 0], a), n: turn([0, 0, 1], a),   // along the rods, along the lever, motor shaft
  C: turn([-21.5, 21, 52.1], a), S: turn([50.99, 36.06, 52.06], a),           // shaft centre, middle of the stage's two balls
}));
const LEVER = Math.hypot(0.17, 15), LEVER0 = Math.atan2(0.17, 15), ROD = 72.32;   // between ball centres
function hornAngle(arm, p) {
  const w = arm.S.clone().add(p).sub(arm.C), d = w.dot(arm.d), e = w.dot(arm.e);
  const k = (w.lengthSq() + LEVER * LEVER - ROD * ROD) / (2 * LEVER * Math.hypot(d, e));
  return Math.atan2(d, e) - Math.acos(clamp(k, -1, 1)) - LEVER0;
}

class Machine {
  constructor(scene) {
    this.root = group(scene);
    this.frame = {}; for (const k of ['block', 'base']) this.frame[k] = group(this.root);
    this.units = []; this.horns = []; this.arms = [];
    this.moving = group(this.root);                                         // end effector and rods
    this.stage = group(this.moving);
    for (const arm of ARM) {
      this.units[arm.a] = group(this.root);
      const h = this.horns[arm.a] = group(this.root); h.position.copy(arm.C);
      const g = this.arms[arm.a] = group(this.moving);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(arm.n, arm.e.clone().negate(), arm.d));
      g.q = q; g.plateHorn = ballPlate(g); g.plateStage = ballPlate(g);
      g.plateStage.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(arm.n, arm.e, arm.d.clone().negate()));
      g.rods = [1, -1].map(s => {
        const r = group(g); r.side = s; const mid = ROD / 2;
        solid(rodGeometry(1.25, 71), BRASS, r, 0, 0, mid);
        for (const end of [0, 1]) {
          const o = part('cord_collet', r); o.position.z = end ? ROD - (SEAT - BALL_Z) : OVAL_Z - BALL_Z;
          for (const y of [SLOT, -SLOT]) {
            const z = SEAT - BALL_Z, dir = end ? -1 : 1, at = v => end ? ROD - v : v;
            solid(SPHERE, STOP, r, 1.5, y, at(z + 1));
            const c = solid(UNIT_CORD, CORD, r, 0, y, at(z - 0.3)); c.scale.z = 5.4;
          }
        }
        return r;
      });
      g.cords = Array.from({ length: 8 }, () => solid(UNIT_CORD, CORD, g));
    }
    const M = new THREE.Matrix4();
    for (const p of PLACES) {
      M.fromArray(p.M);
      let to = { mount: this.units, motor: this.units, encoder: this.units }[p.g]?.[p.a], color = COLOR[p.m];
      if (p.g === 'block') to = this.frame.block;
      if (p.g === 'base' || p.g === 'foot') to = this.frame.base;
      if (p.g === 'stage') to = this.stage;
      if (/^(horn|limit_pin|magnet)/.test(p.g)) { to = this.horns[p.a]; M.premultiply(new THREE.Matrix4().makeTranslation(...ARM[p.a - 1].C.clone().negate().toArray())); }
      if (p.g === 'horn') color = AXIS_COLOR[p.a];
      const m = part(p.m, to, color); M.decompose(m.position, m.quaternion, m.scale);
    }
    this.pose(V());
  }
  /* p: end effector away from its rest position. extra: horn turns added when the rods are off */
  pose(p, extra = [0, 0, 0]) {
    this.stage.position.copy(p); this.angles = [];
    for (const arm of ARM) {
      const f = hornAngle(arm, p), g = this.arms[arm.a], R = new THREE.Quaternion().setFromAxisAngle(arm.n, -f);
      this.angles.push(f);
      this.horns[arm.a].quaternion.setFromAxisAngle(arm.n, -(f + extra[arm.a - 1]));
      const lever = arm.d.clone().multiplyScalar(0.17).addScaledVector(arm.e, 15).applyQuaternion(R);
      const B = arm.C.clone().add(lever), S = arm.S.clone().add(p), dir = S.clone().sub(B).normalize();
      g.plateHorn.quaternion.copy(R).multiply(g.q);
      g.plateHorn.position.copy(B).sub(V(0, 0, BALL_Z).applyQuaternion(g.plateHorn.quaternion));
      g.plateStage.position.copy(S).sub(V(0, 0, BALL_Z).applyQuaternion(g.plateStage.quaternion));
      const tilt = new THREE.Quaternion().setFromUnitVectors(arm.d, dir).multiply(g.q);
      let i = 0;
      for (const r of g.rods) {
        r.quaternion.copy(tilt); r.position.copy(B).addScaledVector(arm.n, r.side * PITCH);
        for (const end of [0, 1]) for (const s of [1, -1]) {               // cord from the plate hole to the slot
          const plate = end ? g.plateStage : g.plateHorn, z = OVAL_Z - BALL_Z;
          const from = V(r.side * PITCH, (end ? -s : s) * HOLE, 0).applyQuaternion(plate.quaternion).add(plate.position);
          const to = V(0, s * SLOT, end ? ROD - z : z).applyQuaternion(r.quaternion).add(r.position);
          const c = g.cords[i++]; c.position.copy(from).lerp(to, 0.5); c.scale.z = from.distanceTo(to);
          c.quaternion.setFromUnitVectors(V(0, 0, 1), to.sub(from).normalize());
        }
      }
    }
  }
}

/* ---------- a drawing surface: isometric camera, soft light, labels ---------- */
const VIEWS = [];
class View {
  constructor(id, { shadow = true } = {}) {
    this.el = document.getElementById(id); this.tags = {}; this.seen = false; this.w = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.shadowMap.enabled = shadow; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.el.append(this.renderer.domElement);
    this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000); this.camera.up.set(0, 0, 1);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#d9cdb8', 0.62));
    const sun = this.sun = new THREE.DirectionalLight('#fff6e6', 0.5); sun.position.set(90, 190, 300); sun.castShadow = shadow;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
    Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 700 });
    this.scene.add(sun, sun.target);
    new IntersectionObserver(e => { this.seen = e[e.length - 1].isIntersecting; }, { rootMargin: '80px' }).observe(this.el);
    VIEWS.push(this);
  }
  ground(z) {
    const g = this.floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ color: '#4b3f2a', opacity: 0.13 }));
    g.position.z = z; g.receiveShadow = true; this.scene.add(g);
  }
  /* target, half: mm shown above and below it, az and el in degrees (45 and 35.26 is isometric), shift: part of the width */
  look({ t, half, az = 45, el = 35.264, shift = 0, rise = 0 }) {
    const w = this.el.clientWidth, h = this.el.clientHeight, a = w / h, c = this.camera;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); }
    const H = half * Math.max(1, 1.02 / a), W = H * a;
    c.left = -W - shift * 2 * W; c.right = W - shift * 2 * W; c.top = H - rise * 2 * H; c.bottom = -H - rise * 2 * H; c.updateProjectionMatrix();
    const A = az * Math.PI / 180, E = el * Math.PI / 180;
    c.position.set(Math.cos(A) * Math.cos(E), Math.sin(A) * Math.cos(E), Math.sin(E)).multiplyScalar(700).add(V(...t)); c.lookAt(...t); c.updateMatrixWorld();
  }
  screen(v) { const p = v.clone().project(this.camera); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h]; }
  tag(text, v) {
    let e = this.tags[text];
    if (!e) { e = this.tags[text] = document.createElement('div'); e.className = 'tag'; e.textContent = text; this.el.append(e); }
    e.at = v;
  }
  render() {
    this.renderer.render(this.scene, this.camera);
    for (const e of Object.values(this.tags)) {
      e.hidden = !e.at; if (!e.at) continue;
      const [x, y] = this.screen(e.at); e.style.transform = `translate(${clamp(x + 10, 0, this.w - e.offsetWidth)}px, ${y - 14}px)`; e.at = null;
    }
  }
}
/* 2D canvas that stays sharp; returns [context, width, height] */
function paper(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(2, devicePixelRatio), c = canvas.getContext('2d');
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'; return [c, w, h];
}
