import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Sidebar } from '@/components/Sidebar';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'Gainsight CX', template: '%s · Gainsight CX' },
  description: 'Gainsight CX demo sandbox: accounts, contacts and tickets, with integrations powered by Refold.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="flex min-h-screen">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-line bg-white/85 px-8 backdrop-blur">
            <form action="/accounts" className="relative">
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                name="q"
                placeholder="Search customers by name or domain"
                className="w-96 rounded-lg border border-line bg-canvas py-1.5 pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
              />
            </form>
            <div className="flex items-center gap-3 text-xs">
              <span className="rounded-full bg-warn-soft px-2.5 py-1 font-medium text-warn ring-1 ring-inset ring-warn/20">Sandbox</span>
              <span className="text-muted">Integrations powered by Refold</span>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1400px] flex-1 px-8 py-7">{children}</main>
        </div>
      </body>
    </html>
  );
}
