import type { NotedItemStack, ResourceItemId } from '../types/contracts';

export interface ResourceItemMetadata {
  id: ResourceItemId;
  displayName: string;
  examineText: string;
  category: 'logs' | 'ore' | 'raw_fish' | 'cooked_fish';
}

export const RESOURCE_ITEMS: Record<ResourceItemId, ResourceItemMetadata> = {
  // Logs
  logs: {
    id: 'logs',
    displayName: 'Logs',
    examineText: 'A number of wooden logs.',
    category: 'logs',
  },
  oak_logs: {
    id: 'oak_logs',
    displayName: 'Oak logs',
    examineText: 'Logs cut from a sturdy oak tree.',
    category: 'logs',
  },
  willow_logs: {
    id: 'willow_logs',
    displayName: 'Willow logs',
    examineText: 'Flexible logs cut from a willow tree.',
    category: 'logs',
  },
  maple_logs: {
    id: 'maple_logs',
    displayName: 'Maple logs',
    examineText: 'Warm autumn logs cut from a maple tree.',
    category: 'logs',
  },
  yew_logs: {
    id: 'yew_logs',
    displayName: 'Yew logs',
    examineText: 'Logs cut from an ancient yew tree.',
    category: 'logs',
  },
  magic_logs: {
    id: 'magic_logs',
    displayName: 'Magic logs',
    examineText: 'Glowing logs brimming with arcane energy.',
    category: 'logs',
  },
  redwood_logs: {
    id: 'redwood_logs',
    displayName: 'Redwood logs',
    examineText: 'Massive crimson logs from a Koprulu ancient tree.',
    category: 'logs',
  },

  // Ores & Minerals (8 classic + 5 industrial + 1 legacy)
  copper_ore: {
    id: 'copper_ore',
    displayName: 'Copper ore',
    examineText: 'This needs refining.',
    category: 'ore',
  },
  tin_ore: {
    id: 'tin_ore',
    displayName: 'Tin ore',
    examineText: 'Silvery tin ore that needs refining.',
    category: 'ore',
  },
  iron_ore: {
    id: 'iron_ore',
    displayName: 'Iron ore',
    examineText: 'This needs refining.',
    category: 'ore',
  },
  coal_ore: {
    id: 'coal_ore',
    displayName: 'Coal',
    examineText: 'Hmm, a non-renewable energy source.',
    category: 'ore',
  },
  gold_ore: {
    id: 'gold_ore',
    displayName: 'Gold ore',
    examineText: 'Lustrous gold ore from deep veins.',
    category: 'ore',
  },
  mithril_ore: {
    id: 'mithril_ore',
    displayName: 'Mithril ore',
    examineText: 'A deep indigo ore that needs refining.',
    category: 'ore',
  },
  adamantite_ore: {
    id: 'adamantite_ore',
    displayName: 'Adamantite ore',
    examineText: 'A hardy emerald ore that needs refining.',
    category: 'ore',
  },
  runite_ore: {
    id: 'runite_ore',
    displayName: 'Runite ore',
    examineText: 'Luminous cyan crystal ore from Koprulu veins.',
    category: 'ore',
  },
  blue_mineral_shard: {
    id: 'blue_mineral_shard',
    displayName: 'Blue Mineral Shard',
    examineText: 'A crisp azure crystal shard from the northern field.',
    category: 'ore',
  },
  vespene_canister: {
    id: 'vespene_canister',
    displayName: 'Vespene Canister',
    examineText: 'Pressurized emerald gas collected with a Gas Siphon.',
    category: 'ore',
  },
  rich_mineral_shard: {
    id: 'rich_mineral_shard',
    displayName: 'Rich Mineral Shard',
    examineText: 'Dense amber crystal shard from a rich northern vein.',
    category: 'ore',
  },
  terrazine_canister: {
    id: 'terrazine_canister',
    displayName: 'Terrazine Canister',
    examineText: 'Violet psionic vapor sealed inside a reinforced canister.',
    category: 'ore',
  },
  khaydarin_crystal: {
    id: 'khaydarin_crystal',
    displayName: 'Khaydarin Crystal',
    examineText: 'Resonant cyan monolith crystal with gilded bands.',
    category: 'ore',
  },
  rich_mineral_ore: {
    id: 'rich_mineral_ore',
    displayName: 'Rich Gold Mineral (Legacy)',
    examineText: 'Legacy golden Koprulu mineral crystal.',
    category: 'ore',
  },

  // Raw fish
  raw_shrimps: {
    id: 'raw_shrimps',
    displayName: 'Raw shrimps',
    examineText: 'I should try cooking this.',
    category: 'raw_fish',
  },
  raw_trout: {
    id: 'raw_trout',
    displayName: 'Raw trout',
    examineText: 'I should try cooking this.',
    category: 'raw_fish',
  },
  raw_lobster: {
    id: 'raw_lobster',
    displayName: 'Raw lobster',
    examineText: 'I should try cooking this.',
    category: 'raw_fish',
  },
  raw_swordfish: {
    id: 'raw_swordfish',
    displayName: 'Raw swordfish',
    examineText: 'I should try cooking this.',
    category: 'raw_fish',
  },
  raw_shark: {
    id: 'raw_shark',
    displayName: 'Raw shark',
    examineText: 'I should try cooking this.',
    category: 'raw_fish',
  },
  raw_anglerfish: {
    id: 'raw_anglerfish',
    displayName: 'Raw anglerfish',
    examineText: 'A glowing deep-river prize. I should cook it.',
    category: 'raw_fish',
  },

  // Cooked fish
  shrimps: {
    id: 'shrimps',
    displayName: 'Shrimps',
    examineText: 'Some nicely cooked shrimps.',
    category: 'cooked_fish',
  },
  trout: {
    id: 'trout',
    displayName: 'Trout',
    examineText: 'Some nicely cooked trout.',
    category: 'cooked_fish',
  },
  lobster: {
    id: 'lobster',
    displayName: 'Lobster',
    examineText: 'This looks pretty tasty.',
    category: 'cooked_fish',
  },
  swordfish: {
    id: 'swordfish',
    displayName: 'Swordfish',
    examineText: "I'd better be careful eating this.",
    category: 'cooked_fish',
  },
  shark: {
    id: 'shark',
    displayName: 'Shark',
    examineText: 'A mighty cooked feast.',
    category: 'cooked_fish',
  },
  anglerfish: {
    id: 'anglerfish',
    displayName: 'Anglerfish',
    examineText: 'Radiant Koprulu river delicacy.',
    category: 'cooked_fish',
  },
};

export interface ItemHoverTooltipData {
  itemId: ResourceItemId;
  displayName: string;
  noted: true;
  notedLabel: string;
  examineText: string;
  quantity: number;
  formattedQuantity: string;
  exactQuantity: string;
  totalAcquisitionMs: number;
  formattedTotalAcquisitionTime: string;
  averageAcquisitionMs: number;
  formattedAverageAcquisitionTime: string;
  lastUnitAcquisitionMs: number;
  formattedLastUnitAcquisitionTime: string;
}

/**
 * Formats an item stack quantity using classic OSRS K/M notation:
 * - < 100,000: exact integer (e.g. "42", "99999")
 * - 100,000 .. 9,999,999: floored thousands with "K" (e.g. "100K", "1250K")
 * - >= 10,000,000: floored millions with "M" (e.g. "10M")
 */
export function formatOsrsStackCount(quantity: number): string {
  const safe = Math.max(0, Math.floor(quantity));
  if (safe >= 10_000_000) {
    return `${Math.floor(safe / 1_000_000)}M`;
  }
  if (safe >= 100_000) {
    return `${Math.floor(safe / 1_000)}K`;
  }
  return String(safe);
}

/**
 * Formats an acquisition duration in milliseconds into a human-readable string:
 * - Under 1 minute: e.g. "45.2s"
 * - Under 1 hour:   e.g. "12m 08s"
 * - 1 hour or more: e.g. "1h 04m 12s"
 */
export function formatAcquisitionDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0.0s';
  }

  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }

  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad2 = (n: number): string => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${hours}h ${pad2(minutes)}m ${pad2(seconds)}s`;
  }

  return `${minutes}m ${pad2(seconds)}s`;
}

/**
 * Builds structured hover tooltip data for a Noted inventory stack, including
 * display name, noted status, OSRS stack notation + exact count, cumulative
 * acquisition time, average time per unit, and last unit duration.
 */
export function getItemHoverTooltipData(stack: NotedItemStack): ItemHoverTooltipData {
  const meta = RESOURCE_ITEMS[stack.itemId];
  const quantity = Math.max(0, Math.floor(stack.quantity));
  const totalAcquisitionMs = Math.max(0, stack.totalAcquisitionMs);
  const lastUnitAcquisitionMs = Math.max(0, stack.lastUnitAcquisitionMs);
  const averageAcquisitionMs = quantity > 0 ? totalAcquisitionMs / quantity : 0;

  return {
    itemId: stack.itemId,
    displayName: meta.displayName,
    noted: true,
    notedLabel: `${meta.displayName} (Noted)`,
    examineText: meta.examineText,
    quantity,
    formattedQuantity: formatOsrsStackCount(quantity),
    exactQuantity: quantity.toLocaleString('en-US'),
    totalAcquisitionMs,
    formattedTotalAcquisitionTime: formatAcquisitionDuration(totalAcquisitionMs),
    averageAcquisitionMs,
    formattedAverageAcquisitionTime: formatAcquisitionDuration(averageAcquisitionMs),
    lastUnitAcquisitionMs,
    formattedLastUnitAcquisitionTime: formatAcquisitionDuration(lastUnitAcquisitionMs),
  };
}
