import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_RIOT_RATE_LIMITS,
  HttpRiotClient,
  RateLimiter,
  RiotUnavailableError,
  parseRateLimits,
} from './riot-client';

function mockFetch(status: number, body: unknown = {}) {
  const fn = vi.fn(
    async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('HttpRiotClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends a pasted key without quotes or spaces, to the right regional host', async () => {
    const fetch = mockFetch(200, { puuid: 'p', gameName: 'Ana', tagLine: 'EUW' });
    const client = new HttpRiotClient('  "RGAPI-abc"\n');
    expect(await client.accountByRiotId('Ana Plays', 'EUW', 'EUW1')).toEqual({
      puuid: 'p',
      gameName: 'Ana',
      tagLine: 'EUW',
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(
      'https://europe.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Ana%20Plays/EUW',
    );
    expect((init?.headers as Record<string, string>)['X-Riot-Token']).toBe('RGAPI-abc');
  });

  it('routes NA1 account and TFT match calls to americas', async () => {
    const fetch = mockFetch(200, {
      puuid: 'p',
      gameName: 'Ana',
      tagLine: 'NA1',
      metadata: { match_id: 'NA1_5000000001' },
      info: { game_datetime: 1765400000000, tft_game_type: 'standard', participants: [] },
    });
    const client = new HttpRiotClient('k');
    await client.accountByRiotId('Ana', 'NA1', 'NA1');
    // Matches are cut off with Riot's startTime, in seconds.
    await client.tftMatchIds('p', 'NA1', 1765400000000);
    const match = await client.tftMatch('NA1_5000000001', 'NA1');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://americas.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Ana/NA1',
      'https://americas.api.riotgames.com/tft/match/v1/matches/by-puuid/p/ids?start=0&count=20&startTime=1765400000',
      'https://americas.api.riotgames.com/tft/match/v1/matches/NA1_5000000001',
    ]);
    expect(match?.summary.matchId).toBe('NA1_5000000001');
    expect(match?.summary.startedAt).toBe(1765400000000); // No gameCreation: falls back to game_datetime.
  });

  it('takes the start from gameCreation, not game_datetime (the end)', async () => {
    mockFetch(200, {
      metadata: { match_id: 'EUW1_1' },
      info: { gameCreation: 1765400000000, game_datetime: 1765402000000, participants: [] },
    });
    const match = await new HttpRiotClient('k').tftMatch('EUW1_1', 'EUW1');
    expect(match?.summary.startedAt).toBe(1765400000000);
  });

  it('reads the TFT profile icon from the platform host', async () => {
    const fetch = mockFetch(200, { profileIconId: 7, puuid: 'p' });
    expect(await new HttpRiotClient('k').tftSummonerByPuuid('p', 'NA1')).toEqual({
      profileIconId: 7,
    });
    expect(fetch.mock.calls[0]![0]).toBe(
      'https://na1.api.riotgames.com/tft/summoner/v1/summoners/by-puuid/p',
    );
  });

  it('treats 404 as not found and a rejected or expired key as unavailable', async () => {
    mockFetch(404);
    expect(await new HttpRiotClient('k').accountByRiotId('A', 'B', 'KR')).toBeNull();
    mockFetch(403);
    await expect(new HttpRiotClient('k').accountByRiotId('A', 'B', 'KR')).rejects.toBeInstanceOf(
      RiotUnavailableError,
    );
  });
});

/** Time that only moves when someone sleeps. */
function fakeClock(start = 1_000_000) {
  const clock = {
    t: start,
    slept: [] as number[],
    now: () => clock.t,
    sleep: async (ms: number) => {
      clock.slept.push(ms);
      clock.t += ms;
    },
  };
  return clock;
}

/** A fetch that answers from a list, one response per call. */
function scriptedFetch(...responses: Array<() => Response>) {
  const calls: number[] = [];
  const fn = vi.fn(async () => {
    const next = responses.shift() ?? (() => new Response('{}', { status: 200 }));
    return next();
  });
  return { fn: fn as unknown as typeof fetch, calls, mock: fn };
}

const ok =
  (headers: Record<string, string> = {}) =>
  () =>
    new Response(JSON.stringify({ puuid: 'p', gameName: 'A', tagLine: 'B' }), {
      status: 200,
      headers,
    });
const tooMany = (retryAfter?: string) => () =>
  new Response('{}', { status: 429, headers: retryAfter ? { 'Retry-After': retryAfter } : {} });

describe('RateLimiter', () => {
  it('stays under every window, waiting as little as it can', async () => {
    const clock = fakeClock();
    // 10 per second and 18 per minute, used at 90%: 9 and 16.
    const limiter = new RateLimiter(
      [
        { limit: 10, windowMs: 1000 },
        { limit: 18, windowMs: 60_000 },
      ],
      clock,
      120_000,
    );
    const times: number[] = [];
    for (let i = 0; i < 17; i++) {
      await limiter.acquire();
      times.push(clock.now() - 1_000_000);
    }
    expect(times.slice(0, 9).every((t) => t === 0)).toBe(true);
    expect(times.slice(9, 16).every((t) => t === 1000)).toBe(true);
    expect(times[16]).toBe(60_000); // The minute window is full until the first call ages out.
  });

  it('fails at once rather than make a caller wait too long', async () => {
    const clock = fakeClock();
    const limiter = new RateLimiter([{ limit: 1, windowMs: 120_000 }], clock, 10_000);
    await limiter.acquire();
    await expect(limiter.acquire()).rejects.toBeInstanceOf(RiotUnavailableError);
    expect(clock.slept).toEqual([]);
  });

  it('holds every call during a pause', async () => {
    const clock = fakeClock();
    const limiter = new RateLimiter(DEFAULT_RIOT_RATE_LIMITS, clock);
    limiter.pause(3000);
    await limiter.acquire();
    expect(clock.slept).toEqual([3000]);
  });
});

describe('HttpRiotClient rate limits and key status', () => {
  it('waits for Retry-After after a 429 and tries again', async () => {
    const clock = fakeClock();
    const f = scriptedFetch(tooMany('2'), ok());
    const client = new HttpRiotClient('k', { clock, fetch: f.fn });
    expect(await client.accountByRiotId('A', 'B', 'EUW1')).toMatchObject({ puuid: 'p' });
    expect(f.mock).toHaveBeenCalledTimes(2);
    expect(clock.slept).toEqual([2000]);
    expect(client.keyStatus()).toEqual({ state: 'ok', at: clock.now() });
  });

  it('gives up after two retries and reports rate limiting', async () => {
    const clock = fakeClock();
    const f = scriptedFetch(tooMany('1'), tooMany('1'), tooMany('1'), ok());
    const client = new HttpRiotClient('k', { clock, fetch: f.fn });
    await expect(client.accountByRiotId('A', 'B', 'EUW1')).rejects.toBeInstanceOf(
      RiotUnavailableError,
    );
    expect(f.mock).toHaveBeenCalledTimes(3);
    expect(client.keyStatus().state).toBe('rate_limited');
  });

  it('does not wait out a long Retry-After', async () => {
    const clock = fakeClock();
    const f = scriptedFetch(tooMany('90'), ok());
    const client = new HttpRiotClient('k', { clock, fetch: f.fn });
    await expect(client.accountByRiotId('A', 'B', 'EUW1')).rejects.toBeInstanceOf(
      RiotUnavailableError,
    );
    expect(f.mock).toHaveBeenCalledTimes(1);
    expect(clock.slept).toEqual([]);
  });

  it('records a rejected key, and recovers once a call works', async () => {
    const clock = fakeClock();
    const f = scriptedFetch(() => new Response('{}', { status: 401 }), ok());
    const client = new HttpRiotClient('k', { clock, fetch: f.fn });
    expect(client.keyStatus()).toEqual({ state: null, at: null });
    await expect(client.accountByRiotId('A', 'B', 'EUW1')).rejects.toBeInstanceOf(
      RiotUnavailableError,
    );
    expect(client.keyStatus()).toEqual({ state: 'rejected', at: clock.now() });
    await client.accountByRiotId('A', 'B', 'EUW1');
    expect(client.keyStatus().state).toBe('ok');
  });

  it('follows the caps Riot reports in X-App-Rate-Limit', async () => {
    const clock = fakeClock();
    const f = scriptedFetch(ok({ 'X-App-Rate-Limit': '2:10' }));
    const client = new HttpRiotClient('k', { clock, fetch: f.fn });
    await client.accountByRiotId('A', 'B', 'EUW1'); // learns 2 per 10 s (1 at 90%)
    await client.accountByRiotId('A', 'B', 'EUW1');
    expect(clock.slept).toEqual([10_000]);
  });

  it('parses limit settings and ignores bad ones', () => {
    expect(parseRateLimits('20:1, 100:120')).toEqual(DEFAULT_RIOT_RATE_LIMITS);
    expect(parseRateLimits('20')).toBeNull();
    expect(parseRateLimits('')).toBeNull();
  });
});
