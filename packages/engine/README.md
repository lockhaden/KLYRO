# @tacticians-arena/engine

Pure TypeScript competition engine. No database, network, clock or `Math.random`: lobbies that need randomness take a seed, so the same inputs always give the same lobbies and standings.

Every format works by replay: pass the entrants, the configuration and the verified results so far, and the engine returns the next step (the lobbies to play) or the final standings. Standings are never stored as the source of truth; they are recomputed from results.

## Lobbies

- `lobbySizes(n)` uses the fewest 8-seat lobbies and keeps them as even as possible (20 players gives 7, 7 and 6). Empty seats are for filler players.
- `splitIntoLobbies` deals players by `snake` (best first: 1, 2, 3, 3, 2, 1, ...) or by a seeded `random` shuffle.
- Results list only registered entrants, each with the in-game placement Riot reports or as a no-show. Filler placements are left out, so gaps (for example 2, 5, 8) are valid.
- Placements count among tournament players only (`effectivePlacements`): if a filler wins and the players finish 2nd to 7th, they count as 1st to 6th. A no-show counts as last place in that lobby. In Top 4 cut a no-show never advances.

## Format 1: Top 4 cut

`top4CutNext(entrants, rounds, config)`, previewed with `planTop4Cut(n)` (64 players gives 64, 32, 16, 8). `top4CutStandings(...)` gives live standings: everyone still in shares the top band until the final.

- Each round, the best 4 registered entrants of every lobby advance. Fillers never take an advancing spot.
- When 8 or fewer remain, they play one final lobby; its placements rank 1 to 8.
- Everyone else is placed by the round they went out in, and everyone out in the same round shares one band: with 64 players that is 9th-16th, 17th-32nd and 33rd-64th (`rank` 9, `rankTo` 16).
- Options: `advancePerLobby` (default 4), `finalSize` (default 8), `assignment` (`snake` or `random`), `seed`.

## Format 2: Points

`pointsNext(entrants, games, config)` and `pointsStandings(...)` for live standings.

- `pointsByPlacement`: points for 1st to 8th. Default 8 down to 1 (`defaultPoints()`). Organizers can edit it, but no placement may earn more than the one above it (equal is allowed); `checkPointsTable` returns organizer-friendly errors.
- `stages`: each with a number of `games`, an `advance` cut (every stage except the last), `carryOverPoints` (default true) and `reseed` between games (`snake` by standings, `random`, or `none`).
- The last stage with 8 or fewer players is the final lobby.
- Ties on points use `tiebreakers` in order. The default is: number of 1st places, number of top 4s, placement distribution (more 1sts, then more 2nds, and so on), most recent game placement, then earlier games working backwards.
- Still tied after all of them: `finalTiebreak` is `shared` (same rank, the default) or `random` (a seeded draw). A tie on a cut line is always settled by the draw, because only some players can advance.

Points are competition points for one event. They are never a skill rating.
