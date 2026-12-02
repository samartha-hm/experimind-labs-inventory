'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShoppingBag } from 'lucide-react';
import { useCartStore } from '@/store/useCartStore';
import { useHydrated } from '@/utils/useHydrated';

export default function Header() {
  const path = usePathname();
  const ready = useHydrated();
  const count = useCartStore(s => s.items.reduce((sum, row) => sum + row.quantity, 0));
  const links = [['/catalog','Catalog'],['/institutional-quote','School orders'],['/track','Track order'],['/account','My details']];
  return <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8">
    <Link href="/" className="text-xl font-bold tracking-tight text-slate-900">ExperiMind <span className="text-indigo-700">Labs</span></Link>
    <nav aria-label="Store" className="order-last flex w-full flex-wrap items-center gap-x-5 gap-y-1 text-sm sm:order-none sm:w-auto">{links.map(([href,label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined} className="py-2 font-medium hover:underline aria-[current=page]:text-indigo-700">{label}</Link>)}</nav>
    <Link href="/cart" className="flex items-center gap-2 rounded-lg border px-3 py-2 font-medium"><ShoppingBag size={18} aria-hidden/>Cart{ready && count > 0 ? ' (' + count + ')' : ''}</Link>
  </div></header>;
}
