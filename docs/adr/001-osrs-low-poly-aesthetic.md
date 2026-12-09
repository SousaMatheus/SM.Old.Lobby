# ADR 001: Crisp Non-Pixelated Old-School Medieval Low-Poly 3D Aesthetic

- **Status**: Accepted
- **Date**: 2026-12-07

## Context

`SM.Old.Lobby` draws spiritual inspiration from `lofi-lobby` while celebrating the unmistakable atmosphere of a classic early-2000s medieval MMORPG. Many retro web projects apply low-resolution pixelation shaders that reduce text legibility and muddy small 3D silhouettes like armor trims, amulets, and skillcapes.

## Decision

Render the 3D world with **Three.js** using **flat-shaded low-poly geometry** at native device pixel ratio (capped at `2` for performance) with antialiasing enabled and **no pixelation post-processing**. All characters, trees, rocks, campfires, fishing piers, and scenic landmarks (including Cindermaw's perch) are procedurally constructed from lightweight geometric primitives and flat-shaded materials.

## Consequences

- **Positive**: Razor-sharp silhouettes, crisp armor trims/skillcapes, zero external copyrighted `.glb`/texture dependencies, instant load times, and 100% MIT-clean procedural assets.
- **Trade-off**: Visual richness depends on careful color harmony, lighting, and low-poly proportions rather than high-res bitmap textures.
