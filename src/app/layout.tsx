import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Suspense } from 'react';
import { HeaderSearch, HeaderSearchFallback } from '@/components/HeaderSearch';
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
            <Suspense fallback={<HeaderSearchFallback />}>
              <HeaderSearch />
            </Suspense>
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
