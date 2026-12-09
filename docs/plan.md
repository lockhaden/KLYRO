# Tacticians Arena plan

The full Phase 0 write-up (audit, gap analysis, architecture, backlog and development plan) lives in the project's planning doc. This file keeps the parts the code depends on.

## Starting point

There is no existing code. The Tacticians Arena community runs TFT Solo and Double Up events with Discord, Google Forms and Google Sheets. The platform replaces that manual workflow first, then grows into LoL, teams, leagues and organizer subscriptions.

Tacticians Arena community practices the platform must support from day one:

- Double Up: two players register together and share one placement.
- Points-based TFT scoring across multiple rounds.
- Filler players may sit in incomplete lobbies; their placements never count.
- Check-in opens 30 minutes before start, with Discord reminders.

## Phases

| Phase                | Weeks (2 devs) | Epics            | Gate before the next phase                                                              |
| -------------------- | -------------- | ---------------- | --------------------------------------------------------------------------------------- |
| 0 Decisions          | 0 to 1         |                  | TFT format and scoring decided; Riot product registration and trademark check submitted |
| 1 Foundation         | 1 to 5         | E1, E2, E3       | A tester can sign up and edit a profile on staging                                      |
| 2 Engine and TFT MVP | 5 to 13        | E4, E5, E6, E7   | A real Tacticians Arena event runs with no spreadsheet and meets its attendance target  |
| 3 LoL and teams      | 13 to 21       | E8, E9, E10, E11 | A LoL 5v5 event runs with manual verification                                           |
| 4 Codes and orgs     | 21 to 27       | E12, E13         | Tournament codes work on one live event                                                 |
| 5 Leagues and points | 27 to 35       | E14, E15         | One season runs to completion                                                           |
| 6 Business and admin | 35 to 43       | E16              | Legal entity and payments in place                                                      |
| 7 Beta and launch    | 43 to 49       | Hardening        | Riot product approval and privacy policy live                                           |

Epics are listed in [backlog.md](backlog.md).

## Open decisions

- Final TFT format (64 to 64 to 32 to 16 to 8 is a draft), points per placement, tiebreakers.
- Team size and budget.
- Whether organizers outside the Tacticians Arena community can use the platform during the MVP.
- Attendance target for the Phase 2 gate.
