# ADR 005: Economy Progression, Non-Destructive Migration, and Authoritative 35-Minute Idle Sessions

- **Status**: Accepted
- **Date**: 2026-12-27
- **Context**: Issue #18 (Progression, Economy, Free Appearance Customization, and Endgame Families) & Oficina do Vau II

## Context

`SM.Old.Lobby` evolved from an early skilling prototype into a persistent MMORPG lobby with:

1. Five core skills (`woodcutting`, `mining`, `fishing`, `cooking`, `firemaking`) using a fixed `2,400 ms` tick cadence, multiplicative gathering probabilities capped at `95%` (`1,425` actions/h max), and an authoritative shop (`Gideon's Exchange`).
2. Three original sci-fi/medieval endgame equipment families (`Forja`, `Espora`, `Prisma`) spanning 6 tiers each (18 items total, peaking at `154,000,000 GP` and requiring `2,555 hours` = `9,198,000,000 ms` of active server-tracked playtime).
3. Strict session hygiene requiring a `35-minute` (`2,100,000 ms`) idle timeout enforced authoritatively on both client and server (HTTP + Durable Object WebSocket + local dev server), where automatic skilling, heartbeats, and radio playback never extend the session.
4. Free, persistent character appearance customization (`hairStyle`, `beardStyle`, `hairColor`, `skinTone`, `topStyle`, `topColor`, `bottomStyle`, `bottomColor`, `bootStyle`, `bootColor`).

## Decisions

### 1. Canonical Economy & Server-Authoritative Transactions

- All 64 shop buy products, 32 tradeable resources (plus legacy `rich_mineral_ore`, `terran_marine`, and `dominion_sovereign`), and 26+1 gathering recipes are defined in `src/engine/shopCatalog.ts` and `src/engine/recipes.ts`, synchronized with `worker/stateValidation.ts`.
- Shop purchases validate GP, skill requirements (including dual-skill requirements like `woodcutting: 75` + `mining: 75` for extractors), total level thresholds (`250..400`), and `playtimeMs >= 9,198,000,000` on the Worker (`executeBuyTransaction`) and never allow negative balances or client-forged GP.
- Active `playtimeMs` is accumulated server-side on validated saves (clamped to `<= 60,000 ms` per save window) and never grants offline progression.

### 2. Non-Destructive Migration (`CURRENT_ECONOMY_VERSION = 2`)

- Existing player accounts keep 100% of their XP, levels, GP, inventory stacks, and legacy owned equipment (`terran_marine`, `dominion_sovereign`, `rich_mineral_ore`).
- Missing `appearance`, `playtimeMs`, or `announcedEndgameItems` fields are hydrated with safe defaults via `sanitizeCharacterAppearance` and `sanitizePlayerState`.

### 3. Authoritative 35-Minute Idle Timeout

- Additive D1 migration `worker/migrations/0004_session_idle_activity.sql` adds `sessions.last_activity_at` (falling back to `created_at` pre-migration).
- `worker/db.ts` (`validateSessionStatus`) checks both the absolute token expiry (`expires_at`) and idle expiry (`last_activity_at + 2,100,000 ms`) using the server clock.
- Only explicit player-initiated actions call `POST /api/session/activity` or send WS `{ type: 'activity' }`. `ping`, `state_update`, automatic gathering ticks, and radio sync never refresh `last_activity_at`.
- `worker/lobbyRoom.ts` schedules Durable Object `alarm()` wakeups to close idle sockets with code `4010` (`session_idle_expired`) even when no new messages arrive. `server/index.mjs` mirrors this behavior for local development.
- Logout kicks are scoped by `tokenHash` so a delayed logout from an older session cannot terminate a newly created session.

### 4. Integrated Progression Simulator & Resolved Mining Target (`340h`)

- `src/engine/progressionSimulator.ts` provides deterministic simulation of all 5 skills from Lv 1 to Lv 99 under the canonical `2,400 ms` tick and multiplicative chance rules.
- **Resolved Mathematical Conflict (Mining)**: Under Issue #18's approved per-tier XP/h caps (notably `iron_ore` capped around `35,000 XP/h`), the theoretical lower bound to reach `13,034,431 XP` (Lv 99) is **`338.68 hours`**, which exceeded the original `260h ± 10%` (`234–286h`) estimate. On 2026-12-27, the project owner approved **Alternative 3**: accepting **`340 hours` (`306–374h` ±10% window)** as the canonical Mining Lv 1–99 target while preserving all XP/h and GP/h caps intact.

## Consequences

- **Positive**: Server authority over GP, playtime, and idle expiration prevents client clock tampering and AFK drift; legacy accounts migrate without losing progress; all 5 skill targets are mathematically consistent and verified in CI.
- **Trade-offs**: Mining takes slightly longer than Woodcutting (`340h` vs `220h`), matching the higher industrial ore GP ceiling without inflating economy rates.
