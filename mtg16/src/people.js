/* Vrais personnages 3D animés (modèles Quaternius, CC0). */
import { THREE, G, rnd, pick } from './core.js';
import B64 from './modeles.bin';

const bytes = Uint8Array.from(atob(B64), c => c.charCodeAt(0));
const hl = new DataView(bytes.buffer).getUint32(0, true);
const H = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hl)));
const at = (Type, off, n) => new Type(bytes.buffer, 4 + hl + off, n);
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });

/* animations partagées par tous les personnages (même squelette) */
const clipCache = new Map();
function clipsFor(set, key) {
  const id = set + key; if (clipCache.has(id)) return clipCache.get(id);
  const rest = new Map(H.chars[key].nodes.map((n, i) => [n.n, [i, n.t]])), out = {};
  for (const [name, c] of Object.entries(H.clips[set])) {
    const tracks = [];
    for (const t of c.tracks) {
      const r = rest.get(t.n); if (!r) continue;
      const times = new Float32Array(t.k); for (let f = 0; f < t.k; f++) times[f] = t.k > 1 ? f / (t.k - 1) * c.dur : 0;
      if (t.r) tracks.push(new THREE.QuaternionKeyframeTrack('b' + r[0] + '.quaternion', times, Float32Array.from(at(Int16Array, t.o, t.k * 4), x => x / 32767)));
      else tracks.push(new THREE.VectorKeyframeTrack('b' + r[0] + '.position', times, at(Float32Array, t.o, t.k * 3).map((x, i) => x + r[1][i % 3])));
    }
    out[name] = new THREE.AnimationClip(name, c.dur, tracks);
  }
  clipCache.set(id, out); return out;
}

const geoCache = new Map();
function baseGeo(key) {
  const c = H.chars[key], g = new THREE.BufferGeometry(), q = at(Int16Array, c.pos, c.nv * 3);
  const pos = new Float32Array(c.nv * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 32767 * c.span + c.min[i % 3];
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, c.nor, c.nv * 3), 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(at(Uint8Array, c.ji, c.nv * 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(at(Uint8Array, c.jw, c.nv * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(at(Uint16Array, c.idx, c.ni), 1));
  return g;
}
/* même forme, couleurs différentes selon les vêtements */
function geo(key, tint) {
  const id = key + JSON.stringify(tint);
  if (geoCache.has(id)) return geoCache.get(id);
  if (!geoCache.has(key)) geoCache.set(key, baseGeo(key));
  const c = H.chars[key], b = geoCache.get(key), g = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(a, b.attributes[a]);
  g.setIndex(b.index);
  const cols = c.mats.map(m => tint[m.name] ? new THREE.Color(tint[m.name]) : new THREE.Color().setRGB(...m.color));
  const slot = at(Uint8Array, c.col, c.nv), arr = new Float32Array(c.nv * 3);
  for (let i = 0; i < c.nv; i++) cols[slot[i]].toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  geoCache.set(id, g); return g;
}

export function makeModel(key, tint = {}, height = 1.78, set = 'human') {
  const c = H.chars[key], group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
  const bones = c.nodes.map((n, i) => { const b = new THREE.Bone(); b.name = 'b' + i; b.position.fromArray(n.t); b.quaternion.fromArray(n.r); b.scale.fromArray(n.s); return b; });
  c.nodes.forEach((n, i) => (n.p < 0 ? inner : bones[n.p]).add(bones[i]));
  const ibm = at(Float32Array, c.ibm, c.joints.length * 16);
  const skeleton = new THREE.Skeleton(c.joints.map(j => bones[j]), c.joints.map((_, k) => new THREE.Matrix4().fromArray(ibm, k * 16)));
  const mesh = new THREE.SkinnedMesh(geo(key, tint), MAT); inner.add(mesh); mesh.bind(skeleton, new THREE.Matrix4());
  const k = height / (c.bmax[1] - c.bmin[1]); inner.scale.setScalar(k); inner.position.y = -c.bmin[1] * k;
  const ctr = new THREE.Vector3((c.bmin[0] + c.bmax[0]) / 2, (c.bmin[1] + c.bmax[1]) / 2, (c.bmin[2] + c.bmax[2]) / 2);
  mesh.boundingSphere = new THREE.Sphere(ctr, (c.bmax[1] - c.bmin[1]) * .9); mesh.castShadow = true;
  const mixer = new THREE.AnimationMixer(inner), clips = clipsFor(set, key);
  group.userData = { mixer, clips, cur: null, t: G.t };
  play(group, 'Idle', 0); mixer.update(rnd(0, 1));
  return group;
}

export function play(group, name, fade = .15, once = false) {
  const u = group.userData; if (u.cur === name) return;
  const next = u.mixer.clipAction(u.clips[name]), prev = u.cur && u.mixer.clipAction(u.clips[u.cur]);
  next.reset(); next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = once;
  next.play(); if (prev) { if (fade) prev.crossFadeTo(next, fade, false); else prev.stop(); }
  u.cur = name;
}

/* ---------- tenues ---------- */
const PEAU = ['#8d5524', '#6b3e26', '#a8693f', '#7a4a2b', '#5c3620'];
const HABITS = ['#e74c3c', '#2f80ed', '#27ae60', '#f39c12', '#9b59b6', '#ecf0f1', '#16a085', '#e84393', '#f4d03f', '#34495e'];
const BAS = ['#2c3e50', '#3b5b8c', '#6d4c41', '#1f2937', '#7f8c8d', '#8a6d3b'];
const teint = () => { const s = pick(PEAU); return { Skin: s, Skin_Darker: s, Hair: '#15100d', Hair_Brown: '#15100d', Hair_Blond: '#2b1c10', Eyebrows: '#15100d', Moustache: '#15100d' }; };
const CIVILS = [
  () => ['casual', { LightBrown: pick(HABITS), LightBlue: pick(BAS) }],
  () => ['hoodie', { Purple: pick(HABITS), LightBlue: pick(BAS) }],
  () => ['beach', { LightBrown: pick(HABITS), Red_Dark: pick(HABITS) }],
  () => ['suit', { Suit: pick(BAS), Tie: pick(HABITS) }],
  () => ['worker', {}],
  () => ['fcasual', { White: pick(HABITS), Orange: pick(BAS) }],
  () => ['fformal', { LimeGreen: pick(HABITS), Red: pick(HABITS) }],
  () => ['fsuit', { Black: pick(BAS) }],
  () => ['fpunk', { Pink: pick(HABITS) }]
];
/* shirt = couleur du clan ou de la tenue ; model = modèle imposé */
export function outfit(o = {}) {
  let key = o.model, tint = {};
  if (!key && !o.shirt) [key, tint] = pick(CIVILS)();
  if (!key) key = pick(['punk', 'casual']);
  if (o.shirt) for (const n of ({ hoodie: ['Purple'], casual: ['LightBrown'], punk: ['White'], suit: ['Suit'], swat: ['Swat'], fformal: ['LimeGreen'], fworker: ['Worker_Vest'], fsuit: ['Black'], fcasual: ['White'] })[key] || []) tint[n] = o.shirt;
  if (o.pants) for (const n of ({ hoodie: ['LightBlue'], casual: ['LightBlue'], punk: ['LightBlue'], fcasual: ['Orange'] })[key] || []) tint[n] = o.pants;
  return [key, { ...teint(), ...tint }];
}
