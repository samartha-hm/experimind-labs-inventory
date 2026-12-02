"use client";

import { useEffect } from "react";

export default function StorefrontError({
  error,
  reset,
  retry,
}: {
  error?: Error & { digest?: string };
  reset?: () => void;
  retry?: () => void;
}) {
  useEffect(() => {
    if (error) console.error("Storefront error boundary caught:", error);
  }, [error]);

  const handleRetry = reset || retry;
  return (
    <section role="alert" className="mx-auto my-16 max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">This page is temporarily unavailable</h1>
      <p className="mt-3 text-slate-600">We could not load the latest information. Please try again.</p>
      <button type="button" onClick={() => handleRetry?.()} className="mt-6 rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-600">Try again</button>
    </section>
  );
}
