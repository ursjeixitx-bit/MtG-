import { THREE, G, Audio_, STATIONS, radioTick, rnd, irnd, pick, clamp, dist, angDiff } from './core.js';
import { W, GANGS, GARES, poi, buildWorld, facades, collide, onLand } from './world.js';
import { skyDome } from './textures.js';
import { setScene } from './actors.js';
import * as g from './game.js';
import { CHAPTERS } from './story.js';
import { $, input, toast, say, menu, closeMenu, hud, minimap, bigMap, initInput, labels } from './ui.js';

const { P, pay, save } = g;

const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8fd0ff');
scene.fog = new THREE.Fog('#8fd0ff', 90, 330);
const camera = new THREE.PerspectiveCamera(65, 1, .3, 900);
const hemi = new THREE.HemisphereLight('#dff0ff', '#6b5b45', 1.5), sun = new THREE.DirectionalLight('#fff2d0', 1.6);
sun.position.set(60, 100, 40); scene.add(hemi, sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 220 });
const clouds = skyDome(); scene.add(clouds);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 78 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

setScene(scene);
buildWorld(scene);
g.initMarker();
const hadSave = g.load();
g.spawnWorld();
initInput();

/* pluie */
const rainN = 900, rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) { const x = rnd(-30, 30), y = rnd(0, 25), z = rnd(-30, 30); rainPos.set([x, y, z, x, y - .7, z], i * 6); }
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#bcd8ff', transparent: true, opacity: .5 })); rain.visible = false; rain.frustumCulled = false; scene.add(rain);

/* ================= lieux ================= */
const NO_ACTION = ['heliport', 'foot', 'base'];
function nearPoi() {
  let best = null, bd = 5.5;
  for (const p of W.pois) { if (NO_ACTION.includes(p.type)) continue; const d = dist(p.x, p.z, P.x, P.z); if (d < bd) { bd = d; best = p; } }
  return best;
}
const sleep = () => {
  const h = G.time / 60 % 24, to = h >= 6 && h < 18 ? 20 : 8;
  G.time += ((to - h + 24) % 24) * 60; G.energy = 100; G.hp = 100; G.food = Math.max(25, G.food - 20);
  fade(); toast('😴 Réveil à ' + to + ' h'); save();
};
function fade() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; setTimeout(() => { f.style.transition = 'opacity 1.2s'; f.style.opacity = 0; }, 50); }
const eat = (cost, n) => () => { if (cost && !pay(cost)) return; G.food = Math.min(100, G.food + n); toast('🍗 Bon appétit'); };

const RANKS = [['Stagiaire', 150], ['Employé', 250], ['Chef d’équipe', 400], ['Manager', 600], ['Directeur', 900]];
const QUIZ = [['Un client est furieux. Tu fais quoi ?', 'Je l’écoute calmement', 'Je raccroche'], ['La réunion commence à 9 h. Tu arrives…', 'À 8 h 55', 'À 9 h 40'], ['Tu as fait une erreur dans un dossier.', 'Je le dis et je corrige', 'J’accuse un collègue'], ['Un collègue te demande de l’aide.', 'Je lui donne un coup de main', 'Je fais semblant de dormir']];
function question(q, good, bad) {
  const [t, a, b] = q, items = [{ label: a, fn: good }, { label: b, fn: bad }];
  if (Math.random() < .5) items.reverse();
  menu('💼 La directrice', items, t, { noClose: true });
}
function office(p) {
  const job = G.job;
  if (job.firm !== p.name) return menu('🏢 ' + p.name, [{ label: 'Passer l’entretien d’embauche', fn: () => question(pick(QUIZ),
    () => { G.job = { firm: p.name, rank: 0, days: 0 }; toast('✅ Embauché : Stagiaire'); save(); },
    () => toast('❌ « On vous rappellera. »')) }], 'Accueil : « Bonjour, vous cherchez du travail ? »');
  const [r, sal] = RANKS[job.rank];
  menu('🏢 ' + p.name, [{ label: 'Faire une journée de travail', off: G.energy < 25, fn: () => {
    const done = ok => () => {
      G.time += 480; G.energy -= 25; G.food = Math.max(10, G.food - 25); G.money += ok ? sal : Math.round(sal / 2); Audio_.coin(); fade();
      job.days += ok ? 1 : 0; toast((ok ? 'Bonne journée : +$' + sal : 'Journée ratée : +$' + Math.round(sal / 2)), 4);
      if (job.days >= 3 && job.rank < 4) { job.rank++; job.days = 0; toast('🎉 Promotion : ' + RANKS[job.rank][0], 4); }
      save();
    };
    question(pick(QUIZ), done(true), done(false));
  } }], 'Poste : ' + r + ' · $' + sal + ' par jour' + (G.energy < 25 ? '\nTu es trop fatigué : va dormir.' : ''));
}

function casino(msg = 'Argent du jeu seulement.') {
  const slots = bet => ({ label: '🎰 Machine à sous ($' + bet + ')', off: G.money < bet, fn: () => {
    pay(bet); const s = ['🍒', '🍋', '⭐', '💎'], r = [pick(s), pick(s), pick(s)];
    const win = r[0] === r[1] && r[1] === r[2] ? bet * (r[0] === '💎' ? 20 : 10) : (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) ? Math.round(bet * 1.2) : 0;
    G.money += win; casino(r.join(' ') + (win ? '  Gagné : $' + win : '  Perdu'));
  } });
  const roulette = (label, test, mult) => ({ label: '🎡 Roulette : ' + label + ' ($50, x' + mult + ')', off: G.money < 50, fn: () => {
    pay(50); const n = irnd(0, 36), ok = test(n); if (ok) G.money += 50 * mult;
    casino('La bille tombe sur ' + n + (ok ? ' : gagné $' + 50 * mult : ' : perdu'));
  } });
  menu('🎰 Casino Royal', [slots(20), slots(100), roulette('pair', n => n && n % 2 === 0, 2), roulette('impair', n => n % 2 === 1, 2), roulette('le 7', n => n === 7, 36)], msg + '\nTu as $' + Math.floor(G.money));
}

const TUNES = [['engine', 'Moteur', 600], ['turbo', 'Turbo', 900], ['nitro', 'Nitro', 800], ['armor', 'Blindage', 700], ['susp', 'Suspension sport', 450], ['kit', 'Kit carrosserie', 400], ['neon', 'Néons', 300], ['aileron', 'Aileron', 250], ['jantes', 'Jantes dorées', 200], ['klaxon', 'Klaxon musical', 100]];
function garage() {
  const c = P.car || W && G.cars.find(c => !c.dead && !c.wreck && !c.T.boat && !c.T.heli && dist(c.x, c.z, P.x, P.z) < 14);
  if (!c) return menu('🔧 Garage', [], 'Amène un véhicule devant le garage.');
  const apply = () => { c.tune = { ...G.tune }; c.repaint(); };
  const again = () => { apply(); save(); garage(); };
  menu('🔧 Garage', [
    P.car && { label: 'Sortir du véhicule', fn: () => g.exitCar() },
    { label: 'Réparer ($150)', off: G.money < 150, fn: () => { pay(150); c.hp = c.T.hp + (c.tune?.armor ? 80 : 0); c.fire = 0; c.body.rotation.z = 0; garage(); } },
    { label: 'Peinture ($100)', off: G.money < 100, fn: () => { pay(100); c.color = pick(['#e74c3c', '#2e86de', '#f5f6fa', '#111418', '#10ac84', '#ff9f43', '#8e44ad', '#ffd700', '#ff4fa3']); apply(); garage(); } },
    { label: 'Poser mes réglages (gratuit)', fn: () => { apply(); toast('Réglages posés'); } },
    ...TUNES.map(([k, n, cost]) => ({ label: n + (G.tune[k] ? ' ✓' : ' ($' + cost + ')'), off: !!G.tune[k] || G.money < cost, fn: () => { pay(cost); G.tune[k] = 1; again(); } }))
  ], 'Tu as $' + Math.floor(G.money));
}

function station() {
  const c = P.car || G.cars.find(c => !c.dead && !c.T.boat && dist(c.x, c.z, P.x, P.z) < 14);
  const cost = c ? Math.ceil((100 - c.fuel) * .5) : 0;
  menu('⛽ Station-service', [
    P.car && { label: 'Sortir du véhicule', fn: () => g.exitCar() },
    c && { label: 'Faire le plein ($' + cost + ')', off: cost < 1 || G.money < cost, fn: () => { pay(cost); c.fuel = 100; toast('⛽ Plein fait'); } },
    { label: 'Sandwich ($10)', off: G.money < 10, fn: eat(10, 30) }
  ], c ? 'Réservoir : ' + Math.round(c.fuel) + ' %' : 'Aucun véhicule à la pompe.');
}

function openPoi(p) {
  const M = (t, items, text) => menu(t, items, text);
  switch (p.type) {
    case 'maison': return M('🏠 Maison de Mama Ngozi', [{ label: 'Dormir', fn: sleep }, { label: 'Manger (gratuit)', fn: eat(0, 100) }]);
    case 'resto': return M('🍗 ' + p.name, [{ label: 'Plat du jour ($15)', off: G.money < 15, fn: eat(15, 50) }, { label: 'Grand repas ($30)', off: G.money < 30, fn: eat(30, 100) }], 'Tu t’assois à une table.');
    case 'station': return station();
    case 'garage': return garage();
    case 'armes': return M('🔫 ' + p.name, [
      { label: 'Pistolet + 30 balles ($300)', off: G.weapon || G.money < 300, fn: () => { pay(300); G.weapon = true; G.ammo += 30; } },
      { label: '30 balles ($60)', off: !G.weapon || G.money < 60, fn: () => { pay(60); G.ammo += 30; openPoi(p); } },
      { label: 'Gilet pare-balles ($200)', off: G.money < 200, fn: () => { pay(200); G.armor = 100; } }]);
    case 'hopital': return M('🏥 ' + p.name, [{ label: 'Me soigner ($100)', off: G.money < 100 || G.hp >= 100, fn: () => { pay(100); G.hp = 100; } }]);
    case 'banque': return M('🏦 Banque Centrale', [{ label: 'Braquer la banque', off: !G.weapon, fn: () => g.job('braquage') }], G.weapon ? 'Le coffre est au fond.' : 'Sans arme, impossible de braquer.');
    case 'casino': return casino();
    case 'bureau': return office(p);
    case 'commissariat': return M('👮 Commissariat', [{ label: 'Racheter mes points de permis ($300)', off: G.permis >= 12 || G.money < 300, fn: () => { pay(300); G.permis = 12; } }], 'Permis : ' + G.permis + ' / 12 points\nArrestations : ' + G.arrests);
    case 'gare': return M('🚝 ' + p.name, GARES.map((st, i) => i !== p.gare && { label: st[0] + ' ($30)', off: G.money < 30, fn: () => { pay(30); g.ride(p.gare, i); } }), 'Choisis ta destination.');
    case 'qg': {
      const c = p.gang;
      if (c.name === 'Lions') return M('🦁 QG des Lions', [{ label: 'Recruter un Lion ($200)', off: G.recruits >= 2 || G.money < 200, fn: () => { pay(200); g.hire(G.recruits + 1); } }], 'Bako : « Les Lions sont avec toi. » (' + G.recruits + '/2 recrues)');
      if (c.owned) return M('🏴 QG ' + c.name, [], 'Ce quartier est à toi : le racket tombe chaque minute.');
      return M('QG ' + c.name, [{ label: 'Attaquer le quartier (3 vagues)', fn: () => g.conquer(c) }], 'Chef : ' + c.boss);
    }
  }
}

/* ================= téléphone ================= */
function phone() {
  Audio_.tone(700, .08);
  const items = [
    { label: '💼 Boulots', fn: jobs },
    { label: '🎮 Modes de jeu', fn: modes },
    { label: '👥 Contacts', fn: contacts },
    { label: '🏴 Gangs', fn: () => menu('🏴 12 clans', [], GANGS.map(c => (c.owned ? '👑 ' : c.name === 'Lions' ? '🤝 ' : '• ') + c.name + ' (chef : ' + c.boss + ')').join('\n')) },
    { label: '🌦️ Météo', fn: () => toast(({ clair: '☀️ Beau temps', pluie: '🌧️ Pluie', orage: '⛈️ Orage' })[G.weather] + ' encore ' + Math.ceil(G.weatherT) + ' s') },
    { label: '🔊 Voix : ' + (G.voice ? 'activées' : 'coupées'), fn: () => { G.voice = !G.voice; save(); phone(); } },
    G.mission ? { label: '✖️ Abandonner la mission', fn: () => g.failMission('abandonnée') }
      : G.chapter < CHAPTERS.length && { label: '📖 Lancer le chapitre ' + (G.chapter + 1), fn: () => g.startMission(CHAPTERS[G.chapter]) }
  ];
  menu('📱 Téléphone', items);
}
const jobs = () => menu('💼 Boulots', [['colis', '📦 Livraison (honnête)'], ['taxi', '🚕 Taxi (honnête)'], ['vigile', '🛡️ Vigile (honnête)'], ['vol', '🚗 Vol sur commande'], ['cambriolage', '🏚️ Cambriolage'], ['louche', '🤫 Colis louche']].map(([k, l]) => ({ label: l, fn: () => g.job(k) })));
const modes = () => menu('🎮 Modes', [
  { label: '⚔️ Guerre des clans', fn: () => g.conquerNext(false) },
  { label: '👑 Conquête totale', fn: () => g.conquerNext(true) },
  { label: '🏦 Braquage de banque', fn: () => g.job('braquage') },
  { label: '🚨 Chasse à l’homme', fn: () => g.job('chasse') },
  { label: '💰 Chasse au trésor', fn: () => g.job('tresor') },
  { label: '🏁 Course de rue', fn: () => g.job('course') }
]);
const contacts = () => menu('👥 Contacts', [
  { label: '👩🏾 Mama', fn: () => say([['Mama Ngozi', G.food < 40 ? 'Tu as une petite voix. Viens manger à la maison.' : G.energy < 40 ? 'Va dormir, mon fils.' : 'Fais attention à toi, Kayo.']]) },
  { label: '🔧 Zoé : amène une voiture ($100)', off: G.money < 100 || !!P.car, fn: () => { pay(100); const n = W.nodes.slice().sort((a, b) => dist(a.x, a.z, P.x, P.z) - dist(b.x, b.z, P.x, P.z))[0]; const v = new (G.cars[0].constructor)('sport', n.x, n.z, 0, '#d62828', { ...G.tune }); v.parked = true; v.keep = true; G.gps = { x: n.x, z: n.z }; say([['Zoé', 'Elle t’attend au carrefour le plus proche.']]); } },
  { label: '🚕 Taxi ($50)', off: G.money < 50 || !!P.car || !!G.stars, fn: () => menu('🚕 Où va-t-on ?', ['Maison de Mama Ngozi', 'Garage de Zoé', 'Banque Centrale', 'Casino Royal', 'Maquis Kisanga', 'Case à manger Zamba', 'Poisson Braisé Makoko', 'Héliport'].map(n => ({ label: n, fn: () => { pay(50); fade(); g.teleport(n); G.time += 30; } }))) },
  { label: '🦁 Lions : un renfort ($200)', off: G.recruits >= 2 || G.money < 200, fn: () => { pay(200); g.hire(G.recruits + 1); say([['Bako', 'J’envoie un de mes gars.']]); } },
  { label: '🩺 Docteur ($150)', off: G.money < 150, fn: () => { pay(150); G.hp = 100; toast('Soigné') ; } },
  { label: '🍱 Repas livré ($40)', off: G.money < 40, fn: eat(40, 100) },
  { label: G.dog ? '🐕 Rex est avec toi' : '🐕 Adopter Rex ($300)', off: G.dog || G.money < 300, fn: () => { pay(300); g.adoptDog(); toast('🐕 Rex te suit et mord tes ennemis'); } }
]);
function pause() {
  menu('⏸️ Pause', [
    { label: 'Reprendre' },
    { label: 'Voix : ' + (G.voice ? 'activées' : 'coupées'), fn: () => { G.voice = !G.voice; pause(); } },
    { label: 'Sauvegarder', fn: () => { save(); toast('💾 Partie sauvegardée'); } },
    { label: 'Aide', fn: () => menu('Aide', [], 'Joystick : marcher, ou accélérer et tourner.\nGlisse à droite de l’écran : tourner la caméra.\nLe rond jaune montre l’objectif.\nVéhicule : approche-toi puis « Monter ».') },
    { label: 'Nouvelle partie (efface tout)', fn: () => menu('Effacer la partie ?', [{ label: 'Oui, recommencer', fn: () => { try { localStorage.removeItem('mtg16'); } catch (e) {} location.reload(); } }]) }
  ], 'Chapitre ' + Math.min(G.chapter + 1, CHAPTERS.length) + ' / ' + CHAPTERS.length + ' · Permis ' + G.permis + '/12', { noClose: true });
}
$('btnPhone').onclick = phone;
$('btnMap').onclick = () => bigMap(P, g.target(), c => { if (!G.mission) G.gps = c; else if (c) toast('GPS : la mission est prioritaire'); });
$('btnPause').onclick = pause;
$('btnRadio').onclick = () => { G.radio = (G.radio + 1) % STATIONS.length; toast('📻 ' + STATIONS[G.radio].n); };

/* ================= joueur ================= */
let yaw = Math.PI, pitch = .24, lookT = 0, radarT = 0;
const key = (...c) => c.some(k => input.keys[k]);
function axes() {
  let x = input.jx, y = input.jy;
  if (key('KeyA', 'ArrowLeft')) x = -1; if (key('KeyD', 'ArrowRight')) x = 1;
  if (key('KeyW', 'ArrowUp')) y = -1; if (key('KeyS', 'ArrowDown')) y = 1;
  return { x, y };
}
function player(dt) {
  const { x: jx, y: jy } = axes();
  if (P.train) { labels('', '', ''); return; }
  const c = P.car;
  if (c) {
    const service = Math.abs(c.v) < 3 && nearPoi();
    const svc = service && ['station', 'garage'].includes(service.type) ? service : null;
    if (c.T.heli) {
      labels(svc ? 'Service' : 'Sortir', '▲ Monter', '▼ Bas');
      const up = input.b ? 1 : input.c ? -1 : 0;
      c.y = clamp(c.y + up * 12 * dt, 0, 60);
      const air = c.y > .5, gas = air ? -jy : 0;
      c.v += (gas * c.T.max - c.v) * dt * 1.2;
      if (air) c.a -= jx * c.T.turn * dt;
      const nx = c.x + Math.sin(c.a) * c.v * dt, nz = c.z + Math.cos(c.a) * c.v * dt, p = { x: nx, z: nz };
      if (!collide(p, 3, c.y)) { c.x = nx; c.z = nz; } else c.v *= -.3;
      c.x = clamp(c.x, W.bounds.x0, W.bounds.x1); c.z = clamp(c.z, W.bounds.z0, W.bounds.z1);
    } else {
      labels(svc ? 'Service' : 'Sortir', c.tune?.nitro ? 'Nitro' : 'Klaxon', 'Frein');
      const gas = Math.abs(jy) > .15 ? -jy : 0, steer = Math.abs(jx) > .1 ? jx : 0;
      c.drive(dt, gas, steer, input.c, input.b);
      if (input.pressB) Audio_.horn();
      if (!c.T.boat && c.type !== 'velo') {
        if (!onLand(c.x, c.z)) { toast('💦 Plouf ! Le véhicule coule'); const n = W.nodes.slice().sort((a, b) => dist(a.x, a.z, c.x, c.z) - dist(b.x, b.z, c.x, c.z))[0]; c.x = n.x; c.z = n.z; c.v = 0; c.damage(20); G.hp = Math.max(5, G.hp - 10); }
      }
    }
    if (c.type !== 'velo') {
      c.fuel = Math.max(0, c.fuel - Math.abs(c.v) * dt * .018);
      if (c.fuel <= 0 && !c.empty) { c.empty = true; toast('⛽ Panne d’essence ! Appelle un taxi ou prends un autre véhicule', 5); } else if (c.fuel > 0) c.empty = false;
    }
    /* radars */
    radarT -= dt;
    if (!c.T.heli && !c.T.boat && radarT <= 0 && Math.abs(c.v) > 27 && ['Commissariat', 'Hôpital Saint-Luc', 'Maquis Kisanga'].some(n => { const p = poi(n); return dist(p.x, p.z, c.x, c.z) < 16; })) {
      radarT = 8; G.permis = Math.max(0, G.permis - 2); G.money = Math.max(0, G.money - 50); toast('📸 Radar ! −2 points, −$50 (permis ' + G.permis + '/12)');
      if (!G.permis) g.crime(1);
    }
    P.x = c.x; P.z = c.z; P.y = c.y; P.a = c.a;
    if (input.pressA) { if (svc) openPoi(svc); else g.exitCar(); }
    return;
  }
  const car = g.nearCar(), place = nearPoi();
  labels(place ? 'Entrer' : car ? 'Monter' : '—', G.weapon && G.ammo ? 'Tirer' : 'Frapper', 'Saut');
  const m = Math.hypot(jx, jy);
  if (m > .12) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dx = fx * -jy + -fz * jx, dz = fz * -jy + fx * jx, l = Math.hypot(dx, dz) || 1;
    const water = !onLand(P.x, P.z);
    const sp = water ? 2 : (m > .85 && G.energy > 5) || key('ShiftLeft') ? 7.5 : 3.6;
    P.x += dx / l * sp * dt; P.z += dz / l * sp * dt; P.a = Math.atan2(dx, dz);
    P.me.moving = true; P.me.run = sp > 4;
  } else P.me.moving = false;
  P.x = clamp(P.x, W.bounds.x0, W.bounds.x1); P.z = clamp(P.z, W.bounds.z0, W.bounds.z1);
  if (input.pressC && P.y <= 0) P.vy = 6;
  P.vy -= 18 * dt; P.y += P.vy * dt; if (P.y <= 0) { P.y = 0; P.vy = 0; }
  collide(P, .45, P.y);
  if (input.pressB) g.attack();
  if (input.pressA) { if (place) openPoi(place); else if (car) g.enterCar(car); }
  P.me.atk -= dt; P.me.gun = G.weapon && G.ammo > 0;
  P.me.x = P.x; P.me.z = P.z; P.me.a = P.a; P.me.y = !onLand(P.x, P.z) && P.y <= 0 ? -1.3 : P.y; P.me.sync();
}

/* ================= caméra et ciel ================= */
const sky = new THREE.Color(), cDay = new THREE.Color('#8fd0ff'), cNight = new THREE.Color('#0d1433'), cDusk = new THREE.Color('#ff9a62'), cRain = new THREE.Color('#77828f');
const look = new THREE.Vector3();
let flash = 0;
function cameraUpdate(dt) {
  if (input.look) { yaw -= input.look; lookT = 1.6; input.look = 0; }
  if (input.pitch) { pitch = clamp(pitch + input.pitch, .05, 1.2); input.pitch = 0; }
  if (key('KeyJ')) { yaw += 2 * dt; lookT = 1; } if (key('KeyL')) { yaw -= 2 * dt; lookT = 1; }
  lookT -= dt;
  const c = P.car;
  if ((c || P.train) && lookT <= 0) yaw += angDiff(P.a, yaw) * Math.min(1, dt * 3);
  const d = c ? (c.T.heli ? 16 : c.T.boat ? 13 : 9) : P.train ? 20 : 6.5;
  const ty = P.y + (c ? 1.8 : 1.6);
  let k = 1;
  for (let s = .2; s <= 1.001; s += .1) {
    const p = { x: P.x - Math.sin(yaw) * d * s, z: P.z - Math.cos(yaw) * d * s };
    if (collide(p, .4, ty + Math.sin(pitch) * d * s)) { k = Math.max(.25, s - .1); break; }
  }
  camera.position.set(P.x - Math.sin(yaw) * Math.cos(pitch) * d * k, ty + Math.sin(pitch) * d * k + (1 - k) * 2.5, P.z - Math.cos(yaw) * Math.cos(pitch) * d * k);
  look.set(P.x, ty, P.z); camera.lookAt(look);
}
function skyUpdate(dt) {
  const h = G.time / 60 % 24;
  const day = clamp(Math.cos((h - 12.5) / 24 * Math.PI * 2) * 1.6 + .5, 0, 1);
  const dusk = clamp(1 - Math.min(Math.abs(h - 6.3), Math.abs(h - 18.7)), 0, 1);
  sky.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * .6);
  if (G.weather !== 'clair') sky.lerp(cRain, .7 * Math.max(.25, day));
  flash -= dt;
  if (G.weather === 'orage' && Math.random() < dt * .12) { flash = .15; setTimeout(() => Audio_.noise(1.8, 250, .8), 700); }
  if (flash > 0) sky.set('#e8eeff');
  scene.background.copy(sky); scene.fog.color.copy(sky);
  hemi.intensity = .55 + 1.1 * day + (flash > 0 ? 2 : 0); sun.intensity = .15 + 1.5 * day * (G.weather === 'clair' ? 1 : .35);
  for (const f of Object.values(facades)) f.emissiveIntensity = (1 - day) * .85;
  sun.position.set(P.x + 45, 80, P.z + 30); sun.target.position.set(P.x, 0, P.z);
  clouds.position.set(camera.position.x, -20, camera.position.z); clouds.material.opacity = .25 + .75 * day; clouds.rotation.y += dt * .002;
  rain.visible = G.weather !== 'clair';
  if (rain.visible) {
    rain.position.set(camera.position.x, 0, camera.position.z);
    for (let i = 0; i < rainN; i++) { let y = rainPos[i * 6 + 1] - 30 * dt; if (y < 0) y += 25; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 4] = y - .7; }
    rainGeo.attributes.position.needsUpdate = true;
  }
}

/* ================= boucle ================= */
let last = performance.now(), started = false, mapT = 0, orbit = 0;
function step(dt) {
  if (!started) {
    orbit += dt * .08;
    camera.position.set(Math.sin(orbit) * 190, 90, Math.cos(orbit) * 190); camera.lookAt(0, 0, 0);
    skyUpdate(dt);
    return;
  }
  if (!G.paused) {
    G.t += dt;
    g.life(dt);
    player(dt);
    g.trainTick(dt);
    g.populate(dt);
    g.humansAI(dt);
    g.carsAI(dt);
    g.police(dt);
    g.missionTick(dt);
    mapT -= dt;
    if (mapT <= 0) {
      mapT = .12;
      hud(P, P.car, g.objective() || (G.gps ? '📍 ' + Math.round(dist(G.gps.x, G.gps.z, P.x, P.z)) + ' m' : ''));
      minimap(P, yaw, g.target(), G.cars.filter(c => !c.dead && c.type === 'police' && c.ai));
    }
  }
  input.pressA = input.pressB = input.pressC = false;
  const siren = G.stars > 0 || (P.car && P.car.type === 'police');
  Audio_.loop(P.car ? P.car.v : 0, P.car && !G.paused && P.car.type !== 'velo', siren && !G.paused, G.weather !== 'clair' && !G.paused);
  radioTick(dt, P.car && !G.paused);
  cameraUpdate(dt);
  skyUpdate(G.paused ? 0 : dt);
}
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  step(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ================= écran-titre et intro ================= */
function begin(intro) {
  Audio_.init(); $('title').hidden = true; $('hud').hidden = false; started = true; G.paused = false;
  if (intro) {
    say([['Radio', 'Port-Soleil, 9 heures. Les Requins tiennent le nord, les Lions résistent.'], ['Kayo', 'Cinq ans… La ville n’a pas changé d’odeur.'], ['Kayo', 'D’abord, Mama.']], () => { G.seenIntro = true; save(); G.storyWait = 1; });
  } else if (G.chapter < CHAPTERS.length) G.storyWait = 4;
}
$('tcont').hidden = !(hadSave && G.seenIntro);
$('tnew').textContent = hadSave && G.seenIntro ? 'Nouvelle partie' : 'Jouer';
$('tcont').onclick = () => begin(false);
$('tnew').onclick = () => {
  if (hadSave && G.seenIntro) { try { localStorage.removeItem('mtg16'); sessionStorage.setItem('mtg16new', '1'); } catch (e) {} location.reload(); return; }
  begin(true);
};
try { if (sessionStorage.getItem('mtg16new')) { sessionStorage.removeItem('mtg16new'); setTimeout(() => begin(true), 0); } } catch (e) {}
document.addEventListener('visibilitychange', () => { if (document.hidden && started) save(); });
window.MTG = { G, P, g, W, step, begin, CHAPTERS, phone, openPoi, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, renderer };
requestAnimationFrame(frame);
