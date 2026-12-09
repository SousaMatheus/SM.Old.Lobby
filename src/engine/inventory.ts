import type { NotedItemStack, ResourceItemId } from '../types/contracts';

export type NotedInventory = Partial<Record<ResourceItemId, NotedItemStack>>;
export type CookableFishId = 'raw_lobster' | 'raw_swordfish';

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
 * Finds a caught raw fish in the player's inventory eligible for cooking.
 * Players can ONLY cook fish they caught (`raw_lobster` or `raw_swordfish`).
 */
export function getCookableRawFish(
  inventory: NotedInventory,
  preferred?: CookableFishId,
): CookableFishId | null {
  if (preferred && getItemQuantity(inventory, preferred) >= 1) {
    return preferred;
  }
  if (getItemQuantity(inventory, 'raw_lobster') >= 1) {
    return 'raw_lobster';
  }
  if (getItemQuantity(inventory, 'raw_swordfish') >= 1) {
    return 'raw_swordfish';
  }
  return null;
}
