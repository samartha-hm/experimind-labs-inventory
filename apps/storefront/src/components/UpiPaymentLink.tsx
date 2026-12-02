"use client";

import { useId, useState } from "react";
import Image from "next/image";

type PayableOrder = { total_amount?: number | string; status?: string; razorpay_payment_id?: string };

export default function UpiPaymentLink({ order }: { order: PayableOrder }) {
  const [showQr, setShowQr] = useState(false);
  const qrId = useId();
  const address = process.env.NEXT_PUBLIC_UPI_PAYEE_ADDRESS?.trim();
  const amount = Number(order.total_amount);
  if (!address || !Number.isFinite(amount) || amount <= 0 || order.status !== "created" || order.razorpay_payment_id) return null;
  const href = `upi://pay?pa=${encodeURIComponent(address)}&pn=Experimind%20Labs&am=${amount.toFixed(2)}&cu=INR`;
  return <div className="flex flex-wrap items-center gap-2">
    <a className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 transition" href={href}>Pay by UPI</a>
    <span className="text-sm font-semibold tabular-nums">{amount.toLocaleString("en-IN", { style: "currency", currency: "INR" })}</span>
    <div className="w-full text-xs">
      <button type="button" aria-expanded={showQr} aria-controls={qrId} onClick={() => setShowQr(value => !value)} className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 font-semibold hover:bg-slate-100">{showQr ? "Hide payment QR" : "Show payment QR"}</button>
      <div id={qrId} hidden={!showQr}>
        <Image src="/assets/payment-qr.jpeg" alt="Experimind Labs UPI payment QR code" width={200} height={200} unoptimized className="mt-2 h-auto rounded-lg border bg-white p-2" />
      </div>
    </div>
  </div>;
}
