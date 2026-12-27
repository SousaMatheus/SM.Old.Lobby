import type {
  LogItemId,
  NotedItemStack,
  RawFishItemId,
  ResourceItemId,
} from '../types/contracts';

export type NotedInventory = Partial<Record<ResourceItemId, NotedItemStack>>;
export type CookableFishId = RawFishItemId;

export const LOG_ORDER_HIGH_TO_LOW: readonly LogItemId[] = [
  'redwood_logs',
  'magic_logs',
  'yew_logs',
  'maple_logs',
  'willow_logs',
  'oak_logs',
  'logs',
];

export const RAW_FISH_ORDER_HIGH_TO_LOW: readonly CookableFishId[] = [
  'raw_anglerfish',
  'raw_shark',
  'raw_swordfish',
  'raw_lobster',
  'raw_trout',
  'raw_shrimps',
];

const LOG_REQUIRED_LEVEL: Record<LogItemId, number> = {
  logs: 1,
  oak_logs: 15,
  willow_logs: 30,
  maple_logs: 45,
  yew_logs: 60,
  magic_logs: 75,
  redwood_logs: 90,
};

const FISH_COOK_REQUIRED_LEVEL: Record<CookableFishId, number> = {
  raw_shrimps: 1,
  raw_trout: 15,
  raw_lobster: 40,
  raw_swordfish: 45,
  raw_shark: 80,
  raw_anglerfish: 84,
};

export function isCookableFishId(itemId: ResourceItemId): itemId is CookableFishId {
  return (
    itemId === 'raw_shrimps' ||
    itemId === 'raw_trout' ||
    itemId === 'raw_lobster' ||
    itemId === 'raw_swordfish' ||
    itemId === 'raw_shark' ||
    itemId === 'raw_anglerfish'
  );
}

export function isLogItemId(itemId: ResourceItemId): itemId is LogItemId {
  return (
    itemId === 'logs' ||
    itemId === 'oak_logs' ||
    itemId === 'willow_logs' ||
    itemId === 'maple_logs' ||
    itemId === 'yew_logs' ||
    itemId === 'magic_logs' ||
    itemId === 'redwood_logs'
  );
}

/**
 * Returns the current quantity of a noted item in inventory (0 if absent).
 */
export function getItemQuantity(
  inventory: NotedInventory,
  itemId: ResourceItemId,
): number {
  return inventory[itemId]?.quantity ?? 0;
}

/**
 * Adds a gathered or cooked resource to inventory in OSRS Noted form (`noted: true`),
 * stackable up to `Number.MAX_SAFE_INTEGER`, while recording exact active skilling
 * acquisition time (`lastUnitAcquisitionMs` and cumulative `totalAcquisitionMs`).
 */
export function addNotedItem(
  inventory: NotedInventory,
  itemId: ResourceItemId,
  quantityToAdd: number,
  unitAcquisitionMs: number,
  now: number,
): NotedItemStack {
  const safeAdd = Math.max(1, Math.floor(quantityToAdd));
  const safeUnitMs = Math.max(0, unitAcquisitionMs);
  const addedDurationMs = safeUnitMs * safeAdd;
  const existing = inventory[itemId];

  if (existing) {
    const nextQuantity = Math.min(Number.MAX_SAFE_INTEGER, existing.quantity + safeAdd);
    const updated: NotedItemStack = {
      itemId,
      noted: true,
      quantity: nextQuantity,
      totalAcquisitionMs: existing.totalAcquisitionMs + addedDurationMs,
      lastUnitAcquisitionMs: safeUnitMs,
      firstAcquiredAt: existing.firstAcquiredAt,
      lastAcquiredAt: now,
    };
    inventory[itemId] = updated;
    return updated;
  }

  const created: NotedItemStack = {
    itemId,
    noted: true,
    quantity: Math.min(Number.MAX_SAFE_INTEGER, safeAdd),
    totalAcquisitionMs: addedDurationMs,
    lastUnitAcquisitionMs: safeUnitMs,
    firstAcquiredAt: now,
    lastAcquiredAt: now,
  };
  inventory[itemId] = created;
  return created;
}

/**
 * Consumes `amount` units of `itemId` from the player's noted inventory.
 * Returns `{ ok: false, remaining }` without mutating inventory if insufficient quantity.
 * Removes the stack entry cleanly if remaining quantity reaches 0.
 */
export function consumeNotedItem(
  inventory: NotedInventory,
  itemId: ResourceItemId,
  amount = 1,
): { ok: boolean; remaining: number } {
  const safeAmount = Math.max(1, Math.floor(amount));
  const existing = inventory[itemId];
  if (!existing || existing.quantity < safeAmount) {
    return { ok: false, remaining: existing?.quantity ?? 0 };
  }

  const remaining = existing.quantity - safeAmount;
  if (remaining <= 0) {
    delete inventory[itemId];
    return { ok: true, remaining: 0 };
  }

  inventory[itemId] = {
    ...existing,
    noted: true,
    quantity: remaining,
  };
  return { ok: true, remaining };
}

/**
 * Finds a caught raw fish in the player's inventory eligible for cooking at `cookingLevel`.
 */
export function getCookableRawFish(
  inventory: NotedInventory,
  preferred?: CookableFishId,
  cookingLevel = 99,
): CookableFishId | null {
  if (
    preferred &&
    getItemQuantity(inventory, preferred) >= 1 &&
    cookingLevel >= FISH_COOK_REQUIRED_LEVEL[preferred]
  ) {
    return preferred;
  }
  for (const fishId of RAW_FISH_ORDER_HIGH_TO_LOW) {
    if (
      getItemQuantity(inventory, fishId) >= 1 &&
      cookingLevel >= FISH_COOK_REQUIRED_LEVEL[fishId]
    ) {
      return fishId;
    }
  }
  return null;
}

/**
 * Finds a burnable log stack in the player's inventory eligible for Firemaking at `fmLevel`.
 */
export function getBurnableLog(
  inventory: NotedInventory,
  preferred?: LogItemId,
  fmLevel = 99,
): LogItemId | null {
  if (
    preferred &&
    getItemQuantity(inventory, preferred) >= 1 &&
    fmLevel >= LOG_REQUIRED_LEVEL[preferred]
  ) {
    return preferred;
  }
  for (const logId of LOG_ORDER_HIGH_TO_LOW) {
    if (
      getItemQuantity(inventory, logId) >= 1 &&
      fmLevel >= LOG_REQUIRED_LEVEL[logId]
    ) {
      return logId;
    }
  }
  return null;
}
