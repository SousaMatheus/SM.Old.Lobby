# AGENTS.md

Guidelines and enduring architectural context for AI coding agents working in `SM.Old.Lobby`.

## 1. Project Overview

- **Name**: `SM.Old.Lobby`
- **Inspiration**: Inspired by Yudi Ganeko's [`lofi-lobby`](https://github.com/YudiG12/lofi-lobby), reimagined as a cozy, non-pixelated **a classic early-2000s medieval MMORPG 3D low-poly skilling lobby**.
- **Core Stack**: TypeScript, Vite, Three.js (`three`), Vitest (`jsdom` + `fake-indexeddb`), ESLint Flat Config, Prettier, Husky + `lint-staged`, free SQLite-backed Cloudflare Durable Objects (`worker/lobbyRoom.ts`) for production WebSocket rooms, and an optional free local Node WebSocket (`ws`) server for dev.
- **Zero-Cost Guarantee**: Strictly 100% free and MIT open-source. Never introduce paid npm packages, paid cloud APIs, or copyrighted commercial assets. On Cloudflare Workers Free, Durable Objects must use SQLite storage (`new_sqlite_classes`, never `new_classes`).

## 2. Essential Commands

- `npm run dev` — Start the Vite frontend dev server (`http://localhost:5173`).
- `npm run dev:server` — Start the optional free local WebSocket multiplayer server (`ws://localhost:8787`).
- `npm run format:check` — Verify Prettier formatting across the repo.
- `npm run format` — Auto-format files with Prettier.
- `npm run lint` — Run ESLint Flat Config checks.
- `npm run typecheck` — Run `tsc --noEmit` in strict mode.
- `npm test` — Execute Vitest test suites.
- `npm run build` — Build the production bundle into `dist/`.

## 3. Working on the Code

1. **Read [`docs/VISION.md`](docs/VISION.md) first** before changing anything a player sees, hears, or interacts with.
2. **Real-Time Collaboration as a Core Pillar**: Real-time presence, chat, shared campfires, synced radio clocks, and player interaction (via free SQLite-backed Cloudflare Durable Objects using the WebSocket Hibernation API in `worker/lobbyRoom.ts`) are foundational to `SM.Old.Lobby`. Keep the Worker Durable Object protocol aligned with `server/index.mjs` and `src/types/contracts.ts`.
3. **Respect shared contracts**: All cross-module domain types live in `src/types/contracts.ts`. Keep changes backward-compatible and strictly typed.
4. **Architectural Decisions**: Document significant design choices as numbered ADRs in `docs/adr/` and keep the Architecture table in `README.md` ordered by ascending ADR number.
5. **Hexagonal Persistence**: Never couple gameplay or UI directly to `IndexedDB` or `localStorage`. Depend on the `PlayerRepository` interface (`src/types/contracts.ts`) so future SQL/PostgreSQL/SQLite/Cloudflare D1 adapters can be swapped in via `RemoteDatabasePlayerRepository`.
6. **Graceful Offline Degradation**: Multiplayer (`src/network/LobbyNetworkClient.ts`) must never crash or block single-player skilling when the WebSocket server or Durable Object room is offline or unreachable.
7. **Clean 3D Aesthetic**: Use crisp, non-pixelated flat-shaded low-poly Three.js geometry inspired by classic Old-School Medieval (no pixelation post-processing).

## 4. Quality Gates & Commits

- **Local Quality Gate**: Husky `pre-commit` runs `npx lint-staged` (ESLint + Prettier).
- **Remote Quality Gate**: `.github/workflows/ci.yml` runs `Quality Gate` on every push and PR to `main` (`npm ci`, `format:check`, `lint`, `typecheck`, `test`, `build`).
- **Commit Convention**: Use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). When committing with AI assistance, include an appropriate `Co-authored-by` trailer after a blank line.
