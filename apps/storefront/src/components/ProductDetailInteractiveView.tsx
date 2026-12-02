'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { CatalogProduct } from '@/types/catalog';
import { useCartStore } from '@/store/useCartStore';
import SafeProductImage from './SafeProductImage';
import { formatPrice } from './ProductCard';

export default function ProductDetailInteractiveView({ product }: { product: CatalogProduct }) {
  const [quantity, setQuantity] = useState('1');
  const [message, setMessage] = useState('');
  const addItem = useCartStore(state => state.addItem);
  const available = product.stockQty > 0 && product.basePrice > 0;
  return <section className="grid items-start gap-8 md:grid-cols-2 md:gap-14">
    <div className="aspect-square overflow-hidden rounded-3xl border border-slate-200 bg-slate-50"><SafeProductImage src={product.imageUrl} alt={product.name} category={product.category}/></div>
    <div className="space-y-5 py-2"><p className="text-sm text-slate-600">{product.category} · {product.sku}</p>
      <h1 className="text-4xl font-semibold tracking-tight">{product.name}</h1>
      <p className="text-2xl font-medium">{product.basePrice > 0 ? formatPrice(product.basePrice) : 'Price on request'}</p>
      {product.description && <p className="whitespace-pre-line text-slate-700">{product.description}</p>}
      <p>{product.stockQty > 0 ? product.stockQty + ' available to order' : 'Out of stock'}</p>
      {available && <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const result = addItem({ id: product.id, name: product.name, price: product.basePrice, sku: product.sku, imageUrl: product.imageUrl, category: product.category, maxStock: product.stockQty, quantity: Number(quantity) });
        setMessage(result.success ? 'Added to your cart.' : result.message || 'Unable to add item.');
      }}>
        <label className="grid gap-1 text-sm">Quantity<input type="number" min="1" max={product.stockQty} required value={quantity} onChange={e => setQuantity(e.target.value)} className="w-24 rounded-lg border p-3"/></label>
        <button className="rounded-lg bg-indigo-700 px-6 py-3 font-semibold text-white">Add to cart</button>
        <Link href="/cart" className="p-3 text-indigo-700 underline">View cart</Link>
      </form>}
      <p role="status">{message}</p><Link className="text-indigo-700 underline" href="/institutional-quote">Request an institutional quote</Link>
    </div>
  </section>;
}
