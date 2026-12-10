'use client';

import type {
  AuditLogResponse,
  ErrorResponse,
  LobbyView,
  TournamentDetail,
  TournamentEntrant,
  TournamentGameView,
} from '@tacticians-arena/contracts';
import { TFT_LOBBY_SEATS } from '@tacticians-arena/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, FormError, Notice } from '@/components/form';
import { Panel, Pill, StatusBadge, Warning } from '@/components/tournament-ui';
import { api } from '@/lib/api';
import {
  FORMAT_LABELS,
  formatDateTime,
  formatSummary,
  gameLabel,
  ordinal,
  rankLabel,
  useTournament,
} from '@/lib/tournaments';

type Tab = 'players' | 'lobbies' | 'standings' | 'log';

/** Runs one API call with pending and error state, then reloads the tournament. */
function useCall(reload: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorResponse | null>(null);
  async function run(method: string, path: string, body?: unknown): Promise<boolean> {
    setPending(true);
    setError(null);
    const res = await api(method, path, body);
    setPending(false);
    if (!res.ok) {
      if (res.error.statusCode === 401) window.location.assign('/login');
      setError(res.error);
      return false;
    }
    reload();
    return true;
  }
  return { pending, error, run };
}

export default function TournamentPage() {
  const { id } = useParams<{ id: string }>();
  const { data: t, missing, reload } = useTournament(id);
  const [tab, setTab] = useState<Tab | null>(null);
  // Deep links such as ?tab=lobbies from the Organize screen.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (
      wanted === 'players' ||
      wanted === 'lobbies' ||
      wanted === 'standings' ||
      wanted === 'log'
    ) {
      setTab(wanted);
    }
  }, []);

  if (missing) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold">Tournament not found</h1>
        <p className="text-muted">
          It may have been removed, or it is not published yet.{' '}
          <a className="text-primary" href="/tournaments">
            See all tournaments
          </a>
          .
        </p>
      </main>
    );
  }
  if (!t) return <main className="mx-auto max-w-5xl px-6 py-10 text-muted">Loading…</main>;

  const defaultTab: Tab =
    t.status === 'LIVE' ? 'lobbies' : t.status === 'COMPLETED' ? 'standings' : 'players';
  // The log is for admins only, even when a link asks for it.
  const current = tab && (tab !== 'log' || t.viewer.canManage) ? tab : defaultTab;
  const tabs: Array<[Tab, string]> = [
    ['players', `Players (${t.registeredCount})`],
    ['lobbies', 'Lobbies'],
    ['standings', 'Standings'],
    ...(t.viewer.canManage ? ([['log', 'Log']] as Array<[Tab, string]>) : []),
  ];

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <Header t={t} />
      <div className="grid gap-4 lg:grid-cols-2">
        {(t.viewer.registration ||
          !['Registration is closed.', 'Registration has not opened yet.'].includes(
            t.viewer.registerBlocker ?? '',
          )) && <PlayerActions t={t} reload={reload} />}
        {t.viewer.canManage && <AdminControls t={t} reload={reload} />}
      </div>

      <nav className="flex gap-1 border-b border-border" role="tablist">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={current === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              current === key
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted hover:text-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {current === 'players' && <Players t={t} reload={reload} />}
      {current === 'lobbies' && <Lobbies t={t} reload={reload} />}
      {current === 'standings' && <Standings t={t} />}
      {current === 'log' && <AuditLog id={t.id} />}
    </main>
  );
}

function Header({ t }: { t: TournamentDetail }) {
  return (
    <header className="flex flex-col gap-3">
      <a href="/tournaments" className="text-sm text-muted hover:text-foreground">
        ← Tournaments
      </a>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">{t.name}</h1>
        <StatusBadge status={t.status} />
      </div>
      <p className="text-sm text-muted">
        {formatDateTime(t.startsAt)} · Server {t.platform} · TFT Solo · {FORMAT_LABELS[t.format]} ·{' '}
        {t.registeredCount} / {t.maxPlayers} players
      </p>
      <p className="text-sm text-muted">{formatSummary(t.config)}</p>
      {t.description && <p className="whitespace-pre-line">{t.description}</p>}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Player: register, withdraw, check in
// ---------------------------------------------------------------------------

function PlayerActions({ t, reload }: { t: TournamentDetail; reload: () => void }) {
  const { pending, error, run } = useCall(reload);
  const reg = t.viewer.registration;
  const open = t.status === 'REGISTRATION' || t.status === 'CHECK_IN';
  const playing = reg && t.entrants.find((e) => e.id === reg.id)?.playing;

  let body;
  if (reg) {
    body = (
      <>
        {t.status === 'REGISTRATION' && (
          <p className="text-sm">
            You are registered. Check-in opens before the start; you need to check in to play.
          </p>
        )}
        {t.status === 'CHECK_IN' &&
          (reg.checkedIn ? (
            <Notice>You are checked in. Your lobby appears here when the event starts.</Notice>
          ) : (
            <p className="text-sm text-warning">
              Check-in is open. Check in now, or you will not be placed in a lobby.
            </p>
          ))}
        {t.status === 'LIVE' &&
          (playing ? (
            <p className="text-sm">You are playing. Find your lobby in the Lobbies tab.</p>
          ) : (
            <p className="text-sm text-muted">You did not check in, so you are not playing.</p>
          ))}
        {t.status === 'COMPLETED' && playing && <MyResult t={t} entrantId={reg.id} />}
        <FormError error={error} />
        {open && (
          <div className="flex flex-wrap gap-3">
            {t.status === 'CHECK_IN' && !reg.checkedIn && (
              <Button
                type="button"
                pending={pending}
                onClick={() => run('POST', `/tournaments/${t.id}/check-in`)}
              >
                Check in
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              pending={pending}
              onClick={() => {
                if (confirm('Withdraw from this tournament?')) {
                  void run('DELETE', `/tournaments/${t.id}/registration`);
                }
              }}
            >
              Withdraw
            </Button>
          </div>
        )}
      </>
    );
  } else if (t.viewer.registerBlocker) {
    const link =
      t.viewer.registerBlocker === 'Sign in to register.'
        ? '/login'
        : t.viewer.registerBlocker.includes('Riot ID') || t.viewer.registerBlocker.includes('email')
          ? '/profile'
          : null;
    body = (
      <p className="text-sm text-muted">
        {t.viewer.registerBlocker}{' '}
        {link && (
          <a href={link} className="text-primary">
            {link === '/login' ? 'Sign in' : 'Open your profile'}
          </a>
        )}
      </p>
    );
  } else {
    body = (
      <>
        <p className="text-sm text-muted">
          You play with the Riot ID on your profile. Make sure it is right before you register.
        </p>
        <FormError error={error} />
        <div>
          <Button
            type="button"
            pending={pending}
            onClick={() => run('POST', `/tournaments/${t.id}/registration`)}
          >
            Register
          </Button>
        </div>
      </>
    );
  }
  return <Panel title="Your entry">{body}</Panel>;
}

function MyResult({ t, entrantId }: { t: TournamentDetail; entrantId: string }) {
  const s = t.standings.find((x) => x.entrantId === entrantId);
  if (!s) return null;
  return (
    <p className="text-sm">
      You finished <strong>{rankLabel(s.rank, s.rankTo)}</strong>
      {s.points !== undefined && <> with {s.points} competition points</>}.
    </p>
  );
}

// ---------------------------------------------------------------------------
// Admin: lifecycle
// ---------------------------------------------------------------------------

function AdminControls({ t, reload }: { t: TournamentDetail; reload: () => void }) {
  const { pending, error, run } = useCall(reload);
  const act = (path: string, question?: string) => () => {
    if (!question || confirm(question)) void run('POST', `/tournaments/${t.id}/${path}`);
  };
  const editable = t.status === 'DRAFT' || t.status === 'REGISTRATION' || t.status === 'CHECK_IN';
  const willPlay = t.status === 'CHECK_IN' ? t.checkedInCount : t.registeredCount;

  return (
    <Panel
      title="Run this tournament"
      actions={
        editable && (
          <a href={`/tournaments/${t.id}/edit`} className="text-sm text-primary">
            Edit details
          </a>
        )
      }
    >
      <ol className="flex flex-col gap-1 text-sm text-muted">
        <Step done={t.status !== 'DRAFT'} label="Publish to open registration" />
        <Step
          done={['CHECK_IN', 'LIVE', 'COMPLETED'].includes(t.status)}
          label="Open check-in shortly before the start"
        />
        <Step done={['LIVE', 'COMPLETED'].includes(t.status)} label="Start: lobbies are formed" />
        <Step done={t.status === 'COMPLETED'} label="Enter each lobby's placements" />
      </ol>
      {t.startProblem && <Warning>{t.startProblem}</Warning>}
      <FormError error={error} />
      <div className="flex flex-wrap gap-3">
        {t.status === 'DRAFT' && (
          <Button type="button" pending={pending} onClick={act('publish')}>
            Publish
          </Button>
        )}
        {t.status === 'REGISTRATION' && (
          <Button type="button" pending={pending} onClick={act('open-check-in')}>
            Open check-in
          </Button>
        )}
        {(t.status === 'REGISTRATION' || t.status === 'CHECK_IN') && (
          <Button
            type="button"
            variant={t.status === 'CHECK_IN' ? 'primary' : 'secondary'}
            pending={pending}
            onClick={act(
              'start',
              t.status === 'CHECK_IN'
                ? `Start with the ${willPlay} checked-in players? Players who have not checked in will not play.`
                : `Start without check-in? All ${willPlay} registered players will be placed in lobbies.`,
            )}
          >
            Start ({willPlay} players)
          </Button>
        )}
        {t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
          <Button
            type="button"
            variant="danger"
            pending={pending}
            onClick={act('cancel', 'Cancel this tournament? This cannot be undone.')}
          >
            Cancel tournament
          </Button>
        )}
      </div>
    </Panel>
  );
}

function Step({ done, label }: { done: boolean; label: string }) {
  return (
    <li className={done ? 'text-success' : ''}>
      {done ? '✓' : '○'} {label}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

function Players({ t, reload }: { t: TournamentDetail; reload: () => void }) {
  const { pending, error, run } = useCall(reload);
  const manage = t.viewer.canManage;
  const beforeStart = ['DRAFT', 'REGISTRATION', 'CHECK_IN'].includes(t.status);
  if (t.entrants.length === 0) {
    return <p className="text-muted">Nobody has registered yet.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <FormError error={error} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Seed</th>
              <th className="px-4 py-2 font-medium">Player</th>
              <th className="px-4 py-2 font-medium">Riot ID</th>
              <th className="px-4 py-2 font-medium">Status</th>
              {manage && beforeStart && <th className="px-4 py-2" />}
            </tr>
          </thead>
          <tbody>
            {t.entrants.map((e) => (
              <tr key={e.id} className="border-t border-border">
                <td className="px-4 py-2 text-muted">{e.seed}</td>
                <td className="px-4 py-2 font-medium">{e.username}</td>
                <td className="px-4 py-2">
                  {e.riotId}{' '}
                  {e.riotVerified ? (
                    <Pill tone="success">confirmed</Pill>
                  ) : (
                    manage && <Pill>unconfirmed</Pill>
                  )}
                </td>
                <td className="px-4 py-2">
                  <EntrantStatus t={t} e={e} />
                </td>
                {manage && beforeStart && (
                  <td className="flex justify-end gap-3 px-4 py-2">
                    {t.status === 'CHECK_IN' && (
                      <button
                        className="text-primary disabled:opacity-50"
                        disabled={pending}
                        onClick={() =>
                          run('PUT', `/tournaments/${t.id}/registrations/${e.id}/check-in`, {
                            checkedIn: !e.checkedIn,
                          })
                        }
                      >
                        {e.checkedIn ? 'Undo check-in' : 'Check in'}
                      </button>
                    )}
                    <button
                      className="text-warning disabled:opacity-50"
                      disabled={pending}
                      onClick={() => {
                        if (confirm(`Remove ${e.username} from the tournament?`)) {
                          void run('DELETE', `/tournaments/${t.id}/registrations/${e.id}`);
                        }
                      }}
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EntrantStatus({ t, e }: { t: TournamentDetail; e: TournamentEntrant }) {
  if (t.status === 'LIVE' || t.status === 'COMPLETED') {
    return e.playing ? <Pill tone="primary">playing</Pill> : <Pill>did not check in</Pill>;
  }
  if (t.status === 'CHECK_IN') {
    return e.checkedIn ? <Pill tone="success">checked in</Pill> : <Pill>not checked in</Pill>;
  }
  return <Pill>registered</Pill>;
}

// ---------------------------------------------------------------------------
// Lobbies and result entry
// ---------------------------------------------------------------------------

function Lobbies({ t, reload }: { t: TournamentDetail; reload: () => void }) {
  const names = useMemo(() => new Map(t.entrants.map((e) => [e.id, e])), [t.entrants]);
  if (t.games.length === 0) {
    return (
      <p className="text-muted">
        Lobbies are formed when the tournament starts.
        {t.config.format === 'TOP4_CUT' && ' Each round, the top 4 of every lobby advance.'}
      </p>
    );
  }
  const games = [...t.games].reverse();
  return (
    <div className="flex flex-col gap-8">
      {games.map((g) => (
        <section key={g.sequence} className="flex flex-col gap-3">
          <div className="flex items-baseline gap-3">
            <h2 className="text-xl font-semibold">{gameLabel(t.config, g)}</h2>
            <span className="text-sm text-muted">
              {g.complete
                ? 'All results in'
                : `${g.lobbies.filter((l) => l.result).length} of ${g.lobbies.length} lobbies reported`}
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {g.lobbies.map((l) => (
              <LobbyCard key={l.index} t={t} game={g} lobby={l} names={names} reload={reload} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function LobbyCard({
  t,
  game,
  lobby,
  names,
  reload,
}: {
  t: TournamentDetail;
  game: TournamentGameView;
  lobby: LobbyView;
  names: Map<string, TournamentEntrant>;
  reload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const canEnter = t.viewer.canManage && game.editable;
  const mine = t.viewer.registration?.id;
  const fillers = TFT_LOBBY_SEATS - lobby.entrants.length;

  const rows = lobby.result
    ? [...lobby.entrants].sort(
        (a, b) => (lobby.result!.counted[a] ?? 99) - (lobby.result!.counted[b] ?? 99),
      )
    : lobby.entrants;

  return (
    <Panel
      title={game.isFinal ? 'Final lobby' : `Lobby ${lobby.index + 1}`}
      actions={
        canEnter &&
        !editing && (
          <button className="text-sm text-primary" onClick={() => setEditing(true)}>
            {lobby.result ? 'Correct results' : 'Enter results'}
          </button>
        )
      }
    >
      {editing ? (
        <ResultForm
          t={t}
          game={game}
          lobby={lobby}
          names={names}
          onDone={() => {
            setEditing(false);
            reload();
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <ol className="flex flex-col divide-y divide-border text-sm">
            {rows.map((id) => {
              const placed = lobby.result?.placements.find((p) => p.entrantId === id);
              const counted = lobby.result?.counted[id];
              return (
                <li
                  key={id}
                  className={`flex items-center justify-between py-1.5 ${id === mine ? 'text-primary' : ''}`}
                >
                  <span>
                    <span className="font-medium">{names.get(id)?.username ?? 'Unknown'}</span>{' '}
                    <span className="text-muted">{names.get(id)?.riotId}</span>
                  </span>
                  {lobby.result && (
                    <span className="text-right">
                      {placed?.noShow ? (
                        <span className="text-warning">No-show</span>
                      ) : (
                        <>
                          {counted !== undefined && ordinal(counted)}
                          {placed?.placement !== undefined && placed.placement !== counted && (
                            <span className="text-muted">
                              {' '}
                              (in game {ordinal(placed.placement)})
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          {fillers > 0 && (
            <p className="text-xs text-muted">
              {fillers} open seat{fillers === 1 ? '' : 's'} for filler players, who do not count.
            </p>
          )}
          {!lobby.result && <p className="text-xs text-muted">Waiting for results.</p>}
        </>
      )}
    </Panel>
  );
}

function ResultForm({
  t,
  game,
  lobby,
  names,
  onDone,
  onCancel,
}: {
  t: TournamentDetail;
  game: TournamentGameView;
  lobby: LobbyView;
  names: Map<string, TournamentEntrant>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const initial = Object.fromEntries(
    lobby.entrants.map((id) => {
      const p = lobby.result?.placements.find((x) => x.entrantId === id);
      return [id, p?.noShow ? 'noshow' : p?.placement ? String(p.placement) : ''];
    }),
  );
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorResponse | null>(null);

  const used = Object.values(values).filter((v) => v && v !== 'noshow');
  const duplicates = new Set(used.filter((v, i) => used.indexOf(v) !== i));
  const missing = lobby.entrants.filter((id) => !values[id]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const res = await api(
      'PUT',
      `/tournaments/${t.id}/games/${game.sequence}/lobbies/${lobby.index}/result`,
      {
        placements: lobby.entrants.map((entrantId) =>
          values[entrantId] === 'noshow'
            ? { entrantId, noShow: true }
            : { entrantId, placement: Number(values[entrantId]) },
        ),
      },
    );
    setPending(false);
    if (res.ok) onDone();
    else setError(res.error);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <p className="text-xs text-muted">
        Enter the in-game placement Riot shows, 1 to 8. Fillers are skipped automatically, so gaps
        are fine. Players who did not play are no-shows and count as last.
      </p>
      {lobby.entrants.map((id) => (
        <label key={id} className="flex items-center justify-between gap-3 text-sm">
          <span>
            <span className="font-medium">{names.get(id)?.username}</span>{' '}
            <span className="text-muted">{names.get(id)?.riotId}</span>
          </span>
          <select
            value={values[id]}
            onChange={(e) => setValues({ ...values, [id]: e.target.value })}
            className={`rounded-md border bg-background px-2 py-1 ${
              duplicates.has(values[id] ?? '') ? 'border-warning' : 'border-border'
            }`}
          >
            <option value="">–</option>
            {Array.from({ length: TFT_LOBBY_SEATS }, (_, i) => (
              <option key={i} value={String(i + 1)}>
                {ordinal(i + 1)}
              </option>
            ))}
            <option value="noshow">No-show</option>
          </select>
        </label>
      ))}
      {duplicates.size > 0 && (
        <p className="text-sm text-warning">Two players have the same placement.</p>
      )}
      <FormError error={error} />
      <div className="flex gap-3">
        <Button pending={pending} disabled={pending || missing.length > 0 || duplicates.size > 0}>
          Save results
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Standings
// ---------------------------------------------------------------------------

function Standings({ t }: { t: TournamentDetail }) {
  const names = useMemo(() => new Map(t.entrants.map((e) => [e.id, e])), [t.entrants]);
  if (t.standings.length === 0) {
    return <p className="text-muted">Standings appear once the tournament starts.</p>;
  }
  const points = t.config.format === 'POINTS';
  const mine = t.viewer.registration?.id;
  const outLabel = (after: number) =>
    points ? `Out after stage ${after + 1}` : `Out in round ${after + 1}`;
  return (
    <div className="flex flex-col gap-3">
      {t.status === 'LIVE' && (
        <p className="text-sm text-muted">
          Live standings from the results entered so far.
          {!points && ' Everyone still in shares the top band until the final.'}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Place</th>
              <th className="px-4 py-2 font-medium">Player</th>
              {points && <th className="px-4 py-2 text-right font-medium">Competition points</th>}
              <th className="px-4 py-2 text-right font-medium">Games</th>
              <th className="px-4 py-2 text-right font-medium">Top 4</th>
              <th className="px-4 py-2 text-right font-medium">1st</th>
              <th className="px-4 py-2 font-medium">Placements</th>
            </tr>
          </thead>
          <tbody>
            {t.standings.map((s) => (
              <tr
                key={s.entrantId}
                className={`border-t border-border ${s.entrantId === mine ? 'bg-primary/10' : ''}`}
              >
                <td className="whitespace-nowrap px-4 py-2 font-medium">
                  {rankLabel(s.rank, s.rankTo)}
                </td>
                <td className="px-4 py-2">
                  {names.get(s.entrantId)?.username ?? 'Unknown'}
                  {s.eliminatedAfter !== undefined && (
                    <span className="ml-2 text-xs text-muted">{outLabel(s.eliminatedAfter)}</span>
                  )}
                </td>
                {points && <td className="px-4 py-2 text-right font-semibold">{s.points}</td>}
                <td className="px-4 py-2 text-right">{s.games}</td>
                <td className="px-4 py-2 text-right">{s.topFours}</td>
                <td className="px-4 py-2 text-right">{s.firstPlaces}</td>
                <td className="px-4 py-2 text-muted">{s.placements.join(' · ') || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Competition points count for this event only. They are not a skill rating.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Audit log (admins)
// ---------------------------------------------------------------------------

const ACTION_LABELS: Record<string, string> = {
  'tournament.created': 'Created the tournament',
  'tournament.updated': 'Edited the details',
  'tournament.published': 'Published; registration open',
  'tournament.check_in_opened': 'Opened check-in',
  'tournament.started': 'Started the tournament',
  'tournament.cancelled': 'Cancelled the tournament',
  'tournament.completed': 'Final results in; tournament finished',
  'registration.removed': 'Removed a player',
  'registration.checked_in': 'Checked a player in',
  'registration.check_in_undone': 'Undid a check-in',
  'result.entered': 'Entered results',
  'result.corrected': 'Corrected results',
};

function AuditLog({ id }: { id: string }) {
  const [entries, setEntries] = useState<AuditLogResponse['entries'] | null>(null);
  useEffect(() => {
    void api<AuditLogResponse>('GET', `/tournaments/${id}/audit-log`).then((res) => {
      if (res.ok) setEntries(res.data.entries);
    });
  }, [id]);
  if (!entries) return <p className="text-muted">Loading…</p>;
  return (
    <ol className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface text-sm">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-col gap-1 px-4 py-3">
          <div className="flex justify-between gap-3">
            <span className="font-medium">{ACTION_LABELS[e.action] ?? e.action}</span>
            <span className="text-muted">{formatDateTime(e.createdAt)}</span>
          </div>
          <span className="text-muted">
            {e.actor ?? 'Deleted user'}
            {describe(e.data)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Short human detail for an audit entry. */
function describe(data: unknown): string {
  if (typeof data !== 'object' || data === null) return '';
  const d = data as Record<string, unknown>;
  if (typeof d.game === 'number' && typeof d.lobby === 'number') {
    const after =
      (d.after as Array<{ username: string | null; placement?: number; noShow?: boolean }>) ?? [];
    const list = [...after]
      .sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99))
      .map((p) => `${p.username ?? '?'} ${p.noShow ? 'no-show' : ordinal(p.placement ?? 0)}`)
      .join(', ');
    return ` · game ${d.game}, lobby ${d.lobby}: ${list}`;
  }
  if (typeof d.username === 'string') return ` · ${d.username}`;
  if (typeof d.players === 'number') return ` · ${d.players} players`;
  return '';
}
