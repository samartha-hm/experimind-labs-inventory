'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const emptyDetails = { name: '', email: '', phone: '', addressLine: '', city: '', state: '', pincode: '' };
const labels = { name: 'Name', email: 'Email', phone: 'Phone', addressLine: 'Street address', city: 'City', state: 'State', pincode: 'PIN code' };
type Field = keyof typeof emptyDetails;
type SavedAddress = Partial<typeof emptyDetails> & { id?: string; isDefault?: boolean };

export default function CustomerDetails() {
  const [details, setDetails] = useState(emptyDetails);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selected, setSelected] = useState(-1);
  const [orders, setOrders] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const stored = JSON.parse(localStorage.getItem('experimind_saved_addresses') || '[]');
        const list: SavedAddress[] = Array.isArray(stored) ? stored.filter(a => a && typeof a.addressLine === 'string') : [];
        const index = list.length ? Math.max(0, list.findIndex(a => a.isDefault)) : -1;
        setSelected(index);
        setAddresses(list);
        setDetails({ ...emptyDetails, ...list[index], name: localStorage.getItem('experimind_customer_name') || list[index]?.name || '', email: localStorage.getItem('experimind_customer_email') || '', phone: localStorage.getItem('experimind_customer_phone') || list[index]?.phone || '' });
        const recent = JSON.parse(localStorage.getItem('experimind_recent_orders') || '[]');
        if (Array.isArray(recent)) setOrders(recent.map(row => row?.order_number || row?.id).filter(ref => typeof ref === 'string').slice(0,10));
      } catch { setStatus('Saved details could not be loaded.'); }
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return <div className="mx-auto max-w-4xl space-y-8 px-5 py-10"><h1 className="text-4xl font-semibold">My checkout details</h1>
    <p className="text-slate-600">Save your contact details and delivery address on this device to fill in your next checkout.</p>
    <form className="grid gap-4 rounded-2xl border bg-white p-6 sm:grid-cols-2" onSubmit={e => {
      e.preventDefault();
      const row = { ...details, isDefault: true };
      const next = addresses.map((a,i) => i === selected ? { ...a, ...row } : { ...a, isDefault: false });
      if (selected < 0) next.push(row);
      try {
        localStorage.setItem('experimind_saved_addresses', JSON.stringify(next));
        for (const key of ['email','name','phone'] as const) localStorage.setItem('experimind_customer_' + key, details[key].trim());
        setAddresses(next); if (selected < 0) setSelected(next.length-1);
        setStatus('Saved on this device. This address will be used at checkout.');
      } catch { setStatus('This browser could not save your details.'); }
    }}>
      {!!addresses.length && <label className="grid gap-1 sm:col-span-2">Delivery address<select className="rounded-lg border p-3" value={selected} onChange={e => {
        const index = Number(e.target.value); setSelected(index); setStatus('');
        setDetails({ ...emptyDetails, name: details.name, phone: details.phone, ...addresses[index], email: details.email });
      }}>{addresses.map((a,i) => <option key={i} value={i}>{a.addressLine}</option>)}<option value={-1}>New address</option></select></label>}
      {(Object.keys(labels) as Field[]).map(key => <label key={key} className="grid gap-1 text-sm">{labels[key]}<input required type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} pattern={key === 'pincode' ? '[1-9][0-9]{5}' : undefined} value={details[key] || ''} onChange={e => setDetails({ ...details, [key]: e.target.value })} className="rounded-lg border p-3"/></label>)}
      <div className="sm:col-span-2"><button disabled={!ready} className="rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white">Save for checkout</button></div><p role="status" className="sm:col-span-2">{status}</p>
    </form>
    <section className="space-y-3"><h2 className="text-2xl font-semibold">Recent orders on this device</h2>
      {orders.map(ref => <Link className="block text-indigo-700 underline" key={ref} href={'/track?orderId=' + encodeURIComponent(ref)}>{ref}</Link>)}
      {!orders.length && <p>No order references saved here.</p>}<Link className="inline-block text-indigo-700 underline" href="/track">Look up an order</Link>
    </section>
  </div>;
}
