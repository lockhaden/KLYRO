# Performance

Measurements from the optimization pass of 2026-12-10, on a Windows 11 PC with Postgres 17 in Docker. Re-run them with:

```bash
PERF=1 pnpm --filter @tacticians-arena/api exec vitest run test/perf.test.ts --silent=false
```

The test seeds a 64-player points event (`seedBeta`), starts it, enters round 1 and half of round 2, then times each request 50 times over HTTP and counts the SQL queries it makes.

## Reading the numbers

- **Time is not the useful number here.** On Windows every HTTP request costs about one 15.6 ms timer tick, so `GET /health`, which does no work, takes as long as the tournament page. Built in-process, without HTTP, the tournament page for 64 players takes **3.8 ms** (p50) including its 6 queries and the standings replay.
- **Queries are the useful number.** With Postgres on the same server a query costs well under a millisecond. With an [outside database](deploy.md#outside-database) each query pays the network distance (about 1 ms in the same region, 10 to 30 ms across Europe), so queries per request is what decides response time there.

## Before and after

| Request (64-player live event)                | Queries before | Queries after | Change                                               |
| --------------------------------------------- | -------------: | ------------: | ---------------------------------------------------- |
| POST start                                    |             77 |            14 | One `UPDATE … FROM unnest` instead of one per player |
| PUT lobby result                              |             18 |            12 | No reload of the tournament after saving             |
| Riot import sweep, nothing live (every 2 min) |              3 |             0 | Skips the database until an event starts             |
| GET /me                                       |              4 |             4 | –                                                    |
| GET /tournaments                              |              2 |             2 | –                                                    |
| GET /tournaments/:id (visitor / player)       |          6 / 8 |         6 / 8 | –                                                    |
| GET /tournaments/manage (Organize)            |              8 |             8 | –                                                    |

Timings after (HTTP, p50 / p95 ms): start 28 (was 80), lobby result 15 / 22 (was 16 / 31); the rest stay at the 15.6 ms timer tick.

| Browser                                                  | Before                         | After      |
| -------------------------------------------------------- | ------------------------------ | ---------- |
| JavaScript for tournament, run, edit, new, profile pages | +119 KB (34 KB gzipped) of zod | none of it |
| `GET /me` per page (header + page)                       | 2                              | 1          |
| `GET /config` per page (footer + sign-up)                | 2 on sign-up                   | 1          |

## Checked and left alone

- **Indexes.** Every hot-path lookup uses an index (`EXPLAIN` with sequential scans disabled): sessions by token hash, registrations, games and results by tournament, Riot accounts by user, audit log by tournament and time, live tournaments by status. Two queries scan the table: the tournament list (`status <> 'DRAFT' ORDER BY starts_at`) and the daily clean-up of expired sessions. Both tables stay small during the beta; add an index on `starts_at` or `expires_at` if either grows past a few thousand rows.
- **N+1 queries.** None on read paths: the tournament page is a fixed 6 queries (8 signed in) however many players or games.
- **Standings cache.** The standings replay is part of the 3.8 ms above. A cache would save about a millisecond per request at the cost of invalidation; not worth it at this size.
- **Riot calls.** PUUIDs are looked up once per player and kept on the registration (16 lookups on the first sweep for two lobbies, none after). Finished matches are read from `riot_tft_matches` instead of Riot. While a lobby's game has not shown up yet, each sweep asks for the match lists of 3 of its players (6 calls for 2 lobbies), which is the minimum the matching rule needs. No Riot call happens inside a database transaction.
- **Images and CI.** The Dockerfile is already multi-stage, with a pnpm store cache mount and a production-only `pnpm deploy` for the API; CI caches the pnpm store and Docker layers (`type=gha`). Image sizes are below.

| Image |                      Size | Built from a warm cache in |
| ----- | ------------------------: | -------------------------- |
| api   | 833 MB (402 MB is `/app`) | 2 min 10 s for both        |
| web   |                    404 MB |                            |

Most of the API image is the Prisma CLI, which `migrate` needs, and what it brings along (Prisma Studio, React, effect, PGlite, a native TypeScript build): about 250 MB. A separate `migrate` image would let the API image drop it; that changes the deploy setup, so it is left as a decision.
