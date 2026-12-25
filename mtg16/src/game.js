import { THREE, G, Audio_, speak, STATIONS, rnd, irnd, pick, clamp, dist, angDiff, textSprite } from './core.js';
import { W, GANGS, GARES, TRACK_Y, poi, path, nearestNode, onLand, zoneName } from './world.js';
import { Human, Vehicle, startTraffic, trafficAI, makeAnimal, addToScene, removeFromScene } from './actors.js';
import { CHAPTERS } from './story.js';
import { makeModel, play } from './people.js';
import { toast, say, menu, closeMenu, input } from './ui.js';

export const P = { me: null, car: null, x: 0, z: 0, y: 0, a: 0, vy: 0, train: null };
const PERSIST = ['money', 'armor', 'ammo', 'weapon', 'arrests', 'permis', 'chapter', 'owned', 'dog', 'job', 'seenIntro', 'voice', 'tune', 'time', 'food', 'energy', 'hp'];

export function save() {
  try { const o = {}; for (const k of PERSIST) o[k] = G[k]; localStorage.setItem('mtg16', JSON.stringify(o)); } catch (e) {}
}
export function load() {
  try { const o = JSON.parse(localStorage.getItem('mtg16')); if (o) { Object.assign(G, o); G.hp = Math.max(30, G.hp); for (const g of GANGS) g.owned = !!G.owned[g.name]; return true; } } catch (e) {}
  return false;
}
export const pay = n => { if (G.money < n) { toast('Pas assez d’argent ($' + n + ')'); return false; } G.money -= n; Audio_.coin(); return true; };
const earn = n => { G.money += n; Audio_.coin(); toast('+ $' + n); };

/* ================= départ ================= */
const animals = []; let dog = null, train = null, heli = null, beam = null, racketT = 60;
export function spawnWorld() {
  const h = poi('Maison de Mama Ngozi');
  P.me = new Human(h.x, h.z + 3, { model: 'hoodie', shirt: '#d62828', pants: '#1d3557' }, { kind: 'player' });
  G.humans.splice(G.humans.indexOf(P.me), 1);
  P.x = h.x; P.z = h.z + 3;
  const park = (t, x, z, a = Math.PI / 2, c) => { const v = new Vehicle(t, x, z, a, c); v.parked = true; return v; };
  park('berline', h.x + 9, h.z + 10); park('moto', h.x - 9, h.z + 8, Math.PI / 2, '#111111'); park('velo', h.x - 12, h.z + 8, Math.PI / 2, '#2e86de');
  const ho = poi('Hôpital Saint-Luc'); park('ambulance', ho.x + 8, ho.z + 10);
  park('helico', -262, 48, -Math.PI / 2);
  park('helico', 400, 200 - 14, 0);
  for (const [x, z] of [[-196, -85], [-196, -50], [-196, 25], [-409, -219], [-459, 16], [-359, 296]]) park('bateau', x, z, -Math.PI / 2);
  for (const n of ['Résto', 'Garage Lumière', 'Case à manger Zamba', 'Poisson Braisé Makoko', 'Maquis Kisanga', 'Grill du Nord']) { const p = poi(n); if (p) park(pick(['berline', 'moto', 'sport']), p.x - 9, p.z + 10); }
  park('camion', -135, -309); park('camion', -135, -301);
  const names = [['Mama Ngozi', 'Maison de Mama Ngozi', { model: 'fformal', shirt: '#f4a261' }], ['Zoé', 'Garage de Zoé', { model: 'fworker', shirt: '#2a9d8f' }], ['Inspecteur Malu', 'Commissariat', { model: 'suit', shirt: '#6c757d' }]];
  for (const [n, at, look] of names) {
    const p = poi(at), u = new Human(p.x - 4, p.z - 1, look, { kind: 'npc', named: n }); u.a = 0;
    const s = textSprite(n, '#fff', 3.6); s.position.y = 2.3; u.mesh.add(s); u.waving = false;
  }
  for (let i = 0; i < 16; i++) {
    const kind = pick(['girafe', 'elephant', 'lion', 'girafe']), m = makeAnimal(kind);
    let x, z; do { x = rnd(-130, 225); z = rnd(275, 470); } while (Math.abs(x) < 64 && z < 385);
    addToScene(m); animals.push({ m, x, z, a: rnd(0, 6), t: rnd(0, 5), sp: kind === 'lion' ? 2 : 1.2 });
  }
  /* train du monorail */
  train = new THREE.Group();
  for (let i = -1; i <= 1; i++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 6.4), new THREE.MeshLambertMaterial({ color: i ? '#e8eef5' : '#40c4ff' }));
    car.position.z = i * 6.8; train.add(car);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.7, .8, 5.4), new THREE.MeshLambertMaterial({ color: '#22344a' })); win.position.set(0, .4, i * 6.8); train.add(win);
  }
  train.userData = { i: 0, t: 0 }; addToScene(train);
  if (G.dog) spawnDog();
}

/* ================= population autour du joueur ================= */
let popT = 0;
export function populate(dt) {
  popT -= dt; if (popT > 0) return; popT = .5;
  for (const h of G.humans) {
    if (h.dead || h.kind === 'npc' || h.kind === 'enemy' || h.kind === 'ally') continue;
    if (dist(h.x, h.z, P.x, P.z) > 120) h.remove();
  }
  for (const c of G.cars) {
    if (c.dead || c === P.car || c.parked || c.keep) continue;
    if (dist(c.x, c.z, P.x, P.z) > (c.ai?.mode === 'traffic' ? 170 : 220)) c.remove();
  }
  G.humans = G.humans.filter(h => !h.dead); G.cars = G.cars.filter(c => !c.dead);
  if (G.cars.filter(c => c.ai?.mode === 'traffic').length < 12) {
    const near = W.nodes.filter(n => { const d = dist(n.x, n.z, P.x, P.z); return d > 55 && d < 150 && n.adj.length; });
    if (near.length) {
      const n = pick(near), v = new Vehicle(pick(['berline', 'berline', 'sport', 'taxi', 'camion', 'moto']), n.x, n.z);
      startTraffic(v, n);
      if (G.cars.some(c => c !== v && !c.dead && dist(c.x, c.z, v.x, v.z) < 9)) v.remove();
    }
  }
  if (G.humans.filter(h => h.kind === 'civil').length < 22) {
    const near = W.blocks.filter(b => { const d = dist(b.x, b.z, P.x, P.z); return d > 20 && d < 90; });
    if (near.length) {
      const b = pick(near), corners = [[-17, -17], [17, -17], [17, 17], [-17, 17]], k = irnd(0, 3);
      const h = new Human(b.x + corners[k][0], b.z + corners[k][1], {}, {}); h.home = b; h.wp = (k + 1) % 4;
    }
  }
  for (const g of GANGS) {
    const near = dist(g.x, g.z, P.x, P.z) < 90;
    const have = G.humans.some(h => h.kind === 'gang' && h.gang === g);
    if (near && !have && !g.owned && !g.cleared) for (let i = 0; i < 4; i++) {
      const h = new Human(g.x + rnd(-6, 2), g.z + rnd(-2, 4), { shirt: g.color, pants: '#15151a', cap: g.color }, { kind: 'gang', gang: g, hp: 60 });
      h.post = { x: h.x, z: h.z };
    }
  }
}

/* ================= combats ================= */
const tracers = [];
function tracer(ax, ay, az, bx, by, bz, color = 0xffe066) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]), new THREE.LineBasicMaterial({ color }));
  addToScene(l); tracers.push({ l, t: .08 });
}
export function crime(min, add = 0) {
  const s = clamp(Math.max(min, G.stars + add), 0, 5);
  if (s > G.stars) { G.stars = s; toast('🚨 Recherché : ' + '★'.repeat(s)); }
  G.heat = 14;
}
function hurtHuman(h, d, byPlayer) {
  if (h.down > 0 || h.kind === 'npc') return;
  h.hp -= d;
  if (byPlayer) {
    if (h.kind === 'civil') { crime(1, G.weapon ? 1 : 0); h.fear = 8; }
    if (h.kind === 'cop') crime(2, 1);
    if (h.kind === 'gang') for (const o of G.humans) if (o.kind === 'gang' && o.gang === h.gang) o.hostile = true;
  }
  if (h.hp <= 0) {
    h.down = 8;
    if (byPlayer && (h.kind === 'gang' || h.kind === 'enemy')) { const loot = irnd(10, 40); G.money += loot; toast('K.O. +$' + loot); }
  }
}
export function attack() {
  const gun = G.weapon && G.ammo > 0, range = gun ? 40 : 2.3;
  let best = null, bs = 1e9;
  for (const h of G.humans) {
    if (h.dead || h.down > 0 || h.kind === 'npc' || h.kind === 'ally') continue;
    const d = dist(h.x, h.z, P.x, P.z); if (d > range) continue;
    const off = Math.abs(angDiff(Math.atan2(h.x - P.x, h.z - P.z), P.a)); if (off > (gun ? .7 : 1.3)) continue;
    const score = d * (1 + off * 2) * (h.kind === 'civil' ? 3 : 1);
    if (score < bs) { bs = score; best = h; }
  }
  P.me.atk = .4;
  if (best) P.a = Math.atan2(best.x - P.x, best.z - P.z);
  if (gun) {
    G.ammo--; Audio_.shot();
    const tx = best ? best.x : P.x + Math.sin(P.a) * 30, tz = best ? best.z : P.z + Math.cos(P.a) * 30;
    tracer(P.x, 1.3, P.z, tx, 1.2, tz);
    if (best) hurtHuman(best, 30, true);
    if (G.humans.some(h => (h.kind === 'cop') && dist(h.x, h.z, P.x, P.z) < 40)) crime(2);
    for (const h of G.humans) if (h.kind === 'civil' && dist(h.x, h.z, P.x, P.z) < 30) h.fear = 6;
  } else if (best) { Audio_.punch(); hurtHuman(best, 17, true); best.x += Math.sin(P.a) * .4; best.z += Math.cos(P.a) * .4; }
}
export function hurtPlayer(d) {
  if (G.paused) return;
  const a = Math.min(G.armor, d * .7); G.armor -= a; G.hp -= d - a;
  document.body.classList.add('hit'); setTimeout(() => document.body.classList.remove('hit'), 150);
  if (G.hp <= 0) hospital();
}

/* ================= intelligence des personnages ================= */
export function humansAI(dt) {
  const pc = P.car;
  for (const h of G.humans) {
    if (h.dead) continue;
    h.moving = false; h.atk -= dt; h.cool -= dt;
    if (h.down > 0) { h.down -= dt; if (h.down <= 0 && h.kind !== 'npc') h.remove(); h.sync(); continue; }
    const dx = P.x - h.x, dz = P.z - h.z, d = Math.hypot(dx, dz) || .01;
    if (d > 130) continue;
    if (pc && Math.abs(pc.v) > 5 && d < 1.9) { hurtHuman(h, Math.abs(pc.v) * 4, h.kind !== 'enemy'); if (h.kind === 'civil') crime(1, 1); Audio_.punch(); }
    if (h.kind === 'civil') {
      if (h.fear > 0) { h.fear -= dt; h.move(-dx / d, -dz / d, dt, 4.5); }
      else if (h.home) {
        const c = [[-17, -17], [17, -17], [17, 17], [-17, 17]][h.wp], tx = h.home.x + c[0] - h.x, tz = h.home.z + c[1] - h.z, l = Math.hypot(tx, tz);
        if (l < 1) h.wp = (h.wp + 1) % 4; else h.move(tx / l, tz / l, dt, h.speed);
      }
    } else if (h.kind === 'cop') {
      if (!G.stars) { h.remove(); continue; }
      if (d > 1.6) h.move(dx / d, dz / d, dt, 4.3); else h.a = Math.atan2(dx, dz);
      if (G.stars >= 2 && d < 26 && h.cool <= 0) { h.cool = rnd(1.2, 2.4); h.atk = .3; Audio_.shot(); tracer(h.x, 1.3, h.z, P.x, 1.2, P.z, 0xffaaaa); if (Math.random() < .5) pc ? pc.damage(6) : hurtPlayer(6); }
    } else if (h.kind === 'gang') {
      if (h.hostile) {
        if (d > 45) h.hostile = false;
        else if (d > 1.7) h.move(dx / d, dz / d, dt, 3.8);
        else { h.a = Math.atan2(dx, dz); if (h.cool <= 0) { h.cool = 1.1; h.atk = .3; Audio_.punch(); pc ? pc.damage(3) : hurtPlayer(6); } }
      } else if (h.gang.name !== 'Lions' && !G.mission && d < 11) {
        h.a = Math.atan2(dx, dz); h.warn = (h.warn || 0) + dt;
        if (h.warn > 2 && !h.gang.warned) { h.gang.warned = G.t; const l = 'Ici, c’est chez les ' + h.gang.name + '. Dégage !'; toast('« ' + l + ' »'); speak(h.gang.boss, l); }
        if (h.warn > 6) for (const o of G.humans) if (o.kind === 'gang' && o.gang === h.gang) o.hostile = true;
      } else { h.warn = 0; if (h.gang.warned && G.t - h.gang.warned > 30) h.gang.warned = 0; }
    } else if (h.kind === 'enemy') {
      let t = P, td = d;
      for (const o of G.humans) if (o.kind === 'ally' && o.down <= 0) { const k = dist(o.x, o.z, h.x, h.z); if (k < td) { td = k; t = o; } }
      const ex = t.x - h.x, ez = t.z - h.z, l = Math.hypot(ex, ez) || .01;
      if (l > 1.7) { if (l < 60) h.move(ex / l, ez / l, dt, h.boss ? 3.2 : 3.6); }
      else { h.a = Math.atan2(ex, ez); if (h.cool <= 0) { h.cool = h.boss ? .8 : 1.3; h.atk = .3; Audio_.punch(); if (t === P) pc ? pc.damage(3) : hurtPlayer(h.boss ? 9 : 5); else hurtHuman(t, 8); } }
    } else if (h.kind === 'ally') {
      let foe = null, fd = 20;
      for (const o of G.humans) if ((o.kind === 'enemy' || (o.kind === 'gang' && o.hostile)) && o.down <= 0) { const k = dist(o.x, o.z, h.x, h.z); if (k < fd) { fd = k; foe = o; } }
      const t = foe || P, ex = t.x - h.x, ez = t.z - h.z, l = Math.hypot(ex, ez) || .01;
      if (l > (foe ? 1.6 : 3)) h.move(ex / l, ez / l, dt, l > 8 ? 5 : 3);
      else if (foe && h.cool <= 0) { h.cool = 1; h.atk = .3; h.a = Math.atan2(ex, ez); Audio_.punch(); hurtHuman(foe, 14); }
      if (d > 70) { h.x = P.x + 2; h.z = P.z; }
    } else if (h.kind === 'npc' && d < 8) h.a = Math.atan2(dx, dz);
    h.sync();
  }
  /* savane */
  for (const a of animals) {
    if (dist(a.x, a.z, P.x, P.z) > 200) continue;
    a.t -= dt; if (a.t < 0) { a.t = rnd(3, 9); a.a += rnd(-1.5, 1.5); a.go = Math.random() < .7; }
    if (a.go) {
      const nx = a.x + Math.sin(a.a) * a.sp * dt, nz = a.z + Math.cos(a.a) * a.sp * dt;
      if (nx > -135 && nx < 232 && nz > 268 && nz < 478 && !(Math.abs(nx) < 62 && nz < 382)) { a.x = nx; a.z = nz; } else a.a += Math.PI;
    }
    a.m.position.set(a.x, 0, a.z); a.m.rotation.y = a.a;
  }
  if (dog) {
    let foe = null, fd = 10;
    for (const o of G.humans) if ((o.kind === 'enemy' || (o.kind === 'gang' && o.hostile)) && o.down <= 0) { const k = dist(o.x, o.z, dog.x, dog.z); if (k < fd) { fd = k; foe = o; } }
    const t = foe || P, ex = t.x - dog.x, ez = t.z - dog.z, l = Math.hypot(ex, ez) || .01;
    if (l > (foe ? 1.2 : 2.5)) { dog.x += ex / l * 6 * dt; dog.z += ez / l * 6 * dt; dog.a = Math.atan2(ex, ez); }
    dog.cool -= dt; if (foe && l <= 1.3 && dog.cool <= 0) { dog.cool = 1; Audio_.bark(); hurtHuman(foe, 16); }
    if (l > 60) { dog.x = P.x - 1; dog.z = P.z - 1; }
    dog.m.visible = !P.car; { const run = l > (foe ? 1.2 : 2.5); play(dog.m, foe && !run ? 'Attack' : run ? 'Gallop' : 'Idle'); dog.m.userData.mixer.update(dt); } dog.m.position.set(dog.x, 0, dog.z); dog.m.rotation.y = dog.a;
  }
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; if (t.t <= 0) { removeFromScene(t.l); t.l.geometry.dispose(); tracers.splice(i, 1); } }
}
const makeDog = () => makeModel('dog', {}, .75, 'dog');
function spawnDog() { if (dog) return; dog = { m: makeDog(), x: P.x - 1.5, z: P.z, a: 0, cool: 0 }; addToScene(dog.m); }

/* ================= véhicules ================= */
const puffs = [];
const puffGeo = new THREE.BoxGeometry(.7, .7, .7), smokeMat = new THREE.MeshBasicMaterial({ color: '#555', transparent: true, opacity: .6 }), fireMat = new THREE.MeshBasicMaterial({ color: '#ff7b00' });
function puff(x, y, z, mat, s = 1, life = 1) { if (puffs.length > 90) return; const m = new THREE.Mesh(puffGeo, mat); m.position.set(x, y, z); m.scale.setScalar(s); addToScene(m); puffs.push({ m, t: life }); }
export function explode(c) {
  Audio_.boom(); for (let i = 0; i < 30; i++) puff(c.x + rnd(-3, 3), c.y + rnd(.5, 4), c.z + rnd(-3, 3), i % 2 ? fireMat : smokeMat, rnd(1, 3), rnd(.4, 1.6));
  c.wreck = true; c.fire = 0; c.ai = null; c.parked = false; c.v = 0; c.color = '#222222'; c.repaint();
  if (c === P.car) { exitCar(true); hurtPlayer(60); }
  else if (dist(c.x, c.z, P.x, P.z) < 8) hurtPlayer(25);
  setTimeout(() => c.remove(), 8000);
}
export function carsAI(dt) {
  const pc = P.car;
  for (const c of G.cars) {
    if (c.dead) continue;
    if (c.fire > 0) { c.fire -= dt; if (Math.random() < .5) puff(c.x + rnd(-1, 1), c.y + 1.2, c.z + rnd(-1, 1), c.fire < 2.5 ? fireMat : smokeMat, .8, .6); if (c.fire <= 0) explode(c); }
    else if (c.hp < c.T.hp * .4 && !c.wreck && Math.random() < .15) puff(c.x + Math.sin(c.a) * 1.6, c.y + 1.2, c.z + Math.cos(c.a) * 1.6, smokeMat, .6, .9);
    if (c.T.heli) c.rotor.rotation.y += dt * (c === pc ? 25 : 0);
    if (c === pc) { c.sync(); continue; }
    if (c.ai && !c.fire) {
      if (c.ai.mode === 'traffic') trafficAI(c, dt, P);
      else if (c.ai.mode === 'chase') chaseAI(c, dt);
      else if (c.ai.mode === 'race') raceAI(c, dt);
    }
    if (pc && !pc.T.heli && !c.T.heli) {
      const d = dist(c.x, c.z, pc.x, pc.z), min = (c.T.len + pc.T.len) * .42;
      if (d < min && d > .01) {
        const nx = (pc.x - c.x) / d, nz = (pc.z - c.z) / d, push = min - d;
        const cvx = Math.sin(c.a) * c.v, cvz = Math.cos(c.a) * c.v;
        const rel = Math.hypot(Math.sin(pc.a) * pc.v - cvx, Math.cos(pc.a) * pc.v - cvz);
        pc.x += nx * push * .6; pc.z += nz * push * .6; if (!c.parked) { c.x -= nx * push * .4; c.z -= nz * push * .4; }
        if (rel > 6 && !(c.hitT > G.t)) {
          c.hitT = G.t + .8; Audio_.crash(rel / 30); pc.damage(rel * .6); c.damage(rel * 1.2); pc.v *= .5; c.v *= .3;
          if (rel > 22) hurtPlayer((rel - 20) * 1.2);
          if (c.type === 'police') crime(1, 1); else if (rel > 14 && G.humans.some(h => h.kind === 'cop' && dist(h.x, h.z, P.x, P.z) < 30)) crime(1);
        }
      }
    }
    c.sync();
  }
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t -= dt; p.m.position.y += dt * 1.6; p.m.scale.multiplyScalar(1 + dt * .5); if (p.t <= 0) { removeFromScene(p.m); puffs.splice(i, 1); } }
}
function chaseAI(c, dt) {
  if (!G.stars) { c.ai = null; const n = nearestNode(c.x, c.z); if (n.adj.length) startTraffic(c, n); return; }
  const d = dist(c.x, c.z, P.x, P.z);
  c.ai.t = (c.ai.t || 0) - dt;
  if (c.ai.t <= 0) { c.ai.t = .8; c.ai.path = d < 28 ? [{ x: P.x, z: P.z }] : path(c.x, c.z, P.x, P.z); }
  let t = c.ai.path[0];
  while (c.ai.path.length > 1 && dist(c.x, c.z, t.x, t.z) < 8) { c.ai.path.shift(); t = c.ai.path[0]; }
  const diff = angDiff(Math.atan2(t.x - c.x, t.z - c.z), c.a);
  const stop = !P.car && d < 9;
  c.ai.stuck = Math.abs(c.v) < 2 && !stop ? (c.ai.stuck || 0) + dt : Math.max(0, (c.ai.stuck || 0) - dt * 2);
  if (c.ai.stuck > 2) { c.ai.back = 1; c.ai.stuck = 0; }
  if (c.ai.back > 0) { c.ai.back -= dt; c.drive(dt, -1, -Math.sign(diff), false); }
  else c.drive(dt, stop ? 0 : (Math.abs(diff) > 1 ? .4 : clamp(.55 + G.stars * .07, 0, 1)), clamp(-diff * 2, -1, 1), stop);
  if (stop && !c.ai.out) { c.ai.out = true; spawnCop(c.x + 2, c.z); }
}
function spawnCop(x, z) { return new Human(x, z, { model: 'swat', shirt: '#1d3a8a' }, { kind: 'cop', hp: 60 }); }

export function nearCar() {
  let best = null, bd = 4.2;
  for (const c of G.cars) { if (c.dead || c.wreck || c.fire) continue; const d = dist(c.x, c.z, P.x, P.z) - (c.T.boat ? 4 : c.T.heli ? 1.5 : 0); if (d < bd) { bd = d; best = c; } }
  return best;
}
export function enterCar(c) {
  if (c.ai) {
    const h = new Human(c.x - Math.cos(c.a) * 1.8, c.z + Math.sin(c.a) * 1.8, {}, {}); h.fear = 6;
    if (c.type === 'police') crime(2); else if (Math.random() < .5 || G.humans.some(o => o.kind === 'cop' && dist(o.x, o.z, P.x, P.z) < 30)) crime(1);
    c.ai = null;
  }
  P.car = c; c.parked = false; c.keep = true; c.v = 0; P.me.mesh.visible = false;
  toast({ moto: '🏍️ Moto', velo: '🚲 Vélo', bateau: '⛵ Bateau', helico: '🚁 Hélico : B monte, C descend', police: '🚓 Voiture de police !' }[c.type] || '🚗 En route');
}
export function exitCar(force) {
  const c = P.car; if (!c) return;
  if (!force) {
    if (c.T.heli && (c.y > 1 || !onLand(c.x, c.z))) return toast('Pose-toi sur la terre ferme d’abord');
    if (Math.abs(c.v) > 8) return toast('Ralentis pour sortir');
  }
  let x = c.x - Math.cos(c.a) * (c.T.wid / 2 + .9), z = c.z + Math.sin(c.a) * (c.T.wid / 2 + .9);
  if (c.T.boat) {
    let best = null;
    for (let r = 2; r <= 9 && !best; r += 1) for (let k = 0; k < 16; k++) { const px = c.x + Math.sin(k / 16 * 6.283) * r, pz = c.z + Math.cos(k / 16 * 6.283) * r; if (onLand(px, pz)) { best = [px, pz]; break; } }
    if (!best && !force) return toast('Approche-toi d’un quai ou d’une plage');
    if (best) [x, z] = best;
  }
  P.x = x; P.z = z; P.y = 0; P.a = c.a; c.v = 0; c.keep = false; if (!c.wreck) c.parked = true; if (!c.T.heli) c.y = c.T.boat ? -.6 : 0;
  P.car = null; P.me.mesh.visible = true;
}

/* ================= police ================= */
let arrestT = 0, copT = 0, blockT = 8, shootT = 0;
export function police(dt) {
  if (!G.stars) { arrestT = 0; if (heli) { removeFromScene(heli.mesh); removeFromScene(beam); heli.mesh = null; heli = null; } return; }
  const cars = G.cars.filter(c => !c.dead && c.type === 'police' && c.ai?.mode === 'chase');
  const cops = G.humans.filter(h => !h.dead && h.kind === 'cop' && h.down <= 0);
  const seen = cars.some(c => dist(c.x, c.z, P.x, P.z) < 55) || cops.some(h => dist(h.x, h.z, P.x, P.z) < 40) || G.stars >= 4 && heli;
  if (seen) G.heat = Math.max(G.heat, 10); else G.heat -= dt;
  if (G.heat <= 0) { G.stars--; G.heat = 8; toast(G.stars ? 'La police perd ta trace…' : '✅ Tu as semé la police'); if (!G.stars) return; }
  copT -= dt;
  if (copT <= 0 && cars.length < Math.min(4, G.stars)) {
    copT = 4;
    const near = W.nodes.filter(n => { const d = dist(n.x, n.z, P.x, P.z); return d > 60 && d < 130; });
    if (near.length) { const n = pick(near), v = new Vehicle('police', n.x, n.z, Math.atan2(P.x - n.x, P.z - n.z)); v.ai = { mode: 'chase' }; }
    else if (cops.length < G.stars) spawnCop(P.x + rnd(20, 30), P.z + rnd(-10, 10));
  }
  /* barrages */
  blockT -= dt;
  if (G.stars >= 3 && P.car && !P.car.T.heli && !P.car.T.boat && blockT <= 0) {
    const fx = Math.sin(P.a), fz = Math.cos(P.a);
    const n = W.nodes.find(n => { const ox = n.x - P.x, oz = n.z - P.z, f = ox * fx + oz * fz; return f > 55 && f < 110 && Math.abs(ox * fz - oz * fx) < 4; });
    if (n) {
      blockT = 25; const side = Math.atan2(fz, -fx);
      for (const s of [-1, 1]) { const v = new Vehicle('police', n.x + fz * s * 2.6, n.z - fx * s * 2.6, side); v.parked = false; spawnCop(n.x + fx * 4 + fz * s * 3, n.z + fz * 4 - fx * s * 3); }
      toast('🚧 Barrage routier devant !');
    }
  }
  /* hélico */
  if (G.stars >= 3 && !heli) {
    const v = new Vehicle('helico', P.x - 40, P.z - 40, 0, '#1d2a4a'); G.cars.splice(G.cars.indexOf(v), 1);
    heli = { mesh: v.mesh, rotor: v.rotor, x: P.x - 40, z: P.z - 40 };
    beam = new THREE.Mesh(new THREE.ConeGeometry(5, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#fff8c0', transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }));
    addToScene(beam); toast('🚁 Hélico de police');
  }
  if (heli) {
    heli.x += (P.x - 8 - heli.x) * dt; heli.z += (P.z - 8 - heli.z) * dt;
    const y = P.y + 26;
    heli.mesh.position.set(heli.x, y, heli.z); heli.mesh.rotation.y = Math.atan2(P.x - heli.x, P.z - heli.z); heli.rotor.rotation.y += dt * 25;
    const dark = G.weather !== 'clair' || G.time / 60 % 24 > 19 || G.time / 60 % 24 < 6;
    beam.visible = dark; beam.position.set(P.x, P.y + 13, P.z);
    shootT -= dt;
    if (G.stars >= 5 && shootT <= 0) { shootT = 1.6; Audio_.shot(); tracer(heli.x, y, heli.z, P.x + rnd(-2, 2), P.y + 1, P.z + rnd(-2, 2), 0xff7777); if (Math.random() < .4) P.car ? P.car.damage(9) : hurtPlayer(9); }
  }
  /* arrestation */
  const slow = P.car ? Math.abs(P.car.v) < 2 && !P.car.T.heli && !P.car.T.boat : true;
  const close = cops.some(h => dist(h.x, h.z, P.x, P.z) < (P.car ? 4 : 2)) || (P.car && cars.some(c => dist(c.x, c.z, P.x, P.z) < 7));
  if (slow && close) { arrestT += dt; if (arrestT > 2) busted(); } else arrestT = Math.max(0, arrestT - dt);
}
function clearPolice() {
  G.stars = 0; G.heat = 0; arrestT = 0;
  for (const c of G.cars) if (c.type === 'police' && c !== P.car) c.remove();
  for (const h of G.humans) if (h.kind === 'cop') h.remove();
}
function teleport(name) {
  if (P.car) exitCar(true);
  const p = poi(name); P.x = p.x; P.z = p.z + 2; P.y = 0; P.a = 0; P.train = null; P.me.mesh.visible = true;
}
function busted() {
  const stars = G.stars; let fine = 150 * stars + 100;
  failMission('Arrêté par la police'); clearPolice(); teleport('Commissariat');
  G.arrests++; G.weapon = false; G.ammo = 0;
  const free = n => { G.time += n; toast('Tu es libre'); save(); };
  const bail = amount => menu('🔒 En cellule', [
    { label: 'Payer la caution $' + amount + ' (Mama vient)', off: G.money < amount, fn: () => { pay(amount); say([['Mama Ngozi', 'Encore toi ? C’est la dernière fois que je paie, Kayo !']], () => free(60)); } },
    { label: 'Attendre en cellule (12 heures)', fn: () => { G.food = Math.max(20, G.food - 30); free(720); } }
  ], 'Tu as été conduit au commissariat.', { noClose: true });
  if (G.arrests < 2) return bail(fine);
  menu('⚖️ Procès au tribunal', [
    { label: 'Avocate ($500) : peine divisée par 2', off: G.money < 500, fn: () => { pay(500); bail(Math.round(fine / 2)); } },
    { label: 'Plaider coupable : peine −25 %', fn: () => bail(Math.round(fine * .75)) },
    { label: 'Me défendre seul (35 % d’acquittement)', fn: () => {
      if (Math.random() < .35) say([['Kayo', 'Votre honneur, j’étais juste au mauvais endroit.'], ['Inspecteur Malu', 'Le juge vous croit. Vous avez une chance insolente.']], () => free(120));
      else bail(Math.round(fine * 1.5));
    } }
  ], 'Récidive : le juge t’écoute. Que fais-tu ?', { noClose: true });
}
function hospital() {
  G.hp = 100; failMission('Tu es à terre'); clearPolice();
  const list = ['Hôpital Saint-Luc', 'Clinique Kisanga'].map(poi).sort((a, b) => dist(a.x, a.z, P.x, P.z) - dist(b.x, b.z, P.x, P.z));
  teleport(list[0].name);
  const bill = Math.min(G.money, 200); G.money -= bill; G.time += 360;
  say([['Docteur', '🚑 L’ambulance t’a ramassé. Tu as dormi six heures. La facture : $' + bill + '.']]);
}

/* ================= missions ================= */
let marker = null, rivals = [];
export const M = () => G.mission;
export function initMarker() {
  marker = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 30, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe600', transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false }));
  marker.visible = false; addToScene(marker);
}
export function startMission(def, kind = 'story') {
  if (G.mission) failMission(null);
  G.mission = { def, kind, i: -1, d: {} };
  toast((kind === 'story' ? '📖 Chapitre ' + (G.chapter + 1) + ' — ' : '🎯 ') + def.title, 4);
  nextStep();
}
export function failMission(why) {
  if (!G.mission) return;
  cleanupStep(); if (why) toast('❌ Mission ratée : ' + why, 4);
  if (G.mission.kind === 'story') G.storyWait = 25;
  G.mission = null;
}
function cleanupStep() {
  const m = G.mission; if (!m) return;
  for (const h of G.humans) if (h.kind === 'enemy') h.remove();
  for (const r of rivals) r.remove(); rivals = [];
  if (m.d.car && m.d.car !== P.car) m.d.car.keep = false;
  for (const c of m.d.chests || []) removeFromScene(c.m);
  m.d = {}; G.humans = G.humans.filter(h => !h.dead);
}
function nextStep() {
  const m = G.mission; cleanupStep(); m.i++;
  const s = m.def.steps[m.i];
  if (!s) {
    G.mission = null; earn(m.def.reward || 0); toast('✅ ' + m.def.title + ' : terminé', 4);
    if (m.kind === 'story') { G.chapter++; G.storyWait = 12; if (G.chapter >= CHAPTERS.length) say([['Radio', 'Fin de l’histoire : Port-Soleil est à toi. La ville reste ouverte !']]); }
    m.def.done && m.def.done(); save(); return;
  }
  m.s = s;
  if (s.say) { say(s.say, () => { if (s.gun) { G.weapon = true; G.ammo += s.gun; toast('🔫 Pistolet : ' + G.ammo + ' balles'); } if (G.mission === m) nextStep(); }); return; }
  if (s.go || s.drive) { const p = typeof (s.go || s.drive) === 'string' ? poi(s.go || s.drive) : (s.go || s.drive); m.d.t = { x: p.x, z: p.z }; }
  if (s.car) {
    const p = poi(s.at); const c = new Vehicle(s.car, p.x + 8, p.z + 10, Math.PI / 2, s.car === 'sport' ? '#d62828' : undefined); c.keep = true; c.parked = true;
    m.d.car = c; m.d.t = c;
  }
  if (s.fight) { const p = poi(s.at); m.d.t = { x: p.x, z: p.z }; }
  if (s.cops) crime(s.cops);
  if (s.wait) { const p = poi(s.at) || s.at; m.d.t = { x: p.x, z: p.z }; m.d.left = s.wait; }
  if (s.survive) { crime(s.stars); m.d.left = s.survive; }
  if (s.race) startRace();
  if (s.chests) {
    m.d.chests = [];
    const nodes = [...W.nodes].sort(() => Math.random() - .5).slice(0, s.chests);
    for (const n of nodes) { const k = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1), new THREE.MeshLambertMaterial({ color: '#d4a017', emissive: '#553300' })); k.position.set(n.x, .7, n.z); addToScene(k); m.d.chests.push({ m: k, x: n.x, z: n.z }); }
  }
}
export function objective() {
  const m = G.mission; if (!m) return '';
  const s = m.s, d = m.d;
  let t = s.txt || '';
  if (s.drive && !P.car) t += ' (prends un véhicule)';
  if (s.fight) { const left = G.humans.filter(h => h.kind === 'enemy' && h.down <= 0).length; if (d.spawned) t += ' — reste ' + left; }
  if (d.left !== undefined && (s.wait || s.survive)) t += ' — ' + Math.ceil(d.left) + ' s';
  if (d.chests) t += ' — reste ' + d.chests.length;
  if (d.time !== undefined) t += ' — ' + Math.ceil(d.time) + ' s';
  if (s.race && d.cp) t += ' — point ' + (d.k + 1) + '/' + d.cp.length;
  const tg = target(); if (tg) t += ' · ' + Math.round(dist(tg.x, tg.z, P.x, P.z)) + ' m';
  return t;
}
export function target() {
  const m = G.mission; if (!m) return G.gps;
  if (m.d.chests) return m.d.chests.slice().sort((a, b) => dist(a.x, a.z, P.x, P.z) - dist(b.x, b.z, P.x, P.z))[0] || null;
  if (m.d.cp) return m.d.cp[m.d.k];
  return m.d.t || null;
}
export function missionTick(dt) {
  if (!G.mission && G.chapter < CHAPTERS.length && G.storyWait !== undefined) { G.storyWait -= dt; if (G.storyWait <= 0 && !G.stars) { delete G.storyWait; startMission(CHAPTERS[G.chapter]); } }
  const t = target(); marker.visible = !!t && dist(t.x, t.z, P.x, P.z) > 9;
  if (t) marker.position.set(t.x, 15, t.z);
  if (G.gps && dist(G.gps.x, G.gps.z, P.x, P.z) < 6) G.gps = null;
  const m = G.mission; if (!m) return;
  const s = m.s, d = m.d;
  const at = d.t && dist(d.t.x, d.t.z, P.x, P.z);
  if (m.def.time !== undefined) { d.time = (m.time = (m.time ?? m.def.time) - dt); if (m.time <= 0) return failMission('trop tard'); }
  if (s.go && at < 5) nextStep();
  else if (s.drive && at < 8 && P.car) nextStep();
  else if (s.car) { if (P.car === d.car) nextStep(); else if (d.car.wreck || d.car.dead) failMission('véhicule détruit'); }
  else if (s.cops && !G.stars) nextStep();
  else if (s.fight) {
    if (!d.spawned && at < 45) {
      d.spawned = true; const g = GANGS.find(g => g.name === s.gang);
      for (let i = 0; i < s.fight; i++) { const h = new Human(d.t.x + rnd(-9, 9), d.t.z + rnd(5, 12), { shirt: g.color, pants: '#15151a', cap: g.color }, { kind: 'enemy', gang: g, hp: 45 }); h.cool = rnd(.5, 2); }
      if (s.boss) { const h = new Human(d.t.x, d.t.z + 6, { model: s.boss === 'Sefu' ? 'suit' : 'punk', shirt: s.boss === 'Sefu' ? '#14210f' : g.color, pants: '#300' }, { kind: 'enemy', gang: g, hp: 220 }); h.boss = true; h.mesh.scale.setScalar(1.15); const l = textSprite(s.boss, '#ff8080', 3); l.position.y = 2.2; h.mesh.add(l); }
      for (let i = 0; i < G.recruits; i++) if (!G.humans.some(h => h.kind === 'ally' && h.n === i)) recruit(i);
    } else if (d.spawned && !G.humans.some(h => h.kind === 'enemy' && h.down <= 0)) nextStep();
  }
  else if (s.wait) { if (at < 7 && !P.car) { d.left -= dt; if (d.left <= 0) nextStep(); } else d.left = s.wait; }
  else if (s.survive) { d.left -= dt; if (G.stars < s.stars - 1) crime(s.stars - 1); if (d.left <= 0) { clearPolice(); nextStep(); } }
  else if (s.chests) {
    for (const c of d.chests.slice()) if (dist(c.x, c.z, P.x, P.z) < 3.5) { removeFromScene(c.m); d.chests.splice(d.chests.indexOf(c), 1); earn(150); }
    if (!d.chests.length) nextStep();
  }
  else if (s.race) raceTick();
}
function startRace() {
  const m = G.mission, d = m.d;
  const c = P.car; const sx = c ? c.x : P.x, sz = c ? c.z : P.z;
  d.cp = ['Commissariat', 'Casino Royal', 'Armurerie du Port', 'Résidence', 'Hôpital Saint-Luc', 'Garage de Zoé'].map(poi).filter(Boolean).map(p => nearestNode(p.x, p.z + 10));
  d.k = 0; d.go = G.t + 3;
  const col = ['#2d7dd2', '#111111', '#f1c40f'];
  for (let i = 0; i < 3; i++) {
    const s = nearestNode(sx, sz); const r = new Vehicle('sport', s.x + (i - 1) * 3.4, s.z - 7, 0, col[i]); r.keep = true;
    r.ai = { mode: 'race', k: 0, path: path(s.x, s.z, d.cp[0].x, d.cp[0].z), speed: 21 + i * 2.5, lap: d }; rivals.push(r);
  }
  toast('🏁 Prêt ? Départ dans 3 secondes !');
}
function raceAI(c, dt) {
  const ai = c.ai, d = ai.lap; if (G.t < d.go || ai.k >= d.cp.length) return;
  let t = ai.path[0];
  if (!t || dist(c.x, c.z, t.x, t.z) < 7) {
    ai.path.shift(); t = ai.path[0];
    if (!t) { ai.k++; if (ai.k >= d.cp.length) return; ai.path = path(c.x, c.z, d.cp[ai.k].x, d.cp[ai.k].z); t = ai.path[0]; }
  }
  const want = Math.atan2(t.x - c.x, t.z - c.z), diff = angDiff(want, c.a);
  c.a += clamp(diff, -3.5 * dt, 3.5 * dt);
  c.v += clamp((Math.abs(diff) > .6 ? 10 : ai.speed) - c.v, -30 * dt, 10 * dt);
  c.x += Math.sin(c.a) * c.v * dt; c.z += Math.cos(c.a) * c.v * dt;
}
function raceTick() {
  const m = G.mission, d = m.d; if (!d.cp) return;
  if (dist(d.cp[d.k].x, d.cp[d.k].z, P.x, P.z) < 10) {
    d.k++; Audio_.tone(990, .15);
    if (d.k >= d.cp.length) {
      const before = rivals.filter(r => r.ai.k >= d.cp.length).length, prize = [1500, 800, 400, 0][before];
      d.cp = null; toast('🏁 Arrivée : ' + (before + 1) + (before ? 'e' : 'er') + ' !', 4);
      if (m.kind === 'story' && before > 0) return failMission('il fallait finir premier');
      if (prize) earn(prize);
      nextStep();
    }
  }
}

/* ================= boulots et modes ================= */
const places = () => W.pois.filter(p => ['resto', 'armes', 'bureau', 'garage', 'maison', 'hopital', 'banque'].includes(p.type) && dist(p.x, p.z, P.x, P.z) < 450 && p.x > -180 && p.x < 180);
const spot = () => { const p = places(); return pick(p.length ? p : W.pois.filter(q => q.type === 'resto')); };
export function job(kind) {
  const a = spot(); let b = spot(); while (b === a) b = pick(W.pois.filter(q => q.type === 'bureau'));
  const at = p => ({ x: p.x, z: p.z });
  const J = {
    colis: { title: 'Livraison de colis', reward: 180, steps: [{ go: at(a), txt: 'Prends le colis : ' + a.name }, { drive: at(b), txt: 'Livre à : ' + b.name }] },
    taxi: { title: 'Course en taxi', reward: 220, steps: [{ car: 'taxi', at: a.name, txt: 'Monte dans le taxi' }, { drive: at(b), txt: 'Va chercher le client : ' + b.name }, { drive: at(a), txt: 'Dépose-le : ' + a.name }] },
    vigile: { title: 'Agent de sécurité', reward: 280, steps: [{ go: 'Casino Royal', txt: 'Prends ton poste au casino' }, { fight: 3, gang: 'Hyènes', at: 'Casino Royal', txt: 'Expulse les fauteurs de trouble' }] },
    vol: { title: 'Vol sur commande', reward: 600, steps: [{ car: 'sport', at: b.name, txt: 'Trouve la voiture : ' + b.name }, { cops: 2, txt: 'Alarme ! Sème la police' }, { drive: 'Garage de Zoé', txt: 'Ramène la voiture au garage' }] },
    cambriolage: { title: 'Cambriolage', reward: 700, steps: [{ wait: 6, at: a.name, txt: 'Reste devant la porte à pied : ' + a.name }, { cops: 2, txt: 'Sème la police' }, { go: 'QG Lions', txt: 'Rapporte le butin aux Lions' }] },
    louche: { title: 'Colis louche', reward: 500, time: 150, steps: [{ go: at(a), txt: 'Récupère le paquet : ' + a.name }, { drive: at(b), txt: 'Livre vite : ' + b.name }] },
    braquage: { title: 'Braquage de banque', reward: 3000, steps: [{ wait: 8, at: 'Banque Centrale', txt: 'Force le coffre (reste à pied devant la banque)' }, { cops: 4, txt: 'Sème la police !' }, { go: 'QG Lions', txt: 'Planque le butin chez les Lions' }] },
    chasse: { title: 'Chasse à l’homme', reward: 1500, steps: [{ survive: 90, stars: 4, txt: 'Échappe à la police' }] },
    tresor: { title: 'Chasse au trésor', reward: 500, steps: [{ chests: 8, txt: 'Trouve les coffres' }] },
    course: { title: 'Course de rue', reward: 0, steps: [{ race: true, txt: 'Course contre 3 pilotes' }] }
  }[kind];
  if (kind === 'course' && (!P.car || P.car.T.boat || P.car.T.heli)) return toast('Monte d’abord dans une voiture ou sur une moto');
  if (kind === 'braquage' && !G.weapon) return toast('Il te faut une arme (armurerie)');
  startMission(J, 'job');
}
export function conquer(g, then) {
  const at = 'QG ' + g.name;
  g.cleared = true; for (const h of G.humans) if (h.kind === 'gang' && h.gang === g) h.remove();
  startMission({
    title: 'Conquête : ' + g.name, reward: 800,
    steps: [{ fight: 3, gang: g.name, at, txt: 'Vague 1/3' }, { fight: 4, gang: g.name, at, txt: 'Vague 2/3' }, { fight: 4, gang: g.name, boss: g.boss, at, txt: 'Vague 3/3 : bats ' + g.boss }],
    done: () => { g.owned = true; G.owned[g.name] = 1; toast('🏴 Quartier conquis : racket chaque minute', 4); then && then(); }
  }, 'mode');
}
export const conquerNext = chain => {
  const left = GANGS.filter(g => !g.owned && g.name !== 'Lions');
  if (!left.length) return toast('Tous les quartiers sont à toi 👑', 5);
  left.sort((a, b) => dist(a.x, a.z, P.x, P.z) - dist(b.x, b.z, P.x, P.z));
  conquer(chain ? left[0] : pick(left.slice(0, 4)), chain ? () => setTimeout(() => !G.mission && conquerNext(true), 5000) : null);
};
function recruit(n) {
  const h = new Human(P.x + 2 + n, P.z + 1, { shirt: '#f2a20c', pants: '#15151a' }, { kind: 'ally', hp: 120 }); h.n = n;
}
export function hire(n) { G.recruits = n; recruit(n - 1); }
export function adoptDog() { G.dog = true; spawnDog(); save(); }

/* ================= train ================= */
export function ride(from, to) {
  const n = GARES.length; const fwd = (to - from + n) % n, dir = fwd <= n / 2 ? 1 : -1;
  P.train = { i: from, t: 0, to, dir }; P.me.mesh.visible = false; toast('🚝 En route vers ' + GARES[to][0]);
}
export function trainTick(dt) {
  const u = train.userData, n = GARES.length, T = P.train || u;
  const dir = T.dir || 1, a = GARES[T.i], b = GARES[(T.i + dir + n) % n];
  const L = dist(a[1], a[2], b[1], b[2]); T.t += dt * (P.train ? 45 : 18) / L;
  const x = a[1] + (b[1] - a[1]) * Math.min(1, T.t), z = a[2] + (b[2] - a[2]) * Math.min(1, T.t);
  train.position.set(x, TRACK_Y + 1.7, z); train.rotation.y = Math.atan2(b[1] - a[1], b[2] - a[2]);
  if (P.train) { P.x = x; P.z = z; P.y = TRACK_Y; P.a = train.rotation.y; }
  if (T.t >= 1) {
    T.i = (T.i + dir + n) % n; T.t = 0;
    if (P.train && T.i === T.to) { const g = poi(GARES[T.to][0]); u.i = T.i; u.t = 0; P.train = null; P.x = g.x; P.z = g.z + 2; P.y = 0; P.me.mesh.visible = true; toast('Terminus : ' + g.name); }
  }
}

/* ================= besoins, temps, météo, racket ================= */
let needT = 0, radioT = 20;
export function life(dt) {
  G.time += dt;
  needT += dt;
  if (needT > 1) {
    G.food = Math.max(0, G.food - needT * .11); G.energy = Math.max(0, G.energy - needT * .08);
    if (G.food <= 0) G.hp = Math.max(5, G.hp - needT * .7);
    else if (G.food > 50 && G.energy > 30 && !G.stars) G.hp = Math.min(100, G.hp + needT * .4);
    if (G.food < 15 && !G.hungry) { G.hungry = 1; toast('🍗 Tu as faim : mange vite'); } else if (G.food > 30) G.hungry = 0;
    if (G.energy < 15 && !G.tired) { G.tired = 1; toast('😴 Fatigue : va dormir'); } else if (G.energy > 30) G.tired = 0;
    needT = 0;
  }
  document.body.classList.toggle('tired', G.energy < 10);
  G.weatherT -= dt;
  if (G.weatherT <= 0) { G.weather = pick(['clair', 'clair', 'clair', 'pluie', 'orage']); G.weatherT = rnd(60, 140); if (G.weather !== 'clair') toast(G.weather === 'orage' ? '⛈️ Orage : les routes glissent' : '🌧️ Pluie : freine plus tôt'); }
  racketT -= dt;
  if (racketT <= 0) { racketT = 60; const n = GANGS.filter(g => g.owned).length; if (n) earn(n * 60); save(); }
  radioT -= dt;
  if (radioT <= 0 && P.car && G.radio) {
    radioT = 45; const n = GANGS.filter(g => g.owned).length, h = Math.floor(G.time / 60) % 24;
    const l = STATIONS[G.radio].n + ', il est ' + h + ' heures. ' + (G.stars ? 'Alerte : la police poursuit un suspect à ' + zoneName(P.x, P.z) + ' !' : G.weather !== 'clair' ? 'Prudence, il pleut sur la ville.' : n ? 'On raconte que Kayo tient ' + n + ' quartiers.' : 'Grand soleil sur Port-Soleil.');
    toast('📻 ' + l, 5); speak('Radio', l);
  }
}
export { clearPolice, teleport };
