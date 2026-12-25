import { THREE, G, Batch, MAT, textSprite, rnd, irnd, pick, clamp, dist } from './core.js';
import { facadeMaterials, surfaceMaterials } from './textures.js';
import * as A from './architecture.js';

export const W = { lands: [], lakes: [], roads: [], blocks: [], nodes: [], pois: [], signs: [], clans: [], bounds: { x0: -620, x1: 680, z0: -460, z1: 540 } };

const rect = (x0, z0, x1, z1, extra) => ({ x0, z0, x1, z1, ...extra });
const inR = (r, x, z, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
export const onLand = (x, z) => W.lands.some(r => inR(r, x, z)) && !W.lakes.some(r => inR(r, x, z));

/* ---------- collisions : grille de cases de 24 m ---------- */
const hash = new Map(), CS = 24;
export function addSolid(x0, z0, x1, z1, h) {
  const b = { x0, z0, x1, z1, h };
  for (let i = Math.floor(x0 / CS); i <= Math.floor(x1 / CS); i++)
    for (let j = Math.floor(z0 / CS); j <= Math.floor(z1 / CS); j++) {
      const k = i + ',' + j; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(b);
    }
}
export function collide(p, r, y = 0) {
  let hit = false;
  const i0 = Math.floor(p.x / CS), j0 = Math.floor(p.z / CS);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
    const list = hash.get(i + ',' + j); if (!list) continue;
    for (const b of list) {
      if (y > b.h) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
      let dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      hit = true;
      if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else {
        const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...o);
        if (m === o[0]) p.x = b.x0 - r; else if (m === o[1]) p.x = b.x1 + r; else if (m === o[2]) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
  return hit;
}

/* ---------- graphe des routes (trafic, police, GPS, courses) ---------- */
const nodeMap = new Map();
function node(x, z) {
  const k = Math.round(x) + ',' + Math.round(z);
  if (!nodeMap.has(k)) { const n = { x, z, adj: [], id: W.nodes.length }; W.nodes.push(n); nodeMap.set(k, n); }
  return nodeMap.get(k);
}
const link = (a, b) => { if (a !== b && !a.adj.includes(b)) { a.adj.push(b); b.adj.push(a); } };
export function nearestNode(x, z) {
  let best = null, bd = 1e12;
  for (const n of W.nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
export function path(ax, az, bx, bz) {
  const s = nearestNode(ax, az), t = nearestNode(bx, bz);
  const cost = new Map([[s, 0]]), prev = new Map(), open = new Set([s]);
  while (open.size) {
    let cur = null, best = 1e12;
    for (const n of open) { const f = cost.get(n) + dist(n.x, n.z, t.x, t.z); if (f < best) { best = f; cur = n; } }
    if (cur === t) break;
    open.delete(cur);
    for (const m of cur.adj) {
      const c = cost.get(cur) + dist(cur.x, cur.z, m.x, m.z);
      if (!cost.has(m) || c < cost.get(m)) { cost.set(m, c); prev.set(m, cur); open.add(m); }
    }
  }
  const out = [{ x: bx, z: bz }]; let n = t;
  while (n) { out.unshift({ x: n.x, z: n.z }); n = prev.get(n); }
  return out;
}

/* ---------- terres ---------- */
const LANDS = [
  ['Port-Soleil', -180, -155, 180, 160, '#5f9c55'],
  ['Aéroport', -330, 10, -230, 170, '#7d8f6a'],
  ['Île du nord', -170, -430, 150, -240, '#5b8a4c'],
  ['Continent', 250, -345, 645, 200, '#66994f'],
  ['Savania', -140, 260, 240, 485, '#c2a95c'],
  ['Île de Makoko', 340, 295, 625, 485, '#5fa05a'],
  ['Lusanga', -540, -260, -430, -170, '#4f9a55'],
  ['Kalamu', -580, -30, -480, 70, '#6aa04c'],
  ['Mbudi', -480, 250, -380, 350, '#4c925e']
];
export const zoneName = (x, z) => {
  for (const c of CITIES) if (Math.abs(x - c.x) < c.nx * 24 && Math.abs(z - c.z) < c.nz * 24) return c.name;
  if (x > 470 && z < -150 && z > -345) return 'Monts Azur';
  if (x > 440 && x < 640 && z > 85 && z < 200) return 'Forêt de Baku';
  if (x > 445 && x < 605 && z > -90 && z < 85) return 'Lac Tanga';
  const l = LANDS.find(l => x >= l[1] && x <= l[3] && z >= l[2] && z <= l[4]);
  return l ? l[0] : (onLand(x, z) ? 'Pont' : 'En mer');
};

export const CITIES = [
  { name: 'Port-Soleil', x: 0, z: -10, nx: 6, nz: 5, hmin: 8, hmax: 30 },
  { name: 'Quartier nord', x: 0, z: -330, nx: 4, nz: 2, hmin: 5, hmax: 12 },
  { name: 'Kisanga', x: 340, z: -34, nx: 3, nz: 4, hmin: 7, hmax: 22 },
  { name: 'Port-Lumière', x: 340, z: 140, nx: 3, nz: 2, hmin: 6, hmax: 18 },
  { name: 'Zamba', x: 0, z: 320, nx: 2, nz: 2, hmin: 4, hmax: 9 },
  { name: 'Makoko', x: 412, z: 368, nx: 2, nz: 2, hmin: 4, hmax: 12 },
  { name: 'Belle-Rive', x: 556, z: 392, nx: 2, nz: 1, hmin: 5, hmax: 10 }
];

/* ---------- lieux utiles : [ville, case i, case j, type, nom, couleur, hauteur] ---------- */
const PLACES = [
  [0, 0, 0, 'maison', 'Maison de Mama Ngozi', '#e8a25a', 7],
  [0, 1, 0, 'garage', 'Garage de Zoé', '#d94f4f', 7],
  [0, 3, 1, 'commissariat', 'Commissariat', '#3f68c9', 12],
  [0, 4, 0, 'hopital', 'Hôpital Saint-Luc', '#f2f2f2', 16],
  [0, 2, 2, 'banque', 'Banque Centrale', '#cfc6a8', 14],
  [0, 3, 2, 'casino', 'Casino Royal', '#8b3fb8', 12],
  [0, 1, 1, 'resto', 'Resto Chez Tantine', '#e0b02f', 6],
  [0, 4, 3, 'armes', 'Armurerie du Port', '#5a5f66', 6],
  [0, 1, 2, 'bureau', 'Kivu Télécom', '#2fa39a', 44],
  [0, 2, 1, 'bureau', 'Soleil Assurances', '#e0873a', 38],
  [0, 4, 2, 'bureau', 'Port-Soleil Logistique', '#5873a8', 34],
  [0, 3, 3, 'bureau', 'MTG Média', '#b8456b', 48],
  [1, 0, 0, 'resto', 'Grill du Nord', '#e0b02f', 6],
  [2, 1, 1, 'resto', 'Maquis Kisanga', '#e0b02f', 6],
  [2, 2, 0, 'armes', 'Armurerie Kisanga', '#5a5f66', 6],
  [2, 0, 3, 'hopital', 'Clinique Kisanga', '#f2f2f2', 10],
  [3, 1, 0, 'garage', 'Garage Lumière', '#d94f4f', 7],
  [4, 0, 0, 'resto', 'Case à manger Zamba', '#e0b02f', 5],
  [5, 0, 0, 'resto', 'Poisson Braisé Makoko', '#e0b02f', 5]
];
/* stations-service : 16 */
const PUMPS = [[0, 0, 2], [0, 5, 1], [0, 0, 4], [0, 5, 4], [1, 1, 1], [1, 3, 0], [2, 0, 0], [2, 2, 2], [3, 0, 1], [3, 2, 1], [4, 1, 1], [5, 1, 1], [6, 0, 0]];
const PUMPS_FREE = [['Station Aéroport', -255, 90], ['Station Lac Tanga', 455, -90], ['Station Monts Azur', 455, -240]];

export const GANGS = [
  ['Requins', '#2d7dd2', 0, -306, 'Kader'], ['Lions', '#f2a20c', -96, 62, 'Bako'],
  ['Cobras', '#2e9e4f', 96, 62, 'Nzuzi'], ['Vipères', '#8bc34a', 292, -106, 'Mado'],
  ['Scorpions', '#c0392b', 388, -10, 'Tshala'], ['Panthères', '#3a3a46', 388, 140, 'Ilunga'],
  ['Faucons', '#a0754a', 520, -200, 'Kazadi'], ['Rhinos', '#8d8f94', -24, 344, 'Mbuyi'],
  ['Hyènes', '#d4c13a', 170, 430, 'Sala'], ['Crocodiles', '#0f7a6b', 436, 392, 'Ngoma'],
  ['Mambas', '#7b2d8e', 580, 392, 'Feza'], ['Buffles', '#8b3a1a', 48, -330, 'Banza']
].map(([name, color, x, z, boss]) => ({ name, color, x, z, boss, owned: false }));
W.clans = GANGS;

export const GARES = [
  ['Gare Port-Soleil', 48, -34], ['Gare Kisanga', 316, -82], ['Gare Port-Lumière', 364, 140],
  ['Gare Makoko', 412, 320], ['Gare Belle-Rive', 556, 368], ['Gare Zamba', 0, 320]
];
export const TRACK_Y = 14;
const nearTrack = (x, z, m) => GARES.some((g, i) => {
  const h = GARES[(i + 1) % GARES.length];
  const vx = h[1] - g[1], vz = h[2] - g[2], t = clamp(((x - g[1]) * vx + (z - g[2]) * vz) / (vx * vx + vz * vz), 0, 1);
  return dist(x, z, g[1] + vx * t, g[2] + vz * t) < m;
});

export function addPoi(type, name, x, z, color = '#ffffff', extra = {}) {
  const p = { type, name, x, z, color, ...extra }; W.pois.push(p); return p;
}
export const poi = name => W.pois.find(p => p.name === name);

export let facades;

export function buildWorld(scene) {
  facades = facadeMaterials();
  const mats = { uni: MAT, ...surfaceMaterials(), ...facades };
  const chunks = new Map();
  const ch = (x, z, m = 'uni') => {
    const k = Math.floor(x / 120) + ',' + Math.floor(z / 120) + ',' + m;
    if (!chunks.has(k)) chunks.set(k, { m, b: new Batch() });
    return chunks.get(k).b;
  };
  const box = (x, y, z, w, h, d, c, m = 'uni', tile = 3) => ch(x, z, m).box(x, y, z, w, h, d, c, m === 'uni' ? {} : { tile });
  const kit = { ch, box, solid: addSolid, tree: (x, z, palm) => tree(kit, x, z, palm) };

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: '#1f6f9c' }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2; scene.add(sea);

  for (const [, x0, z0, x1, z1, c] of LANDS) {
    W.lands.push(rect(x0, z0, x1, z1));
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const land = new Batch().box(cx, -1.6, cz, w, 3.2, d, c, { tile: 7 }).mesh(mats.herbe);
    const shore = new Batch().box(cx, -2.1, cz, w + 12, 2.2, d + 12, '#e3cf95', { tile: 4 }).mesh(mats.sable);
    land.receiveShadow = shore.receiveShadow = true; scene.add(land, shore);
  }
  /* plage sud de Port-Soleil */
  box(0, .02, 140, 356, .04, 38, '#ecd9a0', 'sable', 4);
  for (let x = -120; x <= 150; x += 22) { if (Math.abs(x) < 14) continue; box(x, 2, 146, .2, 4, .2, '#ddd'); box(x, 4.1, 146, 4, .3, 4, pick(['#e74c3c', '#3498db', '#f1c40f', '#2ecc71'])); }

  /* lac Tanga */
  W.lakes.push(rect(470, -60, 580, 60));
  box(525, .03, 0, 110, .06, 120, '#2b87b8');

  const lineRoad = (ax, az, bx, bz, cross = 0) => {
    const L = Math.hypot(bx - ax, bz - az), horiz = Math.abs(bz - az) < .1;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    box(cx, horiz ? .05 : .06, cz, horiz ? L + 10 : 10, .1, horiz ? 10 : L + 10, '#55585f', 'asphalte', 3);
    for (const s of [-5.2, 5.2]) box(cx + (horiz ? 0 : s), .09, cz + (horiz ? s : 0), horiz ? L - 10 : .35, .18, horiz ? .35 : L - 10, '#c9c7c0');
    for (let d = 8; d < L - 6; d += 8) {
      if (cross && (d % cross < 7 || d % cross > cross - 7)) continue;
      const t = d / L; box(ax + (bx - ax) * t, .13, az + (bz - az) * t, horiz ? 3 : .25, .02, horiz ? .25 : 3, '#e8e4c8');
    }
    W.roads.push({ ax, az, bx, bz });
  };

  /* villes */
  CITIES.forEach((c, ci) => {
    const P = 48, x0 = c.x - c.nx * P / 2, z0 = c.z - c.nz * P / 2;
    c.x0 = x0; c.z0 = z0;
    for (let i = 0; i <= c.nx; i++) lineRoad(x0 + i * P, z0, x0 + i * P, z0 + c.nz * P, P);
    for (let j = 0; j <= c.nz; j++) lineRoad(x0, z0 + j * P, x0 + c.nx * P, z0 + j * P, P);
    for (let i = 0; i <= c.nx; i++) for (let j = 0; j <= c.nz; j++) {
      const n = node(x0 + i * P, z0 + j * P);
      if (i) link(n, node(x0 + (i - 1) * P, z0 + j * P));
      if (j) link(n, node(x0 + i * P, z0 + (j - 1) * P));
    }
    for (let i = 0; i < c.nx; i++) for (let j = 0; j < c.nz; j++) {
      const bx = x0 + i * P + 24, bz = z0 + j * P + 24;
      W.blocks.push({ x: bx, z: bz, city: ci });
      box(bx, .09, bz, 37, .18, 37, '#b9b6ae', 'dalles', 4);
      const pl = PLACES.find(p => p[0] === ci && p[1] === i && p[2] === j);
      const pump = PUMPS.find(p => p[0] === ci && p[1] === i && p[2] === j);
      if (pl) {
        const [, , , type, name, color, h] = pl;
        if (type === 'maison') A.villa(kit, bx, bz - 5, 14, 10, color, '#a4452f', 2);
        else if (type === 'bureau') A.tower(kit, bx, bz - 6, 22, h, 18, color);
        else A.shop(kit, bx, bz - 6, 24, Math.max(h, 7), 16, color);
        const sg = textSprite(name, '#ffe9a8', 10); sg.position.set(bx, type === 'maison' ? 9.5 : 5.2, bz + 5); scene.add(sg); W.signs.push(sg);
        addPoi(type, name, bx, bz + 14, color);
      } else if (pump) {
        buildPump(box, bx, bz);
        addPoi('station', 'Station ' + c.name + ' ' + (PUMPS.filter(p => p[0] === ci).indexOf(pump) + 1), bx, bz + 4, '#ff6a3d');
      } else if (ci === 0 && i === 2 && j === 3) {
        box(bx, .2, bz, 34, .06, 24, '#3e9e46', 'herbe'); box(bx, .25, bz, .3, .04, 24, '#fff');
        for (const s of [-1, 1]) { box(bx + s * 16.5, 1.2, bz, .3, 2.4, .3, '#fff'); box(bx + s * 16.5, 2.4, bz, .3, .2, 7, '#fff'); }
        addPoi('foot', 'Terrain de foot de rue', bx, bz, '#3e9e46');
      } else if (Math.random() < .08 && ci !== 1) {
        box(bx, .2, bz, 34, .06, 34, '#5da655', 'herbe', 5);
        for (let k = 0; k < 7; k++) kit.tree(bx + rnd(-14, 14), bz + rnd(-14, 14));
      } else {
        const low = nearTrack(bx, bz, 30);
        if (ci === 4) A.village(kit, bx, bz);
        else if (ci === 1 || ci >= 5 || (ci > 1 && Math.random() < .55) || (ci === 0 && (j >= 3 || Math.random() < .2))) A.houses(kit, bx, bz);
        else if (ci === 0 && i >= 1 && i <= 4 && j >= 1 && j <= 2 && !low && Math.random() < .4) A.tower(kit, bx, bz, 24, rnd(24, 38), 24, pick(['#ffffff', '#cfe4ee', '#e8dccb']));
        else A.block(kit, bx, bz, low ? 2 : Math.round(rnd(c.hmin, c.hmax) / 3.2));
      }
      if (Math.random() < .5) kit.tree(bx - 17, bz + 17);
      box(bx + 17.4, 2.2, bz + 17.4, .18, 4.4, .18, '#3d4148'); box(bx + 17, 4.45, bz + 17.4, 1, .12, .2, '#3d4148'); box(bx + 16.6, 4.3, bz + 17.4, .45, .2, .3, '#fff3b0');
    }
  });

  /* liaisons et ponts */
  const bridge = (ax, az, bx, bz) => {
    lineRoad(ax, az, bx, bz);
    const horiz = az === bz;
    W.lands.push(rect(Math.min(ax, bx) - (horiz ? 0 : 7), Math.min(az, bz) - (horiz ? 7 : 0), Math.max(ax, bx) + (horiz ? 0 : 7), Math.max(az, bz) + (horiz ? 7 : 0)));
    const L = Math.hypot(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    box(cx, -.35, cz, horiz ? L : 14, .7, horiz ? 14 : L, '#8a8d93');
    for (const s of [-6.6, 6.6]) box(cx + (horiz ? 0 : s), .25, cz + (horiz ? s : 0), horiz ? L * .55 : .4, .5, horiz ? .4 : L * .55, '#c0453a');
    link(node(ax, az), node(bx, bz));
  };
  bridge(0, -130, 0, -282);
  bridge(-144, 62, -280, 62);
  bridge(144, -34, 268, -34);
  bridge(0, 110, 0, 272);
  bridge(316, 62, 316, 92);
  bridge(364, 188, 364, 320);
  bridge(48, 368, 364, 368);
  bridge(460, 368, 508, 368);
  /* routes de campagne */
  const road = (...pts) => { for (let i = 1; i < pts.length; i++) { lineRoad(...pts[i - 1], ...pts[i]); link(node(...pts[i - 1]), node(...pts[i])); } };
  road([412, -130], [460, -130], [460, -90], [460, -240], [520, -240], [520, -200]);
  road([460, -90], [460, -34], [412, -34]);
  road([48, 368], [48, 430], [170, 430]);
  road([-144, -34], [-176, -34]);

  /* aéroport */
  box(-295, .08, 90, 24, .1, 150, '#33363d');
  for (let z = 25; z < 160; z += 12) box(-295, .15, z, 1, .02, 6, '#fff');
  for (const z of [40, 130]) A.shop(kit, -248, z, 18, 8, 16, '#cfd8e0');
  plane(box, -295, 40);
  addPoi('heliport', 'Héliport', -262, 62, '#9ad');
  box(-262, .1, 48, 14, .1, 14, '#555'); box(-262, .2, 48, 7, .05, 1, '#fff');

  /* marina, port et phare */
  for (const z of [-90, -55, 20]) { box(-190, -.3, z, 22, .6, 3, '#9b7a4f'); W.lands.push(rect(-202, z - 1.5, -179, z + 1.5)); }
  for (let i = 0; i < 14; i++) box(-165 + (i % 2) * 6, 1.3, -140 + i * 7, 5, 2.6, 6, pick(['#c0392b', '#2980b9', '#27ae60', '#f39c12']));
  addSolid(-167, -143, -156, -40, 2.6);
  box(168, 12, 148, 5, 24, 5, '#eee'); box(168, 20, 148, 5.4, 3, 5.4, '#d33'); box(168, 25.5, 148, 6, 3, 6, '#ffe680'); addSolid(165, 145, 171, 151, 27);
  /* quais des îles de l'ouest */
  for (const [x, z] of [[-430, -215], [-480, 20], [-380, 300]]) { box(x + 9, -.3, z, 20, .6, 3, '#9b7a4f'); W.lands.push(rect(x - 1, z - 1.5, x + 19, z + 1.5)); }
  for (const [x, z] of [[-490, -215], [-535, 20], [-430, 300]]) {
    A.villa(kit, x - 15, z - 20, 11, 9, '#e8c08a', '#7a4a2b', 1);
    for (let k = 0; k < 16; k++) { const tx = x + rnd(-35, 35), tz = z + rnd(-35, 35); if (dist(tx, tz, x - 15, z - 20) > 12) kit.tree(tx, tz, true); }
  }

  /* base militaire */
  for (let k = 0; k < 3; k++) A.villa(kit, -140, -400 + k * 28, 24, 13, '#8b9270', '#4d5740', 1);
  for (let z = -418; z < -320; z += 4) box(-112, 1, z, .3, 2, .3, '#444');
  addPoi('base', 'Base militaire', -135, -315, '#6b7350');

  /* montagnes, forêt, savane */
  for (const [x, z, r, h] of [[575, -300, 46, 70], [615, -215, 34, 48], [500, -310, 30, 40], [610, -130, 26, 30]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshLambertMaterial({ color: '#6f7f95', flatShading: true }));
    m.position.set(x, h / 2, z); scene.add(m);
    const s = new THREE.Mesh(new THREE.ConeGeometry(r * .32, h * .32, 7), new THREE.MeshLambertMaterial({ color: '#fff', flatShading: true }));
    s.position.set(x, h * .845, z); scene.add(s);
    addSolid(x - r * .65, z - r * .65, x + r * .65, z + r * .65, h);
  }
  for (let k = 0; k < 110; k++) kit.tree(rnd(445, 638), rnd(88, 195));
  for (let k = 0; k < 60; k++) { const x = rnd(-135, 235), z = rnd(265, 480); if (Math.abs(x) < 62 && z < 380) continue; if (Math.abs(z - 368) < 9 || Math.abs(z - 430) < 9 || Math.abs(x - 48) < 9) continue; acacia(kit, x, z); }

  /* stations hors des villes */
  for (const [n, x, z] of PUMPS_FREE) { buildPump(box, x, z - 4); addPoi('station', n, x, z, '#ff6a3d'); }

  /* QG des clans */
  for (const g of GANGS) {
    const x = g.x + 9, z = g.z - 6;
    A.villa(kit, x, z, 8, 5.5, g.color, '#2b2b30', 1);
    const s = textSprite('QG ' + g.name, g.color === '#3a3a46' ? '#ddd' : g.color, 9); s.position.set(x, 8, z); scene.add(s); W.signs.push(s);
    addPoi('qg', 'QG ' + g.name, g.x, g.z, g.color, { gang: g });
  }

  /* monorail et gares */
  GARES.forEach(([name, x, z], i) => {
    const [, hx, hz] = GARES[(i + 1) % GARES.length];
    const L = Math.hypot(hx - x, hz - z), a = Math.atan2(hx - x, hz - z);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, .8, L), new THREE.MeshLambertMaterial({ color: '#c9ccd4' }));
    beam.position.set((x + hx) / 2, TRACK_Y, (z + hz) / 2); beam.rotation.y = a; scene.add(beam);
    const onRoad = (px, pz) => W.roads.some(r => px > Math.min(r.ax, r.bx) - 6 && px < Math.max(r.ax, r.bx) + 6 && pz > Math.min(r.az, r.bz) - 6 && pz < Math.max(r.az, r.bz) + 6);
    for (let d = 20; d < L - 20; d += 16) { const px = x + (hx - x) * d / L, pz = z + (hz - z) * d / L; if (!onRoad(px, pz)) { box(px, TRACK_Y / 2, pz, .7, TRACK_Y, .7, '#8d9099'); addSolid(px - .4, pz - .4, px + .4, pz + .4, TRACK_Y); d += 24; } }
    box(x + 7, TRACK_Y / 2, z + 7, .8, TRACK_Y, .8, '#666'); box(x + 3, TRACK_Y - .6, z + 3, 11, .5, 11, '#3b4252'); addSolid(x + 6.6, z + 6.6, x + 7.4, z + 7.4, TRACK_Y);
    const s = textSprite('🚝 ' + name, '#9fe8ff', 11); s.position.set(x + 7, 6, z + 7); scene.add(s); W.signs.push(s);
    addPoi('gare', name, x + 4, z + 7, '#40c4ff', { gare: i });
  });

  for (const { m, b } of chunks.values()) {
    if (!b.p.length) continue;
    const mesh = b.mesh(mats[m]); mesh.castShadow = !['asphalte', 'dalles', 'herbe', 'sable'].includes(m); mesh.receiveShadow = true; scene.add(mesh);
  }
}

function buildPump(box, x, z) {
  box(x, 4.2, z, 16, .6, 10, '#ff6a3d');
  for (const dx of [-7, 7]) box(x + dx, 2.1, z - 3, .5, 4.2, .5, '#eee');
  for (const dx of [-3, 3]) { box(x + dx, 1, z - 2, 1, 2, .8, '#d22'); addSolid(x + dx - .5, z - 2.4, x + dx + .5, z - 1.6, 2); }
}
const TRUNK = new THREE.CylinderGeometry(.6, 1, 1, 7), LEAF = new THREE.IcosahedronGeometry(1, 1), FROND = new THREE.ConeGeometry(.5, 1, 4);
function tree(kit, x, z, palm) {
  const h = rnd(2.8, 4.2), u = kit.ch(x, z);
  if (palm) {
    u.add(TRUNK, x, h * .75, z, '#8a6a45', { sx: .28, sy: h * 1.5, sz: .28 });
    for (let k = 0; k < 7; k++) { const a = k * .9; u.add(FROND, x + Math.sin(a) * 1.3, h * 1.5 - .15, z + Math.cos(a) * 1.3, k % 2 ? '#2f8f4a' : '#3da355', { ry: a, rx: 1.85, sx: .9, sy: 3, sz: .2 }); }
    u.add(LEAF, x, h * 1.5, z, '#6b4f2a', { sx: .4, sy: .4, sz: .4 });
  } else {
    u.add(TRUNK, x, h / 2, z, '#6e4b30', { sx: .32, sy: h, sz: .32 });
    const green = pick(['#3f8a3a', '#4f9a42', '#357a45']);
    for (const [dx, dy, dz, s] of [[0, .7, 0, 1.7], [1, .2, .4, 1.1], [-.9, .3, -.5, 1.2], [.2, 1.7, -.2, 1.1]]) u.add(LEAF, x + dx, h + dy, z + dz, green, { sx: s, sy: s * .85, sz: s, ry: rnd(0, 3) });
  }
  addSolid(x - .3, z - .3, x + .3, z + .3, h);
}
function acacia(kit, x, z) {
  const u = kit.ch(x, z);
  u.add(TRUNK, x, 2, z, '#6d4a2c', { sx: .3, sy: 4, sz: .3 });
  for (const [dx, dy, dz, s] of [[0, 4.3, 0, 3.2], [1.8, 4, 1, 1.8], [-1.6, 3.9, -.8, 2]]) u.add(LEAF, x + dx, dy, z + dz, '#6f8f32', { sx: s, sy: s * .25, sz: s });
  addSolid(x - .3, z - .3, x + .3, z + .3, 4);
}
function plane(box, x, z) { box(x, 3, z, 3, 3, 18, '#f4f6fa'); box(x, 3, z, 20, .4, 4, '#dde3ea'); box(x, 5.4, z - 8, .4, 3, 3, '#d33'); box(x, 1, z, .6, 2, .6, '#333'); addSolid(x - 2, z - 9, x + 2, z + 9, 5); }
