import { CHARACTERS, STARTER_CHARACTER_ID, getCharacter } from './characters';

export interface GameSettings {
  onlineMode: boolean;
  selectedCharacterId: string;
}

export interface CharacterMastery {
  xp: number;
  level: number;
}

export interface LastRun {
  survivedMs: number;
  kills: number;
  level: number;
  gold: number;
  victory: boolean;
  at: number;
}

export interface PlayerSave {
  saveVersion: 1;
  playerId: string;
  gold: number;
  totalRuns: number;
  bestTimeMs: number;
  bestKills: number;
  characterMastery: Record<string, CharacterMastery>;
  metaSkills: Record<string, number>;
  achievements: string[];
  settings: GameSettings;
  lastRun: LastRun | null;
  updatedAt: number;
}

export interface RuntimeConfig {
  apiBaseUrl: string;
}

export interface BossHud {
  id: number;
  name: string;
  big: boolean;
  hp: number;
  maxHp: number;
}

export interface HudState {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  timeMs: number;
  kills: number;
  enemies: number;
  bosses: BossHud[];
}

export type UpgradeKind = 'boost' | 'weapon' | 'active';

export interface UpgradeChoice {
  id: string;
  kind: UpgradeKind;
  tag: string;
  name: string;
  description: string;
  nextLevel: number;
  /** 武器的大升級（3 級）與特殊能力（6 級），升級卡會特別標示。 */
  milestone?: 'leap' | 'special';
  highlight?: string;
  element?: string;
}

export interface RunResult {
  survivedMs: number;
  kills: number;
  level: number;
  gold: number;
  victory: boolean;
  masteryXp: number;
  characterId: string;
}

export const SAVE_VERSION = 1 as const;
export { STARTER_CHARACTER_ID };

export function createDefaultSave(): PlayerSave {
  return {
    saveVersion: SAVE_VERSION,
    playerId: crypto.randomUUID(),
    gold: 0,
    totalRuns: 0,
    bestTimeMs: 0,
    bestKills: 0,
    characterMastery: Object.fromEntries(CHARACTERS.map((character) => [character.id, { xp: 0, level: 1 }])),
    metaSkills: {},
    achievements: [],
    settings: { onlineMode: false, selectedCharacterId: STARTER_CHARACTER_ID },
    lastRun: null,
    updatedAt: Date.now(),
  };
}

export function normalizeSave(save: PlayerSave): PlayerSave {
  const defaults = createDefaultSave();
  const mastery = { ...defaults.characterMastery, ...save.characterMastery };
  return {
    ...defaults,
    ...save,
    characterMastery: mastery,
    settings: {
      onlineMode: save.settings?.onlineMode ?? false,
      selectedCharacterId: getCharacter(save.settings?.selectedCharacterId).id,
    },
  };
}
