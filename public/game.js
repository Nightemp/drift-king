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

/* ================= ДАННЫЕ ================= */
const CARS = [
  { id: 'kaze',  name: 'Kaze S',   price: 0,     L: 84, W: 40, accel: 430, vmax: 520, grip: 13, steer: 2.3, brake: 700, kind: 0 },
  { id: 'ronin', name: 'Ronin GT', price: 15000, L: 90, W: 42, accel: 520, vmax: 600, grip: 14, steer: 2.4, brake: 780, kind: 1 },
  { id: 'viper', name: 'Viper RS', price: 45000, L: 96, W: 44, accel: 620, vmax: 690, grip: 15, steer: 2.5, brake: 850, kind: 2 },
];
const UPS = ['Двигатель', 'Подвеска', 'Шины', 'Тормоза'];
const upCost = (l) => Math.round(600 * Math.pow(l + 1, 1.7) / 50) * 50;
const stats = (d, u) => ({
  accel: d.accel * (1 + .06 * u[0]), vmax: d.vmax * (1 + .04 * u[0]),
  steer: d.steer * (1 + .04 * u[1]), grip: d.grip * (1 + .05 * u[2]), brake: d.brake * (1 + .1 * u[3]),
});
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
  cars: { kaze: { color: '#b23a3a', rims: '#c9ccd1', up: [0, 0, 0, 0] } },
  paints: ['#b23a3a', '#2f4f7f', '#d8d8d4', '#25282c'], rims: ['#c9ccd1', '#222222'],
  best: { free: 0, daily: 0, record: 0 }, stats: { runs: 0, score: 0, combo: 1 },
  daily: { date: '', done: false }, tasks: { date: '', runs: 0, big: 0, chain: 0, claimed: [] },
  ach: [], refs: 0, refsSeen: 0,
});
let S = defState();
let CFG = { link: '' };
const ensureDay = () => { if (S.tasks.date !== today()) S.tasks = { date: today(), runs: 0, big: 0, chain: 0, claimed: [] }; };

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
    if (!wDrag) wAng *= .8;
    const ks = ((K_.ArrowRight || K_.KeyD) ? 1 : 0) - ((K_.ArrowLeft || K_.KeyA) ? 1 : 0);
    keySt += (ks - keySt) * .2;
    INPUT.steer = (!wDrag && Math.abs(keySt) > .01) ? keySt : wAng / WMAX;
    INPUT.gas = P.gas || !!(K_.ArrowUp || K_.KeyW);
    INPUT.hb = P.hb || !!(K_.Space || K_.ShiftLeft);
    wheel.style.transform = `rotate(${INPUT.steer * WMAX}rad)`;
    requestAnimationFrame(loop);
  })();
})();

/* ================= 3D-МИР ================= */
const K = 1 / 20;        // масштаб: пиксели старой версии -> метры
const ROAD = 5.75;       // половина ширины дороги
const CN = 800;          // точек дорожной линии
const TRACK = [[600, 2400], [1400, 2700], [2400, 2600], [3200, 2200], [3500, 1500], [3000, 900], [2200, 1100], [1600, 700], [900, 500], [400, 1000], [300, 1700]];

let renderer = null, scene = null, camera = null, curve = null, center = [];
let smokeTex = null, skidMat = null, skidPool = [], skidIdx = 0, smokePool = [];
let carGroup = null;
let running = false, last = 0;
const G = { st: 'idle', mode: 'free', limit: 0, el: 0, cd: 3.2, A: null, px: 0, pz: 0, hd: 0, vf: 0, vl: 0, vx: 0, vz: 0,
  grip: 13, slip: 0, off: false, dist: 0, score: 0, pending: 0, combo: 1, maxCombo: 1, driftT: 0, bestChain: 0, lostT: 0,
  lmx: 0, lmz: 0 };

function strip(a, b, y, mat) {
  const pos = [], idx = [];
  for (let i = 0; i < CN; i++) {
    const p = center[i], t = curve.getTangentAt(i / CN);
    const sx = -t.z, sz = t.x;
    pos.push(p.x + sx * a, y, p.z + sz * a, p.x + sx * b, y, p.z + sz * b);
    const n = i * 2, m = ((i + 1) % CN) * 2;
    idx.push(n, m, n + 1, n + 1, m, m + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scene.add(mesh);
}

function initWorld() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('game').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9c9d9);
  scene.fog = new THREE.Fog(0xa9c9d9, 110, 300);
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 600);

  scene.add(new THREE.HemisphereLight(0xe6f0ff, 0x4b5a3c, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.1);
  sun.position.set(140, 90, 120);
  sun.target.position.set(95, 0, 82);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, far: 400 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x587a4b, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  curve = new THREE.CatmullRomCurve3(TRACK.map(([x, y]) => new THREE.Vector3(x * K, 0, y * K)), true, 'centripetal');
  center = curve.getSpacedPoints(CN);

  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.9, side: THREE.DoubleSide });
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6, side: THREE.DoubleSide });
  const gravel = new THREE.MeshStandardMaterial({ color: 0x7a7a72, roughness: 1, side: THREE.DoubleSide });
  strip(-ROAD - 1.5, -ROAD, 0.015, gravel);
  strip(ROAD, ROAD + 1.5, 0.015, gravel);
  strip(-ROAD, ROAD, 0.02, asphalt);
  strip(ROAD - 0.3, ROAD, 0.03, white);
  strip(-ROAD, -ROAD + 0.3, 0.03, white);

  // следы шин
  skidMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55, depthWrite: false });
  const skidGeo = new THREE.PlaneGeometry(0.32, 0.9); skidGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 500; i++) { const m = new THREE.Mesh(skidGeo, skidMat); m.visible = false; scene.add(m); skidPool.push(m); }

  // дым
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const gr = g2.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(240,240,240,.9)'); gr.addColorStop(1, 'rgba(240,240,240,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
  smokeTex = new THREE.CanvasTexture(c);
  for (let i = 0; i < 70; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false }));
    s.visible = false; scene.add(s); smokePool.push({ s, life: 0, max: 1, vy: 0 });
  }
  addScenery();
}

function addScenery() {
  const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 1.8, 6);
  const leafG = new THREE.ConeGeometry(1.7, 4.2, 7);
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a3d22 });
  const leafM = new THREE.MeshStandardMaterial({ color: 0x2f6b35, flatShading: true });
  let placed = 0, tries = 0;
  while (placed < 230 && tries < 5000) {
    tries++;
    const x = -30 + Math.random() * 250, z = -30 + Math.random() * 210;
    let ok = true;
    for (let i = 0; i < CN; i += 3) {
      const p = center[i];
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < (ROAD + 3) ** 2) { ok = false; break; }
    }
    if (!ok) continue;
    const t = new THREE.Group();
    const tr = new THREE.Mesh(trunkG, trunkM); tr.position.y = 0.9; tr.castShadow = true;
    const lf = new THREE.Mesh(leafG, leafM); lf.position.y = 3.6; lf.castShadow = true;
    t.add(tr, lf); t.position.set(x, 0, z);
    t.scale.setScalar(0.7 + Math.random() * 0.7); t.rotation.y = Math.random() * 6.28;
    scene.add(t); placed++;
  }
  const mtnM = new THREE.MeshStandardMaterial({ color: 0x7c7f78, flatShading: true });
  for (const [x, z, s] of [[-70, 40, 1], [250, 20, 1.2], [270, 150, 1], [-60, 170, 1.3], [120, -90, 1.1], [160, 260, 1.2]]) {
    const h = 30 * s, m = new THREE.Mesh(new THREE.ConeGeometry(26 * s, h, 6), mtnM);
    m.position.set(x, h / 2, z); scene.add(m);
  }
}

/* ---- машина из 3D-деталей, нос смотрит на +Z ---- */
function buildCar(def, cs) {
  const L = def.L * K, W = def.W * K;
  const paint = new THREE.MeshStandardMaterial({ color: cs.color, roughness: 0.35, metalness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.1, metalness: 0.6 });
  const rim = new THREE.MeshStandardMaterial({ color: cs.rims, roughness: 0.3, metalness: 0.8 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0x665522 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc0231b, emissive: 0x330000 });
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };

  add(new THREE.BoxGeometry(W, 0.5, L * 0.94), paint, 0, 0.75, 0);
  add(new THREE.BoxGeometry(W * 1.03, 0.18, L * 0.94), dark, 0, 0.5, 0);
  add(new THREE.BoxGeometry(W * 0.84, 0.52, L * 0.42), glass, 0, 1.2, -L * 0.05);
  add(new THREE.BoxGeometry(W * 0.8, 0.1, L * 0.36), paint, 0, 1.5, -L * 0.05);
  add(new THREE.BoxGeometry(0.38, 0.14, 0.05), lamp, W * 0.32, 0.8, L * 0.47);
  add(new THREE.BoxGeometry(0.38, 0.14, 0.05), lamp, -W * 0.32, 0.8, L * 0.47);
  add(new THREE.BoxGeometry(0.4, 0.14, 0.05), red, W * 0.32, 0.8, -L * 0.47);
  add(new THREE.BoxGeometry(0.4, 0.14, 0.05), red, -W * 0.32, 0.8, -L * 0.47);
  if (def.kind >= 1) {
    add(new THREE.BoxGeometry(W * 0.9, 0.07, 0.42), dark, 0, 1.1, -L * 0.46);
    add(new THREE.BoxGeometry(0.08, 0.3, 0.08), dark, W * 0.35, 0.95, -L * 0.42);
    add(new THREE.BoxGeometry(0.08, 0.3, 0.08), dark, -W * 0.35, 0.95, -L * 0.42);
  }
  if (def.kind === 2) {
    add(new THREE.BoxGeometry(W * 1.08, 0.12, 0.5), paint, 0, 0.45, L * 0.46);
  }

  const tireG = new THREE.CylinderGeometry(0.46, 0.46, 0.4, 18); tireG.rotateZ(Math.PI / 2);
  const rimG = new THREE.CylinderGeometry(0.27, 0.27, 0.42, 10); rimG.rotateZ(Math.PI / 2);
  const spins = [], fronts = [];
  for (const [x, z, front] of [[W / 2 + 0.05, L * 0.32, 1], [-W / 2 - 0.05, L * 0.32, 1], [W / 2 + 0.05, -L * 0.32, 0], [-W / 2 - 0.05, -L * 0.32, 0]]) {
    const piv = new THREE.Group(); piv.position.set(x, 0.46, z);
    const spin = new THREE.Group();
    const t = new THREE.Mesh(tireG, dark); t.castShadow = true;
    spin.add(t, new THREE.Mesh(rimG, rim));
    piv.add(spin); g.add(piv);
    spins.push(spin);
    if (front) fronts.push(piv);
  }
  g.userData = { spins, fronts };
  return g;
}

/* ---- старт заезда ---- */
function beginRace(mode) {
  const def = CARS.find((c) => c.id === S.active), cs = S.cars[def.id];
  const st = stats(def, cs.up);
  if (carGroup) scene.remove(carGroup);
  carGroup = buildCar(def, cs); scene.add(carGroup);
  for (const m of skidPool) m.visible = false;
  for (const p of smokePool) { p.life = 0; p.s.visible = false; }
  const p0 = center[0], p1 = center[6];
  Object.assign(G, {
    st: 'count', mode, cd: 3.2, el: 0, limit: mode === 'daily' ? 60 : mode === 'record' ? 90 : 0,
    A: { accel: st.accel * K, vmax: st.vmax * K, brake: st.brake * K, steer: st.steer, grip: st.grip },
    px: p0.x, pz: p0.z, hd: Math.atan2(p1.x - p0.x, p1.z - p0.z),
    vf: 0, vl: 0, vx: 0, vz: 0, grip: st.grip, slip: 0, off: false, dist: 0,
    score: 0, pending: 0, combo: 1, maxCombo: 1, driftT: 0, bestChain: 0, lostT: 0, lmx: p0.x, lmz: p0.z,
  });
  syncCar(10); // сразу ставим камеру за машину
}

function nearest() {
  let b = 1e18;
  for (let i = 0; i < CN; i++) {
    const p = center[i], dx = p.x - G.px, dz = p.z - G.pz, d = dx * dx + dz * dz;
    if (d < b) b = d;
  }
  G.dist = Math.sqrt(b);
}

/* ---- физика (такая же аркадная модель, в метрах) ---- */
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

  let tg = A.grip;
  if (I.hb) tg *= 0.2; else if (I.gas && Math.abs(I.steer) > 0.55 && G.vf > A.vmax * 0.65) tg *= 0.4;
  G.grip += (tg - G.grip) * Math.min(1, (tg < G.grip ? 12 : 2.5) * dt);
  G.vl *= Math.exp(-G.grip * dt);
  if (off) G.vl *= Math.exp(-2 * dt);

  const fx = Math.sin(G.hd), fz = Math.cos(G.hd), sx = Math.cos(G.hd), sz = -Math.sin(G.hd);
  G.vx = G.vf * fx + G.vl * sx; G.vz = G.vf * fz + G.vl * sz;
  G.px = Math.max(-400, Math.min(400, G.px + G.vx * dt));
  G.pz = Math.max(-400, Math.min(400, G.pz + G.vz * dt));
  G.slip = Math.abs(Math.atan2(G.vl, G.vf)) * 57.2958;
}

/* ---- очки и комбо ---- */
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

/* ---- дым и следы ---- */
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
  const fx_ = Math.sin(G.hd), fz = Math.cos(G.hd), sx = Math.cos(G.hd), sz = -Math.sin(G.hd);
  const rx = G.px - fx_ * 4.2 * 0.32, rz = G.pz - fz * 4.2 * 0.32;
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

/* ---- синхронизация 3D-машины и камеры ---- */
function syncCar(dt) {
  if (!carGroup) return;
  carGroup.position.set(G.px, 0, G.pz);
  carGroup.rotation.y = G.hd;
  const spd = Math.hypot(G.vf, G.vl);
  carGroup.userData.spins.forEach((s) => { s.rotation.x += G.vf * dt / 0.46; });
  carGroup.userData.fronts.forEach((p) => { p.rotation.y = INPUT.steer * 0.5; });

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
  const d = CARS[gi], own = S.owned.includes(d.id);
  const c = S.cars[d.id] || { color: S.paints[0], rims: S.rims[0], up: [0, 0, 0, 0] }, st = stats(d, c.up);
  $('pbody').innerHTML = `
  <div class="car-nav"><button data-act="gprev">‹</button><b>${d.name}</b><button data-act="gnext">›</button></div>
  <div class="card" style="height:120px;display:flex;align-items:center;justify-content:center">
    <div style="width:170px;height:60px;border-radius:24px;background:${c.color};box-shadow:inset 0 -8px 0 rgba(0,0,0,.35),0 10px 20px #0008;position:relative">
      <div style="position:absolute;left:30%;top:-20px;width:40%;height:24px;border-radius:14px 14px 0 0;background:#1d2a36"></div>
      <div style="position:absolute;left:-6px;bottom:-10px;width:30px;height:30px;border-radius:50%;background:${c.rims}"></div>
      <div style="position:absolute;right:-6px;bottom:-10px;width:30px;height:30px;border-radius:50%;background:${c.rims}"></div>
    </div>
  </div>
  <div class="card">${bar('Разгон', st.accel, 900)}${bar('Скорость', st.vmax, 900)}${bar('Сцепление', st.grip, 20)}${bar('Руление', st.steer, 3.2)}</div>
  ${own ? (S.active === d.id ? '<div class="tag">Активная машина</div>' : '<button class="btn main" data-act="use">Выбрать</button>')
        : `<button class="btn main" data-act="buy">Купить · 💵 ${fmt(d.price)}</button>`}
  ${own ? `<h4>Цвет кузова</h4><div class="sw">${S.paints.map((p) => `<i data-act="paint" data-v="${p}" style="background:${p}" class="${p === c.color ? 'sel' : ''}"></i>`).join('')}</div>
  <h4>Диски</h4><div class="sw">${S.rims.map((p) => `<i data-act="rims" data-v="${p}" style="background:${p}" class="${p === c.rims ? 'sel' : ''}"></i>`).join('')}</div>
  <h4>Улучшения</h4><div class="card">${UPS.map((n, i) => `<div class="up"><div>${n}<div class="pips">${[0, 1, 2, 3, 4].map((k) => `<i class="${k < c.up[i] ? 'on' : ''}"></i>`).join('')}</div></div>
    ${c.up[i] < 5 ? `<button data-act="up" data-v="${i}">💵 ${fmt(upCost(c.up[i]))}</button>` : '<b>MAX</b>'}</div>`).join('')}</div>` : ''}`;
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

$('pbody').addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, v = t.dataset.v, d = CARS[gi], c = S.cars[d.id];
  if (a === 'play') return startRace(v);
  if (a === 'gprev') gi = (gi + CARS.length - 1) % CARS.length;
  else if (a === 'gnext') gi = (gi + 1) % CARS.length;
  else if (a === 'buy') {
    if (S.cash < d.price) return toast('Не хватает Cash');
    S.cash -= d.price; S.owned.push(d.id); S.cars[d.id] = { color: S.paints[0], rims: S.rims[0], up: [0, 0, 0, 0] };
    toast('Куплено: ' + d.name);
  } else if (a === 'use') S.active = d.id;
  else if (a === 'paint') c.color = v;
  else if (a === 'rims') c.rims = v;
  else if (a === 'up') {
    const i = +v, cost = upCost(c.up[i]);
    if (c.up[i] >= 5) return;
    if (S.cash < cost) return toast('Не хватает Cash');
    S.cash -= cost; c.up[i]++;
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