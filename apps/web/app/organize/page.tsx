'use client';

import type {
  ErrorResponse,
  ManageResponse,
  ManagedTournament,
  NextAction,
  TournamentStatus,
} from '@tacticians-arena/contracts';
import { useCallback, useEffect, useState } from 'react';
import { AdminInvites } from '@/components/admin-invites';
import { AdminPlayers } from '@/components/admin-players';
import { AdminRiotStatus } from '@/components/admin-riot-status';
import { FormError } from '@/components/form';
import { StatusBadge } from '@/components/tournament-ui';
import { api } from '@/lib/api';
import { FORMAT_LABELS, formatDateTime, isAdmin, useMe } from '@/lib/tournaments';

/** Most urgent first: lobbies waiting for results, then events about to start. */
const URGENCY: Record<NextAction, number> = {
  results: 0,
  start: 1,
  open_check_in: 2,
  publish: 3,
  none: 9,
};

const ACTION_LABELS: Record<Exclude<NextAction, 'none'>, string> = {
  results: 'Enter results',
  start: 'Start',
  open_check_in: 'Open check-in',
  publish: 'Publish',
};

/** "in 2 days", "in 3 h", "45 min ago": how close an event is. */
function relative(iso: string, now: number): string {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  const abs = Math.abs(minutes);
  const text =
    abs < 60
      ? `${abs} min`
      : abs < 48 * 60
        ? `${Math.round(abs / 60)} h`
        : `${Math.round(abs / 1440)} days`;
  return minutes >= 0 ? `in ${text}` : `${text} ago`;
}

export default function OrganizePage() {
  const me = useMe();
  const [data, setData] = useState<ManagedTournament[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    void api<ManageResponse>('GET', '/tournaments/manage').then((res) => {
      if (res.ok) setData(res.data.tournaments);
      setNow(Date.now());
    });
  }, []);

  useEffect(() => {
    if (!isAdmin(me)) return;
    load();
    const timer = setInterval(load, 20_000);
    return () => clearInterval(timer);
  }, [me, load]);

  if (me === undefined) return <Shell>Loading…</Shell>;
  if (!isAdmin(me)) {
    return (
      <Shell>
        <p className="rounded-lg border border-border bg-surface p-6 text-muted">
          Only admins can organize tournaments for now.
        </p>
      </Shell>
    );
  }
  if (!data) return <Shell>Loading…</Shell>;

  const count = (s: TournamentStatus) => data.filter((t) => t.status === s).length;
  const todo = data
    .filter((t) => t.nextAction !== 'none')
    .sort(
      (a, b) =>
        URGENCY[a.nextAction] - URGENCY[b.nextAction] ||
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
  const finished = data
    .filter((t) => t.status === 'COMPLETED' || t.status === 'CANCELLED')
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());

  return (
    <Shell>
      <AdminRiotStatus />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Live" value={count('LIVE')} tone="text-primary" />
        <Tile label="Check-in open" value={count('CHECK_IN')} tone="text-warning" />
        <Tile label="Registration open" value={count('REGISTRATION')} tone="text-secondary" />
        <Tile label="Drafts" value={count('DRAFT')} tone="text-muted" />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Needs your attention</h2>
        {todo.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-5 text-muted">
            Nothing to do right now.{' '}
            <a href="/tournaments/new" className="text-primary">
              Create a tournament
            </a>{' '}
            to get started.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {todo.map((t) => (
              <TodoCard key={t.id} t={t} now={now} reload={load} />
            ))}
          </ul>
        )}
      </section>

      {finished.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Finished</h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
            {finished.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <a href={`/tournaments/${t.id}`} className="font-medium hover:text-primary">
                  {t.name}
                </a>
                <span className="flex items-center gap-3 text-sm text-muted">
                  {formatDateTime(t.startsAt)} · {t.registeredCount} players
                  <StatusBadge status={t.status} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AdminPlayers />
      <AdminInvites />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Organize</h1>
          <p className="text-sm text-muted">
            Your events, what is happening now, and what to do next.
          </p>
        </div>
        <a
          href="/tournaments/new"
          className="rounded-md bg-primary px-4 py-2 font-medium text-white hover:opacity-90"
        >
          New tournament
        </a>
      </header>
      {children}
    </main>
  );
}

function Tile({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4">
      <span className={`text-3xl font-semibold ${tone}`}>{value}</span>
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

function TodoCard({ t, now, reload }: { t: ManagedTournament; now: number; reload: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorResponse | null>(null);
  const action = t.nextAction as Exclude<NextAction, 'none'>;
  const g = t.currentGame;

  async function run() {
    if (action === 'results') {
      window.location.assign(`/tournaments/${t.id}/run`);
      return;
    }
    const path = { publish: 'publish', open_check_in: 'open-check-in', start: 'start' }[action];
    const question =
      action === 'start'
        ? `Start ${t.name} with the ${t.checkedInCount} checked-in players? Players who have not checked in will not play.`
        : null;
    if (question && !confirm(question)) return;
    setPending(true);
    setError(null);
    const res = await api('POST', `/tournaments/${t.id}/${path}`);
    setPending(false);
    if (res.ok) reload();
    else setError(res.error);
  }

  let detail: React.ReactNode;
  if (action === 'results' && g) {
    const label = g.isFinal
      ? 'Final lobby'
      : t.format === 'TOP4_CUT'
        ? `Round ${g.gameInStage + 1}`
        : `Stage ${g.stage + 1}, game ${g.gameInStage + 1}`;
    detail = (
      <div className="flex flex-col gap-2">
        <span>
          {label}: {g.lobbiesReported} of {g.lobbiesTotal} lobbies reported
        </span>
        <div className="h-2 overflow-hidden rounded-full bg-background">
          <div
            className="h-full bg-primary"
            style={{ width: `${(g.lobbiesReported / Math.max(1, g.lobbiesTotal)) * 100}%` }}
          />
        </div>
      </div>
    );
  } else if (action === 'start') {
    detail = (
      <span>
        {t.checkedInCount} of {t.registeredCount} players checked in · starts{' '}
        {relative(t.startsAt, now)}
      </span>
    );
  } else if (action === 'open_check_in') {
    detail = (
      <span>
        {t.registeredCount} / {t.maxPlayers} registered · starts {relative(t.startsAt, now)}
      </span>
    );
  } else {
    detail = <span>Only admins can see it until you publish it.</span>;
  }

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 sm:flex-row sm:items-center">
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <a href={`/tournaments/${t.id}`} className="text-lg font-semibold hover:text-primary">
            {t.name}
          </a>
          <StatusBadge status={t.status} />
        </div>
        <p className="text-sm text-muted">
          {formatDateTime(t.startsAt)} · {t.platform} · {FORMAT_LABELS[t.format]}
        </p>
        <div className="text-sm">{detail}</div>
        {t.startProblem && <p className="text-sm text-warning">{t.startProblem}</p>}
        <FormError error={error} />
      </div>
      <div className="flex gap-2 sm:flex-col sm:items-end">
        <button
          onClick={run}
          disabled={pending}
          className="rounded-md bg-primary px-4 py-2 font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? 'Working…' : ACTION_LABELS[action]}
        </button>
        <a href={`/tournaments/${t.id}`} className="px-1 text-sm text-muted hover:text-foreground">
          Open
        </a>
      </div>
    </li>
  );
}
