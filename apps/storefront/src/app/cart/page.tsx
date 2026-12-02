'use client';
import Link from 'next/link';
import { useCartStore } from '@/store/useCartStore';
import { useHydrated } from '@/utils/useHydrated';
import { formatPrice } from '@/components/ProductCard';

export default function CartPage() {
  const ready = useHydrated();
  const { items, removeItem, updateQuantity, total } = useCartStore();
  const subtotal = total();
  const shipping = subtotal >= 999 ? 0 : 99;
  return <div className="mx-auto max-w-5xl space-y-6 px-5 py-10"><h1 className="text-4xl font-semibold">Your cart</h1>
    {!ready ? <p>Loading cart…</p> : items.length === 0 ? <p>Your cart is empty. <Link className="text-indigo-700 underline" href="/catalog">Browse products</Link></p> :
    <div className="grid items-start gap-6 md:grid-cols-[2fr_1fr]"><ul className="divide-y rounded-2xl border bg-white px-5">{items.map(row => <li key={row.id} className="grid gap-2 py-5">
      <Link href={'/product/' + encodeURIComponent(row.id)} className="font-semibold hover:underline">{row.name}</Link><p className="text-sm">{formatPrice(row.price)} each</p>
      <div className="flex flex-wrap items-center gap-3"><button aria-label={'Decrease quantity of ' + row.name} disabled={row.quantity <= 1} onClick={() => updateQuantity(row.id,row.quantity-1)} className="rounded border px-3 py-2 disabled:opacity-40">−</button>
        <span>{row.quantity}</span><button aria-label={'Increase quantity of ' + row.name} disabled={row.quantity >= (row.maxStock ?? 99)} onClick={() => updateQuantity(row.id,row.quantity+1)} className="rounded border px-3 py-2 disabled:opacity-40">+</button>
        <button onClick={() => removeItem(row.id)} className="text-sm underline">Remove</button><strong className="ml-auto">{formatPrice(row.quantity * row.price)}</strong></div>
    </li>)}</ul>
    <section className="grid gap-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-semibold">Order summary</h2>
      <p className="flex justify-between">Subtotal <span>{formatPrice(subtotal)}</span></p><p className="flex justify-between">Shipping <span>{formatPrice(shipping)}</span></p>
      <p className="flex justify-between border-t pt-3 font-semibold">Estimated total <span>{formatPrice(subtotal + shipping)}</span></p>
      <Link className="rounded-lg bg-indigo-700 px-5 py-3 text-center font-semibold text-white" href="/checkout">Continue to checkout</Link></section></div>}
  </div>;
}
