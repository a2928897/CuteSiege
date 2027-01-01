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

export const MAX_WEAPON_LEVEL = 6;
/** 這兩級是大升級，升級卡會特別標示。 */
export const LEAP_LEVEL = 3;

/** 距離與大小都是畫面像素：畫面寬 540，果凍怪半徑 18。範圍判定是「怪物身體碰到圈」。 */
export interface WeaponStats {
  damage: number;
  /** 攻擊間隔；持續型武器是每次判定的間隔。 */
  cooldownMs: number;
  /** 一次發射或落下幾個。 */
  count: number;
  /** 命中後還能再打幾隻；馬卡龍是彈跳次數。 */
  pierce: number;
  /** 射程；範圍武器是挑選目標的距離。 */
  range: number;
  /** 發射物的碰撞半徑，畫面大小跟著它走。 */
  size: number;
  /** 範圍半徑；星環是星星繞行的最遠距離。 */
  area: number;
  durationMs: number;
  /** 減速比例，王減半。 */
  slow: number;
  /** 擊退距離，王不受影響。 */
  knockback: number;
  /** 定身時間，王不受影響。 */
  stunMs: number;
}

export type StatKey = keyof WeaponStats;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  description: string;
  base: Partial<WeaponStats>;
  /** 2 到 6 級各自改變的數值，寫的是升級後的值，沒寫的沿用上一級。 */
  upgrades: [
    Partial<WeaponStats>,
    Partial<WeaponStats>,
    Partial<WeaponStats>,
    Partial<WeaponStats>,
    Partial<WeaponStats>,
  ];
  /** 6 級的特殊能力。 */
  special: { name: string; description: string };
  labels?: Partial<Record<StatKey, string>>;
}

const NO_STATS: WeaponStats = {
  damage: 0,
  cooldownMs: 0,
  count: 1,
  pierce: 0,
  range: 0,
  size: 0,
  area: 0,
  durationMs: 0,
  slow: 0,
  knockback: 0,
  stunMs: 0,
};

/** 6 級特殊能力的數值。ratio 是相對於武器傷害的倍率。 */
export const SPECIALS = {
  bunshot: { area: 72, ratio: 0.3 },
  needle: { turnPerSecond: 6, seekRange: 280 },
  starRing: { innerCount: 3, innerScale: 0.55 },
  bubble: { delayMs: 340, areaScale: 1.25 },
  boomerang: { hoverMs: 700, tickMs: 200, ratio: 0.35 },
  honey: { burstRatio: 1.5 },
  icicle: { shards: 4, ratio: 0.4 },
  candyRain: { every: 3, area: 130, ratio: 2 },
  cotton: { clouds: 2, area: 56, range: 320, speed: 150 },
  macaron: { copies: 1 },
  berry: { count: 12, ratio: 0.6 },
  caramel: { pullScale: 1.5, delayMs: 380 },
} as const;

/** 屬性附加效果。 */
export const ELEMENT_FX = {
  burnMs: 5000,
  burnTickMs: 1000,
  /** 每秒燃燒傷害，相對於點燃它的那一擊。 */
  burnRatio: 0.2,
  burnBlastRatio: 0.4,
  chillMs: 8000,
  chillSpeed: 0.7,
  shardRatio: 0.4,
  chainRatios: [0.6, 0.45],
} as const;

const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  bunshot: {
    id: 'bunshot',
    name: '糰子彈',
    description: '朝最近的敵人射出發光糰子。',
    base: { damage: 13, cooldownMs: 570, range: 310, size: 11 },
    upgrades: [
      { damage: 15, range: 340 },
      { damage: 16, count: 2, size: 15 },
      { damage: 17, cooldownMs: 520 },
      { damage: 19, range: 390 },
      { damage: 20, count: 3, size: 19, cooldownMs: 490 },
    ],
    special: {
      name: '爆裂大糰子',
      description: `命中時爆開，波及周圍敵人（${percent(SPECIALS.bunshot.ratio)} 傷害）。`,
    },
  },
  needle: {
    id: 'needle',
    name: '糖針',
    description: '快速射出細長糖針，射程遠，適合點殺。',
    base: { damage: 8, cooldownMs: 300, range: 420, size: 8 },
    upgrades: [
      { damage: 9, cooldownMs: 280 },
      { count: 2, size: 10 },
      { damage: 10, cooldownMs: 265 },
      { pierce: 1, range: 480 },
      { damage: 11, pierce: 2, cooldownMs: 250 },
    ],
    special: { name: '追蹤糖針', description: '糖針會自動轉彎追著敵人飛。' },
  },
  starRing: {
    id: 'starRing',
    name: '星環',
    description: '星星繞著身體，由內到外來回掃過靠近的敵人。',
    base: { damage: 9, cooldownMs: 200, count: 2, area: 108, size: 17 },
    upgrades: [
      { damage: 10, count: 3 },
      { damage: 11, count: 4, area: 140, size: 24 },
      { damage: 12, area: 148 },
      { damage: 13, count: 5 },
      { damage: 15, area: 184, size: 29 },
    ],
    special: {
      name: '雙重星環',
      description: `多出一圈反方向旋轉的內環（${SPECIALS.starRing.innerCount} 顆星）。`,
    },
    labels: { count: '星星', size: '星星大小', area: '環的範圍' },
  },
  bubble: {
    id: 'bubble',
    name: '泡泡爆',
    description: '定期以自己為中心放出泡泡衝擊波。',
    base: { damage: 18, cooldownMs: 1500, area: 120 },
    upgrades: [
      { damage: 20, area: 130 },
      { damage: 22, area: 168, knockback: 60 },
      { damage: 24, cooldownMs: 1380 },
      { damage: 26, area: 180 },
      { damage: 28, area: 205, cooldownMs: 1280, knockback: 80 },
    ],
    special: {
      name: '泡泡二連爆',
      description: '緊接著再爆一圈更大的，還會震碎範圍內的怪物子彈。',
    },
  },
  boomerang: {
    id: 'boomerang',
    name: '奶油迴旋',
    description: '丟出會飛回手上的奶油餅，來回都會打中路上所有敵人。',
    base: { damage: 13, cooldownMs: 950, range: 160, size: 14 },
    upgrades: [
      { damage: 15, range: 180 },
      { count: 2, size: 19, range: 200 },
      { damage: 16, cooldownMs: 900 },
      { damage: 18, size: 22, range: 220 },
      { damage: 19, count: 3, size: 27, range: 240 },
    ],
    special: {
      name: '奶油風暴',
      description: `飛到最遠處會停下來原地旋轉，連續攻擊 ${SPECIALS.boomerang.hoverMs / 1000} 秒。`,
    },
  },
  honey: {
    id: 'honey',
    name: '蜂蜜滴',
    description: '在敵人前方留下一灘蜂蜜，持續傷害踩到的敵人。',
    base: { damage: 6, cooldownMs: 1700, range: 420, area: 64, durationMs: 2800 },
    upgrades: [
      { damage: 7, area: 72 },
      { damage: 8, area: 98, durationMs: 3400, slow: 0.35 },
      { damage: 9, cooldownMs: 1600 },
      { area: 108, durationMs: 3800 },
      { count: 2, area: 120, slow: 0.5 },
    ],
    special: {
      name: '蜂蜜沼澤',
      description: `蜂蜜消失前會爆開，造成 ${SPECIALS.honey.burstRatio} 倍傷害。`,
    },
    labels: { count: '蜂蜜灘數', damage: '每下傷害' },
  },
  icicle: {
    id: 'icicle',
    name: '冰棒槍',
    description: '射出又遠又能穿透敵人的冰棒。',
    base: { damage: 12, cooldownMs: 720, range: 420, size: 10, pierce: 1 },
    upgrades: [
      { damage: 14, range: 450 },
      { damage: 16, pierce: 3, size: 15 },
      { damage: 18, cooldownMs: 680 },
      { damage: 20, pierce: 5, range: 490 },
      { damage: 25, pierce: Number.POSITIVE_INFINITY, size: 22, cooldownMs: 640 },
    ],
    special: {
      name: '碎冰長槍',
      description: `第一次命中時迸出 ${SPECIALS.icicle.shards} 片碎冰。`,
    },
  },
  candyRain: {
    id: 'candyRain',
    name: '糖霜雨',
    description: '糖霜從天而降，砸中附近的敵人。',
    base: { damage: 11, cooldownMs: 1300, count: 2, range: 300, area: 34 },
    upgrades: [
      { damage: 13, range: 320 },
      { damage: 14, count: 3, area: 52 },
      { damage: 15, cooldownMs: 1200 },
      { count: 4 },
      { damage: 16, count: 5, area: 62, cooldownMs: 1150 },
    ],
    special: {
      name: '巨大糖霜',
      description: `每第 ${SPECIALS.candyRain.every} 次會在怪物最多的地方砸下巨大糖霜（${SPECIALS.candyRain.ratio} 倍傷害）。`,
    },
    labels: { count: '糖霜數' },
  },
  cotton: {
    id: 'cotton',
    name: '棉花糖雲',
    description: '身邊圍著一圈棉花糖雲，碰到的敵人會一直受傷。',
    base: { damage: 6, cooldownMs: 360, area: 92 },
    upgrades: [
      { damage: 7, area: 98 },
      { area: 128, slow: 0.25 },
      { damage: 8, area: 134 },
      { cooldownMs: 330 },
      { damage: 9, area: 150, slow: 0.35 },
    ],
    special: {
      name: '雲朵分身',
      description: `飄出 ${SPECIALS.cotton.clouds} 朵小雲，自己追著敵人跑。`,
    },
    labels: { damage: '每下傷害' },
  },
  macaron: {
    id: 'macaron',
    name: '馬卡龍',
    description: '打中敵人後會彈向附近另一個敵人。',
    base: { damage: 12, cooldownMs: 840, range: 350, size: 12, pierce: 1 },
    upgrades: [
      { damage: 13, cooldownMs: 800 },
      { damage: 14, pierce: 3, size: 17 },
      { damage: 16, cooldownMs: 760 },
      { pierce: 4 },
      { damage: 18, pierce: 5, size: 21, cooldownMs: 720 },
    ],
    special: { name: '分裂馬卡龍', description: '第一次命中時分裂成兩顆，各自繼續彈跳。' },
    labels: { pierce: '彈跳' },
  },
  berry: {
    id: 'berry',
    name: '草莓籽',
    description: '近距離扇形散射草莓籽，越近打中越多顆。',
    base: { damage: 7, cooldownMs: 820, count: 3, range: 250, size: 7 },
    upgrades: [
      { damage: 8, range: 270 },
      { count: 5, size: 10 },
      { damage: 9, cooldownMs: 760 },
      { pierce: 1 },
      { damage: 10, count: 7, size: 12, range: 300, cooldownMs: 700 },
    ],
    special: {
      name: '草莓煙火',
      description: `同時向四面八方再射出 ${SPECIALS.berry.count} 顆（${percent(SPECIALS.berry.ratio)} 傷害）。`,
    },
  },
  caramel: {
    id: 'caramel',
    name: '焦糖圈',
    description: '在怪物最多的地方炸開一圈焦糖。',
    base: { damage: 14, cooldownMs: 1450, range: 320, area: 72 },
    upgrades: [
      { damage: 16, area: 80 },
      { damage: 18, area: 106, stunMs: 500 },
      { damage: 20, cooldownMs: 1350 },
      { damage: 22, area: 116, range: 350 },
      { damage: 23, area: 134, stunMs: 700 },
    ],
    special: {
      name: '焦糖漩渦',
      description: '把周圍敵人吸到中心，再炸第二次。',
    },
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export function weaponStats(id: WeaponId, level: number): WeaponStats {
  const { base, upgrades } = WEAPONS[id];
  return Object.assign({ ...NO_STATS }, base, ...upgrades.slice(0, Math.max(0, level - 1)));
}

export function hasSpecial(level: number): boolean {
  return level >= MAX_WEAPON_LEVEL;
}

/** 星星由內到外來回掃，貼身的敵人也掃得到。inner 是 6 級的內環，和外環錯開。 */
export function starOrbit(area: number, size: number, timeMs: number, inner = false): number {
  const outer = (area - size) * (inner ? SPECIALS.starRing.innerScale : 1);
  const near = Math.min(outer, size + 6);
  const wave = Math.sin(timeMs / 420 + (inner ? Math.PI : 0)) * 0.5 + 0.5;
  return near + (outer - near) * wave;
}

interface BurnState {
  burnUntil: number;
  burnTickAt: number;
  burnBasis: number;
}

/** 燃燒中再被點燃只延長時間、保留較強的傷害，不會把下一次燃燒往後推。 */
export function ignite(target: BurnState, now: number, damage: number): void {
  const burning = now < target.burnUntil;
  if (!burning) {
    target.burnTickAt = now + ELEMENT_FX.burnTickMs;
  }
  target.burnBasis = burning ? Math.max(target.burnBasis, damage) : damage;
  target.burnUntil = now + ELEMENT_FX.burnMs;
}

const LABELS: Record<StatKey, string> = {
  damage: '傷害',
  count: '發射數',
  pierce: '穿透',
  range: '射程',
  size: '大小',
  area: '範圍',
  cooldownMs: '間隔',
  durationMs: '持續',
  slow: '減速',
  knockback: '擊退',
  stunMs: '定身',
};

const STAT_ORDER = Object.keys(LABELS) as StatKey[];

const seconds = (ms: number) => `${Number((ms / 1000).toFixed(2))}`;
const pierceText = (value: number) => (Number.isFinite(value) ? `${value}` : '全部');

function describeStat(key: StatKey, from: number, to: number): string {
  switch (key) {
    case 'damage':
    case 'count':
      return `${from}→${to}`;
    case 'pierce':
      return `${from}→${pierceText(to)}`;
    case 'cooldownMs':
    case 'durationMs':
      return `${seconds(from)}→${seconds(to)} 秒`;
    case 'slow':
      return from > 0 ? `${percent(from)}→${percent(to)}` : percent(to);
    case 'stunMs':
      return from > 0 ? `${seconds(from)}→${seconds(to)} 秒` : `${seconds(to)} 秒`;
    case 'knockback':
      return from > 0 ? `+${percent(to / from - 1)}` : '敵人';
    default:
      return `+${percent(to / from - 1)}`;
  }
}

/** 升到 level 級時實際改變的每一項，文字直接由上面的數值產生。 */
export function describeUpgrade(id: WeaponId, level: number): string[] {
  const from = weaponStats(id, level - 1);
  const to = weaponStats(id, level);
  const labels = { ...LABELS, ...WEAPONS[id].labels };
  return STAT_ORDER.filter((key) => from[key] !== to[key]).map(
    (key) => `${labels[key]} ${describeStat(key, from[key], to[key])}`,
  );
}
