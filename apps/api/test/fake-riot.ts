import type { RiotPlatform } from '@tacticians-arena/contracts';
import {
  type RiotAccountInfo,
  type RiotClient,
  type RiotSummonerInfo,
  RiotUnavailableError,
} from '../src/riot/riot-client';

/** An in-memory Riot: accounts by Riot ID, TFT profiles by PUUID and platform. */
export class FakeRiotClient implements RiotClient {
  enabled = true;
  down = false;
  private accounts = new Map<string, RiotAccountInfo>();
  private summoners = new Map<string, RiotSummonerInfo>();

  clear(): void {
    this.accounts.clear();
    this.summoners.clear();
    this.enabled = true;
    this.down = false;
  }

  /** Adds a Riot account with a TFT profile on one platform. */
  addPlayer(
    gameName: string,
    tagLine: string,
    puuid: string,
    platform: RiotPlatform,
    icon: number,
  ) {
    this.accounts.set(`${gameName}#${tagLine}`.toLowerCase(), { puuid, gameName, tagLine });
    this.summoners.set(`${puuid}@${platform}`, { profileIconId: icon });
  }

  setIcon(puuid: string, platform: RiotPlatform, icon: number): void {
    this.summoners.set(`${puuid}@${platform}`, { profileIconId: icon });
  }

  async accountByRiotId(gameName: string, tagLine: string) {
    if (this.down) throw new RiotUnavailableError('down');
    return this.accounts.get(`${gameName}#${tagLine}`.toLowerCase()) ?? null;
  }

  async tftSummonerByPuuid(puuid: string, platform: RiotPlatform) {
    if (this.down) throw new RiotUnavailableError('down');
    return this.summoners.get(`${puuid}@${platform}`) ?? null;
  }
}
