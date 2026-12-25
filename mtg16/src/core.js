import * as THREE from 'three';
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
export { THREE };

export const G = {
  time: 9 * 60, weather: 'clair', weatherT: 90,
  money: 500, hp: 100, armor: 0, food: 100, energy: 100, ammo: 0, weapon: false,
  stars: 0, heat: 0, arrests: 0, permis: 12,
  chapter: 0, owned: {}, dog: false, job: {}, treasures: [], recruits: 0,
  tune: { color: 0, engine: 0, armor: 0, nitro: 0, turbo: 0, aileron: 0, neon: 0, jantes: 0, kit: 0, susp: 0, klaxon: 0 },
  paused: true, mission: null, gps: null, seenIntro: false, voice: true, radio: 0,
  humans: [], cars: [], fx: [], t: 0
};

export const rnd = (a, b) => a + Math.random() * (b - a);
export const irnd = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/* ---------- géométrie fusionnée (peu d'appels de dessin) ----------
   tile = taille en mètres d'un motif de texture (coordonnées du monde) */
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const col = new THREE.Color(), mtx = new THREE.Matrix4(), nm = new THREE.Matrix3(), vv = new THREE.Vector3(), nn = new THREE.Vector3(), qq = new THREE.Quaternion(), ee = new THREE.Euler();
const flat = new WeakMap();
export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  add(geo, x, y, z, color, o = {}) {
    let g = flat.get(geo); if (!g) { g = geo.index ? geo.toNonIndexed() : geo; flat.set(geo, g); }
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    col.set(color);
    mtx.compose(vv.set(x, y, z), qq.setFromEuler(ee.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), nn.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    nm.getNormalMatrix(mtx);
    for (let i = 0; i < P.count; i++) {
      vv.fromBufferAttribute(P, i).applyMatrix4(mtx); nn.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(vv.x, vv.y, vv.z); this.n.push(nn.x, nn.y, nn.z); this.c.push(col.r, col.g, col.b);
      let u = 0, v = 0;
      if (o.facade) {
        const f = o.facade, side = Math.abs(N.getX(i)) > .5;
        if (Math.abs(N.getY(i)) > .5) { u = v = .02; } else { u = U.getX(i) * f[side ? 1 : 0]; v = U.getY(i) * f[2]; }
      } else if (o.tile) {
        if (Math.abs(nn.y) > .45) { u = vv.x / o.tile; v = vv.z / o.tile; } else { u = (Math.abs(nn.x) > Math.abs(nn.z) ? vv.z : vv.x) / o.tile; v = vv.y / o.tile; }
      }
      this.u.push(u, v);
    }
    return this;
  }
  box(x, y, z, w, h, d, color, o = {}) { return this.add(UNIT, x, y, z, color, { ...o, sx: w, sy: h, sz: d }); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat = MAT) { return new THREE.Mesh(this.geo(), mat); }
}
export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });

export function textSprite(text, color = '#fff', scale = 8) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.font = 'bold 46px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(10,12,20,.75)';
  const w = Math.min(500, g.measureText(text).width + 40);
  g.fillRect(256 - w / 2, 12, w, 72);
  g.fillStyle = color; g.fillText(text, 256, 50, 480);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  s.scale.set(scale, scale * 96 / 512, 1);
  return s;
}

/* ---------- sons, radio et voix (tout est fabriqué par le code) ---------- */
let ac = null, master, noiseBuf, engOsc, engGain, sirGain, sirOsc, rainGain;
export const Audio_ = {
  init() {
    if (ac) { ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); master = ac.createGain(); master.gain.value = .6; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const mk = (type, f) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.value = 0; o.connect(g); g.connect(master); o.start(); return [o, g]; };
    [engOsc, engGain] = mk('sawtooth', 50); [sirOsc, sirGain] = mk('square', 700);
    const r = ac.createBufferSource(); r.buffer = noiseBuf; r.loop = true; rainGain = ac.createGain(); rainGain.gain.value = 0;
    const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500; r.connect(f); f.connect(rainGain); rainGain.connect(master); r.start();
  },
  loop(speed, driving, siren, rain) {
    if (!ac) return;
    engGain.gain.value = driving ? .035 : 0; engOsc.frequency.value = 45 + Math.abs(speed) * 4;
    sirGain.gain.value = siren ? .025 : 0; sirOsc.frequency.value = (ac.currentTime % 1 < .5) ? 650 : 900;
    rainGain.gain.value = rain ? .06 : 0;
  },
  noise(dur, freq, vol) {
    if (!ac) return;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(); s.stop(ac.currentTime + dur);
  },
  tone(f, dur, type = 'square', vol = .08, when = 0) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
  },
  shot() { this.noise(.18, 2500, .5); },
  punch() { this.noise(.08, 600, .7); },
  crash(v = 1) { this.noise(.35, 900, Math.min(.9, v)); },
  boom() { this.noise(1.2, 350, 1); },
  coin() { this.tone(880, .1); this.tone(1320, .2, 'square', .08, .09); },
  horn() { if (G.tune.klaxon) [523, 659, 784, 1046].forEach((f, i) => this.tone(f, .18, 'square', .1, i * .16)); else this.tone(392, .4, 'sawtooth', .12); },
  bark() { this.tone(300, .08, 'sawtooth', .15); this.tone(240, .1, 'sawtooth', .15, .12); }
};

export const STATIONS = [
  { n: 'Radio coupée' },
  { n: 'Soleil FM', bpm: 112, scale: [0, 2, 4, 7, 9], root: 220, w: 'triangle' },
  { n: 'Rumba Port', bpm: 126, scale: [0, 4, 5, 7, 9, 11], root: 262, w: 'sine' },
  { n: 'Lion Rap', bpm: 88, scale: [0, 3, 5, 7, 10], root: 110, w: 'square' },
  { n: 'Savane Zen', bpm: 66, scale: [0, 2, 5, 7, 9], root: 196, w: 'sine' },
  { n: 'Makoko Électro', bpm: 132, scale: [0, 3, 5, 7, 8], root: 147, w: 'sawtooth' },
  { n: 'Kisanga Rock', bpm: 140, scale: [0, 3, 5, 6, 7, 10], root: 164, w: 'sawtooth' }
];
let beatT = 0, beat = 0;
export function radioTick(dt, on) {
  const s = STATIONS[G.radio];
  if (!ac || !on || !s.bpm) return;
  beatT -= dt; if (beatT > 0) return;
  beatT = 30 / s.bpm; beat++;
  const n = i => s.root * Math.pow(2, s.scale[i % s.scale.length] / 12);
  if (beat % 4 === 0) Audio_.noise(.09, 200, .35);
  if (beat % 4 === 2) Audio_.noise(.06, 4000, .12);
  if (beat % 2 === 0) Audio_.tone(n((beat >> 4) * 2) / 2, .22, 'triangle', .07);
  if (Math.random() < .6) Audio_.tone(n(irnd(0, 9)) * 2, .18, s.w, .022);
}

export function speak(who, text) {
  if (!G.voice) return;
  const pitch = { 'Kayo': .95, 'Mama Ngozi': 1.25, 'Zoé': 1.45, 'Inspecteur Malu': .7, 'Kader': .6, 'Sefu': .45, 'Bako': .75, 'Radio': 1.1 }[who] || 1;
  try {
    const p = TextToSpeech;
    if (Capacitor.isNativePlatform()) { p.stop().catch(() => {}).then(() => p.speak({ text, lang: 'fr-FR', pitch, rate: 1.05 }).catch(() => {})); return; }
    if (window.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; u.pitch = pitch; speechSynthesis.speak(u);
    }
  } catch (e) { /* pas de voix : le texte reste affiché */ }
}
