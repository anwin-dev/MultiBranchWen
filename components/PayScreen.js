'use client';
import { useEffect, useState } from 'react';

const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');

// The customer's side of the till QR, for the UPI chapter. Opening it marks the demo bill paid
// on the big screen. It is not a payment page: no UPI app, no account, no money.
export default function PayScreen({ id, total, items, initial }) {
  const [state, setState] = useState(initial === 'waiting' ? 'paying' : initial);
  const [amount, setAmount] = useState(total);

  useEffect(() => {
    if (initial !== 'waiting') return;
    let gone = false;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/pay/${id}`, { method: 'POST', cache: 'no-store' });
        const j = await r.json();
        if (gone) return;
        if (j.total) setAmount(j.total);
        setState(j.status === 'paid' ? 'paid' : j.status === 'closed' ? 'closed' : j.status === 'error' ? 'error' : 'gone');
        if (j.status === 'paid') navigator.vibrate?.([30, 40, 60]);
      } catch { if (!gone) setState('error'); }
    }, reduce ? 200 : 1100);
    return () => { gone = true; clearTimeout(t); };
  }, [id, initial]);

  const paid = state === 'paid';
  const msg = {
    paying: ['Paying…', 'Hold on a moment.'],
    paid: ['Paid ' + (amount ? inr(amount) : ''), 'Now look at the big screen: the bill just marked itself paid.'],
    closed: ['This QR has closed', 'A till QR closes when the bill is cancelled, or by itself after 10 minutes. Make a new one on the RainTech site to try again.'],
    gone: ['This QR is not active', 'Make a new one in the UPI chapter of the RainTech site and scan it again.'],
    error: ['Could not reach the shop', 'Check your internet and scan the QR again.'],
  }[state] || ['', ''];

  return (
    <main className="pay">
      <p className="pay-demo"><b>This is what your customer sees</b><small>Demo · no money moves</small></p>

      <section className={'pay-card is-' + state} aria-live="polite">
        <div className="pay-shop">
          <span className="pay-av" aria-hidden="true">RT</span>
          <div><b>RainTech demo shop</b><small>Counter 2 · bill by UPI</small></div>
        </div>
        {amount ? <p className="pay-amt">{inr(amount)}</p> : null}
        {amount ? <p className="pay-sub">{items} item{items === 1 ? '' : 's'} on the bill</p> : null}

        <div className="pay-state">
          <span className="pay-icon" aria-hidden="true">
            {paid ? (
              <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" /><path d="M14 25l7 7 13-15" /></svg>
            ) : state === 'paying' ? <i className="pay-spin" /> : (
              <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" /><path d="M24 14v13M24 33v.5" /></svg>
            )}
          </span>
          <h1>{msg[0]}</h1>
          <p>{msg[1]}</p>
        </div>
      </section>

      <p className="pay-foot">
        At a real till the customer pays here in their own UPI app, the money goes to the shop&apos;s account, and the bill marks itself paid. This page is only a demo on the RainTech site.
      </p>
      <a className="pay-back" href="/#c2">See the RainTech platform</a>
    </main>
  );
}
