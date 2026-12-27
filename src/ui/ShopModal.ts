import { ItemPreview } from './ItemPreview';
import {
  RESOURCE_SELL_PRICES,
  SHOP_ITEMS,
  formatGp,
  isEquipmentOwned,
  meetsEquipmentRequirements,
  type ShopItemSpec,
  type ShopSlot,
} from '../engine/shopCatalog';
import type {
  AmuletId,
  ArmorTrim,
  PlayerState,
  ResourceItemId,
  SkillcapeId,
  ToolId,
} from '../types/contracts';
import { RESOURCE_ORDER, getResourceDisplayName, renderNotedItemSvg } from './icons';

export type ShopTabId = 'sell' | 'buy' | 'collection';
export type ShopCategoryFilter = 'all' | ShopSlot;

export interface ShopModalCallbacks {
  onSellItem: (itemId: ResourceItemId, quantity: number | 'all') => Promise<void>;
  onSellAll: () => Promise<void>;
  onBuyItem: (shopItemId: string) => Promise<void>;
  onEquipItem: (
    slot: ShopSlot,
    itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId,
  ) => void;
  onTogglePinGoal?: (shopItemId: string | null) => void;
  onPlayUiClick?: () => void;
}

export interface ShopModalOptions {
  container: HTMLElement;
  callbacks: ShopModalCallbacks;
  initialPinnedGoalId?: string | null;
}

/**
 * Interactive Oakbridge Merchant shop modal for Gideon.
 * - "Vender Recursos": sell Noted stacks (x1 / x10 / x100 / Tudo / Vender Tudo) for GP
 * - "Comprar Equipamentos": browse all 43 items easiest -> hardest with Lv 99 Skillcape locks
 */
export class ShopModal {
  private readonly container: HTMLElement;
  private readonly callbacks: ShopModalCallbacks;

  private overlayEl: HTMLDivElement | null = null;
  private coinsEl: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private activeTab: ShopTabId = 'sell';
  private buyFilter: ShopCategoryFilter = 'all';
  private state: PlayerState | null = null;
  private pinnedGoalId: string | null = null;
  private busy = false;
  private openState = false;
  private readonly preview = new ItemPreview();

  public constructor(options: ShopModalOptions) {
    this.container = options.container;
    this.callbacks = options.callbacks;
    this.pinnedGoalId = options.initialPinnedGoalId ?? null;
    this.mount();
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(state: PlayerState, tab: ShopTabId = 'sell'): void {
    this.state = state;
    this.activeTab = tab;
    this.openState = true;
    this.setStatus('', 'info');
    if (this.overlayEl) {
      this.overlayEl.hidden = false;
      this.overlayEl.classList.add('osrs-modal-open');
    }
    this.render();
  }

  public close(): void {
    this.preview.close();
    this.openState = false;
    if (this.overlayEl) {
      this.overlayEl.hidden = true;
      this.overlayEl.classList.remove('osrs-modal-open');
    }
  }

  public updateState(state: PlayerState): void {
    this.state = state;
    if (this.openState) {
      this.render();
    }
  }

  public setPinnedGoal(itemId: string | null): void {
    this.pinnedGoalId = itemId;
    if (this.openState) {
      this.render();
    }
  }

  public setBusy(busy: boolean): void {
    this.busy = busy;
    if (this.openState) {
      this.render();
    }
  }

  public setStatus(message: string, tone: 'info' | 'success' | 'error' = 'info'): void {
    if (!this.statusEl) return;
    this.statusEl.textContent = message;
    this.statusEl.dataset.tone = tone;
    this.statusEl.hidden = !message;
  }

  public destroy(): void {
    this.preview.close();
    if (this.overlayEl && this.overlayEl.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl);
    }
    this.overlayEl = null;
  }

  private mount(): void {
    const overlay = document.createElement('div');
    overlay.className = 'osrs-shop-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Gideon — Loja de Oakbridge');
    overlay.hidden = true;

    overlay.innerHTML = `
      <div class="osrs-shop-panel">
        <header class="osrs-shop-header">
          <div>
            <h2 class="osrs-shop-title">Gideon · Guardião do Vau</h2>
            <p class="osrs-shop-sub">Venda seus recursos Noted por GP e compre ferramentas, armaduras, amuletos e capas.</p>
          </div>
          <div class="osrs-shop-header-right">
            <div class="osrs-gp-pill is-large" data-role="shop-gp">🪙 0 GP</div>
            <button type="button" class="osrs-btn osrs-btn-small" data-action="close-shop" aria-label="Fechar loja">✕</button>
          </div>
        </header>

        <nav class="osrs-shop-tabs" role="tablist">
          <button type="button" class="osrs-shop-tab is-active" role="tab" data-shop-tab="sell">💰 Vender Recursos</button>
          <button type="button" class="osrs-shop-tab" role="tab" data-shop-tab="buy">🛡️ Comprar Equipamentos</button>
          <button type="button" class="osrs-shop-tab" role="tab" data-shop-tab="collection">📖 Coleção 3D</button>
        </nav>

        <div class="osrs-shop-status" data-role="shop-status" hidden></div>

        <div class="osrs-shop-body" data-role="shop-body"></div>
      </div>
    `;

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        this.close();
      }
    });

    overlay
      .querySelector('[data-action="close-shop"]')
      ?.addEventListener('click', () => {
        this.callbacks.onPlayUiClick?.();
        this.close();
      });

    overlay.querySelectorAll<HTMLButtonElement>('[data-shop-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.shopTab as ShopTabId | undefined;
        if (!nextTab) return;
        this.callbacks.onPlayUiClick?.();
        this.activeTab = nextTab;
        this.setStatus('', 'info');
        this.render();
      });
    });

    this.overlayEl = overlay;
    this.coinsEl = overlay.querySelector('[data-role="shop-gp"]');
    this.bodyEl = overlay.querySelector('[data-role="shop-body"]');
    this.statusEl = overlay.querySelector('[data-role="shop-status"]');
    this.container.appendChild(overlay);
  }

  private render(): void {
    if (!this.overlayEl || !this.bodyEl || !this.state) return;

    if (this.coinsEl) {
      const coins = Math.max(0, Math.floor(this.state.coins ?? 0));
      this.coinsEl.textContent = `🪙 ${coins.toLocaleString('en-US')} GP`;
      this.coinsEl.title = `${coins.toLocaleString('en-US')} GP (${formatGp(coins)})`;
    }

    this.overlayEl
      .querySelectorAll<HTMLButtonElement>('[data-shop-tab]')
      .forEach((btn) => {
        const selected = btn.dataset.shopTab === this.activeTab;
        btn.classList.toggle('is-active', selected);
        btn.setAttribute('aria-selected', String(selected));
      });

    if (this.activeTab === 'sell') {
      this.renderSellTab(this.bodyEl, this.state);
    } else if (this.activeTab === 'buy') {
      this.renderBuyTab(this.bodyEl, this.state);
    } else {
      this.renderCollectionTab(this.bodyEl, this.state);
    }
  }

  private renderSellTab(container: HTMLElement, state: PlayerState): void {
    container.innerHTML = '';

    const stacks = RESOURCE_ORDER.map((itemId) => state.inventory[itemId]).filter(
      (s): s is NonNullable<typeof s> => Boolean(s && s.quantity > 0),
    );

    if (stacks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'osrs-shop-empty';
      empty.innerHTML =
        '<strong>Sua mochila não tem recursos para vender.</strong><p>Colete árvores, minérios ou peixes em Oakbridge e volte aqui para trocar por GP!</p>';
      container.appendChild(empty);
      return;
    }

    const totalValue = stacks.reduce(
      (sum, stack) => sum + stack.quantity * (RESOURCE_SELL_PRICES[stack.itemId] ?? 0),
      0,
    );

    const summary = document.createElement('div');
    summary.className = 'osrs-shop-sell-summary';
    summary.innerHTML = `
      <span>Valor total da mochila: <strong>${totalValue.toLocaleString('pt-BR')} GP</strong></span>
      <button type="button" class="osrs-btn osrs-btn-primary" data-action="sell-all" ${this.busy ? 'disabled' : ''}>
        Vender Tudo (+${formatGp(totalValue)} GP)
      </button>
    `;
    summary.querySelector('[data-action="sell-all"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      void this.callbacks.onSellAll();
    });
    container.appendChild(summary);

    const list = document.createElement('div');
    list.className = 'osrs-shop-list';

    for (const stack of stacks) {
      const unitPrice = RESOURCE_SELL_PRICES[stack.itemId] ?? 0;
      const subtotal = stack.quantity * unitPrice;
      const row = document.createElement('div');
      row.className = 'osrs-shop-row';
      row.dataset.sellItem = stack.itemId;
      row.innerHTML = `
        <div class="osrs-shop-row-info">
          <span class="osrs-shop-item-icon">${renderNotedItemSvg(stack.itemId, 32)}</span>
          <div>
            <strong>${getResourceDisplayName(stack.itemId)} <span class="osrs-shop-qty">x${stack.quantity.toLocaleString('pt-BR')}</span></strong>
            <div class="osrs-shop-meta">${unitPrice.toLocaleString('pt-BR')} GP un. • Total: ${subtotal.toLocaleString('pt-BR')} GP</div>
          </div>
        </div>
        <div class="osrs-shop-actions">
          <button type="button" class="osrs-btn osrs-btn-small" data-qty="1" ${this.busy ? 'disabled' : ''}>1</button>
          <button type="button" class="osrs-btn osrs-btn-small" data-qty="10" ${this.busy || stack.quantity < 10 ? 'disabled' : ''}>10</button>
          <button type="button" class="osrs-btn osrs-btn-small" data-qty="100" ${this.busy || stack.quantity < 100 ? 'disabled' : ''}>100</button>
          <button type="button" class="osrs-btn osrs-btn-small" data-qty="custom" ${this.busy ? 'disabled' : ''}>X</button>
          <button type="button" class="osrs-btn osrs-btn-small osrs-btn-accent" data-qty="all" ${this.busy ? 'disabled' : ''}>Tudo</button>
        </div>
      `;

      row.querySelectorAll<HTMLButtonElement>('[data-qty]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const raw = btn.dataset.qty;
          this.callbacks.onPlayUiClick?.();
          if (raw === 'custom') {
            const answer = window.prompt(
              `Quantidade de ${getResourceDisplayName(stack.itemId)} para vender (1–${stack.quantity}):`,
              String(Math.min(10, stack.quantity)),
            );
            if (answer === null) return;
            const parsed = Number(answer.trim());
            if (!Number.isInteger(parsed) || parsed < 1 || parsed > stack.quantity) {
              this.setStatus(
                `Informe um número inteiro entre 1 e ${stack.quantity.toLocaleString('pt-BR')}.`,
                'error',
              );
              return;
            }
            void this.callbacks.onSellItem(stack.itemId, parsed);
            return;
          }
          const qty: number | 'all' = raw === 'all' ? 'all' : Number(raw || 1);
          void this.callbacks.onSellItem(stack.itemId, qty);
        });
      });

      row.querySelector('.osrs-shop-actions')?.prepend(
        this.preview.button(
          stack.itemId,
          getResourceDisplayName(stack.itemId),
          undefined,
          undefined,
          {
            category: 'Recurso',
            price: unitPrice,
            description: `Em estoque: ${stack.quantity.toLocaleString('pt-BR')} un.`,
          },
        ),
      );
      list.appendChild(row);
    }

    container.appendChild(list);
  }

  private renderCollectionTab(container: HTMLElement, state: PlayerState): void {
    container.innerHTML = '';
    const intro = document.createElement('div');
    intro.className = 'osrs-shop-sell-summary';
    intro.innerHTML =
      '<span>Vitrine completa (somente inspeção 3D — nenhuma compra ou venda é realizada aqui).</span>';
    container.appendChild(intro);

    const list = document.createElement('div');
    list.className = 'osrs-shop-list';

    const starterTools: ReadonlyArray<{ id: ToolId; name: string }> = [
      { id: 'bronze_axe', name: 'Bronze Axe (Inicial)' },
      { id: 'bronze_pickaxe', name: 'Bronze Pickaxe (Inicial)' },
      { id: 'small_net', name: 'Small Fishing Net (Inicial)' },
      { id: 'tinderbox', name: 'Tinderbox (Inicial)' },
    ];
    for (const tool of starterTools) {
      const row = document.createElement('div');
      row.className = 'osrs-shop-row is-owned';
      row.innerHTML = `
        <div class="osrs-shop-row-info">
          <div>
            <strong>${tool.name} <span class="osrs-shop-badge is-owned">Inicial</span></strong>
            <div class="osrs-shop-meta">Ferramenta inicial • 0 GP</div>
          </div>
        </div>
        <div class="osrs-shop-actions"></div>
      `;
      row.querySelector('.osrs-shop-actions')?.appendChild(
        this.preview.button(
          tool.id,
          tool.name,
          {
            id: `starter_${tool.id}`,
            slot: 'tool',
            itemId: tool.id,
            name: tool.name,
            price: 0,
            estimatedHours: '0h',
            description: 'Ferramenta permanente do kit inicial.',
            order: 0,
          },
          state.loadout,
          {
            category: 'Ferramenta inicial',
            price: 0,
            description: 'Ferramenta permanente do kit inicial.',
          },
        ),
      );
      list.appendChild(row);
    }

    for (const itemId of RESOURCE_ORDER) {
      const unitPrice = RESOURCE_SELL_PRICES[itemId] ?? 0;
      const qty = state.inventory[itemId]?.quantity ?? 0;
      const row = document.createElement('div');
      row.className = 'osrs-shop-row';
      row.dataset.collectionItem = itemId;
      row.innerHTML = `
        <div class="osrs-shop-row-info">
          <span class="osrs-shop-item-icon">${renderNotedItemSvg(itemId, 32)}</span>
          <div>
            <strong>${getResourceDisplayName(itemId)} <span class="osrs-shop-qty">x${qty.toLocaleString('pt-BR')}</span></strong>
            <div class="osrs-shop-meta">Recurso • ${unitPrice.toLocaleString('pt-BR')} GP un.</div>
          </div>
        </div>
        <div class="osrs-shop-actions"></div>
      `;
      row.querySelector('.osrs-shop-actions')?.appendChild(
        this.preview.button(
          itemId,
          getResourceDisplayName(itemId),
          undefined,
          undefined,
          {
            category: 'Recurso',
            price: unitPrice,
            description: `Em estoque: ${qty.toLocaleString('pt-BR')} un.`,
          },
        ),
      );
      list.appendChild(row);
    }

    container.appendChild(list);
  }

  private renderBuyTab(container: HTMLElement, state: PlayerState): void {
    container.innerHTML = '';

    const filters: ReadonlyArray<{ id: ShopCategoryFilter; label: string }> = [
      { id: 'all', label: 'Todos' },
      { id: 'tool', label: 'Ferramentas' },
      { id: 'armor', label: 'Armaduras' },
      { id: 'amulet', label: 'Amuletos' },
      { id: 'cape', label: 'Capas' },
    ];

    const filterBar = document.createElement('div');
    filterBar.className = 'osrs-shop-filters';
    for (const f of filters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `osrs-station-pill${this.buyFilter === f.id ? ' is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.callbacks.onPlayUiClick?.();
        this.buyFilter = f.id;
        this.render();
      });
      filterBar.appendChild(btn);
    }
    container.appendChild(filterBar);

    const list = document.createElement('div');
    list.className = 'osrs-shop-list';

    const items = SHOP_ITEMS.filter(
      (item) => this.buyFilter === 'all' || item.slot === this.buyFilter,
    );

    const slotLabel: Record<ShopSlot, string> = {
      tool: 'Ferramenta',
      armor: 'Armadura',
      amulet: 'Amuleto',
      cape: 'Capa',
    };

    for (const item of items) {
      list.appendChild(this.createBuyRow(item, state, slotLabel[item.slot]));
    }

    container.appendChild(list);
  }

  private createBuyRow(
    item: ShopItemSpec,
    state: PlayerState,
    slotText: string,
  ): HTMLDivElement {
    const owned = isEquipmentOwned(state.ownedEquipment, item.slot, item.itemId);
    const req = meetsEquipmentRequirements(item.slot, item.itemId, state.skills);
    const isEquipped =
      (item.slot === 'armor' && state.loadout.armorTrim === item.itemId) ||
      (item.slot === 'amulet' && state.loadout.amulet === item.itemId) ||
      (item.slot === 'cape' && state.loadout.cape === item.itemId) ||
      (item.slot === 'tool' && state.loadout.heldTool === item.itemId);
    const canAfford = (state.coins ?? 0) >= item.price;

    const row = document.createElement('div');
    row.className = `osrs-shop-row${owned ? ' is-owned' : ''}${!req.ok ? ' is-locked' : ''}`;
    row.dataset.shopItem = item.id;

    const lockBadge = !req.ok
      ? `<span class="osrs-shop-badge is-lock">🔒 ${req.reason}</span>`
      : '';
    const ownedBadge = owned
      ? `<span class="osrs-shop-badge is-owned">Possui</span>`
      : '';

    row.innerHTML = `
      <div class="osrs-shop-row-info">
        <div>
          <strong>${item.name} ${ownedBadge} ${lockBadge}</strong>
          <div class="osrs-shop-meta">${slotText} • ${item.estimatedHours} • ${item.description}</div>
        </div>
      </div>
      <div class="osrs-shop-actions">
        <span class="osrs-shop-price${!canAfford && !owned ? ' is-unaffordable' : ''}">🪙 ${item.price.toLocaleString('en-US')}</span>
      </div>
    `;

    const actionsEl = row.querySelector('.osrs-shop-actions');
    if (actionsEl) {
      if (!owned && this.callbacks.onTogglePinGoal) {
        const isPinned = this.pinnedGoalId === item.id;
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = `osrs-btn osrs-btn-small osrs-goal-pin-btn${isPinned ? ' is-pinned' : ''}`;
        pinBtn.dataset.pinGoal = item.id;
        pinBtn.textContent = isPinned ? '📌 Fixado' : '📌 Meta';
        pinBtn.addEventListener('click', () => {
          this.callbacks.onPlayUiClick?.();
          this.callbacks.onTogglePinGoal?.(isPinned ? null : item.id);
        });
        actionsEl.appendChild(pinBtn);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'osrs-btn osrs-btn-small';
      if (owned) {
        if (isEquipped) {
          btn.textContent = 'Equipado';
          btn.disabled = true;
        } else {
          btn.textContent = 'Equipar';
          btn.classList.add('osrs-btn-accent');
          btn.disabled = this.busy || !req.ok;
          btn.addEventListener('click', () => {
            this.callbacks.onPlayUiClick?.();
            this.callbacks.onEquipItem(item.slot, item.itemId);
          });
        }
      } else {
        btn.textContent = !req.ok ? 'Bloqueado' : 'Comprar';
        if (req.ok && canAfford) {
          btn.classList.add('osrs-btn-primary');
        }
        btn.disabled = this.busy || !req.ok || !canAfford;
        btn.addEventListener('click', () => {
          this.callbacks.onPlayUiClick?.();
          void this.callbacks.onBuyItem(item.id);
        });
      }
      actionsEl.appendChild(btn);
      actionsEl.appendChild(
        this.preview.button(item.itemId, item.name, item, state.loadout, {
          category: slotText,
          price: item.price,
          currentCoins: state.coins ?? 0,
          requirementText: req.ok ? undefined : req.reason,
          estimatedHours: item.estimatedHours,
          description: item.description,
        }),
      );
    }

    return row;
  }
}
