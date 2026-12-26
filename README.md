# SM.Old.Lobby

A cozy, non-pixelated **classic early-2000s medieval MMORPG 3D low-poly lo-fi skilling lobby** built with TypeScript and Three.js.

Inspired by Yudi Ganeko's [`lofi-lobby`](https://github.com/YudiG12/lofi-lobby), `SM.Old.Lobby` brings the relaxed, clock-synced lo-fi hangout vibe into a crisp flat-shaded 3D lakeside clearing where every adventurer is a peaceful **Combat Level 3 Skiller**.

> 100% free and MIT open-source — zero paid packages, zero paid cloud APIs, and zero copyrighted commercial assets.

---

## Features

- **Crisp Low-Poly 3D Old-School Medieval World**: Procedural flat-shaded lakeside clearing with swaying Yew trees, Runite rock outcrops, a fishing pier, campfires, a cooking range, cozy benches, a lo-fi radio booth, and a scenic Cindermaw dragon perch — rendered cleanly at native display resolution without pixelation filters.
- **Customizable Combat Level 3 Skiller**: Mix and match iconic armor trims (`rune`, `dragon`, `rune_t`, `rune_g`, `saradomin`, `zamorak`, `guthix`), amulets (`glory`, `fury`, `power`, `strength`, `torture`), skillcapes (`woodcutting`, `fishing`, `cooking`, `firemaking`, `mining`, `fire`, `obsidian`), and tools.
- **Stress-Free Infinite Skilling & Noted Items**: Train Woodcutting, Mining, Fishing, Firemaking, and Cooking on infinite nodes. Resources stack as **infinite noted items** (`NotedItemStack`) with acquisition timing telemetry — no tedious banking loops.
- **Clock-Synced Lo-Fi Radio**: Deterministic epoch-aligned procedural lo-fi audio so everyone in the lobby vibes to the same beat, online or offline.
- **Offline-First Persistence (DB-Ready)**: Saves progress locally in IndexedDB with automatic versioned `localStorage` fallback and JSON snapshot export/import, behind a hexagonal `PlayerRepository` port ready for future SQL / PostgreSQL / SQLite / Cloudflare D1 integration.
- **Optional Free Multiplayer**: Run the lightweight Node WebSocket (`ws`) server to see other `(level-3)` skillers, overhead chat bubbles, shared campfires, and synced radio timestamps. When the server is not running, the browser client degrades seamlessly to single-player offline mode.

---

## Controls

| Input                          | Action                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------- |
| **Left Click (Ground / Node)** | Walk to point or interact with a skilling node, bench, campfire, or radio booth |
| **Right Click (Node)**         | Open classic Old-School Medieval context menu / examine text                    |
| **Right-Drag / Middle-Drag**   | Orbit 3D camera around your skiller                                             |
| **Mouse Wheel**                | Zoom camera in / out                                                            |
| **WASD / Arrow Keys**          | Move skiller directly (cancels active skilling)                                 |
| **Enter**                      | Focus chat bar and send overhead yellow chat message                            |

---

## Architecture

```mermaid
flowchart LR
  UI["UI & HUD (src/ui)"] --> App["App Orchestrator (src/App.ts)"]
  Engine["Three.js Engine, World & Character (src/engine, src/world, src/character)"] --> App
  Audio["Clock-Synced Lo-Fi Audio (src/audio)"] --> App
  Contracts["Shared Contracts (src/types/contracts.ts)"] -.-> App
  App --> RepoPort["PlayerRepository Port"]
  RepoPort --> IDB["BrowserPlayerRepository (IndexedDB + localStorage)"]
  RepoPort --> RemoteDB["RemoteDatabasePlayerRepository (Future SQL / D1)"]
  App --> Net["LobbyNetworkClient (src/network)"]
  Net <-->|"Optional WebSocket (ws://localhost:8787)"| Server["Free Node ws Server (server/index.mjs)"]
  Server --> Snapshot["server/data/lobby-state.json"]
```

### Architecture Decisions & Docs

| Document                                                                 | Topic                                                         |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| [`docs/VISION.md`](docs/VISION.md)                                       | Product vision, aesthetic pillars, and zero-cost philosophy   |
| [ADR 001](docs/adr/001-osrs-low-poly-aesthetic.md)                       | Crisp non-pixelated Old-School Medieval low-poly 3D aesthetic |
| [ADR 002](docs/adr/002-clock-synced-lofi-radio.md)                       | Clock-synced lo-fi radio                                      |
| [ADR 003](docs/adr/003-infinite-noted-items-and-db-ready-persistence.md) | Infinite noted items & database-ready persistence port        |
| [ADR 004](docs/adr/004-pooled-campfire-lights-and-shader-prewarm.md)     | Pooled campfire lights & shader pre-warming                   |

---

## Cloud Authentication & Persistence (Cloudflare Workers + D1 SQLite)

All player state persistence goes through `PlayerRepository` (`src/types/contracts.ts`):

- **Default (Zero Cost / Guest Mode)**: `BrowserPlayerRepository` (`src/persistence/BrowserPlayerRepository.ts`) stores versioned envelopes (`schemaVersion: 1`) in **IndexedDB** with automatic fallback to **localStorage**, allowing instant offline/Guest play without an account.
- **Cloudflare Workers + D1 SQLite (`CloudflarePlayerRepository`)**: `worker/index.ts` provides native WebCrypto `PBKDF2-SHA256` user registration/login, hashed session tokens, and D1 SQLite persistence (`worker/migrations/0001_init.sql`) for accounts, appearance, skills/XP, and Noted inventory + acquisition timers, while serving the compiled `dist/` frontend from the same free `*.workers.dev` URL.

### Deploy to Cloudflare Workers + D1 (100% Free Tier)

```bash
npx wrangler login
npx wrangler d1 create sm-old-lobby-db
# Paste the returned database_id into wrangler.toml
npx wrangler d1 migrations apply sm-old-lobby-db --remote
npm run build
npx wrangler deploy
```

---

## Getting Started

### Prerequisites

- **Node.js 22+ or 24 LTS** and **npm**

### Install Dependencies

```bash
npm install
```

### Run Locally (Single-Player / Offline Mode)

```bash
npm run dev
```

Open `http://localhost:5173` in your browser. Everything works out of the box with local IndexedDB persistence.

### Run Optional Multiplayer Lobby Server

In a second terminal:

```bash
npm run dev:server
```

This starts the free Node `ws` server on `ws://localhost:8787` (override with `PORT=<port>`), persisting active fires and recent chat to `server/data/lobby-state.json`. Open two browser windows to test live presence, `(level-3)` nametags, shared fires, and chat bubbles.

---

## Quality Gates

### Local Quality Gate

A Husky `pre-commit` hook runs `npx lint-staged` to enforce ESLint and Prettier before every commit.

You can run the full verification suite manually at any time:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

### Remote Quality Gate (GitHub Actions)

Every push and pull request targeting `main` runs the **`Quality Gate`** workflow ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) with read-only permissions and concurrency cancellation, executing:

1. `npm ci`
2. `npm run format:check`
3. `npm run lint`
4. `npm run typecheck`
5. `npm test`
6. `npm run build`

---

## License

MIT
