import Phaser from 'phaser';

function beginTexture(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  return scene.make.graphics({ x: 0, y: 0 }, false);
}

function finishTexture(g: Phaser.GameObjects.Graphics, key: string, width: number, height: number): void {
  g.generateTexture(key, width, height);
  g.destroy();
}

function glowDot(g: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, color: number, alpha: number): void {
  g.fillStyle(color, alpha);
  g.fillCircle(x, y, radius);
}

export function createGameTextures(scene: Phaser.Scene): void {
  const spark = beginTexture(scene);
  glowDot(spark, 8, 8, 7, 0xfff1a8, 0.28);
  glowDot(spark, 8, 8, 4, 0xffffff, 1);
  finishTexture(spark, 'spark', 16, 16);

  const dot = beginTexture(scene);
  glowDot(dot, 9, 9, 8, 0xffffff, 0.28);
  glowDot(dot, 9, 9, 5, 0xffffff, 1);
  finishTexture(dot, 'dot', 18, 18);

  const xp = beginTexture(scene);
  glowDot(xp, 10, 10, 9, 0x8be7ff, 0.3);
  glowDot(xp, 10, 10, 6, 0xd7fbff, 1);
  glowDot(xp, 8, 8, 2, 0xffffff, 0.9);
  finishTexture(xp, 'xp', 20, 20);

  const shot = beginTexture(scene);
  glowDot(shot, 20, 20, 18, 0xffffff, 0.2);
  glowDot(shot, 20, 21, 13, 0xfff4fb, 1);
  shot.lineStyle(2, 0xffffff, 0.85);
  shot.strokeCircle(20, 21, 13);
  glowDot(shot, 15, 15, 4, 0xffffff, 0.95);
  finishTexture(shot, 'shot', 40, 40);

  const needle = beginTexture(scene);
  needle.fillStyle(0xffffff, 0.18);
  needle.fillEllipse(24, 16, 46, 16);
  needle.fillStyle(0xfff8e4, 1);
  needle.fillTriangle(2, 16, 34, 8, 34, 24);
  needle.fillStyle(0xffffff, 1);
  needle.fillTriangle(32, 9, 46, 16, 32, 23);
  needle.lineStyle(2, 0xffffff, 0.7);
  needle.strokeTriangle(2, 16, 34, 8, 34, 24);
  finishTexture(needle, 'needle', 48, 32);

  const star = beginTexture(scene);
  glowDot(star, 20, 20, 18, 0xffffff, 0.22);
  star.fillStyle(0xfff4c8, 1);
  star.fillPoints(starPoints(20, 20, 16, 7), true);
  star.lineStyle(2, 0xffffff, 0.8);
  star.strokePoints(starPoints(20, 20, 16, 7), true);
  glowDot(star, 20, 20, 4, 0xffffff, 0.95);
  finishTexture(star, 'star', 40, 40);

  const bubble = beginTexture(scene);
  bubble.lineStyle(3, 0xffffff, 0.9);
  bubble.strokeCircle(18, 18, 13);
  bubble.fillStyle(0xffffff, 0.18);
  bubble.fillCircle(18, 18, 12);
  glowDot(bubble, 13, 13, 3.5, 0xffffff, 0.8);
  finishTexture(bubble, 'bubble', 36, 36);

  const boomerang = beginTexture(scene);
  boomerang.fillStyle(0xffffff, 0.18);
  boomerang.fillCircle(20, 20, 18);
  boomerang.fillStyle(0xfff1dc, 1);
  boomerang.fillEllipse(20, 20, 34, 14);
  boomerang.lineStyle(2, 0xffffff, 0.85);
  boomerang.strokeEllipse(20, 20, 34, 14);
  boomerang.fillStyle(0xffffff, 0.95);
  boomerang.fillEllipse(15, 16, 12, 5);
  finishTexture(boomerang, 'boomerang', 40, 40);

  const honey = beginTexture(scene);
  honey.fillStyle(0xffffff, 0.2);
  honey.fillCircle(14, 14, 12);
  honey.fillStyle(0xfff0c8, 1);
  honey.fillEllipse(14, 16, 16, 18);
  glowDot(honey, 11, 12, 3, 0xffffff, 0.7);
  finishTexture(honey, 'honey', 28, 28);

  const icicle = beginTexture(scene);
  icicle.fillStyle(0xffffff, 0.18);
  icicle.fillEllipse(24, 18, 46, 18);
  icicle.fillStyle(0xe8fbff, 1);
  icicle.fillTriangle(2, 18, 32, 8, 32, 28);
  icicle.fillStyle(0xffffff, 0.95);
  icicle.fillTriangle(30, 9, 46, 18, 30, 27);
  icicle.lineStyle(2, 0xffffff, 0.75);
  icicle.strokeTriangle(2, 18, 32, 8, 32, 28);
  finishTexture(icicle, 'icicle', 48, 36);

  const candy = beginTexture(scene);
  glowDot(candy, 16, 16, 14, 0xffffff, 0.22);
  glowDot(candy, 16, 17, 10, 0xfff6c8, 1);
  candy.lineStyle(2, 0xffffff, 0.8);
  candy.strokeCircle(16, 17, 10);
  glowDot(candy, 12, 12, 3, 0xffffff, 0.9);
  finishTexture(candy, 'candy', 32, 32);

  const shard = beginTexture(scene);
  shard.fillStyle(0xe8fbff, 1);
  shard.fillTriangle(10, 2, 16, 17, 4, 17);
  shard.fillStyle(0xffffff, 0.8);
  shard.fillTriangle(10, 5, 13, 15, 8, 15);
  finishTexture(shard, 'shard', 20, 20);

  const cotton = beginTexture(scene);
  glowDot(cotton, 18, 20, 12, 0xffffff, 0.9);
  glowDot(cotton, 11, 16, 8, 0xfff7fc, 0.95);
  glowDot(cotton, 25, 16, 8, 0xfff7fc, 0.95);
  glowDot(cotton, 18, 12, 7, 0xffffff, 0.9);
  finishTexture(cotton, 'cotton', 36, 36);

  const macaron = beginTexture(scene);
  macaron.fillStyle(0xffffff, 0.18);
  macaron.fillCircle(18, 18, 16);
  macaron.fillStyle(0xfff0f6, 1);
  macaron.fillEllipse(18, 12, 28, 14);
  macaron.fillEllipse(18, 24, 28, 14);
  macaron.fillStyle(0xffd6ea, 1);
  macaron.fillRect(5, 15, 26, 6);
  macaron.lineStyle(2, 0xffffff, 0.7);
  macaron.strokeEllipse(18, 12, 28, 14);
  macaron.strokeEllipse(18, 24, 28, 14);
  finishTexture(macaron, 'macaron', 36, 36);

  const berry = beginTexture(scene);
  glowDot(berry, 12, 12, 11, 0xffffff, 0.22);
  glowDot(berry, 12, 12, 7, 0xffe4ea, 1);
  berry.lineStyle(2, 0xffffff, 0.75);
  berry.strokeCircle(12, 12, 7);
  glowDot(berry, 9, 9, 2.2, 0xffffff, 0.9);
  finishTexture(berry, 'berry', 24, 24);

  const caramel = beginTexture(scene);
  caramel.lineStyle(4, 0xfff0d2, 1);
  caramel.strokeCircle(14, 14, 9);
  caramel.fillStyle(0xffffff, 0.16);
  caramel.fillCircle(14, 14, 8);
  finishTexture(caramel, 'caramel', 28, 28);

  const flake = beginTexture(scene);
  flake.lineStyle(2, 0xffffff, 0.95);
  for (let i = 0; i < 3; i += 1) {
    const angle = (Math.PI * i) / 3;
    flake.lineBetween(9 - Math.cos(angle) * 7, 9 - Math.sin(angle) * 7, 9 + Math.cos(angle) * 7, 9 + Math.sin(angle) * 7);
  }
  finishTexture(flake, 'flake', 18, 18);

  const heart = beginTexture(scene);
  heart.fillStyle(0xffd6ea, 1);
  heart.fillCircle(7, 8, 4);
  heart.fillCircle(13, 8, 4);
  heart.fillTriangle(3.4, 9, 16.6, 9, 10, 17);
  finishTexture(heart, 'heart', 20, 20);

  const flash = beginTexture(scene);
  flash.fillStyle(0xffffff, 0.95);
  flash.fillPoints(starPoints(24, 24, 22, 7), true);
  glowDot(flash, 24, 24, 8, 0xffffff, 1);
  finishTexture(flash, 'flash', 48, 48);

  const slash = beginTexture(scene);
  slash.fillStyle(0xffffff, 0.2);
  slash.fillEllipse(28, 10, 54, 16);
  slash.fillStyle(0xffffff, 0.95);
  slash.fillEllipse(28, 10, 46, 6);
  finishTexture(slash, 'slash', 56, 20);

  const flame = beginTexture(scene);
  flame.fillStyle(0xffffff, 0.25);
  flame.fillEllipse(12, 18, 20, 28);
  flame.fillStyle(0xfff1c2, 1);
  flame.fillTriangle(12, 2, 20, 22, 4, 22);
  flame.fillStyle(0xffffff, 0.9);
  flame.fillTriangle(12, 8, 16, 22, 8, 22);
  finishTexture(flame, 'flame', 24, 32);

  drawEnemy(scene, 'jelly', 40, 0xff9ad5, false);
  drawEnemy(scene, 'spike', 34, 0xffd36b, true);
  drawEnemy(scene, 'shroom', 46, 0x9dffb0, false);
  drawEnemy(scene, 'bat', 36, 0x8be7ff, false);
  drawEnemy(scene, 'elite', 58, 0xff8b9a, true);

  const tile = scene.make.graphics({ x: 0, y: 0 }, false);
  tile.fillStyle(0x24183c, 1);
  tile.fillRect(0, 0, 64, 64);
  tile.fillStyle(0x2d1f4a, 1);
  tile.fillCircle(16, 18, 10);
  tile.fillCircle(48, 42, 12);
  tile.lineStyle(1, 0x3b2a5c, 0.8);
  tile.strokeRect(0, 0, 64, 64);
  tile.generateTexture('ground', 64, 64);
  tile.destroy();
}

function starPoints(cx: number, cy: number, outer: number, inner: number): Phaser.Math.Vector2[] {
  const points: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (Math.PI * i) / 5;
    points.push(new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
  }
  return points;
}

function drawEnemy(
  scene: Phaser.Scene,
  key: string,
  size: number,
  color: number,
  spikes: boolean,
): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const c = size / 2;
  if (spikes) {
    g.fillStyle(color, 1);
    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI * 2 * i) / 8;
      g.fillTriangle(
        c + Math.cos(angle) * (c - 4),
        c + Math.sin(angle) * (c - 4),
        c + Math.cos(angle + 0.28) * (c - 12),
        c + Math.sin(angle + 0.28) * (c - 12),
        c + Math.cos(angle - 0.28) * (c - 12),
        c + Math.sin(angle - 0.28) * (c - 12),
      );
    }
  }
  g.fillStyle(color, 1);
  g.fillCircle(c, c + 1, c - 10);
  g.fillStyle(0x2a1838, 1);
  g.fillCircle(c - 6, c - 1, 2.4);
  g.fillCircle(c + 6, c - 1, 2.4);
  g.generateTexture(key, size, size);
  g.destroy();
}
