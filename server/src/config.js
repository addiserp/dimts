import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(env.PORT, 8080),
  host: env.HOST || '0.0.0.0',
  dataDir: path.resolve(root, env.DATA_DIR || 'data'),
  adminPin: env.ADMIN_PIN || '1234',

  // Call rules. Production plan: 10 minutes minimum. Short default for room-to-room testing.
  minCallSec: num(env.MIN_CALL_SEC, 60),
  maxCallSec: num(env.MAX_CALL_SEC, 7200),
  matchAcceptSec: num(env.MATCH_ACCEPT_SEC, 30),

  // Money
  minWithdrawEtb: num(env.MIN_WITHDRAW_ETB, 200),
  // ETB paid to the two speakers together per accepted hour, split 50/50, unless a license sets its own rate
  payRates: {
    'Amharic': 450, 'Afaan Oromo': 520, 'Tigrinya': 560, 'Af-Somali': 560, 'Sidaamu Afoo': 600, 'Wolaytta': 600
  },
  languages: ['Amharic', 'Afaan Oromo', 'Tigrinya', 'Af-Somali', 'Sidaamu Afoo', 'Wolaytta'],

  consentFormVersion: 'v1.0',

  // Call audio over the internet. Same Wi-Fi needs none of this; across the internet the phones need
  // STUN to find their public address and, behind mobile-network NAT, a TURN relay.
  ice: {
    stun: (env.STUN_URLS || 'stun:stun.cloudflare.com:3478,stun:stun.l.google.com:19302').split(',').map(s => s.trim()).filter(Boolean),
    // Cloudflare Realtime TURN: short-lived credentials generated per call (first 1,000 GB a month free)
    cfTurnKeyId: env.CF_TURN_KEY_ID || '',
    cfTurnApiToken: env.CF_TURN_API_TOKEN || '',
    // or any TURN server with fixed credentials (coturn, Metered, ...)
    turnUrls: (env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean),
    turnUsername: env.TURN_USERNAME || '',
    turnCredential: env.TURN_CREDENTIAL || '',
    // built-in relay on the laptop for phones on the same network that cannot reach each other
    // (Wi-Fi client isolation, hidden local addresses). Set LAN_TURN=0 to turn it off.
    lanTurn: env.LAN_TURN !== '0',
    lanTurnPort: num(env.LAN_TURN_PORT, 3478),
    lanTurnAddress: env.LAN_TURN_ADDRESS || '' // force the address phones use for the laptop relay (normally detected)
  },
  approvalScreenVersion: 'v1.0',

  // telebirr: "simulator" (default, for local tests) or "telebirr" (real gateway, needs Ethio telecom credentials)
  telebirr: {
    mode: env.TELEBIRR_MODE || 'simulator',
    baseUrl: env.TELEBIRR_BASE_URL || '',            // e.g. the testbed gateway URL Ethio telecom issues
    fabricAppId: env.TELEBIRR_FABRIC_APP_ID || '',
    appSecret: env.TELEBIRR_APP_SECRET || '',
    merchantAppId: env.TELEBIRR_MERCHANT_APP_ID || '',
    shortCode: env.TELEBIRR_SHORT_CODE || '',
    privateKeyPath: env.TELEBIRR_PRIVATE_KEY_PATH || '', // our RSA private key (PEM) registered with telebirr
    telebirrPublicKeyPath: env.TELEBIRR_PUBLIC_KEY_PATH || '', // telebirr's public key, to verify notifications
    payoutPath: env.TELEBIRR_PAYOUT_PATH || '',      // B2C transfer endpoint path, from Ethio telecom's B2C documentation
    notifyUrl: env.TELEBIRR_NOTIFY_URL || '',
    simDelayMs: num(env.TELEBIRR_SIM_DELAY_MS, 1500)
  }
};
