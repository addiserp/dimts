// telebirr payment gateway used for speaker withdrawals (business-to-customer transfers).
//
// Two modes:
//   simulator  - default for local tests. A withdrawal completes after a short delay with a SIM reference.
//   telebirr   - real gateway. Uses the fabric token + RSA-signed request pattern from telebirr's
//                public mini app / H5 documentation. The B2C transfer endpoint and its field names are
//                NOT in the public docs: set TELEBIRR_PAYOUT_PATH and confirm the biz_content fields
//                against the B2C documentation Ethio telecom gives you before going live.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { config } from './config.js';

const T = config.telebirr;
const nonce = () => crypto.randomBytes(16).toString('hex');
const ts = () => String(Math.floor(Date.now() / 1000));

// telebirr signs all request fields except sign/sign_type, sorted by key, nested biz_content flattened, joined as k=v&k=v
export function signString(req) {
  const flat = {};
  for (const [k, v] of Object.entries(req)) {
    if (k === 'sign' || k === 'sign_type' || v === undefined || v === null || v === '') continue;
    if (k === 'biz_content' && typeof v === 'object') {
      for (const [bk, bv] of Object.entries(v)) if (bv !== undefined && bv !== null && bv !== '') flat[bk] = bv;
    } else flat[k] = v;
  }
  return Object.keys(flat).sort().map(k => `${k}=${typeof flat[k] === 'object' ? JSON.stringify(flat[k]) : flat[k]}`).join('&');
}
export function sign(req, privateKeyPem) {
  const padding = process.env.TELEBIRR_SIGN_PADDING === 'pkcs1' ? crypto.constants.RSA_PKCS1_PADDING : crypto.constants.RSA_PKCS1_PSS_PADDING;
  return crypto.sign('sha256', Buffer.from(signString(req)), { key: privateKeyPem, padding, saltLength: 32 }).toString('base64');
}
export function verify(req, signature, publicKeyPem) {
  const padding = process.env.TELEBIRR_SIGN_PADDING === 'pkcs1' ? crypto.constants.RSA_PKCS1_PADDING : crypto.constants.RSA_PKCS1_PSS_PADDING;
  return crypto.verify('sha256', Buffer.from(signString(req)), { key: publicKeyPem, padding, saltLength: 32 }, Buffer.from(signature, 'base64'));
}

let fabric = { token: null, exp: 0 };
async function fabricToken() {
  if (fabric.token && Date.now() < fabric.exp) return fabric.token;
  const r = await fetch(`${T.baseUrl}/payment/v1/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-APP-Key': T.fabricAppId },
    body: JSON.stringify({ appSecret: T.appSecret })
  });
  const j = await r.json();
  if (!j.token) throw new Error('telebirr token failed: ' + JSON.stringify(j));
  fabric = { token: j.token, exp: Date.now() + 50 * 60e3 };
  return fabric.token;
}

export function describe() {
  if (T.mode !== 'telebirr') return { mode: 'simulator', ready: true };
  const missing = ['baseUrl', 'fabricAppId', 'appSecret', 'merchantAppId', 'shortCode', 'privateKeyPath', 'payoutPath'].filter(k => !T[k]);
  return { mode: 'telebirr', ready: missing.length === 0, missing };
}

/**
 * Send money from the business account to a speaker's telebirr wallet.
 * Resolves { status: 'completed' | 'pending' | 'failed', ref, error }.
 * 'pending' means the result will arrive at /api/telebirr/notify.
 */
export async function payout({ withdrawalId, phone, amount, title }) {
  if (T.mode !== 'telebirr') {
    await new Promise(r => setTimeout(r, T.simDelayMs));
    return { status: 'completed', ref: 'SIM' + crypto.randomBytes(4).toString('hex').toUpperCase() };
  }
  const d = describe();
  if (!d.ready) return { status: 'failed', error: 'telebirr not configured: missing ' + d.missing.join(', ') };
  try {
    const token = await fabricToken();
    const req = {
      timestamp: ts(), nonce_str: nonce(), method: 'payment.b2c', version: '1.0', sign_type: 'SHA256WithRSA',
      biz_content: {
        appid: T.merchantAppId, merch_code: T.shortCode, merch_order_id: withdrawalId,
        trans_currency: 'ETB', total_amount: amount.toFixed(2), payee_identifier: phone,
        payee_identifier_type: '01', title: title || 'Dimts earnings', notify_url: T.notifyUrl
      }
    };
    req.sign = sign(req, fs.readFileSync(T.privateKeyPath, 'utf8'));
    const r = await fetch(`${T.baseUrl}${T.payoutPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-APP-Key': T.fabricAppId, Authorization: token },
      body: JSON.stringify(req)
    });
    const j = await r.json();
    const res = j.biz_content || j;
    if (j.result === 'SUCCESS' || res.trade_status === 'Completed') return { status: 'completed', ref: res.trans_id || res.payment_order_id || null };
    if (res.trade_status === 'Pending' || res.trade_status === 'Processing') return { status: 'pending', ref: res.payment_order_id || null };
    return { status: 'failed', error: j.msg || j.errorMsg || JSON.stringify(j).slice(0, 300) };
  } catch (e) {
    return { status: 'failed', error: String(e.message || e) };
  }
}

/** Parse and verify a notification telebirr posts to notify_url. */
export function parseNotify(body) {
  if (T.mode !== 'telebirr') return { ok: true, orderId: body.merch_order_id, status: body.trade_status, ref: body.trans_id };
  if (!T.telebirrPublicKeyPath) return { ok: false, error: 'telebirr public key not configured' };
  const ok = body.sign && verify(body, body.sign, fs.readFileSync(T.telebirrPublicKeyPath, 'utf8'));
  return { ok, orderId: body.merch_order_id, status: body.trade_status, ref: body.trans_id };
}
