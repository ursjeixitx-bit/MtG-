/* Textures réalistes dessinées par le code (murs, fenêtres, tuiles, asphalte…). */
import { THREE } from './core.js';

function canvas(n, draw) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); return c; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function grain(g, n, base, amp, count = 2600, size = 3) {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let i = 0; i < count; i++) { g.fillStyle = r() < .5 ? `rgba(0,0,0,${r() * amp})` : `rgba(255,255,255,${r() * amp})`; g.fillRect(r() * n, r() * n, 1 + r() * size, 1 + r() * size); }
}
function glass(g, x, y, w, h) {
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#9fc4dd'); gr.addColorStop(.45, '#3d5a75'); gr.addColorStop(.55, '#587a96'); gr.addColorStop(1, '#22364a');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
function frame(g, x, y, w, h, c = '#f4efe6') { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 5, y - 3, w + 14, h + 14); g.fillStyle = c; g.fillRect(x - 7, y - 7, w + 14, h + 14); glass(g, x, y, w, h); g.fillStyle = c; g.fillRect(x + w / 2 - 3, y, 6, h); g.fillRect(x, y + h * .38, w, 5); }
const sill = (g, x, y, w) => { g.fillStyle = '#d8d0c2'; g.fillRect(x - 14, y, w + 28, 11); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x - 10, y + 11, w + 24, 8); };

/* une "travée" de façade = une fenêtre ; lit = fenêtre allumée la nuit */
const FACADES = {
  volets(g, n) { grain(g, n, '#f1ece2', .06); frame(g, 84, 62, 88, 128); sill(g, 84, 197, 88);
    for (const x of [38, 179]) { g.fillStyle = '#3f6b57'; g.fillRect(x, 55, 39, 142); g.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 64; y < 192; y += 11) g.fillRect(x + 4, y, 31, 4); } return [84, 62, 88, 128]; },
  brique(g, n) { g.fillStyle = '#cfc3b4'; g.fillRect(0, 0, n, n);
    for (let y = 0, k = 0; y < n; y += 16, k++) for (let x = -(k % 2) * 16; x < n; x += 32) { const v = 165 + r() * 60 | 0; g.fillStyle = `rgb(${v},${v * .58 | 0},${v * .45 | 0})`; g.fillRect(x + 1, y + 1, 29, 13); }
    g.fillStyle = '#e9e2d5'; g.fillRect(66, 40, 124, 20); frame(g, 74, 66, 108, 130); sill(g, 74, 203, 108); return [74, 66, 108, 130]; },
  moderne(g, n) { grain(g, n, '#eceae6', .05); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, n, 9); frame(g, 40, 48, 176, 158, '#4a4f57'); g.fillStyle = 'rgba(255,240,210,.35)'; g.fillRect(46, 54, 40, 146); return [40, 48, 176, 158]; },
  bureau(g, n) { glass(g, 0, 0, n, n); g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(30, 0); g.lineTo(110, 0); g.lineTo(10, n); g.lineTo(-70, n); g.fill();
    g.fillStyle = '#aeb6c0'; for (const x of [0, 125, 250]) g.fillRect(x, 0, 6, n); g.fillStyle = '#7d8794'; g.fillRect(0, n - 42, n, 42); return [8, 6, 240, 204]; }
};

export function facadeMaterials() {
  const out = {};
  for (const [name, draw] of Object.entries(FACADES)) {
    let win; const day = canvas(256, (g, n) => { win = draw(g, n); });
    const night = canvas(256, (g, n) => { g.fillStyle = '#000'; g.fillRect(0, 0, n, n); });
    /* carte d'émission sur 4×4 travées pour varier les fenêtres allumées */
    const big = canvas(512, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); const [x, y, w, h] = win.map(v => v / 2); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (r() < .45) { g.fillStyle = r() < .7 ? '#ffcf73' : '#cfe4ff'; g.fillRect(i * 128 + x, j * 128 + y, w, h); } });
    const e = tex(big); e.repeat.set(.25, .25);
    out[name] = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex(day), emissive: 0xffffff, emissiveMap: e, emissiveIntensity: 0 });
  }
  return out;
}

export function surfaceMaterials() {
  const m = (c, o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, map: tex(c), ...o });
  return {
    crepi: m(canvas(128, (g, n) => grain(g, n, '#f0ede6', .1))),
    tuiles: m(canvas(128, (g, n) => { g.fillStyle = '#d8d0ca'; g.fillRect(0, 0, n, n); for (let y = 0, k = 0; y < n; y += 16, k++) for (let x = -(k % 2) * 8; x < n; x += 16) { const v = 185 + r() * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(x + 8, y + 6, 8, 0, Math.PI); g.fill(); g.fillRect(x, y, 16, 6); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y, 2, 14); } })),
    bois: m(canvas(128, (g, n) => { grain(g, n, '#e8e2da', .1, 900); for (let x = 0; x < n; x += 21) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 0, 2, n); } })),
    paille: m(canvas(128, (g, n) => { g.fillStyle = '#d9c58f'; g.fillRect(0, 0, n, n); for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? '#a88a4a' : '#f3e3b0'; g.fillRect(r() * n, r() * n, 1.5, 8 + r() * 14); } })),
    herbe: m(canvas(128, (g, n) => grain(g, n, '#e4ecd9', .22, 1800, 3))),
    asphalte: m(canvas(128, (g, n) => grain(g, n, '#e6e6e8', .28, 3000, 2))),
    dalles: m(canvas(128, (g, n) => { grain(g, n, '#efeeea', .1); g.fillStyle = 'rgba(0,0,0,.28)'; for (let x = 0; x < n; x += 32) { g.fillRect(x, 0, 2, n); g.fillRect(0, x, n, 2); } })),
    sable: m(canvas(128, (g, n) => grain(g, n, '#f3ecd8', .14, 2600, 2)))
  };
}

export function skyDome() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 512, 256);
  for (let k = 0; k < 26; k++) { const x = r() * 512, y = 40 + r() * 80, s = 8 + r() * 18; for (let i = 0; i < 14; i++) { const gr = g.createRadialGradient(x + (r() - .5) * s * 4, y + (r() - .5) * s, 0, x + (r() - .5) * s * 4, y, s); gr.addColorStop(0, 'rgba(255,255,255,.34)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - s * 4, y - s * 2, s * 8, s * 4); } }
  const t = tex(c);
  return new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}
