import { Logger } from '@nestjs/common';
import type { RiotPlatform } from '@tacticians-arena/contracts';

export interface RiotAccountInfo {
  puuid: string;
  gameName: string;
  tagLine: string;
}

export interface RiotSummonerInfo {
  profileIconId: number;
}

/**
 * The few Riot API calls the platform makes. Every feature has to work
 * without Riot access, so callers handle RiotUnavailableError with a manual
 * fallback (for Riot IDs: an admin check).
 */
export interface RiotClient {
  readonly enabled: boolean;
  /** account-v1: Riot ID to PUUID. Null if no such Riot ID. */
  accountByRiotId(
    gameName: string,
    tagLine: string,
    platform: RiotPlatform,
  ): Promise<RiotAccountInfo | null>;
  /** tft-summoner-v1: the account's TFT profile on a platform. Null if it has none there. */
  tftSummonerByPuuid(puuid: string, platform: RiotPlatform): Promise<RiotSummonerInfo | null>;
}

export const RIOT_CLIENT = Symbol('RIOT_CLIENT');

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

export class HttpRiotClient implements RiotClient {
  readonly enabled = true;
  private readonly logger = new Logger('RiotApi');
  private readonly apiKey: string;
  constructor(
    apiKey: string,
    private readonly timeoutMs = 5000,
  ) {
    // Pasted keys often pick up quotes or spaces.
    this.apiKey = apiKey.trim().replace(/^["']|["']$/g, '');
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

  private async get<T>(host: string, path: string): Promise<T | null> {
    let res: Response;
    try {
      res = await fetch(`https://${host}${path}`, {
        headers: { 'X-Riot-Token': this.apiKey },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new RiotUnavailableError(String(error));
    }
    if (res.status === 404) return null;
    if (res.status === 401 || res.status === 403) {
      // Players only see "not available"; whoever runs the server needs the cause.
      this.logger.error(
        `Riot rejected the API key (HTTP ${res.status}). Development keys expire every 24 hours: get a new one at developer.riotgames.com and update RIOT_API_KEY.`,
      );
    } else if (!res.ok) {
      this.logger.warn(`Riot API answered HTTP ${res.status} for ${host}${path.split('/by-')[0]}`);
    }
    if (!res.ok) throw new RiotUnavailableError(`HTTP ${res.status}`);
    return (await res.json()) as T;
  }
}

/** Used when no RIOT_API_KEY is set. */
export class DisabledRiotClient implements RiotClient {
  readonly enabled = false;
  async accountByRiotId(): Promise<never> {
    throw new RiotUnavailableError('no API key configured');
  }
  async tftSummonerByPuuid(): Promise<never> {
    throw new RiotUnavailableError('no API key configured');
  }
}
