# ADR 004: Pooled Campfire Lights & Shader Pre-Warming

- **Status**: Accepted
- **Date**: 2026-12-09

## Context

Lighting a Firemaking campfire caused a severe stutter / FPS drop. Each campfire created its own `THREE.PointLight`. Three.js bakes the number of lights into every lit shader program, so adding (or removing) a light invalidates the program of **every** lit material in the scene and forces a synchronous recompile on the next frame. In a headless SwiftShader measurement the ignition frame took ~9.5 s against a ~0.35 s baseline, with shader programs growing 6 → 11 → 16 as fires were lit. On top of that, the campfire flame materials and skill particle materials were only compiled the first time they appeared on screen, and every ignition allocated new geometries that were never disposed.

## Decision

1. `CampfireManager` owns a fixed pool of `CAMPFIRE_LIGHT_POOL_SIZE` (4) PointLights that is always in the scene. Idle lights sit at intensity `0`; lit fires borrow a light and return it when they expire. The scene light count therefore never changes at runtime. Fires beyond the budget still render flames and embers, just without dynamic light.
2. Campfire geometries are created once per manager and shared across all fires.
3. `OakbridgeLobbyWorld` pre-compiles all shader programs at start-up via `renderer.compile()`, temporarily including a detached campfire visual and one mesh per skill-particle material.

## Consequences

- **Positive**: Lighting or expiring a fire no longer triggers shader recompilation; no per-ignition geometry allocations or leaks; first-time particle effects are hitch-free.
- **Trade-off**: Four always-present point lights add a small constant per-fragment cost to lit materials, and at most four fires are dynamically lit at once. Any future dynamic light source must follow the same pooling rule.
