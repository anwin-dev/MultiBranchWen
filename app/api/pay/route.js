// Starts a demo "scan to pay" session for the UPI chapter. No money is involved.
import { createSession, publicBase, TTL_MS } from '../../../lib/payStore';

const noStore = { 'Cache-Control': 'no-store' };

export async function POST(request) {
  let body = {};
  try { body = await request.json(); } catch {}
  try {
    const id = await createSession(body);
    return Response.json({ id, url: `${publicBase(request)}/pay/${id}`, ttl: TTL_MS / 1000 }, { headers: noStore });
  } catch (e) {
    console.error('[pay demo]', e);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: noStore });
  }
}
