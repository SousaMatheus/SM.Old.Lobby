import type { NotedItemStack, ResourceItemId } from '../types/contracts';

export interface ResourceItemMetadata {
  id: ResourceItemId;
  displayName: string;
  examineText: string;
  category: 'logs' | 'ore' | 'raw_fish' | 'cooked_fish';
}

export const RESOURCE_ITEMS: Record<ResourceItemId, ResourceItemMetadata> = {
  yew_logs: {
    id: 'yew_logs',
    displayName: 'Yew logs',
    examineText: 'Logs cut from a yew tree.',
    category: 'logs',
  },
  runite_ore: {
    id: 'runite_ore',
    displayName: 'Runite ore',
    examineText: 'This needs refining.',
    category: 'ore',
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
