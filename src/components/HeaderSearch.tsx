'use client';

import { usePathname } from 'next/navigation';

/** The header search box searches whichever list you are on: customers, people or tickets. */
const TARGETS = [
  { prefix: '/contacts', action: '/contacts', placeholder: 'Search people by name, email or customer' },
  { prefix: '/tickets', action: '/tickets', placeholder: 'Search tickets by subject, requester or customer' },
  { prefix: '/accounts', action: '/accounts', placeholder: 'Search customers by name or domain' },
];

type Target = (typeof TARGETS)[number];

/** Reads the current path, so it must render inside <Suspense> (see HeaderSearchFallback). */
export function HeaderSearch() {
  const path = usePathname() ?? '/';
  return <SearchForm target={TARGETS.find((t) => path.startsWith(t.prefix)) ?? TARGETS[2]} />;
}

/** Shown while the path is resolving: the customer search. */
export function HeaderSearchFallback() {
  return <SearchForm target={TARGETS[2]} />;
}

function SearchForm({ target }: { target: Target }) {
  return (
    <form action={target.action} className="relative">
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        key={target.action}
        name="q"
        placeholder={target.placeholder}
        className="w-96 rounded-lg border border-line bg-canvas py-1.5 pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
      />
    </form>
  );
}
