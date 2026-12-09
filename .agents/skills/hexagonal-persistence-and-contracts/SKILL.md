---
name: hexagonal-persistence-and-contracts
description: Patterns for maintaining src/types/contracts.ts, versioned browser persistence, and DB-ready remote adapters in SM.Old.Lobby.
---

# Hexagonal Persistence & Contracts Skill

## Rules

1. **Single Source of Truth**:
   - All shared domain types (`PlayerState`, `NotedItemStack`, `WorldInteractableNode`, `PlayerRepository`, network messages) live in `src/types/contracts.ts`.
   - Always preserve `combatLevel: 3` and `noted: true` invariants.
2. **Versioned Persistence Envelopes**:
   - Wrap stored `PlayerState` objects in `{ schemaVersion, savedAt, state }`.
   - Prefer IndexedDB (`BrowserPlayerRepository`) with automatic fallback to versioned `localStorage`.
3. **Database-Ready Port**:
   - Application logic depends only on `PlayerRepository`.
   - Future SQL / PostgreSQL / SQLite / Cloudflare D1 backends plug into `RemoteDatabasePlayerRepository` with local caching fallback.
4. **Testing**:
   - Cover IndexedDB, `localStorage` fallback, snapshot export/import, and remote adapter degradation in `tests/persistence/` using Vitest + `fake-indexeddb`.
