'use strict';
/* ================= ХЕЛПЕРЫ ================= */
const $ = (id) => document.getElementById(id);
const tg = window.Telegram && window.Telegram.WebApp;
try { tg && tg.ready(); tg && tg.expand(); tg && tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) {}
const initData = (tg && tg.initData) || '';
const me = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || { id: 0, first_name: 'Гонщик' };
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (n) => Math.floor(n).toLocaleString('ru-RU');
const cache = {};
const setT = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const setBig = (t) => { $('big').textContent = t; };
const popBank = (n) => { const e = $('bank'); e.textContent = '+' + fmt(n); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); };
let toastT; function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 1900); }

/* ================= ДАННЫЕ ================= */
const WORLD_W = 4000, WORLD_H = 3000, ROAD = 115, WMAX = 1.75;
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
  S.best = Object.assign(base.best, src.best); S.stats = Object.assign(defState().stats, src.stats);
  ensureDay();
  if (refs > (S.refsSeen | 0)) {
    const n = refs - (S.refsSeen | 0); S.cash += 1000 * n; S.tokens += n; S.refsSeen = refs; S.refs = refs;
    toast(`Друзья пришли по ссылке: +💵${1000 * n} +💎${n}`);
  }
  save(); money();
}
function money() { $('cash').textContent = $('pcash').textContent = fmt(S.cash); $('tokens').textContent = $('ptokens').textContent = S.tokens; }

/* ================= РИСОВАНИЕ МАШИНЫ ================= */
function drawCar(g, L, W, color, rims, kind) {
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  g.fillStyle = '#101010';
  for (const x of [L * .14, L * .62]) for (const y of [0, W * .8]) { rr(x, y, L * .22, W * .2, 3); g.fill(); }
  g.fillStyle = rims;
  for (const x of [L * .2, L * .68]) for (const y of [W * .04, W * .84]) { rr(x, y, L * .1, W * .12, 2); g.fill(); }
  rr(L * .03, W * .1, L * .94, W * .8, W * .28); g.fillStyle = color; g.fill();
  const gr = g.createLinearGradient(0, W * .1, 0, W * .9);
  gr.addColorStop(0, 'rgba(255,255,255,.28)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = gr; g.fill();
  if (kind === 2) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(L * .1, W * .44, L * .85, W * .12); }
  rr(L * .32, W * .2, L * .36, W * .6, W * .16); g.fillStyle = '#1a222b'; g.fill();
  rr(L * .4, W * .26, L * .2, W * .48, W * .1); g.fillStyle = color; g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.fill();
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(L * .72, W * .2, L * .02, W * .6);
  g.fillStyle = '#f4e9b8'; g.fillRect(L * .92, W * .16, L * .05, W * .15); g.fillRect(L * .92, W * .69, L * .05, W * .15);
  g.fillStyle = '#b3261e'; g.fillRect(L * .03, W * .16, L * .04, W * .15); g.fillRect(L * .03, W * .69, L * .04, W * .15);
  if (kind >= 1) { g.fillStyle = '#14181c'; g.fillRect(0, W * .12, L * .07, W * .76); }
}

/* ================= ВВОД (руль, газ, ручник, клавиатура) ================= */
const INPUT = { steer: 0, gas: false, hb: false };
const P = { gas: false, hb: false }, K = {};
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
  addEventListener('keydown', (e) => { K[e.code] = 1; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
  addEventListener('keyup', (e) => { K[e.code] = 0; });
  (function loop() {
    if (!wDrag) wAng *= .8;
    const ks = ((K.ArrowRight || K.KeyD) ? 1 : 0) - ((K.ArrowLeft || K.KeyA) ? 1 : 0);
    keySt += (ks - keySt) * .2;
    INPUT.steer = (!wDrag && Math.abs(keySt) > .01) ? keySt : wAng / WMAX;
    INPUT.gas = P.gas || !!(K.ArrowUp || K.KeyW);
    INPUT.hb = P.hb || !!(K.Space || K.ShiftLeft);
    wheel.style.transform = `rotate(${INPUT.steer * WMAX}rad)`;
    requestAnimationFrame(loop);
  })();
})();

/* ================= ИГРОВАЯ СЦЕНА (Phaser) ================= */
const TRACK = [[600, 2400], [1400, 2700], [2400, 2600], [3200, 2200], [3500, 1500], [3000, 900], [2200, 1100], [1600, 700], [900, 500], [400, 1000], [300, 1700]];
const MOUNT = [[220, 260, 330], [3720, 230, 360], [3780, 2780, 340], [230, 2800, 320]];
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

class RaceScene extends Phaser.Scene {
  constructor() { super('Race'); }

  create() {
    window.raceScene = this;
    this.makeTextures(); this.buildTrack(); this.decor();
    this.shadow = this.add.image(0, 0, 'smoke').setDepth(8);
    this.car = this.add.image(0, 0, 'smoke').setDepth(10);
    this.smoke = this.add.particles(0, 0, 'smoke', {
      lifespan: 900, speed: { min: 5, max: 35 }, scale: { start: .3, end: 1.3 },
      alpha: { start: .5, end: 0 }, rotate: { min: 0, max: 360 }, emitting: false,
    }).setDepth(9);
    this.marks = [];
    for (let i = 0; i < 700; i++) this.marks.push(this.add.image(0, 0, 'mark').setDepth(3).setVisible(false).setAlpha(.45));
    this.mi = 0; this.st = 'idle';
    this.begin(window.pendingMode);
  }

  makeTextures() {
    const T = this.textures; let c, g;
    c = T.createCanvas('grass', 256, 256); g = c.getContext(); g.fillStyle = '#587a4b'; g.fillRect(0, 0, 256, 256);
    const r = rng(7);
    for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(${30 + r() * 40 | 0},${70 + r() * 50 | 0},${30 + r() * 30 | 0},${.15 + r() * .2})`; g.fillRect(r() * 256, r() * 256, 2 + r() * 3, 2 + r() * 3); }
    c.refresh();
    c = T.createCanvas('smoke', 64, 64); g = c.getContext();
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(235,235,235,.9)'); gr.addColorStop(1, 'rgba(235,235,235,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); c.refresh();
    c = T.createCanvas('mark', 16, 6); g = c.getContext(); g.fillStyle = 'rgba(10,10,10,.9)'; g.beginPath(); g.roundRect(0, 0, 16, 6, 3); g.fill(); c.refresh();
    c = T.createCanvas('tree', 120, 120); g = c.getContext();
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(64, 66, 40, 0, 7); g.fill();
    const tg2 = g.createRadialGradient(46, 44, 6, 56, 56, 42); tg2.addColorStop(0, '#5a9444'); tg2.addColorStop(1, '#2d5a27');
    g.fillStyle = tg2; g.beginPath(); g.arc(56, 56, 40, 0, 7); g.fill(); c.refresh();
  }

  carTex(def, cs) {
    const key = `car_${def.id}_${cs.color}_${cs.rims}`;
    if (!this.textures.exists(key)) {
      const t = this.textures.createCanvas(key, def.L, def.W);
      drawCar(t.getContext(), def.L, def.W, cs.color, cs.rims, def.kind); t.refresh();
    }
    return key;
  }

  buildTrack() {
    const N = TRACK.length, SEG = 45, pts = [];
    for (let i = 0; i < N; i++) {
      const p0 = TRACK[(i + N - 1) % N], p1 = TRACK[i], p2 = TRACK[(i + 1) % N], p3 = TRACK[(i + 2) % N];
      for (let s = 0; s < SEG; s++) {
        const t = s / SEG, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        pts.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
      }
    }
    this.pts = pts; const n = pts.length;
    this.nrm = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1; return { x: -ty / l, y: tx / l }; });
    this.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'grass').setOrigin(0).setDepth(0);
    const g = this.add.graphics().setDepth(1);
    const poly = (w, col, al, off = 0) => {
      g.lineStyle(w, col, al); g.beginPath();
      pts.forEach((p, i) => { const x = p.x + this.nrm[i].x * off, y = p.y + this.nrm[i].y * off; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.closePath(); g.strokePath();
    };
    poly(ROAD * 2 + 36, 0x7a7a72, 1); poly(ROAD * 2, 0x3b3d40, 1);
    poly(5, 0xdcdcd4, .8, ROAD - 14); poly(5, 0xdcdcd4, .8, -(ROAD - 14));
    g.lineStyle(4, 0xe6d27a, .75);
    for (let i = 0; i < n; i += 8) { const a = pts[i], b = pts[(i + 4) % n]; g.lineBetween(a.x, a.y, b.x, b.y); }
    const s = pts[0], nr = this.nrm[0]; g.lineStyle(14, 0xffffff, .9);
    g.lineBetween(s.x - nr.x * ROAD, s.y - nr.y * ROAD, s.x + nr.x * ROAD, s.y + nr.y * ROAD);
  }

  decor() {
    const r = rng(11), g = this.add.graphics().setDepth(1);
    g.fillStyle(0x6b8f9e, 1); g.fillEllipse(1900, 1750, 1150, 760);
    g.fillStyle(0x4d7388, 1); g.fillEllipse(1900, 1750, 1050, 680);
    MOUNT.forEach(([x, y, s]) => {
      g.fillStyle(0x000000, .18); g.fillTriangle(x - s * .6 + 16, y + s * .4 + 12, x + s * .6 + 16, y + s * .4 + 12, x + 16, y - s * .5 + 12);
      g.fillStyle(0x7c7f78, 1); g.fillTriangle(x - s * .6, y + s * .4, x + s * .6, y + s * .4, x, y - s * .5);
      g.fillStyle(0xaeb1aa, 1); g.fillTriangle(x - s * .18, y - s * .1, x + s * .18, y - s * .1, x, y - s * .5);
    });
    let placed = 0, tries = 0;
    while (placed < 260 && tries < 3000) {
      tries++;
      const x = 60 + r() * (WORLD_W - 120), y = 60 + r() * (WORLD_H - 120);
      if (((x - 1900) / 600) ** 2 + ((y - 1750) / 400) ** 2 < 1) continue;
      if (MOUNT.some(([mx, my, s]) => Math.hypot(mx - x, my - y) < s * .65)) continue;
      let ok = true;
      for (const p of this.pts) { const dx = p.x - x, dy = p.y - y; if (dx * dx + dy * dy < (ROAD + 110) ** 2) { ok = false; break; } }
      if (!ok) continue;
      this.add.image(x, y, 'tree').setDepth(20).setScale(.7 + r() * .9).setRotation(r() * 6.28); placed++;
    }
  }

  /* ---- старт заезда ---- */
  begin(mode) {
    const def = CARS.find((c) => c.id === S.active), cs = S.cars[def.id];
    this.def = def; this.stat = stats(def, cs.up); this.mode = mode;
    const key = this.carTex(def, cs);
    this.car.setTexture(key); this.shadow.setTexture(key).setTint(0x000000).setAlpha(.3);
    const p0 = this.pts[0], p1 = this.pts[5];
    this.px = p0.x; this.py = p0.y; this.hd = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    this.vf = 0; this.vl = 0; this.vx = 0; this.vy = 0; this.grip = this.stat.grip; this.slip = 0; this.off = false; this.dist = 0;
    this.score = 0; this.pending = 0; this.combo = 1; this.maxCombo = 1; this.driftT = 0; this.bestChain = 0; this.lostT = 0;
    this.el = 0; this.limit = mode === 'daily' ? 60 : mode === 'record' ? 90 : 0;
    this.lmx = this.px; this.lmy = this.py;
    this.marks.forEach((m) => m.setVisible(false));
    this.car.setPosition(this.px, this.py).setRotation(this.hd);
    const cam = this.cameras.main; cam.stopFollow(); cam.setZoom(.8); cam.centerOn(this.px, this.py);
    cam.startFollow(this.car, true, .2, .2);
    this.st = 'count'; this.cd = 3.2; this.hud();
  }

  nearest() {
    let b = 1e12, bi = 0; const P2 = this.pts;
    for (let i = 0; i < P2.length; i++) { const dx = P2[i].x - this.px, dy = P2[i].y - this.py, d = dx * dx + dy * dy; if (d < b) { b = d; bi = i; } }
    this.dist = Math.sqrt(b); this.idx = bi;
  }

  /* ---- физика ---- */
  step(dt) {
    const A = this.stat, I = INPUT;
    this.nearest();
    const water = ((this.px - 1900) / 525) ** 2 + ((this.py - 1750) / 340) ** 2 < 1;
    const off = this.dist > ROAD - 6 || water; this.off = off;
    const vmax = A.vmax * (water ? .3 : off ? .6 : 1);
    if (I.gas) this.vf += A.accel * (1 - Math.max(this.vf, 0) / vmax) * dt; else this.vf -= this.vf * .45 * dt;
    if (I.hb) { const d = Math.min(Math.abs(this.vf), A.brake * .25 * dt); this.vf -= Math.sign(this.vf) * d; }
    if (off) this.vf -= this.vf * (water ? 3 : 1.2) * dt;
    const sp = Math.hypot(this.vf, this.vl);
    const k = Math.min(sp / 140, 1);
    const yaw = I.steer * A.steer * k * (I.hb ? 1.3 : 1) * (1 - .2 * Math.min(sp / A.vmax, 1));
    const dth = yaw * dt; this.hd += dth;
    const c = Math.cos(dth), s = Math.sin(dth);
    const nf = this.vf * c + this.vl * s, nl = -this.vf * s + this.vl * c; this.vf = nf; this.vl = nl;
    let tg2 = A.grip;
    if (I.hb) tg2 *= .2; else if (I.gas && Math.abs(I.steer) > .55 && this.vf > A.vmax * .65) tg2 *= .4;
    this.grip += (tg2 - this.grip) * Math.min(1, (tg2 < this.grip ? 12 : 2.5) * dt);
    this.vl *= Math.exp(-this.grip * dt);
    if (off) this.vl *= Math.exp(-2 * dt);
    const cs = Math.cos(this.hd), sn = Math.sin(this.hd);
    this.vx = this.vf * cs - this.vl * sn; this.vy = this.vf * sn + this.vl * cs;
    this.px += this.vx * dt; this.py += this.vy * dt;
    if (this.px < 40 || this.px > WORLD_W - 40 || this.py < 40 || this.py > WORLD_H - 40) {
      this.px = Phaser.Math.Clamp(this.px, 40, WORLD_W - 40); this.py = Phaser.Math.Clamp(this.py, 40, WORLD_H - 40);
      this.vf *= .6; this.vl *= .6;
    }
    this.slip = Math.abs(Math.atan2(this.vl, this.vf)) * 57.2958;
  }

  /* ---- очки и комбо ---- */
  scoring(dt) {
    const sp = Math.hypot(this.vf, this.vl), slip = this.slip;
    const drifting = slip > 14 && slip < 110 && sp > 170 && !this.off;
    if (drifting) {
      this.lostT = 0; this.driftT += dt;
      this.combo = Math.min(12, 1 + Math.floor(this.driftT / 2));
      const prec = this.dist < ROAD * .55 ? 1.3 : 1;
      this.pending += (Math.min(slip, 70) * .6 + sp * .08) * this.combo * prec * dt;
      this.maxCombo = Math.max(this.maxCombo, this.combo); this.bestChain = Math.max(this.bestChain, this.driftT);
    } else if (this.pending > 0 || this.driftT > 0) {
      this.lostT += dt;
      if (this.off) this.bank(.5); else if (this.lostT > .6) this.bank(1);
    }
  }
  bank(f) {
    if (this.pending > 1) { const v = Math.floor(this.pending * f); this.score += v; popBank(v); }
    this.pending = 0; this.combo = 1; this.driftT = 0; this.lostT = 0;
  }

  /* ---- дым и следы шин ---- */
  fx() {
    const sp = Math.hypot(this.vf, this.vl);
    const slide = (this.slip > 10 && sp > 120) || (INPUT.hb && sp > 120);
    const cs = Math.cos(this.hd), sn = Math.sin(this.hd), L = this.def.L, W = this.def.W;
    const rx = this.px - cs * L * .32, ry = this.py - sn * L * .32, ox = -sn * W * .38, oy = cs * W * .38;
    if (slide || (this.off && sp > 200)) {
      if (Math.random() < (this.slip > 14 ? 1 : .5)) { this.smoke.emitParticleAt(rx + ox, ry + oy, 1); this.smoke.emitParticleAt(rx - ox, ry - oy, 1); }
    }
    if (slide && !this.off && Math.hypot(this.px - this.lmx, this.py - this.lmy) > 11) {
      this.lmx = this.px; this.lmy = this.py;
      const rot = Math.atan2(this.vy, this.vx);
      [1, -1].forEach((sg) => { const m = this.marks[this.mi++ % this.marks.length]; m.setPosition(rx + ox * sg, ry + oy * sg).setRotation(rot).setVisible(true); });
    }
  }

  draw(dt) {
    this.car.setPosition(this.px, this.py).setRotation(this.hd);
    this.shadow.setPosition(this.px + 5, this.py + 8).setRotation(this.hd);
    const cam = this.cameras.main, sp = Math.hypot(this.vf, this.vl);
    const z = Phaser.Math.Clamp(this.scale.height / 1150, .45, 1) * (1 - .15 * Math.min(sp / 700, 1));
    cam.setZoom(cam.zoom + (z - cam.zoom) * Math.min(1, 4 * dt));
  }

  hud() {
    setT('score', fmt(this.score)); setT('combo', 'x' + this.combo);
    setT('pend', this.pending > 1 ? '+' + fmt(this.pending) : '');
    const t = this.limit ? Math.max(0, this.limit - this.el) : this.el;
    setT('timer', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
    const cb = $('comboBox'); cb.classList.toggle('hot', this.combo >= 3); cb.style.opacity = this.pending > 1 ? 1 : .35;
  }

  finish() {
    if (this.st === 'over') return;
    this.bank(1); this.st = 'over'; this.hud();
    onRaceEnd({ mode: this.mode, score: Math.floor(this.score), chain: this.bestChain, combo: this.maxCombo });
  }

  update(t, delta) {
    const dt = Math.min(delta / 1000, .05);
    if (this.st === 'count') {
      this.cd -= dt;
      if (this.cd <= 0) { this.st = 'run'; setBig('GO!'); setTimeout(() => setBig(''), 700); } else setBig(String(Math.ceil(this.cd)));
      this.draw(dt);
    } else if (this.st === 'run') {
      this.el += dt; this.step(dt); this.scoring(dt); this.fx(); this.draw(dt); this.hud();
      if (this.limit && this.el >= this.limit) this.finish();
    }
  }
}

/* ================= ЗАПУСК / ВЫХОД ИЗ ЗАЕЗДА ================= */
let game = null;
function startRace(mode) {
  ensureDay();
  ['menu', 'panel', 'result', 'pause'].forEach((i) => $(i).classList.add('hidden'));
  $('game').classList.remove('hidden'); $('hud').classList.remove('hidden');
  setT('goal', mode === 'daily' ? 'Цель ' + dailyTarget() : ''); setBig('');
  if (!game) {
    window.pendingMode = mode;
    game = new Phaser.Game({
      type: Phaser.AUTO, parent: 'game', backgroundColor: '#587a4b',
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      scene: RaceScene, fps: { target: 60 },
    });
  } else {
    game.loop.wake(); game.scale.refresh(); window.raceScene.begin(mode);
  }
}
function leaveRace() {
  ['hud', 'pause', 'result', 'game'].forEach((i) => $(i).classList.add('hidden'));
  $('menu').classList.remove('hidden'); money();
  if (window.raceScene) window.raceScene.st = 'idle';
  if (game) game.loop.sleep();
}
$('pauseBtn').onclick = () => { const s = window.raceScene; if (s && s.st === 'run') { s.st = 'pause'; $('pause').classList.remove('hidden'); } };
$('resume').onclick = () => { $('pause').classList.add('hidden'); window.raceScene.st = 'run'; };
$('endRun').onclick = () => { $('pause').classList.add('hidden'); window.raceScene.st = 'run'; window.raceScene.finish(); };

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
  $('again').onclick = () => startRace(r.mode); $('tomenu').onclick = leaveRace;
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
  <canvas id="prev" width="260" height="130"></canvas>
  <div class="card">${bar('Разгон', st.accel, 900)}${bar('Скорость', st.vmax, 900)}${bar('Сцепление', st.grip, 20)}${bar('Руление', st.steer, 3.2)}</div>
  ${own ? (S.active === d.id ? '<div class="tag">Активная машина</div>' : '<button class="btn main" data-act="use">Выбрать</button>')
        : `<button class="btn main" data-act="buy">Купить · 💵 ${fmt(d.price)}</button>`}
  ${own ? `<h4>Цвет кузова</h4><div class="sw">${S.paints.map((p) => `<i data-act="paint" data-v="${p}" style="background:${p}" class="${p === c.color ? 'sel' : ''}"></i>`).join('')}</div>
  <h4>Диски</h4><div class="sw">${S.rims.map((p) => `<i data-act="rims" data-v="${p}" style="background:${p}" class="${p === c.rims ? 'sel' : ''}"></i>`).join('')}</div>
  <h4>Улучшения</h4><div class="card">${UPS.map((n, i) => `<div class="up"><div>${n}<div class="pips">${[0, 1, 2, 3, 4].map((k) => `<i class="${k < c.up[i] ? 'on' : ''}"></i>`).join('')}</div></div>
    ${c.up[i] < 5 ? `<button data-act="up" data-v="${i}">💵 ${fmt(upCost(c.up[i]))}</button>` : '<b>MAX</b>'}</div>`).join('')}</div>` : ''}`;
  const g = $('prev').getContext('2d'); g.clearRect(0, 0, 260, 130); g.save(); g.translate(30, 17); drawCar(g, 200, 96, c.color, c.rims, d.kind); g.restore();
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
    $('pbody').innerHTML = `<div class="card">${r.top.length ? r.top.map((p, i) => `<div class="row ${p.id == me.id ? 'me' : ''}"><span>${i + 1}. ${p.name.replace(/</g, '&lt;')}</span><b>${fmt(p.best)}</b></div>`).join('') : 'Пока пусто. Сыграй «Заезд на рекорд»!'}</div>`;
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
    S.cash -= d.price; S.owned.push(d.id); S.cars[d.id] = { color: S.paints[0], rims: S.rims[0], up: [0, 0, 0, 0] }; toast('Куплено: ' + d.name);
  } else if (a === 'use') S.active = d.id;
  else if (a === 'paint') c.color = v;
  else if (a === 'rims') c.rims = v;
  else if (a === 'up') {
    const i = +v, cost = upCost(c.up[i]);
    if (c.up[i] >= 5) return; if (S.cash < cost) return toast('Не хватает Cash'); S.cash -= cost; c.up[i]++;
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