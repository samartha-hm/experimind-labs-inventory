'use client';
import { useState } from 'react';
import Link from 'next/link';

export default function QuotePage() {
  const [organization, setOrganization] = useState('');
  const [items, setItems] = useState('');
  return <div className="mx-auto max-w-3xl space-y-6 px-5 py-12">
    <h1 className="text-4xl font-semibold tracking-tight">Institutional quote request</h1>
    <p className="text-slate-600">List the products and quantities your school needs. Your email app will open with a draft for you to review and send.</p>
    <Link href="/catalog" className="text-indigo-700 underline">Browse the product catalog</Link>
    <form className="mt-6 grid gap-6 rounded-2xl border border-slate-200 bg-white p-6" onSubmit={event => {
      event.preventDefault();
      const params = new URLSearchParams({ subject: 'Institutional quote request from ' + organization.trim(), body: organization.trim() + '\n\nRequested products and quantities\n' + items.trim() });
      window.location.href = 'mailto:support@experimindlabs.com?' + params.toString().replace(/\+/g, '%20');
    }}>
      <label className="grid gap-2 font-medium">Institution name<input required maxLength={160} value={organization} onChange={e => setOrganization(e.target.value)} className="rounded-lg border p-3"/></label>
      <label className="grid gap-2 font-medium">Products and quantities<textarea required maxLength={1800} rows={6} value={items} onChange={e => setItems(e.target.value)} className="rounded-lg border p-3" /></label>
      <button className="justify-self-start rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white">Prepare email</button>
      <p className="text-sm text-slate-600">You can also send your list to support@experimindlabs.com.</p>
    </form>
  </div>;
}
