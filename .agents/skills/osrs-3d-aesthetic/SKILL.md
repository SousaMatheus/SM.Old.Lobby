---
name: Old-School Medieval-3d-aesthetic
description: Guidelines for building crisp, non-pixelated classic early-2000s medieval MMORPG-inspired low-poly 3D worlds, characters, and skilling props in Three.js.
---

# Old-School Medieval 3D Low-Poly Aesthetic Skill

## Visual Principles

1. **Crisp Flat Shading (Never Pixelated)**:
   - Use `flatShading: true` on `MeshStandardMaterial` or `MeshLambertMaterial` for authentic low-poly facet definition.
   - Keep `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` and antialiasing enabled so edges remain sharp at modern resolutions.
2. **Iconic Silhouette & Palette**:
   - Characters are always **Combat Level 3 Skillers** wearing customizable Rune/Dragon/God-trimmed armor (`rune`, `dragon`, `rune_t`, `rune_g`, `saradomin`, `zamorak`, `guthix`), amulets, and skillcapes.
   - Use earthy medieval palettes: Oakbridge greens, warm timber browns, granite grays, campfire oranges, and classic cyan-teal Rune steel.
3. **Cozy Lo-Fi Atmosphere**:
   - Combine warm directional sunlight/sunset lighting, gentle campfire point lights, swaying Yew canopies, animated fishing ripples, and a distant scenic Cindermaw dragon perch.
   - Keep frame budgets lean (low draw calls, shared geometries/materials) so the lobby runs smoothly on integrated GPUs.
