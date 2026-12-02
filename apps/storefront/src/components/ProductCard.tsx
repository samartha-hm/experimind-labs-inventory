import Link from 'next/link';
import type { CatalogProduct } from '@/types/catalog';
import SafeProductImage from './SafeProductImage';

export const formatPrice = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);

export default function ProductCard({ product }: { product: CatalogProduct }) {
  return <Link href={'/product/' + encodeURIComponent(product.id)} className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white hover:border-indigo-400 focus-visible:outline-indigo-600">
    <div className="aspect-[4/3] overflow-hidden bg-slate-50"><SafeProductImage src={product.imageUrl} alt={product.name} category={product.category} /></div>
    <div className="flex flex-1 flex-col gap-2 p-5">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{product.category}</span>
      <h3 className="font-semibold leading-snug group-hover:underline">{product.name}</h3>
      <p className="mt-auto pt-3 text-sm">{product.basePrice > 0 ? formatPrice(product.basePrice) : 'Price on request'} · {product.stockQty > 0 ? 'In stock' : 'Out of stock'}</p>
    </div>
  </Link>;
}
