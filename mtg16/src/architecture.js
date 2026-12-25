/* Maisons, immeubles, boutiques, tours et cases. */
import { THREE, rnd, irnd, pick } from './core.js';

const MURS = ['#f6e3c1', '#eab896', '#c9dcea', '#f4f1ea', '#d3e0bd', '#f0c3bb', '#f7e29a', '#d8cfe6'];
const TOITS = ['#b4533a', '#8e3b2c', '#5b6470', '#7a4a2b', '#3f6b57'];
const AUVENTS = ['#c0392b', '#1f6f8b', '#2e7d4f', '#d68a1e', '#6c3483'];
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14), CONE = new THREE.ConeGeometry(1, 1, 14);

/* toit à quatre pans avec faîtage */
const roofCache = new Map();
function hipRoof(w, d, h) {
  const id = w + ':' + d + ':' + h; if (roofCache.has(id)) return roofCache.get(id);
  const x = w / 2, z = d / 2, rl = Math.max(0, (w - d) / 2);
  const A = [-x, 0, z], B = [x, 0, z], C = [x, 0, -z], D = [-x, 0, -z], E = [-rl, h, 0], F = [rl, h, 0];
  const v = [A, B, F, A, F, E, C, D, E, C, E, F, B, C, F, D, A, E].flat();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
  roofCache.set(id, g); return g;
}

const door = (k, x, z, color = '#6b3f22') => {
  k.box(x, 1.3, z + .02, 1.7, 2.6, .12, '#efe9dc');
  k.box(x, 1.22, z + .1, 1.35, 2.35, .1, color, 'bois', 1.4);
  k.box(x + .45, 1.2, z + .2, .1, .1, .1, '#d9b24a');
  k.box(x, .12, z + .55, 2.2, .24, 1.1, '#b9b4aa', 'dalles', 2);
};
/* murs avec fenêtres : style = volets, brique, moderne ou bureau */
function walls(k, x, z, w, floors, d, color, style, floorH = 3.1, y = 0, bay = 2.8) {
  const h = floors * floorH;
  k.ch(x, z, style).box(x, y + h / 2, z, w, h, d, color, { facade: [Math.max(1, Math.round(w / bay)), Math.max(1, Math.round(d / bay)), floors] });
  return h;
}

export function villa(k, x, z, w, d, color, roof, floors = pick([1, 1, 2])) {
  const h = walls(k, x, z, w, floors, d, color, pick(['volets', 'volets', 'brique']));
  k.box(x, .25, z, w + .2, .5, d + .2, '#8f8a82', 'crepi');
  k.box(x, h + .08, z, w + .7, .16, d + .7, '#efe9dc');
  k.ch(x, z, 'tuiles').add(hipRoof(w + 1.2, d + 1.2, 2.7), x, h + .14, z, roof, { tile: 1.6 });
  k.box(x + w * .25, h + 2.2, z - 1, .7, 1.8, .7, '#a86a52', 'crepi', 1.5);
  door(k, x, z + d / 2);
  /* auvent d'entrée */
  k.ch(x, z, 'tuiles').box(x, 2.95, z + d / 2 + .85, 3.4, .16, 1.8, roof, { tile: 1.6 });
  for (const s of [-1.5, 1.5]) k.box(x + s, 1.45, z + d / 2 + 1.55, .16, 2.9, .16, '#f4efe6');
  k.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h + 2);
}

/* quartier résidentiel : quatre maisons avec jardin et clôture */
export function houses(k, bx, bz) {
  for (const [dx, dz] of [[-9, -10], [9, -10], [-9, 6], [9, 6]]) {
    const x = bx + dx, z = bz + dz;
    k.box(x, .2, z + 1, 16, .06, 14, '#69ad55', 'herbe', 4);
    k.box(x, .25, z + 6, 1.6, .05, 5, '#c9c4b8', 'dalles', 2);
    villa(k, x, z - 1, rnd(8, 10.5), rnd(6.5, 8), pick(MURS), pick(TOITS));
    for (const s of [-1, 1]) {
      for (let fx = 1.5; fx <= 7.6; fx += .75) k.box(x + s * fx, .6, z + 8, .14, .9, .08, '#f1ede4');
      k.box(x + s * 4.55, .85, z + 8, 6.3, .1, .06, '#f1ede4');
      k.solid(x + s * 4.55 - 3.15, z + 7.9, x + s * 4.55 + 3.15, z + 8.1, 1);
    }
    if (Math.random() < .5) k.tree(x + pick([-6, 6]), z + 5);
  }
}

/* immeuble d'habitation avec commerces au rez-de-chaussée */
function building(k, x, z, w, d, floors) {
  const color = pick(MURS), style = pick(['volets', 'brique', 'moderne']), gh = 3.6;
  k.box(x, gh / 2, z, w, gh, d, '#8d8880', 'crepi');
  const h = gh + walls(k, x, z, w, floors, d, color, style, 3.1, gh);
  const awning = pick(AUVENTS), front = z + d / 2;
  const n = Math.max(1, Math.floor(w / 5));
  for (let i = 0; i < n; i++) {
    const sx = x - w / 2 + (i + .5) * w / n;
    k.ch(x, z, 'bureau').box(sx - .7, 1.45, front + .05, w / n - 2.4, 2.5, .1, '#ffffff', { facade: [1, 1, 1] });
    door(k, sx + w / n / 2 - 1.2, front, pick(['#27384f', '#6b3f22', '#7b1f1f']));
    k.ch(x, z).box(sx - .2, 3.05, front + .65, w / n - .8, .12, 1.35, awning, { rx: .28 });
  }
  k.box(x, gh + .1, z, w + .35, .25, d + .35, '#efe9dc');
  if (style !== 'moderne' || Math.random() < .5) for (let f = 1; f < floors; f++) for (let bx = -w / 2 + 2.8; bx < w / 2 - 1; bx += 5.6) {
    const y = gh + f * 3.1 + .25;
    k.box(x + bx, y, front + .55, 2.6, .16, 1.1, '#d8d3c9');
    k.box(x + bx, y + 1.05, front + 1.05, 2.6, .08, .08, '#2f333a');
    for (let p = -1.25; p <= 1.26; p += .42) k.box(x + bx + p, y + .55, front + 1.05, .05, 1, .05, '#2f333a');
  }
  k.box(x, h + .12, z, w + .45, .3, d + .45, '#efe9dc');
  k.box(x, h + .3, z, w - .4, .1, d - .4, '#6c6f76', 'asphalte');
  for (const [dx, dz, ww, dd] of [[0, d / 2 - .15, w, .3], [0, -d / 2 + .15, w, .3], [w / 2 - .15, 0, .3, d], [-w / 2 + .15, 0, .3, d]]) k.box(x + dx, h + .6, z + dz, ww, .7, dd, color, 'crepi');
  k.box(x + rnd(-w / 4, w / 4), h + .75, z, 1.6, .9, 1.2, '#b9bec6');
  if (Math.random() < .4) k.ch(x, z).add(CYL, x - w / 4, h + 1.5, z - d / 4, '#3b6ea5', { sx: 1.1, sy: 2, sz: 1.1 });
  k.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h);
}
export function block(k, bx, bz, floors) {
  floors = Math.max(2, Math.min(8, floors));
  const f = () => Math.max(2, floors + irnd(-1, 1));
  if (Math.random() < .5) for (const dx of [-8, 8]) building(k, bx + dx, bz, 14, 26, f());
  else for (const [dx, dz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) building(k, bx + dx, bz + dz, 13, 12, f());
}

/* boutique ou bâtiment public à enseigne */
export function shop(k, x, z, w, h, d, color) {
  const floors = Math.max(1, Math.round((h - 3.8) / 3.1)), front = z + d / 2;
  k.box(x, 1.9, z, w, 3.8, d, color, 'crepi');
  const top = 3.8 + walls(k, x, z, w, floors, d, color, 'moderne', 3.1, 3.8);
  for (const s of [-1, 1]) k.ch(x, z, 'bureau').box(x + s * (w / 4 + 1), 1.6, front + .05, w / 2 - 4, 2.8, .1, '#ffffff', { facade: [2, 1, 1] });
  door(k, x, front, '#27384f');
  k.box(x, 3.55, front + .9, w * .7, .22, 1.9, color);
  k.box(x, top + .15, z, w + .6, .35, d + .6, '#efe9dc');
  k.box(x, top + .4, z, w - .4, .2, d - .4, '#5b5f68', 'asphalte');
  k.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, top);
}

export function tower(k, x, z, w, h, d, color) {
  const floors = Math.max(5, Math.round(h / 3.4));
  k.box(x, 2.2, z, w + 1.2, 4.4, d + 1.2, '#cfc9bd', 'dalles', 2);
  for (const s of [-1, 1]) k.ch(x, z, 'bureau').box(x + s * (w / 4 + 1), 1.7, z + d / 2 + .66, w / 2 - 3, 3, .1, '#ffffff', { facade: [2, 1, 1] });
  door(k, x, z + d / 2 + .65, '#1d2633');
  k.box(x, 3.8, z + d / 2 + 1.6, 6, .25, 2.4, '#3d4148');
  const top = 4.4 + walls(k, x, z, w - 2, floors, d - 2, color, 'bureau', 3.4, 4.4, 3);
  k.box(x, top + .3, z, w - 1.4, .6, d - 1.4, '#e6e8ec');
  k.box(x, top + 1.6, z, w * .4, 2, d * .4, '#8d939e', 'crepi');
  k.box(x, top + 5, z, .2, 5, .2, '#d33');
  k.solid(x - w / 2 - .6, z - d / 2 - .6, x + w / 2 + .6, z + d / 2 + .6, top);
}

/* village de la savane : cases rondes au toit de paille */
export function village(k, bx, bz) {
  k.box(bx, .2, bz, 35, .06, 35, '#d9b878', 'sable', 4);
  for (const [dx, dz] of [[-10, -10], [9, -11], [-11, 8], [10, 6]]) {
    const x = bx + dx + rnd(-1.5, 1.5), z = bz + dz + rnd(-1.5, 1.5), rad = rnd(3, 4);
    k.ch(x, z, 'crepi').add(CYL, x, 1.5, z, pick(['#c98d5a', '#b9774a', '#d9a773']), { sx: rad, sy: 3, sz: rad, tile: 2 });
    k.ch(x, z, 'paille').add(CONE, x, 4.4, z, '#d9bf7a', { sx: rad + 1.1, sy: 3.2, sz: rad + 1.1, tile: 2 });
    k.box(x, 1.1, z + rad - .05, 1.3, 2.2, .25, '#4a2f1a', 'bois', 1.2);
    k.solid(x - rad * .8, z - rad * .8, x + rad * .8, z + rad * .8, 4);
  }
  k.tree(bx, bz);
}
