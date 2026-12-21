const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');

const app = express();
app.use(express.json({ limit: '200kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const BOT_TOKEN = process.env.BOT_TOKEN || '';
const WEB_URL = process.env.WEB_URL || process.env.RENDER_EXTERNAL_URL || '';
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === 'off' ? false : { rejectUnauthorized: false },
    })
  : null;
const mem = new Map();

// ---------- проверка подписи Telegram ----------
function verify(initData) {
  if (!BOT_TOKEN) return { user: { id: 1, first_name: 'Dev' }, sp: '' };
  if (!initData) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  p.delete('hash');
  const str = [...p.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const h = crypto.createHmac('sha256', secret).update(str).digest('hex');
  if (h !== hash) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date')) > 86400 * 7) return null;
  try { return { user: JSON.parse(p.get('user')), sp: p.get('start_param') || '' }; }
  catch { return null; }
}
function auth(req, res, next) {
  const v = verify(req.get('x-init-data') || '');
  if (!v) return res.status(401).json({ error: 'auth' });
  req.user = v.user; req.sp = v.sp; next();
}

// ---------- хранилище ----------
async function init() {
  if (!pool) return console.log('DATABASE_URL не задан: данные в памяти');
  await pool.query(`CREATE TABLE IF NOT EXISTS dk_players(
    id BIGINT PRIMARY KEY, name TEXT, data JSONB, best INT DEFAULT 0,
    refs INT DEFAULT 0, ref_by BIGINT,
    created TIMESTAMPTZ DEFAULT now(), updated TIMESTAMPTZ DEFAULT now())`);
}
async function getP(id) {
  if (!pool) return mem.get(id) || null;
  return (await pool.query('SELECT * FROM dk_players WHERE id=$1', [id])).rows[0] || null;
}
async function putP(id, name, data, refBy) {
  const best = (data && data.best && data.best.record) | 0;
  if (!pool) {
    const o = mem.get(id) || { id, refs: 0, ref_by: refBy || null };
    Object.assign(o, { name, data, best }); mem.set(id, o); return;
  }
  await pool.query(
    `INSERT INTO dk_players(id,name,data,best,ref_by) VALUES($1,$2,$3,$4,$5)
     ON CONFLICT(id) DO UPDATE SET name=$2, data=$3, best=$4, updated=now()`,
    [id, name, data, best, refBy || null]);
}
async function addRef(id) {
  if (!pool) { const o = mem.get(id); if (o) o.refs = (o.refs | 0) + 1; return; }
  await pool.query('UPDATE dk_players SET refs=refs+1 WHERE id=$1', [id]);
}
const nameOf = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 40) || 'Гонщик';

// ---------- API ----------
app.get('/api/load', auth, async (req, res) => {
  try {
    const id = req.user.id;
    let p = await getP(id);
    if (!p) {
      const ref = Number((req.sp || '').replace('ref', '')) || 0;
      const valid = ref > 0 && ref !== id && (await getP(ref));
      await putP(id, nameOf(req.user), null, valid ? ref : null);
      if (valid) await addRef(ref);
      p = await getP(id);
    }
    res.json({ data: p.data, refs: p.refs | 0, id, link: process.env.APP_LINK || '' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'db' }); }
});

app.post('/api/save', auth, async (req, res) => {
  try {
    const data = req.body && req.body.data;
    if (!data || typeof data !== 'object') return res.status(400).json({ error: 'bad' });
    await putP(req.user.id, nameOf(req.user), data, null);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'db' }); }
});

app.get('/api/top', auth, async (req, res) => {
  try {
    if (!pool) {
      const rows = [...mem.values()].filter((o) => o.best > 0)
        .sort((a, b) => b.best - a.best).slice(0, 20).map((o) => ({ id: o.id, name: o.name, best: o.best }));
      return res.json({ top: rows });
    }
    const r = await pool.query('SELECT id,name,best FROM dk_players WHERE best>0 ORDER BY best DESC LIMIT 20');
    res.json({ top: r.rows });
  } catch (e) { console.error(e); res.status(500).json({ error: 'db' }); }
});

// ---------- Telegram-бот: кнопка «Играть» ----------
const tgApi = (method, body) =>
  fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json()).catch((e) => console.error(method, e));

const HOOK = '/tg/' + crypto.createHash('sha256').update(BOT_TOKEN || 'x').digest('hex').slice(0, 24);

app.post(HOOK, (req, res) => {
  res.sendStatus(200);
  const m = req.body && req.body.message;
  if (!m || !m.text) return;
  if (m.text.startsWith('/start') || m.text.startsWith('/play')) {
    tgApi('sendMessage', {
      chat_id: m.chat.id,
      text: 'DRIFT KING. Жми «Играть» и докажи, кто тут король дрифта!',
      reply_markup: { inline_keyboard: [[{ text: 'Играть', web_app: { url: WEB_URL } }]] },
    });
  }
});

async function setupBot() {
  if (!BOT_TOKEN || !WEB_URL) return console.log('Бот не настроен: нужны BOT_TOKEN и адрес сервиса');
  console.log('setWebhook:', JSON.stringify(await tgApi('setWebhook', { url: WEB_URL + HOOK })));
  await tgApi('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: WEB_URL } } });
  await tgApi('setMyCommands', { commands: [{ command: 'play', description: 'Играть в DRIFT KING' }] });
}

// ---------- запуск ----------
const PORT = process.env.PORT || 3000;
init().then(() => app.listen(PORT, '0.0.0.0', () => {
  console.log('DRIFT KING on :' + PORT);
  setupBot();
}));