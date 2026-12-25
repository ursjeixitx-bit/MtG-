import { G, speak, clamp } from './core.js';
import { W, GANGS, path, zoneName } from './world.js';

export const $ = id => document.getElementById(id);
export const input = { jx: 0, jy: 0, look: 0, pitch: 0, a: false, b: false, c: false, pressA: false, pressB: false, pressC: false, keys: {} };

export function toast(msg, t = 3) {
  const e = document.createElement('div'); e.className = 'toast'; e.textContent = msg;
  $('toasts').appendChild(e); while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => e.remove(), t * 1000);
}

/* ---------- dialogues ---------- */
let dlg = null;
export function say(lines, done) {
  dlg = { lines: [...lines], done }; G.paused = true; input.jx = input.jy = 0; nextLine();
}
export function nextLine() {
  if (!dlg) return;
  const l = dlg.lines.shift();
  if (!l) { const d = dlg.done; dlg = null; $('dialog').hidden = true; G.paused = false; d && d(); return; }
  $('dialog').hidden = false; $('who').textContent = l[0]; $('line').textContent = l[1]; speak(l[0], l[1]);
}

/* ---------- menus ---------- */
export function menu(title, items, text = '', opts = {}) {
  G.paused = true; input.jx = input.jy = 0;
  $('menu').hidden = false; $('mtitle').textContent = title; $('mtext').textContent = text;
  const box = $('mitems'); box.textContent = '';
  for (const it of items) {
    if (!it) continue;
    const b = document.createElement('button'); b.textContent = it.label; b.disabled = !!it.off;
    b.onclick = () => { if (!it.keep) closeMenu(); it.fn && it.fn(b); };
    box.appendChild(b);
  }
  if (!opts.noClose) { const b = document.createElement('button'); b.textContent = 'Fermer'; b.className = 'close'; b.onclick = closeMenu; box.appendChild(b); }
}
export function closeMenu() { $('menu').hidden = true; if (!dlg) G.paused = false; }

/* ---------- HUD ---------- */
export function hud(player, car, objective) {
  const h = Math.floor(G.time / 60) % 24, m = Math.floor(G.time % 60);
  $('money').textContent = '$' + Math.floor(G.money);
  $('clock').textContent = String(h).padStart(2, '0') + ':' + String(m - m % 5).padStart(2, '0') + ' ' + ({ clair: '☀️', pluie: '🌧️', orage: '⛈️' })[G.weather];
  $('stars').textContent = G.stars ? '★'.repeat(G.stars) + '☆'.repeat(5 - G.stars) : '';
  $('hp').style.width = G.hp + '%'; $('food').style.width = G.food + '%'; $('energy').style.width = G.energy + '%';
  $('ammo').textContent = G.weapon ? '🔫 ' + G.ammo : '';
  $('zone').textContent = zoneName(player.x, player.z);
  $('obj').textContent = objective || ''; $('obj').hidden = !objective;
  $('car').hidden = !car;
  if (car) $('car').textContent = Math.round(Math.abs(car.v) * 3.6) + ' km/h  ⛽' + Math.round(car.fuel) + '%  🔧' + Math.max(0, Math.round(car.hp / car.T.hp * 100)) + '%';
}

/* ---------- cartes ---------- */
let base = null; const S = .5;
function drawBase() {
  const b = W.bounds; base = document.createElement('canvas'); base.width = (b.x1 - b.x0) * S; base.height = (b.z1 - b.z0) * S;
  const g = base.getContext('2d'); g.fillStyle = '#1f5f86'; g.fillRect(0, 0, base.width, base.height);
  const X = x => (x - b.x0) * S, Z = z => (z - b.z0) * S;
  g.fillStyle = '#6f9a5c'; for (const r of W.lands) g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
  g.fillStyle = '#2b87b8'; for (const r of W.lakes) g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
  g.strokeStyle = '#d8d8d8'; g.lineWidth = 4;
  for (const r of W.roads) { g.beginPath(); g.moveTo(X(r.ax), Z(r.az)); g.lineTo(X(r.bx), Z(r.bz)); g.stroke(); }
}
const ICON = { maison: '🏠', garage: '🔧', commissariat: '👮', hopital: '🏥', banque: '🏦', casino: '🎰', resto: '🍗', armes: '🔫', bureau: '🏢', station: '⛽', gare: '🚝', heliport: '🚁', foot: '⚽', base: '🎖️' };
function overlay(g, scale, player, target, big) {
  const b = W.bounds, X = x => (x - b.x0) * S, Z = z => (z - b.z0) * S;
  for (const c of GANGS) { g.fillStyle = c.owned ? '#ffd700' : c.color; g.globalAlpha = .4; g.beginPath(); g.arc(X(c.x), Z(c.z), 17, 0, 7); g.fill(); g.globalAlpha = 1; }
  if (target) {
    const p = path(player.x, player.z, target.x, target.z);
    g.strokeStyle = '#c04dff'; g.lineWidth = 3.5 / Math.min(1, scale); g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(player.x), Z(player.z));
    for (let i = 1; i < p.length; i++) g.lineTo(X(p[i].x), Z(p[i].z));
    g.stroke();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = (big ? 13 : 10) + 'px system-ui';
  for (const p of W.pois) if (ICON[p.type]) g.fillText(ICON[p.type], X(p.x), Z(p.z));
  if (target) { g.fillStyle = '#ffe600'; g.beginPath(); g.arc(X(target.x), Z(target.z), 6, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); }
}
export function minimap(player, yaw, target, cops) {
  if (!base) drawBase();
  const c = $('mini'), g = c.getContext('2d'), b = W.bounds, k = 1.5;
  g.save(); g.clearRect(0, 0, 150, 150);
  g.beginPath(); g.arc(75, 75, 74, 0, 7); g.clip(); g.fillStyle = '#1f5f86'; g.fillRect(0, 0, 150, 150);
  g.translate(75, 75); g.rotate(yaw - Math.PI); g.scale(k, k); g.translate(-(player.x - b.x0) * S, -(player.z - b.z0) * S);
  g.drawImage(base, 0, 0); overlay(g, k, player, target);
  g.fillStyle = '#2f6bff'; for (const p of cops) { g.fillRect((p.x - b.x0) * S - 3, (p.z - b.z0) * S - 3, 6, 6); }
  g.restore();
  g.save(); g.translate(75, 75); g.rotate(yaw - player.a);
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
}
export function bigMap(player, target, onPick) {
  if (!base) drawBase();
  G.paused = true; $('bigmap').hidden = false;
  const c = $('bm'), g = c.getContext('2d'), b = W.bounds; c.width = base.width; c.height = base.height;
  const draw = t => {
    g.drawImage(base, 0, 0); overlay(g, 1, player, t, true);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc((player.x - b.x0) * S, (player.z - b.z0) * S, 6, 0, 7); g.fill(); g.stroke();
  };
  draw(target);
  let chosen = null;
  c.onclick = e => {
    const r = c.getBoundingClientRect(), s = Math.min(r.width / c.width, r.height / c.height);
    const ox = (r.width - c.width * s) / 2, oy = (r.height - c.height * s) / 2;
    chosen = { x: (e.clientX - r.left - ox) / s / S + b.x0, z: (e.clientY - r.top - oy) / s / S + b.z0 };
    draw(chosen);
  };
  $('bmok').onclick = () => { $('bigmap').hidden = true; G.paused = false; if (chosen) onPick(chosen); };
  $('bmclear').onclick = () => { $('bigmap').hidden = true; G.paused = false; onPick(null); };
}

/* ---------- commandes tactiles et clavier ---------- */
export function initInput() {
  const joy = $('joy'), knob = $('knob'), look = $('look');
  let jid = null, lid = null, jx0 = 0, jy0 = 0, lx = 0, ly = 0;
  const jmove = e => {
    let dx = e.clientX - jx0, dy = e.clientY - jy0; const d = Math.hypot(dx, dy), R = 55;
    if (d > R) { dx *= R / d; dy *= R / d; }
    input.jx = dx / R; input.jy = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); const r = joy.getBoundingClientRect(); jx0 = r.left + r.width / 2; jy0 = r.top + r.height / 2; jmove(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jmove(e); });
  const jend = e => { if (e.pointerId !== jid) return; jid = null; input.jx = input.jy = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  look.addEventListener('pointerdown', e => { lid = e.pointerId; look.setPointerCapture(lid); lx = e.clientX; ly = e.clientY; });
  look.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; input.look += (e.clientX - lx) * .008; input.pitch += (e.clientY - ly) * .004; lx = e.clientX; ly = e.clientY; });
  const lend = e => { if (e.pointerId === lid) lid = null; };
  look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
  for (const [id, k, K] of [['btnA', 'a', 'pressA'], ['btnB', 'b', 'pressB'], ['btnC', 'c', 'pressC']]) {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); input[k] = true; input[K] = true; });
    const up = () => { input[k] = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
  const map = { KeyE: 'a', KeyF: 'b', Space: 'c' };
  addEventListener('keydown', e => { input.keys[e.code] = true; const k = map[e.code]; if (k && !e.repeat) { input[k] = true; input['press' + k.toUpperCase()] = true; } if (e.code === 'Enter') nextLine(); });
  addEventListener('keyup', e => { input.keys[e.code] = false; const k = map[e.code]; if (k) input[k] = false; });
  $('dialog').addEventListener('click', nextLine);
  addEventListener('contextmenu', e => e.preventDefault());
}
export function labels(a, b, c) { $('btnA').textContent = a; $('btnB').textContent = b; $('btnC').textContent = c; }
