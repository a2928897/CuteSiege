export type WeaponId =
  | 'bunshot'
  | 'needle'
  | 'starRing'
  | 'bubble'
  | 'boomerang'
  | 'honey'
  | 'icicle'
  | 'candyRain'
  | 'cotton'
  | 'macaron'
  | 'berry'
  | 'caramel';
export type SkillId = 'might' | 'haste' | 'boots' | 'vitality' | 'magnet' | 'wisdom' | 'guard' | 'heal';
export type EnemyKind = 'jelly' | 'spike' | 'shroom' | 'bat' | 'elite';
export type ElementId = 'magic' | 'fire' | 'lightning' | 'ice';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  description: string;
}

export interface SkillDef {
  id: SkillId;
  name: string;
  description: string;
}

export interface ElementDef {
  id: ElementId;
  name: string;
  color: number;
  hitMultiplier: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  tint: number;
}

export const ELEMENT_IDS: ElementId[] = ['magic', 'fire', 'lightning', 'ice'];

export const ELEMENTS: Record<ElementId, ElementDef> = {
  magic: { id: 'magic', name: '魔法', color: 0xc89bff, hitMultiplier: 1 },
  fire: { id: 'fire', name: '火', color: 0xff7a4d, hitMultiplier: 0.85 },
  lightning: { id: 'lightning', name: '雷', color: 0xffe066, hitMultiplier: 0.75 },
  ice: { id: 'ice', name: '冰', color: 0x8be7ff, hitMultiplier: 0.65 },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  bunshot: {
    id: 'bunshot',
    name: '糰子彈',
    description: '朝最近的敵人射出發光糰子。',
  },
  needle: {
    id: 'needle',
    name: '糖針',
    description: '連續射出細長糖針，適合點殺。',
  },
  starRing: {
    id: 'starRing',
    name: '星環',
    description: '星星繞著身體旋轉，靠近就會被擦到。',
  },
  bubble: {
    id: 'bubble',
    name: '泡泡爆',
    description: '定期放出一圈泡泡衝擊波。',
  },
  boomerang: {
    id: 'boomerang',
    name: '奶油迴旋',
    description: '丟出奶油餅，飛出去後再轉回來。',
  },
  honey: {
    id: 'honey',
    name: '蜂蜜滴',
    description: '在附近留下一灘蜂蜜，持續傷害踩到的敵人。',
  },
  icicle: {
    id: 'icicle',
    name: '冰棒槍',
    description: '射出能穿透敵人的冰棒。',
  },
  candyRain: {
    id: 'candyRain',
    name: '糖霜雨',
    description: '朝附近的敵人落下糖霜。',
  },
  cotton: {
    id: 'cotton',
    name: '棉花糖雲',
    description: '身邊繞著一朵棉花糖雲，碰到的敵人會受傷。',
  },
  macaron: {
    id: 'macaron',
    name: '馬卡龍',
    description: '馬卡龍打中敵人後會彈向附近另一個敵人。',
  },
  berry: {
    id: 'berry',
    name: '草莓籽',
    description: '一次射出三顆草莓籽。',
  },
  caramel: {
    id: 'caramel',
    name: '焦糖圈',
    description: '在最近的敵人腳下放出一圈焦糖。',
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export const SKILLS: Record<SkillId, SkillDef> = {
  might: { id: 'might', name: '力氣', description: '所有攻擊傷害提高。' },
  haste: { id: 'haste', name: '手速', description: '武器攻擊間隔縮短。' },
  boots: { id: 'boots', name: '軟靴', description: '移動速度提高。' },
  vitality: { id: 'vitality', name: '元氣', description: '最大生命提高並回復一些生命。' },
  magnet: { id: 'magnet', name: '吸引', description: '更容易吃到附近的經驗光點。' },
  wisdom: { id: 'wisdom', name: '悟性', description: '獲得的經驗值提高。' },
  guard: { id: 'guard', name: '厚毛', description: '防禦力提高。' },
  heal: { id: 'heal', name: '回血', description: '立刻回復一些生命。' },
};

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  jelly: {
    kind: 'jelly',
    name: '果凍怪',
    hp: 36,
    speed: 52,
    damage: 16,
    radius: 18,
    xp: 3,
    tint: 0xff9ad5,
  },
  spike: {
    kind: 'spike',
    name: '刺球',
    hp: 24,
    speed: 92,
    damage: 20,
    radius: 14,
    xp: 4,
    tint: 0xffd36b,
  },
  shroom: {
    kind: 'shroom',
    name: '盾菇',
    hp: 84,
    speed: 36,
    damage: 24,
    radius: 22,
    xp: 6,
    tint: 0x9dffb0,
  },
  bat: {
    kind: 'bat',
    name: '夜蝠',
    hp: 28,
    speed: 78,
    damage: 18,
    radius: 15,
    xp: 4,
    tint: 0x8be7ff,
  },
  elite: {
    kind: 'elite',
    name: '糖霜衛士',
    hp: 320,
    speed: 44,
    damage: 32,
    radius: 28,
    xp: 18,
    tint: 0xff8b9a,
  },
};

export const MAX_WEAPON_LEVEL = 6;
export const MAX_WEAPON_COUNT = 6;
export const MAX_SKILL_LEVEL = 6;
export const MAX_ACTIVE_UPGRADE = 6;
export const GRID_SIZE = 64;

export function xpToNext(level: number): number {
  return 8 + level * 5;
}
