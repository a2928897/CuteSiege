export interface GameSettings {
  onlineMode: boolean;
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

export interface HudState {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  timeMs: number;
  kills: number;
  enemies: number;
}

export interface UpgradeChoice {
  id: string;
  kind: 'weapon' | 'skill';
  name: string;
  description: string;
  nextLevel: number;
}

export interface RunResult {
  survivedMs: number;
  kills: number;
  level: number;
  gold: number;
  victory: boolean;
  masteryXp: number;
}

export const SAVE_VERSION = 1 as const;
export const STARTER_CHARACTER_ID = 'tuanbao';

export function createDefaultSave(): PlayerSave {
  return {
    saveVersion: SAVE_VERSION,
    playerId: crypto.randomUUID(),
    gold: 0,
    totalRuns: 0,
    bestTimeMs: 0,
    bestKills: 0,
    characterMastery: {
      [STARTER_CHARACTER_ID]: { xp: 0, level: 1 },
    },
    metaSkills: {},
    achievements: [],
    settings: { onlineMode: false },
    lastRun: null,
    updatedAt: Date.now(),
  };
}
