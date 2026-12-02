'use client';
import { useHydrated } from "@/utils/useHydrated";
import type { ShopOrder } from "@/types/catalog";
import UpiPaymentLink from "@/components/UpiPaymentLink";
import { useCartStore } from "@/store/useCartStore";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function CheckoutPage() {
  const { items, total, clearCart } = useCartStore();
  const mounted = useHydrated();
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [orderConfirmed, setOrderConfirmed] = useState<ShopOrder | null>(null);
  const router = useRouter();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    notes: '',
    paymentMethod: 'cod',
  });


  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const storedEmail = localStorage.getItem('experimind_customer_email');
        const storedName = localStorage.getItem('experimind_customer_name');
        const storedPhone = localStorage.getItem('experimind_customer_phone');
        const storedAddresses = localStorage.getItem('experimind_saved_addresses');

        let defaultAddr: {name: string; phone: string; addressLine: string; city: string; state: string; pincode: string} | null = null;
        if (storedAddresses) {
          const parsed = JSON.parse(storedAddresses);
          if (Array.isArray(parsed)) {
            defaultAddr = parsed.find((a: {isDefault:boolean}) => a.isDefault) || parsed[0];
          }
        }

        setFormData((prev) => ({
          ...prev,
          name: storedName || defaultAddr?.name || prev.name,
          email: storedEmail || prev.email,
          phone: (storedPhone || defaultAddr?.phone || '').replace(/[\s-+]/g, ''),
          address: defaultAddr?.addressLine || prev.address,
          city: defaultAddr?.city || prev.city,
          state: defaultAddr?.state || prev.state,
          pincode: defaultAddr?.pincode || prev.pincode,
        }));
      } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);



  useEffect(() => {
    if (mounted && items.length === 0 && !orderConfirmed) router.replace('/cart');
  }, [mounted, items.length, orderConfirmed, router]);

  if (!mounted) return null;

  if (items.length === 0 && !orderConfirmed) {
    return null;
  }

  const subtotal = total();
  const isFreeShipping = subtotal >= 999;
  const shippingFee = isFreeShipping ? 0 : 99;
  const orderTotal = subtotal + shippingFee;

  // Validation Rules
  const isNameValid = formData.name.trim().length >= 2;
  const isEmailValid = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(formData.email.trim());
  const isPhoneValid = /^[6-9]\d{9}$/.test(formData.phone.replace(/[\s-+]/g, ''));
  const isAddressValid = formData.address.trim().length >= 8;
  const isCityValid = formData.city.trim().length >= 2;
  const isPincodeValid = /^[1-9][0-9]{5}$/.test(formData.pincode.trim());

  const isFormValid = isNameValid && isEmailValid && isPhoneValid && isAddressValid && isCityValid && isPincodeValid && !!formData.state.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) {
      setServerError('Check your delivery details, including a 10-digit Indian mobile number and a 6-digit PIN code.');
      return;
    }

    setLoading(true);
    setServerError(null);

    const cleanPhone = formData.phone.replace(/[\s-+]/g, '');
    const fullAddress = `${formData.address.trim()}, ${formData.city.trim()}, ${formData.state} - ${formData.pincode.trim()}`;

    try {
      const response = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: formData.name.trim(),
          customerEmail: formData.email.trim().toLowerCase(),
          customerPhone: cleanPhone,
          customerAddress: fullAddress,
          notes: formData.notes.trim(),
          items: items.map((i) => ({
            itemId: i.id,
            quantity: i.quantity,
          })),
        }),
      });

      const resData = await response.json();

      if (!response.ok) {
        throw new Error(resData.error || 'Failed to process order. Please verify your details.');
      }

      const order = resData.order ?? resData;
      if (!order.id || !Number.isFinite(Number(order.total_amount))) throw new Error('Order confirmation is incomplete. Check your order history before retrying.');

      // Auto-save account credentials and recent order to local storage
      try {
        localStorage.setItem('experimind_customer_email', formData.email.trim().toLowerCase());
        localStorage.setItem('experimind_customer_name', formData.name.trim());
        localStorage.setItem('experimind_customer_phone', cleanPhone);

        const newOrderRecord = {
          id: order.id,
          order_number: order.order_number || order.id,
          date: new Date().toISOString(),
          total: Number(order.total_amount),
          status: 'created'
        };

        const existingOrders = JSON.parse(localStorage.getItem('experimind_recent_orders') || '[]');
        const updatedOrders = [newOrderRecord, ...existingOrders.filter((o: ShopOrder) => o.id !== newOrderRecord.id)];
        localStorage.setItem('experimind_recent_orders', JSON.stringify(updatedOrders.slice(0, 10)));
      } catch {}

      setOrderConfirmed(order);
      clearCart();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'An unexpected error occurred while placing the order.');
    } finally {
      setLoading(false);
    }
  };

  if (orderConfirmed) {
    const ref = orderConfirmed.order_number || orderConfirmed.id;
    return <section className="mx-auto max-w-2xl space-y-5 px-5 py-12"><h1 className="text-4xl font-semibold">Order received</h1>
      <p>Keep your order reference <strong>{ref}</strong> and your checkout contact for tracking.</p>
      <p>Total · ₹{Number(orderConfirmed.total_amount).toLocaleString('en-IN')}</p>
      <UpiPaymentLink order={orderConfirmed}/><Link className="block text-indigo-700 underline" href={'/track?orderId=' + encodeURIComponent(ref)}>Track this order</Link>
    </section>;
  }

  const fields = [
    ['name','Contact name','name'], ['email','Email','email'], ['phone','Indian mobile number (10 digits)','tel-national'],
    ['address','Street address','street-address'], ['city','City or town','address-level2'], ['state','State or union territory','address-level1'], ['pincode','PIN code','postal-code']
  ] as const;
  return <div className="mx-auto max-w-5xl space-y-6 px-5 py-10"><h1 className="text-4xl font-semibold">Checkout</h1>
    <form onSubmit={handleSubmit} className="grid items-start gap-6 md:grid-cols-[2fr_1fr]">
      <section className="grid gap-4 rounded-2xl border bg-white p-6 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Delivery details</h2>
        {fields.map(([key,label,auto]) => <label key={key} className="grid gap-1 text-sm">{label}
          <input required autoComplete={auto} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} value={formData[key]}
            pattern={key === 'phone' ? '[6-9][0-9]{9}' : key === 'pincode' ? '[1-9][0-9]{5}' : undefined}
            minLength={key === 'address' ? 8 : key === 'name' || key === 'city' ? 2 : undefined}
            onChange={e => setFormData({ ...formData, [key]: e.target.value })} className="min-w-0 rounded-lg border p-3"/></label>)}
        <label className="grid gap-1 text-sm sm:col-span-2">Delivery notes (optional)<textarea value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} className="rounded-lg border p-3"/></label>
      </section>
      <section className="grid gap-4 rounded-2xl border bg-white p-6"><h2 className="text-xl font-semibold">Order summary</h2>
        {items.map(row => <p key={row.id}>{row.name} × {row.quantity}</p>)}
        <p>Subtotal · ₹{subtotal.toLocaleString('en-IN')}</p><p>Shipping · ₹{shippingFee}</p><strong>Estimated total · ₹{orderTotal.toLocaleString('en-IN')}</strong>
        {serverError && <p role="alert" className="text-red-700">{serverError}</p>}
        <button disabled={loading} className="rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white">{loading ? 'Placing order…' : 'Place order'}</button>
        <Link className="text-indigo-700 underline" href="/cart">Edit cart</Link>
      </section>
    </form>
  </div>;
}
