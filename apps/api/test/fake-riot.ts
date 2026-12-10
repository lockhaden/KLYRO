import type { RiotPlatform } from '@tacticians-arena/contracts';
import {
  MATCH_REGION,
  type RiotAccountInfo,
  type RiotClient,
  type RiotSummonerInfo,
  type RiotKeyStatus,
  RiotUnavailableError,
  type TftMatchSummary,
} from '../src/riot/riot-client';

/** Like Riot: a match is only served by its own regional cluster (NA1_… by americas). */
function inRegion(matchId: string, platform: RiotPlatform): boolean {
  const own = MATCH_REGION[matchId.split('_')[0] as RiotPlatform];
  return own === undefined || own === MATCH_REGION[platform];
}

/** An in-memory Riot: accounts by Riot ID, TFT profiles by PUUID and platform. */
export class FakeRiotClient implements RiotClient {
  enabled = true;
  down = false;
  private accounts = new Map<string, RiotAccountInfo>();
  private summoners = new Map<string, RiotSummonerInfo>();
  private matches: TftMatchSummary[] = [];
  /** Riot calls made, for checking how much each import costs. */
  calls = 0;
  /** account-v1 lookups made. */
  accountCalls = 0;
  status: RiotKeyStatus = { state: null, at: null };

  keyStatus(): RiotKeyStatus {
    return this.status;
  }

  clear(): void {
    this.accounts.clear();
    this.summoners.clear();
    this.matches = [];
    this.calls = 0;
    this.accountCalls = 0;
    this.enabled = true;
    this.down = false;
    this.status = { state: null, at: null };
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
    this.accountCalls += 1;
    return this.accounts.get(`${gameName}#${tagLine}`.toLowerCase()) ?? null;
  }

  async tftSummonerByPuuid(puuid: string, platform: RiotPlatform) {
    if (this.down) throw new RiotUnavailableError('down');
    return this.summoners.get(`${puuid}@${platform}`) ?? null;
  }

  /** A TFT match Riot will report for each of its participants. */
  addMatch(match: TftMatchSummary): void {
    this.matches = this.matches.filter((m) => m.matchId !== match.matchId);
    this.matches.push(match);
  }

  async tftMatchIds(puuid: string, platform: RiotPlatform, since: number) {
    if (this.down) throw new RiotUnavailableError('down');
    this.calls += 1;
    return this.matches
      .filter((m) => inRegion(m.matchId, platform))
      .filter((m) => m.startedAt >= since && m.participants.some((p) => p.puuid === puuid))
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((m) => m.matchId);
  }

  async tftMatch(matchId: string, platform: RiotPlatform) {
    if (this.down) throw new RiotUnavailableError('down');
    this.calls += 1;
    const match = this.matches.find((m) => m.matchId === matchId && inRegion(matchId, platform));
    return match ? { summary: match, raw: { fake: true, ...match } } : null;
  }
}
