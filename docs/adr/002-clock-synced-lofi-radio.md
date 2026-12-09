# ADR 002: Clock-Synced Lo-Fi Radio

- **Status**: Accepted
- **Date**: 2026-12-07

## Context

A defining feeling of a shared lo-fi lobby is that everyone in the room hears the same beat at the same moment. Streaming commercial audio files introduces licensing risk, bandwidth costs, and buffering drift.

## Decision

Synchronize radio playback against a deterministic UTC epoch (`RADIO_EPOCH_MS`) broadcast by the optional WebSocket server (`RadioSyncState`) and computed locally from wall-clock time when offline. Audio synthesis / lo-fi playback seeks or schedules loops relative to `(now - epochMs)`, keeping all connected players aligned without paying for a media streaming server.

## Consequences

- **Positive**: Zero hosting/licensing fees, deterministic synchronization across tabs and multiplayer clients, and seamless offline fallback.
- **Trade-off**: Requires user interaction (browser autoplay policy) before starting Web Audio playback, handled gracefully by the radio booth / audio controls.
