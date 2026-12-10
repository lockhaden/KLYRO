'use client';

import { TournamentForm } from '@/components/tournament-form';
import { isAdmin, useMe } from '@/lib/tournaments';

export default function NewTournamentPage() {
  const me = useMe();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <div>
        <a href="/tournaments" className="text-sm text-muted hover:text-foreground">
          ← Tournaments
        </a>
        <h1 className="text-3xl font-semibold">New tournament</h1>
        <p className="text-sm text-muted">
          It starts as a draft that only admins see. Publish it to open registration.
        </p>
      </div>
      {me === undefined ? (
        <p className="text-muted">Loading…</p>
      ) : isAdmin(me) ? (
        <TournamentForm />
      ) : (
        <p className="rounded-lg border border-border bg-surface p-6 text-muted">
          Only admins can create tournaments for now.
        </p>
      )}
    </main>
  );
}
