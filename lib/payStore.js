// Demo "scan to pay" sessions for the UPI chapter.
// Nothing here is a payment: a session is only a flag that flips when the visitor's phone opens /pay/<id>.
// Sessions close after 10 minutes, like the till's QR.
//
// Where they live: on Vercel the big screen and the phone can reach different server instances, so the
// sessions go to Upstash Redis (connect "Upstash for Redis" to the project in the Vercel Marketplace; it sets
// KV_REST_API_URL and KV_REST_API_TOKEN). Without those variables, as in local dev, they stay in this
// server's memory.
import { randomBytes } from 'node:crypto';
import os from 'node:os';

export const TTL_MS = 10 * 60 * 1000;
const MAX = 2000;
const ABC = 'abcdefghijkmnpqrstuvwxyz23456789';
const ID_RE = /^[a-z2-9]{10}$/;

const R_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const R_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd) {
  const r = await fetch(R_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${R_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Upstash: ' + (j.error || r.status));
  return j.result;
}

const KEY = id => 'paydemo:' + id;
const EXPIRE_S = String(Math.ceil(TTL_MS / 1000) + 120);

const shared = {
  async get(id) { const v = await redis(['GET', KEY(id)]); return v ? JSON.parse(v) : null; },
  async put(id, s) { await redis(['SET', KEY(id), JSON.stringify(s), 'EX', EXPIRE_S]); },
};

const mem = globalThis.__rtPayDemo ??= new Map();
const local = {
  async get(id) { return mem.get(id) || null; },
  async put(id, s) {
    const now = Date.now();
    for (const [k, v] of mem) if (now - v.created > TTL_MS + 60_000) mem.delete(k);
    mem.set(id, s);
    while (mem.size > MAX) mem.delete(mem.keys().next().value);
  },
};

const store = R_URL && R_TOKEN ? shared : local;
if (store === local && process.env.VERCEL && !globalThis.__rtPayWarned) {
  globalThis.__rtPayWarned = true;
  console.warn('[pay demo] No Upstash Redis variables (KV_REST_API_URL / KV_REST_API_TOKEN): the phone and the big screen may not see each other.');
}

const newId = () => Array.from(randomBytes(10), b => ABC[b & 31]).join('');
const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);

function view(s) {
  const left = Math.max(0, s.created + TTL_MS - Date.now());
  return { status: s.paidAt ? 'paid' : left ? 'waiting' : 'closed', total: s.total, n: s.n, left: Math.ceil(left / 1000) };
}

export async function createSession({ total, n } = {}) {
  const id = newId();
  await store.put(id, { total: num(total, 1, 1_000_000, 1268), n: num(n, 1, 99, 5), created: Date.now(), paidAt: 0 });
  return id;
}

export async function getSession(id) {
  if (!ID_RE.test(id || '')) return null;
  const s = await store.get(id);
  return s ? view(s) : null;
}

export async function paySession(id) {
  if (!ID_RE.test(id || '')) return null;
  const s = await store.get(id);
  if (!s) return null;
  if (!s.paidAt && view(s).status === 'waiting') { s.paidAt = Date.now(); await store.put(id, s); }
  return view(s);
}

// the big screen gave up on this QR (cancelled, or the visitor scrolled on): it can no longer be paid
export async function closeSession(id) {
  if (!ID_RE.test(id || '')) return;
  const s = await store.get(id);
  if (s && !s.paidAt) { s.created = Date.now() - TTL_MS; await store.put(id, s); }
}

// The address a phone should open. On the dev machine "localhost" means nothing to a phone,
// so in development it is swapped for this computer's Wi-Fi address.
export function publicBase(request) {
  const env = process.env.PAY_DEMO_ORIGIN;
  if (env) return env.replace(/\/+$/, '');
  const h = request.headers;
  const proto = (h.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '')).split(',')[0].trim();
  const host = (h.get('x-forwarded-host') || h.get('host') || new URL(request.url).host).split(',')[0].trim();
  const u = new URL(`${proto}://${host}`);
  if (process.env.NODE_ENV === 'development' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) {
    const ip = lanAddress();
    if (ip) u.hostname = ip;
  }
  return u.origin;
}

function lanAddress() {
  const all = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  return all.find(a => a.startsWith('192.168.')) || all.find(a => a.startsWith('10.')) || all.find(a => /^172\.(1[6-9]|2\d|3[01])\./.test(a)) || '';
}
