import type {
  MeResponse,
  TournamentConfig,
  TournamentDetail,
  TournamentFormat,
  TournamentGameView,
  TournamentStatus,
} from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { api } from './api';

export const FORMAT_LABELS: Record<TournamentFormat, string> = {
  TOP4_CUT: 'Top 4 cut',
  POINTS: 'Points',
};

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  DRAFT: 'Draft',
  REGISTRATION: 'Registration open',
  CHECK_IN: 'Check-in open',
  LIVE: 'Live',
  COMPLETED: 'Finished',
  CANCELLED: 'Cancelled',
};

/** Tailwind classes for a status badge. */
export const STATUS_STYLES: Record<TournamentStatus, string> = {
  DRAFT: 'border-border text-muted',
  REGISTRATION: 'border-secondary/50 bg-secondary/10 text-secondary',
  CHECK_IN: 'border-primary/50 bg-primary/10 text-primary',
  LIVE: 'border-rose-500/60 bg-rose-500/15 text-rose-300',
  COMPLETED: 'border-success/40 bg-success/10 text-success',
  CANCELLED: 'border-border text-muted line-through',
};

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** "3rd" or, for a shared band, "9th–16th". */
export function rankLabel(rank: number, rankTo?: number): string {
  return rankTo && rankTo > rank ? `${ordinal(rank)}–${ordinal(rankTo)}` : ordinal(rank);
}

/** In the viewer's own time zone, named, so NA and EU players can't misread an event time. */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

/** Name of a game or round as players know it. */
export function gameLabel(config: TournamentConfig, game: TournamentGameView): string {
  if (config.format === 'TOP4_CUT') {
    return game.isFinal ? 'Final lobby' : `Round ${game.gameInStage + 1}`;
  }
  const stageCount = config.stages.length;
  const inStage = `Game ${game.gameInStage + 1}`;
  if (game.isFinal && config.stages[game.stage]?.games === 1) return 'Final lobby';
  return stageCount > 1 ? `Stage ${game.stage + 1} · ${inStage}` : inStage;
}

/** One-line description of a format's settings. */
export function formatSummary(config: TournamentConfig): string {
  if (config.format === 'TOP4_CUT') {
    return 'The top 4 of every lobby advance each round until a final lobby of 8.';
  }
  const stages = config.stages
    .map((s, i) =>
      s.advance
        ? `stage ${i + 1}: ${s.games} game${s.games === 1 ? '' : 's'}, top ${s.advance} advance`
        : `stage ${i + 1}: ${s.games} game${s.games === 1 ? '' : 's'}`,
    )
    .join('; ');
  return `Points per placement ${config.pointsByPlacement.join(' / ')}. ${stages.charAt(0).toUpperCase()}${stages.slice(1)}.`;
}

// Components that mount together (header and page) share one GET /me.
let meLoading: Promise<MeResponse | null> | null = null;

/** The signed-in user, or null for visitors. `undefined` while loading. */
export function useMe(): MeResponse | null | undefined {
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined);
  useEffect(() => {
    // Shared only while in flight, so a later mount (after signing in or out) asks again.
    meLoading ??= api<MeResponse>('GET', '/me')
      .then((res) => (res.ok ? res.data : null))
      .finally(() => setTimeout(() => (meLoading = null), 0));
    void meLoading.then(setMe);
  }, []);
  return me;
}

export function isAdmin(me: MeResponse | null | undefined): boolean {
  return me?.roles.includes('ADMIN') ?? false;
}

/** Loads a tournament and refreshes it while things are happening. */
export function useTournament(id: string) {
  const [data, setData] = useState<TournamentDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void api<TournamentDetail>('GET', `/tournaments/${id}`).then((res) => {
      if (cancelled) return;
      if (res.ok) setData(res.data);
      else if (res.error.statusCode === 404) setMissing(true);
    });
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  const live = data?.status === 'LIVE' || data?.status === 'CHECK_IN';
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setVersion((v) => v + 1), 15_000);
    return () => clearInterval(timer);
  }, [live]);

  return { data, missing, reload: () => setVersion((v) => v + 1) };
}

/** Sends signed-in users away from pages meant for visitors (sign in, sign up). */
export function useRedirectIfSignedIn(to = '/profile'): void {
  useEffect(() => {
    void api<MeResponse>('GET', '/me').then((res) => {
      if (res.ok) window.location.replace(to);
    });
  }, [to]);
}
