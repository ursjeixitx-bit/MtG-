import { THREE, G, Batch, MAT, Audio_, rnd, irnd, pick, clamp, dist, angDiff } from './core.js';
import { W, onLand, collide, nearestNode, path } from './world.js';
import { makeModel, outfit, play } from './people.js';

let scene;
export const setScene = s => { scene = s; };

/* ================= personnages ================= */
const cache = new Map();
const part = (key, fn) => { if (!cache.has(key)) { const b = new Batch(); fn(b); cache.set(key, b.geo()); } return cache.get(key); };

export class Human {
  constructor(x, z, look, o = {}) {
    const [key, tint] = outfit(look);
    this.mesh = makeModel(key, tint); scene.add(this.mesh);
    this.x = x; this.z = z; this.y = 0; this.a = rnd(0, 6.28); this.hp = o.hp || 40;
    this.kind = o.kind || 'civil'; this.gang = o.gang; this.walk = 0; this.down = 0; this.cool = rnd(0, 1); this.atk = 0;
    this.home = o.home; this.wp = 0; this.fear = 0; this.named = o.named; this.speed = o.speed || rnd(1.2, 1.8);
    this.run = false; this.gun = this.kind === 'cop';
    this.sync(); G.humans.push(this);
  }
  remove() { scene.remove(this.mesh); this.dead = true; }
  move(dx, dz, dt, sp) {
    this.x += dx * sp * dt; this.z += dz * sp * dt;
    collide(this, .4); this.a = Math.atan2(dx, dz); this.moving = true; this.run = sp > 2.6;
  }
  sync() {
    const u = this.mesh.userData, dt = Math.min(.1, Math.max(0, G.t - u.t)); u.t = G.t;
    this.mesh.position.set(this.x, this.y, this.z); this.mesh.rotation.y = this.a;
    if (this.down > 0) play(this.mesh, 'Death', .1, true);
    else if (this.atk > 0) play(this.mesh, this.gun ? 'Idle_Gun_Shoot' : 'Punch_Right', .05);
    else play(this.mesh, this.moving ? (this.run ? 'Run' : 'Walk') : this.waving ? 'Wave' : 'Idle');
    u.mixer.update(dt);
  }
}

/* ================= véhicules ================= */
export const VTYPES = {
  berline: { max: 26, acc: 13, turn: 2.0, hp: 100, len: 4.4, wid: 2.1 },
  sport: { max: 38, acc: 20, turn: 2.3, hp: 90, len: 4.3, wid: 2.1 },
  taxi: { max: 28, acc: 14, turn: 2.1, hp: 100, len: 4.4, wid: 2.1 },
  police: { max: 31, acc: 16, turn: 2.3, hp: 140, len: 4.4, wid: 2.1 },
  ambulance: { max: 27, acc: 12, turn: 1.9, hp: 160, len: 5, wid: 2.3 },
  camion: { max: 22, acc: 9, turn: 1.7, hp: 220, len: 5.6, wid: 2.4 },
  moto: { max: 34, acc: 19, turn: 2.8, hp: 55, len: 2.2, wid: .8 },
  velo: { max: 11, acc: 6, turn: 3, hp: 30, len: 1.8, wid: .6 },
  bateau: { max: 22, acc: 9, turn: 1.6, hp: 140, len: 6, wid: 2.6, boat: true },
  helico: { max: 30, acc: 12, turn: 1.8, hp: 140, len: 6, wid: 2.4, heli: true }
};
const PAINT = ['#e74c3c', '#2e86de', '#f5f6fa', '#222831', '#10ac84', '#ff9f43', '#8e44ad', '#c8d6e5'];

/* formes réalistes : profil de côté extrudé avec bords arrondis, roues rondes, vitres */
const WHEEL = new THREE.CylinderGeometry(1, 1, 1, 16), BALL = new THREE.SphereGeometry(1, 12, 8);
export const PAINT_MAT = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#667788', shininess: 60 });
function profile(pts, width, bevel = .1) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) p.length === 4 ? sh.quadraticCurveTo(...p) : sh.lineTo(p[0], p[1]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.rotateY(-Math.PI / 2); g.translate(width / 2 - bevel, 0, 0); return g;
}
function wheel(b, x, z, r, rim) {
  const s = Math.sign(x) || 1, o = { rz: Math.PI / 2 };
  b.add(WHEEL, x, r, z, '#141417', { ...o, sx: r, sy: .3, sz: r });
  b.add(WHEEL, x + s * .16, r, z, rim, { ...o, sx: r * .62, sy: .04, sz: r * .62 });
  b.add(WHEEL, x + s * .19, r, z, '#3a3d44', { ...o, sx: r * .2, sy: .05, sz: r * .2 });
}
function vehicleGeo(type, c, tune) {
  return part('v' + type + c + JSON.stringify(tune || 0), b => {
    const T = VTYPES[type], L = T.len, w = T.wid, h = L / 2, rim = tune?.jantes ? '#ffd33d' : '#cdd2da';
    if (type === 'moto' || type === 'velo') {
      const bike = type === 'velo';
      for (const z of [h - .38, -h + .38]) { wheel(b, .001, z, .36, rim); }
      b.add(profile([[-h * .7, .6], [h * .4, .55], [h * .55, .95, h * .1, 1], [-h * .2, .9], [-h * .75, .98]], bike ? .08 : .42, .04), 0, 0, 0, c);
      b.box(0, .98, -.3, .26, .1, .7, '#111').box(0, 1.18, h - .55, .85, .06, .06, '#333').box(0, .75, h - .42, .1, .8, .1, '#9aa0a8', { rx: -.3 });
      if (!bike) b.add(WHEEL, .22, .42, -.6, '#b8bcc4', { rx: Math.PI / 2, sx: .08, sy: .9, sz: .08 }).add(BALL, 0, .98, h - .5, '#fff6c2', { sx: .13, sy: .13, sz: .08 });
      return;
    }
    if (type === 'bateau') {
      b.add(profile([[-h, -.6], [h * .6, -.6], [h, .25, h * .92, -.45], [-h, .25]], w, .14), 0, 0, 0, c);
      b.box(0, .34, -.5, w * .82, .1, L * .7, '#c99b6a').add(profile([[.4, .35], [1.1, .35], [.5, .95], [.4, .95]], w * .72, .03), 0, 0, 0, '#9fd3f0');
      for (const z of [-.6, -1.8]) b.box(0, .6, z, w * .66, .45, .45, '#f4efe6');
      b.box(0, .3, -h - .15, .55, .8, .45, '#2c2f35');
      return;
    }
    if (type === 'helico') {
      b.add(BALL, 0, 1.55, .4, c, { sx: w * .52, sy: .95, sz: 1.9 }).add(BALL, 0, 1.7, 1.15, '#8fc6e8', { sx: w * .47, sy: .72, sz: 1.2 });
      b.add(WHEEL, 0, 1.75, -2.7, c, { rx: Math.PI / 2, sx: .22, sy: 3.4, sz: .22 }).box(0, 2.35, -4.3, .1, 1.4, .6, c).box(0, 2.45, .4, .25, .45, .25, '#333');
      for (const s of [-1, 1]) { b.add(WHEEL, s, .12, .4, '#2c2f35', { rx: Math.PI / 2, sx: .08, sy: 3.6, sz: .08 }); for (const z of [1.2, -.4]) b.box(s * .85, .45, z, .08, .9, .08, '#2c2f35', { rz: s * .45 }); }
      return;
    }
    const lift = tune?.susp ? -.07 : 0, van = type === 'ambulance' || type === 'camion', sport = type === 'sport', y = lift;
    const wr = type === 'camion' ? .48 : .38;
    if (van) {
      b.add(profile([[h - 2, .5], [h, .5], [h, 1.3], [h - .35, 1.45, h, 1.45], [h - .75, 2.35], [h - 2, 2.35]], w, .12), 0, y, 0, c);
      b.add(profile([[h - .72, 1.5], [h - .42, 1.5], [h - .8, 2.15], [h - 1.55, 2.15], [h - 1.55, 1.5]], w + .02, .02), 0, y, .02, '#2d4560');
      b.box(0, 1.65, -1.05 - (L - 5) / 4, w + .06, 2, L - 2.3, type === 'camion' ? '#d5d8de' : '#ffffff');
      b.box(0, .62, -.1, w * .8, .3, L - .2, '#2c2f35');
      if (type === 'ambulance') { for (const s of [-1, 1]) b.box(s * (w / 2 + .04), 1.55, -1, .02, .32, L - 2.5, '#d8262f').box(s * (w / 2 + .05), 1.95, -1, .02, .8, .26, '#d8262f').box(s * (w / 2 + .05), 1.95, -1, .02, .26, .8, '#d8262f'); b.box(0, 2.48, h - 1.3, 1.2, .16, .35, '#f33'); }
    } else {
      const nose = sport ? .82 : .95, roof = sport ? 1.38 : 1.62;
      b.add(profile([[-h, .42], [h - .15, .42], [h, .72, h, .45], [h - .7, nose, h - .05, nose - .05], [.75, nose + .08], [-h + .75, nose + .12], [-h, .85, -h + .02, nose + .15]], w, .14), 0, y, 0, c);
      /* vitres puis toit */
      b.add(profile([[.95, nose + .05], [.25, roof - .06], [sport ? -.55 : -.95, roof - .06], [sport ? -1.45 : -1.5, nose + .08]], w - .22, .06), 0, y, 0, '#2d4560');
      b.add(profile([[.32, roof - .1], [.12, roof + .04, .28, roof + .04], [sport ? -.5 : -.9, roof + .04], [sport ? -.72 : -1.1, roof - .1]], w - .18, .05), 0, y, 0, c);
      b.box(0, (nose + roof) / 2 + y, -.3, w - .2, roof - nose, .1, c);
      for (const s of [-1, 1]) b.box(s * (w / 2 + .1), nose + .12 + y, .8, .24, .15, .12, c).box(s * (w / 2 + .005), .8 + y, -.05, .01, .5, .02, '#00000040').box(s * (w / 2 + .012), .93 + y, -.45, .02, .05, .22, '#cdd2da');
    }
    for (const x of [-w / 2 + .12, w / 2 - .12]) for (const z of [h - .82, -h + .82]) wheel(b, x, z, wr, rim);
    for (const x of [-w * .3, w * .3]) b.add(BALL, x, .72 + y, h + .02, '#fff6c2', { sx: .22, sy: .1, sz: .08 }).box(x, .78 + y, -h - .12, .42, .14, .05, '#ff2a2a');
    b.box(0, .66 + y, h + .12, w * .34, .18, .04, '#16181d').box(0, .5 + y, h + .07, w * .92, .16, .12, '#23262c').box(0, .5 + y, -h - .07, w * .92, .16, .12, '#23262c');
    b.box(0, .62 + y, -h - .14, .55, .16, .02, '#f5f5f0').box(0, .5 + y, h + .15, .55, .14, .02, '#f5f5f0');
    if (type === 'police') { b.box(0, 1.72, -.35, 1.2, .08, .32, '#222').box(-.33, 1.83, -.35, .5, .16, .3, '#e11').box(.33, 1.83, -.35, .5, .16, .3, '#15f'); for (const s of [-1, 1]) b.box(s * (w / 2 + .02), .75, -.1, .02, .34, 1.9, '#f4f6fa'); }
    if (type === 'taxi') { b.box(0, 1.77, -.35, .7, .2, .28, '#111'); for (const s of [-1, 1]) for (let k = -5; k < 5; k++) b.box(s * (w / 2 + .02), .82, k * .22 + .1, .02, .12, .11, '#111'); }
    if (sport || tune?.aileron) b.box(0, 1.27, -h + .22, w * .92, .07, .4, c).box(-.65, 1.14, -h + .22, .09, .24, .18, '#16181d').box(.65, 1.14, -h + .22, .09, .24, .18, '#16181d');
    if (tune?.kit) b.box(0, .4, 0, w + .14, .12, L - .1, '#16181d');
    if (tune?.neon) b.box(0, .24, 0, w + .1, .05, L * .7, '#39ffd2');
    if (tune?.turbo) b.box(0, 1.02, h - .95, .55, .14, .7, '#16181d');
    if (tune?.armor) for (const s of [-1, 1]) b.box(s * (w / 2 + .04), .72, 0, .07, .34, L * .5, '#6b7078');
  });
}

export class Vehicle {
  constructor(type, x, z, a = 0, color, tune) {
    this.type = type; this.T = VTYPES[type]; this.x = x; this.z = z; this.a = a; this.y = 0; this.v = 0;
    this.color = color || ({ police: '#1d2a4a', taxi: '#ffd21e', ambulance: '#ffffff', helico: '#2d6a9f', bateau: '#e8e8f0' }[type] || pick(PAINT));
    this.tune = tune; this.hp = this.T.hp + (tune?.armor ? 80 : 0); this.fuel = 100;
    this.mesh = new THREE.Group();
    this.body = new THREE.Mesh(vehicleGeo(type, this.color, tune), PAINT_MAT); this.body.castShadow = this.body.receiveShadow = true; this.mesh.add(this.body);
    if (type === 'helico') { this.rotor = new THREE.Mesh(part('rotor', b => b.box(0, 0, 0, 9, .05, .3, '#222').box(0, 0, 0, .3, .05, 9, '#222')), MAT); this.rotor.position.set(0, 2.8, .4); this.mesh.add(this.rotor); }
    scene.add(this.mesh); this.ai = null; this.driver = null; this.fire = 0; this.sync(); G.cars.push(this);
  }
  remove() { scene.remove(this.mesh); this.dead = true; }
  repaint() { this.body.geometry = vehicleGeo(this.type, this.color, this.tune); }
  sync() { this.mesh.position.set(this.x, this.y, this.z); this.mesh.rotation.y = this.a; }
  damage(d) {
    if (this.wreck) return;
    this.hp -= d;
    if (this.hp < this.T.hp * .5) { this.body.rotation.z = .05; }
    if (this.hp <= 0 && !this.fire) this.fire = 4;
  }
  /* physique commune : gaz -1..1, volant -1..1 */
  drive(dt, gas, steer, brake, boost) {
    const T = this.T, wet = G.weather !== 'clair';
    let max = T.max, acc = T.acc;
    if (this.tune) { max *= 1 + this.tune.engine * .08 + this.tune.turbo * .08; acc *= 1 + this.tune.engine * .1 + this.tune.turbo * .1; if (boost && this.tune.nitro) { max *= 1.35; acc *= 1.8; } }
    if (this.fuel <= 0 || this.wreck || this.fire) gas = 0;
    if (gas) this.v += gas * acc * dt * (gas * this.v < 0 ? 2.2 : 1);
    else this.v -= this.v * .7 * dt;
    if (brake) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), (wet ? 14 : 30) * dt);
    this.v = clamp(this.v, -max * .35, max);
    const grip = clamp(Math.abs(this.v) / 6, 0, 1) * (wet && Math.abs(this.v) > 18 ? .75 : 1) * (this.tune?.susp ? 1.12 : 1);
    this.a -= steer * T.turn * dt * grip * (this.v < 0 ? -1 : 1);
    const ox = this.x, oz = this.z;
    this.x += Math.sin(this.a) * this.v * dt; this.z += Math.cos(this.a) * this.v * dt;
    if (T.boat) { if (onLand(this.x, this.z) || onLand(this.x + Math.sin(this.a) * 3, this.z + Math.cos(this.a) * 3)) { this.x = ox; this.z = oz; this.v *= -.25; } this.y = -.6 + Math.sin(G.t * 2) * .08; return 0; }
    const r = T.wid * .55 + .25, off = T.len * .3;
    let impact = 0;
    for (const s of [1, -1]) {
      const p = { x: this.x + Math.sin(this.a) * off * s, z: this.z + Math.cos(this.a) * off * s }, bx = p.x, bz = p.z;
      if (collide(p, r, this.y + .5)) { this.x += p.x - bx; this.z += p.z - bz; impact = Math.abs(this.v); }
    }
    if (impact > 5) { this.damage(impact * .9); this.v *= -.25; }
    else if (impact) this.v *= .9;
    return impact;
  }
}

/* ================= trafic ================= */
export function laneTarget(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
  return { x: to.x - dz / l * 2.4, z: to.z + dx / l * 2.4 };
}
export function startTraffic(car, from) {
  const to = pick(from.adj);
  car.ai = { mode: 'traffic', from, to, speed: rnd(7, 11), wait: 0 };
  const t = laneTarget(from, to), f = laneTarget({ x: from.x * 2 - to.x, z: from.z * 2 - to.z }, from), k = rnd(.15, .7);
  car.x = f.x + (t.x - f.x) * k; car.z = f.z + (t.z - f.z) * k; car.a = Math.atan2(t.x - car.x, t.z - car.z);
}
export function trafficAI(car, dt, player) {
  const ai = car.ai, t = laneTarget(ai.from, ai.to);
  const dx = t.x - car.x, dz = t.z - car.z, d = Math.hypot(dx, dz);
  if (d < 5) {
    const opts = ai.to.adj.filter(n => n !== ai.from);
    const next = opts.length ? pick(opts) : ai.from; ai.from = ai.to; ai.to = next;
    return;
  }
  const want = Math.atan2(dx, dz);
  car.a += clamp(angDiff(want, car.a), -2.6 * dt, 2.6 * dt);
  const fx = Math.sin(car.a), fz = Math.cos(car.a);
  const ahead = (o) => { const ox = o.x - car.x, oz = o.z - car.z, f = ox * fx + oz * fz; return f > 0 && f < 8 && Math.abs(ox * fz - oz * fx) < 1.7; };
  let blocked = ahead(player) || G.cars.some(c => c !== car && !c.dead && ahead(c));
  ai.wait = blocked ? ai.wait + dt : 0;
  if (ai.wait > 6) blocked = false;
  const target = blocked ? 0 : ai.speed * (Math.abs(angDiff(want, car.a)) > .5 ? .5 : 1);
  car.v += clamp(target - car.v, -25 * dt, 7 * dt);
  car.x += fx * car.v * dt; car.z += fz * car.v * dt;
}

/* ================= animaux ================= */
const BLOB = new THREE.SphereGeometry(1, 14, 10), LEG = new THREE.CylinderGeometry(1, .8, 1, 8);
export function makeAnimal(kind) {
  const b = new Batch();
  const oval = (x, y, z, sx, sy, sz, c, o) => b.add(BLOB, x, y, z, c, { sx, sy, sz, ...o });
  const legs = (dx, dz, h, r, c) => { for (const x of [-dx, dx]) for (const z of [-dz, dz]) b.add(LEG, x, h / 2, z, c, { sx: r, sy: h, sz: r }); };
  if (kind === 'girafe') { oval(0, 2.4, 0, .6, .7, 1.2, '#e3a93c'); b.add(LEG, 0, 3.9, 1.2, '#e3a93c', { rx: .32, sx: .24, sy: 2.8, sz: .24 }); oval(0, 5.3, 1.85, .28, .28, .55, '#d59a2e'); legs(.34, .75, 2.1, .13, '#c78a25'); for (const [x, y, z] of [[.55, 2.6, .3], [-.55, 2.3, -.4], [.5, 2.2, -.7], [-.5, 2.7, .6], [0, 3.05, -.2]]) oval(x, y, z, .16, .22, .25, '#8a5a1e'); }
  else if (kind === 'elephant') { oval(0, 2.1, 0, 1.3, 1.25, 1.9, '#8b8f97'); oval(0, 2.6, 1.9, .85, .9, .8, '#8b8f97'); b.add(LEG, 0, 1.6, 2.65, '#7b7f87', { rx: -.2, sx: .24, sy: 2, sz: .24 }); for (const s of [-1, 1]) { oval(s * 1.05, 2.7, 1.6, .65, .9, .12, '#7b7f87', { ry: s * .4 }); b.add(LEG, s * .35, 1.85, 2.65, '#f4efe0', { rx: -1.1, sx: .08, sy: 1, sz: .08 }); } legs(.72, 1.05, 1.5, .36, '#7b7f87'); }
  else { oval(0, 1, -.1, .48, .5, 1.05, '#d9a441'); oval(0, 1.38, .9, .6, .62, .4, '#8a5a1e'); oval(0, 1.36, 1.18, .34, .34, .32, '#d9a441'); oval(0, 1.26, 1.46, .16, .13, .12, '#f0d9a8'); legs(.28, .62, .75, .12, '#c08c33'); b.add(LEG, 0, 1.05, -1.35, '#c08c33', { rx: 1.1, sx: .06, sy: 1, sz: .06 }); oval(0, .82, -1.82, .12, .12, .18, '#6b3f12'); }
  const m = b.mesh(); m.castShadow = true; return m;
}
export const addToScene = m => scene.add(m);
export const removeFromScene = m => scene.remove(m);
