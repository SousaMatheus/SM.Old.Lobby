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
- **Cloud Account Persistence (Cloudflare D1 SQLite)**: Authenticated accounts (username/password with WebCrypto `PBKDF2-SHA256` or **GitHub OAuth Device Flow**) save appearance, skills/XP, and Noted items in free Cloudflare D1 SQLite behind the hexagonal `PlayerRepository` port (`CloudflarePlayerRepository` / `RemoteDatabasePlayerRepository`).
- **Real-Time Multiplayer (Free SQLite Durable Objects)**: Production rooms run on free SQLite-backed Cloudflare Durable Objects (`worker/lobbyRoom.ts` via the WebSocket Hibernation API at `/ws/<room>`) for live `(level-3)` presence, overhead chat bubbles, shared campfires, and clock-synced radio — with an optional local Node `ws` server (`server/index.mjs`) for local dev and graceful offline degradation if the socket is unreachable.
- **Zero-Disruption Deploy Detection**: Exposes `GET /api/version` via Cloudflare Workers `[version_metadata]` and shows a non-intrusive reload banner (`startVersionWatcher`) when a new version is deployed.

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
  RepoPort --> CFRepo["CloudflarePlayerRepository (D1 Auth + State)"]
  RepoPort --> RemoteDB["RemoteDatabasePlayerRepository (Generic SQL / HTTP)"]
  App --> Net["LobbyNetworkClient + VersionWatcher (src/network)"]
  CFRepo <-->|"/api/auth/*, /api/player/state, /api/stats"| Worker["Cloudflare Worker (worker/index.ts)"]
  Worker --> D1["Cloudflare D1 SQLite (users, sessions, player_states)"]
  Net <-->|"wss://<host>/ws/oakbridge (Prod)"| DO["LobbyRoom Durable Object (worker/lobbyRoom.ts)"]
  Net <-->|"ws://localhost:8787 (Optional Local Dev)"| Server["Free Node ws Server (server/index.mjs)"]
```

### Architecture Decisions & Docs

| Document                                                                 | Topic                                                         |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| [`docs/VISION.md`](docs/VISION.md)                                       | Product vision, aesthetic pillars, and zero-cost philosophy   |
| [ADR 001](docs/adr/001-osrs-low-poly-aesthetic.md)                       | Crisp non-pixelated Old-School Medieval low-poly 3D aesthetic |
| [ADR 002](docs/adr/002-clock-synced-lofi-radio.md)                       | Clock-synced lo-fi radio                                      |
| [ADR 003](docs/adr/003-infinite-noted-items-and-db-ready-persistence.md) | Infinite noted items & database-ready persistence port        |
| [ADR 004](docs/adr/004-pooled-campfire-lights-and-shader-prewarm.md)     | Pooled campfire lights & shader pre-warming                   |
| [ADR 005](docs/adr/005-economy-progression-and-session-authority.md)     | Economy progression, migration & 35-min session authority     |

---

## Cloud Authentication, Persistence & Multiplayer (Cloudflare Workers Free)

All player state persistence goes through `PlayerRepository` (`src/types/contracts.ts`):

- **Cloudflare Workers + D1 SQLite (`CloudflarePlayerRepository`)**: `worker/index.ts` provides native WebCrypto `PBKDF2-SHA256` registration/login, **GitHub OAuth Device Flow** (`POST /api/auth/github/start` & `/poll`, requiring only a public `GITHUB_CLIENT_ID` with Device Flow enabled), hashed session tokens, `GET /api/stats`, `GET /api/version`, and D1 SQLite persistence (`worker/migrations/0001_init.sql`, `0002_github_oauth.sql`), while serving the compiled `dist/` frontend from the same free `*.workers.dev` URL.
- **SQLite-Backed Durable Objects (`worker/lobbyRoom.ts`)**: Handles `/ws` and `/ws/<room>` using the WebSocket Hibernation API (`new_sqlite_classes = ["LobbyRoom"]` in `wrangler.toml`, 100% compatible with Cloudflare Workers Free).

### Deploy to Cloudflare Workers + D1 (100% Free Tier)

```bash
npx wrangler login
npx wrangler d1 create sm-old-lobby-db
# Paste the returned database_id into wrangler.toml
npx wrangler d1 migrations apply sm-old-lobby-db --remote
# Optional: set GITHUB_CLIENT_ID in Cloudflare Workers Settings -> Variables and Secrets
npm run build
npx wrangler deploy
```

### Cloudflare Worker Previews & QA Test Accounts (100% Free)

Branch previews use Cloudflare **Worker Previews** (`[previews]` in `wrangler.toml`), which automatically provisions an isolated Durable Object namespace per branch while pointing D1 to a separate preview database:

```bash
# 1. Create a separate free D1 database for Previews (one-time)
npx wrangler d1 create sm-old-lobby-db-preview
# Paste the returned database_id into wrangler.toml ([previews.d1_databases]) and wrangler.preview-migrations.toml

# 2. Apply migrations to the Preview D1 database
npx wrangler d1 migrations apply sm-old-lobby-db-preview --remote --config wrangler.preview-migrations.toml

# 3. Generate & seed QA test accounts (qa_novato, qa_mid, qa_max) into Preview or Local D1
QA_TEST_PASSWORD="ChangeMe123" node scripts/seed-test-users.mjs > scripts/seed-preview-users.sql
npx wrangler d1 execute sm-old-lobby-db-preview --remote --config wrangler.preview-migrations.toml --file=scripts/seed-preview-users.sql

# 4. In Cloudflare Workers Builds settings, set the non-production branch deploy command to:
#    npx wrangler preview
```

---

## Getting Started

### Prerequisites

- **Node.js 22+ or 24 LTS** and **npm**

### Install Dependencies

```bash
npm install
```

### Run Locally

```bash
npm run dev
```

Open `http://localhost:5173` in your browser. To test authenticated D1 persistence and `/api/*` locally, run the Worker with `npx wrangler dev`.

### Run Optional Local Multiplayer Server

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
