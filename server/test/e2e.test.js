// End-to-end test of the server with two simulated phones.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import WebSocket from 'ws';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dimts-'));
Object.assign(process.env, { DATA_DIR: dir, MIN_CALL_SEC: '2', MIN_WITHDRAW_ETB: '10', TELEBIRR_SIM_DELAY_MS: '100', ADMIN_PIN: '9999' });
const { start, server } = await import('../src/server.js');
let base, wsBase;
before(async () => { await start(0); const p = server.address().port; base = `http://127.0.0.1:${p}`; wsBase = `ws://127.0.0.1:${p}/ws`; });
after(() => { pa?.ws.close(); pb?.ws.close(); server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(0), 200).unref(); });

const api = async (method, url, body, token, headers = {}) => {
  const r = await fetch(base + url, { method, headers: { ...(body && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined });
  const j = await r.json(); return { status: r.status, ...j };
};
function phone(token) {
  const ws = new WebSocket(`${wsBase}?token=${token}`); const inbox = [];
  const waiters = [];
  ws.on('message', d => { const m = JSON.parse(d); inbox.push(m); for (const w of [...waiters]) if (w()) waiters.splice(waiters.indexOf(w), 1); });
  const next = (t, pred = () => true) => new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('timeout waiting for ' + t)), 8000);
    const check = () => { const i = inbox.findIndex(m => m.t === t && pred(m)); if (i >= 0) { clearTimeout(to); res(inbox.splice(i, 1)[0]); return true; } };
    if (!check()) waiters.push(check);
  });
  const sendm = m => ws.send(JSON.stringify(m));
  return new Promise(r => ws.on('open', () => r({ ws, next, send: sendm })));
}
const reg = (phoneNo, name, username, topics = ['Family & childhood', 'Food & cooking', 'Football & sport'], style = 'Storyteller') => api('POST', '/api/register', { phone: phoneNo, name, username, pin: '1234', language: 'Amharic', dialect: 'Addis Ababa', region: 'Addis Ababa', ageRange: '25-34', gender: 'Female', consentVersion: 'v1.0', ageConfirmed: true,
  about: 'I grew up in Gondar and drive a taxi now.', personality: 'Outgoing', style, topics, consentLanguage: 'Amharic' });

// a 4-second spoken-like test track: tone bursts with pauses, encoded as webm/opus like the phones send
const track = path.join(dir, 't.webm');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', "sine=f=220:d=4,volume='if(lt(mod(t,1),0.7),1,0)':eval=frame", '-c:a', 'libopus', track]);

let A, B, pa, pb;
test('register, sign in, validation', async () => {
  A = await reg('0911223344', 'Hana Girma', 'hana');
  B = await reg('0922334455', 'Dawit Bekele', 'dawit', ['Food & cooking', 'Football & sport', 'Music & culture'], 'Good listener');
  assert.equal((await reg('0933445566', 'No Topics', 'notopics', [])).status, 400);
  const me = await api('GET', '/api/me', null, B.token);
  assert.deepEqual(me.user.topics, ['Food & cooking', 'Football & sport', 'Music & culture']);
  assert.equal(me.user.consentLanguage, 'Amharic');
  assert.equal((await api('PUT', '/api/me', { about: 'Updated', topics: ['Food & cooking', 'Football & sport', 'Music & culture'] }, B.token)).user.about, 'Updated');
  const ice = await api('GET', '/api/ice', null, B.token);
  assert.equal(ice.mode, 'stun-only + laptop relay'); assert.ok(ice.iceServers[0].urls.length);
  assert.ok(A.token && B.token);
  assert.equal((await reg('0911223344', 'X', 'other')).status, 409);
  assert.equal((await api('POST', '/api/register', { phone: '123' })).status, 400);
  const l = await api('POST', '/api/login', { phone: '0911223344', pin: '1234' });
  assert.ok(l.token); A.token = l.token;
  assert.equal((await api('POST', '/api/login', { phone: '0911223344', pin: '0000' })).status, 401);
});

async function makeCall() {
  pa.send({ t: 'queue', language: 'Amharic' }); await pa.next('queued');
  pb.send({ t: 'queue', language: 'Amharic' });
  const ma = await pa.next('match'), mb = await pb.next('match');
  assert.equal(ma.callId, mb.callId); assert.equal(ma.peer.first, 'Dawit');
  assert.deepEqual(ma.topics, ['Food & cooking', 'Football & sport']);
  assert.ok(ma.prompts.length >= 2 && ma.prompts[0].local, 'Amharic prompt expected');
  assert.equal(mb.peer.about, 'I grew up in Gondar and drive a taxi now.');
  assert.equal(ma.peer.phone, undefined);
  pa.send({ t: 'accept', callId: ma.callId }); pb.send({ t: 'accept', callId: ma.callId });
  const ca = await pa.next('connect'), cb = await pb.next('connect');
  assert.notEqual(ca.initiator, cb.initiator);
  pa.send({ t: 'signal', callId: ma.callId, data: { sdp: 'offer' } });
  assert.deepEqual((await pb.next('signal')).data, { sdp: 'offer' });
  pa.send({ t: 'media', callId: ma.callId }); pb.send({ t: 'media', callId: ma.callId });
  await pa.next('started'); await pb.next('started');
  return ma.callId;
}

test('match, call, both approve, upload, quality check', async () => {
  pa = await phone(A.token); pb = await phone(B.token);
  await pa.next('hello'); await pb.next('hello');
  const id = await makeCall();
  await new Promise(r => setTimeout(r, 2300));
  pa.send({ t: 'hangup', callId: id });
  const ea = await pa.next('ended'), eb = await pb.next('ended');
  assert.ok(ea.needsApproval && eb.needsApproval && ea.durationSec >= 2);
  // upload before approval is refused
  assert.equal((await api('POST', `/api/calls/${id}/upload`, fs.readFileSync(track), A.token, { 'Content-Type': 'audio/webm' })).status, 409);
  assert.equal((await api('POST', `/api/calls/${id}/decision`, { decision: 'approved', device: 'test' }, A.token)).status, 'waiting');
  assert.equal((await pb.next('decision')).decision, 'approved');
  assert.equal((await api('POST', `/api/calls/${id}/decision`, { decision: 'approved' }, A.token)).status, 409);
  assert.equal((await api('POST', `/api/calls/${id}/decision`, { decision: 'approved' }, B.token)).status, 'upload');
  await pa.next('call-status', m => m.status === 'upload');
  for (const t of [A.token, B.token]) assert.equal((await api('POST', `/api/calls/${id}/upload`, fs.readFileSync(track), t, { 'Content-Type': 'audio/webm;codecs=opus', 'X-Duration': '4' })).ok, true);
  const qc = await pa.next('call-status', m => m.status === 'in_dataset' || m.status === 'rejected');
  const calls = (await api('GET', '/api/calls', null, A.token)).calls;
  assert.equal(qc.status, 'in_dataset', JSON.stringify(calls[0].qc));
  assert.ok(fs.readdirSync(path.join(dir, 'recordings', id)).some(f => f.endsWith('.16k.wav')));
});

test('decline deletes the call and blocks upload', async () => {
  const id = await makeCall();
  await new Promise(r => setTimeout(r, 2200));
  pb.send({ t: 'hangup', callId: id }); await pa.next('ended'); await pb.next('ended');
  await api('POST', `/api/calls/${id}/decision`, { decision: 'approved' }, A.token);
  assert.equal((await api('POST', `/api/calls/${id}/decision`, { decision: 'declined' }, B.token)).status, 'deleted');
  assert.equal((await pa.next('call-status', m => m.status === 'deleted')).by, 'peer');
  assert.equal((await api('POST', `/api/calls/${id}/upload`, fs.readFileSync(track), A.token, { 'Content-Type': 'audio/webm' })).status, 409);
});

test('too-short call needs no approval', async () => {
  const id = await makeCall();
  pa.send({ t: 'hangup', callId: id });
  const e = await pa.next('ended'); await pb.next('ended');
  assert.equal(e.needsApproval, false); assert.equal(e.status, 'too_short');
});

test('license a batch, speakers paid 50/50, withdraw to telebirr (simulator)', async () => {
  assert.equal((await api('POST', '/api/admin/licenses', { language: 'Amharic' }, null, { 'X-Admin-Pin': 'wrong' })).status, 401);
  const lic = await api('POST', '/api/admin/licenses', { language: 'Amharic', buyer: 'Test buyer', ratePerHour: 200000 }, null, { 'X-Admin-Pin': '9999' });
  assert.equal(lic.calls, 1);
  const paid = await pa.next('call-status', m => m.status === 'licensed');
  const wa = await api('GET', '/api/wallet', null, A.token), wb = await api('GET', '/api/wallet', null, B.token);
  assert.equal(wa.available, paid.amount); assert.equal(wb.available, wa.available);
  assert.ok(wa.available >= 40);
  assert.equal((await api('POST', '/api/wallet/withdraw', { amount: 5 }, A.token)).status, 400);
  assert.equal((await api('POST', '/api/wallet/withdraw', { amount: 99999 }, A.token)).status, 400);
  const w = await api('POST', '/api/wallet/withdraw', { amount: 20 }, A.token);
  assert.equal(w.status, 'pending');
  assert.equal((await pa.next('wallet')).status, 'completed');
  const after2 = await api('GET', '/api/wallet', null, A.token);
  assert.equal(after2.available, Math.round((wa.available - 20) * 100) / 100);
  assert.match(after2.withdrawals[0].provider_ref, /^SIM/);
  const ov = await api('GET', '/api/admin/overview', null, null, { 'X-Admin-Pin': '9999' });
  assert.equal(ov.consent.length, 4); assert.equal(ov.licenses.length, 1);
  assert.equal(ov.consent[0].consent_language, 'Amharic');
  assert.ok(ov.calls.some(c => c.topics.includes('Food & cooking')));
});
