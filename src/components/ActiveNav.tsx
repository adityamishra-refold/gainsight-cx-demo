'use client';

import { usePathname } from 'next/navigation';
import { NavList } from './NavList';

export function ActiveNav() {
  return <NavList path={usePathname()} />;
}
