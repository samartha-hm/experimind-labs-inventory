'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ShopOrder } from '@/types/catalog';
import UpiPaymentLink from '@/components/UpiPaymentLink';
import { formatPrice } from '@/components/ProductCard';

function Tracking() {
  const params = useSearchParams();
  const [ref, setRef] = useState(params.get('orderId') || params.get('id') || '');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<ShopOrder | null>(null);
  return <div className="mx-auto max-w-2xl space-y-6 px-5 py-12"><h1 className="text-4xl font-semibold">Track your order</h1>
    <p>Enter the order reference and the email or full phone number used at checkout.</p>
    <form className="grid gap-4 rounded-2xl border bg-white p-6" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError(''); setOrder(null);
      try {
        const query = new URLSearchParams({ orderId: ref.trim(), contact: contact.trim() });
        const response = await fetch('/api/v1/orders/track?' + query, {cache:'no-store'});
        if (!response.ok) throw new Error(response.status === 404 ? 'No matching order. Check both details and try again.' : 'Order lookup is unavailable. Try again.');
        setOrder(await response.json());
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'Order lookup failed.'); }
      finally { setBusy(false); }
    }}>
      <label className="grid gap-1">Order reference<input required value={ref} onChange={e => setRef(e.target.value)} className="rounded-lg border p-3"/></label>
      <label className="grid gap-1">Checkout email or phone<input required value={contact} onChange={e => setContact(e.target.value)} className="rounded-lg border p-3"/></label>
      <button disabled={busy} className="rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white">{busy ? 'Looking up order…' : 'Find order'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
    {order && <section aria-live="polite" className="grid gap-3 rounded-2xl border bg-white p-6"><h2 className="text-xl font-semibold">Order {order.order_number || order.id}</h2>
      <p>Status · {order.status.replaceAll('_',' ')}</p>
      {order.carrier && <p>Carrier · {order.carrier}</p>}{order.tracking_number && <p>Tracking number · {order.tracking_number}</p>}
      {order.invoice_number && <p>Invoice · {order.invoice_number}</p>}
      <ul className="divide-y">{order.lines?.map(row => <li key={row.id} className="flex justify-between gap-3 py-2"><span>{row.item_name} × {row.quantity}</span><span>{formatPrice(row.quantity * row.unit_price)}</span></li>)}</ul>
      <strong>Total · {formatPrice(Number(order.total_amount))}</strong><UpiPaymentLink order={order}/>
      <button onClick={() => window.print()} className="justify-self-start underline print:hidden">Print order details</button>
    </section>}
  </div>;
}

export default function TrackingPage() {
  return <Suspense fallback={<p>Loading order lookup…</p>}><Tracking/></Suspense>;
}
