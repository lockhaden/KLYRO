// Plain values the web app needs in the browser. No zod here: importing
// '@tacticians-arena/contracts/constants' keeps zod out of the page's JavaScript.

/**
 * Riot platforms a TFT player can compete on. Kept here rather than as a
 * database enum so the list can follow Riot's server changes without a migration.
 */
export const RIOT_PLATFORMS = [
  'BR1',
  'EUN1',
  'EUW1',
  'JP1',
  'KR',
  'LA1',
  'LA2',
  'ME1',
  'NA1',
  'OC1',
  'RU',
  'SG2',
  'TR1',
  'TW2',
  'VN2',
] as const;

/** Seats in a TFT lobby. Mirrors TFT_LOBBY_SIZE in packages/engine. */
export const TFT_LOBBY_SEATS = 8;

/** Default points: 8 for 1st down to 1 for 8th. */
export const DEFAULT_POINTS_TABLE: readonly number[] = [8, 7, 6, 5, 4, 3, 2, 1];

/** Image of a profile icon from Riot's Data Dragon CDN. */
export function profileIconUrl(iconId: number, ddragonVersion: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/profileicon/${iconId}.png`;
}

export * from './time.js';
