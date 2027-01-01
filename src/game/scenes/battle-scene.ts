import Phaser from 'phaser';
import { CharacterDef, characterAsset, getCharacter } from '../../app/core/characters';
import { EventBus } from '../../app/core/event-bus';
import { HudState, RunResult, UpgradeChoice } from '../../app/core/models';
import {
  ELEMENTS,
  ElementId,
  GRID_SIZE,
  SkillId,
  WeaponId,
  xpToNext,
} from '../catalog';
import { rollDraft, rollElement } from '../draft';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { BODY_LENGTH, BodyMetrics, bodiesToPixels, measureBody } from '../distance';
import { EnemySprite, MonsterAi } from '../monster-ai';
import { ENEMY_TEXTURE_SCALE } from '../monster-textures';
import { BOSS, ENEMIES, EnemyKind, SPAWN, enemyMaxHp, isBoss } from '../monsters';
import { SpawnDirector, pickEnemyKind, spawnPaceMs } from '../spawn-director';
import { createGameTextures } from '../textures';

interface ShotSprite extends Phaser.Physics.Arcade.Sprite {
  damage: number;
  life: number;
  trailAt: number;
  pierceLeft: number;
  hitIds: number[];
  mode: 'shot' | 'boomerang' | 'shard' | 'bounce';
  element: ElementId | null;
  basis: number;
  turnAt: number;
}

/** 武器範圍以果凍怪的體型為準，更大的怪物從身體邊緣開始算，不然打不到王。 */
const REACH_BASE_RADIUS = 18;
const VICTORY_DELAY_MS = 900;

interface HoneyPuddle {
  x: number;
  y: number;
  radius: number;
  until: number;
  nextTick: number;
  damage: number;
  view: Phaser.GameObjects.Container;
}

interface XpOrb extends Phaser.Physics.Arcade.Sprite {
  value: number;
}

export class BattleScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private enemies!: Phaser.Physics.Arcade.Group;
  private shots!: Phaser.Physics.Arcade.Group;
  private orbs!: Phaser.Physics.Arcade.Group;
  private monsters!: MonsterAi;
  private spawns = new SpawnDirector();
  private victoryAt: number | null = null;
  private stars: Phaser.Physics.Arcade.Image[] = [];
  private starOrbit?: Phaser.GameObjects.Arc;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private sparkBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private deathBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trail!: Phaser.GameObjects.Particles.ParticleEmitter;
  private flakeBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private heartBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private liveFx = 0;
  private stickBase!: Phaser.GameObjects.Arc;
  private stickThumb!: Phaser.GameObjects.Arc;
  private stickPointerId: number | null = null;
  private stickVector = new Phaser.Math.Vector2();
  private hp = 100;
  private maxHp = 100;
  private body: BodyMetrics = { width: BODY_LENGTH, length: BODY_LENGTH };
  private facing = new Phaser.Math.Vector2(0, 1);
  private skillReadyAt = 0;
  private skillButton!: Phaser.GameObjects.Container;
  private skillCooldownLabel!: Phaser.GameObjects.Text;
  private skillBanner?: Phaser.GameObjects.Text;
  private skillBannerUntil = 0;
  private level = 0;
  private xp = 0;
  private kills = 0;
  private elapsed = 0;
  private hurtLock = 0;
  private spawnTimer = 0;
  private eliteTimer = 0;
  private bubbleTimer = 0;
  private honeyTimer = 0;
  private rainTimer = 0;
  private cottonTimer = 0;
  private caramelTimer = 0;
  private puddles: HoneyPuddle[] = [];
  private cottonCloud?: HoneyPuddle;
  private deathFxLeft = 8;
  private fireTimers: Record<WeaponId, number> = {
    bunshot: 0,
    needle: 0,
    starRing: 0,
    bubble: 0,
    boomerang: 0,
    honey: 0,
    icicle: 0,
    candyRain: 0,
    cotton: 0,
    macaron: 0,
    berry: 0,
    caramel: 0,
  };
  private weapons: Partial<Record<WeaponId, number>> = { bunshot: 1 };
  private weaponElements: Partial<Record<WeaponId, ElementId>> = { bunshot: rollElement() };
  private skills: Partial<Record<SkillId, number>> = {};
  private activePower = 0;
  private activeCooldown = 0;
  private nextEnemyUid = 1;
  private ended = false;
  private choosing = false;
  private hudAt = 0;
  private character: CharacterDef = getCharacter('tuanbao');
  private onChoose = (payload?: unknown) => this.applyChoice(String(payload ?? ''));

  constructor() {
    super('BattleScene');
  }

  preload(): void {
    this.character = getCharacter(String(this.registry.get('characterId') ?? 'tuanbao'));
    this.load.image('hero-front', characterAsset(this.character, 'front'));
    this.load.image('hero-side', characterAsset(this.character, 'side'));
    this.load.image('hero-back', characterAsset(this.character, 'back'));
  }

  create(): void {
    createGameTextures(this);
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.add.tileSprite(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, WORLD_WIDTH, WORLD_HEIGHT, 'ground');

    this.maxHp = this.character.stats.hp;
    this.hp = this.maxHp;
    this.player = this.physics.add.sprite(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 'hero-front');
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(5);
    this.fitBearSprite();
    this.body = measureBody(this.player.displayWidth, this.player.displayHeight);
    this.enableGlow(this.player, this.character.glow, 2);

    this.enemies = this.physics.add.group({ maxSize: SPAWN.maxEnemies, runChildUpdate: false });
    this.shots = this.physics.add.group({ maxSize: 120 });
    this.orbs = this.physics.add.group({ maxSize: 80 });

    this.monsters = new MonsterAi(this, {
      player: this.player,
      enemies: this.enemies,
      now: () => this.elapsed,
      damagePlayer: (raw) => this.damagePlayer(raw),
      spawnMinion: (kind, x, y) => this.spawnEnemy(kind, { x, y }),
    });

    this.physics.add.overlap(this.shots, this.enemies, (shotObj, enemyObj) => {
      this.hitWithShot(shotObj as ShotSprite, enemyObj as EnemySprite);
    });
    this.physics.add.overlap(this.player, this.enemies, (_player, enemy) => {
      this.hurtPlayer(enemy as EnemySprite);
    });
    this.physics.add.overlap(this.player, this.orbs, (_player, orb) => {
      this.collectOrb(orb as XpOrb);
    });

    this.sparkBurst = this.add.particles(0, 0, 'spark', {
      emitting: false,
      speed: { min: 40, max: 180 },
      lifespan: 280,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: 'ADD',
      maxParticles: 160,
      maxAliveParticles: 160,
    });
    this.deathBurst = this.add.particles(0, 0, 'dot', {
      emitting: false,
      speed: { min: 30, max: 160 },
      lifespan: 420,
      scale: { start: 1.1, end: 0 },
      alpha: { start: 0.95, end: 0 },
      blendMode: 'ADD',
      maxParticles: 180,
      maxAliveParticles: 180,
    });
    this.trail = this.add.particles(0, 0, 'spark', {
      emitting: false,
      lifespan: 260,
      speed: { min: 4, max: 18 },
      scale: { start: 1.15, end: 0 },
      alpha: { start: 0.9, end: 0 },
      blendMode: 'ADD',
      maxParticles: 280,
      maxAliveParticles: 280,
    });
    this.sparkBurst.setDepth(8);
    this.deathBurst.setDepth(8);
    this.trail.setDepth(4);
    this.flakeBurst = this.add.particles(0, 0, 'flake', {
      emitting: false,
      speed: { min: 20, max: 90 },
      lifespan: 520,
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.95, end: 0 },
      rotate: { min: 0, max: 180 },
      blendMode: 'ADD',
      maxParticles: 80,
      maxAliveParticles: 80,
    });
    this.heartBurst = this.add.particles(0, 0, 'heart', {
      emitting: false,
      speed: { min: 40, max: 140 },
      lifespan: 640,
      scale: { start: 0.9, end: 0.2 },
      alpha: { start: 1, end: 0 },
      blendMode: 'ADD',
      maxParticles: 48,
      maxAliveParticles: 48,
    });
    this.flakeBurst.setDepth(8);
    this.heartBurst.setDepth(9);

    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(40, 80);

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.addPointer(2);
    this.createJoystick();
    this.createSkillButton();

    EventBus.on('choose-upgrade', this.onChoose);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      EventBus.off('choose-upgrade', this.onChoose);
    });

    this.emitHud();
  }

  override update(_time: number, delta: number): void {
    if (this.ended || this.choosing) {
      return;
    }

    this.elapsed += delta;
    this.hurtLock = Math.max(0, this.hurtLock - delta);
    this.movePlayer();
    this.updateSkillUi();
    this.deathFxLeft = 8;
    this.updateEnemies(delta);
    this.monsters.update();
    this.updateBurns();
    this.updateWeapons(delta);
    this.updatePuddles();
    this.updateShots(delta);
    this.updateOrbs();
    this.spawnWave(delta);
    if (this.elapsed - this.hudAt >= 100) {
      this.hudAt = this.elapsed;
      this.emitHud();
    }

    if (this.hp <= 0) {
      this.finish(false);
    } else if (this.victoryAt !== null && this.elapsed >= this.victoryAt) {
      this.finish(true);
    }
  }

  private createJoystick(): void {
    this.stickBase = this.add.circle(108, GAME_HEIGHT - 132, 62, 0xffffff, 0.12).setScrollFactor(0).setDepth(20);
    this.stickThumb = this.add.circle(108, GAME_HEIGHT - 132, 28, 0xff8ec8, 0.55).setScrollFactor(0).setDepth(21);
    this.stickBase.setStrokeStyle(2, 0xffffff, 0.25);

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isSkillButtonHit(pointer)) {
        this.castActiveSkill();
        return;
      }
      if (pointer.x < GAME_WIDTH * 0.55 && pointer.y > GAME_HEIGHT * 0.55 && this.stickPointerId === null) {
        this.stickPointerId = pointer.id;
        this.stickBase.setPosition(pointer.x, pointer.y);
        this.stickThumb.setPosition(pointer.x, pointer.y);
      }
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.stickPointerId !== pointer.id) {
        return;
      }
      const dx = pointer.x - this.stickBase.x;
      const dy = pointer.y - this.stickBase.y;
      const dist = Math.min(62, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);
      this.stickThumb.setPosition(this.stickBase.x + Math.cos(angle) * dist, this.stickBase.y + Math.sin(angle) * dist);
      this.stickVector.set(Math.cos(angle) * (dist / 62), Math.sin(angle) * (dist / 62));
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.stickPointerId !== pointer.id) {
        return;
      }
      this.stickPointerId = null;
      this.stickVector.set(0, 0);
      this.stickBase.setPosition(108, GAME_HEIGHT - 132);
      this.stickThumb.setPosition(108, GAME_HEIGHT - 132);
    });
  }

  private movePlayer(): void {
    const speed = this.character.stats.speed * (1 + (this.skills.boots ?? 0) * 0.08);
    let x = this.stickVector.x;
    let y = this.stickVector.y;
    if (this.cursors.left.isDown || this.keys['A'].isDown) x -= 1;
    if (this.cursors.right.isDown || this.keys['D'].isDown) x += 1;
    if (this.cursors.up.isDown || this.keys['W'].isDown) y -= 1;
    if (this.cursors.down.isDown || this.keys['S'].isDown) y += 1;
    const vec = new Phaser.Math.Vector2(x, y);
    if (vec.lengthSq() > 1) {
      vec.normalize();
    }
    this.player.setVelocity(vec.x * speed, vec.y * speed);
    if (vec.lengthSq() > 0.04) {
      this.facing.set(vec.x, vec.y).normalize();
      this.updateBearFacing(vec.x, vec.y);
    }
  }

  private fitBearSprite(): void {
    this.player.setScale(BODY_LENGTH / this.player.height);
    this.player.setCircle(this.player.width * 0.28, this.player.width * 0.22, this.player.height * 0.42);
  }

  private updateBearFacing(x: number, y: number): void {
    if (Math.abs(x) > Math.abs(y) + 0.08) {
      this.player.setTexture('hero-side');
      const faceLeft = this.character.sideFaces === 'left';
      this.player.setFlipX(faceLeft ? x > 0 : x < 0);
    } else if (y < 0) {
      this.player.setTexture('hero-back');
      this.player.setFlipX(false);
    } else {
      this.player.setTexture('hero-front');
      this.player.setFlipX(false);
    }
    this.fitBearSprite();
  }

  private spawnWave(delta: number): void {
    if (this.victoryAt !== null) {
      return;
    }
    this.spawns.spawnDueBosses(this.kills, this.elapsed, (kind) => this.spawnBoss(kind));
    this.spawnTimer += delta;
    this.eliteTimer += delta;
    if (this.spawnTimer >= spawnPaceMs(this.elapsed, this.countAlive('bigBoss') > 0)) {
      this.spawnTimer = 0;
      this.spawnEnemy(pickEnemyKind(this.elapsed, (kind) => this.countAlive(kind)));
    }
    if (this.eliteTimer >= SPAWN.eliteEveryMs && this.spawnEnemy('elite')) {
      this.eliteTimer = 0;
    }
  }

  private countAlive(kind: EnemyKind): number {
    return this.enemies.getChildren().filter((child) => child.active && (child as EnemySprite).kind === kind).length;
  }

  private spawnBoss(kind: EnemyKind): boolean {
    if (!this.spawnEnemy(kind)) {
      return false;
    }
    this.announce(kind === 'bigBoss' ? '大王降臨！' : '小王來襲！', kind === 'bigBoss' ? '#d9a8ff' : '#ff9ab8');
    this.cameras.main.shake(260, kind === 'bigBoss' ? 0.012 : 0.007);
    return true;
  }

  private spawnEnemy(kind: EnemyKind, at?: { x: number; y: number }): boolean {
    const cap = isBoss(kind) ? SPAWN.maxEnemies : SPAWN.maxEnemies - SPAWN.bossSlots;
    if (this.enemies.countActive(true) >= cap) {
      return false;
    }
    const def = ENEMIES[kind];
    const angle = Math.random() * Math.PI * 2;
    const dist = Phaser.Math.FloatBetween(SPAWN.distanceMin, SPAWN.distanceMax);
    const x = Phaser.Math.Clamp(at?.x ?? this.player.x + Math.cos(angle) * dist, 40, WORLD_WIDTH - 40);
    const y = Phaser.Math.Clamp(at?.y ?? this.player.y + Math.sin(angle) * dist, 40, WORLD_HEIGHT - 40);
    const enemy = this.enemies.get(x, y, kind) as EnemySprite | null;
    if (!enemy) {
      return false;
    }
    enemy.enableBody(true, x, y, true, true);
    enemy.setTexture(kind);
    enemy.setScale(1 / ENEMY_TEXTURE_SCALE);
    enemy.setCollideWorldBounds(true);
    enemy.kind = kind;
    enemy.maxHp = enemyMaxHp(kind, this.elapsed);
    enemy.hp = enemy.maxHp;
    enemy.wobble = Math.random() * Math.PI * 2;
    enemy.frozenUntil = 0;
    enemy.flashUntil = 0;
    enemy.starFxAt = 0;
    enemy.burnUntil = 0;
    enemy.burnTickAt = 0;
    enemy.burnBasis = 0;
    enemy.chillUntil = 0;
    enemy.chillBasis = 0;
    enemy.uid = this.nextEnemyUid;
    this.nextEnemyUid += 1;
    const bodyRadius = def.radius * ENEMY_TEXTURE_SCALE;
    enemy.setCircle(bodyRadius, enemy.width / 2 - bodyRadius, enemy.height / 2 - bodyRadius);
    enemy.setDepth(3);
    enemy.clearTint();
    enemy.setAlpha(1);
    this.monsters.reset(enemy);
    return true;
  }

  private updateEnemies(delta: number): void {
    this.enemies
      .getChildren()
      .slice()
      .forEach((child) => {
        const enemy = child as EnemySprite;
        if (!enemy.active) {
          return;
        }
        if (this.elapsed < enemy.frozenUntil) {
          this.monsters.hold(enemy, delta);
          enemy.setTint(0xb8f3ff);
          return;
        }
        const chilled = this.elapsed < enemy.chillUntil;
        if (this.elapsed < enemy.flashUntil) {
          enemy.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        } else if (this.elapsed < enemy.burnUntil) {
          enemy.setTint(0xffbd94).setTintMode(Phaser.TintModes.MULTIPLY);
        } else if (chilled) {
          enemy.setTint(0xb4ecff).setTintMode(Phaser.TintModes.MULTIPLY);
        } else if (enemy.isTinted) {
          enemy.clearTint();
          enemy.setTintMode(Phaser.TintModes.MULTIPLY);
        }
        this.monsters.think(enemy, delta, chilled ? 0.7 : 1);
      });
  }

  /** 武器範圍判定用的距離。 */
  private reachTo(x: number, y: number, enemy: EnemySprite): number {
    const extra = Math.max(0, ENEMIES[enemy.kind].radius - REACH_BASE_RADIUS);
    return Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) - extra;
  }

  private updateWeapons(delta: number): void {
    const haste = 1 + (this.skills.haste ?? 0) * 0.1;
    (Object.keys(this.weapons) as WeaponId[]).forEach((id) => {
      this.fireTimers[id] += delta * haste;
    });

    const bun = this.weapons.bunshot ?? 0;
    if (bun > 0 && this.fireTimers.bunshot >= Math.max(280, 620 - bun * 50)) {
      this.fireTimers.bunshot = 0;
      this.fireAtNearest('shot', 'bunshot', 10 + bun * 3, 340, bun >= 3 ? 2 : 1);
    }

    const needle = this.weapons.needle ?? 0;
    if (needle > 0 && this.fireTimers.needle >= Math.max(140, 320 - needle * 24)) {
      this.fireTimers.needle = 0;
      this.fireAtNearest('needle', 'needle', 6 + needle * 2, 460, 1);
    }

    const boomerang = this.weapons.boomerang ?? 0;
    if (boomerang > 0 && this.fireTimers.boomerang >= Math.max(520, 980 - boomerang * 60)) {
      this.fireTimers.boomerang = 0;
      this.fireAtNearest('boomerang', 'boomerang', 9 + boomerang * 3, 280, 1, {
        mode: 'boomerang',
        life: 1200,
        pierceLeft: 8,
      });
    }

    const icicle = this.weapons.icicle ?? 0;
    if (icicle > 0 && this.fireTimers.icicle >= Math.max(360, 760 - icicle * 50)) {
      this.fireTimers.icicle = 0;
      this.fireAtNearest('icicle', 'icicle', 8 + icicle * 2, 380, 1, {
        mode: 'shot',
        life: 1000,
        pierceLeft: 1 + Math.floor(icicle / 2),
      });
    }

    this.updateStarRing(delta);
    this.updateBubble(delta);
    const macaron = this.weapons.macaron ?? 0;
    if (macaron > 0 && this.fireTimers.macaron >= Math.max(480, 900 - macaron * 50)) {
      this.fireTimers.macaron = 0;
      this.fireAtNearest('macaron', 'macaron', 8 + macaron * 2, 320, 1, {
        mode: 'bounce',
        life: 1100,
        pierceLeft: 1 + Math.floor(macaron / 2),
      });
    }

    const berry = this.weapons.berry ?? 0;
    if (berry > 0 && this.fireTimers.berry >= Math.max(420, 860 - berry * 50)) {
      this.fireTimers.berry = 0;
      this.fireAtNearest('berry', 'berry', 5 + berry * 2, 360, 3);
    }

    this.updateHoney(delta);
    this.updateCandyRain(delta);
    this.updateCotton(delta);
    this.updateCaramel(delta);
  }

  private fireAtNearest(
    texture: string,
    weaponId: WeaponId,
    damage: number,
    speed: number,
    count: number,
    options?: { mode?: ShotSprite['mode']; life?: number; pierceLeft?: number },
  ): void {
    const target = this.findNearestEnemy();
    if (!target) {
      return;
    }
    for (let i = 0; i < count; i += 1) {
      const shot = this.shots.get(this.player.x, this.player.y, texture) as ShotSprite | null;
      if (!shot) {
        return;
      }
      const spread = (i - (count - 1) / 2) * 0.12;
      const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, target.x, target.y) + spread;
      const basis = damage * this.might();
      shot.enableBody(true, this.player.x, this.player.y, true, true);
      shot.setTexture(texture);
      shot.basis = basis;
      shot.element = this.weaponElement(weaponId);
      shot.damage = basis;
      shot.life = options?.life ?? 900;
      shot.trailAt = 0;
      shot.pierceLeft = options?.pierceLeft ?? 0;
      shot.hitIds = [];
      shot.mode = options?.mode ?? 'shot';
      shot.turnAt = this.elapsed + 480;
      shot.setDepth(6);
      shot.setTint(ELEMENTS[shot.element].color);
      shot.setBlendMode(Phaser.BlendModes.ADD);
      shot.setCircle(8, shot.width / 2 - 8, shot.height / 2 - 8);
      shot.setScale(this.shotScale(texture, shot.mode));
      this.physics.velocityFromRotation(angle, speed, shot.body!.velocity);
      shot.rotation = shot.mode === 'boomerang' ? 0 : angle;
      this.playMuzzle(shot.element, angle);
    }
  }

  private weaponElement(weaponId: WeaponId): ElementId {
    return this.weaponElements[weaponId] ?? 'magic';
  }

  private updateStarRing(delta: number): void {
    const level = this.weapons.starRing ?? 0;
    if (level <= 0) {
      this.stars.forEach((star) => star.disableBody(true, true));
      this.starOrbit?.setVisible(false);
      return;
    }
    const count = 1 + level;
    while (this.stars.length < count) {
      const star = this.physics.add.image(this.player.x, this.player.y, 'star');
      star.setCircle(10);
      star.setDepth(6);
      star.setScale(1.2);
      star.setBlendMode(Phaser.BlendModes.ADD);
      this.enableGlow(star, ELEMENTS[this.weaponElement('starRing')].color, 3);
      star.setTint(ELEMENTS[this.weaponElement('starRing')].color);
      this.stars.push(star);
    }
    const radius = 54 + level * 6;
    const orbitColor = ELEMENTS[this.weaponElement('starRing')].color;
    if (!this.starOrbit) {
      this.starOrbit = this.add.circle(this.player.x, this.player.y, radius, orbitColor, 0.04).setStrokeStyle(3, orbitColor, 0.55).setDepth(5);
    }
    this.starOrbit.setVisible(true).setPosition(this.player.x, this.player.y).setRadius(radius).setStrokeStyle(3, orbitColor, 0.45 + Math.sin(this.elapsed / 180) * 0.2);
    this.stars.forEach((star, index) => {
      if (index >= count) {
        star.disableBody(true, true);
        return;
      }
      star.enableBody(true, star.x, star.y, true, true);
      const angle = this.elapsed / 280 + (Math.PI * 2 * index) / count;
      star.setPosition(this.player.x + Math.cos(angle) * radius, this.player.y + Math.sin(angle) * radius);
      star.rotation += delta / 140;
      if (Math.floor(this.elapsed / 80) !== Math.floor((this.elapsed - delta) / 80)) {
        this.trail.setParticleTint(orbitColor);
        this.trail.emitParticleAt(star.x, star.y, 1);
      }
    });
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      this.stars.forEach((star) => {
        if (star.active && this.reachTo(star.x, star.y, enemy) < 24) {
          const quiet = this.elapsed < enemy.starFxAt;
          if (!quiet) {
            enemy.starFxAt = this.elapsed + 180;
          }
          this.hitEnemy(enemy, (4 + level * 1.6) * this.might() * (delta / 180), {
            quiet,
            element: this.weaponElement('starRing'),
          });
        }
      });
    });
  }

  private updateBubble(delta: number): void {
    const level = this.weapons.bubble ?? 0;
    if (level <= 0) {
      return;
    }
    this.bubbleTimer += delta * (1 + (this.skills.haste ?? 0) * 0.1);
    if (this.bubbleTimer < Math.max(900, 1700 - level * 120)) {
      return;
    }
    this.bubbleTimer = 0;
    const radius = 70 + level * 12;
    const color = ELEMENTS[this.weaponElement('bubble')].color;
    this.pulseRing(this.player.x, this.player.y, color, radius, 380);
    this.pulseRing(this.player.x, this.player.y, 0xffffff, radius * 0.62, 280);
    this.flashAt(this.player.x, this.player.y, color, 1.4);
    this.burstAt(this.player.x, this.player.y, color, 16);
    this.popBubbles(this.player.x, this.player.y, radius, color);
    this.deathBurst.explode(12, this.player.x, this.player.y);
    this.cameras.main.shake(80, 0.003);
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && this.reachTo(this.player.x, this.player.y, enemy) <= radius) {
        this.hitEnemy(enemy, (12 + level * 4) * this.might(), { element: this.weaponElement('bubble') });
      }
    });
  }

  private updateShots(delta: number): void {
    this.shots.getChildren().forEach((child) => {
      const shot = child as ShotSprite;
      if (!shot.active) {
        return;
      }
      shot.life -= delta;
      if (shot.mode === 'boomerang') {
        shot.rotation += delta / 70;
      } else if (shot.body) {
        shot.rotation = Math.atan2(shot.body.velocity.y, shot.body.velocity.x);
      }
      if (this.elapsed - shot.trailAt >= 36) {
        shot.trailAt = this.elapsed;
        const trailColor = shot.element ? ELEMENTS[shot.element].color : 0xd7f6ff;
        this.trail.setParticleTint(trailColor);
        this.trail.emitParticleAt(shot.x, shot.y, 2);
        this.dropGhost(shot, trailColor);
        if (shot.element === 'fire') {
          this.trail.setParticleTint(0xfff1c2);
          this.trail.emitParticleAt(shot.x, shot.y - 4, 1);
        }
      }
      if (shot.mode === 'boomerang' && this.elapsed >= shot.turnAt) {
        const angle = Phaser.Math.Angle.Between(shot.x, shot.y, this.player.x, this.player.y);
        this.physics.velocityFromRotation(angle, 300, shot.body!.velocity);
        shot.turnAt = Number.POSITIVE_INFINITY;
        shot.hitIds = [];
      }
      if (shot.life <= 0) {
        shot.disableBody(true, true);
      }
    });
  }

  private updateHoney(delta: number): void {
    const level = this.weapons.honey ?? 0;
    if (level <= 0) {
      return;
    }
    this.honeyTimer += delta * (1 + (this.skills.haste ?? 0) * 0.1);
    if (this.honeyTimer < Math.max(900, 1600 - level * 80)) {
      return;
    }
    this.honeyTimer = 0;
    const target = this.findNearestEnemy();
    const x = target?.x ?? this.player.x;
    const y = target?.y ?? this.player.y;
    const radius = 28 + level * 3;
    this.throwHoney(x, y, radius, (5 + level * 1.5) * this.might());
  }

  private updatePuddles(): void {
    this.puddles = this.puddles.filter((puddle) => {
      if (this.elapsed >= puddle.until) {
        puddle.view.destroy();
        return false;
      }
      if (this.elapsed < puddle.nextTick) {
        return true;
      }
      puddle.nextTick = this.elapsed + 420;
      const radius = puddle.radius;
      this.enemies.getChildren().forEach((child) => {
        const enemy = child as EnemySprite;
        if (enemy.active && this.reachTo(puddle.x, puddle.y, enemy) <= radius) {
          this.hitEnemy(enemy, puddle.damage, { element: this.weaponElement('honey'), quiet: true, applyStatus: true });
          this.trail.setParticleTint(ELEMENTS[this.weaponElement('honey')].color);
          this.trail.emitParticleAt(enemy.x, enemy.y, 1);
        }
      });
      return true;
    });
  }

  private updateCandyRain(delta: number): void {
    const level = this.weapons.candyRain ?? 0;
    if (level <= 0) {
      return;
    }
    this.rainTimer += delta * (1 + (this.skills.haste ?? 0) * 0.1);
    if (this.rainTimer < Math.max(700, 1400 - level * 80)) {
      return;
    }
    this.rainTimer = 0;
    const targets = this.enemies
      .getChildren()
      .map((child) => child as EnemySprite)
      .filter((enemy) => enemy.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) < 280)
      .sort(() => Math.random() - 0.5)
      .slice(0, 1 + Math.floor(level / 2));
    const element = this.weaponElement('candyRain');
    const damage = (7 + level * 2) * this.might();
    targets.forEach((enemy) => this.dropCandy(enemy, damage, element));
  }

  private updateCotton(delta: number): void {
    const level = this.weapons.cotton ?? 0;
    if (level <= 0) {
      this.cottonCloud?.view.destroy();
      this.cottonCloud = undefined;
      return;
    }
    const radius = 42 + level * 4;
    if (!this.cottonCloud) {
      this.cottonCloud = {
        x: this.player.x,
        y: this.player.y,
        until: Number.POSITIVE_INFINITY,
        nextTick: 0,
        damage: (4 + level * 1.4) * this.might(),
        radius,
        view: this.makeAreaView(this.player.x, this.player.y, radius, ELEMENTS[this.weaponElement('cotton')].color, 'cotton'),
      };
    }
    this.cottonCloud.damage = (4 + level * 1.4) * this.might();
    this.cottonCloud.radius = radius;
    this.cottonCloud.view.setPosition(this.player.x, this.player.y);
    this.cottonCloud.view.setScale((radius / 46) * (1 + Math.sin(this.elapsed / 220) * 0.06));
    this.cottonCloud.view.rotation = Math.sin(this.elapsed / 500) * 0.08;
    this.cottonTimer += delta;
    if (this.cottonTimer < 360) {
      return;
    }
    this.cottonTimer = 0;
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && this.reachTo(this.player.x, this.player.y, enemy) <= radius) {
        this.hitEnemy(enemy, this.cottonCloud!.damage, {
          element: this.weaponElement('cotton'),
          quiet: true,
          applyStatus: true,
        });
      }
    });
  }

  private updateCaramel(delta: number): void {
    const level = this.weapons.caramel ?? 0;
    if (level <= 0) {
      return;
    }
    this.caramelTimer += delta * (1 + (this.skills.haste ?? 0) * 0.1);
    if (this.caramelTimer < Math.max(800, 1500 - level * 80)) {
      return;
    }
    this.caramelTimer = 0;
    const target = this.findNearestEnemy();
    if (!target) {
      return;
    }
    const radius = 36 + level * 5;
    const color = ELEMENTS[this.weaponElement('caramel')].color;
    this.pulseRing(target.x, target.y, color, radius, 320);
    this.pulseRing(target.x, target.y, 0xfff1c2, radius * 0.45, 220);
    this.flashAt(target.x, target.y, color, 1.1);
    this.burstAt(target.x, target.y, color, 10);
    this.lingerRing(target.x, target.y, color, radius);
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && this.reachTo(target.x, target.y, enemy) <= radius) {
        this.hitEnemy(enemy, (8 + level * 2) * this.might(), { element: this.weaponElement('caramel') });
      }
    });
  }

  private updateBurns(): void {
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active || this.elapsed >= enemy.burnUntil || this.elapsed < enemy.burnTickAt) {
        return;
      }
      enemy.burnTickAt = this.elapsed + 1000;
      this.burstAt(enemy.x, enemy.y - 8, 0xff7a4d, 3);
      this.hitEnemy(enemy, enemy.burnBasis * 0.05, { plain: true, quiet: true });
    });
  }

  private hitWithShot(shot: ShotSprite, enemy: EnemySprite): void {
    if (!shot.active || !enemy.active || shot.hitIds.includes(enemy.uid)) {
      return;
    }
    shot.hitIds.push(enemy.uid);
    this.hitEnemy(enemy, shot.damage, {
      element: shot.element,
      plain: shot.mode === 'shard' || shot.element === null,
    });
    if (shot.mode === 'bounce' && shot.pierceLeft > 0) {
      const next = this.nearestEnemy(shot.x, shot.y, 180, new Set(shot.hitIds));
      if (next) {
        shot.pierceLeft -= 1;
        const angle = Phaser.Math.Angle.Between(shot.x, shot.y, next.x, next.y);
        this.physics.velocityFromRotation(angle, 340, shot.body!.velocity);
        return;
      }
    }
    if (shot.pierceLeft > 0) {
      shot.pierceLeft -= 1;
      return;
    }
    shot.disableBody(true, true);
  }

  private updateOrbs(): void {
    const magnet = 70 + (this.skills.magnet ?? 0) * 22;
    this.orbs.getChildren().forEach((child) => {
      const orb = child as XpOrb;
      if (!orb.active) {
        return;
      }
      const dist = Phaser.Math.Distance.Between(orb.x, orb.y, this.player.x, this.player.y);
      if (dist < magnet) {
        this.physics.moveToObject(orb, this.player, 260);
      }
    });
  }

  private hitEnemy(
    enemy: EnemySprite,
    damage: number,
    options: { quiet?: boolean; element?: ElementId | null; plain?: boolean; chain?: boolean; applyStatus?: boolean } = {},
  ): void {
    if (!enemy.active) {
      return;
    }
    const element = options.plain ? null : (options.element ?? null);
    const dealt = element ? damage * ELEMENTS[element].hitMultiplier : damage;
    const applyStatus = options.applyStatus ?? !options.quiet;
    enemy.hp -= dealt;
    if (element === 'fire' && applyStatus) {
      enemy.burnUntil = this.elapsed + 5000;
      enemy.burnTickAt = Math.max(enemy.burnTickAt, this.elapsed + 1000);
      enemy.burnBasis = damage;
    }
    if (element === 'ice' && applyStatus) {
      enemy.chillUntil = this.elapsed + 8000;
      enemy.chillBasis = damage;
    }
    if (!options.quiet) {
      // 王的體型大又一直被打，整隻閃白會變成頻閃，只靠命中特效表現。
      if (!isBoss(enemy.kind)) {
        enemy.flashUntil = this.elapsed + 60;
        enemy.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      }
      this.playImpact(enemy.x, enemy.y, element);
      this.floatText(enemy.x, enemy.y - 16, `${Math.max(1, Math.round(dealt))}`, '#fff4c2');
      this.gainXp(SPAWN.xpPerHit);
    }
    if (element === 'lightning' && !options.chain && !options.quiet) {
      this.chainLightning(enemy, damage);
    }
    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
    }
  }

  private chainLightning(source: EnemySprite, basis: number): void {
    const hit = new Set<number>([source.uid]);
    let from = source;
    [0.6, 0.45].forEach((ratio) => {
      const next = this.nearestEnemy(from.x, from.y, GRID_SIZE * 3, hit);
      if (!next) {
        return;
      }
      hit.add(next.uid);
      this.playBolt(from.x, from.y, next.x, next.y);
      this.sparkBurst.explode(6, next.x, next.y);
      this.hitEnemy(next, basis * ratio, { element: null, plain: true, chain: true });
      from = next;
    });
  }

  private nearestEnemy(x: number, y: number, range: number, ignore: Set<number>): EnemySprite | null {
    let best: EnemySprite | null = null;
    let bestDist = range;
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active || ignore.has(enemy.uid)) {
        return;
      }
      const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
      if (dist <= bestDist) {
        best = enemy;
        bestDist = dist;
      }
    });
    return best;
  }

  private killEnemy(enemy: EnemySprite): void {
    const x = enemy.x;
    const y = enemy.y;
    const burning = this.elapsed < enemy.burnUntil;
    const chilled = this.elapsed < enemy.chillUntil;
    const burnBasis = enemy.burnBasis;
    const chillBasis = enemy.chillBasis;
    this.kills += 1;
    const def = ENEMIES[enemy.kind];
    this.deathBurst.explode(def.tier === 'normal' ? 14 : 28, x, y);
    enemy.disableBody(true, true);
    this.monsters.onKilled(enemy);
    if (isBoss(enemy.kind)) {
      this.rewardBossKill(enemy.kind, x, y);
    } else {
      this.dropOrb(x, y, def.xp);
    }
    if (def.tier !== 'normal') {
      this.cameras.main.shake(140, 0.006);
    }
    if (this.deathFxLeft <= 0) {
      return;
    }
    if (burning) {
      this.deathFxLeft -= 1;
      this.explodeBurn(x, y, burnBasis);
    }
    if (chilled) {
      this.deathFxLeft -= 1;
      this.fireIceShards(x, y, chillBasis);
    }
  }

  private rewardBossKill(kind: EnemyKind, x: number, y: number): void {
    const { xp, radius, tint } = ENEMIES[kind];
    for (let i = 0; i < BOSS.orbCount; i += 1) {
      const angle = (Math.PI * 2 * i) / BOSS.orbCount;
      this.dropOrb(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, xp / BOSS.orbCount);
    }
    this.hp = Math.min(this.maxHp, this.hp + BOSS.healOnKill);
    this.floatText(this.player.x, this.player.y - 44, `+${BOSS.healOnKill}`, '#9dffb0');
    this.flashAt(x, y, tint, 3);
    this.pulseRing(x, y, tint, radius * 2.4, 520);
    this.heartBurst.explode(16, x, y);
    if (kind === 'bigBoss' && this.countAlive('bigBoss') === 0) {
      this.victoryAt = this.elapsed + VICTORY_DELAY_MS;
      this.monsters.clear();
    }
  }

  private explodeBurn(x: number, y: number, basis: number): void {
    this.flashAt(x, y, 0xff7a4d, 1.3);
    this.pulseRing(x, y, 0xff7a4d, GRID_SIZE, 300);
    this.pulseRing(x, y, 0xfff1c2, GRID_SIZE * 0.55, 220);
    this.flameAt(x, y);
    this.burstAt(x, y, 0xff7a4d, 12);
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && this.reachTo(x, y, enemy) <= GRID_SIZE) {
        this.hitEnemy(enemy, basis * 0.3, { plain: true });
      }
    });
  }

  private fireIceShards(x: number, y: number, basis: number): void {
    this.pulseRing(x, y, 0xb8f3ff, 32, 200);
    this.flakeBurst.explode(8, x, y);
    const ignore = new Set<number>();
    for (let i = 0; i < 3; i += 1) {
      const target = this.nearestEnemy(x, y, GRID_SIZE * 4, ignore);
      if (!target) {
        return;
      }
      ignore.add(target.uid);
      const shot = this.shots.get(x, y, 'shard') as ShotSprite | null;
      if (!shot) {
        return;
      }
      const angle = Phaser.Math.Angle.Between(x, y, target.x, target.y);
      shot.enableBody(true, x, y, true, true);
      shot.setTexture('shard');
      shot.damage = basis * 0.4;
      shot.basis = basis;
      shot.element = null;
      shot.life = 700;
      shot.trailAt = 0;
      shot.pierceLeft = 0;
      shot.hitIds = [];
      shot.mode = 'shard';
      shot.turnAt = Number.POSITIVE_INFINITY;
      shot.setDepth(6);
      shot.clearTint();
      shot.setBlendMode(Phaser.BlendModes.ADD);
      shot.setScale(1.35);
      shot.setCircle(6, shot.width / 2 - 6, shot.height / 2 - 6);
      this.physics.velocityFromRotation(angle, 340, shot.body!.velocity);
      shot.rotation = angle;
    }
  }

  private dropOrb(x: number, y: number, value: number): void {
    const orb = this.orbs.get(x, y, 'xp') as XpOrb | null;
    if (!orb) {
      this.gainXp(value);
      return;
    }
    orb.enableBody(true, x, y, true, true);
    orb.value = value;
    orb.setDepth(4);
    orb.setCircle(8);
  }

  private collectOrb(orb: XpOrb): void {
    if (!orb.active) {
      return;
    }
    this.gainXp(orb.value);
    this.sparkBurst.explode(4, orb.x, orb.y);
    orb.disableBody(true, true);
  }

  private gainXp(amount: number): void {
    this.xp += amount * (1 + (this.skills.wisdom ?? 0) * 0.12) * this.character.passive.xpMultiplier;
    while (this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level += 1;
      const choices = this.rollChoices();
      if (choices.length === 0) {
        this.emitHud();
        continue;
      }
      this.openLevelUp(choices);
      this.emitHud();
      break;
    }
  }

  private openLevelUp(choices: UpgradeChoice[]): void {
    this.choosing = true;
    this.physics.pause();
    this.player.setVelocity(0, 0);
    EventBus.emit('level-up', choices);
  }

  private rollChoices(): UpgradeChoice[] {
    return rollDraft({
      weapons: this.weapons,
      weaponElements: this.weaponElements,
      boosts: this.skills,
      activePower: this.activePower,
      activeCooldown: this.activeCooldown,
      activeName: this.character.active.name,
      powerLabel: this.character.active.powerStat === 'duration' ? '凍結時長' : '技能傷害',
      canReduceCooldown: this.character.active.canReduceCooldown,
    });
  }

  private applyChoice(choiceId: string): void {
    if (!this.choosing) {
      return;
    }
    const [kind, id, element] = choiceId.split(':');
    if (kind === 'weapon') {
      const weaponId = id as WeaponId;
      if (!this.weaponElements[weaponId] && element) {
        this.weaponElements[weaponId] = element as ElementId;
      }
      this.weapons[weaponId] = (this.weapons[weaponId] ?? 0) + 1;
    }
    if (kind === 'boost') {
      const skillId = id as SkillId;
      if (skillId === 'heal') {
        this.hp = Math.min(this.maxHp, this.hp + 22);
      } else {
        this.skills[skillId] = (this.skills[skillId] ?? 0) + 1;
        if (skillId === 'vitality') {
          this.maxHp += 12;
          this.hp = Math.min(this.maxHp, this.hp + 18);
        }
      }
    }
    if (kind === 'active' && id === 'power') {
      this.activePower += 1;
    }
    if (kind === 'active' && id === 'cooldown') {
      this.activeCooldown += 1;
    }
    this.choosing = false;
    this.physics.resume();
    EventBus.emit('level-up-closed');
    this.emitHud();
  }

  private hurtPlayer(enemy: EnemySprite): void {
    if (!enemy.active || this.hurtLock > 0 || this.choosing || this.elapsed < enemy.frozenUntil) {
      return;
    }
    this.damagePlayer(this.monsters.touchDamage(enemy));
    this.monsters.onTouch(enemy);
  }

  private damagePlayer(amount: number): void {
    if (this.hurtLock > 0 || this.choosing || this.ended || this.victoryAt !== null) {
      return;
    }
    const raw = Math.max(1, amount - this.character.stats.defense - (this.skills.guard ?? 0));
    const damage = Math.max(1, Math.round(raw * this.character.passive.damageTakenMultiplier));
    this.hp -= damage;
    this.hurtLock = 700;
    this.player.setTint(0xff8b9a).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(120, () => {
      this.player.clearTint();
      this.player.setTintMode(Phaser.TintModes.MULTIPLY);
    });
    this.cameras.main.shake(120, 0.008);
    this.floatText(this.player.x, this.player.y - 28, `-${damage}`, '#ff8b9a');
  }

  private findNearestEnemy(): EnemySprite | null {
    let best: EnemySprite | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y);
      if (dist < bestDist) {
        best = enemy;
        bestDist = dist;
      }
    });
    return best;
  }

  private might(): number {
    return (this.character.stats.attack / 10) * (1 + (this.skills.might ?? 0) * 0.12);
  }

  private activePowerScale(): number {
    return 1 + this.activePower * 0.1;
  }

  private activeDurationMs(): number {
    return (this.character.active.durationMs ?? 2000) * this.activePowerScale();
  }

  private activeDamage(): number {
    return (this.character.active.damage ?? 42) * this.activePowerScale();
  }

  private activeCooldownMs(): number {
    const base = this.character.active.cooldownMs;
    return Math.max(base * 0.4, base * (1 - this.activeCooldown * 0.1));
  }

  private shotScale(texture: string, mode: ShotSprite['mode']): number {
    if (mode === 'boomerang') {
      return 1.35;
    }
    if (texture === 'needle' || texture === 'icicle') {
      return 1.2;
    }
    if (texture === 'berry') {
      return 1.4;
    }
    return 1.28;
  }

  private playMuzzle(element: ElementId | null, angle: number): void {
    const color = element ? ELEMENTS[element].color : 0xfff4c2;
    const x = this.player.x + Math.cos(angle) * 18;
    const y = this.player.y + Math.sin(angle) * 18;
    this.flashAt(x, y, color, 0.85);
    this.burstAt(x, y, color, 7);
    this.pulseRing(x, y, color, 28, 160);
  }

  private playImpact(x: number, y: number, element: ElementId | null): void {
    const color = element ? ELEMENTS[element].color : 0xfff4c2;
    this.flashAt(x, y, color, element === 'lightning' ? 1.15 : 0.95);
    this.pulseRing(x, y, color, element === 'lightning' ? 36 : 30, 240);
    this.pulseRing(x, y, 0xffffff, 16, 160);
    this.burstAt(x, y, color, element === 'fire' ? 9 : 7);
    if (element === 'fire') {
      this.flameAt(x, y);
    }
    if (element === 'ice') {
      this.flakeBurst.explode(7, x, y);
    }
    if (element === 'lightning') {
      this.playBolt(x, y - 42, x + (Math.random() - 0.5) * 14, y + 10);
      this.playBolt(x - 16, y - 8, x + 18, y + 12);
    }
    if (element === 'magic') {
      this.burstAt(x, y, 0xf0d8ff, 5);
    }
  }

  private burstAt(x: number, y: number, color: number, count: number): void {
    this.sparkBurst.setParticleTint(color);
    this.sparkBurst.explode(count, x, y);
    this.sparkBurst.setParticleTint(0xffffff);
  }

  private pulseRing(x: number, y: number, color: number, radius: number, duration: number): void {
    if (this.liveFx >= 52) {
      return;
    }
    this.liveFx += 1;
    const ring = this.add.circle(x, y, 6, color, 0.16).setStrokeStyle(4, color, 0.95).setDepth(8);
    this.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration,
      ease: 'Cubic.easeOut',
      onUpdate: () => ring.setRadius(ring.radius),
      onComplete: () => {
        ring.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
      },
    });
  }

  private makeAreaView(
    x: number,
    y: number,
    radius: number,
    color: number,
    kind: 'honey' | 'cotton',
  ): Phaser.GameObjects.Container {
    const view = this.add.container(x, y).setDepth(4);
    if (kind === 'honey') {
      view.add(this.add.ellipse(0, 4, radius * 2.1, radius * 1.35, color, 0.34));
      view.add(this.add.ellipse(-radius * 0.2, -2, radius * 1.1, radius * 0.7, 0xfff1c2, 0.22));
      view.add(this.add.ellipse(0, 4, radius * 2.1, radius * 1.35, color, 0).setStrokeStyle(3, color, 0.7));
    } else {
      view.add(this.add.image(-16, 4, 'cotton').setTint(color).setAlpha(0.82).setScale(1.05));
      view.add(this.add.image(16, 2, 'cotton').setTint(color).setAlpha(0.78).setScale(0.95));
      view.add(this.add.image(0, -8, 'cotton').setTint(0xffffff).setAlpha(0.7).setScale(1.1));
    }
    return view;
  }

  private dropCandy(enemy: EnemySprite, damage: number, element: ElementId): void {
    if (this.liveFx >= 52) {
      this.hitEnemy(enemy, damage, { element });
      return;
    }
    this.liveFx += 1;
    const color = ELEMENTS[element].color;
    const candy = this.add.image(enemy.x, enemy.y - 120, 'candy').setTint(color).setDepth(8).setScale(1.45).setBlendMode(Phaser.BlendModes.ADD);
    const streak = this.add.image(enemy.x, enemy.y - 78, 'slash').setTint(color).setDepth(7).setRotation(Math.PI / 2).setScale(1.3, 1.6).setAlpha(0.85).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: candy,
      y: enemy.y,
      angle: 50,
      duration: 220,
      ease: 'Cubic.easeIn',
      onUpdate: () => streak.setPosition(candy.x, candy.y - 28),
      onComplete: () => {
        const x = candy.x;
        const y = candy.y;
        candy.destroy();
        streak.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
        this.flashAt(x, y, color, 1);
        this.pulseRing(x, y, color, 34, 220);
        this.burstAt(x, y, color, 8);
        if (enemy.active) {
          this.hitEnemy(enemy, damage, { element });
        }
      },
    });
  }

  private flashAt(x: number, y: number, color: number, scale: number): void {
    if (this.liveFx >= 52) {
      return;
    }
    this.liveFx += 1;
    const flash = this.add.image(x, y, 'flash').setTint(color).setDepth(9).setScale(scale).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: flash,
      scale: scale * 1.55,
      alpha: 0,
      angle: 28,
      duration: 180,
      onComplete: () => {
        flash.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
      },
    });
  }

  private flameAt(x: number, y: number): void {
    if (this.liveFx >= 52) {
      return;
    }
    this.liveFx += 1;
    const flame = this.add.image(x, y - 8, 'flame').setTint(0xff9a4a).setDepth(9).setScale(0.8).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: flame,
      y: y - 28,
      alpha: 0,
      scale: 1.25,
      duration: 240,
      onComplete: () => {
        flame.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
      },
    });
  }

  private dropGhost(shot: ShotSprite, color: number): void {
    if (this.liveFx >= 52) {
      return;
    }
    this.liveFx += 1;
    const ghost = this.add
      .image(shot.x, shot.y, shot.texture.key)
      .setTint(color)
      .setAlpha(0.42)
      .setScale(shot.scaleX * 0.82)
      .setRotation(shot.rotation)
      .setDepth(5)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: shot.scaleX * 0.35,
      duration: 160,
      onComplete: () => {
        ghost.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
      },
    });
  }

  private popBubbles(x: number, y: number, radius: number, color: number): void {
    for (let i = 0; i < 8; i += 1) {
      if (this.liveFx >= 52) {
        return;
      }
      this.liveFx += 1;
      const angle = (Math.PI * 2 * i) / 8;
      const bubble = this.add.image(x, y, 'bubble').setTint(color).setDepth(8).setScale(0.45).setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: bubble,
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        scale: 0.9,
        alpha: 0,
        duration: 320,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          bubble.destroy();
          this.liveFx = Math.max(0, this.liveFx - 1);
        },
      });
    }
  }

  private throwHoney(x: number, y: number, radius: number, damage: number): void {
    const color = ELEMENTS[this.weaponElement('honey')].color;
    const land = () => {
      const view = this.makeAreaView(x, y, radius, color, 'honey');
      view.setScale(0.4);
      this.tweens.add({ targets: view, scale: 1, duration: 180, ease: 'Back.easeOut' });
      this.puddles.push({
        x,
        y,
        radius,
        until: this.elapsed + 2600,
        nextTick: this.elapsed,
        damage,
        view,
      });
      this.flashAt(x, y, color, 0.9);
      this.burstAt(x, y, color, 8);
    };
    if (this.liveFx >= 52) {
      land();
      return;
    }
    this.liveFx += 1;
    const drop = this.add.image(this.player.x, this.player.y, 'honey').setTint(color).setDepth(8).setScale(1.2).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: drop,
      x,
      y,
      duration: 220,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        drop.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
        land();
      },
    });
  }

  private lingerRing(x: number, y: number, color: number, radius: number): void {
    if (this.liveFx >= 52) {
      return;
    }
    this.liveFx += 1;
    const ring = this.add.circle(x, y, radius * 0.35, color, 0.12).setStrokeStyle(5, color, 0.9).setDepth(6);
    this.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 420,
      onUpdate: () => ring.setRadius(ring.radius),
      onComplete: () => {
        ring.destroy();
        this.liveFx = Math.max(0, this.liveFx - 1);
      },
    });
  }

  private playBolt(x1: number, y1: number, x2: number, y2: number): void {
    const bolt = this.add.graphics().setDepth(9);
    const points = [{ x: x1, y: y1 }];
    for (let i = 1; i < 5; i += 1) {
      const t = i / 5;
      points.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 16,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 16,
      });
    }
    points.push({ x: x2, y: y2 });
    const stroke = (width: number, color: number, alpha: number) => {
      bolt.lineStyle(width, color, alpha);
      bolt.beginPath();
      bolt.moveTo(points[0].x, points[0].y);
      points.slice(1).forEach((point) => bolt.lineTo(point.x, point.y));
      bolt.strokePath();
    };
    stroke(12, 0xffe066, 0.4);
    stroke(4, 0xfff8d2, 1);
    this.tweens.add({
      targets: bolt,
      alpha: 0,
      duration: 160,
      onComplete: () => bolt.destroy(),
    });
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, { fontFamily: 'Segoe UI', fontSize: '16px', color, stroke: '#1b1028', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(9);
    this.tweens.add({
      targets: label,
      y: y - 28,
      alpha: 0,
      duration: 520,
      onComplete: () => label.destroy(),
    });
  }

  private enableGlow(target: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, color: number, strength: number): void {
    if (this.renderer.type !== Phaser.WEBGL) {
      return;
    }
    target.enableFilters();
    target.filters?.external.addGlow(color, strength, 0, 1, false, 8, 10);
  }

  private emitHud(): void {
    const hud: HudState = {
      hp: Math.max(0, Math.ceil(this.hp)),
      maxHp: this.maxHp,
      level: this.level,
      xp: Math.floor(this.xp),
      xpToNext: xpToNext(this.level),
      timeMs: Math.floor(this.elapsed),
      kills: this.kills,
      enemies: this.enemies.countActive(true),
      bosses: this.enemies
        .getChildren()
        .map((child) => child as EnemySprite)
        .filter((enemy) => enemy.active && isBoss(enemy.kind))
        .sort((a, b) => ENEMIES[b.kind].hp - ENEMIES[a.kind].hp || a.uid - b.uid)
        .slice(0, 3)
        .map((enemy) => ({
          id: enemy.uid,
          name: ENEMIES[enemy.kind].name,
          big: enemy.kind === 'bigBoss',
          hp: Math.max(0, Math.ceil(enemy.hp)),
          maxHp: enemy.maxHp,
        })),
    };
    EventBus.emit('hud', hud);
  }

  private createSkillButton(): void {
    const x = GAME_WIDTH - 78;
    const y = GAME_HEIGHT - 118;
    const base = this.add.circle(0, 0, 46, 0x3a2458, 0.92).setStrokeStyle(3, 0xffd0ea, 0.9);
    const label = this.add
      .text(0, -6, this.character.active.name, {
        fontFamily: '"ZCOOL KuaiLe", "Microsoft JhengHei", sans-serif',
        fontSize: '16px',
        color: '#fff6fb',
        align: 'center',
        wordWrap: { width: 72 },
      })
      .setOrigin(0.5);
    this.skillCooldownLabel = this.add
      .text(0, 16, '', {
        fontFamily: '"ZCOOL KuaiLe", "Microsoft JhengHei", sans-serif',
        fontSize: '14px',
        color: '#8be7ff',
      })
      .setOrigin(0.5);
    this.skillButton = this.add.container(x, y, [base, label, this.skillCooldownLabel]);
    this.skillButton.setScrollFactor(0).setDepth(22).setSize(92, 92);
  }

  private isSkillButtonHit(pointer: Phaser.Input.Pointer): boolean {
    return Phaser.Math.Distance.Between(pointer.x, pointer.y, GAME_WIDTH - 78, GAME_HEIGHT - 118) <= 54;
  }

  private updateSkillUi(): void {
    const remain = Math.max(0, this.skillReadyAt - this.elapsed);
    this.skillCooldownLabel.setText(remain > 0 ? `${Math.ceil(remain / 1000)}` : '就緒');
    this.skillButton.setAlpha(remain > 0 ? 0.62 : 1);
    if (this.skillBanner) {
      this.skillBanner.setPosition(this.player.x, this.player.y - this.body.length * 1.05);
      if (this.elapsed >= this.skillBannerUntil && this.skillBanner.alpha > 0 && !this.skillBanner.getData('fading')) {
        this.skillBanner.setData('fading', true);
        this.tweens.add({
          targets: this.skillBanner,
          alpha: 0,
          duration: 400,
          onComplete: () => {
            this.skillBanner?.destroy();
            this.skillBanner = undefined;
          },
        });
      }
    }
  }

  private castActiveSkill(): void {
    if (this.ended || this.choosing || this.elapsed < this.skillReadyAt) {
      return;
    }
    this.skillReadyAt = this.elapsed + this.activeCooldownMs();
    this.showSkillBanner(this.character.active.name);
    if (this.character.active.kind === 'freezeAll') {
      this.freezeAllEnemies(this.activeDurationMs());
      return;
    }
    if (this.character.active.kind === 'frontShockwave') {
      this.castFrontShockwave();
    }
  }

  private showSkillBanner(name: string): void {
    this.skillBanner?.destroy();
    this.skillBanner = this.add
      .text(this.player.x, this.player.y - this.body.length * 1.05, name, {
        fontFamily: '"ZCOOL KuaiLe", "Microsoft JhengHei", sans-serif',
        fontSize: '28px',
        color: '#ffe38a',
        stroke: '#5a2a48',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(12);
    this.skillBannerUntil = this.elapsed + 2000;
    this.tweens.add({
      targets: this.skillBanner,
      y: this.skillBanner.y - 10,
      duration: 180,
      yoyo: true,
    });
  }

  private announce(text: string, color: string): void {
    const banner = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.3, text, {
        fontFamily: '"ZCOOL KuaiLe", "Microsoft JhengHei", sans-serif',
        fontSize: '52px',
        color,
        stroke: '#2a1230',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(23)
      .setScale(0.4);
    this.tweens.add({ targets: banner, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: banner, alpha: 0, delay: 1700, duration: 400, onComplete: () => banner.destroy() });
  }

  private freezeAllEnemies(durationMs: number): void {
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      enemy.frozenUntil = this.elapsed + durationMs;
      enemy.setVelocity(0, 0);
      enemy.setTint(0xb8f3ff);
    });
    this.cameras.main.flash(180, 255, 214, 234);
    this.pulseRing(this.player.x, this.player.y, 0xffd6ea, 420, 720);
    this.pulseRing(this.player.x, this.player.y, 0xffffff, 280, 560);
    this.pulseRing(this.player.x, this.player.y, 0xb8f3ff, 160, 420);
    this.heartBurst.explode(16, this.player.x, this.player.y);
    this.flakeBurst.explode(12, this.player.x, this.player.y);
    const frost = this.add.circle(this.player.x, this.player.y, 36, 0xffd6ea, 0.16).setStrokeStyle(4, 0xffffff, 0.55).setDepth(7);
    this.tweens.add({
      targets: frost,
      radius: 260,
      alpha: 0,
      duration: durationMs,
      onUpdate: () => frost.setRadius(frost.radius),
      onComplete: () => frost.destroy(),
    });
    this.cameras.main.shake(180, 0.005);
  }

  private castFrontShockwave(): void {
    const skill = this.character.active;
    const length = bodiesToPixels(skill.lengthBodies ?? 3, this.body.length);
    const halfWidth = bodiesToPixels(skill.widthBodies ?? 2, this.body.width) / 2;
    const damage = this.activeDamage() * this.might();
    const dir = this.facing.clone();
    if (dir.lengthSq() < 0.01) {
      dir.set(0, 1);
    }
    dir.normalize();
    const side = new Phaser.Math.Vector2(-dir.y, dir.x);
    this.playShockwave(dir, length, halfWidth);
    this.cameras.main.flash(140, 255, 214, 150);
    this.cameras.main.shake(160, 0.008);
    this.burstAt(this.player.x + dir.x * 36, this.player.y + dir.y * 36, 0xffe08a, 14);
    this.deathBurst.explode(16, this.player.x + dir.x * 36, this.player.y + dir.y * 36);
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      const offset = new Phaser.Math.Vector2(enemy.x - this.player.x, enemy.y - this.player.y);
      const forward = offset.dot(dir);
      const lateral = Math.abs(offset.dot(side));
      const extra = Math.max(0, ENEMIES[enemy.kind].radius - REACH_BASE_RADIUS);
      if (forward >= -this.body.length * 0.25 - extra && forward <= length + extra && lateral <= halfWidth + extra) {
        this.hitEnemy(enemy, damage);
      }
    });
  }

  private playShockwave(dir: Phaser.Math.Vector2, length: number, halfWidth: number): void {
    const originX = this.player.x;
    const originY = this.player.y;
    const angle = Math.atan2(dir.y, dir.x);
    const spread = Math.max(0.42, Math.atan2(halfWidth, Math.max(length * 0.7, 1)));
    const wave = this.add.graphics().setDepth(7);
    const strokeArc = (radius: number, width: number, color: number, alpha: number, arcSpread: number) => {
      if (radius < 6 || alpha <= 0.03) {
        return;
      }
      wave.lineStyle(width, color, alpha);
      wave.beginPath();
      wave.arc(originX, originY, radius, angle - arcSpread, angle + arcSpread, false, 0.03);
      wave.strokePath();
    };
    const draw = (progress: number) => {
      const travel = 1 - (1 - progress) * (1 - progress);
      const radius = 18 + (length - 18) * travel;
      const fade = Math.max(0, 1 - progress);
      wave.clear();
      wave.fillStyle(0xffc978, 0.2 * fade);
      wave.beginPath();
      wave.moveTo(originX, originY);
      wave.arc(originX, originY, radius, angle - spread, angle + spread, false);
      wave.closePath();
      wave.fillPath();
      strokeArc(radius + 12, 34, 0xffb15a, 0.28 * fade, spread);
      strokeArc(radius + 4, 16, 0xffe7b0, 0.7 * fade, spread);
      strokeArc(radius, 8, 0xffffff, fade, spread * 0.98);
      strokeArc(Math.max(14, radius - 18), 6, 0xffd08a, 0.9 * fade, spread * 0.86);
      strokeArc(Math.max(10, radius - 38), 4, 0xfff6d8, 0.55 * fade, spread * 0.7);
      strokeArc(Math.max(8, radius - 58), 3, 0xffb15a, 0.32 * fade, spread * 0.52);
    };
    draw(0);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 560,
      ease: 'Cubic.easeOut',
      onUpdate: (tween) => draw(tween.progress),
      onComplete: () => wave.destroy(),
    });
    this.pulseRing(originX + dir.x * 28, originY + dir.y * 28, 0xfff1c2, 46, 220);
    for (let i = -2; i <= 2; i += 1) {
      const sparkAngle = angle + (spread * i) / 2.2;
      this.burstAt(
        originX + Math.cos(sparkAngle) * length * 0.42,
        originY + Math.sin(sparkAngle) * length * 0.42,
        0xffe08a,
        5,
      );
    }
  }

  private finish(victory: boolean): void {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.physics.pause();
    this.player.setVelocity(0, 0);
    const result: RunResult = {
      survivedMs: this.elapsed,
      kills: this.kills,
      level: this.level,
      gold: 8 + this.kills + this.level * 3 + (victory ? 30 : 0),
      victory,
      masteryXp: 8 + this.level * 4 + Math.floor(this.kills / 4),
      characterId: this.character.id,
    };
    EventBus.emit('run-ended', result);
  }
}
