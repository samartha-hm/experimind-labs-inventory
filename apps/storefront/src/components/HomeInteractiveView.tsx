import Link from 'next/link';
import type { CatalogProduct } from '@/types/catalog';
import ProductCard from './ProductCard';

export default function HomeInteractiveView({ featuredProducts }: { featuredProducts: CatalogProduct[] }) {
  return <div className="mx-auto max-w-7xl space-y-12 px-4 py-6 sm:px-8 sm:py-10">
    <section className="rounded-3xl bg-slate-900 p-8 text-white sm:p-16">
      <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">Hands-on STEM kits for the classroom</h1>
      <p className="mt-5 max-w-xl text-lg text-slate-200">Explore teaching materials, check available quantities and plan your next lab order.</p>
      <div className="mt-8 flex flex-wrap gap-4"><Link href="/catalog" className="rounded-lg bg-white px-5 py-3 font-semibold text-slate-900">Browse kits</Link><Link href="/institutional-quote" className="rounded-lg border border-slate-500 px-5 py-3 font-semibold">Plan a school order</Link></div>
    </section>
    <section><div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-2xl font-semibold">From the catalog</h2><Link className="text-indigo-700 underline" href="/catalog">View all</Link></div>
      {featuredProducts.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{featuredProducts.map(product => <ProductCard key={product.id} product={product}/>)}</div> : <p>No products are listed yet.</p>}
    </section>
  </div>;
}
