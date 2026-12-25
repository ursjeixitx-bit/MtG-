/* Convertit les modèles Quaternius (CC0) en un petit fichier binaire pour le jeu. */
import * as THREE from 'three';
import { readFileSync, writeFileSync } from 'node:fs';
const CHARS = { hoodie: 'Casual_Hoodie', casual: 'Casual_2', suit: 'Suit', swat: 'Swat', punk: 'Punk', beach: 'Beach', worker: 'Worker',
  fcasual: 'F_Casual', fformal: 'F_Formal', fpunk: 'F_Punk', fsuit: 'F_Suit', fworker: 'F_Worker', dog: 'ShibaInu' };
const chunks = []; let off = 0;
const push = ta => { const o = off, b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); chunks.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function load(file) {
  const d = JSON.parse(readFileSync('assets/' + file + '.gltf'));
  const bufs = d.buffers.map(b => Buffer.from(b.uri.split(',')[1], 'base64'));
  const acc = i => {
    const a = d.accessors[i], v = d.bufferViews[a.bufferView], n = N[a.type];
    const [size, read] = { 5126: [4, 'readFloatLE'], 5123: [2, 'readUInt16LE'], 5121: [1, 'readUInt8'], 5125: [4, 'readUInt32LE'], 5122: [2, 'readInt16LE'] }[a.componentType];
    const stride = v.byteStride || size * n, start = (v.byteOffset || 0) + (a.byteOffset || 0), out = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { let x = bufs[v.buffer][read](start + k * stride + c * size); if (a.normalized) x /= a.componentType === 5121 ? 255 : 65535; out.push(x); }
    return out;
  };
  const parent = []; d.nodes.forEach((n, i) => (n.children || []).forEach(c => parent[c] = i));
  const local = n => n.matrix ? (() => { const m = new THREE.Matrix4().fromArray(n.matrix), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(t, q, s); return [t.toArray(), q.toArray(), s.toArray()]; })() : [n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]];
  return { d, acc, parent, local };
}
const header = { chars: {}, clips: {} };
for (const [key, file] of Object.entries(CHARS)) {
  const { d, acc, parent, local } = load(file);
  const joints = d.skins[0].joints, keep = new Set();
  for (let j of joints) while (j !== undefined) { keep.add(j); j = parent[j]; }
  const order = [], visit = i => { if (keep.has(i)) order.push(i); (d.nodes[i].children || []).forEach(visit); };
  d.scenes[d.scene || 0].nodes.forEach(visit);
  const nodes = order.map(i => { const [t, r, s] = local(d.nodes[i]); return { n: d.nodes[i].name, p: parent[i] === undefined ? -1 : order.indexOf(parent[i]), t, r, s }; });
  const world = []; nodes.forEach((n, i) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(...n.t), new THREE.Quaternion(...n.r), new THREE.Vector3(...n.s)); world[i] = n.p < 0 ? m : world[n.p].clone().multiply(m); });
  const ibm = new Float32Array(acc(d.skins[0].inverseBindMatrices));
  const skinM = joints.map((j, k) => world[order.indexOf(j)].clone().multiply(new THREE.Matrix4().fromArray(ibm, k * 16)));
  const P = [], Nn = [], JI = [], JW = [], C = [], I = [], mats = [];
  for (const node of d.nodes) {
    if (node.mesh === undefined || node.skin === undefined) continue;
    if (node.name === 'Pistol' && key !== 'swat') continue;
    for (const pr of d.meshes[node.mesh].primitives) {
      const mat = d.materials[pr.material], name = mat.name;
      let s = mats.findIndex(m => m.name === name);
      if (s < 0) s = mats.push({ name, color: (mat.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1]).slice(0, 3) }) - 1;
      const base = P.length / 3, pos = acc(pr.attributes.POSITION);
      P.push(...pos); Nn.push(...acc(pr.attributes.NORMAL)); JI.push(...acc(pr.attributes.JOINTS_0)); JW.push(...acc(pr.attributes.WEIGHTS_0));
      for (let k = 0; k < pos.length / 3; k++) C.push(s);
      for (const i of acc(pr.indices)) I.push(base + i);
    }
  }
  const nv = P.length / 3;
  /* boîte englobante en pose de repos */
  const box = new THREE.Box3(), raw = new THREE.Box3(), v = new THREE.Vector3(), t = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < nv; i++) {
    v.fromArray(P, i * 3); raw.expandByPoint(v); out.set(0, 0, 0);
    for (let c = 0; c < 4; c++) { const w = JW[i * 4 + c]; if (w) out.addScaledVector(t.copy(v).applyMatrix4(skinM[JI[i * 4 + c]]), w); }
    box.expandByPoint(out);
  }
  if (nv > 65535) throw new Error('trop de sommets ' + key);
  const size = raw.getSize(new THREE.Vector3()), span = Math.max(size.x, size.y, size.z) || 1;
  const q = new Int16Array(nv * 3); for (let i = 0; i < nv * 3; i++) q[i] = Math.round((P[i] - raw.min.getComponent(i % 3)) / span * 32767);
  header.chars[key] = {
    nodes, joints: joints.map(j => order.indexOf(j)), ibm: push(ibm), nv, ni: I.length, min: raw.min.toArray(), span,
    pos: push(q), nor: push(Int8Array.from(Nn, x => Math.round(x * 127))), ji: push(Uint8Array.from(JI)), jw: push(Uint8Array.from(JW, x => Math.round(x * 255))),
    col: push(Uint8Array.from(C)), idx: push(Uint16Array.from(I)), mats,
    bmin: box.min.toArray(), bmax: box.max.toArray()
  };
  console.log(key.padEnd(8), nv, 'sommets, hauteur', box.getSize(new THREE.Vector3()).y.toFixed(2));
}
function clips(set, key, file, names) {
  const { d, acc, local } = load(file); header.clips[set] = {};
  const ours = new Set(header.chars[key].nodes.map(n => n.n));
  for (const name of names) {
    const a = d.animations.find(x => x.name === name); if (!a) throw new Error('animation absente ' + name);
    const dur = Math.max(...a.samplers.map(s => d.accessors[s.input].max[0])), frames = Math.max(2, Math.round(dur * 15) + 1), tracks = [];
    for (const ch of a.channels) {
      const path = ch.target.path, node = d.nodes[ch.target.node];
      if (!ours.has(node.name) || path === 'scale') continue;
      const s = a.samplers[ch.sampler], T = acc(s.input), V = acc(s.output), n = path === 'rotation' ? 4 : 3;
      const rest = local(node)[path === 'rotation' ? 1 : 0], vals = [];
      for (let f = 0; f < frames; f++) {
        const time = f / (frames - 1) * dur; let k = 0; while (k < T.length - 2 && T[k + 1] < time) k++;
        const u = T.length < 2 || s.interpolation === 'STEP' ? 0 : Math.min(1, Math.max(0, (time - T[k]) / (T[k + 1] - T[k] || 1)));
        const A = V.slice(k * n, k * n + n), B = T.length < 2 ? A : V.slice((k + 1) * n, (k + 1) * n + n);
        if (n === 4) vals.push(...new THREE.Quaternion(...A).slerp(new THREE.Quaternion(...B), u).toArray());
        else vals.push(...A.map((x, i) => x + (B[i] - x) * u - rest[i]));
      }
      const moving = vals.some((x, i) => Math.abs(x - vals[i % n]) > 1e-4);
      if (n === 3 && !vals.some(x => Math.abs(x) > 1e-4)) continue;
      const data = moving ? vals : vals.slice(0, n);
      tracks.push({ n: node.name, r: n === 4 ? 1 : 0, k: data.length / n, o: push(n === 4 ? Int16Array.from(data, x => Math.round(x * 32767)) : Float32Array.from(data)) });
    }
    header.clips[set][name] = { dur, frames, tracks };
  }
  console.log('animations', set, names.length);
}
clips('human', 'hoodie', 'Casual_Hoodie', ['Idle', 'Walk', 'Run', 'Punch_Right', 'Death', 'Idle_Gun_Shoot', 'Wave', 'HitRecieve']);
clips('dog', 'dog', 'ShibaInu', ['Idle', 'Walk', 'Gallop', 'Attack']);
let h = Buffer.from(JSON.stringify(header)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]);
const len = Buffer.alloc(4); len.writeUInt32LE(h.length);
writeFileSync('src/modeles.bin', Buffer.concat([len, h, ...chunks]));
console.log('src/modeles.bin', ((4 + h.length + off) / 1e6).toFixed(2), 'Mo');
