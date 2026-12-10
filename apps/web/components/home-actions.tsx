'use client';

import type { TournamentListResponse, TournamentSummary } from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { FORMAT_LABELS, formatDateTime, useMe } from '@/lib/tournaments';
import { SeatBar, StatusBadge } from './tournament-ui';

/** Home page buttons: sign-up for visitors, the profile for signed-in players. */
export function HomeActions() {
  const me = useMe();
  return (
    <div className="flex flex-wrap gap-3">
      <a href="/tournaments" className="btn-primary px-7 py-3.5">
        Browse tournaments
      </a>
      {me === null && (
        <a href="/signup" className="btn-secondary px-7 py-3.5">
          Create an account
        </a>
      )}
      {me && (
        <a href="/profile" className="btn-secondary px-7 py-3.5">
          Your profile
        </a>
      )}
    </div>
  );
}

/** The next few live or upcoming events, straight from the tournament list. */
export function NextEvents() {
  const [list, setList] = useState<TournamentSummary[] | null>(null);
  useEffect(() => {
    void api<TournamentListResponse>('GET', '/tournaments').then((res) => {
      setList(res.ok ? res.data.tournaments : []);
    });
  }, []);
  const upcoming = (list ?? [])
    .filter((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED')
    .sort((a, b) => Number(b.status === 'LIVE') - Number(a.status === 'LIVE'))
    .slice(0, 3);

  return (
    <div className="panel clip-corner flex flex-col">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <p className="eyebrow">Next up</p>
        <a
          href="/tournaments"
          className="font-display text-xs font-semibold tracking-widest text-muted uppercase hover:text-foreground"
        >
          All events →
        </a>
      </div>
      {list === null && <p className="px-5 py-6 text-sm text-muted">Loading events…</p>}
      {list !== null && upcoming.length === 0 && (
        <p className="px-5 py-6 text-sm text-muted">
          No events are scheduled right now. Check back soon.
        </p>
      )}
      <ul className="divide-y divide-border">
        {upcoming.map((t) => (
          <li key={t.id}>
            <a
              href={`/tournaments/${t.id}`}
              className="group flex flex-col gap-3 px-5 py-4 transition hover:bg-primary/5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="font-display text-lg leading-tight font-semibold group-hover:text-primary">
                  {t.name}
                </span>
                <StatusBadge status={t.status} />
              </div>
              <span className="text-xs text-muted">
                {formatDateTime(t.startsAt)} · {t.platform} · TFT {FORMAT_LABELS[t.format]}
              </span>
              <div className="flex items-center gap-3">
                <SeatBar taken={t.registeredCount} max={t.maxPlayers} />
                <span className="shrink-0 font-mono text-xs text-muted">
                  {t.registeredCount}/{t.maxPlayers}
                </span>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
