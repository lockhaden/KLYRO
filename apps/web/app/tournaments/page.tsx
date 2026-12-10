'use client';

import type { TournamentListResponse, TournamentSummary } from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { StatusBadge } from '@/components/tournament-ui';
import { api } from '@/lib/api';
import { FORMAT_LABELS, formatDateTime, isAdmin, useMe } from '@/lib/tournaments';

type Filter = 'upcoming' | 'finished' | 'all';

export default function TournamentsPage() {
  const me = useMe();
  const [list, setList] = useState<TournamentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('upcoming');

  useEffect(() => {
    void api<TournamentListResponse>('GET', '/tournaments').then((res) => {
      if (res.ok) setList(res.data.tournaments);
      else setError(res.error.message);
    });
  }, []);

  const shown = (list ?? []).filter((t) =>
    filter === 'all'
      ? true
      : filter === 'finished'
        ? t.status === 'COMPLETED' || t.status === 'CANCELLED'
        : t.status !== 'COMPLETED' && t.status !== 'CANCELLED',
  );

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Tournaments</h1>
          <p className="text-sm text-muted">Teamfight Tactics events. Sign up, check in, play.</p>
        </div>
        {isAdmin(me) && (
          <a
            href="/tournaments/new"
            className="rounded-md bg-primary px-4 py-2 font-medium text-white hover:opacity-90"
          >
            New tournament
          </a>
        )}
      </header>

      <div className="flex gap-2 text-sm" role="tablist">
        {(['upcoming', 'finished', 'all'] as const).map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-md border px-3 py-1.5 capitalize ${
              filter === f
                ? 'border-primary bg-primary/10 text-foreground'
                : 'border-border text-muted hover:text-foreground'
            }`}
          >
            {f === 'upcoming' ? 'Upcoming and live' : f}
          </button>
        ))}
      </div>

      {error && <p className="text-warning">{error}</p>}
      {list === null && !error && <p className="text-muted">Loading…</p>}
      {list !== null && shown.length === 0 && (
        <p className="rounded-lg border border-border bg-surface p-6 text-muted">
          {filter === 'finished'
            ? 'No finished tournaments yet.'
            : 'No tournaments are scheduled right now. Check back soon.'}
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {shown.map((t) => (
          <li key={t.id}>
            <a
              href={`/tournaments/${t.id}`}
              className="flex h-full flex-col gap-3 rounded-lg border border-border bg-surface p-5 hover:border-primary"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold">{t.name}</h2>
                <StatusBadge status={t.status} />
              </div>
              <p className="text-sm text-muted">
                {formatDateTime(t.startsAt)} · {t.platform} · TFT {FORMAT_LABELS[t.format]}
              </p>
              <p className="mt-auto text-sm">
                <span className="font-medium">{t.registeredCount}</span>
                <span className="text-muted"> / {t.maxPlayers} players</span>
                {t.status === 'CHECK_IN' && (
                  <span className="text-muted"> · {t.checkedInCount} checked in</span>
                )}
              </p>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
