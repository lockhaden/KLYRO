'use client';

import type { TournamentListResponse, TournamentSummary } from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { SeatBar, Skeleton, StatusBadge } from '@/components/tournament-ui';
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
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="eyebrow">Teamfight Tactics</p>
          <h1 className="text-4xl font-bold">Tournaments</h1>
          <p className="text-muted">Sign up, check in, play.</p>
        </div>
        {isAdmin(me) && (
          <a href="/tournaments/new" className="btn-primary">
            New tournament
          </a>
        )}
      </header>

      <div className="flex w-fit border border-border bg-surface p-1" role="tablist">
        {(['upcoming', 'finished', 'all'] as const).map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 font-display text-xs font-semibold tracking-widest uppercase transition ${
              filter === f ? 'bg-primary text-white' : 'text-muted hover:text-foreground'
            }`}
          >
            {f === 'upcoming' ? 'Upcoming and live' : f}
          </button>
        ))}
      </div>

      {error && <p className="text-warning">{error}</p>}
      {list === null && !error && (
        <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="Loading tournaments">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      )}
      {list !== null && shown.length === 0 && (
        <p className="panel p-8 text-center text-muted">
          {filter === 'finished'
            ? 'No finished tournaments yet.'
            : 'No tournaments are scheduled right now. Check back soon.'}
        </p>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {shown.map((t) => {
          const d = new Date(t.startsAt);
          return (
            <li key={t.id}>
              <a
                href={`/tournaments/${t.id}`}
                className="panel group flex h-full gap-5 p-5 transition hover:border-primary/60 hover:bg-surface-elevated"
              >
                <div className="flex w-16 shrink-0 flex-col items-center justify-center border border-border bg-background/60 py-2 clip-corner-sm">
                  <span className="font-display text-[11px] font-semibold tracking-widest text-secondary uppercase">
                    {d.toLocaleString(undefined, { month: 'short' })}
                  </span>
                  <span className="font-display text-3xl leading-none font-bold">
                    {d.getDate()}
                  </span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-xl leading-tight font-semibold group-hover:text-primary">
                      {t.name}
                    </h2>
                    <StatusBadge status={t.status} />
                  </div>
                  <p className="text-sm text-muted">
                    {formatDateTime(t.startsAt)} · {t.platform} · TFT {FORMAT_LABELS[t.format]}
                  </p>
                  <div className="mt-auto flex items-center gap-3">
                    <SeatBar taken={t.registeredCount} max={t.maxPlayers} />
                    <span className="shrink-0 font-mono text-xs">
                      {t.registeredCount}
                      <span className="text-muted">/{t.maxPlayers}</span>
                      {t.status === 'CHECK_IN' && (
                        <span className="text-muted"> · {t.checkedInCount} checked in</span>
                      )}
                    </span>
                  </div>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
