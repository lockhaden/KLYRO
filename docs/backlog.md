# Backlog: epics

Sizes assume one experienced full-stack developer: S under 1 week, M 1 to 3, L 3 to 6, XL over 6.

| ID  | Epic                                                                                                                                                   | Priority | Size | Depends on             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ---- | ---------------------- |
| E1  | Foundation: monorepo, CI, local Docker environment, design tokens                                                                                      | P0       | M    |                        |
| E2  | Accounts and RBAC: email auth, sessions, player and organizer roles (self-serve organizer sign-up), settings                                           | P0       | M    | E1                     |
| E3  | Profiles and game accounts: profile, Riot ID entry, privacy                                                                                            | P0       | S    | E2                     |
| E4  | Competition engine core: competitions, stages, entrants, registration, check-in, results, standings                                                    | P0       | XL   | E1                     |
| E5  | TFT formats: Solo 8-player lobbies, Top 4 cut, configurable points format (placement points, games per stage, cuts), tiebreakers, final lobby, fillers | P0       | L    | E4                     |
| E6  | Organizer console MVP: create and publish, registrations, check-in, lobbies, result entry, disputes                                                    | P0       | L    | E4, E5                 |
| E7  | Discord integration: announcement and check-in webhooks, account link                                                                                  | P1       | S    | E2, E4                 |
| E8  | Bracket formats: single and double elimination, swiss, round robin, groups to playoffs, BO1/3/5                                                        | P1       | L    | E4                     |
| E9  | Teams: rosters, invitations, substitutes, captains                                                                                                     | P1       | M    | E2                     |
| E10 | Match pages: schedule, reports, evidence uploads, referee actions                                                                                      | P1       | M    | E4                     |
| E11 | Riot integration: production key, Account, League, TFT-League, TFT-Match ingestion, rate limiter                                                       | P1       | L    | E3, Riot approval      |
| E12 | LoL Tournament-V5: codes, callbacks, auto-verification                                                                                                 | P2       | M    | E8, E11, Riot approval |
| E13 | Organizations and recruitment                                                                                                                          | P2       | M    | E9                     |
| E14 | Leagues and seasons: divisions, fixtures, promotion and relegation, playoffs                                                                           | P2       | L    | E8, E9                 |
| E15 | Competition points, achievements, leaderboards, statistics                                                                                             | P2       | M    | E4, E14                |
| E16 | Business and admin: subscriptions, billing, admin console, moderation, audit views                                                                     | P2       | L    | E2, legal entity       |
| E17 | TFT result ingestion: match a lobby's players to a TFT-Match-V1 game and import placements, behind a flag (spike first)                                | P1       | M    | E5, Riot key           |
| E18 | TFT Double Up                                                                                                                                          | P2       | M    | E5                     |

External items to start early: Riot Developer Portal product registration and production key, Tacticians Arena trademark and domain check, legal entity and payments account, privacy policy and terms.
