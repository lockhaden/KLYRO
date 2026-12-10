'use client';

import type { LobbyView, TournamentDetail, TournamentGameView } from '@tacticians-arena/contracts';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ResultForm } from '@/components/result-form';
import { RiotImportButton, RiotSourceNote } from '@/components/riot-import';
import { Panel, SeatBar, StatusBadge } from '@/components/tournament-ui';
import { gameLabel, ordinal, useTournament } from '@/lib/tournaments';

/**
 * Match day: the current game's lobbies, all open for result entry at once.
 * The page refreshes while the event is live, so when the last lobby is in,
 * the next round's lobbies appear here without leaving the page.
 */
export default function RunTournamentPage() {
  const { id } = useParams<{ id: string }>();
  const { data: t, missing, reload } = useTournament(id);

  if (missing) return <Shell>Tournament not found.</Shell>;
  if (!t) return <Shell>Loading…</Shell>;
  if (!t.viewer.canManage) return <Shell>Only admins can run tournaments.</Shell>;

  const game = t.games.at(-1);
  if (t.status !== 'LIVE' || !game) {
    return (
      <Shell t={t}>
        <p className="panel p-6 text-muted">
          {t.status === 'COMPLETED' ? (
            <>
              The tournament is finished.{' '}
              <a className="text-primary" href={`/tournaments/${t.id}?tab=standings`}>
                See the final standings
              </a>
              .
            </>
          ) : t.status === 'CANCELLED' ? (
            'The tournament was cancelled.'
          ) : (
            <>
              Match day starts when you start the tournament.{' '}
              <a className="text-primary" href={`/tournaments/${t.id}`}>
                Back to the tournament
              </a>
              .
            </>
          )}
        </p>
      </Shell>
    );
  }
  return (
    <Shell t={t}>
      <CurrentGame key={game.sequence} t={t} game={game} reload={reload} />
    </Shell>
  );
}

function Shell({ t, children }: { t?: TournamentDetail; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-2">
        <a
          href={t ? `/tournaments/${t.id}` : '/organize'}
          className="text-sm text-muted hover:text-foreground"
        >
          ← {t ? t.name : 'Organize'}
        </a>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-bold">Match day</h1>
          {t && <StatusBadge status={t.status} />}
        </div>
      </header>
      {typeof children === 'string' ? <p className="text-muted">{children}</p> : children}
    </main>
  );
}

function CurrentGame({
  t,
  game,
  reload,
}: {
  t: TournamentDetail;
  game: TournamentGameView;
  reload: () => void;
}) {
  const names = useMemo(() => new Map(t.entrants.map((e) => [e.id, e])), [t.entrants]);
  const [copied, setCopied] = useState(false);
  const reported = game.lobbies.filter((l) => l.result).length;
  const total = game.lobbies.length;
  const label = gameLabel(t.config, game);
  // Waiting lobbies first, so the next one to enter is always at the top.
  const ordered = [...game.lobbies].sort(
    (a, b) => Number(a.result !== null) - Number(b.result !== null) || a.index - b.index,
  );

  async function copyLobbies() {
    const text = game.lobbies
      .map(
        (l) =>
          `${game.isFinal ? 'Final lobby' : `Lobby ${l.index + 1}`}\n` +
          l.entrants
            .map(
              (e) =>
                `- ${names.get(e)?.username ?? '?'} (${names.get(e)?.riotId ?? '?'})${e === l.leaderId ? ' - lobby leader, sends the invites' : ''}`,
            )
            .join('\n'),
      )
      .join('\n\n');
    await navigator.clipboard.writeText(`${t.name}: ${label}\n\n${text}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <Panel
        title={label}
        actions={
          <button onClick={copyLobbies} className="btn-secondary !px-3 !py-1.5 !text-xs">
            {copied ? 'Copied' : 'Copy lobby lists'}
          </button>
        }
      >
        <div className="flex flex-col gap-2">
          <span className="text-sm">
            {reported} of {total} lobbies reported
          </span>
          <SeatBar taken={reported} max={total} />
        </div>
        <p className="text-sm text-muted">
          Each lobby leader invites their lobby to a Normal TFT game.{' '}
          {t.riotImport
            ? 'Placements come from Riot match history: it is checked every couple of minutes once a game has had time to finish, and a lobby fills in on its own once every player is found. Enter placements by hand only when Riot cannot find the game; hand-entered results are never replaced.'
            : 'Enter the in-game placement Riot shows for each player, 1st to 8th. Filler players are skipped, so gaps are fine. Players who did not play are no-shows and count as last.'}{' '}
          {game.isFinal
            ? 'This is the final lobby: its results decide the winner.'
            : 'When every lobby is in, the next lobbies appear here on their own.'}
        </p>
      </Panel>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ordered.map((l) => (
          <LobbyEntry key={l.index} t={t} game={game} lobby={l} names={names} reload={reload} />
        ))}
      </div>
    </>
  );
}

function LobbyEntry({
  t,
  game,
  lobby,
  names,
  reload,
}: {
  t: TournamentDetail;
  game: TournamentGameView;
  lobby: LobbyView;
  names: Map<string, TournamentDetail['entrants'][number]>;
  reload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const title = game.isFinal ? 'Final lobby' : `Lobby ${lobby.index + 1}`;

  if (lobby.result && !editing) {
    const rows = [...lobby.entrants].sort(
      (a, b) => (lobby.result!.counted[a] ?? 99) - (lobby.result!.counted[b] ?? 99),
    );
    return (
      <Panel
        title={`${title} ✓`}
        actions={
          <button className="link text-sm" onClick={() => setEditing(true)}>
            Correct by hand
          </button>
        }
      >
        <ol className="flex flex-col gap-1 text-sm">
          {rows.map((id) => {
            const noShow = lobby.result!.placements.find((p) => p.entrantId === id)?.noShow;
            return (
              <li key={id} className="flex justify-between">
                <span>{names.get(id)?.username}</span>
                <span className={noShow ? 'text-warning' : 'text-muted'}>
                  {noShow ? 'No-show' : ordinal(lobby.result!.counted[id] ?? 0)}
                </span>
              </li>
            );
          })}
        </ol>
        {lobby.result.source === 'RIOT_API' && (
          <RiotSourceNote matchId={lobby.result.riotMatchId} />
        )}
      </Panel>
    );
  }

  return (
    <Panel title={title}>
      <p className="text-sm text-muted">
        Lobby leader: <span className="text-foreground">{names.get(lobby.leaderId)?.username}</span>{' '}
        ({names.get(lobby.leaderId)?.riotId})
      </p>
      {t.riotImport && !lobby.result && !editing ? (
        <>
          <p className="flex items-start gap-3 border-l-2 border-secondary bg-secondary/10 p-3 text-sm">
            <span className="live-dot mt-1.5 shrink-0 text-secondary" />
            <span>
              Waiting for Riot. Match history is checked automatically every couple of minutes, and
              the result appears here on its own.
            </span>
          </p>
          <RiotImportButton t={t} game={game} lobbyIndex={lobby.index} onImported={reload} />
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="self-start text-sm text-muted underline-offset-4 hover:text-foreground hover:underline"
          >
            Riot can’t find it? Enter placements by hand
          </button>
        </>
      ) : (
        <ResultForm
          t={t}
          game={game}
          lobby={lobby}
          names={names}
          compact
          onDone={() => {
            setEditing(false);
            reload();
          }}
          onCancel={lobby.result || t.riotImport ? () => setEditing(false) : undefined}
        />
      )}
    </Panel>
  );
}
