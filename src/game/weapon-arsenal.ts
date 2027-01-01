import Phaser from 'phaser';
import { ELEMENTS, ElementId } from './catalog';
import { EnemySprite } from './monster-ai';
import { ENEMIES, isBoss } from './monsters';
import {
  ELEMENT_FX,
  SPECIALS,
  WeaponId,
  WeaponStats,
  hasSpecial,
  starOrbit,
  weaponStats,
} from './weapons';

type ShotMode = 'straight' | 'homing' | 'bounce' | 'boomerang';

interface ShotSprite extends Phaser.Physics.Arcade.Sprite {
  damage: number;
  life: number;
  trailAt: number;
  pierceLeft: number;
  hitIds: number[];
  mode: ShotMode;
  element: ElementId | null;
  color: number;
  speed: number;
  heading: number;
  /** 特殊能力、碎片等附帶的發射物，命中不另外給經驗。 */
  minor: boolean;
  /** 還沒用掉的 6 級命中效果。 */
  onHit: 'blast' | 'shards' | 'split' | null;
  phase: 'out' | 'hover' | 'back';
  phaseUntil: number;
  hover: boolean;
  tickAt: number;
}

interface ShotOptions {
  texture: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  range: number;
  size: number;
  damage: number;
  element: ElementId | null;
  color: number;
  mode?: ShotMode;
  pierce?: number;
  minor?: boolean;
  onHit?: ShotSprite['onHit'];
  hover?: boolean;
  ignore?: number[];
}

interface Puddle {
  x: number;
  y: number;
  radius: number;
  bornAt: number;
  until: number;
  nextTick: number;
  damage: number;
  slow: number;
  bursts: boolean;
}

interface Cloud {
  x: number;
  y: number;
  nextTick: number;
  view: Phaser.GameObjects.Image;
}

/** 瞬間範圍攻擊的圈，畫面上的半徑就是判定半徑。 */
interface Blast {
  x: number;
  y: number;
  radius: number;
  color: number;
  from: number;
  until: number;
}

export interface HitOptions {
  quiet?: boolean;
  element?: ElementId | null;
  plain?: boolean;
  chain?: boolean;
  applyStatus?: boolean;
  /** 附帶傷害，不給命中經驗。 */
  minor?: boolean;
}

export interface WeaponFx {
  flash(x: number, y: number, color: number, scale: number): void;
  burst(x: number, y: number, color: number, count: number): void;
  trail(x: number, y: number, color: number, count: number): void;
  ghost(shot: Phaser.GameObjects.Sprite, color: number): void;
  muzzle(element: ElementId, angle: number): void;
  shake(durationMs: number, intensity: number): void;
}

export interface ArsenalHost {
  readonly player: Phaser.Physics.Arcade.Sprite;
  readonly enemies: Phaser.Physics.Arcade.Group;
  readonly fx: WeaponFx;
  now(): number;
  might(): number;
  /** 武器速度倍率，1 是沒有加成。 */
  haste(): number;
  levels(): Partial<Record<WeaponId, number>>;
  element(id: WeaponId): ElementId;
  hit(enemy: EnemySprite, damage: number, options: HitOptions): void;
  popFoeShots(x: number, y: number, radius: number): void;
}

/** core 是原圖裡看得到的半徑，tip 是中心到尖端的距離；判定圓放在尖端，和畫面一致。 */
const SHOT_ART: Record<string, { core: number; tip: number }> = {
  shot: { core: 13, tip: 13 },
  needle: { core: 8, tip: 22 },
  boomerang: { core: 17, tip: 17 },
  icicle: { core: 10, tip: 22 },
  macaron: { core: 14, tip: 14 },
  berry: { core: 7, tip: 7 },
  shard: { core: 7, tip: 7 },
};

const SHOT_SPEED = {
  bunshot: 360,
  needle: 480,
  boomerang: 320,
  icicle: 420,
  macaron: 340,
  berry: 380,
  shard: 340,
} as const;

const MAX_SHOTS = 160;
/** 在怪物的紅色警示（2）下面，武器的圈不會蓋住要躲的範圍。 */
const ZONE_DEPTH = 1.5;
const STAR_CORE = 16;
const COTTON_CORE = 18;
const PUDDLE_TICK_MS = 400;
const DROP_MS = 220;
const SLOW_LINGER_MS = 500;
const PUSH_MS = 160;
const PULL_MS = 300;
const BLAST_MS = 320;
const BOUNCE_RANGE = 200;
const TWIN_SPREAD = 0.12;
const BOOMERANG_SPREAD = 0.55;

/** 所有武器的發射、範圍、特殊能力與畫面。數值全部來自 weapons.ts，時間用遊戲內經過時間。 */
export class WeaponArsenal {
  readonly shots: Phaser.Physics.Arcade.Group;
  puddles: Puddle[] = [];
  private readonly timers: Partial<Record<WeaponId, number>> = {};
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;
  private blasts: Blast[] = [];
  private queue: { at: number; run: () => void }[] = [];
  private stars: Phaser.GameObjects.Image[] = [];
  private starSpin = 0;
  private starTrailAt = 0;
  private puffs: Phaser.GameObjects.Image[] = [];
  private clouds: Cloud[] = [];
  private cottonAt = 0;
  private candyCasts = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: ArsenalHost,
  ) {
    this.ground = scene.add.graphics().setDepth(ZONE_DEPTH);
    this.rings = scene.add.graphics().setDepth(6);
    this.shots = scene.physics.add.group({ maxSize: MAX_SHOTS });
    scene.physics.add.overlap(this.shots, host.enemies, (shot, enemy) => {
      this.onShotHit(shot as ShotSprite, enemy as EnemySprite);
    });
  }

  update(delta: number): void {
    this.runQueue();
    const scaled = delta * this.host.haste();
    this.fireWhenReady('bunshot', scaled, (stats, special) =>
      this.volley('bunshot', 'shot', stats, {
        spread: TWIN_SPREAD,
        onHit: special ? 'blast' : null,
      }),
    );
    this.fireWhenReady('needle', scaled, (stats, special) =>
      this.volley('needle', 'needle', stats, {
        spread: TWIN_SPREAD,
        mode: special ? 'homing' : 'straight',
      }),
    );
    this.fireWhenReady('icicle', scaled, (stats, special) =>
      this.volley('icicle', 'icicle', stats, { onHit: special ? 'shards' : null }),
    );
    this.fireWhenReady('macaron', scaled, (stats, special) =>
      this.volley('macaron', 'macaron', stats, { mode: 'bounce', onHit: special ? 'split' : null }),
    );
    this.fireWhenReady('boomerang', scaled, (stats, special) =>
      this.volley('boomerang', 'boomerang', stats, {
        spread: BOOMERANG_SPREAD,
        mode: 'boomerang',
        hover: special,
      }),
    );
    this.fireWhenReady('berry', scaled, (stats, special) => this.fireBerry(stats, special));
    this.fireWhenReady('bubble', scaled, (stats, special) => this.fireBubble(stats, special));
    this.fireWhenReady('honey', scaled, (stats, special) => this.fireHoney(stats, special));
    this.fireWhenReady('candyRain', scaled, (stats, special) => this.fireCandy(stats, special));
    this.fireWhenReady('caramel', scaled, (stats, special) => this.fireCaramel(stats, special));
    this.updateStarRing(delta);
    this.updateCotton(delta);
    this.updatePuddles();
    this.updateShots(delta);
    this.drawGround();
  }

  /** 冰屬性擊倒敵人時迸出的碎片。 */
  iceShards(x: number, y: number, basis: number): void {
    const ignore = new Set<number>();
    for (let i = 0; i < 3; i += 1) {
      const target = this.nearest(x, y, 256, ignore);
      if (!target) {
        return;
      }
      ignore.add(target.uid);
      this.launchShard(x, y, angleTo({ x, y }, target), basis * ELEMENT_FX.shardRatio);
    }
  }

  nearest(x: number, y: number, range: number, ignore?: ReadonlySet<number>): EnemySprite | null {
    let best: EnemySprite | null = null;
    let bestDist = range;
    this.eachEnemy((enemy) => {
      if (ignore?.has(enemy.uid)) {
        return;
      }
      const dist = edgeDistance(x, y, enemy);
      if (dist <= bestDist) {
        best = enemy;
        bestDist = dist;
      }
    });
    return best;
  }

  private power(stats: WeaponStats): number {
    return stats.damage * this.host.might();
  }

  private levelOf(id: WeaponId): number {
    return this.host.levels()[id] ?? 0;
  }

  /** fire 回傳 false 代表射程內沒有目標，保持待發，敵人一進射程就出手。 */
  private fireWhenReady(
    id: WeaponId,
    scaledDelta: number,
    fire: (stats: WeaponStats, special: boolean) => boolean,
  ): void {
    const level = this.levelOf(id);
    if (level <= 0) {
      return;
    }
    const stats = weaponStats(id, level);
    const timer = (this.timers[id] ?? 0) + scaledDelta;
    const fired = timer >= stats.cooldownMs && fire(stats, hasSpecial(level));
    this.timers[id] = Math.min(fired ? timer - stats.cooldownMs : timer, stats.cooldownMs);
  }

  private volley(
    id: 'bunshot' | 'needle' | 'icicle' | 'macaron' | 'boomerang' | 'berry',
    texture: string,
    stats: WeaponStats,
    options: {
      spread?: number;
      mode?: ShotMode;
      onHit?: ShotSprite['onHit'];
      hover?: boolean;
    },
  ): boolean {
    const { player } = this.host;
    const target = this.nearest(player.x, player.y, stats.range);
    if (!target) {
      return false;
    }
    const element = this.host.element(id);
    const aim = angleTo(player, target);
    for (let i = 0; i < stats.count; i += 1) {
      this.launch({
        texture,
        x: player.x,
        y: player.y,
        angle: aim + (i - (stats.count - 1) / 2) * (options.spread ?? 0),
        speed: SHOT_SPEED[id],
        range: stats.range,
        size: stats.size,
        damage: this.power(stats),
        element,
        color: ELEMENTS[element].color,
        pierce: stats.pierce,
        mode: options.mode,
        onHit: options.onHit,
        hover: options.hover,
      });
    }
    this.host.fx.muzzle(element, aim);
    return true;
  }

  private fireBerry(stats: WeaponStats, special: boolean): boolean {
    if (!this.volley('berry', 'berry', stats, { spread: 0.13 })) {
      return false;
    }
    if (special) {
      const { player } = this.host;
      const element = this.host.element('berry');
      const { count, ratio } = SPECIALS.berry;
      const turn = Math.random() * Math.PI;
      for (let i = 0; i < count; i += 1) {
        this.launch({
          texture: 'berry',
          x: player.x,
          y: player.y,
          angle: turn + (Math.PI * 2 * i) / count,
          speed: SHOT_SPEED.berry,
          range: stats.range,
          size: stats.size,
          damage: this.power(stats) * ratio,
          element,
          color: ELEMENTS[element].color,
          minor: true,
        });
      }
    }
    return true;
  }

  private fireBubble(stats: WeaponStats, special: boolean): boolean {
    const { player } = this.host;
    const reach = special ? stats.area * SPECIALS.bubble.areaScale : stats.area;
    if (!this.nearest(player.x, player.y, reach)) {
      return false;
    }
    this.bubbleWave(stats, stats.area, false);
    if (special) {
      this.later(SPECIALS.bubble.delayMs, () => this.bubbleWave(stats, reach, true));
    }
    return true;
  }

  private bubbleWave(stats: WeaponStats, radius: number, pops: boolean): void {
    const { player, fx } = this.host;
    const element = this.host.element('bubble');
    const color = ELEMENTS[element].color;
    const { x, y } = player;
    fx.flash(x, y, color, 1.4);
    fx.burst(x, y, color, 14);
    fx.shake(80, 0.003);
    this.blast(x, y, radius, color);
    if (pops) {
      this.host.popFoeShots(x, y, radius);
    }
    this.hitArea(x, y, radius, this.power(stats), { element, minor: pops }).forEach((enemy) =>
      this.push(enemy, angleTo(player, enemy), stats.knockback, PUSH_MS),
    );
  }

  private fireHoney(stats: WeaponStats, special: boolean): boolean {
    const { player } = this.host;
    const used = new Set<number>();
    for (let i = 0; i < stats.count; i += 1) {
      const target = this.nearest(player.x, player.y, stats.range, used);
      if (!target) {
        return i > 0;
      }
      // 敵人會往玩家走，蜂蜜往前放一點，讓牠走完整灘而不是馬上離開。
      const lead = Math.min(
        stats.area * 0.6,
        Phaser.Math.Distance.Between(player.x, player.y, target.x, target.y),
      );
      const angle = angleTo(target, player);
      const x = target.x + Math.cos(angle) * lead;
      const y = target.y + Math.sin(angle) * lead;
      this.eachEnemy((enemy) => {
        if (edgeDistance(x, y, enemy) <= stats.area) {
          used.add(enemy.uid);
        }
      });
      used.add(target.uid);
      this.toss('honey', player.x, player.y, x, y, 1.2, () =>
        this.puddles.push({
          x,
          y,
          radius: stats.area,
          bornAt: this.host.now(),
          until: this.host.now() + stats.durationMs,
          nextTick: this.host.now(),
          damage: this.power(stats),
          slow: stats.slow,
          bursts: special,
        }),
      );
    }
    return true;
  }

  private updatePuddles(): void {
    const now = this.host.now();
    const element = this.host.element('honey');
    this.puddles = this.puddles.filter((puddle) => {
      const { x, y, radius } = puddle;
      if (now >= puddle.until) {
        if (puddle.bursts) {
          this.blast(x, y, radius, ELEMENTS[element].color);
          this.host.fx.burst(x, y, ELEMENTS[element].color, 10);
          this.hitArea(x, y, radius, puddle.damage * SPECIALS.honey.burstRatio, {
            element,
            minor: true,
          });
        }
        return false;
      }
      if (now >= puddle.nextTick) {
        puddle.nextTick = now + PUDDLE_TICK_MS;
        this.tickArea(x, y, radius, puddle.damage, element, puddle.slow);
      }
      return true;
    });
  }

  private fireCandy(stats: WeaponStats, special: boolean): boolean {
    const { player } = this.host;
    const targets: EnemySprite[] = [];
    this.eachEnemy((enemy) => {
      if (edgeDistance(player.x, player.y, enemy) <= stats.range) {
        targets.push(enemy);
      }
    });
    if (targets.length === 0) {
      return false;
    }
    Phaser.Utils.Array.Shuffle(targets);
    for (let i = 0; i < stats.count; i += 1) {
      const enemy = targets[i % targets.length];
      const scatter = i < targets.length ? 0 : stats.area * 0.6;
      const angle = Math.random() * Math.PI * 2;
      this.dropCandy(
        enemy.x + enemy.body!.velocity.x * (DROP_MS / 1000) + Math.cos(angle) * scatter,
        enemy.y + enemy.body!.velocity.y * (DROP_MS / 1000) + Math.sin(angle) * scatter,
        stats.area,
        this.power(stats),
        false,
      );
    }
    this.candyCasts += 1;
    if (special && this.candyCasts % SPECIALS.candyRain.every === 0) {
      const { area, ratio } = SPECIALS.candyRain;
      const spot = this.densest(stats.range, area) ?? targets[0];
      this.dropCandy(spot.x, spot.y, area, this.power(stats) * ratio, true);
    }
    return true;
  }

  private dropCandy(x: number, y: number, radius: number, damage: number, giant: boolean): void {
    const element = this.host.element('candyRain');
    const color = ELEMENTS[element].color;
    this.toss('candy', x, y - (giant ? 320 : 130), x, y, giant ? 5 : radius / 24, () => {
      this.blast(x, y, radius, color);
      this.host.fx.flash(x, y, color, giant ? 2.6 : 1);
      this.host.fx.burst(x, y, color, giant ? 18 : 6);
      if (giant) {
        this.host.fx.shake(120, 0.005);
      }
      this.hitArea(x, y, radius, damage, { element, minor: giant });
    });
  }

  private fireCaramel(stats: WeaponStats, special: boolean): boolean {
    const target = this.densest(stats.range, stats.area);
    if (!target) {
      return false;
    }
    const { x, y } = target;
    const element = this.host.element('caramel');
    const color = ELEMENTS[element].color;
    const boom = (minor: boolean) => {
      this.blast(x, y, stats.area, color);
      this.host.fx.flash(x, y, color, 1.3);
      this.host.fx.burst(x, y, color, 10);
      return this.hitArea(x, y, stats.area, this.power(stats), { element, minor });
    };
    const stun = (enemy: EnemySprite) => {
      if (stats.stunMs > 0 && enemy.active && !isBoss(enemy.kind)) {
        enemy.stunUntil = this.host.now() + stats.stunMs;
      }
    };
    boom(false).forEach((enemy) => special || stun(enemy));
    if (special) {
      const { pullScale, delayMs } = SPECIALS.caramel;
      this.eachEnemy((enemy) => {
        if (edgeDistance(x, y, enemy) <= stats.area * pullScale) {
          const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
          this.push(enemy, angleTo(enemy, target), Math.max(0, dist - 12), PULL_MS);
        }
      });
      this.blast(x, y, stats.area * pullScale, color, true);
      this.later(delayMs, () => boom(true).forEach(stun));
    }
    return true;
  }

  private updateStarRing(delta: number): void {
    const level = this.levelOf('starRing');
    if (level <= 0) {
      this.stars.forEach((star) => star.setVisible(false));
      return;
    }
    const { player, fx } = this.host;
    const now = this.host.now();
    const stats = weaponStats('starRing', level);
    const inner = hasSpecial(level) ? SPECIALS.starRing.innerCount : 0;
    const element = this.host.element('starRing');
    const color = ELEMENTS[element].color;
    this.starSpin += delta * this.host.haste();
    while (this.stars.length < stats.count + inner) {
      this.stars.push(
        this.scene.add
          .image(player.x, player.y, 'star')
          .setDepth(6)
          .setBlendMode(Phaser.BlendModes.ADD),
      );
    }
    const trailing = now >= this.starTrailAt;
    if (trailing) {
      this.starTrailAt = now + 80;
    }
    const active = this.stars.slice(0, stats.count + inner);
    active.forEach((star, index) => {
      const isInner = index >= stats.count;
      const slot = isInner ? (index - stats.count) / inner : index / stats.count;
      const angle = (this.starSpin / 280) * (isInner ? -1.3 : 1) + Math.PI * 2 * slot;
      const orbit = starOrbit(stats.area, stats.size, this.starSpin, isInner);
      star
        .setVisible(true)
        .setTint(color)
        .setScale(stats.size / STAR_CORE)
        .setPosition(player.x + Math.cos(angle) * orbit, player.y + Math.sin(angle) * orbit)
        .setRotation(this.starSpin / 140);
      if (trailing) {
        fx.trail(star.x, star.y, color, 1);
      }
    });
    const reach = Phaser.Math.Distance.Between(player.x, player.y, active[0].x, active[0].y);
    this.rings.clear().lineStyle(2, color, 0.3).strokeCircle(player.x, player.y, reach);
    this.eachEnemy((enemy) => {
      if (now < enemy.starFxAt) {
        return;
      }
      if (active.some((star) => edgeDistance(star.x, star.y, enemy) <= stats.size)) {
        enemy.starFxAt = now + stats.cooldownMs / this.host.haste();
        this.host.hit(enemy, this.power(stats), { element });
      }
    });
  }

  private updateCotton(delta: number): void {
    const level = this.levelOf('cotton');
    const shown = level > 0;
    this.puffs.forEach((puff) => puff.setVisible(shown));
    this.clouds.forEach((cloud) => cloud.view.setVisible(hasSpecial(level)));
    if (!shown) {
      return;
    }
    const { player } = this.host;
    const now = this.host.now();
    const stats = weaponStats('cotton', level);
    const element = this.host.element('cotton');
    const color = ELEMENTS[element].color;
    while (this.puffs.length < 9) {
      this.puffs.push(this.scene.add.image(player.x, player.y, 'cotton').setDepth(ZONE_DEPTH));
    }
    // 棉花糖的外緣剛好貼齊判定範圍。
    const puffRadius = stats.area * 0.3;
    this.puffs.forEach((puff, index) => {
      const angle = now / 900 + (Math.PI * 2 * index) / this.puffs.length;
      const radius = (stats.area - puffRadius) * (1 - (index % 3) * 0.05);
      puff
        .setPosition(player.x + Math.cos(angle) * radius, player.y + Math.sin(angle) * radius)
        .setScale(puffRadius / COTTON_CORE)
        .setTint(index % 3 === 0 ? 0xffffff : color)
        .setAlpha(0.5);
    });
    const period = stats.cooldownMs / this.host.haste();
    if (now >= this.cottonAt) {
      this.cottonAt = now + period;
      this.tickArea(player.x, player.y, stats.area, this.power(stats), element, stats.slow);
    }
    if (hasSpecial(level)) {
      this.updateClouds(delta, stats, element, period);
    }
  }

  private updateClouds(
    delta: number,
    stats: WeaponStats,
    element: ElementId,
    period: number,
  ): void {
    const { player } = this.host;
    const now = this.host.now();
    const { clouds, area, range, speed } = SPECIALS.cotton;
    while (this.clouds.length < clouds) {
      const view = this.scene.add
        .image(player.x, player.y, 'cotton')
        .setDepth(ZONE_DEPTH)
        .setAlpha(0.7);
      this.clouds.push({ x: player.x, y: player.y, nextTick: 0, view });
    }
    const claimed = new Set<number>();
    this.clouds.forEach((cloud, index) => {
      const target = this.nearest(player.x, player.y, range, claimed);
      let goal: { x: number; y: number } = {
        x: player.x + (index === 0 ? -70 : 70),
        y: player.y - 50,
      };
      if (target) {
        claimed.add(target.uid);
        goal = target;
      }
      const dist = Phaser.Math.Distance.Between(cloud.x, cloud.y, goal.x, goal.y);
      // 離玩家太遠就加速跟上，不會被丟在畫面外。
      const far = Phaser.Math.Distance.Between(cloud.x, cloud.y, player.x, player.y) > range;
      const step = Math.min(dist, (speed * (far ? 2.5 : 1) * delta) / 1000);
      const angle = angleTo(cloud, goal);
      cloud.x += Math.cos(angle) * step;
      cloud.y += Math.sin(angle) * step;
      cloud.view
        .setPosition(cloud.x, cloud.y)
        .setTint(ELEMENTS[element].color)
        .setScale((area / COTTON_CORE) * (1 + Math.sin(now / 200 + index) * 0.04));
      if (now >= cloud.nextTick) {
        cloud.nextTick = now + period;
        this.tickArea(cloud.x, cloud.y, area, this.power(stats), element, stats.slow);
      }
    });
  }

  private launch(options: ShotOptions): ShotSprite | null {
    const { texture, x, y } = options;
    const shot = this.shots.get(x, y, texture) as ShotSprite | null;
    if (!shot) {
      return null;
    }
    const mode = options.mode ?? 'straight';
    shot.enableBody(true, x, y, true, true);
    shot.setTexture(texture);
    shot
      .setDepth(6)
      .setTint(options.color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(options.size / SHOT_ART[texture].core);
    shot.damage = options.damage;
    shot.element = options.element;
    shot.color = options.color;
    shot.speed = options.speed;
    shot.life = (options.range / options.speed) * 1000;
    shot.trailAt = 0;
    shot.pierceLeft = options.pierce ?? 0;
    shot.hitIds = [...(options.ignore ?? [])];
    shot.mode = mode;
    shot.minor = options.minor ?? false;
    shot.onHit = options.onHit ?? null;
    shot.hover = options.hover ?? false;
    shot.phase = 'out';
    shot.phaseUntil = this.host.now() + shot.life;
    shot.tickAt = 0;
    this.steer(shot, options.angle, options.speed);
    return shot;
  }

  private launchShard(
    x: number,
    y: number,
    angle: number,
    damage: number,
    ignore?: number[],
  ): void {
    this.launch({
      texture: 'shard',
      x,
      y,
      angle,
      speed: SHOT_SPEED.shard,
      range: 240,
      size: 10,
      damage,
      element: null,
      color: ELEMENTS.ice.color,
      minor: true,
      ignore,
    });
  }

  private steer(shot: ShotSprite, angle: number, speed: number): void {
    const { core, tip } = SHOT_ART[shot.texture.key];
    shot.heading = angle;
    this.scene.physics.velocityFromRotation(
      angle,
      speed,
      shot.body!.velocity as Phaser.Math.Vector2,
    );
    if (shot.mode !== 'boomerang') {
      shot.rotation = shot.texture.key === 'shard' ? angle + Math.PI / 2 : angle;
    }
    shot.setCircle(
      core,
      shot.width / 2 - core + Math.cos(angle) * (tip - core),
      shot.height / 2 - core + Math.sin(angle) * (tip - core),
    );
  }

  private updateShots(delta: number): void {
    const now = this.host.now();
    this.shots.getChildren().forEach((child) => {
      const shot = child as ShotSprite;
      if (!shot.active) {
        return;
      }
      if (now - shot.trailAt >= 40) {
        shot.trailAt = now;
        this.host.fx.trail(shot.x, shot.y, shot.color, 1);
        this.host.fx.ghost(shot, shot.color);
      }
      if (shot.mode === 'boomerang') {
        this.updateBoomerang(shot, delta);
        return;
      }
      if (shot.mode === 'homing') {
        this.seek(shot, delta);
      }
      shot.life -= delta;
      if (shot.life <= 0) {
        shot.disableBody(true, true);
      }
    });
  }

  private seek(shot: ShotSprite, delta: number): void {
    const { turnPerSecond, seekRange } = SPECIALS.needle;
    const target = this.nearest(shot.x, shot.y, seekRange, new Set(shot.hitIds));
    if (target) {
      const turn = (turnPerSecond * delta) / 1000;
      this.steer(
        shot,
        Phaser.Math.Angle.RotateTo(shot.heading, angleTo(shot, target), turn),
        shot.speed,
      );
    }
  }

  private updateBoomerang(shot: ShotSprite, delta: number): void {
    const now = this.host.now();
    shot.rotation += delta / 70;
    if (shot.phase === 'out' && now >= shot.phaseUntil) {
      shot.phase = shot.hover ? 'hover' : 'back';
      shot.phaseUntil = now + SPECIALS.boomerang.hoverMs;
      shot.hitIds = [];
      shot.setVelocity(0, 0);
    }
    if (shot.phase === 'hover') {
      if (now >= shot.tickAt) {
        shot.tickAt = now + SPECIALS.boomerang.tickMs;
        shot.hitIds = [];
      }
      if (now >= shot.phaseUntil) {
        shot.phase = 'back';
        shot.hitIds = [];
      }
      return;
    }
    if (shot.phase === 'back') {
      const { player } = this.host;
      if (Phaser.Math.Distance.Between(shot.x, shot.y, player.x, player.y) < 30) {
        shot.disableBody(true, true);
        return;
      }
      this.steer(shot, angleTo(shot, player), shot.speed * 1.2);
    }
  }

  private onShotHit(shot: ShotSprite, enemy: EnemySprite): void {
    if (!shot.active || !enemy.active || shot.hitIds.includes(enemy.uid)) {
      return;
    }
    shot.hitIds.push(enemy.uid);
    const hovering = shot.phase === 'hover';
    const { x, y } = enemy;
    this.host.hit(enemy, shot.damage * (hovering ? SPECIALS.boomerang.ratio : 1), {
      element: shot.element,
      minor: shot.minor || hovering,
    });
    this.triggerOnHit(shot, x, y);
    if (shot.mode === 'boomerang') {
      return;
    }
    if (shot.pierceLeft <= 0) {
      shot.disableBody(true, true);
      return;
    }
    shot.pierceLeft -= 1;
    if (shot.mode === 'bounce') {
      this.bounce(shot);
    }
  }

  private triggerOnHit(shot: ShotSprite, x: number, y: number): void {
    const effect = shot.onHit;
    if (effect === 'blast') {
      const { area, ratio } = SPECIALS.bunshot;
      this.blast(shot.x, shot.y, area, shot.color);
      this.hitArea(
        shot.x,
        shot.y,
        area,
        shot.damage * ratio,
        { plain: true, minor: true },
        new Set(shot.hitIds),
      );
    } else if (effect === 'shards') {
      shot.onHit = null;
      const { shards, ratio } = SPECIALS.icicle;
      for (let i = 0; i < shards; i += 1) {
        const angle = shot.heading + (i - (shards - 1) / 2) * 0.7;
        this.launchShard(x, y, angle, shot.damage * ratio, shot.hitIds);
      }
    } else if (effect === 'split') {
      shot.onHit = null;
      for (let i = 0; i < SPECIALS.macaron.copies; i += 1) {
        const target = this.nearest(shot.x, shot.y, BOUNCE_RANGE, new Set(shot.hitIds));
        const copy = this.launch({
          texture: 'macaron',
          x: shot.x,
          y: shot.y,
          angle: target ? angleTo(shot, target) : shot.heading + Math.PI / 2,
          speed: shot.speed,
          range: BOUNCE_RANGE * 1.3,
          size: shot.scaleX * SHOT_ART['macaron'].core,
          damage: shot.damage,
          element: shot.element,
          color: shot.color,
          mode: 'bounce',
          pierce: shot.pierceLeft - 1,
          minor: true,
          ignore: shot.hitIds,
        });
        if (copy && target) {
          // 本體挑下一隻時避開分身的目標，兩顆才會分頭走。
          shot.hitIds.push(target.uid);
        }
      }
    }
  }

  private bounce(shot: ShotSprite): void {
    const next = this.nearest(shot.x, shot.y, BOUNCE_RANGE, new Set(shot.hitIds));
    if (next) {
      shot.life = ((BOUNCE_RANGE * 1.3) / shot.speed) * 1000;
      this.steer(shot, angleTo(shot, next), shot.speed);
    }
  }

  /** 範圍內敵人最多的那一隻，同分時選比較近的。 */
  private densest(range: number, area: number): EnemySprite | null {
    const { player } = this.host;
    const all: EnemySprite[] = [];
    this.eachEnemy((enemy) => all.push(enemy));
    let best: EnemySprite | null = null;
    let bestScore = Number.NEGATIVE_INFINITY;
    all.forEach((enemy) => {
      const dist = edgeDistance(player.x, player.y, enemy);
      if (dist > range) {
        return;
      }
      const crowd = all.filter((other) => edgeDistance(enemy.x, enemy.y, other) <= area).length;
      const score = crowd - dist / (range * 2);
      if (score > bestScore) {
        best = enemy;
        bestScore = score;
      }
    });
    return best;
  }

  private hitArea(
    x: number,
    y: number,
    radius: number,
    damage: number,
    options: HitOptions,
    ignore?: ReadonlySet<number>,
  ): EnemySprite[] {
    const hit: EnemySprite[] = [];
    this.eachEnemy((enemy) => {
      if (!ignore?.has(enemy.uid) && edgeDistance(x, y, enemy) <= radius) {
        hit.push(enemy);
      }
    });
    hit.forEach((enemy) => this.host.hit(enemy, damage, options));
    return hit;
  }

  /** 持續型範圍的一次判定。雷屬性每次只從一隻開始連鎖，不然整群互電會失控。 */
  private tickArea(
    x: number,
    y: number,
    radius: number,
    damage: number,
    element: ElementId,
    slow: number,
  ): void {
    let chained = false;
    const now = this.host.now();
    const inside: EnemySprite[] = [];
    this.eachEnemy((enemy) => {
      if (edgeDistance(x, y, enemy) <= radius) {
        inside.push(enemy);
      }
    });
    inside.forEach((enemy) => {
      if (slow > 0) {
        enemy.slowUntil = now + SLOW_LINGER_MS;
        enemy.slowScale = 1 - slow * (isBoss(enemy.kind) ? 0.5 : 1);
      }
      this.host.hit(enemy, damage, {
        element,
        quiet: true,
        applyStatus: true,
        chain: chained,
      });
      chained = true;
    });
  }

  private push(enemy: EnemySprite, angle: number, distance: number, durationMs: number): void {
    if (distance <= 0 || !enemy.active || isBoss(enemy.kind)) {
      return;
    }
    const speed = (distance / durationMs) * 1000;
    enemy.pushUntil = this.host.now() + durationMs;
    enemy.pushX = Math.cos(angle) * speed;
    enemy.pushY = Math.sin(angle) * speed;
  }

  private blast(x: number, y: number, radius: number, color: number, inward = false): void {
    const now = this.host.now();
    this.blasts.push({
      x,
      y,
      radius: inward ? -radius : radius,
      color,
      from: now,
      until: now + BLAST_MS,
    });
  }

  private toss(
    texture: string,
    fromX: number,
    fromY: number,
    x: number,
    y: number,
    scale: number,
    land: () => void,
  ): void {
    const element = this.host.element(texture === 'honey' ? 'honey' : 'candyRain');
    const view = this.scene.add
      .image(fromX, fromY, texture)
      .setTint(ELEMENTS[element].color)
      .setDepth(8)
      .setScale(scale)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: view, x, y, duration: DROP_MS, ease: 'Cubic.easeIn' });
    this.later(DROP_MS, () => {
      view.destroy();
      land();
    });
  }

  private later(delayMs: number, run: () => void): void {
    this.queue.push({ at: this.host.now() + delayMs, run });
  }

  private runQueue(): void {
    const now = this.host.now();
    const due = this.queue.filter((job) => now >= job.at);
    if (due.length > 0) {
      this.queue = this.queue.filter((job) => now < job.at);
      due.forEach((job) => job.run());
    }
  }

  private drawGround(): void {
    const g = this.ground;
    const now = this.host.now();
    g.clear();
    if (this.levelOf('starRing') <= 0) {
      this.rings.clear();
    }
    const cotton = this.levelOf('cotton');
    if (cotton > 0) {
      const { player } = this.host;
      const color = ELEMENTS[this.host.element('cotton')].color;
      const { area } = weaponStats('cotton', cotton);
      g.fillStyle(color, 0.12).fillCircle(player.x, player.y, area);
      g.lineStyle(2, color, 0.5).strokeCircle(player.x, player.y, area);
      if (hasSpecial(cotton)) {
        this.clouds.forEach((cloud) =>
          g.lineStyle(2, color, 0.5).strokeCircle(cloud.x, cloud.y, SPECIALS.cotton.area),
        );
      }
    }
    const honey = ELEMENTS[this.host.element('honey')].color;
    this.puddles.forEach(({ x, y, radius, bornAt, until }) => {
      const grow = Math.min(1, (now - bornAt) / 120);
      const fade = Math.min(1, (until - now) / 350);
      const r = radius * grow;
      g.fillStyle(honey, 0.3 * fade).fillCircle(x, y, r);
      g.fillStyle(0xfff1c2, 0.16 * fade).fillCircle(x - r * 0.22, y - r * 0.24, r * 0.5);
      for (let i = 0; i < 5; i += 1) {
        const angle = i * 2.4 + bornAt;
        const bob = 0.5 + Math.sin(now / 260 + i * 1.7) * 0.5;
        g.fillStyle(0xffffff, 0.3 * bob * fade).fillCircle(
          x + Math.cos(angle) * r * 0.62,
          y + Math.sin(angle) * r * 0.62,
          3 + bob * 3,
        );
      }
      g.lineStyle(3, honey, 0.85 * fade).strokeCircle(x, y, r);
    });
    this.blasts = this.blasts.filter((blast) => now < blast.until);
    this.blasts.forEach(({ x, y, radius, color, from, until }) => {
      const progress = (now - from) / (until - from);
      const edge = Math.abs(radius);
      const sweep = radius < 0 ? 1 - progress : Phaser.Math.Easing.Cubic.Out(progress);
      const fade = 1 - progress;
      g.fillStyle(color, 0.3 * fade).fillCircle(x, y, edge);
      g.lineStyle(4, color, 0.9 * fade).strokeCircle(x, y, edge);
      g.lineStyle(3, 0xffffff, 0.7 * fade).strokeCircle(x, y, edge * sweep);
    });
  }

  private eachEnemy(run: (enemy: EnemySprite) => void): void {
    this.host.enemies.getChildren().forEach((child) => {
      if (child.active) {
        run(child as EnemySprite);
      }
    });
  }
}

/** 到怪物身體邊緣的距離，小於等於範圍半徑就是碰到。 */
export function edgeDistance(x: number, y: number, enemy: EnemySprite): number {
  return Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) - ENEMIES[enemy.kind].radius;
}

function angleTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  return Phaser.Math.Angle.Between(from.x, from.y, to.x, to.y);
}
