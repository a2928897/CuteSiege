import { BOSS_KINDS, ENEMIES, EnemyKind, SPAWN, SPAWN_TABLE, enemyMaxHp } from './monsters';
import { SpawnDirector, pickEnemyKind, spawnPaceMs } from './spawn-director';

const MINUTE = 60000;

function track() {
  const director = new SpawnDirector();
  const spawned: EnemyKind[] = [];
  const tick = (kills: number, elapsedMs: number, room = true) =>
    director.spawnDueBosses(kills, elapsedMs, (kind) => {
      if (room) {
        spawned.push(kind);
      }
      return room;
    });
  return { spawned, tick };
}

describe('SpawnDirector', () => {
  it('spawns one mini-boss at every 100 kills', () => {
    const { spawned, tick } = track();
    for (let kills = 0; kills <= 350; kills += 1) {
      tick(kills, 0);
      tick(kills, 0);
      expect(spawned.length).toBe(Math.floor(kills / 100));
    }
    expect(spawned).toEqual(['miniBoss', 'miniBoss', 'miniBoss']);
  });

  it('keeps every mini-boss when one frame jumps past several thresholds', () => {
    const { spawned, tick } = track();
    tick(99, 0);
    tick(304, 0);
    tick(304, 0);
    expect(spawned).toEqual(['miniBoss', 'miniBoss', 'miniBoss']);
  });

  it('holds a boss that had no room and spawns it once later', () => {
    const { spawned, tick } = track();
    tick(100, 8 * MINUTE, false);
    tick(101, 8 * MINUTE + 16, false);
    expect(spawned).toEqual([]);
    tick(101, 8 * MINUTE + 32);
    tick(102, 8 * MINUTE + 48);
    expect(spawned).toEqual(['bigBoss', 'miniBoss']);
  });

  it('spawns a big boss at 8 minutes and every 8 minutes after', () => {
    const { spawned, tick } = track();
    tick(0, 8 * MINUTE - 1);
    expect(spawned).toEqual([]);
    tick(0, 8 * MINUTE);
    tick(0, 16 * MINUTE - 1);
    expect(spawned).toEqual(['bigBoss']);
    tick(0, 16 * MINUTE + 5);
    tick(0, 24 * MINUTE);
    expect(spawned).toEqual(['bigBoss', 'bigBoss', 'bigBoss']);
  });
});

describe('regular spawns', () => {
  it('only offers monsters whose start time has passed', () => {
    for (const entry of SPAWN_TABLE) {
      const before = new Set(
        Array.from({ length: 100 }, (_, i) =>
          pickEnemyKind(
            entry.fromMs - 1,
            () => 0,
            () => i / 100,
          ),
        ),
      );
      const after = new Set(
        Array.from({ length: 100 }, (_, i) =>
          pickEnemyKind(
            entry.fromMs,
            () => 0,
            () => i / 100,
          ),
        ),
      );
      expect(after.has(entry.kind)).toBe(true);
      if (entry.fromMs > 0) {
        expect(before.has(entry.kind)).toBe(false);
      }
    }
  });

  it('skips a monster that is at its alive limit', () => {
    const picks = Array.from({ length: 100 }, (_, i) =>
      pickEnemyKind(
        5 * MINUTE,
        () => 99,
        () => i / 100,
      ),
    );
    const limited = SPAWN_TABLE.filter((entry) => entry.maxAlive !== undefined).map(
      (entry) => entry.kind,
    );
    expect(picks.some((kind) => limited.includes(kind))).toBe(false);
  });

  it('never sends a boss through the regular pool', () => {
    expect(SPAWN_TABLE.some((entry) => BOSS_KINDS.includes(entry.kind))).toBe(false);
  });

  it('speeds up over time and eases off during the big boss', () => {
    expect(spawnPaceMs(0, false)).toBe(SPAWN.paceStartMs);
    expect(spawnPaceMs(5 * MINUTE, false)).toBe(SPAWN.paceMinMs);
    expect(spawnPaceMs(8 * MINUTE, true)).toBe(SPAWN.paceMinMs * SPAWN.bigBossPaceScale);
  });
});

describe('monster tuning', () => {
  it('ranks boss health above elites and the big boss above the mini-boss', () => {
    const at = 8 * MINUTE;
    expect(enemyMaxHp('miniBoss', at)).toBeGreaterThan(enemyMaxHp('elite', at) * 2);
    expect(enemyMaxHp('bigBoss', at)).toBeGreaterThan(enemyMaxHp('miniBoss', at) * 3);
    expect(enemyMaxHp('bigBoss', at)).toBe(ENEMIES.bigBoss.hp);
    expect(enemyMaxHp('bigBoss', 2 * at)).toBeGreaterThan(ENEMIES.bigBoss.hp);
  });

  it('warns for at least 600 ms before every special attack', () => {
    for (const def of Object.values(ENEMIES)) {
      def.attacks.forEach((attack) => expect(attack.windupMs).toBeGreaterThanOrEqual(600));
      expect(def.deathBlast?.fuseMs ?? 600).toBeGreaterThanOrEqual(600);
    }
  });
});
