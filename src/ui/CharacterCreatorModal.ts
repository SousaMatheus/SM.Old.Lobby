import {
  createStarterOwnedEquipment,
  isEquipmentOwned,
  meetsEquipmentRequirements,
  type ShopSlot,
} from '../engine/shopCatalog';
import type {
  AmuletId,
  ArmorTrim,
  CharacterBodyType,
  CharacterLoadout,
  OwnedEquipment,
  SkillId,
  SkillProgress,
  SkillcapeId,
  ToolId,
} from '../types/contracts';
import {
  HAIR_COLOR_OPTIONS,
  getAmuletLabel,
  getArmorPalette,
  getArmorTrimLabel,
  getBodyTypeLabel,
  getSkillIconSvg,
  getSkillcapeLabel,
  getToolLabel,
} from './icons';

export interface CharacterCreatorOptions {
  container: HTMLElement;
  initialLoadout: CharacterLoadout;
  ownedEquipment?: OwnedEquipment;
  skills?: Record<SkillId, SkillProgress>;
  isReturningPlayer?: boolean;
  onLoadoutChange: (loadout: CharacterLoadout) => void;
  onConfirm: (loadout: CharacterLoadout) => void;
  onPlayUiSound?: (type: 'click' | 'equip') => void;
}

const BODY_TYPE_OPTIONS: readonly CharacterBodyType[] = ['male', 'female'];

const HAIR_HEX_OPTIONS: readonly string[] = HAIR_COLOR_OPTIONS.map((item) => item.hex);

const HAIR_LABEL_BY_HEX: Record<string, string> = Object.fromEntries(
  HAIR_COLOR_OPTIONS.map((item) => [item.hex, item.label]),
);

const ARMOR_OPTIONS: readonly ArmorTrim[] = [
  'none',
  'bronze',
  'iron',
  'steel',
  'mithril',
  'adamant',
  'rune',
  'rune_t',
  'rune_g',
  'guthix',
  'zamorak',
  'saradomin',
  'dragon',
  'terran_marine',
  'dominion_sovereign',
];

const AMULET_OPTIONS: readonly AmuletId[] = [
  'none',
  'amulet_of_power',
  'amulet_of_strength',
  'amulet_of_glory',
  'amulet_of_fury',
  'amulet_of_torture',
];

const CAPE_OPTIONS: readonly SkillcapeId[] = [
  'none',
  'obsidian_cape',
  'woodcutting_cape',
  'cooking_cape',
  'firemaking_cape',
  'fishing_cape',
  'mining_cape',
  'fire_cape',
  'max_cape',
];

const TOOL_OPTIONS: readonly ToolId[] = [
  'bronze_axe',
  'iron_axe',
  'steel_axe',
  'mithril_axe',
  'adamant_axe',
  'rune_axe',
  'dragon_axe',
  'bronze_pickaxe',
  'iron_pickaxe',
  'steel_pickaxe',
  'mithril_pickaxe',
  'adamant_pickaxe',
  'rune_pickaxe',
  'dragon_pickaxe',
  'terran_cutter',
  'small_net',
  'fly_fishing_rod',
  'lobster_pot',
  'harpoon',
  'tinderbox',
];

/**
 * Classic early-2000s medieval MMORPG Character & Equipment Creator Modal.
 * New accounts start unarmored with basic gathering tools; unlocked gear is bought from Gideon.
 */
export class CharacterCreatorModal {
  private readonly container: HTMLElement;
  private readonly onLoadoutChange: (loadout: CharacterLoadout) => void;
  private readonly onConfirm: (loadout: CharacterLoadout) => void;
  private readonly onPlayUiSound?: (type: 'click' | 'equip') => void;

  private loadout: CharacterLoadout;
  private ownedEquipment: OwnedEquipment;
  private skills?: Record<SkillId, SkillProgress>;
  private isReturningPlayer: boolean;
  private overlayEl: HTMLDivElement | null = null;
  private previewBadgeEl: HTMLElement | null = null;
  private previewSummaryEl: HTMLElement | null = null;
  private openState = false;

  public constructor(options: CharacterCreatorOptions) {
    this.container = options.container;
    this.loadout = { ...options.initialLoadout };
    this.ownedEquipment = options.ownedEquipment ?? createStarterOwnedEquipment();
    this.skills = options.skills;
    this.isReturningPlayer = Boolean(options.isReturningPlayer);
    this.onLoadoutChange = options.onLoadoutChange;
    this.onConfirm = options.onConfirm;
    this.onPlayUiSound = options.onPlayUiSound;
    this.mount();
  }

  public open(
    loadout?: CharacterLoadout,
    ownedEquipment?: OwnedEquipment,
    skills?: Record<SkillId, SkillProgress>,
  ): void {
    if (loadout) {
      this.loadout = { ...loadout };
    }
    if (ownedEquipment) {
      this.ownedEquipment = ownedEquipment;
    }
    if (skills) {
      this.skills = skills;
    }
    this.syncControls();
    this.openState = true;
    if (this.overlayEl) {
      this.overlayEl.hidden = false;
      this.overlayEl.classList.add('osrs-modal-open');
    }
    this.updatePreview();
  }

  public setOwnershipContext(
    ownedEquipment: OwnedEquipment,
    skills?: Record<SkillId, SkillProgress>,
  ): void {
    this.ownedEquipment = ownedEquipment;
    this.skills = skills;
    this.syncControls();
  }

  public close(): void {
    this.openState = false;
    if (this.overlayEl) {
      this.overlayEl.hidden = true;
      this.overlayEl.classList.remove('osrs-modal-open');
    }
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public getLoadout(): CharacterLoadout {
    return { ...this.loadout };
  }

  public setLoadout(loadout: CharacterLoadout): void {
    this.loadout = { ...loadout };
    this.syncControls();
    this.updatePreview();
  }

  public destroy(): void {
    if (this.overlayEl && this.overlayEl.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl);
    }
    this.overlayEl = null;
  }

  private mount(): void {
    const overlay = document.createElement('div');
    overlay.className = 'osrs-creator-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Character & Equipment Creator');
    overlay.hidden = true;

    overlay.innerHTML = `
      <div class="osrs-creator-panel" style="background:#3e3529;border:3px solid #494034;color:#f3e5c3;">
        <header class="osrs-creator-header">
          <div>
            <h1 class="osrs-creator-title" style="color:#ff981f;">SM.Old.Lobby — Character Creator</h1>
            <p class="osrs-creator-subtitle">${
              this.isReturningPlayer
                ? 'Welcome back! Customize your classic medieval loadout or enter Oakbridge.'
                : 'Choose your Adventurer name and classic medieval gear before entering Oakbridge.'
            }</p>
          </div>
          <div class="osrs-combat-badge" data-testid="creator-combat-level">
            ${getSkillIconSvg('combat', 20)}
            <span>Combat Level: <strong>3</strong></span>
          </div>
        </header>

        <div class="osrs-creator-body">
          <div class="osrs-creator-form">
            <label class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Adventurer Username</span>
              <input
                type="text"
                class="osrs-input"
                data-field="username"
                maxlength="16"
                placeholder="Zezima"
                autocomplete="off"
              />
            </label>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Personagem</span>
              <div class="osrs-chip-grid" data-group="bodyType"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Cor do Cabelo</span>
              <div class="osrs-chip-grid" data-group="hairColor"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Armor Set</span>
              <div class="osrs-chip-grid" data-group="armorTrim"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Amulet</span>
              <div class="osrs-chip-grid" data-group="amulet"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Skillcape / Cape</span>
              <div class="osrs-chip-grid" data-group="cape"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Preferred Skilling Tool</span>
              <div class="osrs-chip-grid" data-group="heldTool"></div>
            </div>
          </div>

          <aside class="osrs-creator-preview">
            <div class="osrs-preview-card">
              <div class="osrs-preview-figure" data-role="preview-badge"></div>
              <div class="osrs-preview-summary" data-role="preview-summary"></div>
            </div>
          </aside>
        </div>

        <footer class="osrs-creator-footer">
          <span class="osrs-creator-note">All 5 skills start at Level 1 • Combat Level locked at 3</span>
          <button type="button" class="osrs-btn osrs-btn-primary" data-action="confirm">
            Enter Oakbridge Lobby
          </button>
        </footer>
      </div>
    `;

    this.overlayEl = overlay;
    this.previewBadgeEl = overlay.querySelector('[data-role="preview-badge"]');
    this.previewSummaryEl = overlay.querySelector('[data-role="preview-summary"]');

    this.buildOptionChips<CharacterBodyType>(
      overlay.querySelector('[data-group="bodyType"]'),
      'bodyType',
      BODY_TYPE_OPTIONS,
      (value) => (value === 'female' ? '♀ Feminino' : '♂ Masculino'),
    );
    this.buildOptionChips<string>(
      overlay.querySelector('[data-group="hairColor"]'),
      'hairColor',
      HAIR_HEX_OPTIONS,
      (hex) => HAIR_LABEL_BY_HEX[hex] ?? hex,
      (hex) => hex,
    );
    this.buildOptionChips<ArmorTrim>(
      overlay.querySelector('[data-group="armorTrim"]'),
      'armorTrim',
      ARMOR_OPTIONS,
      getArmorTrimLabel,
    );
    this.buildOptionChips<AmuletId>(
      overlay.querySelector('[data-group="amulet"]'),
      'amulet',
      AMULET_OPTIONS,
      getAmuletLabel,
    );
    this.buildOptionChips<SkillcapeId>(
      overlay.querySelector('[data-group="cape"]'),
      'cape',
      CAPE_OPTIONS,
      getSkillcapeLabel,
    );
    this.buildOptionChips<ToolId>(
      overlay.querySelector('[data-group="heldTool"]'),
      'heldTool',
      TOOL_OPTIONS,
      getToolLabel,
    );

    const usernameInput = overlay.querySelector<HTMLInputElement>(
      '[data-field="username"]',
    );
    if (usernameInput) {
      usernameInput.value = this.loadout.username;
      usernameInput.addEventListener('input', () => {
        const cleaned = usernameInput.value.replace(/\s+/g, ' ').slice(0, 16);
        this.loadout = { ...this.loadout, username: cleaned };
        this.updatePreview();
        this.onLoadoutChange({ ...this.loadout });
      });
    }

    const confirmBtn = overlay.querySelector<HTMLButtonElement>(
      '[data-action="confirm"]',
    );
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const finalName = this.loadout.username.trim() || 'Adventurer';
        this.loadout = { ...this.loadout, username: finalName };
        if (usernameInput) {
          usernameInput.value = finalName;
        }
        this.onPlayUiSound?.('click');
        this.close();
        this.onConfirm({ ...this.loadout });
      });
    }

    this.container.appendChild(overlay);
    this.syncControls();
    this.updatePreview();
  }

  private buildOptionChips<T extends string>(
    groupEl: HTMLElement | null,
    field: 'bodyType' | 'hairColor' | 'armorTrim' | 'amulet' | 'cape' | 'heldTool',
    options: readonly T[],
    getLabel: (value: T) => string,
    getSwatchColor?: (value: T) => string,
  ): void {
    if (!groupEl) return;
    groupEl.innerHTML = '';
    for (const option of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'osrs-chip';
      btn.dataset.field = field;
      btn.dataset.value = option;
      if (getSwatchColor) {
        const swatch = document.createElement('span');
        swatch.className = 'osrs-hair-swatch';
        swatch.style.background = getSwatchColor(option);
        swatch.setAttribute('aria-hidden', 'true');
        btn.appendChild(swatch);
        btn.appendChild(document.createTextNode(getLabel(option)));
      } else {
        btn.textContent = getLabel(option);
      }
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        this.loadout = {
          ...this.loadout,
          [field]: option,
        };
        this.syncControls();
        this.updatePreview();
        this.onPlayUiSound?.('equip');
        this.onLoadoutChange({ ...this.loadout });
      });
      groupEl.appendChild(btn);
    }
  }

  private syncControls(): void {
    if (!this.overlayEl) return;

    const usernameInput = this.overlayEl.querySelector<HTMLInputElement>(
      '[data-field="username"]',
    );
    if (usernameInput && usernameInput.value !== this.loadout.username) {
      usernameInput.value = this.loadout.username;
    }

    const slotByField: Partial<Record<string, ShopSlot>> = {
      armorTrim: 'armor',
      amulet: 'amulet',
      cape: 'cape',
      heldTool: 'tool',
    };

    const chips = this.overlayEl.querySelectorAll<HTMLButtonElement>('.osrs-chip');
    chips.forEach((chip) => {
      const field = chip.dataset.field as
        | 'bodyType'
        | 'hairColor'
        | 'armorTrim'
        | 'amulet'
        | 'cape'
        | 'heldTool'
        | undefined;
      const value = chip.dataset.value;
      if (!field || value === undefined) return;
      const currentVal =
        field === 'bodyType'
          ? (this.loadout.bodyType ?? 'male')
          : field === 'hairColor'
            ? (this.loadout.hairColor ?? '#5c3317')
            : this.loadout[field];

      const shopSlot = slotByField[field];
      let locked = false;
      let lockReason = '';
      if (shopSlot) {
        const owned = isEquipmentOwned(
          this.ownedEquipment,
          shopSlot,
          value as ArmorTrim | AmuletId | SkillcapeId | ToolId,
        );
        if (!owned) {
          locked = true;
          lockReason = 'Compre com Gideon na loja de Oakbridge';
        } else if (this.skills) {
          const req = meetsEquipmentRequirements(
            shopSlot,
            value as ArmorTrim | AmuletId | SkillcapeId | ToolId,
            this.skills,
          );
          if (!req.ok) {
            locked = true;
            lockReason = req.reason ?? 'Requisito não atendido';
          }
        }
      }

      chip.disabled = locked;
      chip.classList.toggle('is-locked', locked);
      chip.title = locked ? `🔒 ${lockReason}` : '';

      const isSelected = currentVal === value;
      chip.classList.toggle('is-selected', isSelected);
      chip.setAttribute('aria-pressed', String(isSelected));
    });
  }

  private updatePreview(): void {
    const palette = getArmorPalette(this.loadout.armorTrim);
    const displayName = this.loadout.username.trim() || 'Adventurer';
    const isFemale = (this.loadout.bodyType ?? 'male') === 'female';
    const hairColor = this.loadout.hairColor ?? '#5c3317';
    const skinColor = this.loadout.skinColor ?? '#d9b18c';

    if (this.previewBadgeEl) {
      if (isFemale) {
        this.previewBadgeEl.innerHTML = `
          <svg width="110" height="128" viewBox="0 0 110 128" aria-label="Character preview">
            <rect x="28" y="36" width="54" height="72" rx="10" fill="${
              this.loadout.cape === 'none' ? 'transparent' : '#5e2323'
            }" opacity="0.55"/>
            <path d="M36 24 C36 6, 74 6, 74 24 L78 58 L32 58 Z" fill="${hairColor}"/>
            <circle cx="55" cy="25" r="12" fill="${skinColor}" stroke="#7c5b3f" stroke-width="1.2"/>
            <path d="M42 19 L55 11 L68 19 L65 23 L55 16 L45 23 Z" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2"/>
            <path d="M38 42 L72 42 L67 74 L43 74 Z" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2.6"/>
            <polygon points="55,44 61,52 55,59 49,52" fill="${
              this.loadout.amulet === 'none' ? 'transparent' : '#ffcf40'
            }" stroke="${this.loadout.amulet === 'none' ? 'none' : '#704900'}" stroke-width="1.3"/>
            <path d="M42 74 L68 74 L77 100 L33 100 Z" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2.5"/>
            <line x1="35" y1="95" x2="75" y2="95" stroke="${palette.accent}" stroke-width="3"/>
            <rect x="42" y="100" width="11" height="20" rx="3" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2"/>
            <rect x="57" y="100" width="11" height="20" rx="3" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2"/>
          </svg>
        `;
      } else {
        this.previewBadgeEl.innerHTML = `
          <svg width="110" height="128" viewBox="0 0 110 128" aria-label="Character preview">
            <rect x="26" y="34" width="58" height="72" rx="10" fill="${
              this.loadout.cape === 'none' ? 'transparent' : '#5e2323'
            }" opacity="0.55"/>
            <circle cx="55" cy="24" r="14" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="3"/>
            <rect x="34" y="42" width="42" height="44" rx="6" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="3"/>
            <polygon points="55,44 62,53 55,61 48,53" fill="${
              this.loadout.amulet === 'none' ? 'transparent' : '#ffcf40'
            }" stroke="${this.loadout.amulet === 'none' ? 'none' : '#704900'}" stroke-width="1.4"/>
            <rect x="37" y="88" width="15" height="30" rx="4" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2.5"/>
            <rect x="58" y="88" width="15" height="30" rx="4" fill="${palette.primary}" stroke="${palette.accent}" stroke-width="2.5"/>
          </svg>
        `;
      }
    }

    if (this.previewSummaryEl) {
      this.previewSummaryEl.innerHTML = `
        <div class="osrs-preview-name">${this.escapeHtml(displayName)} <span style="color:#00ff00;">(level-3)</span></div>
        <dl class="osrs-preview-dl">
          <div><dt>Personagem</dt><dd>${this.escapeHtml(getBodyTypeLabel(this.loadout.bodyType))}</dd></div>
          <div><dt>Armor</dt><dd>${this.escapeHtml(getArmorTrimLabel(this.loadout.armorTrim))}</dd></div>
          <div><dt>Amulet</dt><dd>${this.escapeHtml(getAmuletLabel(this.loadout.amulet))}</dd></div>
          <div><dt>Cape</dt><dd>${this.escapeHtml(getSkillcapeLabel(this.loadout.cape))}</dd></div>
          <div><dt>Tool</dt><dd>${this.escapeHtml(getToolLabel(this.loadout.heldTool))}</dd></div>
        </dl>
      `;
    }
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
