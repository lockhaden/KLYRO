'use client';

import { useMe } from '@/lib/tournaments';

/** Home page buttons: sign-up for visitors, the profile for signed-in players. */
export function HomeActions() {
  const me = useMe();
  return (
    <div className="flex flex-wrap gap-3">
      <a href="/tournaments" className="rounded-md bg-primary px-4 py-2 font-medium text-white">
        Browse tournaments
      </a>
      {me === null && (
        <a
          href="/signup"
          className="rounded-md border border-border bg-surface px-4 py-2 font-medium"
        >
          Create an account
        </a>
      )}
      {me && (
        <a
          href="/profile"
          className="rounded-md border border-border bg-surface px-4 py-2 font-medium"
        >
          Your profile
        </a>
      )}
    </div>
  );
}
