export type SkillId = 'might' | 'haste' | 'boots' | 'vitality' | 'magnet' | 'wisdom' | 'guard' | 'heal';
export type ElementId = 'magic' | 'fire' | 'lightning' | 'ice';

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 每一級增加的量。 */
  amount: number;
  description: string;
}

export interface ElementDef {
  id: ElementId;
  name: string;
  color: number;
  hitMultiplier: number;
}

export const ELEMENT_IDS: ElementId[] = ['magic', 'fire', 'lightning', 'ice'];

export const ELEMENTS: Record<ElementId, ElementDef> = {
  magic: { id: 'magic', name: '魔法', color: 0xc89bff, hitMultiplier: 1 },
  fire: { id: 'fire', name: '火', color: 0xff7a4d, hitMultiplier: 0.85 },
  lightning: { id: 'lightning', name: '雷', color: 0xffe066, hitMultiplier: 0.75 },
  ice: { id: 'ice', name: '冰', color: 0x8be7ff, hitMultiplier: 0.65 },
};

/** 元氣升級時另外回復的生命。 */
export const VITALITY_HEAL = 18;

export const SKILLS: Record<SkillId, SkillDef> = {
  might: { id: 'might', name: '力氣', amount: 0.12, description: '所有攻擊傷害 +12%。' },
  haste: { id: 'haste', name: '手速', amount: 0.1, description: '武器速度 +10%。' },
  boots: { id: 'boots', name: '軟靴', amount: 0.08, description: '移動速度 +8%。' },
  vitality: {
    id: 'vitality',
    name: '元氣',
    amount: 12,
    description: `最大生命 +12，並回復 ${VITALITY_HEAL} 點生命。`,
  },
  magnet: { id: 'magnet', name: '吸引', amount: 22, description: '吸取經驗光點的距離 +31%。' },
  wisdom: { id: 'wisdom', name: '悟性', amount: 0.12, description: '獲得的經驗值 +12%。' },
  guard: { id: 'guard', name: '厚毛', amount: 1, description: '每次受到的傷害 -1。' },
  heal: { id: 'heal', name: '回血', amount: 22, description: '立刻回復 22 點生命。' },
};

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const MAX_WEAPON_COUNT = 6;
export const MAX_SKILL_LEVEL = 6;
export const MAX_ACTIVE_UPGRADE = 6;
export const GRID_SIZE = 64;

export function xpToNext(level: number): number {
  return 8 + level * 5;
}
