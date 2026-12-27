import type { WorldFire, WorldInteractableNode } from '../types/contracts';

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface BoxObstacle {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BenchSeatTransform {
  nodeId: string;
  seatX: number;
  seatY: number;
  seatZ: number;
  facingY: number;
}

export const WORLD_BOUNDS: WorldBounds = {
  minX: -32,
  maxX: 32,
  minZ: -32,
  maxZ: 32,
};

export const PLAYER_SPAWN_POSITION = {
  x: -2,
  y: 0,
  z: 2,
  rotationY: 0,
} as const;

/**
 * River Oak runs North-to-South along the east side of Oakbridge.
 */
export const RIVER_OAK = {
  minX: 13.5,
  maxX: 21.5,
  waterY: -0.35,
} as const;

/**
 * Walkable wooden bridge and fishing pier regions that override river water collision.
 */
export const WALKABLE_WATER_BRIDGES: readonly BoxObstacle[] = [
  {
    id: 'oakbridge-bridge',
    minX: 12.2,
    maxX: 22.8,
    minZ: -2.5,
    maxZ: 2.5,
  },
  {
    id: 'oakbridge-fishing-pier',
    minX: 12.2,
    maxX: 16.4,
    minZ: 7.2,
    maxZ: 12.8,
  },
];

/**
 * Strict world invariant: Cindermaw (Dragon Slayer I) is the SOLE creature/animal
 * in the entire Oakbridge + Lofi Lobby world. Zero cows, chickens, goblins,
 * cats, capybaras, ducks, birds, or fish animals exist.
 */
export const WORLD_CREATURES: readonly string[] = ['cindermaw-dragon'];

export const BENCH_SEATS: readonly BenchSeatTransform[] = [
  {
    nodeId: 'plaza-bench-north',
    seatX: 0,
    seatY: 0.48,
    seatZ: -5.4,
    facingY: 0,
  },
  {
    nodeId: 'plaza-bench-south',
    seatX: 0,
    seatY: 0.48,
    seatZ: 6.4,
    facingY: Math.PI,
  },
  {
    nodeId: 'plaza-bench-west',
    seatX: -4.4,
    seatY: 0.48,
    seatZ: 1.0,
    facingY: Math.PI / 2,
  },
];

export const STATIC_WORLD_NODES: readonly WorldInteractableNode[] = [
  // Oakbridge Merchant Stall (Human NPC — buys noted goods & sells equipment)
  {
    id: 'merchant-gideon',
    kind: 'merchant_npc',
    label: 'Gideon · Guardião do Vau',
    position: { x: -6.2, y: 0, z: -6.8 },
    infinite: true,
    examineText:
      'Gideon, the Oakbridge Merchant. Sell Noted resources for GP and buy tools, armour, amulets, and capes.',
  },

  // Oakbridge Castle Kitchen Corner
  {
    id: 'oakbridge-cooking-range',
    kind: 'cooking_range',
    label: 'Cooking range',
    position: { x: -13.5, y: 0, z: 9.8 },
    infinite: true,
    examineText:
      'The Oakbridge Castle kitchen range. Ideal for cooking raw fish into fine meals.',
  },

  // Lofi Social Hangout Plaza — Benches
  {
    id: 'plaza-bench-north',
    kind: 'bench',
    label: 'Wooden bench',
    position: { x: 0, y: 0, z: -5.5 },
    infinite: true,
    examineText: 'A cozy wooden bench in the Oakbridge lofi plaza. Sit and chill.',
  },
  {
    id: 'plaza-bench-south',
    kind: 'bench',
    label: 'Wooden bench',
    position: { x: 0, y: 0, z: 6.5 },
    infinite: true,
    examineText: 'A warm lantern-lit bench overlooking the courtyard.',
  },
  {
    id: 'plaza-bench-west',
    kind: 'bench',
    label: 'Wooden bench',
    position: { x: -4.5, y: 0, z: 1.0 },
    infinite: true,
    examineText: 'A weathered oak bench near the castle fountain.',
  },
  // River Oak — Tiered Fishing Spots (ripples & bubbles only — zero fish animals!)
  {
    id: 'fishing-net-1',
    kind: 'fishing_spot_net',
    label: 'Net Fishing spot (Lv 1)',
    position: { x: 14.9, y: -0.3, z: 5.5 },
    infinite: true,
    examineText: 'Gentle shore ripples ideal for small fishing net shrimps (Lv 1).',
  },
  {
    id: 'fishing-fly-1',
    kind: 'fishing_spot_fly',
    label: 'Fly Fishing spot (Lv 20)',
    position: { x: 15.1, y: -0.3, z: -4.2 },
    infinite: true,
    examineText: 'Silver river splashes for fly fishing rod trout (Lv 20).',
  },
  {
    id: 'fishing-cage-1',
    kind: 'fishing_spot_cage',
    label: 'Cage Fishing spot (Lv 40)',
    position: { x: 17.3, y: -0.3, z: 8.8 },
    infinite: true,
    examineText:
      'Bubbling River Oak water rich with raw lobster (Lv 40). Use a lobster pot.',
  },
  {
    id: 'fishing-cage-2',
    kind: 'fishing_spot_cage',
    label: 'Cage Fishing spot (Lv 40)',
    position: { x: 17.3, y: -0.3, z: 11.4 },
    infinite: true,
    examineText: 'Rippling currents teeming with raw lobster (Lv 40).',
  },
  {
    id: 'fishing-harpoon-1',
    kind: 'fishing_spot_harpoon',
    label: 'Harpoon Fishing spot (Lv 50)',
    position: { x: 16.5, y: -0.3, z: 14.3 },
    infinite: true,
    examineText: 'Foamy River Oak current where swordfish can be harpooned (Lv 50).',
  },
  {
    id: 'fishing-shark-1',
    kind: 'fishing_spot_shark',
    label: 'Deep Vortex spot (Lv 76)',
    position: { x: 14.6, y: -0.3, z: -7.5 },
    infinite: true,
    examineText:
      'A deep blue vortex teeming with raw shark (Lv 76). Requires a harpoon.',
  },
  {
    id: 'fishing-angler-1',
    kind: 'fishing_spot_angler',
    label: 'Koprulu Current spot (Lv 82)',
    position: { x: 19.6, y: -0.3, z: -11.5 },
    infinite: true,
    examineText:
      'Bioluminescent cyan-gold river glow home to raw anglerfish (Lv 82). Requires a harpoon.',
  },

  // Woodcutting Grove — All 6 Tiered Tree Kinds
  {
    id: 'normal-tree-1',
    kind: 'normal_tree',
    label: 'Tree (Lv 1)',
    position: { x: -7.6, y: 0, z: 11.8 },
    infinite: true,
    examineText: 'A young green timber tree. Good for starting Woodcutting (Lv 1).',
  },
  {
    id: 'oak-tree-1',
    kind: 'oak_tree',
    label: 'Oak tree (Lv 15)',
    position: { x: -9.8, y: 0, z: 16.2 },
    infinite: true,
    examineText: 'A sturdy wide-trunk oak tree (Lv 15 Woodcutting).',
  },
  {
    id: 'willow-tree-1',
    kind: 'willow_tree',
    label: 'Willow tree (Lv 30)',
    position: { x: 10.2, y: 0, z: 14.4 },
    infinite: true,
    examineText: 'A graceful weeping willow by the riverbank (Lv 30 Woodcutting).',
  },
  {
    id: 'maple-tree-1',
    kind: 'maple_tree',
    label: 'Maple tree (Lv 45)',
    position: { x: 1.8, y: 0, z: 14.5 },
    infinite: true,
    examineText:
      'A warm autumn maple tree with crimson-amber foliage (Lv 45 Woodcutting).',
  },
  {
    id: 'yew-tree-1',
    kind: 'yew_tree',
    label: 'Yew tree (Lv 60)',
    position: { x: -3.2, y: 0, z: 17.2 },
    infinite: true,
    examineText: 'An ancient gnarled Yew tree (Lv 60 Woodcutting).',
  },
  {
    id: 'yew-tree-2',
    kind: 'yew_tree',
    label: 'Yew tree (Lv 60)',
    position: { x: 4.2, y: 0, z: 19.4 },
    infinite: true,
    examineText: 'A towering Oakbridge Yew tree swaying gently in the breeze (Lv 60).',
  },
  {
    id: 'magic-tree-1',
    kind: 'magic_tree',
    label: 'Magic tree (Lv 75)',
    position: { x: 9.2, y: 0, z: 22.8 },
    infinite: true,
    examineText:
      'An arcane shimmering indigo tree humming with energy (Lv 75 Woodcutting).',
  },
  {
    id: 'magic-tree-2',
    kind: 'magic_tree',
    label: 'Magic tree (Lv 75)',
    position: { x: 26.2, y: 0, z: 9.0 },
    infinite: true,
    examineText: 'A luminous Magic tree on the eastern bank of River Oak (Lv 75).',
  },
  {
    id: 'redwood-tree-1',
    kind: 'redwood_tree',
    label: 'Redwood tree (Lv 90)',
    position: { x: 26.8, y: 0, z: -7.5 },
    infinite: true,
    examineText:
      'A colossal crimson Koprulu ancient redwood with golden crown (Lv 90 Woodcutting).',
  },

  // Mining Outcrop — 8 Classic Ores + 5 Industrial Equivalents + Legacy Rich Gold Mineral
  {
    id: 'copper-rock-1',
    kind: 'copper_rock',
    label: 'Copper rocks (Lv 1)',
    position: { x: -4.2, y: 0, z: -13.2 },
    infinite: true,
    examineText: 'Warm orange copper veins ready for starter Mining (Lv 1).',
  },
  {
    id: 'tin-rock-1',
    kind: 'tin_rock',
    label: 'Tin rocks (Lv 1)',
    position: { x: -7.5, y: 0, z: -13.2 },
    infinite: true,
    examineText: 'Silvery tin veins ready for starter Mining (Lv 1).',
  },
  {
    id: 'iron-rock-1',
    kind: 'iron_rock',
    label: 'Iron rocks (Lv 15)',
    position: { x: -1.4, y: 0, z: -16.2 },
    infinite: true,
    examineText: 'A rust-red iron boulder (Lv 15 Mining).',
  },
  {
    id: 'coal-rock-1',
    kind: 'coal_rock',
    label: 'Coal rocks (Lv 30)',
    position: { x: -5.8, y: 0, z: -19.5 },
    infinite: true,
    examineText: 'Dense matte-black fuel ore (Lv 30 Mining).',
  },
  {
    id: 'gold-rock-1',
    kind: 'gold_rock',
    label: 'Gold rocks (Lv 40)',
    position: { x: 2.2, y: 0, z: -13.5 },
    infinite: true,
    examineText: 'Lustrous golden ore veins (Lv 40 Mining).',
  },
  {
    id: 'mithril-rock-1',
    kind: 'mithril_rock',
    label: 'Mithril rocks (Lv 55)',
    position: { x: -1.2, y: 0, z: -22.2 },
    infinite: true,
    examineText: 'Deep indigo mithril crystal veins (Lv 55 Mining).',
  },
  {
    id: 'adamantite-rock-1',
    kind: 'adamantite_rock',
    label: 'Adamantite rocks (Lv 70)',
    position: { x: 9.8, y: 0, z: -16.4 },
    infinite: true,
    examineText: 'Emerald-green adamantite ore veins (Lv 70 Mining).',
  },
  {
    id: 'runite-rock-1',
    kind: 'runite_rock',
    label: 'Runite rocks (Lv 85)',
    position: { x: 3.2, y: 0, z: -18.2 },
    infinite: true,
    examineText: 'Luminous cyan Runite ore veins (Lv 85 Mining).',
  },
  {
    id: 'blue-mineral-1',
    kind: 'blue_mineral_rock',
    label: 'Blue Mineral Crystal (Lv 1)',
    position: { x: 5.5, y: 0, z: -12.0 },
    infinite: true,
    examineText: 'Crisp azure crystal formation equivalent to Copper (Lv 1 Mining).',
  },
  {
    id: 'rich-mineral-shard-1',
    kind: 'rich_mineral_shard_rock',
    label: 'Rich Mineral Vein (Lv 55)',
    position: { x: 4.0, y: 0, z: -24.2 },
    infinite: true,
    examineText: 'Dense amber crystal formation equivalent to Mithril (Lv 55 Mining).',
  },
  {
    id: 'terrazine-vent-1',
    kind: 'terrazine_vent',
    label: 'Terrazine Fissure (Lv 70)',
    position: { x: 25.0, y: 0, z: -23.5 },
    infinite: true,
    examineText: 'Violet psionic vapor fissure requiring a Gas Siphon (Lv 70 Mining).',
  },
  {
    id: 'khaydarin-crystal-1',
    kind: 'khaydarin_crystal_rock',
    label: 'Khaydarin Monolith (Lv 85)',
    position: { x: 24.5, y: 0, z: -12.5 },
    infinite: true,
    examineText: 'Cyan monolith banded with gold, equivalent to Runite (Lv 85 Mining).',
  },
  {
    id: 'rich-mineral-1',
    kind: 'rich_mineral_rock',
    label: 'Rich Gold Mineral (Lv 92)',
    position: { x: 7.4, y: 0, z: -20.6 },
    infinite: true,
    examineText:
      'Radiant golden Koprulu mineral crystal spires — legacy high-yield ore (Lv 92 Mining).',
  },
  {
    id: 'rich-mineral-2',
    kind: 'rich_mineral_rock',
    label: 'Rich Gold Mineral (Lv 92)',
    position: { x: 26.5, y: 0, z: -17.2 },
    infinite: true,
    examineText:
      'An eastern Rich Gold Mineral cluster across River Oak (Lv 92 Mining).',
  },

  // Free Appearance Mirror (Barber / Make-Over)
  {
    id: 'barber-mirror-1',
    kind: 'barber_mirror',
    label: 'Espelho de Aparência',
    position: { x: -9.5, y: 0, z: -5.5 },
    infinite: true,
    examineText: 'Personalize cabelo, barba, pele, roupas e botas sem custo.',
  },

  // StarCraft II Koprulu Landmarks & Vespene Geyser (collectible at Lv 40 with Gas Siphon)
  {
    id: 'protoss-pylon',
    kind: 'scenic_landmark',
    label: 'Protoss Pylon',
    position: { x: 9.2, y: 0, z: -8.8 },
    infinite: true,
    examineText:
      'A glowing Khalai Pylon humming with azure energy. You must construct additional pylons!',
  },
  {
    id: 'vespene-geyser',
    kind: 'vespene_geyser',
    label: 'Vespene Geyser (Lv 40)',
    position: { x: 10.8, y: 0, z: -24.2 },
    infinite: true,
    examineText:
      'A bubbling emerald Vespene vent north of the mineral field. Requires a Gas Siphon (Lv 40 Mining).',
  },
  {
    id: 'terran-bunker-outpost',
    kind: 'scenic_landmark',
    label: 'Terran Bunker Outpost',
    position: { x: 27.0, y: 0, z: 4.2 },
    infinite: true,
    examineText:
      'A fortified Terran Bunker on the eastern bank with a spinning radar dish and a friendly Marine on watch.',
  },
  {
    id: 'terran-supply-depot',
    kind: 'scenic_landmark',
    label: 'Terran Supply Depot',
    position: { x: 9.2, y: 0, z: 5.2 },
    infinite: true,
    examineText:
      'A sturdy Terran Supply Depot keeping Oakbridge stocked with fresh coffee, provisions, and welding gear.',
  },

  // Cindermaw — The SOLE creature/animal in the entire world
  {
    id: 'cindermaw-dragon',
    kind: 'verdant_dragon',
    label: 'Cindermaw (level-83)',
    position: { x: -19.0, y: 2.6, z: -22.0 },
    infinite: true,
    examineText:
      'Cindermaw, the feared green dragon of Embercrag from Dragon Slayer. The sole creature in this realm.',
  },
];

export const STATIC_BOX_OBSTACLES: readonly BoxObstacle[] = [
  // Oakbridge Castle Keep & Wall footprint
  { id: 'castle-keep', minX: -32, maxX: -18.2, minZ: -11.5, maxZ: 11.5 },
  // Kitchen alcove wall behind cooking range
  { id: 'castle-kitchen-wall', minX: -18.5, maxX: -12.0, minZ: 10.6, maxZ: 12.6 },
  // Cindermaw Embercrag volcanic crag & lava chasm (unwalkable pit; players walk up to overlook rail)
  { id: 'cindermaw-crag-lair', minX: -32, maxX: -11.5, minZ: -32, maxZ: -14.8 },
];

export const STATIC_CIRCLE_OBSTACLES: readonly CircleObstacle[] = [
  // Merchant Gideon Stall
  { id: 'merchant-gideon', x: -6.2, z: -6.8, radius: 1.45 },
  // Free Appearance Mirror
  { id: 'barber-mirror-1', x: -9.5, z: -5.5, radius: 0.8 },
  // Castle Twin Front Towers
  { id: 'castle-tower-north', x: -17.6, z: -7.5, radius: 2.7 },
  { id: 'castle-tower-south', x: -17.6, z: 7.5, radius: 2.7 },
  // Courtyard Fountain
  { id: 'courtyard-fountain', x: -10.5, z: 0, radius: 2.1 },
  // Cooking Range hearth
  { id: 'cooking-range-body', x: -13.5, z: 9.8, radius: 1.15 },
  // Tiered Tree trunks
  { id: 'normal-trunk-1', x: -7.6, z: 11.8, radius: 0.9 },
  { id: 'oak-trunk-1', x: -9.8, z: 16.2, radius: 1.05 },
  { id: 'willow-trunk-1', x: 10.2, z: 14.4, radius: 1.0 },
  { id: 'maple-trunk-1', x: 1.8, z: 14.5, radius: 1.05 },
  { id: 'yew-trunk-1', x: -3.2, z: 17.2, radius: 1.1 },
  { id: 'yew-trunk-2', x: 4.2, z: 19.4, radius: 1.1 },
  { id: 'magic-trunk-1', x: 9.2, z: 22.8, radius: 1.15 },
  { id: 'magic-trunk-2', x: 26.2, z: 9.0, radius: 1.15 },
  { id: 'redwood-trunk-1', x: 26.8, z: -7.5, radius: 1.35 },
  // Tiered Mining rocks / Mineral Crystal formations
  { id: 'copper-body-1', x: -4.2, z: -13.2, radius: 1.1 },
  { id: 'tin-body-1', x: -7.5, z: -13.2, radius: 1.05 },
  { id: 'iron-body-1', x: -1.4, z: -16.2, radius: 1.1 },
  { id: 'coal-body-1', x: -5.8, z: -19.5, radius: 1.15 },
  { id: 'gold-body-1', x: 2.2, z: -13.5, radius: 1.1 },
  { id: 'mithril-body-1', x: -1.2, z: -22.2, radius: 1.15 },
  { id: 'adamantite-body-1', x: 9.8, z: -16.4, radius: 1.2 },
  { id: 'runite-body-1', x: 3.2, z: -18.2, radius: 1.3 },
  { id: 'blue-mineral-body-1', x: 5.5, z: -12.0, radius: 1.1 },
  { id: 'rich-mineral-shard-body-1', x: 4.0, z: -24.2, radius: 1.15 },
  { id: 'terrazine-vent-body-1', x: 25.0, z: -23.5, radius: 1.25 },
  { id: 'khaydarin-crystal-body-1', x: 24.5, z: -12.5, radius: 1.2 },
  { id: 'rich-mineral-body-1', x: 7.4, z: -20.6, radius: 1.3 },
  { id: 'rich-mineral-body-2', x: 26.5, z: -17.2, radius: 1.3 },
  // StarCraft II Koprulu landmarks
  { id: 'protoss-pylon', x: 9.2, z: -8.8, radius: 1.1 },
  { id: 'vespene-geyser', x: 10.8, z: -24.2, radius: 1.5 },
  { id: 'terran-bunker', x: 27.0, z: 4.2, radius: 2.1 },
  { id: 'terran-supply-depot', x: 9.2, z: 5.2, radius: 1.7 },
];

/**
 * Converts a dynamic WorldFire into a clickable campfire WorldInteractableNode.
 */
export function fireToInteractableNode(fire: WorldFire): WorldInteractableNode {
  return {
    id: fire.id,
    kind: 'campfire',
    label: 'Fire',
    position: { x: fire.x, y: 0, z: fire.z },
    infinite: false,
    examineText: `A crackling Yew log fire lit by ${fire.litBy}. Perfect for cooking fish.`,
  };
}

/**
 * Returns all static interactable nodes combined with active dynamic campfires.
 */
export function getInteractableNodes(
  activeFires: readonly WorldFire[] = [],
): WorldInteractableNode[] {
  const fireNodes = activeFires.map(fireToInteractableNode);
  return [...STATIC_WORLD_NODES, ...fireNodes];
}

export function getBenchSeatTransform(nodeId: string): BenchSeatTransform | null {
  return BENCH_SEATS.find((seat) => seat.nodeId === nodeId) ?? null;
}

function pointInBox(x: number, z: number, box: BoxObstacle, pad = 0): boolean {
  return (
    x >= box.minX - pad &&
    x <= box.maxX + pad &&
    z >= box.minZ - pad &&
    z <= box.maxZ + pad
  );
}

/**
 * Returns ground elevation Y for a given world (x, z) coordinate.
 * Accounts for the gentle arch of the Oakbridge wooden bridge and fishing pier.
 */
export function getTerrainHeight(x: number, z: number): number {
  const bridge = WALKABLE_WATER_BRIDGES[0];
  if (pointInBox(x, z, bridge)) {
    const center = (bridge.minX + bridge.maxX) * 0.5;
    const halfSpan = (bridge.maxX - bridge.minX) * 0.5;
    const t = Math.max(0, 1 - Math.abs(x - center) / halfSpan);
    return 0.12 + Math.sin(t * Math.PI * 0.5) * 0.42;
  }
  const pier = WALKABLE_WATER_BRIDGES[1];
  if (pointInBox(x, z, pier)) {
    return 0.18;
  }
  return 0;
}

/**
 * Checks whether a world (x, z) point is walkable for a player.
 */
export function isWalkable(x: number, z: number, playerRadius = 0.45): boolean {
  if (
    x < WORLD_BOUNDS.minX + playerRadius ||
    x > WORLD_BOUNDS.maxX - playerRadius ||
    z < WORLD_BOUNDS.minZ + playerRadius ||
    z > WORLD_BOUNDS.maxZ - playerRadius
  ) {
    return false;
  }

  // Check River Oak water channel unless standing on the wooden bridge or fishing pier
  const onBridgeOrPier = WALKABLE_WATER_BRIDGES.some((region) =>
    pointInBox(x, z, region),
  );
  if (
    !onBridgeOrPier &&
    x > RIVER_OAK.minX - playerRadius &&
    x < RIVER_OAK.maxX + playerRadius
  ) {
    return false;
  }

  // Check solid rectangular structures
  for (const box of STATIC_BOX_OBSTACLES) {
    if (pointInBox(x, z, box, playerRadius)) {
      return false;
    }
  }

  // Check circular obstacles (towers, fountain, trees, rocks)
  for (const circle of STATIC_CIRCLE_OBSTACLES) {
    const dx = x - circle.x;
    const dz = z - circle.z;
    const minDist = circle.radius + playerRadius;
    if (dx * dx + dz * dz < minDist * minDist) {
      return false;
    }
  }

  return true;
}

/**
 * Finds the closest walkable point to (targetX, targetZ), falling back to spawn if unreachable.
 */
export function clampToWalkable(
  targetX: number,
  targetZ: number,
  fallbackX = PLAYER_SPAWN_POSITION.x,
  fallbackZ = PLAYER_SPAWN_POSITION.z,
): { x: number; z: number } {
  const clampedX = Math.max(
    WORLD_BOUNDS.minX + 0.6,
    Math.min(WORLD_BOUNDS.maxX - 0.6, targetX),
  );
  const clampedZ = Math.max(
    WORLD_BOUNDS.minZ + 0.6,
    Math.min(WORLD_BOUNDS.maxZ - 0.6, targetZ),
  );

  if (isWalkable(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ };
  }

  // Spiral search outward for nearest walkable spot
  for (let radius = 0.6; radius <= 6.0; radius += 0.6) {
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      const candidateX = clampedX + Math.cos(angle) * radius;
      const candidateZ = clampedZ + Math.sin(angle) * radius;
      if (isWalkable(candidateX, candidateZ)) {
        return { x: candidateX, z: candidateZ };
      }
    }
  }

  return { x: fallbackX, z: fallbackZ };
}
