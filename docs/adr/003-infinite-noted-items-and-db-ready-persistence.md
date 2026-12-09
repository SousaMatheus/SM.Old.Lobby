# ADR 003: Infinite Noted Items & Database-Ready Persistence Port

- **Status**: Accepted
- **Date**: 2026-12-07

## Context

Traditional 28-slot inventories interrupt idle focus sessions with frequent banking trips. Meanwhile, the project starts as a zero-cost browser app with local persistence, yet should be ready to plug into a SQL database (PostgreSQL, SQLite, or Cloudflare D1) in the future without rewriting gameplay or UI code.

## Decision

1. **Infinite Noted Items**: All gathered resources (`yew_logs`, `runite_ore`, `raw_lobster`, `raw_swordfish`, `lobster`, `swordfish`) are stored as `NotedItemStack` records (`noted: true`) with unbounded `quantity` and acquisition telemetry (`totalAcquisitionMs`, `lastUnitAcquisitionMs`, `firstAcquiredAt`, `lastAcquiredAt`).
2. **Hexagonal Persistence Port**: All storage goes through the `PlayerRepository` interface in `src/types/contracts.ts`.
   - `BrowserPlayerRepository` persists versioned envelopes (`schemaVersion: 1`) to **IndexedDB** with automatic fallback to **localStorage** and JSON snapshot export/import.
   - `RemoteDatabasePlayerRepository` implements the exact same port over REST JSON with local fallback caching, enabling drop-in migration to a future SQL/D1 backend.

## Consequences

- **Positive**: Uninterrupted cozy skilling, rich session stats, zero backend cost today, and a clean migration path to remote database persistence tomorrow.
- **Trade-off**: Client-side saves are local to the browser profile until a remote database adapter is configured (mitigated by JSON snapshot export/import).
