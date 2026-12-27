# AGENTS.md

Enduring architectural guidelines and rules for AI coding agents working in `SM.Old.Lobby`.

## 1. Core Principles

- **Zero-Cost & Open-Source Guarantee**: Strictly 100% free and MIT-compatible. Never introduce paid npm packages, paid cloud APIs, or copyrighted commercial assets. On Cloudflare Workers Free, Durable Objects must use SQLite storage (`new_sqlite_classes`, never `new_classes`).
- **Clean 3D Aesthetic**: Use crisp, non-pixelated flat-shaded low-poly Three.js geometry (no pixelation post-processing).

## 2. Essential Commands

- `npm run dev` — Start the Vite frontend dev server (`http://localhost:5173`).
- `npm run dev:server` — Start the local WebSocket multiplayer server (`ws://localhost:8787`).
- `npm run format:check` — Verify Prettier formatting across the repo.
- `npm run format` — Auto-format files with Prettier.
- `npm run lint` — Run ESLint checks.
- `npm run typecheck` — Run `tsc --noEmit` in strict mode.
- `npm test` — Execute Vitest test suites.
- `npm run build` — Build the production bundle into `dist/`.

## 3. Working on the Code

1. **Read [`docs/VISION.md`](docs/VISION.md) first** before changing anything a player sees, hears, or interacts with.
2. **Protocol Alignment**: Keep the Cloudflare Durable Object WebSocket protocol (`worker/lobbyRoom.ts`) aligned with the local dev server (`server/index.mjs`) and shared types (`src/types/contracts.ts`).
3. **Respect Shared Contracts**: All cross-module domain types live in `src/types/contracts.ts`. Keep changes backward-compatible and strictly typed.
4. **Architectural Decisions**: Document significant design choices as numbered ADRs in `docs/adr/` and keep the Architecture table in `README.md` ordered by ascending ADR number.
5. **Hexagonal Persistence**: Never couple gameplay or UI directly to browser storage (`IndexedDB` or `localStorage`). Always depend on the `PlayerRepository` interface (`src/types/contracts.ts`).
6. **Graceful Offline Degradation**: Multiplayer (`src/network/LobbyNetworkClient.ts`) must never crash or block single-player gameplay when the WebSocket server or Durable Object room is offline or unreachable.
7. **Lobby Shop Purchases for Testing**: Never request user approval to buy items in the Lobby shop; purchasing items in the Lobby is always permitted for testing and validation.

## 4. Quality Gates & Commits

- **Local Quality Gate**: Husky `pre-commit` runs `npx lint-staged` (ESLint + Prettier).
- **Remote Quality Gate**: `.github/workflows/ci.yml` runs `format:check`, `lint`, `typecheck`, `test`, and `build` on pushes and PRs to `main`.
- **Commit Convention**: Use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). When committing with AI assistance, include a `Co-authored-by` trailer after a blank line.
