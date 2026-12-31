export type WeaponId = 'bunshot' | 'needle' | 'starRing' | 'bubble';
export type SkillId = 'might' | 'haste' | 'boots' | 'vitality' | 'magnet' | 'wisdom';
export type EnemyKind = 'jelly' | 'spike' | 'shroom' | 'bat' | 'elite';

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
};

export const SKILLS: Record<SkillId, SkillDef> = {
  might: { id: 'might', name: '力氣', description: '所有攻擊傷害提高。' },
  haste: { id: 'haste', name: '手速', description: '武器攻擊間隔縮短。' },
  boots: { id: 'boots', name: '軟靴', description: '移動速度提高。' },
  vitality: { id: 'vitality', name: '元氣', description: '最大生命提高並回復一些生命。' },
  magnet: { id: 'magnet', name: '吸引', description: '更容易吃到附近的經驗光點。' },
  wisdom: { id: 'wisdom', name: '悟性', description: '獲得的經驗值提高。' },
};

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  jelly: {
    kind: 'jelly',
    name: '果凍怪',
    hp: 18,
    speed: 52,
    damage: 8,
    radius: 18,
    xp: 3,
    tint: 0xff9ad5,
  },
  spike: {
    kind: 'spike',
    name: '刺球',
    hp: 12,
    speed: 92,
    damage: 10,
    radius: 14,
    xp: 4,
    tint: 0xffd36b,
  },
  shroom: {
    kind: 'shroom',
    name: '盾菇',
    hp: 42,
    speed: 36,
    damage: 12,
    radius: 22,
    xp: 6,
    tint: 0x9dffb0,
  },
  bat: {
    kind: 'bat',
    name: '夜蝠',
    hp: 14,
    speed: 78,
    damage: 9,
    radius: 15,
    xp: 4,
    tint: 0x8be7ff,
  },
  elite: {
    kind: 'elite',
    name: '糖霜衛士',
    hp: 160,
    speed: 44,
    damage: 16,
    radius: 28,
    xp: 18,
    tint: 0xff8b9a,
  },
};

export const MAX_WEAPON_LEVEL = 5;
export const MAX_SKILL_LEVEL = 5;

export function xpToNext(level: number): number {
  return 8 + level * 5;
}
