import type {
  AmuletId,
  ArmorTrim,
  CharacterBodyType,
  ResourceItemId,
  SkillId,
  SkillcapeId,
  ToolId,
} from '../types/contracts';

export const HAIR_COLOR_OPTIONS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#5c3317', label: 'Castanho' },
  { hex: '#1c1917', label: 'Preto' },
  { hex: '#eab308', label: 'Loiro' },
  { hex: '#b91c1c', label: 'Ruivo' },
  { hex: '#cbd5e1', label: 'Prata' },
  { hex: '#38bdf8', label: 'Ciano' },
];

export function getBodyTypeLabel(bodyType?: CharacterBodyType): string {
  return bodyType === 'female' ? 'Feminino' : 'Masculino';
}

export interface FormattedOSRSCount {
  text: string;
  colorClass: 'osrs-qty-yellow' | 'osrs-qty-white' | 'osrs-qty-green';
  colorHex: string;
}

/**
 * Authentic classic early-2000s medieval MMORPG stack number formatting & color thresholds:
 * - < 100,000: exact integer in yellow (#ffff00)
 * - 100,000 - 9,999,999: truncated K in white (#ffffff)
 * - 10,000,000+: truncated M in green (#00ff80)
 */
export function formatOSRSStackCount(quantity: number): FormattedOSRSCount {
  const safe = Math.max(0, Math.floor(quantity));
  if (safe >= 10_000_000) {
    return {
      text: `${Math.floor(safe / 1_000_000)}M`,
      colorClass: 'osrs-qty-green',
      colorHex: '#00ff80',
    };
  }
  if (safe >= 100_000) {
    return {
      text: `${Math.floor(safe / 1_000)}K`,
      colorClass: 'osrs-qty-white',
      colorHex: '#ffffff',
    };
  }
  return {
    text: String(safe),
    colorClass: 'osrs-qty-yellow',
    colorHex: '#ffff00',
  };
}

/** Formats milliseconds into readable acquisition time strings (e.g. "3.6s", "14m 32s", "1h 05m 12s") */
export function formatDuration(ms: number): string {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  if (safeMs < 60_000) {
    const secs = safeMs / 1000;
    return `${secs.toFixed(1)}s`;
  }
  const totalSec = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

/** Standard classic early-2000s medieval MMORPG XP required for a given level (1..99) */
export function xpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(99, Math.floor(level)));
  let points = 0;
  for (let lvl = 1; lvl < clamped; lvl++) {
    points += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
  }
  return Math.floor(points / 4);
}

export const SKILL_ORDER: readonly SkillId[] = [
  'woodcutting',
  'fishing',
  'cooking',
  'firemaking',
  'mining',
];

export const RESOURCE_ORDER: readonly ResourceItemId[] = [
  'yew_logs',
  'runite_ore',
  'raw_lobster',
  'raw_swordfish',
  'lobster',
  'swordfish',
];

export function getSkillDisplayName(skill: SkillId): string {
  switch (skill) {
    case 'woodcutting':
      return 'Woodcutting';
    case 'fishing':
      return 'Fishing';
    case 'cooking':
      return 'Cooking';
    case 'firemaking':
      return 'Firemaking';
    case 'mining':
      return 'Mining';
  }
}

export function getResourceDisplayName(itemId: ResourceItemId): string {
  switch (itemId) {
    case 'yew_logs':
      return 'Yew logs';
    case 'runite_ore':
      return 'Runite ore';
    case 'raw_lobster':
      return 'Raw lobster';
    case 'raw_swordfish':
      return 'Raw swordfish';
    case 'lobster':
      return 'Lobster';
    case 'swordfish':
      return 'Swordfish';
  }
}

export function getArmorTrimLabel(trim: ArmorTrim): string {
  switch (trim) {
    case 'rune':
      return 'Rune';
    case 'dragon':
      return 'Dragon';
    case 'rune_t':
      return 'Rune (t)';
    case 'rune_g':
      return 'Rune (g)';
    case 'saradomin':
      return 'Saradomin';
    case 'zamorak':
      return 'Zamorak';
    case 'guthix':
      return 'Guthix';
    case 'terran_marine':
      return 'Terran Marine';
  }
}

export function getAmuletLabel(amulet: AmuletId): string {
  switch (amulet) {
    case 'none':
      return 'None';
    case 'amulet_of_glory':
      return 'Amulet of Glory';
    case 'amulet_of_fury':
      return 'Amulet of Fury';
    case 'amulet_of_power':
      return 'Amulet of Power';
    case 'amulet_of_strength':
      return 'Amulet of Strength';
    case 'amulet_of_torture':
      return 'Amulet of Torture';
  }
}

export function getSkillcapeLabel(cape: SkillcapeId): string {
  switch (cape) {
    case 'none':
      return 'None';
    case 'woodcutting_cape':
      return 'Woodcutting Cape';
    case 'fishing_cape':
      return 'Fishing Cape';
    case 'cooking_cape':
      return 'Cooking Cape';
    case 'firemaking_cape':
      return 'Firemaking Cape';
    case 'mining_cape':
      return 'Mining Cape';
    case 'fire_cape':
      return 'Fire Cape';
    case 'obsidian_cape':
      return 'Obsidian Cape';
  }
}

export function getToolLabel(tool: ToolId): string {
  switch (tool) {
    case 'none':
      return 'None';
    case 'rune_axe':
      return 'Rune Axe';
    case 'dragon_axe':
      return 'Dragon Axe';
    case 'rune_pickaxe':
      return 'Rune Pickaxe';
    case 'dragon_pickaxe':
      return 'Dragon Pickaxe';
    case 'terran_cutter':
      return 'Terran Cutter';
    case 'harpoon':
      return 'Harpoon';
    case 'lobster_pot':
      return 'Lobster Pot';
    case 'tinderbox':
      return 'Tinderbox';
  }
}

export function getArmorPalette(trim: ArmorTrim): { primary: string; accent: string } {
  switch (trim) {
    case 'rune':
      return { primary: '#4990a6', accent: '#6ec4de' };
    case 'dragon':
      return { primary: '#9e1b1b', accent: '#d93829' };
    case 'rune_t':
      return { primary: '#4990a6', accent: '#c9e8f2' };
    case 'rune_g':
      return { primary: '#4990a6', accent: '#e6b82e' };
    case 'saradomin':
      return { primary: '#e6edf2', accent: '#2c68c9' };
    case 'zamorak':
      return { primary: '#2b2424', accent: '#c92a2a' };
    case 'guthix':
      return { primary: '#2d6a40', accent: '#d6dce0' };
    case 'terran_marine':
      return { primary: '#1d4ed8', accent: '#38bdf8' };
  }
}

export function getSkillIconSvg(skill: SkillId | 'combat', size = 22): string {
  switch (skill) {
    case 'woodcutting':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2L5 11h4l-3 6h5v5h2v-5h5l-3-6h4L12 2z" fill="#3a8c44" stroke="#18381d" stroke-width="1.3"/>
        <rect x="10.5" y="17" width="3" height="5" fill="#7c4f28"/>
      </svg>`;
    case 'fishing':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 12c3-5 10-6 14-2l4-3v10l-4-3c-4 4-11 3-14-2z" fill="#4aa7d8" stroke="#163c52" stroke-width="1.3"/>
        <circle cx="7.5" cy="11" r="1.2" fill="#ffffff"/>
      </svg>`;
    case 'cooking':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="14" rx="8" ry="4" fill="#c97a3a" stroke="#4a2810" stroke-width="1.3"/>
        <path d="M7 10c0-3 2-5 5-5s5 2 5 5" fill="#f3f0e6" stroke="#5c5346" stroke-width="1.2"/>
        <rect x="4" y="14" width="16" height="3" rx="1.2" fill="#8f5324"/>
      </svg>`;
    case 'firemaking':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3 0-3 1-5 1-7z" fill="#ff7a18" stroke="#7a2500" stroke-width="1.2"/>
        <path d="M12 9c1.5 2 3 3.5 3 6a3 3 0 1 1-6 0c0-1.5 1-3 3-6z" fill="#ffd447"/>
      </svg>`;
    case 'mining':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 6c4-3 10-3 14 0l-2 3c-3-2-7-2-10 0L5 6z" fill="#5fb4cc" stroke="#1b434f" stroke-width="1.2"/>
        <rect x="11" y="7" width="2.4" height="14" rx="1" fill="#8b5a2b" stroke="#3e250e" stroke-width="1"/>
      </svg>`;
    case 'combat':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z" fill="#c79e42" stroke="#4a3712" stroke-width="1.3"/>
        <path d="M9 8l6 8M15 8l-6 8" stroke="#fff3cf" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
  }
}

export function getTinderboxSvg(size = 30): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true">
    <rect x="6" y="13" width="24" height="15" rx="2.5" fill="#7d5129" stroke="#2d1908" stroke-width="1.8"/>
    <rect x="8" y="15" width="20" height="4" fill="#a8703b"/>
    <path d="M12 13l3-6 4 3 4-4 2 7" fill="#ff981f" stroke="#7c2800" stroke-width="1.2"/>
    <circle cx="18" cy="21" r="2.2" fill="#d9c698"/>
  </svg>`;
}

function getInnerResourceArtwork(itemId: ResourceItemId): string {
  switch (itemId) {
    case 'yew_logs':
      return `
        <rect x="8" y="18" width="20" height="6" rx="2.5" fill="#6b4423" stroke="#2b1708" stroke-width="1.3"/>
        <rect x="11" y="12" width="17" height="5.5" rx="2.5" fill="#7d522c" stroke="#2b1708" stroke-width="1.3"/>
        <circle cx="11" cy="21" r="2.1" fill="#b8844c"/>
        <circle cx="14" cy="14.7" r="1.8" fill="#c4925a"/>`;
    case 'runite_ore':
      return `
        <polygon points="10,24 14,12 22,11 27,20 22,26 13,26" fill="#4b5a61" stroke="#1e2529" stroke-width="1.4"/>
        <polygon points="15,14 19,13 21,17 16,18" fill="#46c2d6"/>
        <polygon points="21,19 25,18 24,23 20,23" fill="#6be2f2"/>`;
    case 'raw_lobster':
      return `
        <ellipse cx="19" cy="19" rx="7" ry="4.5" fill="#78533d" stroke="#2d1d14" stroke-width="1.3"/>
        <path d="M12 17c-3-2-3-5 0-6M12 21c-3 2-3 5 0 6" stroke="#78533d" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <polygon points="25,19 29,16 29,22" fill="#634230"/>`;
    case 'raw_swordfish':
      return `
        <path d="M7 19h7l10-4 4 4-4 4-10-4" fill="#6f9bb5" stroke="#233b4a" stroke-width="1.3"/>
        <polygon points="26,19 30,15 29,23" fill="#517b94"/>`;
    case 'lobster':
      return `
        <ellipse cx="19" cy="19" rx="7" ry="4.5" fill="#d93829" stroke="#5e120b" stroke-width="1.3"/>
        <path d="M12 17c-3-2-3-5 0-6M12 21c-3 2-3 5 0 6" stroke="#d93829" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <polygon points="25,19 29,16 29,22" fill="#b82518"/>`;
    case 'swordfish':
      return `
        <path d="M7 19h7l10-4 4 4-4 4-10-4" fill="#d48c46" stroke="#5e3610" stroke-width="1.3"/>
        <polygon points="26,19 30,15 29,23" fill="#b86d28"/>`;
  }
}

/** Renders an authentic OSRS Bank-Note parchment icon wrapping the crisp vector item */
export function renderNotedItemSvg(itemId: ResourceItemId, size = 34): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true">
    <path d="M5 5h21l5 5v21H5V5z" fill="#efe2bd" stroke="#5c4b2e" stroke-width="1.6"/>
    <path d="M26 5v5h5" fill="#d8c392" stroke="#5c4b2e" stroke-width="1.2"/>
    <line x1="8" y1="9" x2="22" y2="9" stroke="#b8a172" stroke-width="1"/>
    <line x1="8" y1="28" x2="27" y2="28" stroke="#b8a172" stroke-width="1"/>
    ${getInnerResourceArtwork(itemId)}
  </svg>`;
}

export function getTabIconSvg(
  tab: 'inventory' | 'equipment' | 'skills' | 'radio',
  size = 20,
): string {
  switch (tab) {
    case 'inventory':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 8V6a5 5 0 0 1 10 0v2h3v13H4V8h3zm2 0h6V6a3 3 0 0 0-6 0v2z" fill="#c79e54" stroke="#3b2810" stroke-width="1.3"/>
      </svg>`;
    case 'equipment':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="5.5" r="2.8" fill="#d9c698" stroke="#3b2d18" stroke-width="1.2"/>
        <path d="M6 11l6-2 6 2-1.5 9h-9L6 11z" fill="#4990a6" stroke="#1c3c47" stroke-width="1.3"/>
      </svg>`;
    case 'skills':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="13" width="4.5" height="8" rx="1" fill="#ff981f" stroke="#472804" stroke-width="1.1"/>
        <rect x="9.75" y="8" width="4.5" height="13" rx="1" fill="#ffd24c" stroke="#472804" stroke-width="1.1"/>
        <rect x="16.5" y="4" width="4.5" height="17" rx="1" fill="#52c46a" stroke="#184221" stroke-width="1.1"/>
      </svg>`;
    case 'radio':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 18V6l11-2v12" fill="none" stroke="#ff981f" stroke-width="2" stroke-linecap="round"/>
        <circle cx="6.5" cy="18" r="2.8" fill="#ffd24c"/>
        <circle cx="17.5" cy="16" r="2.8" fill="#ffd24c"/>
      </svg>`;
  }
}
