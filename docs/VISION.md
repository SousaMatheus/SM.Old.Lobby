# Vision — SM.Old.Lobby

## What This Is

`SM.Old.Lobby` is a cozy, always-chill 3D classic early-2000s medieval MMORPG-inspired lo-fi hangout built directly for the browser. Inspired by Yudi Ganeko's [`lofi-lobby`](https://github.com/YudiG12/lofi-lobby), it swaps the 2D retro room for a crisp, non-pixelated low-poly 3D lakeside clearing where everyone is a peaceful **Combat Level 3 Skiller**.

## Core Pillars

1. **Cozy Focus & Background Skilling**:
   - Players can chop Yew trees, mine Runite ore, fish Lobsters and Swordfish, light campfires, cook on ranges, or simply sit on a bench listening to the lo-fi radio while studying or working.
   - Resource nodes are infinite and stress-free, awarding **infinite noted items** that track cumulative acquisition time and unit cadence.
2. **Crisp Low-Poly Old-School Medieval Nostalgia**:
   - Authentic flat-shaded low-poly silhouettes, iconic Rune/Dragon/God-trimmed armor sets, amulets, skillcapes, and classic yellow overhead chat & `(level-3)` nametags — rendered cleanly at native display resolution without artificial pixelation.
3. **Shared Presence, Zero Friction**:
   - Persists adventurer accounts, appearance, skills/XP, and Noted inventory directly in free Cloudflare D1 SQLite with password or GitHub OAuth Device Flow sign-in.
   - Connects to free SQLite-backed Cloudflare Durable Objects (`LobbyRoom`, WebSocket Hibernation API) in production — or an optional local Node WebSocket (`ws`) server in dev — for real-time multiplayer presence, shared fires, chat bubbles, and clock-synced lo-fi radio, while degrading gracefully if the room socket is unreachable.
4. **100% Free & Open Source**:
   - Built strictly with free, MIT-compatible libraries and procedural/open assets. No paid subscriptions, no paywalls, no proprietary backends.
