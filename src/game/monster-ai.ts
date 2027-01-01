import Phaser from 'phaser';
import { AttackDef, BOSS, ENEMIES, EnemyDef, EnemyKind, isBoss } from './monsters';
import { ENEMY_TEXTURE_SCALE, FOE_SHOT_TEXTURE } from './monster-textures';

interface ActiveAttack {
  def: AttackDef;
  phase: 'windup' | 'charge';
  startedAt: number;
  endsAt: number;
  angle: number;
  targetX: number;
  targetY: number;
}

export interface EnemySprite extends Phaser.Physics.Arcade.Sprite {
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  wobble: number;
  frozenUntil: number;
  flashUntil: number;
  starFxAt: number;
  burnUntil: number;
  burnTickAt: number;
  burnBasis: number;
  chillUntil: number;
  chillBasis: number;
  slowUntil: number;
  slowScale: number;
  stunUntil: number;
  pushUntil: number;
  pushX: number;
  pushY: number;
  uid: number;
  attack: ActiveAttack | null;
  attackIndex: number;
  nextAttackAt: number;
  retreatUntil: number;
}

/** 地面警示。damage 為 0 的只是提示，不會造成傷害。 */
interface Hazard {
  shape: 'circle' | 'line';
  x: number;
  y: number;
  radius: number;
  length: number;
  angle: number;
  startAt: number;
  fireAt: number;
  damage: number;
  /** 出招的怪物死掉時警示一起取消；null 代表已經脫離本體。 */
  ownerUid: number | null;
}

interface FoeShot extends Phaser.Physics.Arcade.Sprite {
  damage: number;
  until: number;
}

export interface Arena {
  readonly player: Phaser.Physics.Arcade.Sprite;
  readonly enemies: Phaser.Physics.Arcade.Group;
  now(): number;
  damagePlayer(raw: number): void;
  spawnMinion(kind: EnemyKind, x: number, y: number): void;
}

const DANGER = 0xff3d6a;
const CUE = 0xffc14d;
const PLAYER_HIT_RADIUS = 18;
const FOE_SHOT_LIFE_MS = 3200;
const FLEE_MS = 900;
/** 跳躍落地前的騰空時間。 */
const LEAP_MS = 380;

/** 怪物的移動、出招、警示、彈幕與頭頂血條。時間一律用遊戲內經過時間，升級選單暫停時會一起停。 */
export class MonsterAi {
  readonly shots: Phaser.Physics.Arcade.Group;
  private hazards: Hazard[] = [];
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly arena: Arena,
  ) {
    this.ground = scene.add.graphics().setDepth(2);
    this.bars = scene.add.graphics().setDepth(7);
    this.shots = scene.physics.add.group({ maxSize: 90 });
    scene.physics.add.overlap(arena.player, this.shots, (_player, shot) => {
      const foeShot = shot as FoeShot;
      if (foeShot.active) {
        arena.damagePlayer(foeShot.damage);
        foeShot.disableBody(true, true);
      }
    });
  }

  reset(enemy: EnemySprite): void {
    enemy.attack = null;
    enemy.attackIndex = 0;
    enemy.nextAttackAt = this.arena.now() + 700 + Math.random() * 900;
    enemy.retreatUntil = 0;
  }

  /** 凍結時把招式和警示往後延，解凍後接著出招，不會瞬間爆發。 */
  hold(enemy: EnemySprite, delta: number): void {
    enemy.setVelocity(0, 0);
    enemy.nextAttackAt += delta;
    if (enemy.attack) {
      enemy.attack.startedAt += delta;
      enemy.attack.endsAt += delta;
    }
    this.hazards.forEach((hazard) => {
      if (hazard.ownerUid === enemy.uid) {
        hazard.startAt += delta;
        hazard.fireAt += delta;
      }
    });
  }

  think(enemy: EnemySprite, delta: number, speedScale: number): void {
    const def = ENEMIES[enemy.kind];
    enemy.wobble += delta / 180;
    if (enemy.attack) {
      this.runAttack(enemy, def, enemy.attack);
    } else if (!this.startAttack(enemy, def)) {
      this.move(enemy, def, speedScale);
    }
    if (enemy.active) {
      this.animate(enemy, def);
    }
  }

  touchDamage(enemy: EnemySprite): number {
    const attack = enemy.attack;
    return attack?.phase === 'charge' && attack.def.type === 'charge'
      ? attack.def.damage
      : ENEMIES[enemy.kind].damage;
  }

  onTouch(enemy: EnemySprite): void {
    if (ENEMIES[enemy.kind].move === 'flutter') {
      enemy.retreatUntil = this.arena.now() + FLEE_MS;
    }
  }

  onKilled(enemy: EnemySprite): void {
    this.hazards = this.hazards.filter((hazard) => hazard.ownerUid !== enemy.uid);
    const blast = ENEMIES[enemy.kind].deathBlast;
    if (blast) {
      this.addCircle(enemy.x, enemy.y, blast.radius, blast.fuseMs, blast.damage, null);
    }
  }

  popShots(x: number, y: number, radius: number): void {
    this.shots.getChildren().forEach((child) => {
      const shot = child as FoeShot;
      if (shot.active && Phaser.Math.Distance.Between(x, y, shot.x, shot.y) <= radius) {
        shot.disableBody(true, true);
      }
    });
  }

  clear(): void {
    this.hazards = [];
    this.shots.getChildren().forEach((shot) => (shot as FoeShot).disableBody(true, true));
    this.ground.clear();
  }

  update(): void {
    const now = this.arena.now();
    const due = this.hazards.filter((hazard) => now >= hazard.fireAt);
    this.hazards = this.hazards.filter((hazard) => now < hazard.fireAt);
    due.forEach((hazard) => this.detonate(hazard));
    this.shots.getChildren().forEach((child) => {
      const shot = child as FoeShot;
      if (shot.active && now >= shot.until) {
        shot.disableBody(true, true);
      }
    });
    this.drawHazards(now);
    this.drawBars();
  }

  private startAttack(enemy: EnemySprite, def: EnemyDef): boolean {
    const now = this.arena.now();
    if (def.attacks.length === 0 || now < enemy.nextAttackAt) {
      return false;
    }
    const dist = this.distanceToPlayer(enemy);
    const offset = def.attacks.findIndex(
      (_, i) => dist <= def.attacks[(enemy.attackIndex + i) % def.attacks.length].range,
    );
    if (offset < 0) {
      return false;
    }
    const index = (enemy.attackIndex + offset) % def.attacks.length;
    const attack = def.attacks[index];
    const { x, y } = this.playerSpot();
    enemy.attackIndex = index + 1;
    enemy.attack = {
      def: attack,
      phase: 'windup',
      startedAt: now,
      endsAt: now + attack.windupMs,
      angle: Phaser.Math.Angle.Between(enemy.x, enemy.y, x, y),
      targetX: x,
      targetY: y,
    };
    enemy.setVelocity(0, 0);
    this.warn(enemy, def, enemy.attack);
    return true;
  }

  private warn(enemy: EnemySprite, def: EnemyDef, active: ActiveAttack): void {
    const attack = active.def;
    const now = this.arena.now();
    switch (attack.type) {
      case 'charge':
        this.hazards.push({
          shape: 'line',
          x: enemy.x,
          y: enemy.y,
          radius: def.radius,
          length: (attack.speed * attack.durationMs) / 1000 + def.radius,
          angle: active.angle,
          startAt: now,
          fireAt: active.endsAt,
          damage: 0,
          ownerUid: enemy.uid,
        });
        return;
      case 'slam': {
        const x = attack.leap ? active.targetX : enemy.x;
        const y = attack.leap ? active.targetY : enemy.y;
        this.addCircle(x, y, attack.radius, attack.windupMs, attack.damage, enemy.uid);
        return;
      }
      case 'explode':
        if (def.deathBlast) {
          this.addCircle(
            enemy.x,
            enemy.y,
            def.deathBlast.radius,
            attack.windupMs,
            def.deathBlast.damage,
            enemy.uid,
          );
        }
        return;
      case 'rain': {
        const count = this.boosted(enemy, attack.count);
        for (let i = 0; i < count; i += 1) {
          const spread = i === 0 ? 0 : attack.scatter * (0.35 + Math.random() * 0.65);
          const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
          this.addCircle(
            active.targetX + Math.cos(angle) * spread,
            active.targetY + Math.sin(angle) * spread,
            attack.radius,
            attack.windupMs + i * 90,
            attack.damage,
            enemy.uid,
          );
        }
        return;
      }
      default:
        this.addCircle(enemy.x, enemy.y, def.radius + 30, attack.windupMs, 0, enemy.uid);
    }
  }

  private runAttack(enemy: EnemySprite, def: EnemyDef, active: ActiveAttack): void {
    const attack = active.def;
    const now = this.arena.now();
    if (active.phase === 'windup' && now < active.endsAt) {
      const left = active.endsAt - now;
      if (attack.type === 'slam' && attack.leap && left <= LEAP_MS) {
        const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, active.targetX, active.targetY);
        this.scene.physics.moveTo(
          enemy,
          active.targetX,
          active.targetY,
          (dist / Math.max(left, 16)) * 1000,
        );
      } else {
        enemy.setVelocity(0, 0);
      }
      return;
    }
    if (active.phase === 'windup' && attack.type === 'charge') {
      active.phase = 'charge';
      active.startedAt = now;
      active.endsAt = now + attack.durationMs;
      this.scene.physics.velocityFromRotation(
        active.angle,
        attack.speed,
        enemy.body!.velocity as Phaser.Math.Vector2,
      );
      return;
    }
    if (active.phase === 'charge' && now < active.endsAt) {
      return;
    }
    enemy.setVelocity(0, 0);
    enemy.attack = null;
    enemy.nextAttackAt =
      now +
      attack.cooldownMs *
        (this.enraged(enemy) ? BOSS.enrageCooldownScale : 1) *
        (0.9 + Math.random() * 0.2);
    this.release(enemy, def, active);
  }

  private release(enemy: EnemySprite, def: EnemyDef, active: ActiveAttack): void {
    const attack = active.def;
    if (attack.type === 'shoot') {
      const { x, y } = this.playerSpot();
      const aim = Phaser.Math.Angle.Between(enemy.x, enemy.y, x, y);
      const count = this.boosted(enemy, attack.count);
      for (let i = 0; i < count; i += 1) {
        this.fire(enemy, aim + (i - (count - 1) / 2) * attack.spread, attack.speed, attack.damage);
      }
    } else if (attack.type === 'ring') {
      const count = this.boosted(enemy, attack.count);
      for (let i = 0; i < count; i += 1) {
        this.fire(
          enemy,
          active.angle + (Math.PI * 2 * (i + 0.5)) / count,
          attack.speed,
          attack.damage,
        );
      }
    } else if (attack.type === 'summon') {
      const count = this.boosted(enemy, attack.count);
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count;
        const reach = def.radius + 24;
        this.arena.spawnMinion(
          attack.kind,
          enemy.x + Math.cos(angle) * reach,
          enemy.y + Math.sin(angle) * reach,
        );
      }
    } else if (attack.type === 'explode') {
      this.hazards.forEach((hazard) => {
        if (hazard.ownerUid === enemy.uid) {
          hazard.ownerUid = null;
        }
      });
      enemy.disableBody(true, true);
    }
  }

  private move(enemy: EnemySprite, def: EnemyDef, speedScale: number): void {
    const { x, y } = this.playerSpot();
    const dist = this.distanceToPlayer(enemy);
    let speed = def.speed * speedScale;
    let tx = x;
    let ty = y;
    if (def.move === 'hop') {
      speed *= Math.max(0.2, Math.sin(enemy.wobble) * 2.6);
    } else if (def.move === 'flutter') {
      if (this.arena.now() < enemy.retreatUntil) {
        tx = enemy.x * 2 - x;
        ty = enemy.y * 2 - y;
      } else {
        tx += Math.cos(enemy.wobble) * 90;
        ty += Math.sin(enemy.wobble * 1.4) * 70;
      }
    } else if (def.move === 'kite') {
      const range = def.attacks[0].range;
      if (dist < range * 0.55) {
        tx = enemy.x * 2 - x;
        ty = enemy.y * 2 - y;
      } else if (dist < range * 0.85) {
        const side = enemy.uid % 2 === 0 ? 1 : -1;
        tx = enemy.x - (y - enemy.y) * side;
        ty = enemy.y + (x - enemy.x) * side;
        speed *= 0.6;
      }
    } else if (isBoss(enemy.kind) && dist > BOSS.catchUpRange) {
      speed *= BOSS.catchUpScale;
    }
    this.scene.physics.moveTo(enemy, tx, ty, speed);
  }

  private animate(enemy: EnemySprite, def: EnemyDef): void {
    const base = 1 / ENEMY_TEXTURE_SCALE;
    const flap =
      def.move === 'flutter' ? Math.sin(enemy.wobble * 4) * 0.12 : Math.sin(enemy.wobble) * 0.06;
    let swell = 1;
    if (enemy.attack?.phase === 'windup') {
      const { startedAt, endsAt, def: attack } = enemy.attack;
      const progress = Phaser.Math.Clamp(
        (this.arena.now() - startedAt) / (endsAt - startedAt),
        0,
        1,
      );
      swell = 1 + progress * (attack.type === 'explode' ? 0.3 : 0.1);
    }
    enemy.setScale(base * swell * (1 - flap), base * swell * (1 + flap));
  }

  private fire(enemy: EnemySprite, angle: number, speed: number, damage: number): void {
    const shot = this.shots.get(enemy.x, enemy.y, FOE_SHOT_TEXTURE) as FoeShot | null;
    if (!shot) {
      return;
    }
    shot.enableBody(true, enemy.x, enemy.y, true, true);
    shot.damage = damage;
    shot.until = this.arena.now() + FOE_SHOT_LIFE_MS;
    shot.setDepth(6).setScale(0.5);
    shot.setCircle(16, shot.width / 2 - 16, shot.height / 2 - 16);
    this.scene.physics.velocityFromRotation(
      angle,
      speed,
      shot.body!.velocity as Phaser.Math.Vector2,
    );
  }

  private detonate(hazard: Hazard): void {
    if (hazard.damage <= 0) {
      return;
    }
    const { x, y } = this.playerSpot();
    if (
      Phaser.Math.Distance.Between(hazard.x, hazard.y, x, y) <=
      hazard.radius + PLAYER_HIT_RADIUS
    ) {
      this.arena.damagePlayer(hazard.damage);
    }
    const blast = this.scene.add
      .circle(hazard.x, hazard.y, hazard.radius, DANGER, 0.5)
      .setStrokeStyle(5, 0xffe3ea, 1)
      .setDepth(4);
    this.scene.tweens.add({
      targets: blast,
      alpha: 0,
      scale: 1.12,
      duration: 260,
      onComplete: () => blast.destroy(),
    });
    if (hazard.radius >= 100) {
      this.scene.cameras.main.shake(120, 0.005);
    }
  }

  private addCircle(
    x: number,
    y: number,
    radius: number,
    delayMs: number,
    damage: number,
    ownerUid: number | null,
  ): void {
    const now = this.arena.now();
    this.hazards.push({
      shape: 'circle',
      x,
      y,
      radius,
      length: 0,
      angle: 0,
      startAt: now,
      fireAt: now + delayMs,
      damage,
      ownerUid,
    });
  }

  private drawHazards(now: number): void {
    const g = this.ground;
    g.clear();
    this.hazards.forEach((hazard) => {
      const progress = Phaser.Math.Clamp(
        (now - hazard.startAt) / (hazard.fireAt - hazard.startAt),
        0,
        1,
      );
      if (hazard.shape === 'line') {
        g.fillStyle(DANGER, 0.2).fillPoints(lane(hazard, 1), true);
        g.fillStyle(DANGER, 0.38).fillPoints(lane(hazard, progress), true);
        g.lineStyle(3, 0xffe3ea, 0.85).strokePoints(lane(hazard, 1), true, true);
        return;
      }
      if (hazard.damage <= 0) {
        g.lineStyle(4, CUE, 0.35 + progress * 0.6).strokeCircle(
          hazard.x,
          hazard.y,
          hazard.radius * (1.5 - progress * 0.5),
        );
        g.fillStyle(CUE, 0.1 + progress * 0.18).fillCircle(hazard.x, hazard.y, hazard.radius);
        return;
      }
      g.fillStyle(DANGER, 0.2).fillCircle(hazard.x, hazard.y, hazard.radius);
      g.fillStyle(DANGER, 0.38).fillCircle(hazard.x, hazard.y, hazard.radius * progress);
      g.lineStyle(3, 0xffe3ea, 0.85).strokeCircle(hazard.x, hazard.y, hazard.radius);
    });
  }

  private drawBars(): void {
    const g = this.bars;
    g.clear();
    this.arena.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      const def = ENEMIES[enemy.kind];
      const big = def.tier !== 'normal';
      const width = Math.max(26, def.radius * 2.1);
      const height = big ? 8 : 5;
      const x = enemy.x - width / 2;
      const y = enemy.y - def.size / 2 - height - 5;
      const ratio = Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1);
      g.fillStyle(0x1b1028, 0.85).fillRect(x - 1.5, y - 1.5, width + 3, height + 3);
      g.fillStyle(
        big ? 0xff5c8a : ratio > 0.5 ? 0x9dffb0 : ratio > 0.25 ? 0xffd36b : 0xff8b9a,
        1,
      ).fillRect(x, y, width * ratio, height);
    });
  }

  private enraged(enemy: EnemySprite): boolean {
    return enemy.kind === 'bigBoss' && enemy.hp < enemy.maxHp * BOSS.enrageBelow;
  }

  private boosted(enemy: EnemySprite, count: number): number {
    return this.enraged(enemy) ? Math.round(count * BOSS.enrageCountBonus) : count;
  }

  private playerSpot(): { x: number; y: number } {
    return this.arena.player.body!.center;
  }

  private distanceToPlayer(enemy: EnemySprite): number {
    const { x, y } = this.playerSpot();
    return Phaser.Math.Distance.Between(enemy.x, enemy.y, x, y);
  }
}

function lane(hazard: Hazard, progress: number): Phaser.Math.Vector2[] {
  const dx = Math.cos(hazard.angle);
  const dy = Math.sin(hazard.angle);
  const length = hazard.length * progress;
  const corner = (along: number, side: number) =>
    new Phaser.Math.Vector2(
      hazard.x + dx * along - dy * hazard.radius * side,
      hazard.y + dy * along + dx * hazard.radius * side,
    );
  return [corner(0, 1), corner(length, 1), corner(length, -1), corner(0, -1)];
}
