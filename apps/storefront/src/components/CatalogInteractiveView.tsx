'use client';
import { useState } from 'react';
import Link from 'next/link';
import ProductCard from './ProductCard';
import type { CatalogProduct } from '@/types/catalog';

interface Props {
  products: CatalogProduct[];
  categories: { name: string; count: number }[];
  activeCategory: string;
  searchQuery: string;
}

export default function CatalogInteractiveView({ products, categories, activeCategory, searchQuery }: Props) {
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState('catalog');
  const results = products.filter(product => !inStock || product.stockQty > 0);
  if (sort === 'price') results.sort((a,b) => a.basePrice - b.basePrice);
  if (sort === 'name') results.sort((a,b) => a.name.localeCompare(b.name));
  return <div className="mx-auto max-w-7xl space-y-7 px-4 py-10 sm:px-8">
    <h1 className="text-4xl font-semibold tracking-tight">Product catalog</h1>
    <form action="/catalog" className="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <label className="grid min-w-0 flex-1 gap-1 text-sm">Find a product<input name="q" type="search" defaultValue={searchQuery} className="min-w-0 rounded-lg border p-3"/></label>
      <label className="grid max-w-full gap-1 text-sm">Category<select name="category" defaultValue={activeCategory} className="max-w-full rounded-lg border p-3"><option value="all">All categories</option>{categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
      <button className="rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white">Search</button>
    </form>
    <section aria-label="Catalog results"><div className="mb-5 flex flex-wrap items-center gap-5 text-sm">
      <strong role="status">{results.length} products</strong><label><input type="checkbox" checked={inStock} onChange={e => setInStock(e.target.checked)}/> In stock only</label>
      <label>Sort by <select value={sort} onChange={e => setSort(e.target.value)} className="rounded border bg-white p-2"><option value="catalog">Catalog order</option><option value="name">Name</option><option value="price">Price, low to high</option></select></label></div>
      {results.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{results.map(product => <ProductCard key={product.id} product={product}/>)}</div> : <p>No matching products. <Link className="text-indigo-700 underline" href="/catalog" onClick={() => setInStock(false)}>Clear filters</Link></p>}
    </section>
  </div>;
}
