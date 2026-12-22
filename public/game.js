'use strict';
/* ================= ХЕЛПЕРЫ ================= */
const $ = (id) => document.getElementById(id);
const tg = window.Telegram && window.Telegram.WebApp;
try { if (tg) { tg.ready(); tg.expand(); } } catch (e) {}
const initData = (tg && tg.initData) || '';
const me = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || { id: 0, first_name: 'Гонщик' };
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (n) => Math.floor(n).toLocaleString('ru-RU');
const cache = {};
const setT = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const setBig = (t) => { $('big').textContent = t; };
const popBank = (n) => { const e = $('bank'); e.textContent = '+' + fmt(n); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); };
let toastT;
function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 1900); }
const MAT = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

/* ================= ДАННЫЕ ================= */
const CARS = [
  { id: 'kaze',  name: 'Kaze S',   price: 0,     L: 84, W: 40, accel: 430, vmax: 520, grip: 13, steer: 2.3, brake: 700 },
  { id: 'ronin', name: 'Ronin GT', price: 15000, L: 90, W: 42, accel: 520, vmax: 600, grip: 14, steer: 2.4, brake: 780 },
  { id: 'viper', name: 'Viper RS', price: 45000, L: 96, W: 44, accel: 620, vmax: 690, grip: 15, steer: 2.5, brake: 850 },
];

// Тюнинг: lv = [название, цена]. Уровень 0 — стоковый, бесплатный.
const TUNE = [
  { key: 'engine',  n: 'Двигатель', lv: [['Стоковый', 0], ['Stage 1', 4000], ['Stage 2', 12000], ['Stage 3', 30000]] },
  { key: 'spoiler', n: 'Спойлер',   lv: [['Нет', 0], ['Лип', 3000], ['Крыло', 9000], ['GT-крыло', 20000]] },
  { key: 'bodykit', n: 'Обвес',     lv: [['Стоковый', 0], ['Сплиттер и пороги', 5000], ['Полный обвес', 14000], ['Аэро-кит', 28000]] },
  { key: 'hood',    n: 'Капот',     lv: [['Стоковый', 0], ['Вентиляция', 2500], ['Карбон с воздухозабором', 7000]] },
  { key: 'exhaust', n: 'Выхлоп',    lv: [['Стоковый', 0], ['Спорт', 2500], ['Титан', 8000], ['Гоночный', 16000]] },
  { key: 'susp',    n: 'Подвеска',  lv: [['Стоковая', 0], ['Спорт', 3000], ['Гоночная', 9000], ['Койловеры', 18000]] },
  { key: 'tires',   n: 'Шины',      lv: [['Стоковые', 0], ['Летние', 2000], ['Полу-слик', 7000], ['Слик', 15000]] },
  { key: 'brakes',  n: 'Тормоза',   lv: [['Стоковые', 0], ['Спорт', 2500], ['Карбон', 8000], ['Гоночные', 16000]] },
];
const TABS = [['paint', 'Цвет'], ['rims', 'Диски'], ...TUNE.map((x) => [x.key, x.n])];
let gtab = 'engine';

const SHOP = [
  { t: 'paint', v: '#c9a227', name: 'Золото', cash: 6000 },
  { t: 'paint', v: '#1f6f5c', name: 'Изумруд', cash: 3000 },
  { t: 'paint', v: '#7a2f8f', name: 'Аметист', tokens: 5 },
  { t: 'rims', v: '#d4a017', name: 'Золотые диски', cash: 4000 },
  { t: 'rims', v: '#c0392b', name: 'Красные диски', cash: 2000 },
  { t: 'rims', v: '#2c7be5', name: 'Синие диски', tokens: 3 },
];
const TASKS = [
  { id: 't1', txt: 'Сыграть 3 заезда', goal: 3, key: 'runs', cash: 500 },
  { id: 't2', txt: 'Набрать 3000 очков за заезд', goal: 1, key: 'big', cash: 800 },
  { id: 't3', txt: 'Дрифт 8 секунд подряд', goal: 1, key: 'chain', cash: 600, tokens: 1 },
];
const ACH = [
  { id: 'a1', txt: 'Набрать 10 000 очков суммарно', ok: () => S.stats.score >= 10000, cash: 1000 },
  { id: 'a2', txt: 'Купить вторую машину', ok: () => S.owned.length >= 2, tokens: 2 },
  { id: 'a3', txt: 'Комбо x5', ok: () => S.stats.combo >= 5, cash: 1500 },
];
const MODES = { free: 'Свободный дрифт', daily: 'Испытание дня', record: 'Заезд на рекорд' };
const dailyTarget = () => { let h = 0; for (const c of today()) h = (h * 31 + c.charCodeAt(0)) % 1000003; return 3000 + (h % 30) * 100; };

const defState = () => ({
  cash: 2000, tokens: 0, active: 'kaze', owned: ['kaze'],
  cars: { kaze: { color: '#b23a3a', rims: '#c9ccd1', lvl: {}, t: {} } },
  paints: ['#b23a3a', '#2f4f7f', '#d8d8d4', '#25282c'], rims: ['#c9ccd1', '#222222'],
  best: { free: 0, daily: 0, record: 0 }, stats: { runs: 0, score: 0, combo: 1 },
  daily: { date: '', done: false }, tasks: { date: '', runs: 0, big: 0, chain: 0, claimed: [] },
  ach: [], refs: 0, refsSeen: 0,
});
let S = defState();
let CFG = { link: '' };
const ensureDay = () => { if (S.tasks.date !== today()) S.tasks = { date: today(), runs: 0, big: 0, chain: 0, claimed: [] }; };

// Состояние машины: цвет, диски, купленные уровни (lvl) и установленные (t)
function carState(id) {
  if (!S.cars[id]) S.cars[id] = { color: S.paints[0], rims: S.rims[0], lvl: {}, t: {} };
  const c = S.cars[id];
  c.lvl = c.lvl || {}; c.t = c.t || {};
  for (const x of TUNE) { c.lvl[x.key] = c.lvl[x.key] | 0; c.t[x.key] = c.t[x.key] | 0; }
  return c;
}
const sumCost = (x, from, to) => { let s = 0; for (let j = from + 1; j <= to; j++) s += x.lv[j][1]; return s; };

// Характеристики с учётом тюнинга
function stats(d, T) {
  const e = T.engine | 0, t = T.tires | 0, su = T.susp | 0, b = T.brakes | 0, ex = T.exhaust | 0, sp = T.spoiler | 0, bk = T.bodykit | 0;
  return {
    accel: d.accel * (1 + 0.12 * e),
    vmax: d.vmax * (1 + 0.06 * e) * (1 + 0.012 * ex),
    steer: d.steer * (1 + 0.05 * su),
    grip: d.grip * (1 + 0.08 * t + 0.02 * su),
    brake: d.brake * (1 + 0.15 * b),
    aero: 0.05 * sp + 0.03 * bk,
  };
}

/* ================= СЕТЬ / СОХРАНЕНИЕ ================= */
async function api(path, opt = {}) {
  const r = await fetch(path, { ...opt, headers: { 'Content-Type': 'application/json', 'x-init-data': initData } });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
let saveT;
function save() {
  try { localStorage.setItem('dk', JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveT);
  saveT = setTimeout(() => api('/api/save', { method: 'POST', body: JSON.stringify({ data: S }) }).catch(() => {}), 800);
}
async function boot() {
  let local = null, remote = null, refs = 0;
  try { local = JSON.parse(localStorage.getItem('dk') || 'null'); } catch (e) {}
  try { const r = await api('/api/load'); remote = r.data; refs = r.refs | 0; CFG.link = r.link || ''; } catch (e) {}
  const base = defState(), src = remote || local || {};
  S = Object.assign(base, src);
  S.best = Object.assign(base.best, src.best || {});
  S.stats = Object.assign(defState().stats, src.stats || {});
  ensureDay();
  if (refs > (S.refsSeen | 0)) {
    const n = refs - (S.refsSeen | 0);
    S.cash += 1000 * n; S.tokens += n; S.refsSeen = refs; S.refs = refs;
    toast(`Друзья пришли по ссылке: +💵${1000 * n} +💎${n}`);
  }
  save(); money();
}
function money() { $('cash').textContent = $('pcash').textContent = fmt(S.cash); $('tokens').textContent = $('ptokens').textContent = S.tokens; }

/* ================= ВВОД: руль, газ, ручник, клавиатура ================= */
const INPUT = { steer: 0, gas: false, hb: false };
const P = { gas: false, hb: false }, K_ = {};
const WMAX = 1.75;
let wAng = 0, wDrag = null, keySt = 0;
(function initControls() {
  const wheel = $('wheel');
  const angleOf = (e) => { const r = wheel.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  wheel.addEventListener('pointerdown', (e) => { e.preventDefault(); wheel.setPointerCapture(e.pointerId); wDrag = { id: e.pointerId, last: angleOf(e) }; });
  wheel.addEventListener('pointermove', (e) => {
    if (!wDrag || e.pointerId !== wDrag.id) return;
    const a = angleOf(e); let d = a - wDrag.last;
    if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    wDrag.last = a; wAng = Math.max(-WMAX, Math.min(WMAX, wAng + d));
  });
  const rel = (e) => { if (wDrag && e.pointerId === wDrag.id) wDrag = null; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => wheel.addEventListener(n, rel));
  const hold = (el, key) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); P[key] = true; el.classList.add('on'); el.setPointerCapture(e.pointerId); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, () => { P[key] = false; el.classList.remove('on'); }));
  };
  hold($('gas'), 'gas'); hold($('hb'), 'hb');
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { K_[e.code] = 1; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
  addEventListener('keyup', (e) => { K_[e.code] = 0; });
  (function loop() {
    if (!wDrag) wAng *= 0.8;
    const ks = ((K_.ArrowRight || K_.KeyD) ? 1 : 0) - ((K_.ArrowLeft || K_.KeyA) ? 1 : 0);
    keySt += (ks - keySt) * 0.2;
    INPUT.steer = (!wDrag && Math.abs(keySt) > 0.01) ? keySt : wAng / WMAX;
    INPUT.gas = P.gas || !!(K_.ArrowUp || K_.KeyW);
    INPUT.hb = P.hb || !!(K_.Space || K_.ShiftLeft);
    wheel.style.transform = `rotate(${INPUT.steer * WMAX}rad)`;
    requestAnimationFrame(loop);
  })();
})();

/* ================= 3D: КОНСТАНТЫ И ГЕОМЕТРИЯ ================= */
const K = 1 / 20;          // пиксели старой версии -> метры (Kaze = 4.2 м в длину)
const ROAD = 5.75;         // половина ширины дороги
const WALL_D = ROAD + 3;   // основание стены каньона
const WALL_LIM = WALL_D - 1.2; // предел, за который машина не выезжает
const CN = 800;
const TRACK = [[600, 2400], [1400, 2700], [2400, 2600], [3200, 2200], [3500, 1500], [3000, 900], [2200, 1100], [1600, 700], [900, 500], [400, 1000], [300, 1700]];

// Профиль кузова сбоку: [z, y] в метрах для Kaze (нос при z > 0)
const BODY_PTS = [[-2.12, 0.17], [2.12, 0.17], [2.14, 0.42], [2.02, 0.6], [1.1, 0.8], [0.45, 0.9], [-0.7, 0.92], [-1.4, 0.9], [-2.12, 0.98]];
const GH_PTS = [[0.95, 0.9], [0.4, 1.3], [-0.5, 1.32], [-1.3, 0.98], [-1.3, 0.9]];

let renderer = null, scene = null, camera = null, curve = null, center = [], tang = [];
let smokeTex = null, skidMat = null, skidPool = [], skidIdx = 0, smokePool = [];
let carGroup = null, wallMesh = null;
let running = false, last = 0;
const G = { st: 'idle', mode: 'free', limit: 0, el: 0, cd: 3.2, A: null, px: 0, pz: 0, hd: 0, vf: 0, vl: 0, vx: 0, vz: 0,
  grip: 13, slip: 0, off: false, dist: 0, idx: 0, score: 0, pending: 0, combo: 1, maxCombo: 1, driftT: 0, bestChain: 0, lostT: 0,
  lmx: 0, lmz: 0 };

function sideExtrude(pts, width) {
  const sh = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? sh.lineTo(-z, y) : sh.moveTo(-z, y)));
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 1 });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function addM(p, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  p.add(m); return m;
}

// Полоса по дороге/стене. fa, fb — функции (i) => [смещение от центра, высота]
function ribbon(fa, fb, mat, cLow, cHigh) {
  const pos = [], col = [], idx = [];
  for (let i = 0; i < CN; i++) {
    const p = center[i], t = tang[i], nx = -t.z, nz = t.x;
    const a = fa(i), b = fb(i);
    pos.push(p.x + nx * a[0], a[1], p.z + nz * a[0], p.x + nx * b[0], b[1], p.z + nz * b[0]);
    if (cLow) col.push(...cLow, ...cHigh);
    const n = i * 2, m = ((i + 1) % CN) * 2;
    idx.push(n, m, n + 1, n + 1, m, m + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (cLow) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh);
  return mesh;
}
const konst = (o, y) => () => [o, y];

function wallH(i, s) { return 15 + 7 * Math.sin(i * 0.11 + s) + 4 * Math.sin(i * 0.37 + s * 2.1) + 2 * Math.sin(i * 0.9); }

function initWorld() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('game').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe7b88a);
  scene.fog = new THREE.Fog(0xe7b88a, 90, 260);
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);

  scene.add(new THREE.HemisphereLight(0xffe8c8, 0x6a4a2c, 0.9));
  const sun = new THREE.DirectionalLight(0xffd6a0, 1.3);
  sun.position.set(120, 70, 110);
  sun.target.position.set(95, 0, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, far: 350 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), MAT(0xb98a58, 1));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  curve = new THREE.CatmullRomCurve3(TRACK.map(([x, y]) => new THREE.Vector3(x * K, 0, y * K)), true, 'centripetal');
  center = curve.getSpacedPoints(CN);
  tang = center.slice(0, CN).map((_, i) => curve.getTangentAt(i / CN));

  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.9, side: THREE.DoubleSide });
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6, side: THREE.DoubleSide });
  const gravel = new THREE.MeshStandardMaterial({ color: 0x8e7a62, roughness: 1, side: THREE.DoubleSide });
  ribbon(konst(-ROAD - 1.5, 0.015), konst(-ROAD, 0.015), gravel);
  ribbon(konst(ROAD, 0.015), konst(ROAD + 1.5, 0.015), gravel);
  ribbon(konst(-ROAD, 0.02), konst(ROAD, 0.02), asphalt);
  ribbon(konst(ROAD - 0.3, 0.03), konst(ROAD, 0.03), white);
  ribbon(konst(-ROAD, 0.03), konst(-ROAD + 0.3, 0.03), white);

  // стены каньона из песчаника с градиентом снизу вверх
  const wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    wallMesh = ribbon(() => [s * WALL_D, 0], (i) => [s * (WALL_D + 1.8), wallH(i, s < 0 ? 1 : 0)], wallMat, [0.32, 0.18, 0.1], [0.88, 0.55, 0.32]);
  }

  // следы шин
  skidMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55, depthWrite: false });
  const skidGeo = new THREE.PlaneGeometry(0.32, 0.9); skidGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 500; i++) { const m = new THREE.Mesh(skidGeo, skidMat); m.visible = false; scene.add(m); skidPool.push(m); }

  // дым
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const gr = g2.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(240,235,225,.9)'); gr.addColorStop(1, 'rgba(240,235,225,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
  smokeTex = new THREE.CanvasTexture(c);
  for (let i = 0; i < 70; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false }));
    s.visible = false; scene.add(s); smokePool.push({ s, life: 0, max: 1, vy: 0 });
  }
  addScenery();
}

function addScenery() {
  // валуны по дну каньона
  const rockG = new THREE.DodecahedronGeometry(1, 0);
  const rockM = MAT(0x7d4b2c, 1);
  for (let k = 0; k < 120; k++) {
    const i = (Math.random() * CN) | 0, s = Math.random() < 0.5 ? 1 : -1;
    const d = s * (ROAD + 1 + Math.random() * (WALL_D - ROAD - 2));
    const p = center[i], t = tang[i], r = 0.3 + Math.random() * 1.2;
    const m = new THREE.Mesh(rockG, rockM);
    m.scale.set(r, r * 0.6, r * 0.9);
    m.position.set(p.x - t.z * d, r * 0.25, p.z + t.x * d);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.castShadow = true; m.receiveShadow = true; scene.add(m);
  }
  // кусты у подножия стен
  const bushG = new THREE.SphereGeometry(0.6, 8, 6), bushM = MAT(0x5b6b3a, 1);
  for (let k = 0; k < 80; k++) {
    const i = (Math.random() * CN) | 0, s = Math.random() < 0.5 ? 1 : -1;
    const d = s * (WALL_D - 0.8 - Math.random() * 1.5);
    const p = center[i], t = tang[i], r = 0.5 + Math.random() * 0.6;
    const m = new THREE.Mesh(bushG, bushM);
    m.scale.set(r, r * 0.7, r);
    m.position.set(p.x - t.z * d, r * 0.4, p.z + t.x * d);
    m.castShadow = true; scene.add(m);
  }
}

/* ================= 3D: МАШИНА (из деталей) ================= */
function makeWheel(tireGeo, M) {
  const g = new THREE.Group();
  addM(g, tireGeo, M.tire);
  addM(g, new THREE.CylinderGeometry(0.22, 0.22, 0.18, 22), M.rim);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Group(); sp.rotation.y = i * Math.PI * 2 / 5;
    addM(sp, new THREE.BoxGeometry(0.07, 0.04, 0.22), M.rim, 0, 0.1, 0.13);
    g.add(sp);
  }
  addM(g, new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), M.chrome, 0, 0.11, 0);
  const cal = new THREE.Group(); cal.rotation.y = 0.7;
  addM(cal, new THREE.BoxGeometry(0.1, 0.12, 0.16), M.cal, 0, 0, 0.2);
  g.add(cal);
  return g;
}

function buildCar(def, cs) {
  const T = cs.t, Z = def.L / 84, W = def.W * K;
  const sus = T.susp | 0, ex = T.exhaust | 0, sp = T.spoiler | 0, bk = T.bodykit | 0, hd = T.hood | 0, br = T.brakes | 0;
  const M = {
    paint: MAT(cs.color, 0.3, 0.35),
    dark: MAT(0x16191e, 0.6, 0.2),
    trim: MAT(0x30353d, 0.5, 0.3),
    glass: new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.55 }),
    rim: MAT(cs.rims, 0.25, 0.9),
    tire: MAT(0x161616, 0.95),
    chrome: MAT(0xd4d8de, 0.18, 0.95),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe6a0, emissiveIntensity: 0.7, roughness: 0.2 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd61f14, emissive: 0x4a0000, emissiveIntensity: 0.6, roughness: 0.3 }),
    cal: MAT([0x7a7a7a, 0xd62d20, 0xe6b422, 0x2c7be5][br], 0.4, 0.5),
    seat: MAT(0x5e1c1c, 0.85),
    exh: MAT(0x9a9da3, 0.3, 0.9),
  };
  const root = new THREE.Group();
  const bodyG = new THREE.Group();
  bodyG.position.y = -sus * 0.035; // койловеры и спорт опускают кузов
  root.add(bodyG);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const pts = (arr) => arr.map(([z, y]) => [z * Z, y]);
  const bw = W * 0.9, nz = 2.11 * Z;

  // кузов и кабина
  addM(bodyG, sideExtrude(pts(BODY_PTS), bw), M.paint);
  addM(bodyG, sideExtrude(pts(GH_PTS), W * 0.72), M.glass);
  addM(bodyG, box(W * 0.66, 0.04, 0.95 * Z), M.paint, 0, 1.34, -0.05 * Z);

  // салон: торпедо, сиденья, руль
  addM(bodyG, box(W * 0.62, 0.14, 0.32), M.dark, 0, 1.0, 0.72 * Z);
  for (const sx of [-1, 1]) {
    addM(bodyG, box(0.42, 0.22, 0.46), M.seat, sx * 0.36, 0.98, -0.1 * Z);
    addM(bodyG, box(0.42, 0.5, 0.1), M.seat, sx * 0.36, 1.2, -0.32 * Z);
  }
  addM(bodyG, new THREE.TorusGeometry(0.14, 0.02, 8, 22), M.dark, -0.36, 1.2, 0.5 * Z, -0.9);

  // нос: решётка, фары, ДХО, зеркала, задние фонари, выхлоп
  addM(bodyG, box(W * 0.5, 0.16, 0.06), M.dark, 0, 0.5, nz + 0.01);
  for (const sx of [-1, 1]) {
    addM(bodyG, box(0.44, 0.14, 0.1), M.lamp, sx * W * 0.3, 0.7, nz - 0.02);
    addM(bodyG, box(0.2, 0.12, 0.22), M.paint, sx * (bw / 2 + 0.08), 0.98, 0.52 * Z);
    addM(bodyG, box(0.44, 0.13, 0.08), M.red, sx * W * 0.32, 0.92, -2.1 * Z);
    const r = 0.045 + 0.012 * ex;
    addM(bodyG, new THREE.CylinderGeometry(r, r, 0.18, 14), M.exh, sx * 0.42, 0.3, -2.13 * Z, Math.PI / 2);
  }

  // капот: вентиляция и воздухозабор
  const hoodY = (z) => (z < 1.1 ? 0.8 : 0.8 - 0.2 * (z - 1.1) / 0.92);
  if (hd >= 1) for (const z of [1.35, 1.55, 1.75]) addM(bodyG, box(bw * 0.4, 0.03, 0.09), M.dark, 0, hoodY(z) + 0.02, z * Z);
  if (hd >= 2) {
    addM(bodyG, box(0.6, 0.16, 0.5), M.dark, 0, hoodY(1.45) + 0.05, 1.45 * Z);
    addM(bodyG, box(0.46, 0.02, 0.4), M.trim, 0, hoodY(1.45) + 0.14, 1.45 * Z);
  }

  // обвес: сплиттер, пороги, диффузор, аэро-кит
  if (bk >= 1) {
    addM(bodyG, box(bw * 1.12, 0.05, 0.34), M.dark, 0, 0.13, nz - 0.05);
    for (const sx of [-1, 1]) addM(bodyG, box(0.08, 0.13, 3.1 * Z), M.dark, sx * (bw / 2 + 0.02), 0.26, 0);
  }
  if (bk >= 2) addM(bodyG, box(bw * 0.9, 0.12, 0.4), M.dark, 0, 0.2, -2.12 * Z);
  if (bk >= 3) {
    addM(bodyG, box(bw * 1.05, 0.07, 0.12), M.paint, 0, 0.44, nz + 0.02);
    for (const sx of [-1, 1]) addM(bodyG, new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14), M.lamp, sx * W * 0.36, 0.45, nz + 0.03, Math.PI / 2);
  }

  // спойлер: лип, крыло, GT-крыло
  if (sp === 1) addM(bodyG, box(bw * 0.95, 0.05, 0.2), M.paint, 0, 1.0, -1.98 * Z);
  if (sp === 2) {
    for (const sx of [-1, 1]) addM(bodyG, box(0.06, 0.24, 0.06), M.dark, sx * 0.5, 1.12, -1.95 * Z);
    addM(bodyG, box(bw * 0.95, 0.05, 0.34), M.paint, 0, 1.25, -1.98 * Z);
  }
  if (sp === 3) {
    for (const sx of [-1, 1]) {
      addM(bodyG, box(0.07, 0.42, 0.08), M.dark, sx * 0.6, 1.2, -1.9 * Z);
      addM(bodyG, box(0.04, 0.28, 0.46), M.dark, sx * 0.86, 1.35, -1.9 * Z);
    }
    addM(bodyG, box(bw * 1.04, 0.06, 0.44), M.paint, 0, 1.45, -1.9 * Z);
  }

  // колёса: лат-шина, диск с 5 спицами, суппорт тормоза
  const tireGeo = new THREE.LatheGeometry(
    [[0.2, -0.13], [0.31, -0.14], [0.35, -0.1], [0.36, 0], [0.35, 0.1], [0.31, 0.14], [0.2, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  const spins = [], fronts = [];
  for (const [sx, zz, front] of [[1, 1.3, 1], [-1, 1.3, 1], [1, -1.3, 0], [-1, -1.3, 0]]) {
    const piv = new THREE.Group();
    piv.position.set(sx * (W * 0.5 + 0.08), 0.36, zz * Z);
    const axle = new THREE.Group(); axle.rotation.z = Math.PI / 2;
    const wheel = makeWheel(tireGeo, M);
    axle.add(wheel); piv.add(axle); root.add(piv);
    spins.push(wheel);
    if (front) fronts.push(piv);
  }
  root.userData = { spins, fronts };
  return root;
}

function disposeGroup(g) {
  g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}

/* ================= СТАРТ ЗАЕЗДА ================= */
function beginRace(mode) {
  const def = CARS.find((c) => c.id === S.active), cs = carState(def.id);
  const st = stats(def, cs.t);
  if (carGroup) { scene.remove(carGroup); disposeGroup(carGroup); }
  carGroup = buildCar(def, cs); scene.add(carGroup);
  for (const m of skidPool) m.visible = false;
  for (const p of smokePool) { p.life = 0; p.s.visible = false; }
  const p0 = center[0], p1 = center[6];
  Object.assign(G, {
    st: 'count', mode, cd: 3.2, el: 0, limit: mode === 'daily' ? 60 : mode === 'record' ? 90 : 0,
    A: { accel: st.accel * K, vmax: st.vmax * K, brake: st.brake * K, steer: st.steer, grip: st.grip, aero: st.aero },
    px: p0.x, pz: p0.z, hd: Math.atan2(p1.x - p0.x, p1.z - p0.z),
    vf: 0, vl: 0, vx: 0, vz: 0, grip: st.grip, slip: 0, off: false, dist: 0, idx: 0,
    score: 0, pending: 0, combo: 1, maxCombo: 1, driftT: 0, bestChain: 0, lostT: 0, lmx: p0.x, lmz: p0.z,
  });
  syncCar(10);
}

function nearest() {
  let b = 1e18, bi = 0;
  for (let i = 0; i < CN; i++) {
    const p = center[i], dx = p.x - G.px, dz = p.z - G.pz, d = dx * dx + dz * dz;
    if (d < b) { b = d; bi = i; }
  }
  G.dist = Math.sqrt(b); G.idx = bi;
}

/* ================= ФИЗИКА ================= */
function stepCar(dt) {
  const A = G.A, I = INPUT;
  nearest();
  const off = G.dist > ROAD; G.off = off;
  const vmax = A.vmax * (off ? 0.6 : 1);
  if (I.gas) G.vf += A.accel * (1 - Math.max(G.vf, 0) / vmax) * dt; else G.vf -= G.vf * 0.45 * dt;
  if (I.hb) { const d = Math.min(Math.abs(G.vf), A.brake * 0.25 * dt); G.vf -= Math.sign(G.vf) * d; }
  if (off) G.vf -= G.vf * 1.2 * dt;

  const sp = Math.hypot(G.vf, G.vl), k = Math.min(sp / 7, 1);
  const yaw = I.steer * A.steer * k * (I.hb ? 1.3 : 1) * (1 - 0.2 * Math.min(sp / A.vmax, 1));
  const dth = yaw * dt; G.hd += dth;
  const c = Math.cos(dth), s = Math.sin(dth);
  const nf = G.vf * c + G.vl * s, nl = -G.vf * s + G.vl * c; G.vf = nf; G.vl = nl;

  // прижимная сила спойлера и обвеса растёт со скоростью
  const aero = 1 + A.aero * Math.min(Math.abs(G.vf) / A.vmax, 1);
  let tg = A.grip * aero;
  if (I.hb) tg *= 0.2; else if (I.gas && Math.abs(I.steer) > 0.55 && G.vf > A.vmax * 0.65) tg *= 0.4;
  G.grip += (tg - G.grip) * Math.min(1, (tg < G.grip ? 12 : 2.5) * dt);
  G.vl *= Math.exp(-G.grip * dt);
  if (off) G.vl *= Math.exp(-2 * dt);

  const fx = Math.sin(G.hd), fz = Math.cos(G.hd), sx = Math.cos(G.hd), sz = -Math.sin(G.hd);
  G.vx = G.vf * fx + G.vl * sx; G.vz = G.vf * fz + G.vl * sz;
  G.px += G.vx * dt; G.pz += G.vz * dt;

  // стена каньона: не даём выехать за неё
  nearest();
  if (G.dist > WALL_LIM) {
    const q = center[G.idx], dx = G.px - q.x, dz = G.pz - q.z, d = G.dist || 1;
    G.px = q.x + dx / d * WALL_LIM; G.pz = q.z + dz / d * WALL_LIM;
    G.vf *= 0.5; G.vl *= 0.3;
  }
  G.slip = Math.abs(Math.atan2(G.vl, G.vf)) * 57.2958;
}

/* ================= ОЧКИ И КОМБО ================= */
function scoring(dt) {
  const sp = Math.hypot(G.vf, G.vl) / K, slip = G.slip;
  const drifting = slip > 14 && slip < 110 && sp > 170 && !G.off;
  if (drifting) {
    G.lostT = 0; G.driftT += dt;
    G.combo = Math.min(12, 1 + Math.floor(G.driftT / 2));
    const prec = G.dist < ROAD * 0.55 ? 1.3 : 1;
    G.pending += (Math.min(slip, 70) * 0.6 + sp * 0.08) * G.combo * prec * dt;
    G.maxCombo = Math.max(G.maxCombo, G.combo); G.bestChain = Math.max(G.bestChain, G.driftT);
  } else if (G.pending > 0 || G.driftT > 0) {
    G.lostT += dt;
    if (G.off) bank(0.5); else if (G.lostT > 0.6) bank(1);
  }
}
function bank(f) {
  if (G.pending > 1) { const v = Math.floor(G.pending * f); G.score += v; popBank(v); }
  G.pending = 0; G.combo = 1; G.driftT = 0; G.lostT = 0;
}

/* ================= ДЫМ И СЛЕДЫ ================= */
function spawnSmoke(x, y, z) {
  const p = smokePool.find((q) => q.life <= 0);
  if (!p) return;
  p.life = p.max = 1.0; p.vy = 0.6;
  p.s.position.set(x, y, z); p.s.visible = true; p.s.material.opacity = 0.5;
}
function updateSmoke(dt) {
  for (const p of smokePool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.s.visible = false; continue; }
    p.s.position.y += p.vy * dt;
    const t = 1 - p.life / p.max;
    p.s.scale.setScalar(1.2 + t * 3);
    p.s.material.opacity = (1 - t) * 0.55;
  }
}
function fx() {
  const sp = Math.hypot(G.vf, G.vl);
  const slide = (G.slip > 10 && sp > 3) || (INPUT.hb && sp > 3);
  const fxv = Math.sin(G.hd), fzv = Math.cos(G.hd), sx = Math.cos(G.hd), sz = -Math.sin(G.hd);
  const rx = G.px - fxv * 1.3, rz = G.pz - fzv * 1.3;
  if (slide || (G.off && sp > 10)) {
    if (Math.random() < (G.slip > 14 ? 1 : 0.5)) {
      spawnSmoke(rx + sx, 0.3, rz + sz);
      spawnSmoke(rx - sx, 0.3, rz - sz);
    }
  }
  if (slide && !G.off && Math.hypot(G.px - G.lmx, G.pz - G.lmz) > 0.6) {
    G.lmx = G.px; G.lmz = G.pz;
    const ang = Math.atan2(G.vx, G.vz);
    for (const sg of [1, -1]) {
      const m = skidPool[skidIdx++ % skidPool.length];
      m.position.set(rx + sx * sg, 0.03, rz + sz * sg);
      m.rotation.y = ang; m.visible = true;
    }
  }
}

/* ================= СИНХРОНИЗАЦИЯ МАШИНЫ И КАМЕРЫ ================= */
function syncCar(dt) {
  if (!carGroup) return;
  carGroup.position.set(G.px, 0, G.pz);
  carGroup.rotation.y = G.hd;
  const ud = carGroup.userData, spd = Math.hypot(G.vf, G.vl);
  ud.spins.forEach((s) => { s.rotation.y += G.vf * dt / 0.36; });
  ud.fronts.forEach((p) => { p.rotation.y = INPUT.steer * 0.5; });

  const fwdX = Math.sin(G.hd), fwdZ = Math.cos(G.hd);
  const back = 9 + Math.min(spd / 3, 3);
  const k = 1 - Math.exp(-6 * dt);
  const tx = G.px - fwdX * back, tz = G.pz - fwdZ * back, ty = 4.2;
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (ty - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;
  camera.lookAt(G.px + fwdX * 10, 0.8, G.pz + fwdZ * 10);
  camera.fov = 60 + Math.min(spd / 2, 12);
  camera.updateProjectionMatrix();
}

function update(dt) {
  if (G.st === 'count') {
    G.cd -= dt;
    if (G.cd <= 0) { G.st = 'run'; setBig('GO!'); setTimeout(() => setBig(''), 700); } else setBig(String(Math.ceil(G.cd)));
  } else if (G.st === 'run') {
    G.el += dt; stepCar(dt); scoring(dt); fx();
    if (G.limit && G.el >= G.limit) finish();
  }
  updateSmoke(dt);
  syncCar(dt);
  hud();
}

function hud() {
  setT('score', fmt(G.score)); setT('combo', 'x' + G.combo);
  setT('pend', G.pending > 1 ? '+' + fmt(G.pending) : '');
  const t = G.limit ? Math.max(0, G.limit - G.el) : G.el;
  setT('timer', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
  const cb = $('comboBox'); cb.classList.toggle('hot', G.combo >= 3); cb.style.opacity = G.pending > 1 ? 1 : 0.35;
}

function finish() {
  if (G.st === 'over') return;
  bank(1); G.st = 'over'; hud();
  onRaceEnd({ mode: G.mode, score: Math.floor(G.score), chain: G.bestChain, combo: G.maxCombo });
}

function loop(t) {
  if (!running) return;
  const dt = Math.min((t - last) / 1000, 0.05); last = t;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

addEventListener('resize', () => {
  if (!renderer) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

/* ================= ЗАПУСК / ВЫХОД ИЗ ЗАЕЗДА ================= */
function startRace(mode) {
  ensureDay();
  ['menu', 'panel', 'result', 'pause'].forEach((i) => $(i).classList.add('hidden'));
  $('game').classList.remove('hidden'); $('hud').classList.remove('hidden');
  setT('goal', mode === 'daily' ? 'Цель ' + dailyTarget() : ''); setBig('');
  if (!renderer) initWorld();
  beginRace(mode);
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
}
function leaveRace() {
  running = false;
  ['hud', 'pause', 'result', 'game'].forEach((i) => $(i).classList.add('hidden'));
  $('menu').classList.remove('hidden'); money();
  G.st = 'idle';
}
$('pauseBtn').onclick = () => { if (G.st === 'run') { G.st = 'pause'; $('pause').classList.remove('hidden'); } };
$('resume').onclick = () => { $('pause').classList.add('hidden'); G.st = 'run'; };
$('endRun').onclick = () => { $('pause').classList.add('hidden'); G.st = 'run'; finish(); };

/* ================= РЕЗУЛЬТАТ, ЗАДАНИЯ, НАГРАДЫ ================= */
function onRaceEnd(r) {
  ensureDay();
  const reward = Math.floor(r.score / 8); let tok = 0, dailyMsg = '';
  S.cash += reward;
  const rec = r.score > S.best[r.mode]; if (rec) S.best[r.mode] = r.score;
  if (r.mode === 'daily') {
    const ok = r.score >= dailyTarget();
    if (ok && !(S.daily.date === today() && S.daily.done)) { S.daily = { date: today(), done: true }; S.cash += 1500; tok = 2; S.tokens += 2; dailyMsg = 'Испытание пройдено! +💵1500'; }
    else if (ok) dailyMsg = 'Испытание уже пройдено сегодня';
    else dailyMsg = 'Цель ' + dailyTarget() + ' не достигнута';
  }
  S.stats.runs++; S.stats.score += r.score; S.stats.combo = Math.max(S.stats.combo, r.combo);
  S.tasks.runs++; if (r.score >= 3000) S.tasks.big = 1; if (r.chain >= 8) S.tasks.chain = 1;
  save(); money();
  $('result').innerHTML = `<div class="card big"><h2>${MODES[r.mode]}</h2><div class="rs">${fmt(r.score)}</div>
    ${rec ? '<div class="tag">Новый рекорд!</div>' : ''}
    <p>Макс. комбо x${r.combo} · дрифт подряд ${r.chain.toFixed(1)} с</p>
    <p>+💵 ${fmt(reward)}${tok ? ` · +💎 ${tok}` : ''}</p>${dailyMsg ? `<p>${dailyMsg}</p>` : ''}
    <button class="btn main" id="again">Ещё раз</button><button class="btn" id="tomenu">В меню</button></div>`;
  $('result').classList.remove('hidden'); $('hud').classList.add('hidden');
  $('again').onclick = () => startRace(r.mode);
  $('tomenu').onclick = leaveRace;
}

/* ================= ПРЕВЬЮ 3D-МАШИНЫ В ГАРАЖЕ ================= */
let pvR = null, pvS = null, pvC = null, pvCar = null;
function ensurePreview() {
  if (pvR) return;
  pvR = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  pvR.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  pvR.shadowMap.enabled = true;
  pvS = new THREE.Scene();
  pvC = new THREE.PerspectiveCamera(35, 1.5, 0.1, 100);
  pvC.position.set(0, 2.2, 8.5); pvC.lookAt(0, 0.7, 0);
  pvS.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(4, 8, 6); sun.castShadow = true; pvS.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48), MAT(0x2a2f36, 0.9));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; pvS.add(floor);
  requestAnimationFrame(pvLoop);
}
function pvLoop() {
  requestAnimationFrame(pvLoop);
  if (!pvCar || cur !== 'garage' || $('panel').classList.contains('hidden')) return;
  pvCar.rotation.y += 0.012;
  pvR.render(pvS, pvC);
}
function showPreview(def, cs) {
  ensurePreview();
  const host = $('gview'); if (!host) return;
  if (pvR.domElement.parentNode !== host) host.appendChild(pvR.domElement);
  const w = host.clientWidth || 320;
  pvR.setSize(w, 200); pvC.aspect = w / 200; pvC.updateProjectionMatrix();
  if (pvCar) { pvS.remove(pvCar); disposeGroup(pvCar); }
  pvCar = buildCar(def, cs); pvCar.rotation.y = 0.6; pvS.add(pvCar);
  pvR.render(pvS, pvC);
}

/* ================= ПАНЕЛИ: РЕЖИМЫ / ГАРАЖ / МАГАЗИН / РЕЙТИНГ / ПРОФИЛЬ ================= */
let cur = '', gi = 0;
const TITLES = { modes: 'Режимы', garage: 'Гараж', shop: 'Магазин', top: 'Рейтинг', profile: 'Профиль' };
document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => openPanel(b.dataset.go)));
$('back').onclick = () => { $('panel').classList.add('hidden'); $('menu').classList.remove('hidden'); money(); };
function openPanel(n) { cur = n; $('menu').classList.add('hidden'); $('panel').classList.remove('hidden'); money(); renderPanel(); }
function renderPanel() {
  $('ptitle').textContent = TITLES[cur];
  ({ modes: rModes, garage: rGarage, shop: rShop, top: rTop, profile: rProfile })[cur]();
}
const bar = (l, v, m) => `<div class="stat"><span>${l}</span><div><i style="width:${Math.min(100, v / m * 100)}%"></i></div></div>`;

function rModes() {
  const dd = S.daily.date === today() && S.daily.done;
  $('pbody').innerHTML = `
  <div class="card"><h3>Свободный дрифт</h3><p>Без лимита времени. Рекорд: ${fmt(S.best.free)}</p><button class="btn" data-act="play" data-v="free">Старт</button></div>
  <div class="card"><h3>Испытание дня</h3><p>60 секунд, цель ${fmt(dailyTarget())} очков. Награда: 💵1500 + 💎2 ${dd ? '(получена)' : ''}</p><button class="btn" data-act="play" data-v="daily">Старт</button></div>
  <div class="card"><h3>Заезд на рекорд</h3><p>90 секунд. Рекорд: ${fmt(S.best.record)} (идёт в рейтинг)</p><button class="btn" data-act="play" data-v="record">Старт</button></div>
  <div class="card"><h3>Онлайн-дуэли и турниры</h3><p>Скоро</p><button class="btn" disabled>Скоро</button></div>`;
}

function rGarage() {
  const d = CARS[gi], own = S.owned.includes(d.id), cs = carState(d.id), st = stats(d, cs.t);
  const tabs = TABS.map(([k, n]) =>
    `<button class="mini" data-act="tab" data-v="${k}" style="margin:3px;${k === gtab ? 'background:#e8742a' : ''}">${n}</button>`).join('');

  let body = '';
  if (gtab === 'paint') {
    body = `<div class="sw">${S.paints.map((p) => `<i data-act="paint" data-v="${p}" style="background:${p}" class="${p === cs.color ? 'sel' : ''}"></i>`).join('')}</div>`;
  } else if (gtab === 'rims') {
    body = `<div class="sw">${S.rims.map((p) => `<i data-act="rims" data-v="${p}" style="background:${p}" class="${p === cs.rims ? 'sel' : ''}"></i>`).join('')}</div>`;
  } else {
    const x = TUNE.find((q) => q.key === gtab), owned = cs.lvl[x.key], inst = cs.t[x.key];
    body = x.lv.map(([name, price], i) => {
      let btn;
      if (i === inst && i <= owned) btn = '<b>✓ Установлено</b>';
      else if (i <= owned) btn = `<button class="mini" data-act="tune" data-k="${x.key}" data-v="${i}">Установить</button>`;
      else btn = `<button class="mini" data-act="tune" data-k="${x.key}" data-v="${i}">💵 ${fmt(sumCost(x, owned, i))}</button>`;
      return `<div class="row"><span>${name}</span>${btn}</div>`;
    }).join('');
  }

  $('pbody').innerHTML = `
  <div class="car-nav"><button data-act="gprev">‹</button><b>${d.name}</b><button data-act="gnext">›</button></div>
  <div id="gview" style="height:200px;width:100%;margin:6px 0"></div>
  <div class="card">${bar('Разгон', st.accel, 900)}${bar('Скорость', st.vmax, 900)}${bar('Сцепление', st.grip, 20)}${bar('Руление', st.steer, 3.2)}</div>
  ${own ? (S.active === d.id ? '<div class="tag">Активная машина</div>' : '<button class="btn main" data-act="use">Выбрать</button>')
        : `<button class="btn main" data-act="buy">Купить · 💵 ${fmt(d.price)}</button>`}
  ${own ? `<h4>Тюнинг</h4><div>${tabs}</div><div class="card">${body}</div>` : ''}`;

  showPreview(d, cs);
}

function rShop() {
  $('pbody').innerHTML = `<div class="card"><p>Косметика для всех машин. Купленное появляется в гараже.</p></div>` +
    SHOP.map((it, i) => {
      const has = (it.t === 'paint' ? S.paints : S.rims).includes(it.v);
      return `<div class="card up"><div style="display:flex;align-items:center;gap:12px"><i style="width:34px;height:34px;border-radius:50%;background:${it.v};display:block"></i>${it.name}</div>
      ${has ? '<b>Куплено</b>' : `<button class="mini" data-act="shopbuy" data-v="${i}">${it.cash ? '💵 ' + fmt(it.cash) : '💎 ' + it.tokens}</button>`}</div>`;
    }).join('') + `<div class="card"><h3>Tokens за Telegram Stars</h3><p>Скоро</p><button class="btn" disabled>Скоро</button></div>`;
}

async function rTop() {
  $('pbody').innerHTML = '<div class="card">Загрузка…</div>';
  try {
    const r = await api('/api/top');
    $('pbody').innerHTML = `<div class="card">${r.top.length ? r.top.map((p, i) => `<div class="row ${p.id == me.id ? 'me' : ''}"><span>${i + 1}. ${String(p.name).replace(/</g, '&lt;')}</span><b>${fmt(p.best)}</b></div>`).join('') : 'Пока пусто. Сыграй «Заезд на рекорд»!'}</div>`;
  } catch (e) { $('pbody').innerHTML = '<div class="card">Рейтинг недоступен</div>'; }
}

function rProfile() {
  ensureDay();
  const prog = (t) => Math.min(S.tasks[t.key], t.goal);
  const rew = (x) => (x.cash ? `💵${x.cash} ` : '') + (x.tokens ? `💎${x.tokens}` : '');
  $('pbody').innerHTML = `
  <div class="card"><h3>${(me.first_name || 'Гонщик').replace(/</g, '&lt;')}</h3>
    <p>Заездов: ${S.stats.runs} · очков всего: ${fmt(S.stats.score)} · макс. комбо x${S.stats.combo}</p>
    <p>Друзей приглашено: ${S.refs | 0}</p><button class="btn" data-act="invite">Пригласить друзей (+💵1000 +💎1 за каждого)</button></div>
  <h4>Задания дня</h4><div class="card">${TASKS.map((t) => {
    const done = prog(t) >= t.goal, cl = S.tasks.claimed.includes(t.id);
    return `<div class="up"><div>${t.txt}<br><small>${prog(t)}/${t.goal} · ${rew(t)}</small></div>${cl ? '<b>✓</b>' : done ? `<button data-act="claim" data-v="${t.id}">Забрать</button>` : ''}</div>`;
  }).join('')}</div>
  <h4>Достижения</h4><div class="card">${ACH.map((a) => {
    const cl = S.ach.includes(a.id), ok = a.ok();
    return `<div class="up"><div>${a.txt}<br><small>${rew(a)}</small></div>${cl ? '<b>✓</b>' : ok ? `<button data-act="claim" data-v="${a.id}">Забрать</button>` : ''}</div>`;
  }).join('')}</div>`;
}

/* ================= ОБРАБОТКА КНОПОК ================= */
$('pbody').addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, v = t.dataset.v, k = t.dataset.k, d = CARS[gi];
  if (a === 'play') return startRace(v);
  if (a === 'gprev') gi = (gi + CARS.length - 1) % CARS.length;
  else if (a === 'gnext') gi = (gi + 1) % CARS.length;
  else if (a === 'tab') gtab = v;
  else if (a === 'buy') {
    if (S.cash < d.price) return toast('Не хватает Cash');
    S.cash -= d.price; S.owned.push(d.id);
    S.cars[d.id] = { color: S.paints[0], rims: S.rims[0], lvl: {}, t: {} };
    toast('Куплено: ' + d.name);
  } else if (a === 'use') S.active = d.id;
  else if (a === 'paint') carState(d.id).color = v;
  else if (a === 'rims') carState(d.id).rims = v;
  else if (a === 'tune') {
    const cs = carState(d.id), x = TUNE.find((q) => q.key === k), i = +v;
    if (i <= cs.lvl[k]) cs.t[k] = i;
    else {
      const cost = sumCost(x, cs.lvl[k], i);
      if (S.cash < cost) return toast('Не хватает Cash');
      S.cash -= cost; cs.lvl[k] = i; cs.t[k] = i;
      toast('Установлено: ' + x.lv[i][0]);
    }
  } else if (a === 'shopbuy') {
    const it = SHOP[+v];
    if (it.cash ? S.cash < it.cash : S.tokens < it.tokens) return toast(it.cash ? 'Не хватает Cash' : 'Не хватает Tokens');
    if (it.cash) S.cash -= it.cash; else S.tokens -= it.tokens;
    (it.t === 'paint' ? S.paints : S.rims).push(it.v); toast('Куплено: ' + it.name);
  } else if (a === 'claim') {
    const it = TASKS.find((x) => x.id === v) || ACH.find((x) => x.id === v);
    S.cash += it.cash || 0; S.tokens += it.tokens || 0;
    if (v[0] === 't') S.tasks.claimed.push(v); else S.ach.push(v);
    toast('Награда получена');
  } else if (a === 'invite') {
    if (!CFG.link) return toast('Ссылка не настроена (APP_LINK)');
    const url = `https://t.me/share/url?url=${encodeURIComponent(CFG.link + '?startapp=ref' + me.id)}&text=${encodeURIComponent('Погнали дрифтовать в DRIFT KING!')}`;
    return tg && tg.openTelegramLink ? tg.openTelegramLink(url) : window.open(url, '_blank');
  }
  save(); money(); renderPanel();
});

/* ================= СТАРТ ================= */
boot();