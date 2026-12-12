import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import Turn from 'node-turn';
import { config } from './config.js';
import { db, one, all, run, tx, now, nextId, balance } from './db.js';
import * as telebirr from './telebirr.js';
import { checkCall, ffmpegAvailable } from './qc.js';
import { TOPIC_NAMES, PERSONALITIES, STYLES, CONSENT_LANGUAGES, topicsOf, matchScore, callTopics } from './topics.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);

/* ---------------- helpers ---------------- */
const uid = () => crypto.randomUUID();
const hashPin = (pin, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex');
const checkPin = (pin, stored) => { const [salt] = stored.split(':'); return crypto.timingSafeEqual(Buffer.from(hashPin(pin, salt)), Buffer.from(stored)); };
const r2 = n => Math.round(n * 100) / 100;
const rate = lang => config.payRates[lang] ?? 450;
const estimate = (lang, sec) => r2(rate(lang) * sec / 3600 / 2);
const publicUser = u => u && ({ id: u.id, name: u.name, first: u.name.split(' ')[0], username: u.username, phone: u.phone, language: u.language, dialect: u.dialect, region: u.region, ageRange: u.age_range, gender: u.gender,
  about: u.about || '', personality: u.personality || '', style: u.style || '', topics: topicsOf(u), consentVersion: u.consent_version, consentLanguage: u.consent_language || 'English' });
// what a matched speaker sees about the other person (never phone number or full name)
const peerCard = u => ({ first: u.name.split(' ')[0], username: u.username, language: u.language, dialect: u.dialect, region: u.region, ageRange: u.age_range, about: u.about || '', personality: u.personality || '', style: u.style || '', topics: topicsOf(u) });
function cleanProfile(b, partial) {
  const out = {};
  if (b.about !== undefined) out.about = String(b.about || '').trim().slice(0, 400);
  if (b.personality !== undefined) { if (b.personality && !PERSONALITIES.includes(b.personality)) throw new HttpError(400, 'Unknown personality'); out.personality = b.personality || ''; }
  if (b.style !== undefined) { if (b.style && !STYLES.includes(b.style)) throw new HttpError(400, 'Unknown conversation style'); out.style = b.style || ''; }
  if (b.topics !== undefined || !partial) {
    const t = Array.isArray(b.topics) ? [...new Set(b.topics)].filter(x => TOPIC_NAMES.includes(x)) : [];
    if (t.length < 2) throw new HttpError(400, 'Choose at least 2 topics you like to talk about');
    out.topics = JSON.stringify(t.slice(0, 8));
  }
  return out;
}
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const h = fn => async (req, res) => { try { await fn(req, res); } catch (e) { res.status(e.code || 500).json({ error: e.message || String(e) }); if (!e.code) console.error(e); } };

app.use((req, res, next) => {
  res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Duration, X-Device, X-Admin-Pin', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS' });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '1mb' }));

function auth(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const u = t && one(`SELECT * FROM users WHERE token=?`, t);
  if (!u) throw new HttpError(401, 'Please sign in again');
  return u;
}
function admin(req) {
  if ((req.headers['x-admin-pin'] || req.query.pin) !== config.adminPin) throw new HttpError(401, 'Wrong admin PIN');
}

/* ---------------- accounts ---------------- */
app.get('/api/health', h(async (req, res) => res.json({ ok: true, name: 'Dimts server', minCallSec: config.minCallSec, minWithdrawEtb: config.minWithdrawEtb, languages: config.languages, consentFormVersion: config.consentFormVersion,
  consentLanguages: CONSENT_LANGUAGES, topics: TOPIC_NAMES, personalities: PERSONALITIES, styles: STYLES, telebirr: telebirr.describe().mode, relay: iceMode() })));

app.post('/api/register', h(async (req, res) => {
  const b = req.body || {};
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!/^(09|07)\d{8}$/.test(phone)) throw new HttpError(400, 'Enter a 10-digit Ethiopian mobile number, e.g. 0911234567');
  if (!String(b.name || '').trim()) throw new HttpError(400, 'Enter your name');
  const username = String(b.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, 'Username: 3–20 letters, numbers or _');
  if (!/^\d{4,6}$/.test(String(b.pin || ''))) throw new HttpError(400, 'PIN must be 4–6 digits');
  if (!config.languages.includes(b.language)) throw new HttpError(400, 'Choose your language');
  if (b.consentVersion !== config.consentFormVersion || !b.ageConfirmed) throw new HttpError(400, 'Please accept the consent form');
  const prof = cleanProfile(b, false);
  const consentLanguage = CONSENT_LANGUAGES.includes(b.consentLanguage) ? b.consentLanguage : 'English';
  if (one(`SELECT 1 FROM users WHERE phone=?`, phone)) throw new HttpError(409, 'This phone number already has an account. Sign in instead.');
  if (one(`SELECT 1 FROM users WHERE username=?`, username)) throw new HttpError(409, 'That username is taken');
  const u = { id: uid(), token: crypto.randomBytes(24).toString('hex') };
  run(`INSERT INTO users(id,phone,name,username,pin_hash,token,language,dialect,region,age_range,gender,consent_version,consent_at,created_at,about,personality,style,topics,consent_language) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.id, phone, String(b.name).trim(), username, hashPin(b.pin), u.token, b.language, b.dialect || '', b.region || '', b.ageRange || '', b.gender || '', b.consentVersion, now(), now(),
    prof.about || '', prof.personality || '', prof.style || '', prof.topics, consentLanguage);
  res.json({ token: u.token, user: publicUser(one(`SELECT * FROM users WHERE id=?`, u.id)) });
}));

app.post('/api/login', h(async (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '');
  const u = one(`SELECT * FROM users WHERE phone=?`, phone);
  if (!u || !checkPin(req.body?.pin || '', u.pin_hash)) throw new HttpError(401, 'Phone number or PIN is wrong');
  const token = crypto.randomBytes(24).toString('hex');
  run(`UPDATE users SET token=? WHERE id=?`, token, u.id);
  res.json({ token, user: publicUser({ ...u, token }) });
}));

app.get('/api/me', h(async (req, res) => { const u = auth(req); res.json({ user: publicUser(u), wallet: wallet(u.id) }); }));
app.put('/api/me', h(async (req, res) => {
  const u = auth(req), b = req.body || {};
  if (b.language && !config.languages.includes(b.language)) throw new HttpError(400, 'Unknown language');
  const prof = cleanProfile(b, true);
  run(`UPDATE users SET language=COALESCE(?,language), dialect=COALESCE(?,dialect), region=COALESCE(?,region), age_range=COALESCE(?,age_range), gender=COALESCE(?,gender),
       about=COALESCE(?,about), personality=COALESCE(?,personality), style=COALESCE(?,style), topics=COALESCE(?,topics) WHERE id=?`,
    b.language ?? null, b.dialect ?? null, b.region ?? null, b.ageRange ?? null, b.gender ?? null, prof.about ?? null, prof.personality ?? null, prof.style ?? null, prof.topics ?? null, u.id);
  res.json({ user: publicUser(one(`SELECT * FROM users WHERE id=?`, u.id)) });
}));

app.get('/api/demand', h(async (req, res) => {
  auth(req);
  const hrs = Object.fromEntries(all(`SELECT language, SUM(duration_sec)/3600.0 AS h FROM calls WHERE status IN ('in_dataset','licensed') GROUP BY language`).map(r => [r.language, r2(r.h)]));
  const waiting = Object.fromEntries(config.languages.map(l => [l, (queue.get(l) || []).length]));
  res.json({ languages: config.languages.map(l => ({ language: l, ratePerHour: rate(l), datasetHours: hrs[l] || 0, waiting: waiting[l] })), online: sockets.size });
}));

/* ---------------- calls, consent, uploads ---------------- */
function callView(c, me) {
  const other = one(`SELECT * FROM users WHERE id=?`, c.a_user === me ? c.b_user : c.a_user);
  const mine = one(`SELECT decision FROM consent_records WHERE call_id=? AND user_id=? ORDER BY at DESC`, c.id, me);
  const rec = one(`SELECT bytes FROM recordings WHERE call_id=? AND user_id=?`, c.id, me);
  const earned = one(`SELECT SUM(amount) AS a FROM ledger WHERE user_id=? AND kind='call_earning' AND ref=?`, me, c.id)?.a || 0;
  return { id: c.id, language: c.language, mode: c.mode, peer: other ? peerCard(other) : null, startedAt: c.started_at, durationSec: c.duration_sec, status: c.status, endReason: c.end_reason,
    myDecision: mine?.decision || null, uploaded: !!rec, topics: c.topics_json ? JSON.parse(c.topics_json).topics : [], estimate: estimate(c.language, c.duration_sec), earned: r2(earned), qc: c.qc_json ? JSON.parse(c.qc_json) : null };
}
app.get('/api/calls', h(async (req, res) => {
  const u = auth(req);
  res.json({ calls: all(`SELECT * FROM calls WHERE (a_user=? OR b_user=?) AND status NOT IN ('cancelled') ORDER BY created_at DESC LIMIT 100`, u.id, u.id).map(c => callView(c, u.id)) });
}));

app.post('/api/calls/:id/decision', h(async (req, res) => {
  const u = auth(req), c = one(`SELECT * FROM calls WHERE id=?`, req.params.id);
  if (!c || (c.a_user !== u.id && c.b_user !== u.id)) throw new HttpError(404, 'Call not found');
  const decision = req.body?.decision;
  if (!['approved', 'declined'].includes(decision)) throw new HttpError(400, 'decision must be approved or declined');
  if (c.status !== 'awaiting') throw new HttpError(409, `This call is ${c.status.replace('_', ' ')}; it can no longer be decided`);
  if (one(`SELECT 1 FROM consent_records WHERE call_id=? AND user_id=?`, c.id, u.id)) throw new HttpError(409, 'You already decided on this call');
  const other = c.a_user === u.id ? c.b_user : c.a_user;
  const status = tx(() => {
    run(`INSERT INTO consent_records(id,call_id,user_id,decision,at,form_version,screen_version,device,consent_language) VALUES(?,?,?,?,?,?,?,?,?)`,
      nextId('CR'), c.id, u.id, decision, now(), u.consent_version, config.approvalScreenVersion, String(req.body?.device || req.headers['x-device'] || '').slice(0, 120), u.consent_language || 'English');
    if (decision === 'declined') { run(`UPDATE calls SET status='declined' WHERE id=?`, c.id); return 'deleted'; }
    if (one(`SELECT 1 FROM consent_records WHERE call_id=? AND user_id=? AND decision='approved'`, c.id, other)) { run(`UPDATE calls SET status='uploading' WHERE id=?`, c.id); return 'upload'; }
    return 'waiting';
  });
  if (status === 'deleted') [u.id, other].forEach(x => send(x, { t: 'call-status', callId: c.id, status: 'deleted', by: x === u.id ? 'you' : 'peer' }));
  else if (status === 'upload') [u.id, other].forEach(x => send(x, { t: 'call-status', callId: c.id, status: 'upload' }));
  else send(other, { t: 'decision', callId: c.id, decision });
  res.json({ status });
}));

// connection report from a phone during or after a call (for troubleshooting audio)
app.post('/api/calls/:id/diag', h(async (req, res) => {
  const u = auth(req), c = one(`SELECT * FROM calls WHERE id=?`, req.params.id);
  if (!c || (c.a_user !== u.id && c.b_user !== u.id)) throw new HttpError(404, 'Call not found');
  const d = req.body || {}, json = JSON.stringify(d).slice(0, 4000);
  run(`INSERT INTO call_diag(call_id,user_id,stage,json,at) VALUES(?,?,?,?,?)`, c.id, u.id, String(d.stage || '').slice(0, 40), json, now());
  console.log(`[diag] ${c.id} ${u.username} ${d.stage}: conn=${d.conn} ice=${d.ice} path=${d.path || '-'} relays=${d.iceServers ?? '-'} mdns=${d.mdns ?? '-'} sent=${d.sentBytes ?? '-'}B recv=${d.recvBytes ?? '-'}B hear=${d.remoteLevel ?? '-'} local=${d.localTypes || '-'} remote=${d.remoteTypes || '-'}${d.playError ? ' playError=' + d.playError : ''}${d.sigError ? ' sigError=' + d.sigError : ''}`);
  res.json({ ok: true });
}));

app.post('/api/calls/:id/upload', express.raw({ type: () => true, limit: '300mb' }), h(async (req, res) => {
  const u = auth(req), c = one(`SELECT * FROM calls WHERE id=?`, req.params.id);
  if (!c || (c.a_user !== u.id && c.b_user !== u.id)) throw new HttpError(404, 'Call not found');
  if (c.status !== 'uploading') throw new HttpError(409, c.status === 'declined' ? 'This call was declined and must not be uploaded' : `Upload not open (call is ${c.status})`);
  if (!req.body?.length) throw new HttpError(400, 'Empty recording');
  const mime = String(req.headers['content-type'] || 'audio/webm').split(';')[0];
  const ext = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav' }[mime] || 'bin';
  const dir = path.join(config.dataDir, 'recordings', c.id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${u.username}.${ext}`);
  fs.writeFileSync(file, req.body);
  run(`INSERT INTO recordings(id,call_id,user_id,path,mime,bytes,client_duration_sec,uploaded_at) VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(call_id,user_id) DO UPDATE SET path=excluded.path, mime=excluded.mime, bytes=excluded.bytes, client_duration_sec=excluded.client_duration_sec, uploaded_at=excluded.uploaded_at`,
    uid(), c.id, u.id, file, mime, req.body.length, Number(req.headers['x-duration']) || null, now());
  const recs = all(`SELECT * FROM recordings WHERE call_id=?`, c.id);
  res.json({ ok: true, bytes: req.body.length, both: recs.length === 2 });
  if (recs.length === 2) runQc(c.id);
}));

async function runQc(callId) {
  run(`UPDATE calls SET status='in_review' WHERE id=?`, callId);
  const c = one(`SELECT * FROM calls WHERE id=?`, callId);
  [c.a_user, c.b_user].forEach(x => send(x, { t: 'call-status', callId, status: 'in_review' }));
  const recs = all(`SELECT * FROM recordings WHERE call_id=?`, callId).map(r => ({ ...r, name: nameOf(r.user_id).split(' ')[0] }));
  const qc = await checkCall(recs, c.duration_sec);
  for (const t of qc.tracks) if (t.ok) run(`UPDATE recordings SET wav_path=?, qc_json=? WHERE call_id=? AND user_id=?`, path.join(path.dirname(recs[0].path), t.wav), JSON.stringify(t), callId, t.user_id);
  const status = qc.pass ? 'in_dataset' : 'rejected';
  run(`UPDATE calls SET status=?, qc_json=? WHERE id=?`, status, JSON.stringify(qc), callId);
  [c.a_user, c.b_user].forEach(x => send(x, { t: 'call-status', callId, status }));
}

/* ---------------- call audio routes: STUN / TURN for calls over the internet ---------------- */
function iceMode() { const I = config.ice; return (I.cfTurnKeyId && I.cfTurnApiToken ? 'cloudflare-turn' : I.turnUrls.length ? 'turn' : 'stun-only') + (lanTurn ? ' + laptop relay' : ''); }
// relay on the laptop itself (TURN over UDP), used on the local network
let lanTurn = null, lanTurnInfo = { running: false, reason: 'off (LAN_TURN=0)' };
const lanIPv4 = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
const lanTurnCred = { username: 'dimts', credential: crypto.randomBytes(12).toString('hex') };
function startLanTurn() {
  if (!config.ice.lanTurn) return;
  // listen on the laptop's IPv4 network addresses only (binding every IPv6/virtual adapter can fail on Windows)
  const ips = [...new Set([...lanIPv4(), '127.0.0.1', ...(config.ice.lanTurnAddress ? [config.ice.lanTurnAddress] : [])])];
  try {
    lanTurn = new Turn({ listeningPort: config.ice.lanTurnPort, listeningIps: ips, authMech: 'long-term', realm: 'dimts', credentials: { [lanTurnCred.username]: lanTurnCred.credential }, debugLevel: 'OFF', log: () => {} });
    lanTurn.start();
    lanTurnInfo = { running: true, port: config.ice.lanTurnPort, addresses: ips.filter(i => i !== '127.0.0.1') };
  } catch (e) { console.warn('Laptop relay not started:', e.message); lanTurn = null; lanTurnInfo = { running: false, reason: e.message }; }
}
app.get('/api/ice', h(async (req, res) => {
  auth(req);
  const I = config.ice, servers = [];
  if (I.stun.length) servers.push({ urls: I.stun });
  if (I.cfTurnKeyId && I.cfTurnApiToken) {
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${I.cfTurnKeyId}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { Authorization: `Bearer ${I.cfTurnApiToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 4 * 3600 }) });
      const j = await r.json();
      if (Array.isArray(j.iceServers)) servers.push(...j.iceServers); else console.warn('Cloudflare TURN:', JSON.stringify(j).slice(0, 200));
    } catch (e) { console.warn('Cloudflare TURN unreachable:', e.message); }
  } else if (I.turnUrls.length) servers.push({ urls: I.turnUrls, username: I.turnUsername, credential: I.turnCredential });
  // the address this phone used to reach us is the one it can reach the laptop relay on
  const local = String(req.socket.localAddress || '').replace(/^::ffff:/, '');
  // phones that came through a tunnel arrive on 127.0.0.1; offer the first network address then (useful if they are on the laptop's Wi-Fi)
  const relayHost = config.ice.lanTurnAddress || (local && !/^(127\.|::1$)/.test(local) ? local : (lanIPv4()[0] || ''));
  if (lanTurn && relayHost) servers.push({ urls: [`turn:${relayHost}:${config.ice.lanTurnPort}?transport=udp`], ...lanTurnCred });
  res.json({ iceServers: servers, mode: iceMode() });
}));

/* ---------------- wallet and telebirr ---------------- */
function wallet(userId) {
  const pend = all(`SELECT language, duration_sec FROM calls WHERE (a_user=? OR b_user=?) AND status IN ('uploading','in_review','in_dataset')`, userId, userId)
    .reduce((a, c) => a + estimate(c.language, c.duration_sec), 0);
  return { available: balance(userId), pending: r2(pend), minWithdraw: config.minWithdrawEtb };
}
app.get('/api/wallet', h(async (req, res) => {
  const u = auth(req);
  res.json({ ...wallet(u.id), ledger: all(`SELECT amount, kind, ref, note, at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 50`, u.id),
    withdrawals: all(`SELECT id, amount, phone, status, provider, provider_ref, error, created_at FROM withdrawals WHERE user_id=? ORDER BY created_at DESC LIMIT 20`, u.id) });
}));
app.post('/api/wallet/withdraw', h(async (req, res) => {
  const u = auth(req), amount = r2(Number(req.body?.amount));
  if (!(amount > 0)) throw new HttpError(400, 'Enter an amount');
  if (amount < config.minWithdrawEtb) throw new HttpError(400, `Minimum withdrawal is ETB ${config.minWithdrawEtb}`);
  const id = tx(() => {
    if (amount > balance(u.id) + 0.001) throw new HttpError(400, 'Amount is more than your available balance');
    if (one(`SELECT 1 FROM withdrawals WHERE user_id=? AND status='pending'`, u.id)) throw new HttpError(409, 'A withdrawal is already in progress');
    const id = nextId('WD');
    run(`INSERT INTO withdrawals(id,user_id,amount,phone,status,provider,created_at,updated_at) VALUES(?,?,?,?, 'pending', ?, ?, ?)`, id, u.id, amount, u.phone, telebirr.describe().mode, now(), now());
    run(`INSERT INTO ledger(user_id,amount,kind,ref,note,at) VALUES(?,?,?,?,?,?)`, u.id, -amount, 'withdrawal', id, 'To telebirr ' + u.phone, now());
    return id;
  });
  res.json({ id, status: 'pending' });
  const r = await telebirr.payout({ withdrawalId: id, phone: u.phone, amount, title: 'Dimts earnings' });
  settleWithdrawal(id, r.status, r.ref, r.error);
}));
function settleWithdrawal(id, status, ref, error) {
  const w = one(`SELECT * FROM withdrawals WHERE id=?`, id);
  if (!w || w.status !== 'pending' || status === 'pending') { if (w && ref) run(`UPDATE withdrawals SET provider_ref=? WHERE id=?`, ref, id); return; }
  tx(() => {
    run(`UPDATE withdrawals SET status=?, provider_ref=?, error=?, updated_at=? WHERE id=?`, status, ref || null, error || null, now(), id);
    if (status === 'failed') run(`INSERT INTO ledger(user_id,amount,kind,ref,note,at) VALUES(?,?,?,?,?,?)`, w.user_id, w.amount, 'withdrawal_reversal', id, 'Returned: ' + (error || 'failed'), now());
  });
  send(w.user_id, { t: 'wallet', withdrawalId: id, status });
}
app.post('/api/telebirr/notify', h(async (req, res) => {
  const n = telebirr.parseNotify(req.body || {});
  if (!n.ok) throw new HttpError(400, 'Invalid signature');
  const s = n.status === 'Completed' || n.status === 'SUCCESS' ? 'completed' : n.status === 'Failed' ? 'failed' : 'pending';
  settleWithdrawal(n.orderId, s, n.ref, s === 'failed' ? 'telebirr reported failure' : null);
  res.json({ code: 0, msg: 'success' });
}));

/* ---------------- admin console ---------------- */
const nameOf = id => one(`SELECT name FROM users WHERE id=?`, id)?.name || '?';
app.get('/api/admin/overview', h(async (req, res) => {
  admin(req);
  const calls = all(`SELECT * FROM calls ORDER BY created_at DESC LIMIT 150`).map(c => ({ ...c, topics: c.topics_json ? JSON.parse(c.topics_json).topics : [], a_name: nameOf(c.a_user), b_name: nameOf(c.b_user), qc: c.qc_json ? JSON.parse(c.qc_json) : null,
    recordings: all(`SELECT id, user_id, mime, bytes, wav_path IS NOT NULL AS has_wav FROM recordings WHERE call_id=?`, c.id).map(r => ({ ...r, speaker: nameOf(r.user_id) })),
    diag: all(`SELECT user_id, stage, json, at FROM call_diag WHERE call_id=? ORDER BY id`, c.id).map(d => ({ ...JSON.parse(d.json), who: nameOf(d.user_id).split(' ')[0], stage: d.stage, at: d.at })) }));
  res.json({
    telebirr: telebirr.describe(), ffmpeg: await ffmpegAvailable(), minCallSec: config.minCallSec, relay: { ...lanTurnInfo, mode: iceMode() },
    online: [...sockets.keys()].map(id => ({ id, name: nameOf(id), queued: [...queue.entries()].find(([, v]) => v.includes(id))?.[0] || null })),
    users: all(`SELECT id, name, username, phone, language, dialect, region, age_range, gender, about, personality, style, topics, consent_version, consent_language, created_at FROM users ORDER BY created_at DESC`).map(u => ({ ...u, topics: topicsOf(u), balance: balance(u.id) })),
    calls,
    consent: all(`SELECT cr.*, u.name, u.username FROM consent_records cr JOIN users u ON u.id=cr.user_id ORDER BY cr.at DESC LIMIT 200`),
    hours: all(`SELECT language, status, COUNT(*) AS calls, SUM(duration_sec)/3600.0 AS hours FROM calls WHERE status IN ('in_dataset','licensed') GROUP BY language, status`),
    licenses: all(`SELECT * FROM licenses ORDER BY created_at DESC`),
    withdrawals: all(`SELECT w.*, u.name FROM withdrawals w JOIN users u ON u.id=w.user_id ORDER BY w.created_at DESC LIMIT 100`),
    payRates: config.payRates
  });
}));
app.get('/api/admin/recordings/:id/audio', h(async (req, res) => {
  admin(req);
  const r = one(`SELECT * FROM recordings WHERE id=?`, req.params.id);
  if (!r) throw new HttpError(404, 'Not found');
  const f = req.query.wav && r.wav_path ? r.wav_path : r.path;
  res.type(req.query.wav && r.wav_path ? 'audio/wav' : r.mime).sendFile(f);
}));
app.post('/api/admin/licenses', h(async (req, res) => {
  admin(req);
  const b = req.body || {}, language = b.language;
  if (!config.languages.includes(language)) throw new HttpError(400, 'Choose a language');
  const ratePerHour = Number(b.ratePerHour) || rate(language), maxHours = Number(b.maxHours) || Infinity;
  const pool = all(`SELECT * FROM calls WHERE status='in_dataset' AND language=? ORDER BY created_at`, language);
  const pick = []; let secs = 0;
  for (const c of pool) { if ((secs + c.duration_sec) / 3600 > maxHours && pick.length) break; pick.push(c); secs += c.duration_sec; }
  if (!pick.length) throw new HttpError(400, `No ${language} calls are waiting for a buyer`);
  const id = nextId('LIC'); let paid = 0;
  tx(() => {
    for (const c of pick) {
      const each = r2(ratePerHour * c.duration_sec / 3600 / 2);
      for (const who of [c.a_user, c.b_user]) run(`INSERT INTO ledger(user_id,amount,kind,ref,note,at) VALUES(?,?,?,?,?,?)`, who, each, 'call_earning', c.id, `${language} call licensed (${id})`, now());
      paid += each * 2;
      run(`UPDATE calls SET status='licensed', license_id=? WHERE id=?`, id, c.id);
    }
    run(`INSERT INTO licenses(id,buyer,language,exclusive,rate_per_hour,call_count,hours,speakers_paid,created_at) VALUES(?,?,?,?,?,?,?,?,?)`,
      id, String(b.buyer || 'Test buyer').slice(0, 80), language, b.exclusive ? 1 : 0, ratePerHour, pick.length, r2(secs / 3600), r2(paid), now());
  });
  for (const c of pick) [c.a_user, c.b_user].forEach(x => send(x, { t: 'call-status', callId: c.id, status: 'licensed', amount: r2(ratePerHour * c.duration_sec / 3600 / 2) }));
  res.json({ id, calls: pick.length, hours: r2(secs / 3600), speakersPaid: r2(paid) });
}));

app.use('/admin', express.static(path.join(here, '..', 'public'), { index: 'admin.html' }));
const appDir = path.resolve(here, '..', '..', 'app', 'www');
if (fs.existsSync(appDir)) app.use('/app', express.static(appDir)); // browser copy of the mobile app, for testing on localhost
app.get('/', (req, res) => res.redirect('/admin'));

/* ---------------- realtime: presence, matchmaking, call signaling ---------------- */
const sockets = new Map();   // userId -> ws
const queue = new Map();     // language -> [userId]
const live = new Map();      // callId -> { id, a, b, accepted:Set, media:Set, startedMs, timers }

function send(userId, msg) { const ws = sockets.get(userId); if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function unqueue(userId) { for (const [l, arr] of queue) queue.set(l, arr.filter(x => x !== userId)); }
function busy(userId) { for (const c of live.values()) if (c.a === userId || c.b === userId) return c; return null; }

function createCall(a, b, language, mode, topics) {
  const id = nextId('CALL');
  run(`INSERT INTO calls(id,a_user,b_user,language,mode,created_at,status,topics_json) VALUES(?,?,?,?,?,?,?,?)`, id, a, b, language, mode, now(), mode === 'match' ? 'matching' : 'ringing', JSON.stringify(topics));
  const c = { id, a, b, language, mode, topics, accepted: new Set(mode === 'direct' ? [a] : []), media: new Set(), startedMs: 0, timers: [] };
  live.set(id, c);
  c.timers.push(setTimeout(() => { if (!c.connected) cancel(c, mode === 'match' ? 'not_accepted' : 'no_answer'); }, config.matchAcceptSec * 1000));
  return c;
}
function cancel(c, reason) {
  c.timers.forEach(clearTimeout); live.delete(c.id);
  run(`UPDATE calls SET status='cancelled', end_reason=? WHERE id=?`, reason, c.id);
  [c.a, c.b].forEach(x => send(x, { t: 'cancelled', callId: c.id, reason }));
}
function connect(c) {
  c.connected = true; c.timers.forEach(clearTimeout); c.timers = [];
  run(`UPDATE calls SET status='live' WHERE id=?`, c.id);
  send(c.a, { t: 'connect', callId: c.id, initiator: true });
  send(c.b, { t: 'connect', callId: c.id, initiator: false });
  // if audio never connects, give up after 25 s
  c.timers.push(setTimeout(() => { if (!c.startedMs) endCall(c, 'no_media'); }, 25000));
}
function endCall(c, reason) {
  if (!live.has(c.id)) return;
  c.timers.forEach(clearTimeout); live.delete(c.id);
  const dur = c.startedMs ? (Date.now() - c.startedMs) / 1000 : 0;
  let status = 'awaiting';
  if (!c.startedMs) status = 'cancelled'; else if (dur < config.minCallSec) status = 'too_short';
  run(`UPDATE calls SET ended_at=?, duration_sec=?, status=?, end_reason=? WHERE id=?`, now(), r2(dur), status, reason, c.id);
  [c.a, c.b].forEach(x => send(x, { t: 'ended', callId: c.id, durationSec: r2(dur), reason, needsApproval: status === 'awaiting', status, estimate: estimate(c.language, dur), minCallSec: config.minCallSec }));
}

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  const token = new URL(req.url, 'http://x').searchParams.get('token');
  const u = token && one(`SELECT * FROM users WHERE token=?`, token);
  if (!u) { ws.close(4001, 'auth'); return; }
  const old = sockets.get(u.id); if (old && old !== ws) old.close(4002, 'replaced');
  sockets.set(u.id, ws);
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.send(JSON.stringify({ t: 'hello', user: publicUser(u), online: sockets.size }));

  ws.on('message', (raw, isBinary) => {
    // call audio sent through the server (fallback when the phones cannot connect directly): pass it to the other phone
    if (isBinary) {
      const c = busy(u.id);
      if (c && c.wsAudio) { const peer = sockets.get(c.a === u.id ? c.b : c.a); if (peer && peer.readyState === 1 && peer.bufferedAmount < 256e3) peer.send(raw, { binary: true }); }
      return;
    }
    let m; try { m = JSON.parse(raw); } catch { return; }
    const c = m.callId && live.get(m.callId);
    const party = c && (c.a === u.id || c.b === u.id);
    switch (m.t) {
      case 'queue': {
        const lang = config.languages.includes(m.language) ? m.language : u.language;
        if (busy(u.id)) return;
        unqueue(u.id);
        const arr = queue.get(lang) || [];
        // best partner among the people waiting: shared topics, complementary styles, someone new
        const recent = new Set(all(`SELECT CASE WHEN a_user=? THEN b_user ELSE a_user END AS p FROM calls WHERE (a_user=? OR b_user=?) AND created_at > ?`, u.id, u.id, u.id, new Date(Date.now() - 86400e3).toISOString()).map(r => r.p));
        let peer = null, best = -Infinity;
        for (const x of arr) {
          if (x === u.id || !sockets.has(x) || busy(x)) continue;
          const sc = matchScore(u, one(`SELECT * FROM users WHERE id=?`, x), recent);
          if (sc > best) { best = sc; peer = x; }
        }
        if (peer) {
          queue.set(lang, arr.filter(x => x !== peer));
          const pu = one(`SELECT * FROM users WHERE id=?`, peer);
          const call = createCall(peer, u.id, lang, 'match', callTopics(pu, u, lang));
          send(peer, { t: 'match', callId: call.id, peer: peerCard(u), language: lang, timeoutSec: config.matchAcceptSec, ...call.topics });
          send(u.id, { t: 'match', callId: call.id, peer: peerCard(pu), language: lang, timeoutSec: config.matchAcceptSec, ...call.topics });
        } else { queue.set(lang, [...arr, u.id]); send(u.id, { t: 'queued', language: lang, waiting: arr.length + 1 }); }
        break;
      }
      case 'unqueue': unqueue(u.id); send(u.id, { t: 'unqueued' }); break;
      case 'call': {
        const callee = one(`SELECT * FROM users WHERE username=?`, String(m.username || '').toLowerCase().trim());
        if (!callee || callee.id === u.id) return send(u.id, { t: 'call-error', error: 'No user with that username' });
        if (!sockets.has(callee.id)) return send(u.id, { t: 'call-error', error: `${callee.name.split(' ')[0]} is not online` });
        if (busy(callee.id)) return send(u.id, { t: 'call-error', error: `${callee.name.split(' ')[0]} is in another call` });
        unqueue(u.id);
        const lang = config.languages.includes(m.language) ? m.language : u.language;
        const call = createCall(u.id, callee.id, lang, 'direct', callTopics(u, callee, lang));
        send(callee.id, { t: 'incoming', callId: call.id, peer: peerCard(u), language: lang, timeoutSec: config.matchAcceptSec, ...call.topics });
        send(u.id, { t: 'ringing', callId: call.id, peer: peerCard(callee), language: lang, ...call.topics });
        break;
      }
      case 'accept': if (party && !c.connected) { c.accepted.add(u.id); unqueue(u.id); if (c.accepted.size === 2) connect(c); else send(c.a === u.id ? c.b : c.a, { t: 'peer-accepted', callId: c.id }); } break;
      case 'reject': if (party && !c.connected) cancel(c, 'declined'); break;
      case 'signal': if (party) send(c.a === u.id ? c.b : c.a, { t: 'signal', callId: c.id, data: m.data }); break;
      case 'fallback': // a phone could not connect directly: both switch to sending audio through the server
        if (party && c.connected && !c.wsAudio && !c.startedMs) { c.wsAudio = true; c.media.clear(); [c.a, c.b].forEach(x => send(x, { t: 'ws-audio', callId: c.id })); console.log(`[call] ${c.id} audio through the server (${m.reason || 'fallback'})`); }
        break;
      case 'media': // both sides report audio connected: the call clock starts
        if (party && c.connected && !c.startedMs) {
          c.media.add(u.id);
          if (c.media.size === 2) {
            c.startedMs = Date.now(); run(`UPDATE calls SET started_at=? WHERE id=?`, now(), c.id);
            [c.a, c.b].forEach(x => send(x, { t: 'started', callId: c.id, minCallSec: config.minCallSec, maxCallSec: config.maxCallSec }));
            c.timers.forEach(clearTimeout); c.timers = [setTimeout(() => endCall(c, 'max_length'), config.maxCallSec * 1000)];
          }
        }
        break;
      case 'hangup': if (party) { if (c.connected) endCall(c, 'hangup'); else cancel(c, 'hangup'); } break;
      case 'ping': send(u.id, { t: 'pong' }); break;
    }
  });
  ws.on('close', () => {
    if (sockets.get(u.id) !== ws) return;
    sockets.delete(u.id); unqueue(u.id);
    const c = busy(u.id); if (c) { if (c.connected) endCall(c, 'disconnected'); else cancel(c, 'disconnected'); }
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000).unref();

// calls left open by a server restart cannot continue
run(`UPDATE calls SET status='cancelled', end_reason='server_restart' WHERE status IN ('matching','ringing','live')`);

export function start(port = config.port) {
  startLanTurn();
  return new Promise(res => server.listen(port, config.host, () => {
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
    console.log(`Dimts server on port ${server.address().port}`);
    console.log(`  Phones: enter one of these addresses in the app → ${ips.map(ip => `${ip}:${server.address().port}`).join(', ') || '(no LAN address found)'}`);
    console.log(`  Admin console: http://localhost:${server.address().port}/admin  (PIN ${config.adminPin === '1234' ? '1234, change with ADMIN_PIN' : 'from ADMIN_PIN'})`);
    console.log(`  telebirr: ${telebirr.describe().mode} · call relay: ${iceMode()} · minimum call ${config.minCallSec}s`);
    console.log(lanTurnInfo.running ? `  Laptop call relay: UDP ${lanTurnInfo.port} on ${lanTurnInfo.addresses.join(', ') || 'localhost'}` : `  Laptop call relay NOT running: ${lanTurnInfo.reason}`);
    res(server);
  }));
}
export { server, db };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) start();
