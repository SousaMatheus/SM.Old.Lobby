export {
  AMULETS,
  ARMOR_SETS,
  DEFAULT_CHARACTER_LOADOUT,
  EQUIPMENT_CATALOG,
  RESOURCE_ITEMS,
  SKILLCAPES,
  TOOLS,
  resolveToolForAction,
  type AmuletSpec,
  type ArmorSetSpec,
  type CharacterActionType,
  type GodEmblemType,
  type ResourceItemSpec,
  type SkillcapeSpec,
  type ToolSpec,
} from './catalog';

export {
  createAmuletMesh,
  createArmArmorMesh,
  createHelmMesh,
  createKiteshieldMesh,
  createLegArmorMesh,
  createPlateskirtMesh,
  createSkillcapeMesh,
  createTorsoArmorMesh,
  type SkillcapeBuildResult,
} from './equipment';

export { createToolMesh } from './tools';

export {
  OSRSCharacterAvatar,
  type SkillAnimationContext,
  type SkillAnimationFrameResult,
} from './OSRSCharacterAvatar';

export type { SkillClipId } from './skillPosesData';

export {
  getAmuletIconDataUrl,
  getArmorIconDataUrl,
  getNotedItemIconDataUrl,
  getResourceIconDataUrl,
  getSkillIconDataUrl,
  getSkillcapeIconDataUrl,
  getToolIconDataUrl,
} from './icons';
