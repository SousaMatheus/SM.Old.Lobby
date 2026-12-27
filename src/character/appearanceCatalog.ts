import type {
  BeardStyleId,
  BootsStyleId,
  BottomStyleId,
  CharacterAppearance,
  CharacterBodyType,
  FemaleHairStyle,
  HairStyleId,
  MaleHairStyle,
  TopStyleId,
} from '../types/contracts';

export const MALE_HAIR_STYLES: readonly MaleHairStyle[] = [
  'bald',
  'short',
  'buzz',
  'medium',
  'long',
  'spiky',
  'mohawk',
  'dreads',
  'military',
  'pilot',
  'sidecut',
] as const;

export const FEMALE_HAIR_STYLES: readonly FemaleHairStyle[] = [
  'bun',
  'ponytail',
  'long',
  'bob',
  'pigtails',
  'braid',
  'high_pony',
  'undercut',
  'colony_braid',
] as const;

export const BEARD_STYLES: readonly BeardStyleId[] = [
  'none',
  'moustache',
  'goatee',
  'short',
  'medium',
  'long',
  'woodsman',
  'stubble',
  'sideburns',
] as const;

export const TOP_STYLES: readonly TopStyleId[] = [
  'simple',
  'tunic',
  'buttoned',
  'leather',
  'apron',
  'torn',
  'tied',
  'colonist_tank',
  'pilot_jacket',
  'work_suit',
  'hoodie',
] as const;

export const BOTTOM_STYLES: readonly BottomStyleId[] = [
  'basic',
  'flared',
  'shorts',
  'bermuda',
  'torn',
  'skirt',
  'long_skirt',
  'cargo',
  'work_suit',
  'bar_shorts',
] as const;

export const BOOTS_STYLES: readonly BootsStyleId[] = [
  'leather',
  'sandals',
  'combat',
] as const;

/** 12 hair colors (hex without #, matching dados/aparencia.json) */
export const HAIR_COLORS: readonly string[] = [
  '201b1c',
  '34221e',
  '4c3027',
  '67402c',
  '804127',
  '9a4c34',
  'a57546',
  'cd9956',
  'd9be85',
  '6f6865',
  'bbb1a5',
  'e6e1cf',
] as const;

/** 8 skin tones (hex without #, matching dados/aparencia.json) */
export const SKIN_COLORS: readonly string[] = [
  '48291f',
  '623825',
  '814529',
  '9f5739',
  'b46b45',
  'cb8658',
  'e1a777',
  'f3c8a2',
] as const;

/** 16 dye colors for tops, bottoms, and boots (hex without #) */
export const DYE_COLORS: readonly string[] = [
  '212836',
  '39445c',
  '63707c',
  'c4bdac',
  'f2deb1',
  'bc873d',
  '9b5331',
  '70322b',
  '8e3041',
  '65385f',
  '54477e',
  '34557f',
  '237676',
  '345541',
  '797449',
  '533f2f',
] as const;

const MALE_HAIR_SET = new Set<string>(MALE_HAIR_STYLES);
const FEMALE_HAIR_SET = new Set<string>(FEMALE_HAIR_STYLES);
const BEARD_SET = new Set<string>(BEARD_STYLES);
const TOP_SET = new Set<string>(TOP_STYLES);
const BOTTOM_SET = new Set<string>(BOTTOM_STYLES);
const BOOTS_SET = new Set<string>(BOOTS_STYLES);
const DYE_SET = new Set<string>(DYE_COLORS);

export function normalizeHexNoHash(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().replace(/^#/, '').toLowerCase();
  return /^[0-9a-f]{6}$/.test(clean) ? clean : null;
}

export function createDefaultAppearance(
  bodyType: CharacterBodyType = 'male',
): CharacterAppearance {
  return {
    hairStyle: bodyType === 'female' ? 'ponytail' : 'short',
    beardStyle: 'none',
    topStyle: 'tunic',
    topColor: '345541',
    bottomStyle: 'basic',
    bottomColor: '39445c',
    bootsStyle: 'leather',
    bootsColor: '533f2f',
  };
}

export function sanitizeCharacterAppearance(
  raw: unknown,
  bodyType: CharacterBodyType = 'male',
): CharacterAppearance {
  const defaults = createDefaultAppearance(bodyType);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Partial<CharacterAppearance>;
  const validHairSet = bodyType === 'female' ? FEMALE_HAIR_SET : MALE_HAIR_SET;
  const hairStyle: HairStyleId =
    typeof obj.hairStyle === 'string' && validHairSet.has(obj.hairStyle)
      ? (obj.hairStyle as HairStyleId)
      : defaults.hairStyle;

  const beardStyle: BeardStyleId =
    bodyType === 'female'
      ? 'none'
      : typeof obj.beardStyle === 'string' && BEARD_SET.has(obj.beardStyle)
        ? (obj.beardStyle as BeardStyleId)
        : defaults.beardStyle;

  const topStyle: TopStyleId =
    typeof obj.topStyle === 'string' && TOP_SET.has(obj.topStyle)
      ? (obj.topStyle as TopStyleId)
      : defaults.topStyle;

  const bottomStyle: BottomStyleId =
    typeof obj.bottomStyle === 'string' && BOTTOM_SET.has(obj.bottomStyle)
      ? (obj.bottomStyle as BottomStyleId)
      : defaults.bottomStyle;

  const bootsStyle: BootsStyleId =
    typeof obj.bootsStyle === 'string' && BOOTS_SET.has(obj.bootsStyle)
      ? (obj.bootsStyle as BootsStyleId)
      : defaults.bootsStyle;

  const pickDye = (value: unknown, fallback: string): string => {
    const clean = normalizeHexNoHash(value);
    return clean && DYE_SET.has(clean) ? clean : fallback;
  };

  return {
    hairStyle,
    beardStyle,
    topStyle,
    topColor: pickDye(obj.topColor, defaults.topColor),
    bottomStyle,
    bottomColor: pickDye(obj.bottomColor, defaults.bottomColor),
    bootsStyle,
    bootsColor: pickDye(obj.bootsColor, defaults.bootsColor),
  };
}

export const HAIR_STYLE_LABELS: Record<HairStyleId, string> = {
  bald: 'Careca',
  short: 'Curto',
  buzz: 'Raspado',
  medium: 'Médio',
  long: 'Longo',
  spiky: 'Espetado',
  mohawk: 'Moicano',
  dreads: 'Dreads',
  military: 'Militar',
  pilot: 'Piloto',
  sidecut: 'Lateral',
  bun: 'Coque',
  ponytail: 'Rabo de Cavalo',
  bob: 'Chanel',
  pigtails: 'Maria-Chiquinha',
  braid: 'Trança',
  high_pony: 'Rabo Alto',
  undercut: 'Undercut',
  colony_braid: 'Trança Colônia',
};

export const BEARD_STYLE_LABELS: Record<BeardStyleId, string> = {
  none: 'Sem Barba',
  moustache: 'Bigode',
  goatee: 'Cavanhaque',
  short: 'Curta',
  medium: 'Média',
  long: 'Longa',
  woodsman: 'Lenhador',
  stubble: 'Por Fazer',
  sideburns: 'Costeletas',
};

export const TOP_STYLE_LABELS: Record<TopStyleId, string> = {
  simple: 'Simples',
  tunic: 'Túnica',
  buttoned: 'Botões',
  leather: 'Couro',
  apron: 'Avental',
  torn: 'Rasgada',
  tied: 'Amarrada',
  colonist_tank: 'Regata Colônia',
  pilot_jacket: 'Jaqueta Piloto',
  work_suit: 'Macacão',
  hoodie: 'Capuz',
};

export const BOTTOM_STYLE_LABELS: Record<BottomStyleId, string> = {
  basic: 'Calça Básica',
  flared: 'Boca Larga',
  shorts: 'Short',
  bermuda: 'Bermuda',
  torn: 'Rasgada',
  skirt: 'Saia',
  long_skirt: 'Saia Longa',
  cargo: 'Cargo',
  work_suit: 'Calça Obra',
  bar_shorts: 'Short Taverna',
};

export const BOOTS_STYLE_LABELS: Record<BootsStyleId, string> = {
  leather: 'Bota de Couro',
  sandals: 'Sandálias',
  combat: 'Coturno',
};
