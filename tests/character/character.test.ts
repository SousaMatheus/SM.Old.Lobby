import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type {
  AmuletId,
  ArmorTrim,
  CharacterLoadout,
  ResourceItemId,
  SkillId,
  SkillcapeId,
  ToolId,
} from '../../src/types/contracts';
import {
  DEFAULT_CHARACTER_LOADOUT,
  EQUIPMENT_CATALOG,
  OSRSCharacterAvatar,
  createAmuletMesh,
  createHelmMesh,
  createKiteshieldMesh,
  createPlateskirtMesh,
  createSkillcapeMesh,
  createToolMesh,
  createTorsoArmorMesh,
  getAmuletIconDataUrl,
  getArmorIconDataUrl,
  getNotedItemIconDataUrl,
  getResourceIconDataUrl,
  getSkillIconDataUrl,
  getSkillcapeIconDataUrl,
  getToolIconDataUrl,
  resolveToolForAction,
  type CharacterActionType,
} from '../../src/character';

const ALL_ARMOR_TRIMS: ArmorTrim[] = [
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

const ALL_AMULETS: AmuletId[] = [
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

const ALL_SKILLCAPES: SkillcapeId[] = [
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

const ALL_TOOLS: ToolId[] = [
  'none',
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

const ALL_RESOURCES: ResourceItemId[] = [
  'logs',
  'oak_logs',
  'willow_logs',
  'maple_logs',
  'yew_logs',
  'magic_logs',
  'redwood_logs',
  'copper_ore',
  'tin_ore',
  'iron_ore',
  'coal_ore',
  'gold_ore',
  'mithril_ore',
  'adamantite_ore',
  'runite_ore',
  'blue_mineral_shard',
  'vespene_canister',
  'rich_mineral_shard',
  'terrazine_canister',
  'khaydarin_crystal',
  'rich_mineral_ore',
  'raw_shrimps',
  'raw_trout',
  'raw_lobster',
  'raw_swordfish',
  'raw_shark',
  'raw_anglerfish',
  'shrimps',
  'trout',
  'lobster',
  'swordfish',
  'shark',
  'anglerfish',
];

const ALL_SKILLS: SkillId[] = [
  'woodcutting',
  'fishing',
  'cooking',
  'firemaking',
  'mining',
];

const ALL_ACTIONS: CharacterActionType[] = [
  'idle',
  'walking',
  'sitting',
  'woodcutting',
  'mining',
  'fishing',
  'firemaking',
  'cooking',
];

function decodeSvgDataUrl(dataUrl: string): string {
  const prefix = 'data:image/svg+xml;charset=utf-8,';
  expect(dataUrl.startsWith(prefix)).toBe(true);
  return decodeURIComponent(dataUrl.slice(prefix.length));
}

describe('EQUIPMENT_CATALOG', () => {
  it('registers all armor trims, amulets, capes, tools, and resources', () => {
    expect(EQUIPMENT_CATALOG.armors).toHaveLength(ALL_ARMOR_TRIMS.length);
    expect(EQUIPMENT_CATALOG.amulets).toHaveLength(ALL_AMULETS.length);
    expect(EQUIPMENT_CATALOG.skillcapes).toHaveLength(ALL_SKILLCAPES.length);
    expect(EQUIPMENT_CATALOG.tools).toHaveLength(ALL_TOOLS.length);
    expect(EQUIPMENT_CATALOG.resources).toHaveLength(ALL_RESOURCES.length);

    for (const trim of ALL_ARMOR_TRIMS) {
      expect(EQUIPMENT_CATALOG.armorById[trim].id).toBe(trim);
    }
    for (const amulet of ALL_AMULETS) {
      expect(EQUIPMENT_CATALOG.amuletById[amulet].id).toBe(amulet);
    }
    for (const cape of ALL_SKILLCAPES) {
      expect(EQUIPMENT_CATALOG.skillcapeById[cape].id).toBe(cape);
    }
    for (const tool of ALL_TOOLS) {
      expect(EQUIPMENT_CATALOG.toolById[tool].id).toBe(tool);
    }
    for (const resource of ALL_RESOURCES) {
      expect(EQUIPMENT_CATALOG.resourceById[resource].id).toBe(resource);
    }
  });

  it('resolves the matching skilling tool automatically for each action with starter fallbacks', () => {
    expect(resolveToolForAction('woodcutting', 'tinderbox')).toBe('bronze_axe');
    expect(resolveToolForAction('woodcutting', 'dragon_axe')).toBe('dragon_axe');
    expect(resolveToolForAction('woodcutting', 'terran_cutter')).toBe('terran_cutter');
    expect(resolveToolForAction('mining', 'rune_axe')).toBe('bronze_pickaxe');
    expect(resolveToolForAction('mining', 'dragon_pickaxe')).toBe('dragon_pickaxe');
    expect(resolveToolForAction('mining', 'terran_cutter')).toBe('terran_cutter');
    expect(resolveToolForAction('fishing', 'rune_axe')).toBe('small_net');
    expect(resolveToolForAction('fishing', 'harpoon')).toBe('harpoon');
    expect(resolveToolForAction('firemaking', 'dragon_axe')).toBe('tinderbox');
    expect(resolveToolForAction('cooking', 'dragon_axe')).toBe('none');
    expect(resolveToolForAction('idle', 'dragon_axe')).toBe('dragon_axe');
  });
});

describe('3D Procedural Equipment Builders', () => {
  it('builds flat-shaded non-pixelated meshes for every ArmorTrim including none, God emblems, and Dominion Sovereign', () => {
    for (const trim of ALL_ARMOR_TRIMS) {
      const helm = createHelmMesh(trim);
      const torso = createTorsoArmorMesh(trim);
      const shield = createKiteshieldMesh(trim);

      expect(helm.name).toBe(`helm_${trim}`);
      expect(torso.name).toBe(`platebody_${trim}`);
      expect(shield.name).toBe(`kiteshield_${trim}`);
      expect(torso.children.length).toBeGreaterThan(0);

      if (trim === 'none') {
        expect(shield.children).toHaveLength(0);
        expect(helm.getObjectByName('hair_male')).toBeDefined();
      } else {
        expect(helm.children.length).toBeGreaterThan(3);
        expect(torso.children.length).toBeGreaterThan(4);
        expect(shield.children.length).toBeGreaterThan(1);
      }

      if (
        trim === 'saradomin' ||
        trim === 'zamorak' ||
        trim === 'guthix' ||
        trim === 'dragon' ||
        trim === 'terran_marine' ||
        trim === 'dominion_sovereign'
      ) {
        const expectedEmblemName =
          trim === 'terran_marine'
            ? 'emblem_terran'
            : trim === 'dominion_sovereign'
              ? 'emblem_dominion'
              : `emblem_${trim}`;
        expect(torso.getObjectByName(expectedEmblemName)).toBeDefined();
        expect(shield.getObjectByName(expectedEmblemName)).toBeDefined();
      }
    }
  });

  it('builds 3D meshes for every AmuletId', () => {
    for (const amulet of ALL_AMULETS) {
      const mesh = createAmuletMesh(amulet);
      expect(mesh.name).toBe(`amulet_${amulet}`);
      if (amulet === 'none') {
        expect(mesh.children).toHaveLength(0);
      } else {
        expect(mesh.children.length).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('builds 3D meshes for every SkillcapeId (incl. max_cape) and animates Fire Cape lava', () => {
    for (const cape of ALL_SKILLCAPES) {
      const result = createSkillcapeMesh(cape);
      expect(result.group.name).toBe(`skillcape_${cape}`);
      if (cape === 'none') {
        expect(result.group.children).toHaveLength(0);
      } else {
        expect(result.group.children.length).toBeGreaterThan(3);
      }
      if (cape === 'fire_cape') {
        expect(result.updateLava).toBeTypeOf('function');
        expect(() => result.updateLava?.(1.5)).not.toThrow();
      }
    }
  });

  it('builds 3D meshes for every ToolId', () => {
    for (const tool of ALL_TOOLS) {
      const mesh = createToolMesh(tool);
      expect(mesh.name).toBe(`tool_${tool}`);
      if (tool === 'none') {
        expect(mesh.children).toHaveLength(0);
      } else {
        expect(mesh.children.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('OSRSCharacterAvatar', () => {
  it('instantiates with unarmored default loadout, swaps all gear cleanly, and animates all actions', () => {
    const avatar = new OSRSCharacterAvatar();
    expect(avatar.group).toBeInstanceOf(THREE.Group);
    expect(avatar.getLoadout()).toEqual(DEFAULT_CHARACTER_LOADOUT);
    expect(DEFAULT_CHARACTER_LOADOUT.armorTrim).toBe('none');
    expect(DEFAULT_CHARACTER_LOADOUT.heldTool).toBe('bronze_axe');

    const customLoadout: CharacterLoadout = {
      username: 'Zezima',
      armorTrim: 'saradomin',
      amulet: 'amulet_of_torture',
      cape: 'fire_cape',
      heldTool: 'dragon_pickaxe',
      skinColor: '#d9a477',
    };
    avatar.setLoadout(customLoadout);
    expect(avatar.getLoadout()).toEqual(expect.objectContaining(customLoadout));
    expect(avatar.group.getObjectByName('helm_saradomin')).toBeDefined();
    expect(avatar.group.getObjectByName('platebody_saradomin')).toBeDefined();
    expect(avatar.group.getObjectByName('kiteshield_saradomin')).toBeDefined();
    expect(avatar.group.getObjectByName('amulet_amulet_of_torture')).toBeDefined();
    expect(avatar.group.getObjectByName('skillcape_fire_cape')).toBeDefined();
    expect(avatar.getDisplayedTool()).toBe('dragon_pickaxe');

    for (const action of ALL_ACTIONS) {
      expect(() => avatar.updateAnimation(action, 1.25)).not.toThrow();
    }

    avatar.updateAnimation('woodcutting', 2.0);
    expect(avatar.getDisplayedTool()).toBe('bronze_axe');

    avatar.updateAnimation('mining', 2.5);
    expect(avatar.getDisplayedTool()).toBe('dragon_pickaxe');

    avatar.updateAnimation('fishing', 3.0, 'harpoon');
    expect(avatar.getDisplayedTool()).toBe('harpoon');

    avatar.updateAnimation('firemaking', 3.5);
    expect(avatar.getDisplayedTool()).toBe('tinderbox');

    avatar.updateAnimation('idle', 4.0);
    expect(avatar.getDisplayedTool()).toBe('dragon_pickaxe');

    expect(() => avatar.dispose()).not.toThrow();
  });

  it('builds female hair, Valkyrie/Nova/Dominion helms, sculpted torso, and plateskirts and switches cleanly', () => {
    for (const trim of ALL_ARMOR_TRIMS) {
      const helm = createHelmMesh(trim, 'female', '#eab308');
      const torso = createTorsoArmorMesh(trim, 'female');
      const skirt = createPlateskirtMesh(trim);

      expect(helm.name).toBe(`helm_${trim}`);
      expect(helm.getObjectByName('hair_female')).toBeDefined();
      expect(torso.name).toBe(`platebody_${trim}`);
      expect(skirt.name).toBe(`plateskirt_${trim}`);

      if (trim !== 'none') {
        expect(helm.children.length).toBeGreaterThan(3);
      }

      if (
        trim === 'saradomin' ||
        trim === 'zamorak' ||
        trim === 'guthix' ||
        trim === 'dragon' ||
        trim === 'terran_marine' ||
        trim === 'dominion_sovereign'
      ) {
        const expectedEmblemName =
          trim === 'terran_marine'
            ? 'emblem_terran'
            : trim === 'dominion_sovereign'
              ? 'emblem_dominion'
              : `emblem_${trim}`;
        expect(torso.getObjectByName(expectedEmblemName)).toBeDefined();
      }
    }

    const avatar = new OSRSCharacterAvatar({
      username: 'Freya',
      armorTrim: 'dominion_sovereign',
      amulet: 'amulet_of_fury',
      cape: 'max_cape',
      heldTool: 'terran_cutter',
      bodyType: 'female',
      hairColor: '#b91c1c',
    });
    expect(avatar.group.getObjectByName('plateskirt_dominion_sovereign')).toBeDefined();
    expect(avatar.group.getObjectByName('hair_female')).toBeDefined();
    expect(avatar.group.getObjectByName('left_arm_pivot')?.position.x).toBeCloseTo(
      -0.245,
      3,
    );
    expect(() => avatar.updateAnimation('sitting', 1.0)).not.toThrow();

    avatar.setLoadout({
      ...avatar.getLoadout(),
      bodyType: 'male',
    });
    expect(
      avatar.group.getObjectByName('plateskirt_dominion_sovereign'),
    ).toBeUndefined();
    expect(avatar.group.getObjectByName('hair_female')).toBeUndefined();
    expect(avatar.group.getObjectByName('left_arm_pivot')?.position.x).toBeCloseTo(
      -0.29,
      3,
    );

    avatar.dispose();
  });
});

describe('2D SVG Equipment & Noted Resource Icon Generator', () => {
  it('generates valid distinct SVG data URLs for all armors, amulets, skillcapes, tools, and skills', () => {
    const armorUrls = ALL_ARMOR_TRIMS.map((trim) => getArmorIconDataUrl(trim));
    expect(new Set(armorUrls).size).toBe(ALL_ARMOR_TRIMS.length);
    for (const url of armorUrls) {
      expect(decodeSvgDataUrl(url)).toContain('<svg');
    }

    const amuletUrls = ALL_AMULETS.map((amulet) => getAmuletIconDataUrl(amulet));
    expect(new Set(amuletUrls).size).toBe(ALL_AMULETS.length);

    const capeUrls = ALL_SKILLCAPES.map((cape) => getSkillcapeIconDataUrl(cape));
    expect(new Set(capeUrls).size).toBe(ALL_SKILLCAPES.length);

    const toolUrls = ALL_TOOLS.map((tool) => getToolIconDataUrl(tool));
    expect(new Set(toolUrls).size).toBe(ALL_TOOLS.length);

    const skillUrls = ALL_SKILLS.map((skill) => getSkillIconDataUrl(skill));
    expect(new Set(skillUrls).size).toBe(ALL_SKILLS.length);
  });

  it('generates distinct OSRS Bank Note (Noted) SVG icons for all 25 resources', () => {
    const notedUrls = ALL_RESOURCES.map((item) => getNotedItemIconDataUrl(item));
    expect(new Set(notedUrls).size).toBe(ALL_RESOURCES.length);

    for (const item of ALL_RESOURCES) {
      const notedUrl = getNotedItemIconDataUrl(item);
      const viaDefaultHelper = getResourceIconDataUrl(item);
      const unnotedUrl = getResourceIconDataUrl(item, false);

      expect(viaDefaultHelper).toBe(notedUrl);
      expect(unnotedUrl).not.toBe(notedUrl);

      const decoded = decodeSvgDataUrl(notedUrl);
      expect(decoded).toContain('<svg');
      expect(decoded).toContain('#e8d5a3');
      expect(decoded).toContain('#f3e5be');
    }
  });
});
