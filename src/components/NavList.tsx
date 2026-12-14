import Link from 'next/link';
import { cx } from './ui';

const NAV = [
  { href: '/', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { href: '/accounts', label: 'Customers', icon: 'M3 21V7l7-4 7 4v14M17 21h4V11l-4-2M7 9h2m-2 4h2m-2 4h2m4-8h0m0 4h0m0 4h0' },
  { href: '/contacts', label: 'People', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  { href: '/tickets', label: 'Tickets', icon: 'M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6zM13 5v2m0 4v2m0 4v2' },
  { href: '/integrations', label: 'Integrations', icon: 'M8 3v4M16 3v4M6 7h12v4a6 6 0 0 1-12 0zM12 17v4' },
  { href: '/developer', label: 'Developer API', icon: 'm8 9-4 3 4 3m8-6 4 3-4 3m-2-9-4 12' },
];

/** Pure: renders the nav with `path` marked active (none while the path is unknown). */
export function NavList({ path }: { path: string | null }) {
  return (
    <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map((n) => {
          const active = path !== null && (n.href === '/' ? path === '/' : path.startsWith(n.href));
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                active ? 'bg-white/10 font-medium text-white' : 'hover:bg-nav-hover hover:text-white',
              )}
            >
              <svg viewBox="0 0 24 24" className={cx('h-[18px] w-[18px]', active ? 'text-accent' : 'text-slate-400')} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={n.icon} />
              </svg>
              {n.label}
            </Link>
          );
        })}
    </nav>
  );
}
