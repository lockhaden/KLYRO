'use client';

import { usePathname } from 'next/navigation';
import { isAdmin, useMe } from '@/lib/tournaments';

/** Top bar on every page: brand, main sections and the account link. */
export function SiteHeader() {
  const me = useMe();
  const path = usePathname();
  const link = (href: string, label: string) => (
    <a
      href={href}
      className={`text-sm hover:text-foreground ${
        path === href || path.startsWith(`${href}/`) ? 'text-foreground' : 'text-muted'
      }`}
    >
      {label}
    </a>
  );
  return (
    <header className="border-b border-border bg-surface/60">
      <nav className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
        <a href="/" className="text-sm font-semibold uppercase tracking-widest text-primary">
          Tacticians Arena
        </a>
        {link('/tournaments', 'Tournaments')}
        {isAdmin(me) && link('/organize', 'Organize')}
        <div className="ml-auto flex items-center gap-4">
          {me === undefined ? null : me ? (
            link('/profile', me.username)
          ) : (
            <>
              {link('/login', 'Sign in')}
              <a
                href="/signup"
                className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white"
              >
                Sign up
              </a>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
