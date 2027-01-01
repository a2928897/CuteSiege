import { ENEMIES } from './monsters';
import {
  ELEMENT_FX,
  LEAP_LEVEL,
  MAX_WEAPON_LEVEL,
  StatKey,
  WEAPONS,
  WEAPON_IDS,
  describeUpgrade,
  ignite,
  starOrbit,
  weaponStats,
} from './weapons';

const LEVELS = [2, 3, 4, 5, 6];
const LOWER_IS_BETTER: StatKey[] = ['cooldownMs'];

describe('weapon upgrades', () => {
  it.each(WEAPON_IDS)('%s improves on every level and never loses anything', (id) => {
    LEVELS.forEach((level) => {
      const from = weaponStats(id, level - 1);
      const to = weaponStats(id, level);
      const keys = Object.keys(to) as StatKey[];
      const gains = keys.filter((key) => from[key] !== to[key]);
      expect(gains.length).toBeGreaterThan(0);
      gains.forEach((key) => {
        const better = LOWER_IS_BETTER.includes(key) ? to[key] < from[key] : to[key] > from[key];
        expect(better, `${id} Lv.${level} ${key}`).toBe(true);
      });
    });
  });

  it.each(WEAPON_IDS)('%s gains more than damage at level 3 and a special at level 6', (id) => {
    [LEAP_LEVEL, MAX_WEAPON_LEVEL].forEach((level) => {
      const from = weaponStats(id, level - 1);
      const to = weaponStats(id, level);
      const keys = (Object.keys(to) as StatKey[]).filter((key) => key !== 'damage');
      expect(keys.filter((key) => from[key] !== to[key]).length).toBeGreaterThanOrEqual(2);
    });
    expect(WEAPONS[id].special.name).not.toBe('');
  });

  it('describes exactly the values that change', () => {
    expect(describeUpgrade('bunshot', 2)).toEqual(['傷害 13→15', '射程 +10%']);
    expect(describeUpgrade('honey', 3)).toEqual([
      '每下傷害 7→8',
      '範圍 +36%',
      '持續 2.8→3.4 秒',
      '減速 35%',
    ]);
    expect(describeUpgrade('icicle', 6)).toContain('穿透 5→全部');
    WEAPON_IDS.forEach((id) =>
      LEVELS.forEach((level) =>
        expect(describeUpgrade(id, level).join()).not.toMatch(/NaN|Infinity|undefined/),
      ),
    );
  });
});

describe('honey puddle', () => {
  it('is wide enough that a walking jelly stays in it for over two seconds', () => {
    const { speed, radius } = ENEMIES.jelly;
    const path = 2 * (weaponStats('honey', 1).area + radius);
    expect(path / speed).toBeGreaterThan(2);
  });
});

describe('star ring', () => {
  it('sweeps every distance from the player to its edge at every level', () => {
    for (let level = 1; level <= MAX_WEAPON_LEVEL; level += 1) {
      const { area, size } = weaponStats('starRing', level);
      const orbits = Array.from({ length: 300 }, (_, i) => starOrbit(area, size, i * 10));
      const body = ENEMIES.jelly.radius;
      expect(Math.min(...orbits) - size - body).toBeLessThanOrEqual(0);
      expect(Math.max(...orbits) + size).toBeCloseTo(area, 0);
    }
  });
});

describe('burn', () => {
  const fresh = () => ({ burnUntil: 0, burnTickAt: 0, burnBasis: 0 });

  it('still ticks when fire hits land faster than the burn interval', () => {
    const enemy = fresh();
    for (let now = 0; now <= 900; now += 300) {
      ignite(enemy, now, 10);
    }
    expect(enemy.burnTickAt).toBe(ELEMENT_FX.burnTickMs);
    expect(enemy.burnUntil).toBe(900 + ELEMENT_FX.burnMs);
  });

  it('keeps the stronger burn until it runs out', () => {
    const enemy = fresh();
    ignite(enemy, 0, 30);
    ignite(enemy, 500, 5);
    expect(enemy.burnBasis).toBe(30);
    ignite(enemy, 500 + ELEMENT_FX.burnMs, 5);
    expect(enemy.burnBasis).toBe(5);
  });
});
