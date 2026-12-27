import type {
  AmuletId,
  ArmorTrim,
  ResourceItemId,
  SkillId,
  SkillcapeId,
  ToolId,
} from '../types/contracts';
import { AMULETS, ARMOR_SETS, SKILLCAPES, TOOLS } from './catalog';

function toSvgDataUrl(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}

function wrapSvg(inner: string, viewBox = '0 0 64 64'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="64" height="64">${inner}</svg>`;
}

function renderGodEmblemSvg(
  trim: ArmorTrim,
  cx: number,
  cy: number,
  scale = 1,
): string {
  const spec = ARMOR_SETS[trim];
  if (spec.emblem === 'saradomin') {
    return `<g transform="translate(${cx},${cy}) scale(${scale})">
      <polygon points="0,-11 3,-3 11,0 3,3 0,11 -3,3 -11,0 -3,-3" fill="${spec.emblemPrimaryColor}" stroke="#713f12" stroke-width="1"/>
      <circle cx="0" cy="0" r="2.2" fill="${spec.emblemSecondaryColor}"/>
    </g>`;
  }
  if (spec.emblem === 'zamorak') {
    return `<g transform="translate(${cx},${cy}) scale(${scale})">
      <path d="M-7,-8 L-3,8 M0,-10 L0,9 M7,-8 L3,8" stroke="${spec.emblemPrimaryColor}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M-8,1 L8,1" stroke="${spec.emblemSecondaryColor}" stroke-width="2.2" stroke-linecap="round"/>
    </g>`;
  }
  if (spec.emblem === 'guthix') {
    return `<g transform="translate(${cx},${cy}) scale(${scale})">
      <circle cx="0" cy="0" r="7.5" fill="none" stroke="${spec.emblemPrimaryColor}" stroke-width="2.6"/>
      <path d="M-3,8 C-1,2 1,-2 3,-8" stroke="${spec.emblemSecondaryColor}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="2.4" fill="${spec.emblemPrimaryColor}"/>
    </g>`;
  }
  if (spec.emblem === 'dragon') {
    return `<g transform="translate(${cx},${cy}) scale(${scale})">
      <path d="M-8,-3 L0,5 L8,-3" fill="none" stroke="${spec.emblemPrimaryColor}" stroke-width="2.6" stroke-linejoin="round"/>
      <polygon points="0,-6 3,0 0,6 -3,0" fill="${spec.emblemSecondaryColor}"/>
    </g>`;
  }
  if (spec.emblem === 'terran' || spec.emblem === 'dominion') {
    return `<g transform="translate(${cx},${cy}) scale(${scale})">
      <path d="M-9,-3 L0,2 L9,-3" fill="none" stroke="${spec.emblemSecondaryColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <polygon points="0,-5 4,0 0,5 -4,0" fill="${spec.emblemPrimaryColor}"/>
    </g>`;
  }
  return '';
}

export function getArmorIconDataUrl(trim: ArmorTrim): string {
  if (trim === 'none') {
    return toSvgDataUrl(
      wrapSvg(`
        <path d="M22,18 L32,14 L42,18 L48,28 L42,32 L39,26 L39,50 L25,50 L25,26 L22,32 L16,28 Z" fill="#8f7d63" stroke="#4a3a26" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="25" y="39" width="14" height="4" fill="#5c4b37"/>
      `),
    );
  }
  const spec = ARMOR_SETS[trim];
  const border = spec.trimColor ?? spec.secondaryColor;
  const horns = spec.hasHorns
    ? `<path d="M18,16 Q10,8 14,3 Q18,8 22,12 Z" fill="#fef3c7" stroke="#78350f" stroke-width="1"/>
       <path d="M46,16 Q54,8 50,3 Q46,8 42,12 Z" fill="#fef3c7" stroke="#78350f" stroke-width="1"/>`
    : `<path d="M29,5 L35,5 L37,13 L27,13 Z" fill="${spec.plumeColor}" stroke="#1e293b" stroke-width="1"/>`;

  const spikes = spec.hasShieldSpikes
    ? `<circle cx="24" cy="39" r="2" fill="#fef3c7"/>
       <circle cx="40" cy="39" r="2" fill="#fef3c7"/>
       <circle cx="32" cy="53" r="2" fill="#fef3c7"/>`
    : '';

  const svg = wrapSvg(`
    <!-- OSRS Full Helm Silhouette -->
    ${horns}
    <path d="M21,14 Q32,7 43,14 L44,27 L32,31 L20,27 Z" fill="${spec.primaryColor}" stroke="${border}" stroke-width="2.4" stroke-linejoin="round"/>
    <rect x="23" y="19" width="18" height="3.5" rx="1" fill="#0f172a"/>
    <rect x="30.5" y="16" width="3" height="12" fill="${border}"/>
    <!-- OSRS Kiteshield Silhouette -->
    <path d="M18,33 L32,30 L46,33 L44,47 L32,59 L20,47 Z" fill="${spec.primaryColor}" stroke="${border}" stroke-width="2.8" stroke-linejoin="round"/>
    ${renderGodEmblemSvg(trim, 32, 43, 0.85)}
    ${spikes}
  `);
  return toSvgDataUrl(svg);
}

export function getAmuletIconDataUrl(amulet: AmuletId): string {
  if (amulet === 'none') {
    return toSvgDataUrl(
      wrapSvg(`
        <circle cx="32" cy="32" r="20" fill="none" stroke="#64748b" stroke-width="2.5" stroke-dasharray="5 4"/>
        <line x1="20" y1="44" x2="44" y2="20" stroke="#64748b" stroke-width="2.5" stroke-linecap="round"/>
      `),
    );
  }

  const spec = AMULETS[amulet];
  const fangs = spec.hasFangs
    ? `<polygon points="22,42 26,53 29,44" fill="${spec.bezelColor}" stroke="#78350f" stroke-width="1"/>
       <polygon points="42,42 38,53 35,44" fill="${spec.bezelColor}" stroke="#78350f" stroke-width="1"/>`
    : '';

  const svg = wrapSvg(`
    <path d="M18,12 Q32,4 46,12 Q52,24 38,38 L32,42 L26,38 Q12,24 18,12 Z" fill="none" stroke="${spec.cordColor}" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="32,33 43,43 32,57 21,43" fill="${spec.bezelColor}" stroke="#1c1917" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="32,37 39,43 32,53 25,43" fill="${spec.gemColor}"/>
    <polygon points="32,38 36,43 32,45 28,43" fill="#ffffff" fill-opacity="0.38"/>
    ${fangs}
  `);
  return toSvgDataUrl(svg);
}

function renderCapeCrestSvg(cape: SkillcapeId): string {
  const spec = SKILLCAPES[cape];
  switch (cape) {
    case 'woodcutting_cape':
      return `<rect x="30" y="37" width="4" height="9" fill="${spec.crestColor}"/>
              <polygon points="32,24 23,38 41,38" fill="${spec.crestSecondaryColor}" stroke="#14532d" stroke-width="1.2"/>`;
    case 'fishing_cape':
      return `<ellipse cx="34" cy="35" rx="8" ry="4.5" fill="${spec.crestColor}"/>
              <polygon points="26,35 20,30 20,40" fill="${spec.crestSecondaryColor}"/>`;
    case 'cooking_cape':
      return `<path d="M25,33 L39,33 L37,43 L27,43 Z" fill="${spec.crestColor}" stroke="#1e293b" stroke-width="1"/>
              <rect x="23" y="30" width="18" height="3" rx="1" fill="${spec.crestSecondaryColor}"/>`;
    case 'firemaking_cape':
      return `<path d="M32,23 Q40,33 36,43 Q32,46 28,43 Q24,33 32,23 Z" fill="${spec.crestSecondaryColor}"/>
              <path d="M32,29 Q36,35 34,42 Q32,44 30,42 Q28,35 32,29 Z" fill="${spec.crestColor}"/>`;
    case 'mining_cape':
      return `<line x1="25" y1="43" x2="37" y2="29" stroke="${spec.crestSecondaryColor}" stroke-width="2.5" stroke-linecap="round"/>
              <path d="M29,26 Q36,27 41,34" fill="none" stroke="${spec.crestColor}" stroke-width="3" stroke-linecap="round"/>`;
    case 'obsidian_cape':
      return `<polygon points="32,24 38,35 32,46 26,35" fill="${spec.crestColor}" stroke="${spec.trimColor}" stroke-width="1.2"/>`;
    case 'max_cape':
      return `<polygon points="32,21 35,31 45,34 35,37 32,47 29,37 19,34 29,31" fill="${spec.trimColor}" stroke="${spec.crestColor}" stroke-width="1.2"/>`;
    default:
      return '';
  }
}

export function getSkillcapeIconDataUrl(cape: SkillcapeId): string {
  if (cape === 'none') {
    return toSvgDataUrl(
      wrapSvg(`
        <circle cx="32" cy="32" r="20" fill="none" stroke="#64748b" stroke-width="2.5" stroke-dasharray="5 4"/>
        <line x1="20" y1="44" x2="44" y2="20" stroke="#64748b" stroke-width="2.5" stroke-linecap="round"/>
      `),
    );
  }

  const spec = SKILLCAPES[cape];
  if (cape === 'fire_cape') {
    const svg = wrapSvg(`
      <defs>
        <linearGradient id="lavaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="35%" stop-color="#f97316"/>
          <stop offset="70%" stop-color="#dc2626"/>
          <stop offset="100%" stop-color="#facc15"/>
        </linearGradient>
      </defs>
      <path d="M18,12 L46,12 L54,56 L10,56 Z" fill="url(#lavaGrad)" stroke="#7c2d12" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M17,24 Q25,20 32,25 Q39,30 47,24" fill="none" stroke="#fef08a" stroke-width="3" stroke-linecap="round"/>
      <path d="M14,38 Q24,33 33,39 Q42,44 50,38" fill="none" stroke="#fef08a" stroke-width="3" stroke-linecap="round"/>
      <rect x="13" y="9" width="12" height="7" rx="2" fill="#facc15" stroke="#7c2d12" stroke-width="1.5"/>
      <rect x="39" y="9" width="12" height="7" rx="2" fill="#facc15" stroke="#7c2d12" stroke-width="1.5"/>
    `);
    return toSvgDataUrl(svg);
  }

  const svg = wrapSvg(`
    <!-- Flared OSRS Skillcape -->
    <path d="M18,13 L46,13 L53,56 L11,56 Z" fill="${spec.primaryColor}" stroke="#1c1917" stroke-width="2" stroke-linejoin="round"/>
    <!-- Trimmed Side Stripes & Hem -->
    <path d="M18,13 L23,13 L18,56 L11,56 Z" fill="${spec.trimColor}"/>
    <path d="M41,13 L46,13 L53,56 L46,56 Z" fill="${spec.trimColor}"/>
    <rect x="12" y="51" width="40" height="5" fill="${spec.trimColor}"/>
    <!-- Shoulder Pads -->
    <rect x="13" y="9" width="12" height="7" rx="2" fill="${spec.trimColor}" stroke="#1c1917" stroke-width="1.4"/>
    <rect x="39" y="9" width="12" height="7" rx="2" fill="${spec.trimColor}" stroke="#1c1917" stroke-width="1.4"/>
    <!-- Skill Crest -->
    ${renderCapeCrestSvg(cape)}
  `);
  return toSvgDataUrl(svg);
}

export function getToolIconDataUrl(tool: ToolId): string {
  if (tool === 'none') {
    return toSvgDataUrl(
      wrapSvg(`
        <circle cx="32" cy="32" r="20" fill="none" stroke="#64748b" stroke-width="2.5" stroke-dasharray="5 4"/>
      `),
    );
  }

  const spec = TOOLS[tool];
  switch (tool) {
    case 'bronze_axe':
    case 'iron_axe':
    case 'steel_axe':
    case 'mithril_axe':
    case 'adamant_axe':
    case 'rune_axe':
    case 'dragon_axe': {
      const spike =
        tool === 'dragon_axe'
          ? `<polygon points="34,19 24,13 30,24" fill="${spec.primaryColor}" stroke="#1c1917" stroke-width="1.4"/>`
          : '';
      return toSvgDataUrl(
        wrapSvg(`
          <line x1="16" y1="52" x2="42" y2="14" stroke="${spec.handleColor}" stroke-width="5.5" stroke-linecap="round"/>
          ${spike}
          <path d="M36,14 Q52,14 54,28 Q47,36 33,28 Z" fill="${spec.primaryColor}" stroke="${spec.accentColor}" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="16" cy="52" r="3.5" fill="${spec.accentColor}"/>
        `),
      );
    }

    case 'bronze_pickaxe':
    case 'iron_pickaxe':
    case 'steel_pickaxe':
    case 'mithril_pickaxe':
    case 'adamant_pickaxe':
    case 'rune_pickaxe':
    case 'dragon_pickaxe':
      return toSvgDataUrl(
        wrapSvg(`
          <line x1="16" y1="52" x2="43" y2="21" stroke="${spec.handleColor}" stroke-width="5" stroke-linecap="round"/>
          <path d="M22,14 Q39,12 52,32 L46,35 Q36,20 22,20 Z" fill="${spec.primaryColor}" stroke="${spec.accentColor}" stroke-width="1.8" stroke-linejoin="round"/>
          <rect x="37" y="17" width="8" height="8" transform="rotate(42 41 21)" fill="${spec.accentColor}"/>
        `),
      );

    case 'terran_cutter':
      return toSvgDataUrl(
        wrapSvg(`
          <rect x="14" y="28" width="16" height="22" rx="3" fill="${spec.handleColor}" stroke="#0f172a" stroke-width="2"/>
          <rect x="20" y="18" width="24" height="22" rx="4" fill="${spec.primaryColor}" stroke="#713f12" stroke-width="2"/>
          <rect x="42" y="21" width="10" height="4" fill="${spec.handleColor}"/>
          <rect x="42" y="33" width="10" height="4" fill="${spec.handleColor}"/>
          <polygon points="48,29 56,22 54,29 58,36 48,31" fill="${spec.accentColor}"/>
        `),
      );

    case 'small_net':
      return toSvgDataUrl(
        wrapSvg(`
          <line x1="16" y1="52" x2="34" y2="28" stroke="${spec.handleColor}" stroke-width="4.5" stroke-linecap="round"/>
          <ellipse cx="42" cy="24" rx="12" ry="9" fill="none" stroke="${spec.handleColor}" stroke-width="3"/>
          <path d="M31,24 Q42,42 53,24" fill="${spec.primaryColor}" fill-opacity="0.7" stroke="${spec.accentColor}" stroke-width="1.5"/>
        `),
      );

    case 'fly_fishing_rod':
    case 'fishing_rod':
      return toSvgDataUrl(
        wrapSvg(`
          <line x1="14" y1="52" x2="48" y2="12" stroke="${spec.primaryColor}" stroke-width="4" stroke-linecap="round"/>
          <line x1="48" y1="12" x2="48" y2="42" stroke="${spec.accentColor}" stroke-width="1.6"/>
          <circle cx="48" cy="44" r="3" fill="#facc15"/>
        `),
      );

    case 'harpoon':
    case 'dragon_harpoon':
      return toSvgDataUrl(
        wrapSvg(`
          <line x1="12" y1="54" x2="46" y2="18" stroke="${spec.handleColor}" stroke-width="4.5" stroke-linecap="round"/>
          <polygon points="54,10 47,26 42,21 38,17" fill="${spec.primaryColor}" stroke="#334155" stroke-width="1.6" stroke-linejoin="round"/>
          <line x1="42" y1="21" x2="34" y2="22" stroke="${spec.primaryColor}" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="45" y1="24" x2="44" y2="32" stroke="${spec.primaryColor}" stroke-width="2.6" stroke-linecap="round"/>
        `),
      );

    case 'gas_siphon':
    case 'zerg_drone_talons':
    case 'protoss_probe_beam':
      return toSvgDataUrl(
        wrapSvg(`
          <rect x="14" y="24" width="24" height="16" rx="4" fill="${spec.handleColor}" stroke="#0f172a" stroke-width="2"/>
          <rect x="34" y="27" width="12" height="10" rx="2" fill="${spec.primaryColor}" stroke="#0f172a" stroke-width="1.6"/>
          <line x1="46" y1="32" x2="58" y2="32" stroke="${spec.accentColor}" stroke-width="4" stroke-linecap="round"/>
          <circle cx="26" cy="32" r="4" fill="${spec.accentColor}"/>
        `),
      );

    case 'lobster_pot':
      return toSvgDataUrl(
        wrapSvg(`
          <path d="M20,22 Q32,10 44,22" fill="none" stroke="${spec.handleColor}" stroke-width="3.5"/>
          <rect x="14" y="22" width="36" height="28" rx="6" fill="${spec.primaryColor}" stroke="${spec.handleColor}" stroke-width="2.6"/>
          <line x1="23" y1="22" x2="23" y2="50" stroke="${spec.handleColor}" stroke-width="2.2"/>
          <line x1="32" y1="22" x2="32" y2="50" stroke="${spec.handleColor}" stroke-width="2.2"/>
          <line x1="41" y1="22" x2="41" y2="50" stroke="${spec.handleColor}" stroke-width="2.2"/>
          <ellipse cx="32" cy="24" rx="8" ry="3.5" fill="${spec.accentColor}"/>
        `),
      );

    case 'tinderbox':
      return toSvgDataUrl(
        wrapSvg(`
          <rect x="14" y="24" width="36" height="24" rx="4" fill="${spec.primaryColor}" stroke="#451a03" stroke-width="2.4"/>
          <rect x="14" y="22" width="36" height="7" rx="2" fill="${spec.handleColor}" stroke="#451a03" stroke-width="1.6"/>
          <polygon points="32,11 36,20 44,18 37,24 41,31 32,26 23,31 27,24 20,18 28,20" fill="${spec.accentColor}" stroke="#b45309" stroke-width="1.2"/>
        `),
      );
  }
}

function renderLogsSvg(bark: string, ring: string, glow?: string): string {
  const glowEl = glow
    ? `<circle cx="28" cy="24" r="3" fill="${glow}" opacity="0.8"/><circle cx="40" cy="34" r="2.4" fill="${glow}" opacity="0.8"/>`
    : '';
  return `
    <g stroke="#24160b" stroke-width="1.5" stroke-linejoin="round">
      <path d="M18,36 L40,26 L44,33 L22,43 Z" fill="${bark}"/>
      <ellipse cx="20" cy="39.5" rx="3.2" ry="4.2" fill="${ring}"/>
      <path d="M22,29 L44,19 L48,26 L26,36 Z" fill="${bark}"/>
      <ellipse cx="24" cy="32.5" rx="3.2" ry="4.2" fill="${ring}"/>
      <path d="M25,41 L46,32 L49,38 L28,47 Z" fill="${bark}"/>
      <ellipse cx="26.5" cy="44" rx="2.8" ry="3.6" fill="${ring}"/>
    </g>${glowEl}`;
}

function renderOreSvg(rock: string, v1: string, v2: string): string {
  return `
    <polygon points="18,42 16,28 28,18 44,21 49,35 41,46 25,47" fill="${rock}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="21,29 28,22 36,27 29,34" fill="${v1}" stroke="#0f172a" stroke-width="1"/>
    <polygon points="36,31 44,29 45,38 37,41" fill="${v2}" stroke="#0f172a" stroke-width="1"/>
    <polygon points="23,39 30,36 32,43 24,44" fill="${v1}" stroke="#0f172a" stroke-width="0.9"/>`;
}

function renderFishSvg(body: string, fin: string, outline = '#1e293b'): string {
  return `
    <g stroke="${outline}" stroke-width="1.5" stroke-linejoin="round">
      <ellipse cx="34" cy="33" rx="13" ry="7.5" transform="rotate(-18 34 33)" fill="${body}"/>
      <polygon points="22,37 14,34 15,45" fill="${fin}"/>
      <circle cx="42" cy="30" r="1.5" fill="#0f172a"/>
    </g>`;
}

function renderResourceIllustrationSvg(itemId: ResourceItemId): string {
  switch (itemId) {
    case 'logs':
      return renderLogsSvg('#8f6236', '#e0be8a');
    case 'oak_logs':
      return renderLogsSvg('#6f4e2a', '#d0a76d');
    case 'willow_logs':
      return renderLogsSvg('#58654b', '#c9d1a6');
    case 'maple_logs':
      return renderLogsSvg('#9a3412', '#fb923c');
    case 'yew_logs':
      return renderLogsSvg('#4a3420', '#c29b61');
    case 'magic_logs':
      return renderLogsSvg('#312e81', '#67e8f9', '#38bdf8');
    case 'redwood_logs':
      return renderLogsSvg('#7f1d1d', '#fbbf24', '#f59e0b');
    case 'copper_ore':
      return renderOreSvg('#6b7280', '#d97706', '#b45309');
    case 'tin_ore':
      return renderOreSvg('#64748b', '#cbd5e1', '#94a3b8');
    case 'iron_ore':
      return renderOreSvg('#57534e', '#9a3412', '#7c2d12');
    case 'coal_ore':
      return renderOreSvg('#1f2937', '#374151', '#111827');
    case 'gold_ore':
      return renderOreSvg('#57534e', '#facc15', '#eab308');
    case 'mithril_ore':
      return renderOreSvg('#334155', '#4f46e5', '#6366f1');
    case 'adamantite_ore':
      return renderOreSvg('#334155', '#15803d', '#22c55e');
    case 'runite_ore':
      return renderOreSvg('#334155', '#2dd4bf', '#38bdf8');
    case 'blue_mineral_shard':
      return renderOreSvg('#0369a1', '#38bdf8', '#7dd3fc');
    case 'vespene_canister':
      return renderOreSvg('#065f46', '#10b981', '#34d399');
    case 'rich_mineral_shard':
      return renderOreSvg('#92400e', '#f59e0b', '#fbbf24');
    case 'terrazine_canister':
      return renderOreSvg('#581c87', '#a855f7', '#d8b4fe');
    case 'khaydarin_crystal':
      return renderOreSvg('#155e75', '#22d3ee', '#facc15');
    case 'rich_mineral_ore':
      return renderOreSvg('#44403c', '#facc15', '#fb923c');
    case 'raw_shrimps':
      return renderFishSvg('#94a3b8', '#64748b');
    case 'shrimps':
      return renderFishSvg('#fb7185', '#f97316', '#7c2d12');
    case 'raw_trout':
      return renderFishSvg('#7dd3fc', '#0284c7');
    case 'trout':
      return renderFishSvg('#f59e0b', '#b45309', '#451a03');
    case 'raw_lobster':
      return renderFishSvg('#6b7280', '#4b5563');
    case 'lobster':
      return renderFishSvg('#ea580c', '#dc2626', '#450a0a');
    case 'raw_swordfish':
      return renderFishSvg('#60a5fa', '#3b82f6');
    case 'swordfish':
      return renderFishSvg('#d97706', '#b45309', '#451a03');
    case 'raw_shark':
      return renderFishSvg('#475569', '#1e293b');
    case 'shark':
      return renderFishSvg('#b45309', '#78350f', '#291506');
    case 'raw_anglerfish':
      return renderFishSvg('#06b6d4', '#facc15', '#0e7490');
    case 'anglerfish':
      return renderFishSvg('#eab308', '#38bdf8', '#713f12');
  }
}

/**
 * Generates an authentic OSRS Bank Note ("Noted") SVG data URL for any of the 6 resources:
 * cream/tan parchment slip with notched corners, subtle horizontal ledger lines, and the crisp item illustration centered.
 */
export function getNotedItemIconDataUrl(itemId: ResourceItemId): string {
  const svg = wrapSvg(`
    <!-- OSRS Bank Note Parchment Slip -->
    <path d="M10,12 L14,8 L50,8 L54,12 L54,52 L50,56 L14,56 L10,52 Z"
          fill="#e8d5a3" stroke="#7c633c" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M13,14 L16,11 L48,11 L51,14 L51,50 L48,53 L16,53 L13,50 Z"
          fill="#f3e5be" stroke="#c4a972" stroke-width="1.2"/>
    <!-- Subtle parchment ledger lines -->
    <line x1="16" y1="18" x2="48" y2="18" stroke="#d6be82" stroke-width="1.1"/>
    <line x1="16" y1="47" x2="48" y2="47" stroke="#d6be82" stroke-width="1.1"/>
    <!-- Centered OSRS Resource Illustration -->
    <g transform="translate(0, 1) scale(0.96)" style="transform-origin: 32px 32px;">
      ${renderResourceIllustrationSvg(itemId)}
    </g>
  `);
  return toSvgDataUrl(svg);
}

export function getResourceIconDataUrl(itemId: ResourceItemId, noted = true): string {
  if (noted) {
    return getNotedItemIconDataUrl(itemId);
  }
  return toSvgDataUrl(wrapSvg(renderResourceIllustrationSvg(itemId)));
}

export function getSkillIconDataUrl(skill: SkillId): string {
  switch (skill) {
    case 'woodcutting':
      return toSvgDataUrl(
        wrapSvg(`
          <rect x="28" y="38" width="8" height="18" fill="#78350f" stroke="#291d12" stroke-width="2"/>
          <polygon points="32,8 12,42 52,42" fill="#15803d" stroke="#14532d" stroke-width="2.4" stroke-linejoin="round"/>
        `),
      );
    case 'fishing':
      return toSvgDataUrl(
        wrapSvg(`
          <ellipse cx="36" cy="32" rx="18" ry="11" fill="#38bdf8" stroke="#0c4a6e" stroke-width="2.4"/>
          <polygon points="18,32 8,21 8,43" fill="#0284c7" stroke="#0c4a6e" stroke-width="2"/>
          <circle cx="45" cy="29" r="2.2" fill="#0f172a"/>
        `),
      );
    case 'cooking':
      return toSvgDataUrl(
        wrapSvg(`
          <path d="M16,26 L48,26 L44,50 L20,50 Z" fill="#475569" stroke="#0f172a" stroke-width="2.4" stroke-linejoin="round"/>
          <rect x="13" y="21" width="38" height="6" rx="2" fill="#94a3b8" stroke="#0f172a" stroke-width="2"/>
          <path d="M24,17 Q26,10 24,8 M32,16 Q34,9 32,7 M40,17 Q42,10 40,8" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round"/>
        `),
      );
    case 'firemaking':
      return toSvgDataUrl(
        wrapSvg(`
          <path d="M32,8 Q50,28 44,48 Q32,56 20,48 Q14,28 32,8 Z" fill="#ea580c" stroke="#7c2d12" stroke-width="2.4"/>
          <path d="M32,22 Q41,34 37,47 Q32,51 27,47 Q23,34 32,22 Z" fill="#facc15"/>
        `),
      );
    case 'mining':
      return toSvgDataUrl(
        wrapSvg(`
          <line x1="15" y1="52" x2="43" y2="22" stroke="#784824" stroke-width="6" stroke-linecap="round"/>
          <path d="M18,14 Q38,10 53,33 L46,37 Q35,19 19,21 Z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="2.2" stroke-linejoin="round"/>
        `),
      );
  }
}
