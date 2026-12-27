import * as THREE from 'three';
import {
  BEARD_STYLES,
  BEARD_STYLE_LABELS,
  BOOTS_STYLES,
  BOOTS_STYLE_LABELS,
  BOTTOM_STYLES,
  BOTTOM_STYLE_LABELS,
  DYE_COLORS,
  FEMALE_HAIR_STYLES,
  HAIR_COLORS,
  HAIR_STYLE_LABELS,
  MALE_HAIR_STYLES,
  SKIN_COLORS,
  TOP_STYLES,
  TOP_STYLE_LABELS,
  createDefaultAppearance,
  sanitizeCharacterAppearance,
} from '../character/appearanceCatalog';
import { OSRSCharacterAvatar } from '../character/OSRSCharacterAvatar';
import {
  createStarterOwnedEquipment,
  isEquipmentOwned,
  meetsEquipmentRequirements,
  type ShopSlot,
} from '../engine/shopCatalog';
import type {
  AmuletId,
  ArmorTrim,
  BeardStyleId,
  BootsStyleId,
  BottomStyleId,
  CharacterAppearance,
  CharacterBodyType,
  CharacterLoadout,
  HairStyleId,
  OwnedEquipment,
  SkillId,
  SkillProgress,
  SkillcapeId,
  ToolId,
  TopStyleId,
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

const HAIR_HEX_OPTIONS: readonly string[] = Array.from(
  new Set([
    ...HAIR_COLORS.map((hex) => `#${hex}`),
    ...HAIR_COLOR_OPTIONS.map((item) => item.hex.toLowerCase()),
  ]),
);

const HAIR_LABEL_BY_HEX: Record<string, string> = Object.fromEntries(
  HAIR_COLOR_OPTIONS.map((item) => [item.hex.toLowerCase(), item.label]),
);

const SKIN_HEX_OPTIONS: readonly string[] = SKIN_COLORS.map((hex) => `#${hex}`);

const ARMOR_OPTIONS: readonly ArmorTrim[] = [
  'none',
  'bronze',
  'iron',
  'steel',
  'black',
  'mithril',
  'adamant',
  'rune',
  'rune_t',
  'rune_g',
  'guthix',
  'zamorak',
  'saradomin',
  'dragon',
  'forja_elite_i',
  'espora_elite_i',
  'prisma_elite_i',
  'forja_elite_ii',
  'espora_elite_ii',
  'prisma_elite_ii',
  'forja_legacy',
  'espora_legacy',
  'prisma_legacy',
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
  'forja_seal',
  'espora_seal',
  'prisma_seal',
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
  'forja_mantle',
  'espora_mantle',
  'prisma_mantle',
  'forja_wings',
  'espora_wings',
  'prisma_wings',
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
  'gas_siphon',
  'terran_cutter',
  'zerg_drone_talons',
  'protoss_probe_beam',
  'small_net',
  'fly_fishing_rod',
  'lobster_pot',
  'harpoon',
  'dragon_harpoon',
  'fishing_rod',
  'tinderbox',
];

/**
 * Classic early-2000s medieval MMORPG Character & Free Appearance Creator Modal.
 * Includes full 11M/9F hair, 9M beard, 12 hair colors, 8 skin tones, 11x16 tops,
 * 10x16 bottoms, 3x16 boots, interactive 3D preview, Reset, Cancel, and Confirm.
 */
export class CharacterCreatorModal {
  private readonly container: HTMLElement;
  private readonly onLoadoutChange: (loadout: CharacterLoadout) => void;
  private readonly onConfirm: (loadout: CharacterLoadout) => void;
  private readonly onPlayUiSound?: (type: 'click' | 'equip') => void;

  private loadout: CharacterLoadout;
  private initialSnapshot: CharacterLoadout;
  private savedMaleBeard: BeardStyleId = 'none';
  private ownedEquipment: OwnedEquipment;
  private skills?: Record<SkillId, SkillProgress>;
  private isReturningPlayer: boolean;
  private overlayEl: HTMLDivElement | null = null;
  private previewBadgeEl: HTMLElement | null = null;
  private previewSummaryEl: HTMLElement | null = null;
  private preview3dHostEl: HTMLElement | null = null;
  private previewRenderer: THREE.WebGLRenderer | null = null;
  private previewScene: THREE.Scene | null = null;
  private previewCamera: THREE.PerspectiveCamera | null = null;
  private previewAvatar: OSRSCharacterAvatar | null = null;
  private previewYaw = 0.25;
  private previewRaf = 0;
  private openState = false;

  public constructor(options: CharacterCreatorOptions) {
    this.container = options.container;
    this.loadout = this.withEnsuredAppearance(options.initialLoadout);
    this.initialSnapshot = structuredClone(this.loadout);
    this.savedMaleBeard = this.loadout.appearance?.beardStyle ?? 'none';
    this.ownedEquipment = options.ownedEquipment ?? createStarterOwnedEquipment();
    this.skills = options.skills;
    this.isReturningPlayer = Boolean(options.isReturningPlayer);
    this.onLoadoutChange = options.onLoadoutChange;
    this.onConfirm = options.onConfirm;
    this.onPlayUiSound = options.onPlayUiSound;
    this.mount();
  }

  private withEnsuredAppearance(raw: CharacterLoadout): CharacterLoadout {
    const bodyType: CharacterBodyType = raw.bodyType === 'female' ? 'female' : 'male';
    return {
      ...raw,
      bodyType,
      appearance: sanitizeCharacterAppearance(raw.appearance, bodyType),
    };
  }

  public open(
    loadout?: CharacterLoadout,
    ownedEquipment?: OwnedEquipment,
    skills?: Record<SkillId, SkillProgress>,
  ): void {
    if (loadout) {
      this.loadout = this.withEnsuredAppearance(loadout);
    }
    this.initialSnapshot = structuredClone(this.loadout);
    if (this.loadout.bodyType === 'male' && this.loadout.appearance) {
      this.savedMaleBeard = this.loadout.appearance.beardStyle;
    }
    if (ownedEquipment) {
      this.ownedEquipment = ownedEquipment;
    }
    if (skills) {
      this.skills = skills;
    }
    this.rebuildHairChips();
    this.syncControls();
    this.openState = true;
    if (this.overlayEl) {
      this.overlayEl.hidden = false;
      this.overlayEl.classList.add('osrs-modal-open');
    }
    this.start3dPreview();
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
    this.stop3dPreview();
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
    return structuredClone(this.loadout);
  }

  public setLoadout(loadout: CharacterLoadout): void {
    this.loadout = this.withEnsuredAppearance(loadout);
    this.rebuildHairChips();
    this.syncControls();
    this.updatePreview();
  }

  public destroy(): void {
    this.stop3dPreview();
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
                ? 'Welcome back! Customize your classic medieval loadout or appearance for free.'
                : 'Choose your Adventurer name, free appearance, and starter gear before entering Oakbridge.'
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
              <span class="osrs-field-label" style="color:#ff981f;">Tom de Pele (8)</span>
              <div class="osrs-chip-grid" data-group="skinColor"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Penteado</span>
              <div class="osrs-chip-grid" data-group="hairStyle"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Cor do Cabelo (12)</span>
              <div class="osrs-chip-grid" data-group="hairColor"></div>
            </div>

            <div class="osrs-field" data-section="beard">
              <span class="osrs-field-label" style="color:#ff981f;">Barba (9)</span>
              <div class="osrs-chip-grid" data-group="beardStyle"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Parte Superior (11)</span>
              <div class="osrs-chip-grid" data-group="topStyle"></div>
              <div class="osrs-chip-grid" data-group="topColor"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Parte Inferior (10)</span>
              <div class="osrs-chip-grid" data-group="bottomStyle"></div>
              <div class="osrs-chip-grid" data-group="bottomColor"></div>
            </div>

            <div class="osrs-field">
              <span class="osrs-field-label" style="color:#ff981f;">Botas (3)</span>
              <div class="osrs-chip-grid" data-group="bootsStyle"></div>
              <div class="osrs-chip-grid" data-group="bootsColor"></div>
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
              <div class="osrs-preview-3d" data-role="preview-3d" style="width:100%;height:210px;position:relative;"></div>
              <div class="osrs-preview-controls" style="display:flex;gap:6px;justify-content:center;margin:6px 0;">
                <button type="button" class="osrs-btn osrs-btn-small" data-action="rotate-left">↶</button>
                <button type="button" class="osrs-btn osrs-btn-small" data-action="flip-view">Frente/Costas</button>
                <button type="button" class="osrs-btn osrs-btn-small" data-action="rotate-right">↷</button>
              </div>
              <div class="osrs-preview-figure" data-role="preview-badge"></div>
              <div class="osrs-preview-summary" data-role="preview-summary"></div>
            </div>
          </aside>
        </div>

        <footer class="osrs-creator-footer">
          <span class="osrs-creator-note">All 5 skills start at Level 1 • Combat Level locked at 3 • Aparência 100% gratuita</span>
          <div style="display:flex;gap:8px;">
            <button type="button" class="osrs-btn osrs-btn-small" data-action="reset">Restaurar</button>
            <button type="button" class="osrs-btn osrs-btn-small" data-action="cancel">Cancelar</button>
            <button type="button" class="osrs-btn osrs-btn-primary" data-action="confirm">
              Enter Oakbridge Lobby
            </button>
          </div>
        </footer>
      </div>
    `;

    this.overlayEl = overlay;
    this.previewBadgeEl = overlay.querySelector('[data-role="preview-badge"]');
    this.previewSummaryEl = overlay.querySelector('[data-role="preview-summary"]');
    this.preview3dHostEl = overlay.querySelector('[data-role="preview-3d"]');

    this.buildOptionChips<CharacterBodyType>(
      overlay.querySelector('[data-group="bodyType"]'),
      'bodyType',
      BODY_TYPE_OPTIONS,
      (value) => (value === 'female' ? '♀ Feminino' : '♂ Masculino'),
    );
    this.buildOptionChips<string>(
      overlay.querySelector('[data-group="skinColor"]'),
      'skinColor',
      SKIN_HEX_OPTIONS,
      () => '',
      (hex) => hex,
    );
    this.rebuildHairChips();
    this.buildOptionChips<string>(
      overlay.querySelector('[data-group="hairColor"]'),
      'hairColor',
      HAIR_HEX_OPTIONS,
      (hex) => HAIR_LABEL_BY_HEX[hex] ?? '',
      (hex) => hex,
    );
    this.buildAppearanceChips<BeardStyleId>(
      overlay.querySelector('[data-group="beardStyle"]'),
      'beardStyle',
      BEARD_STYLES,
      (v) => BEARD_STYLE_LABELS[v],
    );
    this.buildAppearanceChips<TopStyleId>(
      overlay.querySelector('[data-group="topStyle"]'),
      'topStyle',
      TOP_STYLES,
      (v) => TOP_STYLE_LABELS[v],
    );
    this.buildAppearanceChips<string>(
      overlay.querySelector('[data-group="topColor"]'),
      'topColor',
      DYE_COLORS,
      () => '',
      (hex) => `#${hex}`,
    );
    this.buildAppearanceChips<BottomStyleId>(
      overlay.querySelector('[data-group="bottomStyle"]'),
      'bottomStyle',
      BOTTOM_STYLES,
      (v) => BOTTOM_STYLE_LABELS[v],
    );
    this.buildAppearanceChips<string>(
      overlay.querySelector('[data-group="bottomColor"]'),
      'bottomColor',
      DYE_COLORS,
      () => '',
      (hex) => `#${hex}`,
    );
    this.buildAppearanceChips<BootsStyleId>(
      overlay.querySelector('[data-group="bootsStyle"]'),
      'bootsStyle',
      BOOTS_STYLES,
      (v) => BOOTS_STYLE_LABELS[v],
    );
    this.buildAppearanceChips<string>(
      overlay.querySelector('[data-group="bootsColor"]'),
      'bootsColor',
      DYE_COLORS,
      () => '',
      (hex) => `#${hex}`,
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

    overlay
      .querySelector('[data-action="rotate-left"]')
      ?.addEventListener('click', () => {
        this.previewYaw -= Math.PI / 6;
      });
    overlay
      .querySelector('[data-action="rotate-right"]')
      ?.addEventListener('click', () => {
        this.previewYaw += Math.PI / 6;
      });
    overlay
      .querySelector('[data-action="flip-view"]')
      ?.addEventListener('click', () => {
        this.previewYaw += Math.PI;
      });
    overlay.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      const bodyType = this.loadout.bodyType ?? 'male';
      this.loadout = {
        ...this.loadout,
        skinColor: '#cb8658',
        hairColor: '#4c3027',
        appearance: createDefaultAppearance(bodyType),
      };
      this.syncControls();
      this.updatePreview();
      this.onLoadoutChange(this.getLoadout());
    });
    overlay.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.loadout = structuredClone(this.initialSnapshot);
      this.onLoadoutChange(this.getLoadout());
      this.close();
    });

    const usernameInput = overlay.querySelector<HTMLInputElement>(
      '[data-field="username"]',
    );
    if (usernameInput) {
      usernameInput.value = this.loadout.username;
      usernameInput.addEventListener('input', () => {
        const cleaned = usernameInput.value.replace(/\s+/g, ' ').slice(0, 16);
        this.loadout = { ...this.loadout, username: cleaned };
        this.updatePreview();
        this.onLoadoutChange(this.getLoadout());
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
        this.onConfirm(this.getLoadout());
      });
    }

    this.container.appendChild(overlay);
    this.syncControls();
    this.updatePreview();
  }

  private rebuildHairChips(): void {
    if (!this.overlayEl) return;
    const isFemale = (this.loadout.bodyType ?? 'male') === 'female';
    const styles: readonly HairStyleId[] = isFemale
      ? FEMALE_HAIR_STYLES
      : MALE_HAIR_STYLES;
    this.buildAppearanceChips<HairStyleId>(
      this.overlayEl.querySelector('[data-group="hairStyle"]'),
      'hairStyle',
      styles,
      (v) => HAIR_STYLE_LABELS[v],
    );
    const beardSection = this.overlayEl.querySelector<HTMLElement>(
      '[data-section="beard"]',
    );
    if (beardSection) {
      beardSection.hidden = isFemale;
    }
  }

  private buildAppearanceChips<T extends string>(
    groupEl: HTMLElement | null,
    field: keyof CharacterAppearance,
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
      btn.dataset.appearanceField = field;
      btn.dataset.value = option;
      if (getSwatchColor) {
        const swatch = document.createElement('span');
        swatch.className = 'osrs-hair-swatch';
        swatch.style.background = getSwatchColor(option);
        swatch.setAttribute('aria-hidden', 'true');
        btn.appendChild(swatch);
        const label = getLabel(option);
        if (label) btn.appendChild(document.createTextNode(label));
        else btn.setAttribute('aria-label', `${field} ${option}`);
      } else {
        btn.textContent = getLabel(option);
      }
      btn.addEventListener('click', () => {
        const bodyType = this.loadout.bodyType ?? 'male';
        const current = sanitizeCharacterAppearance(this.loadout.appearance, bodyType);
        const nextApp: CharacterAppearance = { ...current, [field]: option };
        if (field === 'beardStyle' && bodyType === 'male') {
          this.savedMaleBeard = option as BeardStyleId;
        }
        this.loadout = { ...this.loadout, appearance: nextApp };
        this.syncControls();
        this.updatePreview();
        this.onPlayUiSound?.('equip');
        this.onLoadoutChange(this.getLoadout());
      });
      groupEl.appendChild(btn);
    }
  }

  private buildOptionChips<T extends string>(
    groupEl: HTMLElement | null,
    field:
      | 'bodyType'
      | 'skinColor'
      | 'hairColor'
      | 'armorTrim'
      | 'amulet'
      | 'cape'
      | 'heldTool',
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
        const label = getLabel(option);
        if (label) btn.appendChild(document.createTextNode(label));
        else btn.setAttribute('aria-label', `${field} ${option}`);
      } else {
        btn.textContent = getLabel(option);
      }
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        if (field === 'bodyType') {
          const nextBody = option as CharacterBodyType;
          const prevApp = sanitizeCharacterAppearance(
            this.loadout.appearance,
            this.loadout.bodyType ?? 'male',
          );
          if ((this.loadout.bodyType ?? 'male') === 'male') {
            this.savedMaleBeard = prevApp.beardStyle;
          }
          const nextApp = sanitizeCharacterAppearance(
            {
              ...prevApp,
              beardStyle: nextBody === 'female' ? 'none' : this.savedMaleBeard,
            },
            nextBody,
          );
          this.loadout = {
            ...this.loadout,
            bodyType: nextBody,
            appearance: nextApp,
          };
          this.rebuildHairChips();
        } else {
          this.loadout = {
            ...this.loadout,
            [field]: option,
          };
        }
        this.syncControls();
        this.updatePreview();
        this.onPlayUiSound?.('equip');
        this.onLoadoutChange(this.getLoadout());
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

    const bodyType = this.loadout.bodyType ?? 'male';
    const app = sanitizeCharacterAppearance(this.loadout.appearance, bodyType);

    const chips = this.overlayEl.querySelectorAll<HTMLButtonElement>('.osrs-chip');
    chips.forEach((chip) => {
      const appField = chip.dataset.appearanceField as
        keyof CharacterAppearance | undefined;
      if (appField) {
        const isSelected = app[appField] === chip.dataset.value;
        chip.classList.toggle('is-selected', isSelected);
        chip.setAttribute('aria-pressed', String(isSelected));
        return;
      }

      const field = chip.dataset.field as
        | 'bodyType'
        | 'skinColor'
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
          ? bodyType
          : field === 'hairColor'
            ? (this.loadout.hairColor ?? '#5c3317').toLowerCase()
            : field === 'skinColor'
              ? (this.loadout.skinColor ?? '#d9b18c').toLowerCase()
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

  private start3dPreview(): void {
    this.stop3dPreview();
    if (!this.preview3dHostEl) return;
    try {
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      const w = Math.max(180, this.preview3dHostEl.clientWidth || 220);
      const h = Math.max(180, this.preview3dHostEl.clientHeight || 210);
      renderer.setSize(w, h, false);
      const scene = new THREE.Scene();
      const key = new THREE.DirectionalLight(0xffeed4, 2.2);
      key.position.set(2.5, 4, 3.5);
      const rim = new THREE.DirectionalLight(0x93c5fd, 1.4);
      rim.position.set(-2.5, 2.5, -2.5);
      scene.add(key, rim, new THREE.HemisphereLight(0xfff7ed, 0x3f3f46, 1.3));
      const cam = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
      cam.position.set(0, 1.05, 3.3);
      cam.lookAt(0, 0.9, 0);

      const avatar = new OSRSCharacterAvatar(this.loadout);
      scene.add(avatar.group);

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      let lastX = 0;
      canvas.onpointerdown = (e) => {
        canvas.setPointerCapture?.(e.pointerId);
        lastX = e.clientX;
      };
      canvas.onpointermove = (e) => {
        if (canvas.hasPointerCapture?.(e.pointerId)) {
          this.previewYaw += (e.clientX - lastX) * 0.015;
          lastX = e.clientX;
        }
      };

      this.preview3dHostEl.replaceChildren(canvas);
      this.previewRenderer = renderer;
      this.previewScene = scene;
      this.previewCamera = cam;
      this.previewAvatar = avatar;
      if (this.previewBadgeEl) this.previewBadgeEl.hidden = true;

      let t = 0;
      const tick = () => {
        if (
          !this.openState ||
          !this.previewRenderer ||
          !this.previewScene ||
          !this.previewCamera ||
          !this.previewAvatar
        ) {
          return;
        }
        t += 0.016;
        this.previewAvatar.group.rotation.y = this.previewYaw;
        this.previewAvatar.updateAnimation('idle', t);
        this.previewRenderer.render(this.previewScene, this.previewCamera);
        this.previewRaf = requestAnimationFrame(tick);
      };
      this.previewRaf = requestAnimationFrame(tick);
    } catch {
      // Fallback to crisp 2D SVG preview when WebGL is unavailable (e.g. jsdom)
      if (this.preview3dHostEl) this.preview3dHostEl.hidden = true;
      if (this.previewBadgeEl) this.previewBadgeEl.hidden = false;
    }
  }

  private stop3dPreview(): void {
    cancelAnimationFrame(this.previewRaf);
    this.previewRaf = 0;
    this.previewAvatar?.dispose();
    this.previewAvatar = null;
    this.previewRenderer?.dispose();
    this.previewRenderer?.forceContextLoss();
    this.previewRenderer = null;
    this.previewScene = null;
    this.previewCamera = null;
    if (this.preview3dHostEl) {
      this.preview3dHostEl.replaceChildren();
    }
  }

  private updatePreview(): void {
    if (this.previewAvatar) {
      this.previewAvatar.setLoadout(this.loadout);
    }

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
