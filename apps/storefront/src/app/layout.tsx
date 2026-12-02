import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Link from "next/link";
export const metadata: Metadata = {
  title: "ExperiMind Labs Store - Hands-on STEM Kits & Experiential Learning Tools",
  description: "Shop experiential science kits, Geomagic math tools, PSL physics labs, robotics, and classroom demonstration models by ExperiMind Labs.",
  keywords: ["STEM kits India", "Geomagic kit", "PSL physics lab", "Prastuti science models", "experiential learning", "ATL lab kits", "science kits for schools", "ExperiMind Labs"],
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.svg', type: 'image/svg+xml' }
    ],
    shortcut: '/icon.svg',
    apple: '/icon.svg'
  }
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 min-h-screen flex flex-col antialiased selection:bg-indigo-500 selection:text-white">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-indigo-700 focus:p-3 focus:text-white">Skip to main content</a>
        <Header />
        
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-grow">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white text-slate-700">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div>
              <p className="font-semibold text-slate-950">ExperiMind Labs</p>
              <p className="mt-1 text-sm">STEM kits and classroom learning materials</p>
            </div>
            <nav aria-label="Customer services" className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium">
              <Link href="/catalog" className="hover:underline">Browse catalog</Link>
              <Link href="/institutional-quote" className="hover:underline">Request a school quote</Link>
              <Link href="/track" className="hover:underline">Track an order</Link>
              <Link href="/account" className="hover:underline">My account</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
