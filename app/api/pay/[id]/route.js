// GET: the big screen asks whether the phone has opened the demo page yet.
// POST: the demo page on the phone marks the session paid. Nothing is charged.
// DELETE: the big screen cancelled the QR, so a late scan shows it as closed.
import { closeSession, getSession, paySession } from '../../../../lib/payStore';

const noStore = { 'Cache-Control': 'no-store' };

async function answer(work) {
  try {
    return Response.json((await work()) || { status: 'gone' }, { headers: noStore });
  } catch (e) {
    console.error('[pay demo]', e);
    return Response.json({ status: 'error' }, { status: 503, headers: noStore });
  }
}

export async function GET(_request, ctx) {
  const { id } = await ctx.params;
  return answer(() => getSession(id));
}

export async function POST(_request, ctx) {
  const { id } = await ctx.params;
  return answer(() => paySession(id));
}

export async function DELETE(_request, ctx) {
  const { id } = await ctx.params;
  try { await closeSession(id); } catch (e) { console.error('[pay demo]', e); }
  return new Response(null, { status: 204, headers: noStore });
}
