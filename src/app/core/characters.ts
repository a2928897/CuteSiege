export type ActiveSkillKind = 'freezeAll' | 'frontShockwave';

export interface CharacterStats {
  hp: number;
  defense: number;
  attack: number;
  speed: number;
}

export interface ActiveSkillDef {
  id: string;
  kind: ActiveSkillKind;
  name: string;
  description: string;
  effect: string;
  cooldownMs: number;
  damage?: number;
  widthBodies?: number;
  lengthBodies?: number;
  durationMs?: number;
  powerStat: 'duration' | 'damage';
  canReduceCooldown: boolean;
}

export interface PassiveSkillDef {
  id: string;
  name: string;
  description: string;
  effect: string;
  xpMultiplier: number;
  damageTakenMultiplier: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  intro: string;
  folder: string;
  sideFaces: 'left' | 'right';
  glow: number;
  stats: CharacterStats;
  active: ActiveSkillDef;
  passive: PassiveSkillDef;
}

const NO_PASSIVE = {
  xpMultiplier: 1,
  damageTakenMultiplier: 1,
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'tuanbao',
    name: '一二',
    intro: '愛吃草莓蛋糕的最可愛小熊。',
    folder: 'bear',
    sideFaces: 'right',
    glow: 0xffd6ea,
    stats: { hp: 100, defense: 2, attack: 10, speed: 220 },
    active: {
      id: 'cute-time',
      kind: 'freezeAll',
      name: '可愛時間',
      description: '全場敵人因一二太可愛而無法動彈。',
      effect: '凍結全場敵人 2 秒。',
      cooldownMs: 30000,
      durationMs: 2000,
      powerStat: 'duration',
      canReduceCooldown: true,
    },
    passive: {
      id: 'cute-level',
      name: '可愛升級',
      description: '因為太可愛所以升級比較快。',
      effect: '經驗獲取值 +5%。',
      ...NO_PASSIVE,
      xpMultiplier: 1.05,
    },
  },
  {
    id: 'bear-tan',
    name: '布布',
    intro: '最愛一二的布哥。',
    folder: 'bear-tan',
    sideFaces: 'left',
    glow: 0xffd08a,
    stats: { hp: 125, defense: 5, attack: 13, speed: 190 },
    active: {
      id: 'bubu-fist',
      kind: 'frontShockwave',
      name: '布布鐵拳',
      description: '使出拉耙耙的力氣揮拳。',
      effect: '揮出高傷害的衝擊波，攻擊前方兩個身體寬、三個身體長內的敵人。',
      cooldownMs: 8000,
      damage: 42,
      widthBodies: 2,
      lengthBodies: 3,
      powerStat: 'damage',
      canReduceCooldown: true,
    },
    passive: {
      id: 'bubu-strongest',
      name: '布布哥最強',
      description: '因為布布哥太強了，被打不太會痛。',
      effect: '減少被打到的傷害 5%。',
      ...NO_PASSIVE,
      damageTakenMultiplier: 0.95,
    },
  },
];

export const STARTER_CHARACTER_ID = 'tuanbao';

export function getCharacter(id: string | undefined): CharacterDef {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

export function characterAsset(character: CharacterDef, facing: 'front' | 'side' | 'back'): string {
  return `assets/characters/${character.folder}/${facing}.png`;
}

export function formatCooldown(cooldownMs: number): string {
  const seconds = cooldownMs / 1000;
  return Number.isInteger(seconds) ? `${seconds} 秒` : `${seconds.toFixed(1)} 秒`;
}
