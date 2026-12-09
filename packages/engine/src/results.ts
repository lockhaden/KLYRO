import { EngineError } from './errors.js';
import { TFT_LOBBY_SIZE } from './lobbies.js';
import { compareIds } from './formats/shared.js';
import type { EffectivePlacement, EntrantId, Lobby, LobbyResult } from './types.js';

/**
 * Checks one lobby's result: every entrant in the lobby is listed exactly once,
 * either with an in-game placement or as a no-show; placements are whole
 * numbers from 1 to the lobby size; no two entrants share a placement; and
 * nobody outside the lobby is listed. Filler seats are not listed, so gaps in
 * placements are allowed.
 *
 * Returns the problems found; an empty list means the result is valid.
 */
export function checkLobbyResult(
  lobby: Lobby,
  result: LobbyResult,
  lobbySize: number = TFT_LOBBY_SIZE,
): string[] {
  const problems: string[] = [];
  if (result.lobbyIndex !== lobby.index) {
    problems.push(
      `Result is for lobby ${result.lobbyIndex + 1}, expected lobby ${lobby.index + 1}.`,
    );
  }
  const members = new Set(lobby.entrants);
  const seenEntrants = new Set<EntrantId>();
  const seenPlacements = new Set<number>();
  for (const { entrantId, placement, noShow } of result.placements) {
    if (!members.has(entrantId)) problems.push(`${entrantId} is not in this lobby.`);
    if (seenEntrants.has(entrantId)) problems.push(`${entrantId} has more than one placement.`);
    seenEntrants.add(entrantId);
    if (noShow) {
      if (placement !== undefined) {
        problems.push(`${entrantId} is a no-show and cannot also have a placement.`);
      }
      continue;
    }
    if (placement === undefined) {
      problems.push(`${entrantId} needs a placement or must be marked as a no-show.`);
    } else if (!Number.isInteger(placement) || placement < 1 || placement > lobbySize) {
      problems.push(`${entrantId} has placement ${placement}; it must be 1 to ${lobbySize}.`);
    } else if (seenPlacements.has(placement)) {
      problems.push(`Placement ${placement} is used more than once.`);
    }
    if (placement !== undefined) seenPlacements.add(placement);
  }
  for (const entrantId of lobby.entrants) {
    if (!seenEntrants.has(entrantId)) problems.push(`${entrantId} has no placement.`);
  }
  return problems;
}

/** Like checkLobbyResult, but throws an EngineError listing every problem. */
export function assertLobbyResult(lobby: Lobby, result: LobbyResult, lobbySize?: number): void {
  const problems = checkLobbyResult(lobby, result, lobbySize);
  if (problems.length > 0) {
    throw new EngineError(`Invalid result for lobby ${lobby.index + 1}: ${problems.join(' ')}`);
  }
}

/** Matches each lobby to its result by index, validating both. */
export function pairResults(
  lobbies: readonly Lobby[],
  results: readonly LobbyResult[],
  lobbySize?: number,
): Array<{ lobby: Lobby; result: LobbyResult }> {
  if (results.length !== lobbies.length) {
    throw new EngineError(`Expected ${lobbies.length} lobby results, got ${results.length}.`);
  }
  return lobbies.map((lobby) => {
    const result = results.find((r) => r.lobbyIndex === lobby.index);
    if (!result) throw new EngineError(`Missing result for lobby ${lobby.index + 1}.`);
    assertLobbyResult(lobby, result, lobbySize);
    return { lobby, result };
  });
}

/**
 * Placements as the competition counts them, best first. Filler players are
 * skipped: if a filler wins and tournament players finish 2nd to 7th, they
 * count as 1st to 6th. No-shows all take the lobby's last place.
 */
export function effectivePlacements(result: LobbyResult): EffectivePlacement[] {
  const played = result.placements
    .filter((p) => !p.noShow)
    .sort((a, b) => (a.placement as number) - (b.placement as number));
  const last = result.placements.length;
  const noShows = result.placements
    .filter((p) => p.noShow)
    .sort((a, b) => compareIds(a.entrantId, b.entrantId));
  return [
    ...played.map((p, i) => ({ entrantId: p.entrantId, placement: i + 1, noShow: false })),
    ...noShows.map((p) => ({ entrantId: p.entrantId, placement: last, noShow: true })),
  ];
}
