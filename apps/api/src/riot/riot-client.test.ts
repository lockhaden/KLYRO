import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpRiotClient, RiotUnavailableError } from './riot-client';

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
