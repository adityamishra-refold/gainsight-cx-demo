import Link from 'next/link';
import { Suspense } from 'react';
import { ActiveNav } from './ActiveNav';
import { NavList } from './NavList';

export function Sidebar() {
  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-nav text-slate-300">
      <Link href="/" className="flex items-center gap-2.5 px-5 pb-6 pt-5">
        <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
          <rect width="32" height="32" rx="9" fill="#1f5eff" />
          <path d="M21.5 11.2a7 7 0 1 0 1.1 7.3H16" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="23.2" cy="11" r="2.2" fill="#13b5a6" />
        </svg>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold text-white">Gainsight CX</div>
          <div className="text-[11px] text-slate-400">Customer Success</div>
        </div>
      </Link>

      <Suspense fallback={<NavList path={null} />}>
        <ActiveNav />
      </Suspense>

      <div className="m-3 rounded-lg bg-white/5 p-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/20 text-[11px] font-semibold text-accent">DA</span>
          <div>
            <div className="font-medium text-white">Demo Admin</div>
            <div className="text-slate-400">CS Operations</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
