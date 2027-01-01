import Phaser from 'phaser';
import { CharacterDef, characterAsset, getCharacter } from '../../app/core/characters';
import { EventBus } from '../../app/core/event-bus';
import { HudState, RunResult, UpgradeChoice } from '../../app/core/models';
import {
  ELEMENTS,
  ElementId,
  ENEMIES,
  EnemyKind,
  GRID_SIZE,
  SkillId,
  WeaponId,
  xpToNext,
} from '../catalog';
import { rollDraft, rollElement } from '../draft';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  MAX_ENEMIES,
  RUN_DURATION_MS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { BODY_LENGTH, BodyMetrics, bodiesToPixels, measureBody } from '../distance';
import { createGameTextures } from '../textures';

interface EnemySprite extends Phaser.Physics.Arcade.Sprite {
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  touchDamage: number;
  moveSpeed: number;
  wobble: number;
  frozenUntil: number;
  flashUntil: number;
  starFxAt: number;
  burnUntil: number;
  burnTickAt: number;
  burnBasis: number;
  chillUntil: number;
  chillBasis: number;
  uid: number;
}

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

interface HoneyPuddle {
  x: number;
  y: number;
  until: number;
  nextTick: number;
  damage: number;
  view: Phaser.GameObjects.Arc;
}

interface XpOrb extends Phaser.Physics.Arcade.Sprite {
  value: number;
}

export class BattleScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private enemies!: Phaser.Physics.Arcade.Group;
  private shots!: Phaser.Physics.Arcade.Group;
  private orbs!: Phaser.Physics.Arcade.Group;
  private stars: Phaser.Physics.Arcade.Image[] = [];
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private sparkBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private deathBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trail!: Phaser.GameObjects.Particles.ParticleEmitter;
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

    this.enemies = this.physics.add.group({ maxSize: MAX_ENEMIES, runChildUpdate: false });
    this.shots = this.physics.add.group({ maxSize: 120 });
    this.orbs = this.physics.add.group({ maxSize: 80 });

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
      lifespan: 180,
      speed: 8,
      scale: { start: 0.45, end: 0 },
      alpha: { start: 0.7, end: 0 },
      blendMode: 'ADD',
      maxParticles: 220,
      maxAliveParticles: 220,
    });
    this.sparkBurst.setDepth(8);
    this.deathBurst.setDepth(8);
    this.trail.setDepth(4);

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
    } else if (this.elapsed >= RUN_DURATION_MS) {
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
    this.spawnTimer += delta;
    this.eliteTimer += delta;
    const pace = Math.max(420, 1100 - this.elapsed / 18);
    if (this.spawnTimer >= pace) {
      this.spawnTimer = 0;
      this.spawnEnemy(this.pickKind());
    }
    if (this.eliteTimer >= 45000) {
      this.eliteTimer = 0;
      this.spawnEnemy('elite');
    }
  }

  private pickKind(): EnemyKind {
    const t = this.elapsed / 1000;
    const roll = Math.random();
    if (t > 90 && roll > 0.78) return 'shroom';
    if (t > 50 && roll > 0.58) return 'bat';
    if (t > 20 && roll > 0.42) return 'spike';
    return 'jelly';
  }

  private spawnEnemy(kind: EnemyKind): void {
    if (this.enemies.countActive(true) >= MAX_ENEMIES) {
      return;
    }
    const def = ENEMIES[kind];
    const angle = Math.random() * Math.PI * 2;
    const dist = 420 + Math.random() * 80;
    const x = Phaser.Math.Clamp(this.player.x + Math.cos(angle) * dist, 40, WORLD_WIDTH - 40);
    const y = Phaser.Math.Clamp(this.player.y + Math.sin(angle) * dist, 40, WORLD_HEIGHT - 40);
    const enemy = this.enemies.get(x, y, kind) as EnemySprite | null;
    if (!enemy) {
      return;
    }
    enemy.enableBody(true, x, y, true, true);
    enemy.setTexture(kind);
    enemy.kind = kind;
    enemy.maxHp = def.hp + Math.floor(this.elapsed / 30000) * 4;
    enemy.hp = enemy.maxHp;
    enemy.touchDamage = def.damage;
    enemy.moveSpeed = def.speed;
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
    enemy.setCircle(def.radius, enemy.width / 2 - def.radius, enemy.height / 2 - def.radius);
    enemy.setDepth(3);
    enemy.clearTint();
    enemy.setAlpha(1);
  }

  private updateEnemies(delta: number): void {
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      if (this.elapsed < enemy.frozenUntil) {
        enemy.setVelocity(0, 0);
        enemy.setTint(0xb8f3ff);
        return;
      }
      if (this.elapsed < enemy.flashUntil) {
        enemy.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else if (enemy.isTinted) {
        enemy.clearTint();
        enemy.setTintMode(Phaser.TintModes.MULTIPLY);
      }
      enemy.wobble += delta / 180;
      let tx = this.player.x;
      let ty = this.player.y;
      if (enemy.kind === 'bat') {
        tx += Math.cos(enemy.wobble) * 70;
        ty += Math.sin(enemy.wobble * 1.4) * 50;
      }
      const chilled = this.elapsed < enemy.chillUntil;
      this.physics.moveTo(enemy, tx, ty, enemy.moveSpeed * (chilled ? 0.7 : 1));
      if (enemy.kind === 'spike' && Math.sin(enemy.wobble) > 0.92) {
        enemy.setVelocity(enemy.body!.velocity.x * 1.8, enemy.body!.velocity.y * 1.8);
      }
    });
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
      shot.setCircle(8, shot.width / 2 - 8, shot.height / 2 - 8);
      this.physics.velocityFromRotation(angle, speed, shot.body!.velocity);
      this.sparkBurst.explode(6, this.player.x, this.player.y);
    }
  }

  private weaponElement(weaponId: WeaponId): ElementId {
    return this.weaponElements[weaponId] ?? 'magic';
  }

  private updateStarRing(delta: number): void {
    const level = this.weapons.starRing ?? 0;
    if (level <= 0) {
      this.stars.forEach((star) => star.disableBody(true, true));
      return;
    }
    const count = 1 + level;
    while (this.stars.length < count) {
      const star = this.physics.add.image(this.player.x, this.player.y, 'star');
      star.setCircle(10);
      star.setDepth(6);
      this.enableGlow(star, ELEMENTS[this.weaponElement('starRing')].color, 2);
      star.setTint(ELEMENTS[this.weaponElement('starRing')].color);
      this.stars.push(star);
    }
    this.stars.forEach((star, index) => {
      if (index >= count) {
        star.disableBody(true, true);
        return;
      }
      star.enableBody(true, star.x, star.y, true, true);
      const angle = this.elapsed / 280 + (Math.PI * 2 * index) / count;
      const radius = 54 + level * 6;
      star.setPosition(this.player.x + Math.cos(angle) * radius, this.player.y + Math.sin(angle) * radius);
      star.rotation += delta / 180;
    });
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      this.stars.forEach((star) => {
        if (star.active && Phaser.Math.Distance.Between(star.x, star.y, enemy.x, enemy.y) < 24) {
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
    const ring = this.add.circle(this.player.x, this.player.y, 12, ELEMENTS[this.weaponElement('bubble')].color, 0.28).setDepth(7);
    this.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 280,
      onUpdate: () => ring.setRadius(ring.radius),
      onComplete: () => ring.destroy(),
    });
    this.deathBurst.explode(18, this.player.x, this.player.y);
    this.cameras.main.shake(80, 0.003);
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) <= radius) {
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
      if (this.elapsed - shot.trailAt >= 40) {
        shot.trailAt = this.elapsed;
        this.trail.emitParticleAt(shot.x, shot.y, 1);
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
    const view = this.add.circle(x, y, 28 + level * 3, ELEMENTS[this.weaponElement('honey')].color, 0.28).setDepth(4);
    this.puddles.push({
      x,
      y,
      until: this.elapsed + 2600,
      nextTick: this.elapsed,
      damage: (5 + level * 1.5) * this.might(),
      view,
    });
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
      const radius = puddle.view.radius;
      this.enemies.getChildren().forEach((child) => {
        const enemy = child as EnemySprite;
        if (enemy.active && Phaser.Math.Distance.Between(puddle.x, puddle.y, enemy.x, enemy.y) <= radius) {
          this.hitEnemy(enemy, puddle.damage, { element: this.weaponElement('honey'), quiet: true, applyStatus: true });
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
    targets.forEach((enemy) => {
      this.sparkBurst.explode(8, enemy.x, enemy.y);
      this.hitEnemy(enemy, (7 + level * 2) * this.might(), { element: this.weaponElement('candyRain') });
    });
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
        view: this.add.circle(this.player.x, this.player.y, radius, ELEMENTS[this.weaponElement('cotton')].color, 0.22).setDepth(4),
      };
    }
    this.cottonCloud.damage = (4 + level * 1.4) * this.might();
    this.cottonCloud.view.setPosition(this.player.x, this.player.y).setRadius(radius);
    this.cottonTimer += delta;
    if (this.cottonTimer < 360) {
      return;
    }
    this.cottonTimer = 0;
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) <= radius) {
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
    const ring = this.add.circle(target.x, target.y, 8, color, 0.3).setDepth(7);
    this.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 240,
      onUpdate: () => ring.setRadius(ring.radius),
      onComplete: () => ring.destroy(),
    });
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && Phaser.Math.Distance.Between(target.x, target.y, enemy.x, enemy.y) <= radius) {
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
      enemy.flashUntil = this.elapsed + 60;
      enemy.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      this.sparkBurst.explode(5, enemy.x, enemy.y);
      this.floatText(enemy.x, enemy.y - 16, `${Math.max(1, Math.round(dealt))}`, '#fff4c2');
      this.gainXp(1);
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
    this.deathBurst.explode(enemy.kind === 'elite' ? 28 : 14, x, y);
    this.dropOrb(x, y, ENEMIES[enemy.kind].xp);
    enemy.disableBody(true, true);
    if (enemy.kind === 'elite') {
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

  private explodeBurn(x: number, y: number, basis: number): void {
    const blast = this.add.circle(x, y, 10, 0xff7a4d, 0.35).setDepth(7);
    this.tweens.add({
      targets: blast,
      radius: GRID_SIZE,
      alpha: 0,
      duration: 220,
      onUpdate: () => blast.setRadius(blast.radius),
      onComplete: () => blast.destroy(),
    });
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (enemy.active && Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) <= GRID_SIZE) {
        this.hitEnemy(enemy, basis * 0.3, { plain: true });
      }
    });
  }

  private fireIceShards(x: number, y: number, basis: number): void {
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
      shot.setCircle(6, shot.width / 2 - 6, shot.height / 2 - 6);
      this.physics.velocityFromRotation(angle, 340, shot.body!.velocity);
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
    const raw = Math.max(1, enemy.touchDamage - this.character.stats.defense - (this.skills.guard ?? 0));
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
    const ring = this.add.circle(this.player.x, this.player.y, 18, 0xffd6ea, 0.28).setDepth(7);
    this.tweens.add({
      targets: ring,
      radius: 220,
      alpha: 0,
      duration: 420,
      onUpdate: () => ring.setRadius(ring.radius),
      onComplete: () => ring.destroy(),
    });
    this.sparkBurst.explode(22, this.player.x, this.player.y);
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
    this.cameras.main.shake(120, 0.006);
    this.deathBurst.explode(16, this.player.x + dir.x * 36, this.player.y + dir.y * 36);
    this.enemies.getChildren().forEach((child) => {
      const enemy = child as EnemySprite;
      if (!enemy.active) {
        return;
      }
      const offset = new Phaser.Math.Vector2(enemy.x - this.player.x, enemy.y - this.player.y);
      const forward = offset.dot(dir);
      const lateral = Math.abs(offset.dot(side));
      if (forward >= -this.body.length * 0.25 && forward <= length && lateral <= halfWidth) {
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
      strokeArc(radius + 8, 26, 0xffc978, 0.32 * fade, spread);
      strokeArc(radius, 12, 0xffffff, fade, spread);
      strokeArc(Math.max(14, radius - 16), 6, 0xffe08a, 0.95 * fade, spread * 0.9);
      strokeArc(Math.max(10, radius - 34), 4, 0xfff6d8, 0.6 * fade, spread * 0.72);
      strokeArc(Math.max(8, radius - 54), 3, 0xffb15a, 0.35 * fade, spread * 0.55);
    };
    draw(0);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 500,
      ease: 'Cubic.easeOut',
      onUpdate: (tween) => draw(tween.progress),
      onComplete: () => wave.destroy(),
    });
    for (let i = -2; i <= 2; i += 1) {
      const sparkAngle = angle + (spread * i) / 2.2;
      this.sparkBurst.explode(
        5,
        originX + Math.cos(sparkAngle) * length * 0.42,
        originY + Math.sin(sparkAngle) * length * 0.42,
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
