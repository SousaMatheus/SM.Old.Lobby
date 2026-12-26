import type { WorldInteractableNode } from '../types/contracts';

export interface MinimapOptions {
  container: HTMLElement;
  onCompassClick: () => void;
  onToggleAudioMute?: () => void;
}

export interface MinimapRenderData {
  playerX: number;
  playerZ: number;
  cameraYaw: number;
  nodes: readonly WorldInteractableNode[];
  remotePlayers: ReadonlyArray<{ x: number; z: number }>;
  activeSkillLabel: string;
  isMuted: boolean;
}

/**
 * Classic circular retro MMORPG minimap with rotating compass & status orbs:
 * - Top-right circular radar showing Oakbridge Castle, River Oak, Yew trees,
 *   Runite rocks, Fishing spots, Campfires/Range, Cindermaw lair, and players
 * - Rotating N compass button (click snaps camera North)
 * - Side orbs: Combat Lv 3, AFK status indicator, quick audio toggle
 */
export class MinimapWidget {
  private readonly container: HTMLElement;
  private readonly onCompassClick: () => void;
  private readonly onToggleAudioMute?: () => void;

  private rootEl: HTMLDivElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private compassNeedleEl: HTMLElement | null = null;
  private afkOrbEl: HTMLElement | null = null;
  private muteOrbEl: HTMLButtonElement | null = null;

  public constructor(options: MinimapOptions) {
    this.container = options.container;
    this.onCompassClick = options.onCompassClick;
    this.onToggleAudioMute = options.onToggleAudioMute;
    this.mount();
  }

  private mount(): void {
    const root = document.createElement('div');
    root.className = 'osrs-minimap-wrap';
    root.innerHTML = `
      <div class="osrs-minimap-orbs">
        <div class="osrs-orb" title="Combat Level 3">
          <span class="osrs-orb-val">3</span>
          <span class="osrs-orb-label">CMB</span>
        </div>
        <div class="osrs-orb osrs-orb-afk" data-minimap-afk title="AFK Skilling Status">
          <span class="osrs-orb-val">Idle</span>
          <span class="osrs-orb-label">AFK</span>
        </div>
        <button type="button" class="osrs-orb osrs-orb-btn" data-minimap-mute title="Toggle Sound">
          <span class="osrs-orb-val">🔊</span>
          <span class="osrs-orb-label">SFX</span>
        </button>
      </div>
      <div class="osrs-minimap-frame">
        <canvas class="osrs-minimap-canvas" width="144" height="144" aria-label="Oakbridge Minimap"></canvas>
        <button type="button" class="osrs-compass-btn" data-minimap-compass title="Click to face North">
          <span class="osrs-compass-needle">N</span>
        </button>
      </div>
    `;

    this.container.appendChild(root);
    this.rootEl = root;
    this.canvasEl = root.querySelector('.osrs-minimap-canvas');
    this.ctx = this.canvasEl ? this.canvasEl.getContext('2d') : null;
    this.compassNeedleEl = root.querySelector('.osrs-compass-needle');
    this.afkOrbEl = root.querySelector('[data-minimap-afk] .osrs-orb-val');
    this.muteOrbEl = root.querySelector('[data-minimap-mute]');

    const compassBtn = root.querySelector<HTMLButtonElement>('[data-minimap-compass]');
    compassBtn?.addEventListener('click', () => {
      this.onCompassClick();
    });

    this.muteOrbEl?.addEventListener('click', () => {
      this.onToggleAudioMute?.();
    });
  }

  public update(data: MinimapRenderData): void {
    if (this.compassNeedleEl) {
      const deg = (data.cameraYaw * 180) / Math.PI;
      this.compassNeedleEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }

    if (this.afkOrbEl) {
      const shortLabel =
        data.activeSkillLabel === 'Idle'
          ? 'Idle'
          : data.activeSkillLabel === 'Walking'
            ? 'Walk'
            : data.activeSkillLabel.slice(0, 4);
      this.afkOrbEl.textContent = shortLabel;
      const orbParent = this.afkOrbEl.parentElement;
      if (orbParent) {
        orbParent.classList.toggle(
          'is-active',
          data.activeSkillLabel !== 'Idle' && data.activeSkillLabel !== 'Walking',
        );
      }
    }

    if (this.muteOrbEl) {
      const val = this.muteOrbEl.querySelector('.osrs-orb-val');
      if (val) {
        val.textContent = data.isMuted ? '🔇' : '🔊';
      }
    }

    if (!this.ctx || !this.canvasEl) return;

    const ctx = this.ctx;
    const size = this.canvasEl.width;
    const cx = size / 2;
    const cy = size / 2;
    const scale = 2.15;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(data.cameraYaw);

    const toLocal = (wx: number, wz: number): [number, number] => [
      (wx - data.playerX) * scale,
      (wz - data.playerZ) * scale,
    ];

    // Grass base
    ctx.fillStyle = '#4e7c32';
    ctx.fillRect(-size, -size, size * 2, size * 2);

    // River Oak channel (x: 14.5 .. 22.5)
    const [rx1, rz1] = toLocal(14.5, -42);
    ctx.fillStyle = '#256fa1';
    ctx.fillRect(rx1, rz1, 8 * scale, 84 * scale);

    // Castle & Courtyard cobblestone
    const [cx1, cz1] = toLocal(-29, -10.5);
    ctx.fillStyle = '#6f6c66';
    ctx.fillRect(cx1, cz1, 23 * scale, 21 * scale);

    // Central social plaza
    const [px1, pz1] = toLocal(-5.5, -6.5);
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(px1, pz1, 11.4 * scale, 13.6 * scale);

    // Wooden bridge over River Oak
    const [bx1, bz1] = toLocal(13.6, -2.5);
    ctx.fillStyle = '#8f6236';
    ctx.fillRect(bx1, bz1, 9.8 * scale, 5 * scale);

    // Volcanic Embercrag overlook
    const [ex1, ez1] = toLocal(-28, -28);
    ctx.fillStyle = '#3b2b2b';
    ctx.fillRect(ex1, ez1, 16 * scale, 13 * scale);

    // Interactable world nodes
    for (const node of data.nodes) {
      const [nx, nz] = toLocal(node.position.x, node.position.z);
      if (Math.hypot(nx, nz) > cx + 8) continue;

      let color = '#e2e8f0';
      let radius = 2.6;
      switch (node.kind) {
        case 'normal_tree':
        case 'oak_tree':
        case 'willow_tree':
        case 'yew_tree':
        case 'magic_tree':
        case 'redwood_tree':
          color =
            node.kind === 'magic_tree'
              ? '#38bdf8'
              : node.kind === 'redwood_tree'
                ? '#dc2626'
                : '#22c55e';
          radius = 3.2;
          break;
        case 'copper_rock':
        case 'iron_rock':
        case 'coal_rock':
        case 'mithril_rock':
        case 'adamantite_rock':
        case 'runite_rock':
        case 'rich_mineral_rock':
          color =
            node.kind === 'rich_mineral_rock'
              ? '#facc15'
              : node.kind === 'runite_rock'
                ? '#22d3ee'
                : node.kind === 'adamantite_rock'
                  ? '#16a34a'
                  : node.kind === 'mithril_rock'
                    ? '#6366f1'
                    : node.kind === 'copper_rock'
                      ? '#d97706'
                      : '#94a3b8';
          radius = 3.0;
          break;
        case 'fishing_spot_net':
        case 'fishing_spot_fly':
        case 'fishing_spot_cage':
        case 'fishing_spot_harpoon':
        case 'fishing_spot_shark':
        case 'fishing_spot_angler':
          color = node.kind === 'fishing_spot_angler' ? '#22d3ee' : '#60a5fa';
          radius = 2.8;
          break;
        case 'merchant_npc':
          color = '#fbbf24';
          radius = 4.2;
          break;
        case 'cooking_range':
        case 'campfire':
          color = '#f97316';
          radius = 3.0;
          break;
        case 'verdant_dragon':
          color = '#ef4444';
          radius = 4.2;
          break;
        case 'radio_booth':
          color = '#facc15';
          radius = 3.0;
          break;
        case 'scenic_landmark':
          color = '#38bdf8';
          radius = 3.0;
          break;
        default:
          color = '#cbd5e1';
          radius = 2.0;
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(nx, nz, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Remote players (yellow dots)
    ctx.fillStyle = '#ffff00';
    for (const rp of data.remotePlayers) {
      const [rx, rz] = toLocal(rp.x, rp.z);
      ctx.beginPath();
      ctx.arc(rx, rz, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local player (white center dot with dark border)
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  public destroy(): void {
    if (this.rootEl && this.rootEl.parentElement) {
      this.rootEl.parentElement.removeChild(this.rootEl);
    }
    this.rootEl = null;
    this.canvasEl = null;
    this.ctx = null;
  }
}
