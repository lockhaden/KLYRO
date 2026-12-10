import { Logger } from '@nestjs/common';
import type { RiotKeyState, RiotPlatform } from '@tacticians-arena/contracts';

export interface RiotAccountInfo {
  puuid: string;
  gameName: string;
  tagLine: string;
}

export interface RiotSummonerInfo {
  profileIconId: number;
}

/** The parts of a tft-match-v1 match the platform uses. */
export interface TftMatchSummary {
  matchId: string;
  /** When the game started, ms since epoch. */
  startedAt: number;
  /** For example `standard`, `pairs` or a custom-game type; kept for diagnosis. */
  gameType: string | null;
  participants: Array<{ puuid: string; placement: number }>;
}

/**
 * The few Riot API calls the platform makes. Every feature has to work
 * without Riot access, so callers handle RiotUnavailableError with a manual
 * fallback (for Riot IDs: an admin check).
 */
export interface RiotClient {
  readonly enabled: boolean;
  /** How Riot answered the last call: whether the key works. */
  keyStatus(): RiotKeyStatus;
  /** account-v1: Riot ID to PUUID. Null if no such Riot ID. */
  accountByRiotId(
    gameName: string,
    tagLine: string,
    platform: RiotPlatform,
  ): Promise<RiotAccountInfo | null>;
  /** tft-summoner-v1: the account's TFT profile on a platform. Null if it has none there. */
  tftSummonerByPuuid(puuid: string, platform: RiotPlatform): Promise<RiotSummonerInfo | null>;
  /** tft-match-v1: a player's match IDs, newest first, from a time (ms) on. */
  tftMatchIds(puuid: string, platform: RiotPlatform, since: number): Promise<string[]>;
  /**
   * tft-match-v1: one match. Returns the summary and the raw payload, which
   * callers store apart from platform records. Null if Riot has no such match.
   */
  tftMatch(
    matchId: string,
    platform: RiotPlatform,
  ): Promise<{ summary: TftMatchSummary; raw: unknown } | null>;
}

export const RIOT_CLIENT = Symbol('RIOT_CLIENT');

export interface RiotKeyStatus {
  /** Null until the first call. */
  state: RiotKeyState | null;
  /** When the state was last seen (ms since epoch). */
  at: number | null;
}

/** Time source, injected so tests can run the limiter without waiting. */
export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** "20 calls per 1000 ms". */
export interface RateLimit {
  limit: number;
  windowMs: number;
}

/** Riot's development-key caps: 20 calls a second and 100 every two minutes. */
export const DEFAULT_RIOT_RATE_LIMITS: RateLimit[] = [
  { limit: 20, windowMs: 1000 },
  { limit: 100, windowMs: 120_000 },
];

/** Parses "20:1,100:120" (calls:seconds), the X-App-Rate-Limit format. Null if malformed. */
export function parseRateLimits(text: string | null | undefined): RateLimit[] | null {
  if (!text?.trim()) return null;
  const limits = text.split(',').map((part) => {
    const [calls, seconds] = part.trim().split(':').map(Number);
    return { limit: calls ?? NaN, windowMs: (seconds ?? NaN) * 1000 };
  });
  return limits.every((l) => Number.isInteger(l.limit) && l.limit > 0 && l.windowMs > 0)
    ? limits
    : null;
}

/** Share of each cap the limiter uses: other tools on the same key, and clock drift, need room. */
const RATE_LIMIT_SHARE = 0.9;

/**
 * A sliding-window limiter for the app key, shared by every Riot call. Calls
 * wait their turn in order; a call that would wait longer than maxWaitMs fails
 * at once instead, since a player is usually waiting on it.
 */
export class RateLimiter {
  private windows: Array<RateLimit & { stamps: number[] }> = [];
  private queue: Promise<unknown> = Promise.resolve();
  private blockedUntil = 0;

  constructor(
    limits: RateLimit[],
    private readonly clock: Clock,
    private readonly maxWaitMs = 10_000,
  ) {
    this.setLimits(limits);
  }

  /** Caps to stay under; calls already made keep counting. */
  setLimits(limits: RateLimit[]): void {
    // The longest window holds every recent call; old stamps age out on use.
    const recent = [...this.windows].sort((a, b) => b.windowMs - a.windowMs)[0]?.stamps ?? [];
    this.windows = limits.map((l) => ({
      limit: Math.max(1, Math.floor(l.limit * RATE_LIMIT_SHARE)),
      windowMs: l.windowMs,
      stamps: [...recent],
    }));
  }

  /** No calls at all for a while: Riot said Retry-After. */
  pause(ms: number): void {
    this.blockedUntil = Math.max(this.blockedUntil, this.clock.now() + ms);
  }

  /** Resolves when a call may go out, counting it; rejects if that is too far off. */
  acquire(): Promise<void> {
    const turn = this.queue.then(() => this.waitForSlot());
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  private async waitForSlot(): Promise<void> {
    for (;;) {
      const now = this.clock.now();
      let until = this.blockedUntil;
      for (const w of this.windows) {
        while (w.stamps.length > 0 && (w.stamps[0] as number) <= now - w.windowMs) w.stamps.shift();
        if (w.stamps.length >= w.limit)
          until = Math.max(until, (w.stamps[0] as number) + w.windowMs);
      }
      if (until <= now) break;
      if (until - now > this.maxWaitMs) throw new RiotUnavailableError('rate limited');
      await this.clock.sleep(until - now);
    }
    const now = this.clock.now();
    for (const w of this.windows) w.stamps.push(now);
  }
}

/** Retries after a 429 before giving up; each waits for Retry-After. */
const MAX_429_RETRIES = 2;

/** Riot is not configured, down, or rate limiting us. */
export class RiotUnavailableError extends Error {
  constructor(reason: string) {
    super(`Riot API unavailable: ${reason}`);
  }
}

/** account-v1 is served from regional clusters; any cluster can find any account. */
const ACCOUNT_REGION: Record<RiotPlatform, 'americas' | 'asia' | 'europe'> = {
  BR1: 'americas',
  LA1: 'americas',
  LA2: 'americas',
  NA1: 'americas',
  EUN1: 'europe',
  EUW1: 'europe',
  ME1: 'europe',
  RU: 'europe',
  TR1: 'europe',
  JP1: 'asia',
  KR: 'asia',
  OC1: 'asia',
  SG2: 'asia',
  TW2: 'asia',
  VN2: 'asia',
};

/** tft-match-v1 is served from routing regions, by the player's platform. */
export const MATCH_REGION: Record<RiotPlatform, 'americas' | 'asia' | 'europe' | 'sea'> = {
  BR1: 'americas',
  LA1: 'americas',
  LA2: 'americas',
  NA1: 'americas',
  EUN1: 'europe',
  EUW1: 'europe',
  ME1: 'europe',
  RU: 'europe',
  TR1: 'europe',
  JP1: 'asia',
  KR: 'asia',
  OC1: 'sea',
  SG2: 'sea',
  TW2: 'sea',
  VN2: 'sea',
};

interface RawTftMatch {
  metadata: { match_id: string };
  info: {
    /** When the game was created (ms). */
    gameCreation?: number;
    /** When the game ended (ms), despite the name: about gameCreation + game_length. */
    game_datetime?: number;
    tft_game_type?: string;
    participants: Array<{ puuid: string; placement: number }>;
  };
}

export interface HttpRiotClientOptions {
  timeoutMs?: number;
  /** Caps of the app key; X-App-Rate-Limit headers replace them when Riot sends others. */
  rateLimits?: RateLimit[];
  clock?: Clock;
  fetch?: typeof fetch;
}

export class HttpRiotClient implements RiotClient {
  readonly enabled = true;
  private readonly logger = new Logger('RiotApi');
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly clock: Clock;
  private readonly fetch: typeof fetch;
  private readonly limiter: RateLimiter;
  private appLimitHeader: string | null = null;
  private status: RiotKeyStatus = { state: null, at: null };

  constructor(apiKey: string, options: HttpRiotClientOptions = {}) {
    // Pasted keys often pick up quotes or spaces.
    this.apiKey = apiKey.trim().replace(/^["']|["']$/g, '');
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.clock = options.clock ?? systemClock;
    // Looked up per call, so tests can stub the global.
    this.fetch = options.fetch ?? ((...args) => fetch(...args));
    this.limiter = new RateLimiter(options.rateLimits ?? DEFAULT_RIOT_RATE_LIMITS, this.clock);
  }

  keyStatus(): RiotKeyStatus {
    return { ...this.status };
  }

  private setStatus(state: RiotKeyState): void {
    this.status = { state, at: this.clock.now() };
  }

  async accountByRiotId(gameName: string, tagLine: string, platform: RiotPlatform) {
    const host = `${ACCOUNT_REGION[platform]}.api.riotgames.com`;
    const path = `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
    const body = await this.get<RiotAccountInfo>(host, path);
    return body && { puuid: body.puuid, gameName: body.gameName, tagLine: body.tagLine };
  }

  async tftSummonerByPuuid(puuid: string, platform: RiotPlatform) {
    const host = `${platform.toLowerCase()}.api.riotgames.com`;
    const body = await this.get<RiotSummonerInfo>(
      host,
      `/tft/summoner/v1/summoners/by-puuid/${encodeURIComponent(puuid)}`,
    );
    return body && { profileIconId: body.profileIconId };
  }

  async tftMatchIds(puuid: string, platform: RiotPlatform, since: number) {
    const host = `${MATCH_REGION[platform]}.api.riotgames.com`;
    const query = `?start=0&count=20&startTime=${Math.floor(since / 1000)}`;
    const ids = await this.get<string[]>(
      host,
      `/tft/match/v1/matches/by-puuid/${encodeURIComponent(puuid)}/ids${query}`,
    );
    return ids ?? [];
  }

  async tftMatch(matchId: string, platform: RiotPlatform) {
    const host = `${MATCH_REGION[platform]}.api.riotgames.com`;
    const raw = await this.get<RawTftMatch>(
      host,
      `/tft/match/v1/matches/${encodeURIComponent(matchId)}`,
    );
    if (!raw) return null;
    return {
      raw,
      summary: {
        matchId: raw.metadata.match_id,
        startedAt: raw.info.gameCreation ?? raw.info.game_datetime ?? 0,
        gameType: raw.info.tft_game_type ?? null,
        participants: raw.info.participants.map((p) => ({
          puuid: p.puuid,
          placement: p.placement,
        })),
      },
    };
  }

  private async get<T>(host: string, path: string): Promise<T | null> {
    let res: Response;
    for (let attempt = 0; ; attempt++) {
      await this.limiter.acquire();
      try {
        res = await this.fetch(`https://${host}${path}`, {
          headers: { 'X-Riot-Token': this.apiKey },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        throw new RiotUnavailableError(String(error));
      }
      this.learnLimits(res.headers.get('X-App-Rate-Limit'));
      if (res.status !== 429) break;
      this.setStatus('rate_limited');
      const seconds = Number(res.headers.get('Retry-After'));
      // Every call waits, not just this one: the key as a whole is over its limit.
      this.limiter.pause(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000);
      this.logger.warn(`Riot rate limit hit (Retry-After ${seconds || '?'} s)`);
      if (attempt >= MAX_429_RETRIES) throw new RiotUnavailableError('rate limited');
    }
    if (res.status === 401 || res.status === 403) {
      if (this.status.state !== 'rejected') {
        // Players only see "not available"; whoever runs the server needs the cause.
        this.logger.error(
          `Riot rejected the API key (HTTP ${res.status}). Development keys expire every 24 hours: get a new one at developer.riotgames.com and update RIOT_API_KEY.`,
        );
      }
      this.setStatus('rejected');
      throw new RiotUnavailableError(`HTTP ${res.status}`);
    }
    if (res.ok || res.status === 404) this.setStatus('ok');
    if (res.status === 404) return null;
    if (!res.ok) {
      this.logger.warn(`Riot API answered HTTP ${res.status} for ${host}${path.split('/by-')[0]}`);
      throw new RiotUnavailableError(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  /** Follows the caps Riot reports for the key, e.g. once a production key replaces a dev key. */
  private learnLimits(header: string | null): void {
    if (!header || header === this.appLimitHeader) return;
    const limits = parseRateLimits(header);
    if (!limits) return;
    this.appLimitHeader = header;
    this.limiter.setLimits(limits);
  }
}

/** Used when no RIOT_API_KEY is set. */
export class DisabledRiotClient implements RiotClient {
  readonly enabled = false;
  keyStatus(): RiotKeyStatus {
    return { state: null, at: null };
  }
  async accountByRiotId(): Promise<never> {
    throw new RiotUnavailableError('no API key configured');
  }
  async tftSummonerByPuuid(): Promise<never> {
    throw new RiotUnavailableError('no API key configured');
  }
  async tftMatchIds(): Promise<never> {
    throw new RiotUnavailableError('no API key configured');
  }
  async tftMatch(): Promise<never> {
    throw new RiotUnavailableError('no API key configured');
  }
}
