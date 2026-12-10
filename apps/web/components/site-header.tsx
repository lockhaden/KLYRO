'use client';

import { usePathname } from 'next/navigation';
import { isAdmin, useMe } from '@/lib/tournaments';
import { Wordmark } from './brand';

/** Top bar on every page: brand, main sections and the account link. */
export function SiteHeader() {
  const me = useMe();
  const path = usePathname();
  const link = (href: string, label: string) => {
    const active = path === href || path.startsWith(`${href}/`);
    return (
      <a
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`relative flex h-full items-center font-display text-[13px] font-semibold tracking-widest uppercase transition hover:text-foreground ${
          active
            ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary after:shadow-[0_0_12px_rgb(139_92_246)]'
            : 'text-muted'
        }`}
      >
        {label}
      </a>
    );
  };
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/75 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Wordmark />
        <div className="hidden h-full items-center gap-7 sm:flex">
          {link('/tournaments', 'Tournaments')}
          {isAdmin(me) && link('/organize', 'Organize')}
        </div>
        <div className="ml-auto flex h-full min-w-0 items-center gap-4 sm:gap-5">
          <span className="flex h-full items-center gap-4 sm:hidden">
            {link('/tournaments', 'Events')}
            {isAdmin(me) && link('/organize', 'Run')}
          </span>
          {me === undefined ? null : me ? (
            <a
              href="/profile"
              className="flex items-center gap-2.5 border border-border bg-surface px-2 py-1.5 pr-3 text-sm transition hover:border-primary clip-corner-sm"
            >
              <span className="grid size-6 place-items-center bg-primary/20 font-display text-xs font-bold text-primary">
                {me.username.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-32 truncate font-medium">{me.username}</span>
            </a>
          ) : (
            <>
              <span className="hidden h-full items-center sm:flex">
                {link('/login', 'Sign in')}
              </span>
              <a href="/signup" className="btn-primary !px-4 !py-2 !text-xs">
                Sign up
              </a>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
