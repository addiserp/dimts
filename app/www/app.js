/* Dimts mobile app. Runs inside the Android app (Capacitor WebView) or in a desktop browser at /app for testing. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const etb = n => 'ETB ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mmss = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
const store = { get(k, d) { try { const v = localStorage.getItem('dimts.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('dimts.' + k, JSON.stringify(v)); } catch {} } };

const REGIONS = ['Addis Ababa', 'Afar', 'Amhara', 'Benishangul-Gumuz', 'Central Ethiopia', 'Dire Dawa', 'Gambela', 'Harari', 'Oromia', 'Sidama', 'Somali', 'South Ethiopia', 'South West Ethiopia', 'Tigray'];
const AGES = ['18–24', '25–34', '35–44', '45–54', '55+'];
// built-in copies of the profile options, used when the server does not send them (an older server version)
const PROFILE_DEFAULTS = {
  personalities: ['Outgoing', 'Reserved', 'In between'],
  styles: ['Storyteller', 'Good listener', 'Asks questions', 'Makes people laugh'],
  topics: ['Family & childhood', 'Village & countryside life', 'City life', 'Work & business', 'School & university', 'Faith & holidays', 'Food & cooking', 'Coffee & neighbours', 'Music & culture', 'Football & sport', 'Love & marriage', 'Travel & moving', 'Animals & farming', 'Health & daily life', 'Money & prices', 'Phones & technology', 'Funny stories', 'Dreams & plans']
};
const optList = k => (S.info && Array.isArray(S.info[k]) && S.info[k].length) ? S.info[k] : PROFILE_DEFAULTS[k];
const STATUS = { awaiting: 'Your decision needed', uploading: 'Uploading', in_review: 'In review', in_dataset: 'Waiting for buyer', licensed: 'Paid', declined: 'Deleted', too_short: 'Too short', rejected: 'Did not pass check', live: 'Live', cancelled: 'Cancelled' };

const S = {
  server: store.get('server', location.protocol.startsWith('http') && location.pathname.startsWith('/app') ? location.host : ''),
  token: store.get('token', null), user: store.get('user', null), info: null,
  tab: 'home', screen: null, wallet: null, calls: [], demand: null, language: store.get('language', null),
  ws: null, wsOk: false, call: null, // current call: { id, peer, language, role, pc, startedAt, ... }
  pending: {} // callId -> { status, progress, decision }
};
// the server address can be a LAN address (192.168.1.20:8080) or a full internet URL (https://xyz.trycloudflare.com)
const base = () => /^https?:\/\//.test(S.server) ? S.server.replace(/\/+$/, '') : `http://${S.server}`;
const wsUrl = () => base().replace(/^http/, 'ws') + '/ws';

/* ---------------- UI helpers ---------------- */
let toastT;
function toast(msg, err) { const t = $('toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = err ? 'err' : '', 3800); }
function show(screen, html, tabs) {
  S.screen = screen; $('screen').innerHTML = html; $('tabs').hidden = !tabs;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  window.scrollTo(0, 0);
}
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch {} }
let ring;
function ringStart() {
  ringStop();
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = () => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 660; g.gain.value = .12; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .35); };
    beep(); ring = { ctx, t: setInterval(beep, 1500) };
  } catch {}
  buzz([300, 200, 300]);
}
function ringStop() { if (ring) { clearInterval(ring.t); try { ring.ctx.close(); } catch {} ring = null; } }

async function api(method, url, body) {
  const r = await fetch(base() + url, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && S.token && !url.includes('login')) { logout(true); }
  if (!r.ok) throw new Error(j.error || `Server error ${r.status}`);
  return j;
}

/* ---------------- local storage of recordings until they are uploaded ---------------- */
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => { const q = indexedDB.open('dimts', 1); q.onupgradeneeded = () => q.result.createObjectStore('recs'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
  const op = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('recs', mode); const r = fn(t.objectStore('recs')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }));
  return { put: (k, v) => op('readwrite', s => s.put(v, k)).catch(() => {}), get: k => op('readonly', s => s.get(k)).catch(() => null), del: k => op('readwrite', s => s.delete(k)).catch(() => {}), keys: () => op('readonly', s => s.getAllKeys()).catch(() => []) };
})();
const memRecs = {}; // fallback when IndexedDB is unavailable

/* ---------------- setup, sign up, sign in ---------------- */
function setupScreen(err) {
  show('setup', `<div class="full"><div class="logo"><svg width="34" height="34" viewBox="0 0 16 16" aria-hidden="true"><g fill="#fff"><rect x="1" y="6" width="2" height="4" rx="1"/><rect x="5" y="3" width="2" height="10" rx="1"/><rect x="9" y="1" width="2" height="14" rx="1"/><rect x="13" y="5" width="2" height="6" rx="1"/></g></svg></div>
    <h2>Connect to the Dimts server</h2><p class="sub" style="max-width:340px">On the same Wi-Fi, enter the address the server shows when it starts, for example 192.168.1.20:8080. Over the internet, enter its https address, for example https://word-word-word.trycloudflare.com.</p>
    <form id="f" style="width:100%;max-width:360px;text-align:left"><label for="srv">Server address</label><input id="srv" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="192.168.1.20:8080 or https://…" value="${esc(S.server)}">
    <div class="err" id="e">${esc(err || '')}</div><button class="btn b-go" style="margin-top:8px">Connect</button></form></div>`);
  $('f').onsubmit = async e => {
    e.preventDefault(); const raw = $('srv').value.trim();
    if (!raw) return; const old = S.server;
    if (/^https:\/\//i.test(raw)) S.server = raw.replace(/\/+$/, '').replace(/^(https:\/\/[^/]+).*$/i, '$1');
    else { const v = raw.replace(/^http:\/\//i, '').replace(/\/.*$/, ''); S.server = v.includes(':') ? v : v + ':8080'; }
    const v = S.server; $('e').textContent = 'Connecting…';
    try { S.info = await api('GET', '/api/health'); store.set('server', S.server); boot(); }
    catch { S.server = old; $('e').textContent = `Could not reach ${v}. Check that the server (and the tunnel, if you use one) is running, and that you are on the same Wi-Fi for a local address.`; }
  };
}
function welcome() {
  show('welcome', `<div class="full"><div class="logo"><svg width="34" height="34" viewBox="0 0 16 16" aria-hidden="true"><g fill="#fff"><rect x="1" y="6" width="2" height="4" rx="1"/><rect x="5" y="3" width="2" height="10" rx="1"/><rect x="9" y="1" width="2" height="14" rx="1"/><rect x="13" y="5" width="2" height="6" rx="1"/></g></svg></div>
    <h2>Dimts</h2><p class="sub" style="max-width:320px">Talk with people in your language. When a recording you both approve is licensed for AI training, you are paid to telebirr.</p>
    <div style="width:100%;max-width:360px;margin-top:16px"><button class="btn b-go" id="su">Create account</button><div style="height:8px"></div><button class="btn b-gh" id="si">I have an account</button>
    <p class="sub" style="margin-top:16px">Server ${esc(S.server)} · <a href="#" id="chg">change</a></p></div></div>`);
  $('su').onclick = () => signup(); $('si').onclick = login; $('chg').onclick = e => { e.preventDefault(); setupScreen(); };
}
function login() {
  show('login', `<div class="hd"><small>Dimts</small><div class="big">Sign in</div></div><div class="body"><form class="card lift" id="f">
    <label for="ph">telebirr phone number</label><input id="ph" inputmode="tel" autocomplete="tel" placeholder="09…">
    <label for="pin">PIN</label><input id="pin" type="password" inputmode="numeric" autocomplete="current-password">
    <div class="err" id="e"></div><button class="btn b-go">Sign in</button><div style="height:8px"></div><button type="button" class="btn b-gh" id="back">Back</button></form></div>`);
  $('back').onclick = welcome;
  $('f').onsubmit = async e => { e.preventDefault(); try { const r = await api('POST', '/api/login', { phone: $('ph').value, pin: $('pin').value }); signedIn(r); } catch (x) { $('e').textContent = x.message; } };
}
const opts = (arr, sel) => arr.map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
let draft = {};
function signup() {
  const langs = S.info?.languages || ['Amharic'];
  show('signup', `<div class="hd"><small>Create account · step 1 of 3</small><div class="big">About you</div><div class="hsub">Buyers see only your age range, gender, language, dialect and region. Never your name or number.</div></div>
  <div class="body"><form class="card lift" id="f">
    <label for="nm">Full name</label><input id="nm" autocomplete="name" value="${esc(draft.name || '')}">
    <label for="un">Username (friends call you with this)</label><input id="un" autocapitalize="off" value="${esc(draft.username || '')}">
    <label for="ph">telebirr phone number (for payments)</label><input id="ph" inputmode="tel" placeholder="09…" value="${esc(draft.phone || '')}">
    <label for="pin">Choose a PIN (4–6 digits)</label><input id="pin" type="password" inputmode="numeric" autocomplete="new-password">
    <label for="lg">Language you will speak</label><select id="lg">${opts(langs, draft.language || langs[0])}</select>
    <label for="dl">Dialect or accent</label><input id="dl" placeholder="e.g. Gojjam, Shewa, Harar" value="${esc(draft.dialect || '')}">
    <label for="rg">Region</label><select id="rg">${opts(REGIONS, draft.region || 'Addis Ababa')}</select>
    <div class="two"><div><label for="ag" style="margin-top:0">Age range</label><select id="ag">${opts(AGES, draft.ageRange || '25–34')}</select></div><div><label for="gd" style="margin-top:0">Gender</label><select id="gd">${opts(['Female', 'Male'], draft.gender || 'Female')}</select></div></div>
    <div class="err" id="e"></div><button class="btn b-go">Continue</button><div style="height:8px"></div><button type="button" class="btn b-gh" id="back">Back</button></form></div>`);
  $('back').onclick = welcome;
  $('f').onsubmit = e => {
    e.preventDefault();
    draft = { ...draft, name: $('nm').value.trim(), username: $('un').value.trim().toLowerCase(), phone: $('ph').value.replace(/\D/g, ''), pin: $('pin').value, language: $('lg').value, dialect: $('dl').value.trim(), region: $('rg').value, ageRange: $('ag').value, gender: $('gd').value };
    if (!draft.name) return $('e').textContent = 'Enter your name';
    if (!/^[a-z0-9_]{3,20}$/.test(draft.username)) return $('e').textContent = 'Username: 3–20 letters, numbers or _';
    if (!/^(09|07)\d{8}$/.test(draft.phone)) return $('e').textContent = 'Enter a 10-digit mobile number, e.g. 0911234567';
    if (!/^\d{4,6}$/.test(draft.pin)) return $('e').textContent = 'PIN must be 4–6 digits';
    storyScreen();
  };
}
const CL = () => window.CONSENT || {};
function consentHTML(lang) {
  const c = CL()[lang] || CL().English, min = S.info?.minWithdrawEtb ?? 200;
  return `<b>${esc(c.title)} (v1.0)</b><ol>${c.points.map(([h, t]) => `<li><b>${esc(h)}</b> ${esc(t.replace('{min}', min))}</li>`).join('')}</ol><p class="sub">${esc(c.note)}</p>`;
}
const defaultConsentLang = lang => CL()[lang] ? lang : 'English';

/* step 2: who you are as a speaker, used to find good conversation partners and real stories */
function chipsHTML(all, picked) { return `<div class="chips">${all.map(t => `<button type="button" class="chip ${picked.includes(t) ? 'on' : ''}" data-chip="${esc(t)}" aria-pressed="${picked.includes(t)}">${esc(t)}</button>`).join('')}</div>`; }
function bindChips(box, picked, max) {
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-chip]'); if (!b) return;
    const t = b.dataset.chip, i = picked.indexOf(t);
    if (i >= 0) picked.splice(i, 1); else { if (picked.length >= max) return toast(`Choose up to ${max} topics`, true); picked.push(t); }
    b.classList.toggle('on', i < 0); b.setAttribute('aria-pressed', String(i < 0));
  });
}
function storyFields(d) {
  return `<label for="ab">About me <span class="sub">(shown only to people you are matched with)</span></label>
    <textarea id="ab" maxlength="400" placeholder="e.g. I grew up in Gondar, I drive a taxi in Addis and I love old Ethiopian music.">${esc(d.about || '')}</textarea>
    <div class="two"><div><label for="ps" style="margin-top:0">Personality</label><select id="ps"><option value="">Choose</option>${opts(optList('personalities'), d.personality)}</select></div>
    <div><label for="sy" style="margin-top:0">In a conversation I am a…</label><select id="sy"><option value="">Choose</option>${opts(optList('styles'), d.style)}</select></div></div>
    <label>Topics I like to talk about <span class="sub">(choose 2 to 8)</span></label><div id="tp">${chipsHTML(optList('topics'), d.topics)}</div>`;
}
function readStory(d) { d.about = $('ab').value.trim(); d.personality = $('ps').value; d.style = $('sy').value; }
function storyScreen() {
  draft.topics = draft.topics || [];
  show('story', `<div class="hd"><small>Create account · step 2 of 3</small><div class="big">Your stories</div><div class="hsub">We match you with people who like the same topics, so conversations are real stories, not small talk.</div></div>
  <div class="body"><form class="card lift" id="f">${storyFields(draft)}
    <div class="err" id="e"></div><button class="btn b-go">Continue to consent</button><div style="height:8px"></div><button type="button" class="btn b-gh" id="back">Back</button></form></div>`);
  bindChips($('tp'), draft.topics, 8);
  $('back').onclick = () => { readStory(draft); signup(); };
  $('f').onsubmit = e => { e.preventDefault(); readStory(draft); if (draft.topics.length < 2) return $('e').textContent = 'Choose at least 2 topics'; consentScreen(); };
}
function consentScreen() {
  draft.consentLanguage = draft.consentLanguage || defaultConsentLang(draft.language);
  const langs = Object.keys(CL());
  const c = CL()[draft.consentLanguage] || CL().English;
  show('consent', `<div class="hd"><small>Create account · step 3 of 3</small><div class="big">Consent</div><div class="hsub">Read this before you agree. Choose the language you read best.</div></div>
  <div class="body"><form class="card lift" id="f">
  <div class="langsw" id="ls">${langs.map(l => `<button type="button" class="chip ${l === draft.consentLanguage ? 'on' : ''}" data-l="${esc(l)}">${esc(CL()[l].name)}</button>`).join('')}</div>
  <div class="consent">${consentHTML(draft.consentLanguage)}</div>
  ${c.checks.map((b, i) => `<label class="check"><input type="checkbox" id="c${i}"> <span>${esc(b)}</span></label>`).join('')}
  <div class="err" id="e"></div><button class="btn b-go" id="ok" disabled>${esc(c.agree)}</button><div style="height:8px"></div><button type="button" class="btn b-gh" id="back">Back</button></form></div>`);
  $('ls').onclick = e => { const b = e.target.closest('[data-l]'); if (b) { draft.consentLanguage = b.dataset.l; consentScreen(); } };
  const all = () => c.checks.every((_, i) => $('c' + i).checked);
  c.checks.forEach((_, i) => $('c' + i).onchange = () => $('ok').disabled = !all());
  $('back').onclick = storyScreen;
  $('f').onsubmit = async e => {
    e.preventDefault(); if (!all()) return;
    try { const r = await api('POST', '/api/register', { ...draft, consentVersion: S.info?.consentFormVersion || 'v1.0', ageConfirmed: true }); draft = {}; signedIn(r); }
    catch (x) { $('e').textContent = x.message; }
  };
}
function signedIn(r) { S.token = r.token; S.user = r.user; store.set('token', r.token); store.set('user', r.user); S.language = S.language || r.user.language; S.tab = 'home'; connectWs(); refresh().then(home); resumeUploads(); }
function logout(expired) { S.token = null; S.user = null; store.set('token', null); store.set('user', null); try { S.ws && S.ws.close(); } catch {} S.ws = null; if (expired) toast('Please sign in again', true); welcome(); }

/* ---------------- main tabs ---------------- */
async function refresh() {
  try {
    const [me, w, c, d] = await Promise.all([api('GET', '/api/me'), api('GET', '/api/wallet'), api('GET', '/api/calls'), api('GET', '/api/demand')]);
    S.user = me.user; store.set('user', me.user); S.wallet = w; S.calls = c.calls; S.demand = d;
  } catch (e) { toast(e.message, true); }
}
function walletHead(title) {
  const w = S.wallet || { available: 0, pending: 0, minWithdraw: 200 };
  return `<div class="hd"><div class="row"><small>${esc(title)} · ${esc(S.user?.first || '')}</small><small>${S.wsOk ? '● online' : '○ connecting…'}</small></div>
  <div class="big">${etb(w.available)}</div><div class="hsub">available${w.pending ? ` · ${etb(w.pending)} pending` : ''} · cash out from ETB ${w.minWithdraw}</div></div>`;
}
function callRow(c) {
  const label = c.status === 'licensed' ? `Paid ${etb(c.earned)}` : c.status === 'uploading' ? (c.uploaded ? 'Waiting for the other track' : 'Upload needed') : STATUS[c.status] || c.status;
  const when = c.startedAt ? new Date(c.startedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return `<li class="${c.status === 'awaiting' && !c.myDecision ? 'tap' : ''}" data-call="${esc(c.id)}"><div>${esc(when)} · ${esc(c.language)} · ${esc(c.peer?.first || '')}<div class="sub">${mmss(c.durationSec)}${c.status === 'awaiting' && c.myDecision ? ' · you ' + c.myDecision : ''}</div></div><span class="st s-${esc(c.status)}">${esc(label)}</span></li>`;
}
function home() {
  S.tab = 'home';
  const langs = S.demand?.languages || [];
  const lang = S.language || S.user?.language || 'Amharic';
  const needs = S.calls.filter(c => c.status === 'awaiting' && !c.myDecision);
  show('home', walletHead('Dimts') + `<div class="body">
  ${needs.length ? `<div class="card lift alert"><h3>Decide on ${needs.length} call${needs.length > 1 ? 's' : ''}</h3><ul class="list">${needs.map(callRow).join('')}</ul></div>` : ''}
  <div class="card ${needs.length ? '' : 'lift'}"><h3>Talk to someone</h3>
    <label for="lg" style="margin-top:0">Language</label><select id="lg">${opts(S.info?.languages || [lang], lang)}</select>
    <div style="height:10px"></div><button class="btn b-go" id="q">Find someone to talk to</button>
    <p class="sub" style="margin:8px 0 0">${S.demand ? `${S.demand.online} online now` : ''}${S.info ? ` · minimum call ${mmss(S.info.minCallSec)}` : ''}</p></div>
  <div class="card"><h3>Call a friend</h3><form id="cf" class="row" style="align-items:stretch"><input id="fu" placeholder="Their username" autocapitalize="off"><button class="btn b-gh" style="width:auto;padding:0 18px">Call</button></form></div>
  <div class="card"><h3>In demand now</h3><div class="sub">Paid per accepted hour, shared 50/50 between the two speakers</div>
    <div class="lang">${langs.map(l => `<div class="lchip"><b>${esc(l.language)}</b>ETB ${l.ratePerHour}/h${l.waiting ? ` · ${l.waiting} waiting` : ''}</div>`).join('')}</div></div>
  <div class="card"><h3>Recent calls</h3>${S.calls.length ? `<ul class="list">${S.calls.slice(0, 4).map(callRow).join('')}</ul>` : '<div class="sub">No calls yet.</div>'}</div></div>`, true);
  $('lg').onchange = () => { S.language = $('lg').value; store.set('language', S.language); };
  $('q').onclick = () => startQueue($('lg').value);
  $('cf').onsubmit = e => { e.preventDefault(); const u = $('fu').value.trim(); if (u) callFriend(u, $('lg').value); };
}
function history() {
  S.tab = 'history';
  show('history', walletHead('History') + `<div class="body"><div class="card lift"><h3>Your calls</h3>${S.calls.length ? `<ul class="list">${S.calls.map(callRow).join('')}</ul>` : '<div class="sub">No calls yet.</div>'}</div>
  <div class="card"><div class="sub">Not every call is licensed. Calls waiting for a buyer stay offered to partners until one buys them.</div></div></div>`, true);
}
function walletTab() {
  S.tab = 'wallet'; const w = S.wallet || { available: 0, ledger: [], withdrawals: [], minWithdraw: 200 };
  const kinds = { call_earning: 'Call licensed', withdrawal: 'To telebirr', withdrawal_reversal: 'Returned' };
  show('wallet', walletHead('Wallet') + `<div class="body"><form class="card lift" id="wf"><h3>Cash out to telebirr</h3>
    <div class="sub">To ${esc(S.user?.phone)} · minimum ETB ${w.minWithdraw}</div>
    <label for="am">Amount (ETB)</label><input id="am" inputmode="decimal" value="${w.available >= w.minWithdraw ? Math.floor(w.available * 100) / 100 : ''}">
    <div class="err" id="e"></div><button class="btn b-go" ${w.available < w.minWithdraw ? 'disabled' : ''}>Send to my telebirr</button></form>
  ${w.withdrawals?.length ? `<div class="card"><h3>Withdrawals</h3><ul class="list">${w.withdrawals.map(x => `<li><div>${etb(x.amount)}<div class="sub">${new Date(x.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${x.provider_ref ? ' · ref ' + esc(x.provider_ref) : ''}${x.error ? ' · ' + esc(x.error) : ''}</div></div><span class="st ${x.status === 'completed' ? 's-licensed' : x.status === 'pending' ? 's-uploading' : 's-awaiting'}">${esc(x.status)}</span></li>`).join('')}</ul></div>` : ''}
  <div class="card"><h3>Activity</h3>${w.ledger?.length ? `<ul class="list">${w.ledger.map(l => `<li><div>${esc(kinds[l.kind] || l.kind)}<div class="sub">${esc(l.note || '')}</div></div><b class="num" style="color:${l.amount > 0 ? 'var(--green)' : 'inherit'}">${l.amount > 0 ? '+' : ''}${etb(l.amount)}</b></li>`).join('')}</ul>` : '<div class="sub">Earnings appear here when your calls are licensed.</div>'}</div></div>`, true);
  $('wf').onsubmit = async e => {
    e.preventDefault(); const btn = e.submitter || $('wf').querySelector('button'); btn.disabled = true; btn.textContent = 'Sending…';
    try { await api('POST', '/api/wallet/withdraw', { amount: Number($('am').value) }); toast('Withdrawal sent to telebirr'); await refresh(); walletTab(); }
    catch (x) { $('e').textContent = x.message; btn.disabled = false; btn.textContent = 'Send to my telebirr'; }
  };
}
function profile() {
  S.tab = 'profile'; const u = S.user || {}; S.profTopics = [...(u.topics || [])];
  show('profile', `<div class="hd"><small>Profile</small><div class="big">${esc(u.name)}</div><div class="hsub">@${esc(u.username)} · ${esc(u.phone)}</div></div><div class="body">
  <form class="card lift" id="pf"><h3>Speaker details</h3><div class="sub">Shared with buyers without your name or number.</div>
    <label for="lg">Language</label><select id="lg">${opts(S.info?.languages || [u.language], u.language)}</select>
    <label for="dl">Dialect or accent</label><input id="dl" value="${esc(u.dialect)}">
    <label for="rg">Region</label><select id="rg">${opts(REGIONS, u.region)}</select>
    <div class="two"><div><label for="ag" style="margin-top:0">Age range</label><select id="ag">${opts(AGES, u.ageRange)}</select></div><div><label for="gd" style="margin-top:0">Gender</label><select id="gd">${opts(['Female', 'Male'], u.gender)}</select></div></div>
    ${storyFields({ about: u.about, personality: u.personality, style: u.style, topics: S.profTopics })}
    <div style="height:10px"></div><button class="btn b-gh">Save</button></form>
  <div class="card"><h3>Consent</h3><div class="sub">You accepted consent form ${esc(u.consentVersion)} in ${esc(CL()[u.consentLanguage]?.name || u.consentLanguage || 'English')}.</div><details style="margin-top:8px"><summary>Read the form</summary><div class="consent" style="margin-top:8px">${consentHTML(u.consentLanguage || 'English')}</div></details></div>
  <div class="card"><div class="row"><div><b>Server</b><div class="sub">${esc(S.server)}</div></div><button class="btn b-gh" id="srv" style="width:auto;padding:0 14px">Change</button></div>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="fr" ${store.get('forceRelay', false) ? 'checked' : ''}> <span>Always send call audio through the server <span class="sub">(skips the direct connection; calls start faster on networks where phones cannot reach each other)</span></span></label></div>
  <button class="btn b-no" id="lo">Sign out</button></div>`, true);
  bindChips($('tp'), S.profTopics, 8);
  $('pf').onsubmit = async e => { e.preventDefault(); if (S.profTopics.length < 2) return toast('Choose at least 2 topics', true); try { const r = await api('PUT', '/api/me', { language: $('lg').value, dialect: $('dl').value, region: $('rg').value, ageRange: $('ag').value, gender: $('gd').value, about: $('ab').value, personality: $('ps').value, style: $('sy').value, topics: S.profTopics }); S.user = r.user; store.set('user', r.user); toast('Saved'); } catch (x) { toast(x.message, true); } };
  $('fr').onchange = () => { store.set('forceRelay', $('fr').checked); toast($('fr').checked ? 'Calls will go through the server' : 'Calls will connect directly when possible'); };
  $('lo').onclick = () => logout(); $('srv').onclick = () => setupScreen();
}
const TABS = { home, history, wallet: walletTab, profile };
$('tabs').addEventListener('click', async e => { const b = e.target.closest('[data-tab]'); if (!b || S.call) return; S.tab = b.dataset.tab; TABS[S.tab](); await refresh(); if (TABS[S.tab] && !S.call && ['home', 'history', 'wallet'].includes(S.screen)) TABS[S.tab](); });
$('screen').addEventListener('click', e => { const li = e.target.closest('li.tap[data-call]'); if (!li) return; const c = S.calls.find(x => x.id === li.dataset.call); if (c) approveScreen({ callId: c.id, durationSec: c.durationSec, estimate: c.estimate, peer: c.peer, language: c.language }); });
function rerenderTab() { if (!S.call && TABS[S.screen]) TABS[S.screen](); else if (!S.call && S.screen === 'wallet') walletTab(); }

/* ---------------- realtime connection ---------------- */
let wsRetry;
function connectWs() {
  clearTimeout(wsRetry);
  if (!S.token) return;
  try { S.ws && S.ws.close(); } catch {}
  const ws = new WebSocket(`${wsUrl()}?token=${encodeURIComponent(S.token)}`);
  S.ws = ws;
  ws.onopen = async () => { S.wsOk = true; if (['home', 'history', 'wallet'].includes(S.screen)) { await refresh(); rerenderTab(); } };
  ws.onclose = ev => { if (S.ws !== ws) return; S.wsOk = false; if (ev.code === 4001) return logout(true); if (S.call && S.call.pc) toast('Lost connection to the server', true); wsRetry = setTimeout(connectWs, 2500); };
  ws.binaryType = 'arraybuffer';
  ws.onmessage = ev => {
    if (ev.data instanceof ArrayBuffer) { const c = S.call; if (c && c.play) { c.wsRecv = (c.wsRecv || 0) + ev.data.byteLength; c.play.port.postMessage(mulawDecode(new Uint8Array(ev.data))); } return; }
    let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m);
  };
}
const wsSend = m => { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(m)); else toast('Not connected to the server yet', true); };
setInterval(() => { if (S.ws && S.ws.readyState === 1) S.ws.send('{"t":"ping"}'); }, 20000);

async function onMsg(m) {
  switch (m.t) {
    case 'queued': if (S.screen === 'queue') $('qinfo').textContent = `Waiting for another ${m.language} speaker…`; break;
    case 'unqueued': break;
    case 'match': ringStart(); matchScreen(m, 'match'); break;
    case 'incoming': ringStart(); matchScreen(m, 'incoming'); break;
    case 'ringing': S.call = { id: m.callId, peer: m.peer, language: m.language, topics: m.topics || [], prompts: m.prompts || [], pi: 0, early: [], ice: fetchIce() }; ringingScreen(); break;
    case 'peer-accepted': if (S.screen === 'match') { const x = $('mwait'); if (x) x.textContent = `${S.call?.peer?.first || 'They'} accepted. Waiting for you…`; } break;
    case 'call-error': releaseMic(); S.call = null; toast(m.error, true); home(); break;
    case 'cancelled': ringStop(); if (S.call?.id === m.callId) { cleanupCall(); releaseMic(); S.call = null; toast({ declined: 'The other person declined', not_accepted: 'Match expired', no_answer: 'No answer', disconnected: 'The other person disconnected', hangup: 'Call cancelled' }[m.reason] || 'Call cancelled', true); await refresh(); home(); } break;
    case 'connect': ringStop(); await startCall(m); break;
    case 'signal': await onSignal(m); break;
    case 'ws-audio': if (S.call?.id === m.callId) await startWsAudio(S.call); break;
    case 'started': if (S.call?.id === m.callId) { S.call.startedAt = Date.now(); S.call.minSec = m.minCallSec; startRecording(); } break;
    case 'ended': await onEnded(m); break;
    case 'decision': if (S.pending[m.callId]) { S.pending[m.callId].peerDecision = m.decision; if (S.screen === 'post') postScreen(m.callId); } break;
    case 'call-status': await onCallStatus(m); break;
    case 'wallet': toast(m.status === 'completed' ? 'Money sent to your telebirr ✓' : 'Withdrawal failed; the amount was returned to your wallet', m.status !== 'completed'); await refresh(); rerenderTab(); break;
  }
}

/* ---------------- native call audio (Android app only) ---------------- */
const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
async function native(method, opts) { if (!isNative() || !window.Capacitor.nativePromise) return null; try { return await window.Capacitor.nativePromise('CallAudio', method, opts || {}); } catch (e) { console.warn('CallAudio', method, e); return null; } }
async function fetchIce() { try { return (await api('GET', '/api/ice')).iceServers || []; } catch { return []; } }

/* ---------------- matchmaking and calls ---------------- */
let mic = null;
async function getMic() {
  if (mic && mic.getTracks().some(t => t.readyState === 'live')) return mic;
  mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  return mic;
}
function releaseMic() { if (mic) { mic.getTracks().forEach(t => t.stop()); mic = null; } }
async function ensureMic() {
  try { await getMic(); return true; }
  catch (e) { toast('Microphone permission is needed to make calls. Allow it in the app settings.', true); return false; }
}
async function startQueue(lang) {
  if (!S.wsOk) return toast('Not connected to the server yet', true);
  if (!(await ensureMic())) return;
  show('queue', `<div class="full"><h2>Finding someone</h2><div class="spin"></div><p class="sub" id="qinfo">Joining the ${esc(lang)} queue…</p><div style="width:100%;max-width:320px;margin-top:20px"><button class="btn b-gh" id="cx">Cancel</button></div></div>`);
  $('cx').onclick = () => { wsSend({ t: 'unqueue' }); releaseMic(); home(); };
  wsSend({ t: 'queue', language: lang });
}
async function callFriend(username, lang) {
  if (!S.wsOk) return toast('Not connected to the server yet', true);
  if (!(await ensureMic())) return;
  wsSend({ t: 'call', username, language: lang });
}
function ringingScreen() {
  const p = S.call.peer;
  show('ringing', `<div class="full callbg" style="color:#fff"><div class="avatar" style="width:90px;height:90px;font-size:34px">${esc((p.first || '?')[0])}</div><h2 style="margin-top:14px">Calling ${esc(p.first)}…</h2><p style="color:#c9d3df">${esc(S.call.language)}</p>
  <div style="width:100%;max-width:300px;margin-top:30px"><button class="btn b-end" id="hx">Cancel</button></div></div>`);
  $('hx').onclick = () => wsSend({ t: 'hangup', callId: S.call.id });
}
function matchScreen(m, kind) {
  S.call = { id: m.callId, peer: m.peer, language: m.language, topics: m.topics || [], prompts: m.prompts || [], pi: 0, early: [], ice: fetchIce() };
  const p = m.peer, shared = (m.topics || []);
  show('match', `<div class="hd"><small>${kind === 'match' ? 'Match found' : 'Incoming call'}</small><div class="big">${esc(p.first)}</div><div class="hsub">${esc(m.language)}</div></div><div class="body"><div class="card lift">
    <div class="row" style="justify-content:flex-start;gap:12px"><div class="avatar">${esc((p.first || '?')[0])}</div><div><b>${esc(p.first)}</b> <span class="sub">@${esc(p.username)}</span><div class="sub">${esc(p.dialect || p.language)}${p.region ? ' · ' + esc(p.region) : ''}</div><div class="sub">${p.ageRange ? 'Age ' + esc(p.ageRange) : ''}</div></div></div>
    ${p.about ? `<p style="margin:12px 0 0;font-size:14px">“${esc(p.about)}”</p>` : ''}
    ${p.style || p.personality ? `<p class="sub" style="margin:6px 0 0">${esc([p.style, p.personality].filter(Boolean).join(' · '))}</p>` : ''}
    ${shared.length ? `<div style="margin-top:8px"><span class="sub">You will talk about</span><br>${shared.map(t => `<span class="tchip">${esc(t)}</span>`).join('')}</div>` : ''}
    <p class="sub" style="margin:12px 0 0">Each phone records only its own speaker. After the call you both decide whether the recording may be licensed.</p>
    <p class="sub" id="mwait" style="margin:6px 0 0">Answer within ${m.timeoutSec} seconds.</p>
    <div class="two"><button class="btn b-no" id="rj">${kind === 'match' ? 'Skip' : 'Decline'}</button><button class="btn b-ok" id="ac">Accept</button></div></div>
    ${(m.prompts || []).length ? `<div class="card"><h3>Start with a story</h3><p style="margin:0">${esc(m.prompts[0].text)}</p>${m.prompts[0].local ? `<p class="sub" style="margin:4px 0 0">${esc(m.prompts[0].local)}</p>` : ''}</div>` : ''}</div>`);
  $('ac').onclick = async () => { ringStop(); if (!(await ensureMic())) return wsSend({ t: 'reject', callId: m.callId }); $('ac').disabled = true; $('mwait').textContent = 'Connecting…'; wsSend({ t: 'accept', callId: m.callId }); };
  $('rj').onclick = () => { ringStop(); wsSend({ t: 'reject', callId: m.callId }); };
}

/* WebRTC over the local Wi-Fi: no STUN/TURN needed, the phones reach each other directly */
let pendingCands = [];
async function startCall(m) {
  if (!S.call || S.call.id !== m.callId) S.call = { id: m.callId, peer: {}, language: '', prompts: [], pi: 0, early: [] };
  const c = S.call;
  c.initiator = m.initiator; c.early = c.early || []; c.pending = [];
  let stream; try { stream = await getMic(); } catch { toast('Microphone not available', true); return wsSend({ t: 'hangup', callId: c.id }); }
  // STUN/TURN from the server: needed when the phones are not on the same Wi-Fi (harmless on a LAN)
  const iceServers = await (c.ice || fetchIce());
  if (S.call !== c) return; // call ended while we were getting ready
  if (c.wsAudio) { c.speaker = true; native('start', { speaker: true }); callScreen(); return; } // already switched to audio through the server
  // hidden test switch: dimts.debugNoDirect makes the direct connection fail, to exercise the fallback
  const pc = new RTCPeerConnection({ iceServers: store.get('debugNoDirect', false) ? [] : iceServers, iceTransportPolicy: store.get('debugNoDirect', false) ? 'relay' : 'all' });
  c.pc = pc; c.sentMedia = false; c.iceServers = iceServers;
  stream.getTracks().forEach(t => pc.addTrack(t, stream));
  pc.ontrack = e => {
    const a = $('remote'); a.srcObject = e.streams[0] || new MediaStream([e.track]); a.volume = 1;
    a.play().catch(err => { c.playError = String(err && err.name || err); });
    c.remoteStream = a.srcObject; remoteMeter(c);
  };
  pc.onicecandidate = e => { if (e.candidate) wsSend({ t: 'signal', callId: c.id, data: { cand: e.candidate } }); };
  pc.onconnectionstatechange = () => {
    netLine(c);
    if (c.wsAudio) return;
    if (pc.connectionState === 'connected' && !c.sentMedia) { c.sentMedia = true; wsSend({ t: 'media', callId: c.id }); setTimeout(() => sendDiag(c, 'connected+8s'), 8000); }
    if (pc.connectionState === 'failed' && !c.sentMedia) { sendDiag(c, 'failed'); wsSend({ t: 'fallback', callId: c.id, reason: 'direct connection failed' }); }
  };
  pc.oniceconnectionstatechange = () => netLine(c);
  c.speaker = true; native('start', { speaker: true });
  callScreen();
  // if the phones cannot connect directly within a few seconds, send the audio through the server instead
  c.fbTimer = setTimeout(() => { if (S.call === c && !c.sentMedia && !c.wsAudio) { sendDiag(c, 'direct-failed-6s'); wsSend({ t: 'fallback', callId: c.id, reason: 'no direct connection after 6 s' }); } }, 6000);
  if (store.get('forceRelay', false)) wsSend({ t: 'fallback', callId: c.id, reason: 'speaker setting' });
  if (c.initiator) { const o = await pc.createOffer(); await pc.setLocalDescription(o); wsSend({ t: 'signal', callId: c.id, data: { sdp: pc.localDescription } }); }
  // messages that arrived from the other phone before we were ready
  c.ready = true;
  while (c.early.length) await applySignal(c, c.early.shift());
  setTimeout(() => { if (S.call === c && !c.sentMedia) sendDiag(c, 'not-connected-15s'); }, 15000);
  try { const wl = await navigator.wakeLock?.request('screen'); c.wakeLock = wl; } catch {}
}
async function onSignal(m) {
  const c = S.call; if (!c || c.id !== m.callId || !m.data) return;
  if (!c.ready) { c.early = c.early || []; c.early.push(m.data); return; } // keep it until the connection is set up
  await applySignal(c, m.data);
}
async function applySignal(c, d) {
  const pc = c.pc; if (!pc) return;
  try {
    if (d.sdp) {
      await pc.setRemoteDescription(d.sdp);
      if (d.sdp.type === 'offer') { const a = await pc.createAnswer(); await pc.setLocalDescription(a); wsSend({ t: 'signal', callId: c.id, data: { sdp: pc.localDescription } }); }
      for (const cand of c.pending) await pc.addIceCandidate(cand).catch(() => {});
      c.pending = [];
    } else if (d.cand) {
      if (pc.remoteDescription) await pc.addIceCandidate(d.cand).catch(() => {}); else c.pending.push(d.cand);
    }
  } catch (e) { console.error(e); c.sigError = String(e && e.message || e); }
}
/* ---------- call audio through the server (fallback) ----------
   16 kHz mono, 20 ms frames, G.711 mu-law (8 bits per sample, about 128 kbit/s each way) over the app's WebSocket */
const WORKLET = `
class Cap extends AudioWorkletProcessor { constructor(){ super(); this.b = new Float32Array(320); this.n = 0; }
  process(inp){ const ch = inp[0] && inp[0][0]; if (ch) for (let i = 0; i < ch.length; i++) { this.b[this.n++] = ch[i]; if (this.n === 320) { this.port.postMessage(this.b.slice(0)); this.n = 0; } } return true; } }
class Play extends AudioWorkletProcessor { constructor(){ super(); this.q = []; this.cur = null; this.pos = 0; this.on = false;
    this.port.onmessage = e => { this.q.push(e.data); if (this.q.length > 25) this.q.splice(0, this.q.length - 8); }; }
  process(_, out){ const o = out[0][0]; if (!this.on) { if (this.q.length < 3) { o.fill(0); return true; } this.on = true; }
    for (let i = 0; i < o.length; i++) { if (!this.cur || this.pos >= this.cur.length) { this.cur = this.q.shift(); this.pos = 0; if (!this.cur) { o.fill(0, i); this.on = false; return true; } } o[i] = this.cur[this.pos++]; }
    return true; } }
registerProcessor('dimts-cap', Cap); registerProcessor('dimts-play', Play);`;
function mulawEncode(f) {
  const out = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) {
    let x = Math.max(-1, Math.min(1, f[i])) * 32767, sign = x < 0 ? 0x80 : 0; if (sign) x = -x; x = Math.min(x + 132, 32635);
    let exp = 7; for (let m = 0x4000; (x & m) === 0 && exp > 0; m >>= 1) exp--;
    out[i] = ~(sign | (exp << 4) | ((x >> (exp + 3)) & 0x0f)) & 0xff;
  }
  return out;
}
function mulawDecode(u) {
  const out = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) { const v = ~u[i] & 0xff, sign = v & 0x80, exp = (v >> 4) & 7, man = v & 0x0f; let x = ((man << 3) + 132) << exp; x -= 132; out[i] = (sign ? -x : x) / 32768; }
  return out;
}
async function startWsAudio(c) {
  if (!c || c.wsAudio) return; c.wsAudio = true; clearTimeout(c.fbTimer);
  try { c.pc && c.pc.close(); } catch {} c.pc = null; $('remote').srcObject = null;
  try {
    const stream = await getMic();
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 }); c.wsCtx = ctx;
    try { await ctx.resume(); } catch {}
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })));
    const cap = new AudioWorkletNode(ctx, 'dimts-cap'), mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(cap); cap.connect(mute); mute.connect(ctx.destination);
    cap.port.onmessage = e => { if (S.call === c && S.ws && S.ws.readyState === 1 && S.ws.bufferedAmount < 64000) { const b = mulawEncode(e.data); c.wsSent = (c.wsSent || 0) + b.length; S.ws.send(b); } };
    const play = new AudioWorkletNode(ctx, 'dimts-play', { outputChannelCount: [1] }), an = ctx.createAnalyser(); an.fftSize = 256;
    play.connect(an); an.connect(ctx.destination); c.play = play;
    const buf = new Uint8Array(an.frequencyBinCount);
    const loop = () => { if (S.call !== c) return; an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); c.remoteLevel = Math.max((c.remoteLevel || 0) * 0.9, peak); const bar = $('rl'); if (bar) bar.style.width = Math.min(100, peak * 2) + '%'; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    c.path = 'through the server'; netLine(c);
    if (!c.sentMedia) { c.sentMedia = true; wsSend({ t: 'media', callId: c.id }); setTimeout(() => sendDiag(c, 'server-audio+8s'), 8000); }
  } catch (e) { c.sigError = 'server audio: ' + (e && e.message || e); toast('Could not start call audio on this phone', true); sendDiag(c, 'server-audio-failed'); }
}

/* what the connection is doing, shown on the call screen and sent to the server for troubleshooting */
async function stats(c) {
  if (c.wsAudio) return { conn: 'server-audio', path: 'through the server', sentBytes: c.wsSent || 0, recvBytes: c.wsRecv || 0, remoteLevel: c.remoteLevel || 0, loudspeaker: c.speaker, native: isNative(), sigError: c.sigError || null, iceServers: (c.iceServers || []).length };
  const out = { conn: c.pc?.connectionState, ice: c.pc?.iceConnectionState, signaling: c.pc?.signalingState, iceServers: (c.iceServers || []).length, relays: (c.iceServers || []).filter(x => [].concat(x.urls).some(u => /^turns?:/.test(u))).length, relayOnly: store.get('forceRelay', false), playError: c.playError || null, sigError: c.sigError || null, remoteLevel: c.remoteLevel || 0, loudspeaker: c.speaker, native: isNative() };
  try {
    const st = await c.pc.getStats(); const byId = {}; st.forEach(r => byId[r.id] = r);
    st.forEach(r => {
      if (r.type === 'candidate-pair' && (r.nominated || r.selected) && r.state === 'succeeded') { const l = byId[r.localCandidateId], rm = byId[r.remoteCandidateId]; out.path = `${l?.candidateType}/${l?.protocol} → ${rm?.candidateType}`; out.rttMs = r.currentRoundTripTime ? Math.round(r.currentRoundTripTime * 1000) : null; }
      if (r.type === 'outbound-rtp' && r.kind === 'audio') { out.sentBytes = r.bytesSent; out.sentPackets = r.packetsSent; }
      if (r.type === 'inbound-rtp' && r.kind === 'audio') { out.recvBytes = r.bytesReceived; out.recvPackets = r.packetsReceived; out.lost = r.packetsLost; out.audioLevel = r.audioLevel; }
      if (r.type === 'local-candidate') { (out.localTypes = out.localTypes || {})[r.candidateType] = 1; if (String(r.address || r.ip || '').endsWith('.local')) out.mdns = true; }
      if (r.type === 'remote-candidate') (out.remoteTypes = out.remoteTypes || {})[r.candidateType] = 1;
    });
  } catch {}
  if (out.localTypes) out.localTypes = Object.keys(out.localTypes).join(','); if (out.remoteTypes) out.remoteTypes = Object.keys(out.remoteTypes).join(',');
  return out;
}
async function sendDiag(c, stage) {
  if (!c || (!c.pc && !c.wsAudio)) return;
  const d = await stats(c); d.stage = stage; c.lastDiag = d;
  try { await api('POST', `/api/calls/${encodeURIComponent(c.id)}/diag`, d); } catch {}
}
function netLine(c) {
  const el = $('net'); if (!el || S.call !== c) return;
  if (c.wsAudio) { el.textContent = 'Connected · through the server'; return; }
  const st = c.pc?.connectionState;
  el.textContent = st === 'connected' ? `Connected${c.path ? ' · ' + c.path : ''}` : st === 'failed' ? 'Audio connection failed' : `Audio: ${st || 'starting'}…`;
}
function remoteMeter(c) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 256;
    ctx.createMediaStreamSource(c.remoteStream).connect(an); const buf = new Uint8Array(an.frequencyBinCount); c.remoteCtx = ctx;
    const loop = () => {
      if (S.call !== c) return; an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      c.remoteLevel = Math.max(c.remoteLevel * 0.9, peak); const bar = $('rl'); if (bar) bar.style.width = Math.min(100, peak * 2) + '%';
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } catch {}
}
function pickMime() { for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) if (window.MediaRecorder && MediaRecorder.isTypeSupported(t)) return t; return ''; }
function startRecording() {
  const c = S.call; if (!c || c.rec || !mic) return;
  const mime = pickMime();
  try { c.rec = new MediaRecorder(mic, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : {}); } catch (e) { toast('Recording is not supported on this phone', true); return; }
  c.chunks = []; c.recMime = c.rec.mimeType || mime || 'audio/webm';
  c.rec.ondataavailable = e => { if (e.data && e.data.size) c.chunks.push(e.data); };
  c.rec.start(1000); c.recStart = Date.now();
}
function stopRecording() {
  const c = S.call; if (!c || !c.rec) return Promise.resolve(null);
  return new Promise(res => {
    const r = c.rec; const done = () => res({ blob: new Blob(c.chunks, { type: c.recMime }), mime: c.recMime, dur: (Date.now() - c.recStart) / 1000 });
    if (r.state === 'inactive') return done();
    r.onstop = done; try { r.stop(); } catch { done(); }
  });
}
let tick, meterRaf;
function callScreen() {
  const c = S.call, p = c.peer || {};
  show('call', `<div class="full callbg"><span class="rec" id="rs">Connecting audio…</span><div class="avatar" style="width:96px;height:96px;font-size:36px;margin:22px auto 10px">${esc((p.first || '?')[0])}</div>
  <h2 style="margin:0">${esc(p.first || '')}</h2><div style="color:#c9d3df;font-size:14px">${esc(c.language || '')}</div>
  <div class="meter" id="mt">${'<i></i>'.repeat(18)}</div><div class="timer" id="tm">0:00</div><div style="color:#c9d3df;font-size:13px;min-height:20px" id="mn"></div>
  <div style="width:100%;max-width:300px;margin-top:10px;text-align:left"><div style="color:#9aa8b8;font-size:12px">Hearing ${esc(p.first || 'them')}</div><div style="height:6px;background:#ffffff1f;border-radius:3px;overflow:hidden;margin-top:4px"><div id="rl" style="height:100%;width:0;background:#6fd0a0"></div></div>
  <div id="net" style="color:#9aa8b8;font-size:12px;margin-top:6px">Audio: starting…</div></div>
  ${isNative() ? `<button type="button" id="spk" style="margin-top:12px;background:none;border:1.5px solid #ffffff40;color:#fff;border-radius:99px;padding:8px 16px;min-height:40px;font-size:13.5px;cursor:pointer">Loudspeaker on</button>` : ''}
  ${c.prompts && c.prompts.length ? `<div class="prompt" id="pr"></div>` : ''}
  <div style="width:100%;max-width:280px;margin-top:22px"><button class="btn b-end" id="hu">End call</button></div>
  <p style="color:#9aa8b8;font-size:12.5px;margin-top:16px;max-width:300px">Keep the screen on and the app open during the call.</p></div>`);
  const drawPrompt = () => { const box = $('pr'); if (!box) return; const q = c.prompts[c.pi % c.prompts.length];
    box.innerHTML = `<small>${esc(q.topic)} · idea ${c.pi % c.prompts.length + 1} of ${c.prompts.length}</small><p>${esc(q.text)}</p>${q.local ? `<p class="loc">${esc(q.local)}</p>` : ''}<button type="button" id="np">Next idea</button>`;
    $('np').onclick = () => { c.pi++; drawPrompt(); }; };
  drawPrompt(); netLine(c);
  const spk = $('spk'); if (spk) spk.onclick = async () => { c.speaker = !c.speaker; spk.textContent = c.speaker ? 'Loudspeaker on' : 'Earpiece'; await native('setSpeaker', { on: c.speaker }); };
  $('hu').onclick = () => { if (S.call && S.call.startedAt && (Date.now() - S.call.startedAt) / 1000 < (S.call.minSec || 0) && !S.call.confirmEnd) { S.call.confirmEnd = true; $('mn').textContent = 'Shorter than the minimum: this call will not be paid. Tap End call again to end.'; return; } wsSend({ t: 'hangup', callId: c.id }); };
  clearInterval(tick);
  tick = setInterval(() => {
    const cc = S.call; if (!cc || S.screen !== 'call') return clearInterval(tick);
    if (cc.pc && cc.pc.connectionState === 'connected' && !cc.path && !cc.statsBusy) { cc.statsBusy = true; stats(cc).then(d => { cc.path = d.path; cc.statsBusy = false; netLine(cc); }); }
    if (cc.startedAt) {
      const s = (Date.now() - cc.startedAt) / 1000; $('tm').textContent = mmss(s);
      $('rs').textContent = 'Recording your voice only';
      $('mn').textContent = s >= (cc.minSec || 0) ? 'Minimum reached ✓' : `${mmss((cc.minSec || 0) - s)} until the minimum`;
    }
  }, 500);
  // live microphone level so people can see they are being recorded
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 256;
    ctx.createMediaStreamSource(mic).connect(an); const buf = new Uint8Array(an.frequencyBinCount); c.meterCtx = ctx;
    const bars = [...document.querySelectorAll('#mt i')], hs = bars.map(() => 6);
    const draw = () => { if (S.screen !== 'call') return; an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); hs.shift(); hs.push(Math.max(6, Math.min(60, peak * 1.2))); bars.forEach((b, i) => b.style.height = hs[i] + 'px'); meterRaf = requestAnimationFrame(draw); };
    meterRaf = requestAnimationFrame(draw);
  } catch {}
}
function cleanupCall() {
  const c = S.call; clearInterval(tick); cancelAnimationFrame(meterRaf);
  if (!c) return;
  try { c.pc && c.pc.close(); } catch {} c.pc = null;
  try { c.meterCtx && c.meterCtx.close(); } catch {}
  try { c.remoteCtx && c.remoteCtx.close(); } catch {}
  try { c.wsCtx && c.wsCtx.close(); } catch {} c.play = null; clearTimeout(c.fbTimer);
  native('stop');
  try { c.wakeLock && c.wakeLock.release(); } catch {}
  const a = $('remote'); a.srcObject = null;
}
async function onEnded(m) {
  if (!S.call || S.call.id !== m.callId) return;
  await sendDiag(S.call, 'end');
  const rec = await stopRecording();
  cleanupCall(); releaseMic();
  const c = S.call; S.call = null;
  if (m.needsApproval && rec && rec.blob.size) {
    const item = { blob: rec.blob, mime: rec.mime, dur: rec.dur };
    memRecs[m.callId] = item; await idb.put(m.callId, item);
    approveScreen({ callId: m.callId, durationSec: m.durationSec, estimate: m.estimate, peer: c.peer, language: c.language });
  } else {
    toast(m.status === 'too_short' ? `Call ended before the ${mmss(m.minCallSec)} minimum, so it is not recorded for sale.` : m.reason === 'no_media' ? 'Audio could not connect between the phones. A connection report was sent to the server.' : 'Call ended', m.status !== 'awaiting');
    await refresh(); home();
  }
}

/* ---------------- approval and upload ---------------- */
function approveScreen(a) {
  S.pending[a.callId] = S.pending[a.callId] || { peer: a.peer, durationSec: a.durationSec, estimate: a.estimate };
  const p = a.peer || {};
  show('approve', `<div class="hd"><small>Call ended</small><div class="big">${mmss(a.durationSec)}</div><div class="hsub">with ${esc(p.first || '')} · ${esc(a.language || '')}</div></div><div class="body"><div class="card lift alert">
    <h3>Approve this call for licensing?</h3>
    <p style="font-size:14px;margin:0 0 10px">If you both approve, this recording may be licensed to AI companies to train speech technology. Your name and phone number are never shared.</p>
    <div class="row"><span class="sub">You earn if it is licensed</span><b class="num">${etb(a.estimate)}</b></div>
    <div class="row" style="margin-top:4px"><span class="sub">Split with ${esc(p.first || 'the other speaker')}</span><b>50/50</b></div>
    <div class="err" id="e"></div>
    <div class="two"><button class="btn b-no" id="dc">Decline & delete</button><button class="btn b-ok" id="ap">Approve</button></div></div>
    <div class="card"><div class="sub">Your recording stays on this phone until you both approve. If anyone declines, it is deleted.</div></div></div>`);
  const decide = async d => {
    $('ap').disabled = $('dc').disabled = true;
    try {
      const r = await api('POST', `/api/calls/${encodeURIComponent(a.callId)}/decision`, { decision: d, device: navigator.userAgent.slice(0, 120) });
      S.pending[a.callId].decision = d;
      if (r.status === 'deleted') { await dropRec(a.callId); S.pending[a.callId].status = 'deleted'; }
      else if (r.status === 'upload') { S.pending[a.callId].status = 'upload'; upload(a.callId); }
      else S.pending[a.callId].status = 'waiting';
      postScreen(a.callId);
    } catch (x) { $('e').textContent = x.message; $('ap').disabled = $('dc').disabled = false; }
  };
  $('ap').onclick = () => decide('approved'); $('dc').onclick = () => decide('declined');
}
function postScreen(id) {
  const p = S.pending[id] || {}, first = p.peer?.first || 'the other speaker';
  let title, body;
  switch (p.status) {
    case 'waiting': title = 'You approved ✓'; body = `<div class="spin"></div><p class="sub" style="text-align:center;margin:0">Waiting for ${esc(first)} to decide. If they decline, the recording is deleted.</p>`; break;
    case 'upload': case 'uploading': title = 'Both approved ✓'; body = `<p class="sub" style="margin:0">Sending your recording to the server…</p><div class="prog"><div id="pg" style="width:${p.progress || 0}%"></div></div>`; break;
    case 'uploaded': title = 'Recording sent ✓'; body = `<p class="sub" style="margin:0">Waiting for ${esc(first)}'s track, then the quality check runs.</p>`; break;
    case 'in_review': title = 'In review'; body = '<div class="spin"></div><p class="sub" style="text-align:center;margin:0">Checking sound quality…</p>'; break;
    case 'in_dataset': title = 'Accepted ✓'; body = `<p class="sub" style="margin:0">Your call passed the check and is now offered to buyers. You earn about ${etb(p.estimate)} when it is licensed.</p>`; break;
    case 'rejected': title = 'Did not pass the check'; body = '<p class="sub" style="margin:0">The recording was too quiet, too short or had too little speech. Try a quieter place next time.</p>'; break;
    case 'deleted': title = 'Recording deleted'; body = `<p class="sub" style="margin:0">${p.decision === 'declined' ? 'You declined' : esc(first) + ' declined'}. The recording was deleted from this phone and will not be offered to buyers.</p>`; break;
    case 'upload_failed': title = 'Upload failed'; body = `<p class="sub" style="margin:0">${esc(p.error || 'Could not reach the server.')}</p><div style="height:10px"></div><button class="btn b-go" id="rt">Try again</button>`; break;
    default: title = 'Saved'; body = '';
  }
  show('post', `<div class="hd"><small>Call with ${esc(first)}</small><div class="big">${esc(title)}</div></div><div class="body"><div class="card lift">${body}</div><button class="btn b-gh" id="dn">Done</button></div>`);
  $('dn').onclick = async () => { await refresh(); home(); };
  const rt = $('rt'); if (rt) rt.onclick = () => upload(id);
}
async function dropRec(id) { delete memRecs[id]; await idb.del(id); }
async function upload(id) {
  const item = memRecs[id] || await idb.get(id);
  const p = S.pending[id] || (S.pending[id] = {});
  if (p.busy || ['uploaded', 'in_review', 'in_dataset', 'rejected'].includes(p.status)) return; // already sent or sending
  p.busy = true;
  if (!item) { p.busy = false; p.status = 'upload_failed'; p.error = 'The recording is no longer on this phone.'; if (S.screen === 'post') postScreen(id); return; }
  p.status = 'uploading'; p.progress = 0; if (S.screen === 'post') postScreen(id);
  await new Promise(res => {
    const x = new XMLHttpRequest();
    x.open('POST', `${base()}/api/calls/${encodeURIComponent(id)}/upload`);
    x.setRequestHeader('Authorization', 'Bearer ' + S.token); x.setRequestHeader('Content-Type', item.mime || 'audio/webm'); x.setRequestHeader('X-Duration', String(Math.round(item.dur || 0)));
    x.upload.onprogress = e => { if (e.lengthComputable) { p.progress = Math.round(e.loaded / e.total * 100); const g = $('pg'); if (g) g.style.width = p.progress + '%'; } };
    x.onload = async () => {
      if (x.status >= 200 && x.status < 300) { if (!['in_review', 'in_dataset', 'rejected'].includes(p.status)) p.status = 'uploaded'; await dropRec(id); }
      else { let msg = 'Upload failed'; try { msg = JSON.parse(x.responseText).error; } catch {} p.status = 'upload_failed'; p.error = msg; }
      p.busy = false; if (S.screen === 'post') postScreen(id); res();
    };
    x.onerror = () => { p.busy = false; p.status = 'upload_failed'; p.error = 'Could not reach the server. Check the Wi-Fi and try again.'; if (S.screen === 'post') postScreen(id); res(); };
    x.send(item.blob);
  });
}
async function onCallStatus(m) {
  const p = S.pending[m.callId];
  if (m.status === 'upload') { if (p) p.status = 'upload'; await upload(m.callId); }
  else if (m.status === 'deleted') { await dropRec(m.callId); if (p) { p.status = 'deleted'; if (m.by === 'peer') p.decision = 'peer_declined'; } toast(m.by === 'peer' ? `${p?.peer?.first || 'The other speaker'} declined. The recording was deleted.` : 'Recording deleted'); }
  else if (m.status === 'licensed') toast(`A call was licensed: +${etb(m.amount)}`);
  else if (p) p.status = m.status;
  if (S.screen === 'post' && p) postScreen(m.callId);
  else if (!S.call) { await refresh(); rerenderTab(); }
}
// recordings left on the phone (app closed after approving): upload or clean up
async function resumeUploads() {
  const keys = await idb.keys(); if (!keys?.length) return;
  let calls = []; try { calls = (await api('GET', '/api/calls')).calls; } catch { return; }
  for (const k of keys) {
    const c = calls.find(x => x.id === k);
    if (!c || ['declined', 'too_short', 'cancelled', 'licensed', 'in_dataset', 'rejected', 'in_review'].includes(c.status)) await idb.del(k);
    else if (c.status === 'uploading' && !c.uploaded) { S.pending[k] = { peer: c.peer, estimate: c.estimate }; upload(k); }
  }
}

/* ---------------- start ---------------- */
async function boot() {
  if (!S.server) return setupScreen();
  try { S.info = await api('GET', '/api/health'); } catch { return setupScreen(`Cannot reach the server at ${S.server}. Is the laptop on and on the same Wi-Fi?`); }
  if (!S.token) return welcome();
  connectWs(); await refresh(); if (S.token) { home(); resumeUploads(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token && (!S.ws || S.ws.readyState > 1)) connectWs(); });
boot();
})();
