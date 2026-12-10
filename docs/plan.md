# Tacticians Arena plan

The full Phase 0 write-up (audit, gap analysis, architecture, backlog and development plan) lives in the project's planning doc. This file keeps the parts the code depends on.

## Starting point

There is no existing code. The Tacticians Arena community runs TFT Solo and Double Up events with Discord, Google Forms and Google Sheets. The platform replaces that manual workflow first, then grows into LoL, teams, leagues and organizer subscriptions.

## MVP decisions (9 Dec 2026)

- **Solo TFT only.** Double Up is not in the first release.
- **Lobbies:** registered players are split into 8-player lobbies.
- **Results:** placements come from the official Riot APIs where possible, with manual entry by the organizer as the fallback. The engine never depends on which source supplied a placement.
- **Format 1, Top 4 cut (direct elimination):** the top 4 of each lobby advance, lobbies re-form, and play continues until a final lobby of 8.
- **Format 2, Points:** default points are 8 for 1st down to 1 for 8th. The organizer can edit them, but a lower placement can never earn more than the one above it. The organizer also sets how many games are played in each stage, how many players survive each cut, and the final lobby.
- **Anyone can register as an organizer** and host their own tournaments, as well as play. Paused on 10 Dec 2026: only admins run tournaments until organizer sign-up reopens.
- **Local only:** everything runs on the local Docker Compose setup. No hosting or deployment yet.
- Fillers: random players may fill incomplete lobbies. Tournament players' placements are counted among themselves (a filler finishing 1st moves everyone else up one).
- No-shows: a player who does not show up gets last place in that game.
- Uneven lobbies stay as they are (decided 9 Dec 2026), even though smaller lobbies advance a larger share in Top 4 cut.
- Check-in opens before start.

### Risk: Riot results for custom lobbies

Riot exposes LoL custom-game history only through RSO-enabled clients, and does not document whether custom TFT lobbies appear in TFT-Match-V1 for an API key. A short spike with a development key and one real custom lobby must confirm ingestion before features depend on it. Manual entry ships first either way.

Status, 10 Dec 2026: community TFT events are played as Normal games, not custom lobbies. Each lobby's best-seeded player is its lobby leader, invites the others and starts the game, so it appears in every player's TFT-Match-V1 history. Result import is built behind `RIOT_RESULT_IMPORT` (automatic check of live lobbies plus a "Fetch from Riot" button), with manual entry as the fallback.

## Phases

| Phase                | Weeks (2 devs) | Epics            | Gate before the next phase                                                              |
| -------------------- | -------------- | ---------------- | --------------------------------------------------------------------------------------- |
| 0 Decisions          | 0 to 1         |                  | TFT format and scoring decided; Riot product registration and trademark check submitted |
| 1 Foundation         | 1 to 5         | E1, E2, E3       | A tester can sign up and edit a profile locally                                         |
| 2 Engine and TFT MVP | 5 to 13        | E4, E5, E6, E7   | A real Tacticians Arena event runs with no spreadsheet and meets its attendance target  |
| 3 LoL and teams      | 13 to 21       | E8, E9, E10, E11 | A LoL 5v5 event runs with manual verification                                           |
| 4 Codes and orgs     | 21 to 27       | E12, E13         | Tournament codes work on one live event                                                 |
| 5 Leagues and points | 27 to 35       | E14, E15         | One season runs to completion                                                           |
| 6 Business and admin | 35 to 43       | E16              | Legal entity and payments in place                                                      |
| 7 Beta and launch    | 43 to 49       | Hardening        | Riot product approval and privacy policy live                                           |

Epics are listed in [backlog.md](backlog.md).

## Open decisions

- Team size and budget.
- Default points table and tiebreak order offered to organizers (organizers can change both).
- How Top 4 cut handles player counts that do not divide into full lobbies (byes, smaller lobbies or fillers).
- Attendance target for the Phase 2 gate.
