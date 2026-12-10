# Event night runbook (closed beta)

For admins running a beta event. Commands assume the server setup in [deploy.md](deploy.md) and the `arena` alias. Players get [player-guide.md](player-guide.md).

## Before the beta starts (once)

- `deploy/.env.production` has `SIGNUP_MODE=invite` (the default) and `FEEDBACK_URL` set to where players report problems.
- **First admin:** on a fresh server nobody can make codes on the site yet. Run `arena invite 1 "first admin"` on the server, sign up with the code it prints, confirm your email, then run `arena admin you@example.com`. `arena invite [uses] [note]` also works later, whenever the site is not at hand.
- Make invite codes on **Organize → Invite codes**: one per player (uses 1), or one shared code with more uses and an expiry for a Discord announcement. Send players `https://<domain>/signup?invite=CODE`. Revoke a leaked code there; accounts already made with it stay.
- Set up the daily backup cron job from deploy.md, and copy backups off the server.

## The day before

- Create the event (**New tournament**), check format and start time, and **Publish** it. Registration is open from then on.
- Check the event's **Players** tab for Riot IDs that are not confirmed yet and nudge those players to run the icon check on their profile. To confirm one by hand, press **Confirm** next to it (or search the player under **Organize → Players**) and **Confirm Riot ID**. Do it only when the icon check can't work for a player and you have checked the Riot ID yourself; it is written to the audit log.

## Event night

### 1. Refresh the Riot development key (about 1 hour before)

Development keys expire every 24 hours.

1. Get a new key at developer.riotgames.com.
2. Put it in `deploy/.env.production` as `RIOT_API_KEY=...` and run `arena up`.
3. `arena logs api` should show `Riot API: on`. If **Organize** shows a red "Riot rejected the API key" warning, the key is wrong or expired: repeat these steps. While the key is rejected, automatic result imports pause, so nothing hammers Riot.

The API keeps itself under the key's rate limits. If Riot still answers "rate limited", calls wait and retry, then the import is tried again on the next check (every two minutes).

### 2. Back up (30 to 45 minutes before)

`arena backup`, then copy the file off the server.

### 3. Open check-in (30 minutes before)

On **Organize**, press **Open check-in** for the event. Remind players on Discord. Players who can't check in themselves can be checked in by hand from the event's Players tab.

### 4. Start

At start time, press **Start** on **Organize**. Only checked-in players play; the first round's lobbies, with their lobby leaders, appear on the event page. Post them with **Copy lobby lists** on the match day screen.

### 5. Match day screen

Open **Match day** (`/tournaments/<id>/run`, linked from Organize and the event page). It shows every lobby of the current round, waiting lobbies first, and a progress bar. Lobbies fill in on their own as results are imported from Riot; the next round appears when the last lobby is in.

### 6. When a result doesn't come in

- Press **Fetch from Riot** on the lobby to look right away. The message says what happened: game still being played, not found yet, or imported.
- Still nothing after 10 minutes (wrong game type, a Riot ID that doesn't match, Riot down): ask the lobby leader for a screenshot of the placements and **Enter results** by hand. Placements are as Riot shows them, 1 to 8; gaps left by filler players are fine; players who didn't play are **No-show** and count as last.
- A wrong result can be corrected with **Correct results** until the next round is formed. Every entry and correction is in the event's **Log** tab.
- Riot down for the whole night: set `RIOT_RESULT_IMPORT=off` in `deploy/.env.production` and `arena up`, then enter every lobby by hand.

### 7. After the event

- The event completes when the final lobby is in; standings are final.
- `arena backup` and copy it off the server.
- Collect problems from the `FEEDBACK_URL` form and Discord.
