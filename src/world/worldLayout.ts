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
  // Oakbridge Castle Kitchen Corner
  {
    id: 'oakbridge-cooking-range',
    kind: 'cooking_range',
    label: 'Cooking range',
    position: { x: -13.5, y: 0, z: 9.8 },
    infinite: true,
    examineText:
      'The Oakbridge Castle kitchen range. Ideal for cooking caught lobster and swordfish.',
  },

  // Lofi Social Hangout Plaza — Benches & Town Radio Booth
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
  {
    id: 'lofi-radio-booth',
    kind: 'radio_booth',
    label: 'Town Radio Booth',
    position: { x: 4.8, y: 0, z: -4.8 },
    infinite: true,
    examineText:
      'A medieval-lofi town radio booth broadcasting clock-synced classic medieval melodies.',
  },

  // River Oak — Infinite Cage & Harpoon Fishing Spots (ripples & bubbles only)
  {
    id: 'fishing-cage-1',
    kind: 'fishing_spot_cage',
    label: 'Cage Fishing spot',
    position: { x: 17.3, y: -0.3, z: 8.8 },
    infinite: true,
    examineText: 'Bubbling River Oak waters rich with raw lobster. Use a lobster pot.',
  },
  {
    id: 'fishing-cage-2',
    kind: 'fishing_spot_cage',
    label: 'Cage Fishing spot',
    position: { x: 17.3, y: -0.3, z: 11.4 },
    infinite: true,
    examineText: 'Rippling currents teeming with infinite raw lobster.',
  },
  {
    id: 'fishing-harpoon-1',
    kind: 'fishing_spot_harpoon',
    label: 'Harpoon Fishing spot',
    position: { x: 16.5, y: -0.3, z: 14.3 },
    infinite: true,
    examineText: 'Deep River Oak currents where raw swordfish can be harpooned.',
  },
  {
    id: 'fishing-harpoon-2',
    kind: 'fishing_spot_harpoon',
    label: 'Harpoon Fishing spot',
    position: { x: 14.6, y: -0.3, z: -7.5 },
    infinite: true,
    examineText:
      'Swirling river water north of the wooden bridge. Ideal for harpooning.',
  },

  // Ancient Yew Grove — Infinite Yew Trees
  {
    id: 'yew-tree-1',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: -3.2, y: 0, z: 17.2 },
    infinite: true,
    examineText: 'An ancient gnarled Yew tree with endlessly replenishing timber.',
  },
  {
    id: 'yew-tree-2',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: 4.2, y: 0, z: 19.4 },
    infinite: true,
    examineText: 'A towering Oakbridge Yew tree swaying gently in the breeze.',
  },
  {
    id: 'yew-tree-3',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: 9.2, y: 0, z: 22.8 },
    infinite: true,
    examineText: 'An old-growth Yew tree near the southern riverbank.',
  },
  {
    id: 'yew-tree-4',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: 26.2, y: 0, z: 9.0 },
    infinite: true,
    examineText: 'A venerable Yew tree on the eastern bank of the River Oak.',
  },
  {
    id: 'yew-tree-5',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: 26.8, y: 0, z: -7.5 },
    infinite: true,
    examineText: 'A twisted Yew tree overlooking the eastern meadow.',
  },

  // Runite Mining Outcrop — Infinite Runite Rocks
  {
    id: 'runite-rock-1',
    kind: 'runite_rock',
    label: 'Runite rocks',
    position: { x: 3.2, y: 0, z: -18.2 },
    infinite: true,
    examineText: 'A rich craggy outcrop gleaming with infinite cyan Runite ore.',
  },
  {
    id: 'runite-rock-2',
    kind: 'runite_rock',
    label: 'Runite rocks',
    position: { x: 7.4, y: 0, z: -20.6 },
    infinite: true,
    examineText: 'Dense volcanic rock laced with luminous Runite ore veins.',
  },
  {
    id: 'runite-rock-3',
    kind: 'runite_rock',
    label: 'Runite rocks',
    position: { x: 9.8, y: 0, z: -16.4 },
    infinite: true,
    examineText: 'Pristine Runite ore veins ready to be mined.',
  },
  {
    id: 'runite-rock-4',
    kind: 'runite_rock',
    label: 'Runite rocks',
    position: { x: 26.5, y: 0, z: -17.2 },
    infinite: true,
    examineText: 'An eastern Runite outcrop across the River Oak.',
  },

  // StarCraft II Koprulu Landmarks (scenic examine nodes)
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
    kind: 'scenic_landmark',
    label: 'Vespene Geyser',
    position: { x: 10.8, y: 0, z: -24.2 },
    infinite: true,
    examineText:
      'A bubbling emerald Vespene vent drifting up from the basalt fissures north of the mineral field.',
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
  // Mar Sara Cantina / Town Radio Booth solid base
  { id: 'radio-booth-base', minX: 3.4, maxX: 6.2, minZ: -6.2, maxZ: -3.4 },
];

export const STATIC_CIRCLE_OBSTACLES: readonly CircleObstacle[] = [
  // Castle Twin Front Towers
  { id: 'castle-tower-north', x: -17.6, z: -7.5, radius: 2.7 },
  { id: 'castle-tower-south', x: -17.6, z: 7.5, radius: 2.7 },
  // Courtyard Fountain
  { id: 'courtyard-fountain', x: -10.5, z: 0, radius: 2.1 },
  // Cooking Range hearth
  { id: 'cooking-range-body', x: -13.5, z: 9.8, radius: 1.15 },
  // Yew Tree trunks
  { id: 'yew-trunk-1', x: -3.2, z: 17.2, radius: 1.1 },
  { id: 'yew-trunk-2', x: 4.2, z: 19.4, radius: 1.1 },
  { id: 'yew-trunk-3', x: 9.2, z: 22.8, radius: 1.1 },
  { id: 'yew-trunk-4', x: 26.2, z: 9.0, radius: 1.1 },
  { id: 'yew-trunk-5', x: 26.8, z: -7.5, radius: 1.1 },
  // Runite / Mineral Crystal formations
  { id: 'runite-body-1', x: 3.2, z: -18.2, radius: 1.3 },
  { id: 'runite-body-2', x: 7.4, z: -20.6, radius: 1.3 },
  { id: 'runite-body-3', x: 9.8, z: -16.4, radius: 1.3 },
  { id: 'runite-body-4', x: 26.5, z: -17.2, radius: 1.3 },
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
