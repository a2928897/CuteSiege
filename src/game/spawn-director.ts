import { EnemyKind, SPAWN, SPAWN_TABLE } from './monsters';

type Rng = () => number;

/**
 * 記錄已經出過幾隻王，用累計擊殺與時間算出還欠幾隻。
 * 一次跨過多個門檻、或當下沒有空位時，欠的王會留到下一次補出，不會遺失也不會重複。
 */
export class SpawnDirector {
  private miniBosses = 0;
  private bigBosses = 0;

  /** trySpawn 回傳 false 代表這次沒生成，下次再試。 */
  spawnDueBosses(kills: number, elapsedMs: number, trySpawn: (kind: EnemyKind) => boolean): void {
    while (this.bigBosses < Math.floor(elapsedMs / SPAWN.bigBossEveryMs)) {
      if (!trySpawn('bigBoss')) {
        return;
      }
      this.bigBosses += 1;
    }
    while (this.miniBosses < Math.floor(kills / SPAWN.miniBossEveryKills)) {
      if (!trySpawn('miniBoss')) {
        return;
      }
      this.miniBosses += 1;
    }
  }
}

export function spawnPaceMs(elapsedMs: number, bigBossAlive: boolean): number {
  const pace = Math.max(SPAWN.paceMinMs, SPAWN.paceStartMs - elapsedMs / SPAWN.paceRampMs);
  return bigBossAlive ? pace * SPAWN.bigBossPaceScale : pace;
}

export function pickEnemyKind(
  elapsedMs: number,
  aliveOf: (kind: EnemyKind) => number,
  rng: Rng = Math.random,
): EnemyKind {
  const open = SPAWN_TABLE.filter(
    (entry) =>
      elapsedMs >= entry.fromMs &&
      (entry.maxAlive === undefined || aliveOf(entry.kind) < entry.maxAlive),
  );
  let roll = rng() * open.reduce((sum, entry) => sum + entry.weight, 0);
  for (const entry of open) {
    roll -= entry.weight;
    if (roll < 0) {
      return entry.kind;
    }
  }
  return 'jelly';
}
