import PayScreen from '../../../../components/PayScreen';
import { getSession } from '../../../../lib/payStore';

// always read the live session, never a cached copy
export const dynamic = 'force-dynamic';

export default async function PayPage({ params }) {
  const { id } = await params;
  let s = null;
  try { s = await getSession(id); } catch (e) { console.error('[pay demo]', e); }
  return <PayScreen id={id} total={s ? s.total : null} items={s ? s.n : 0} initial={s ? s.status : 'gone'} />;
}
