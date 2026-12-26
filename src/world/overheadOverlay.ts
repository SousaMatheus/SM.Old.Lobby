import * as THREE from 'three';
import { EMOTE_LIST, type EmoteId, type PlayerActionType } from '../types/contracts';

const EMOTE_EMOJI_MAP: Record<EmoteId, string> = Object.fromEntries(
  EMOTE_LIST.map((item) => [item.id, item.emoji]),
) as Record<EmoteId, string>;

export interface OverheadPlayerData {
  id: string;
  username: string;
  combatLevel: 3;
  position: { x: number; y: number; z: number };
  activeActionType: PlayerActionType;
  statusText?: string;
}

interface OverheadEntry {
  data: OverheadPlayerData;
  rootEl: HTMLDivElement;
  emoteEl: HTMLDivElement;
  chatEl: HTMLDivElement;
  skillBadgeEl: HTMLDivElement;
  nameEl: HTMLDivElement;
  statusEl: HTMLDivElement;
  chatExpiresAt: number;
  emoteExpiresAt: number;
}

const ACTION_BADGE_LABELS: Partial<Record<PlayerActionType, string>> = {
  woodcutting: 'Woodcutting',
  mining: 'Mining',
  fishing: 'Fishing',
  firemaking: 'Firemaking',
  cooking: 'Cooking',
  sitting: 'Chilling',
};

/**
 * Crisp high-DPI DOM overlay projecting OSRS overhead nametags (`Username (level-3)`),
 * optional status pill, bright-yellow OSRS overhead chat messages (`#ffff00`),
 * floating active-skill badges, and rising multiplayer emote badges.
 */
export class OverheadOverlayManager {
  private readonly layerEl: HTMLDivElement;
  private readonly entries = new Map<string, OverheadEntry>();
  private readonly projected = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.layerEl = document.createElement('div');
    this.layerEl.className = 'osrs-overhead-layer';
    this.layerEl.style.position = 'absolute';
    this.layerEl.style.inset = '0';
    this.layerEl.style.pointerEvents = 'none';
    this.layerEl.style.overflow = 'hidden';
    this.layerEl.style.zIndex = '5';
    container.appendChild(this.layerEl);
  }

  upsertPlayer(data: OverheadPlayerData): void {
    let entry = this.entries.get(data.id);
    if (!entry) {
      const rootEl = document.createElement('div');
      rootEl.className = 'osrs-overhead-anchor';
      rootEl.style.position = 'absolute';
      rootEl.style.left = '0';
      rootEl.style.top = '0';
      rootEl.style.transform = 'translate(-50%, -100%)';
      rootEl.style.display = 'flex';
      rootEl.style.flexDirection = 'column';
      rootEl.style.alignItems = 'center';
      rootEl.style.gap = '2px';
      rootEl.style.whiteSpace = 'nowrap';
      rootEl.style.userSelect = 'none';
      rootEl.style.fontFamily = "'Trebuchet MS', 'Segoe UI', sans-serif";

      const emoteEl = document.createElement('div');
      emoteEl.className = 'osrs-overhead-emote';
      emoteEl.style.display = 'none';

      const chatEl = document.createElement('div');
      chatEl.className = 'osrs-overhead-chat';
      chatEl.style.color = '#ffff00';
      chatEl.style.fontWeight = '700';
      chatEl.style.fontSize = '13px';
      chatEl.style.textShadow =
        '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 2px 3px rgba(0,0,0,0.85)';
      chatEl.style.maxWidth = '240px';
      chatEl.style.whiteSpace = 'normal';
      chatEl.style.textAlign = 'center';
      chatEl.style.display = 'none';

      const skillBadgeEl = document.createElement('div');
      skillBadgeEl.className = 'osrs-overhead-skill-badge';
      skillBadgeEl.style.fontSize = '10px';
      skillBadgeEl.style.fontWeight = '700';
      skillBadgeEl.style.letterSpacing = '0.03em';
      skillBadgeEl.style.padding = '1px 6px';
      skillBadgeEl.style.borderRadius = '999px';
      skillBadgeEl.style.background = 'rgba(32, 24, 16, 0.78)';
      skillBadgeEl.style.border = '1px solid rgba(212, 175, 55, 0.7)';
      skillBadgeEl.style.color = '#ffd97d';
      skillBadgeEl.style.display = 'none';

      const nameEl = document.createElement('div');
      nameEl.className = 'osrs-overhead-nametag';
      nameEl.style.fontSize = '12px';
      nameEl.style.fontWeight = '700';
      nameEl.style.textShadow =
        '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000';

      const statusEl = document.createElement('div');
      statusEl.className = 'osrs-overhead-status';
      statusEl.style.display = 'none';

      rootEl.append(emoteEl, chatEl, skillBadgeEl, nameEl, statusEl);
      this.layerEl.appendChild(rootEl);

      entry = {
        data,
        rootEl,
        emoteEl,
        chatEl,
        skillBadgeEl,
        nameEl,
        statusEl,
        chatExpiresAt: 0,
        emoteExpiresAt: 0,
      };
      this.entries.set(data.id, entry);
    }

    entry.data = data;

    // Render Username + green (level-3)
    entry.nameEl.textContent = '';
    const userSpan = document.createElement('span');
    userSpan.style.color = '#ffffff';
    userSpan.textContent = `${data.username} `;
    const levelSpan = document.createElement('span');
    levelSpan.style.color = '#00ff00';
    levelSpan.textContent = `(level-${data.combatLevel})`;
    entry.nameEl.append(userSpan, levelSpan);

    // Subtle floating active-skill badge
    const badgeLabel = ACTION_BADGE_LABELS[data.activeActionType];
    if (badgeLabel) {
      entry.skillBadgeEl.textContent = badgeLabel;
      entry.skillBadgeEl.style.display = 'block';
    } else {
      entry.skillBadgeEl.style.display = 'none';
    }

    // Optional player status pill (e.g. Codando, Café, AFK)
    const cleanStatus = data.statusText?.trim();
    if (cleanStatus) {
      entry.statusEl.textContent = cleanStatus;
      entry.statusEl.style.display = 'block';
    } else {
      entry.statusEl.textContent = '';
      entry.statusEl.style.display = 'none';
    }
  }

  showChatMessage(playerId: string, message: string, durationMs = 5500): void {
    const entry = this.entries.get(playerId);
    if (!entry) return;
    entry.chatEl.textContent = message;
    entry.chatEl.style.display = 'block';
    entry.chatExpiresAt = Date.now() + durationMs;
  }

  showEmote(playerId: string, emoteId: EmoteId, durationMs = 2400): void {
    const entry = this.entries.get(playerId);
    if (!entry) return;
    const emoji = EMOTE_EMOJI_MAP[emoteId];
    if (!emoji) return;
    entry.emoteEl.textContent = emoji;
    entry.emoteEl.style.display = 'block';
    entry.emoteEl.classList.remove('is-popping');
    // Force animation restart for repeated emotes
    void entry.emoteEl.offsetWidth;
    entry.emoteEl.classList.add('is-popping');
    entry.emoteExpiresAt = Date.now() + durationMs;
  }

  removePlayer(playerId: string): void {
    const entry = this.entries.get(playerId);
    if (!entry) return;
    entry.rootEl.remove();
    this.entries.delete(playerId);
  }

  update(camera: THREE.Camera, viewportWidth: number, viewportHeight: number): void {
    const now = Date.now();

    for (const entry of this.entries.values()) {
      if (entry.chatExpiresAt > 0 && now >= entry.chatExpiresAt) {
        entry.chatEl.style.display = 'none';
        entry.chatEl.textContent = '';
        entry.chatExpiresAt = 0;
      }
      if (entry.emoteExpiresAt > 0 && now >= entry.emoteExpiresAt) {
        entry.emoteEl.style.display = 'none';
        entry.emoteEl.classList.remove('is-popping');
        entry.emoteEl.textContent = '';
        entry.emoteExpiresAt = 0;
      }

      this.projected.set(
        entry.data.position.x,
        entry.data.position.y + 2.35,
        entry.data.position.z,
      );
      this.projected.project(camera);

      // Hide if behind camera
      if (this.projected.z < -1 || this.projected.z > 1) {
        entry.rootEl.style.display = 'none';
        continue;
      }

      const screenX = (this.projected.x * 0.5 + 0.5) * viewportWidth;
      const screenY = (-this.projected.y * 0.5 + 0.5) * viewportHeight;

      entry.rootEl.style.display = 'flex';
      entry.rootEl.style.left = `${screenX.toFixed(1)}px`;
      entry.rootEl.style.top = `${screenY.toFixed(1)}px`;
    }
  }

  dispose(): void {
    this.entries.clear();
    this.layerEl.remove();
  }
}
