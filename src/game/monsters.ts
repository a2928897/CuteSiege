export type EnemyKind =
  | 'jelly'
  | 'mini'
  | 'spike'
  | 'bat'
  | 'popper'
  | 'shroom'
  | 'puff'
  | 'pudding'
  | 'elite'
  | 'miniBoss'
  | 'bigBoss';

export type EnemyTier = 'normal' | 'elite' | 'miniBoss' | 'bigBoss';
export type MoveStyle = 'hop' | 'chase' | 'flutter' | 'kite';

interface AttackTiming {
  /** 預警時間：玩家看得到警示、還來得及躲的時間。 */
  windupMs: number;
  cooldownMs: number;
  /** 玩家在這個距離內才會出招。 */
  range: number;
}

export type AttackDef = AttackTiming &
  (
    | { type: 'charge'; speed: number; durationMs: number; damage: number }
    /** leap 為 true 時會跳到玩家腳下再落地。 */
    | { type: 'slam'; radius: number; damage: number; leap: boolean }
    | { type: 'shoot'; count: number; spread: number; speed: number; damage: number }
    | { type: 'ring'; count: number; speed: number; damage: number }
    | { type: 'rain'; count: number; radius: number; scatter: number; damage: number }
    | { type: 'summon'; kind: EnemyKind; count: number }
    /** 自爆：不算玩家擊殺，爆炸範圍沿用 deathBlast。 */
    | { type: 'explode' }
  );

export interface DeathBlast {
  radius: number;
  damage: number;
  fuseMs: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  tier: EnemyTier;
  hp: number;
  /** 每分鐘增加的血量比例，每 30 秒結算一次。 */
  hpGrowth: number;
  /** 從這個時間點才開始成長，預設 0。 */
  growsFromMs?: number;
  speed: number;
  /** 碰觸傷害。 */
  damage: number;
  /** 碰撞半徑。 */
  radius: number;
  /** 畫面上的寬高。 */
  size: number;
  xp: number;
  tint: number;
  move: MoveStyle;
  attacks: AttackDef[];
  deathBlast?: DeathBlast;
}

const BIG_BOSS_INTERVAL_MS = 8 * 60 * 1000;

/** 生怪節奏。 */
export const SPAWN = {
  /** 同畫面上限，含王。 */
  maxEnemies: 50,
  /** 替王保留的位置，滿場時王也一定出得來。 */
  bossSlots: 4,
  paceStartMs: 1100,
  paceMinMs: 420,
  /** 每經過這麼多毫秒，生怪間隔縮短 1 毫秒。 */
  paceRampMs: 18,
  /** 大王在場時放慢小怪，讓玩家專心躲招。 */
  bigBossPaceScale: 3,
  eliteEveryMs: 45000,
  miniBossEveryKills: 100,
  bigBossEveryMs: BIG_BOSS_INTERVAL_MS,
  /** 每次命中給的經驗。血變厚後命中次數變多，調低才能維持原本的升級速度。 */
  xpPerHit: 0.75,
  distanceMin: 420,
  distanceMax: 500,
} as const;

export interface SpawnEntry {
  kind: EnemyKind;
  fromMs: number;
  weight: number;
  /** 同時在場上限，避免遠程怪和召喚怪塞滿畫面。 */
  maxAlive?: number;
}

export const SPAWN_TABLE: SpawnEntry[] = [
  { kind: 'jelly', fromMs: 0, weight: 10 },
  { kind: 'spike', fromMs: 20000, weight: 5 },
  { kind: 'bat', fromMs: 50000, weight: 5 },
  { kind: 'popper', fromMs: 70000, weight: 4, maxAlive: 6 },
  { kind: 'shroom', fromMs: 90000, weight: 4 },
  { kind: 'puff', fromMs: 120000, weight: 4, maxAlive: 5 },
  { kind: 'pudding', fromMs: 180000, weight: 2, maxAlive: 2 },
];

/** 王的共通行為。 */
export const BOSS = {
  /** 大王血量低於這個比例就進入狂暴。 */
  enrageBelow: 0.5,
  enrageCooldownScale: 0.65,
  enrageCountBonus: 1.35,
  /** 距離超過 catchUpRange 時加速追上玩家。 */
  catchUpRange: 380,
  catchUpScale: 2.2,
  /** 打倒王立刻回復的生命。 */
  healOnKill: 20,
  /** 經驗分成幾顆光點掉落。 */
  orbCount: 6,
} as const;

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  jelly: {
    kind: 'jelly',
    name: '果凍怪',
    tier: 'normal',
    hp: 50,
    hpGrowth: 0.55,
    speed: 58,
    damage: 14,
    radius: 18,
    size: 46,
    xp: 3,
    tint: 0xff9ad5,
    move: 'hop',
    attacks: [],
  },
  mini: {
    kind: 'mini',
    name: '小布丁',
    tier: 'normal',
    hp: 20,
    hpGrowth: 0.55,
    speed: 104,
    damage: 8,
    radius: 10,
    size: 28,
    xp: 1,
    tint: 0xffdf8a,
    move: 'chase',
    attacks: [],
  },
  spike: {
    kind: 'spike',
    name: '刺球',
    tier: 'normal',
    hp: 42,
    hpGrowth: 0.55,
    speed: 84,
    damage: 14,
    radius: 15,
    size: 44,
    xp: 4,
    tint: 0xffb84d,
    move: 'chase',
    attacks: [
      {
        type: 'charge',
        windupMs: 650,
        cooldownMs: 2600,
        range: 230,
        speed: 440,
        durationMs: 560,
        damage: 20,
      },
    ],
  },
  bat: {
    kind: 'bat',
    name: '夜蝠',
    tier: 'normal',
    hp: 42,
    hpGrowth: 0.55,
    speed: 128,
    damage: 13,
    radius: 13,
    size: 50,
    xp: 4,
    tint: 0x8fa8ff,
    move: 'flutter',
    attacks: [],
  },
  popper: {
    kind: 'popper',
    name: '爆爆糖',
    tier: 'normal',
    hp: 42,
    hpGrowth: 0.55,
    speed: 106,
    damage: 10,
    radius: 15,
    size: 42,
    xp: 5,
    tint: 0xff6f6f,
    move: 'chase',
    attacks: [{ type: 'explode', windupMs: 750, cooldownMs: 0, range: 62 }],
    deathBlast: { radius: 84, damage: 22, fuseMs: 700 },
  },
  shroom: {
    kind: 'shroom',
    name: '盾菇',
    tier: 'normal',
    hp: 130,
    hpGrowth: 0.55,
    speed: 36,
    damage: 18,
    radius: 26,
    size: 68,
    xp: 8,
    tint: 0x9dffb0,
    move: 'chase',
    attacks: [
      {
        type: 'slam',
        windupMs: 950,
        cooldownMs: 3200,
        range: 120,
        radius: 112,
        damage: 22,
        leap: false,
      },
    ],
  },
  puff: {
    kind: 'puff',
    name: '泡芙砲手',
    tier: 'normal',
    hp: 54,
    hpGrowth: 0.55,
    speed: 70,
    damage: 10,
    radius: 18,
    size: 50,
    xp: 6,
    tint: 0xffe3b0,
    move: 'kite',
    attacks: [
      {
        type: 'shoot',
        windupMs: 650,
        cooldownMs: 2700,
        range: 330,
        count: 1,
        spread: 0,
        speed: 210,
        damage: 15,
      },
    ],
  },
  pudding: {
    kind: 'pudding',
    name: '布丁媽媽',
    tier: 'normal',
    hp: 120,
    hpGrowth: 0.55,
    speed: 42,
    damage: 14,
    radius: 24,
    size: 66,
    xp: 12,
    tint: 0xffdf8a,
    move: 'kite',
    attacks: [
      { type: 'summon', windupMs: 900, cooldownMs: 6500, range: 420, kind: 'mini', count: 3 },
    ],
  },
  elite: {
    kind: 'elite',
    name: '糖霜衛士',
    tier: 'elite',
    hp: 480,
    hpGrowth: 0.55,
    speed: 50,
    damage: 20,
    radius: 32,
    size: 88,
    xp: 24,
    tint: 0x9fd8ff,
    move: 'chase',
    attacks: [
      {
        type: 'slam',
        windupMs: 900,
        cooldownMs: 2600,
        range: 150,
        radius: 132,
        damage: 26,
        leap: false,
      },
      {
        type: 'charge',
        windupMs: 750,
        cooldownMs: 2600,
        range: 320,
        speed: 420,
        durationMs: 700,
        damage: 27,
      },
    ],
  },
  miniBoss: {
    kind: 'miniBoss',
    name: '小王 · 草莓塔塔',
    tier: 'miniBoss',
    hp: 750,
    hpGrowth: 0.95,
    speed: 66,
    damage: 20,
    radius: 48,
    size: 136,
    xp: 72,
    tint: 0xff6f9c,
    move: 'chase',
    attacks: [
      {
        type: 'charge',
        windupMs: 800,
        cooldownMs: 1900,
        range: 420,
        speed: 480,
        durationMs: 800,
        damage: 28,
      },
      {
        type: 'ring',
        windupMs: 800,
        cooldownMs: 2100,
        range: 420,
        count: 12,
        speed: 190,
        damage: 16,
      },
      {
        type: 'slam',
        windupMs: 1050,
        cooldownMs: 2200,
        range: 420,
        radius: 130,
        damage: 29,
        leap: true,
      },
    ],
  },
  bigBoss: {
    kind: 'bigBoss',
    name: '大王 · 甜點魔王',
    tier: 'bigBoss',
    hp: 20000,
    hpGrowth: 0.06,
    growsFromMs: BIG_BOSS_INTERVAL_MS,
    speed: 82,
    damage: 32,
    radius: 76,
    size: 216,
    xp: 240,
    tint: 0xb06bff,
    move: 'chase',
    attacks: [
      {
        type: 'rain',
        windupMs: 1100,
        cooldownMs: 1700,
        range: 620,
        count: 8,
        radius: 74,
        scatter: 250,
        damage: 26,
      },
      {
        type: 'charge',
        windupMs: 850,
        cooldownMs: 1500,
        range: 520,
        speed: 540,
        durationMs: 900,
        damage: 36,
      },
      {
        type: 'ring',
        windupMs: 850,
        cooldownMs: 1700,
        range: 520,
        count: 18,
        speed: 210,
        damage: 19,
      },
      { type: 'summon', windupMs: 1000, cooldownMs: 1500, range: 620, kind: 'mini', count: 5 },
      {
        type: 'slam',
        windupMs: 1150,
        cooldownMs: 1800,
        range: 520,
        radius: 190,
        damage: 37,
        leap: true,
      },
      {
        type: 'shoot',
        windupMs: 700,
        cooldownMs: 1500,
        range: 520,
        count: 5,
        spread: 0.24,
        speed: 260,
        damage: 21,
      },
    ],
  },
};

export const BOSS_KINDS: EnemyKind[] = ['miniBoss', 'bigBoss'];

export function isBoss(kind: EnemyKind): boolean {
  return BOSS_KINDS.includes(kind);
}

export function enemyMaxHp(kind: EnemyKind, elapsedMs: number): number {
  const def = ENEMIES[kind];
  const halfMinutes = Math.floor(Math.max(0, elapsedMs - (def.growsFromMs ?? 0)) / 30000);
  return Math.round(def.hp * (1 + (def.hpGrowth * halfMinutes) / 2));
}
