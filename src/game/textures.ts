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
  glowDot(shot, 14, 14, 12, 0xffffff, 0.22);
  glowDot(shot, 14, 15, 9, 0xfff4fb, 1);
  glowDot(shot, 11, 11, 3, 0xffffff, 0.85);
  finishTexture(shot, 'shot', 28, 28);

  const needle = beginTexture(scene);
  needle.fillStyle(0xffffff, 0.22);
  needle.fillEllipse(16, 16, 30, 12);
  needle.fillStyle(0xfff8e4, 1);
  needle.fillTriangle(2, 16, 24, 10, 24, 22);
  needle.fillStyle(0xffffff, 1);
  needle.fillTriangle(22, 11, 30, 16, 22, 21);
  finishTexture(needle, 'needle', 32, 32);

  const star = beginTexture(scene);
  glowDot(star, 14, 14, 12, 0xffffff, 0.2);
  star.fillStyle(0xfff4c8, 1);
  star.fillPoints(starPoints(14, 14, 11, 5), true);
  glowDot(star, 14, 14, 3.2, 0xffffff, 0.9);
  finishTexture(star, 'star', 28, 28);

  const bubble = beginTexture(scene);
  bubble.lineStyle(3, 0xffffff, 0.9);
  bubble.strokeCircle(18, 18, 13);
  bubble.fillStyle(0xffffff, 0.18);
  bubble.fillCircle(18, 18, 12);
  glowDot(bubble, 13, 13, 3.5, 0xffffff, 0.8);
  finishTexture(bubble, 'bubble', 36, 36);

  const boomerang = beginTexture(scene);
  boomerang.fillStyle(0xffffff, 0.2);
  boomerang.fillCircle(15, 15, 13);
  boomerang.fillStyle(0xfff1dc, 1);
  boomerang.fillEllipse(15, 15, 24, 10);
  boomerang.fillStyle(0xffffff, 0.9);
  boomerang.fillEllipse(12, 13, 8, 4);
  finishTexture(boomerang, 'boomerang', 30, 30);

  const honey = beginTexture(scene);
  honey.fillStyle(0xffffff, 0.2);
  honey.fillCircle(14, 14, 12);
  honey.fillStyle(0xfff0c8, 1);
  honey.fillEllipse(14, 16, 16, 18);
  glowDot(honey, 11, 12, 3, 0xffffff, 0.7);
  finishTexture(honey, 'honey', 28, 28);

  const icicle = beginTexture(scene);
  icicle.fillStyle(0xffffff, 0.2);
  icicle.fillEllipse(17, 17, 30, 14);
  icicle.fillStyle(0xe8fbff, 1);
  icicle.fillTriangle(3, 17, 22, 10, 22, 24);
  icicle.fillStyle(0xffffff, 0.95);
  icicle.fillTriangle(20, 11, 32, 17, 20, 23);
  finishTexture(icicle, 'icicle', 34, 34);

  const candy = beginTexture(scene);
  glowDot(candy, 11, 11, 10, 0xffffff, 0.22);
  glowDot(candy, 11, 12, 7, 0xfff6c8, 1);
  glowDot(candy, 9, 9, 2.4, 0xffffff, 0.85);
  finishTexture(candy, 'candy', 22, 22);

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
  macaron.fillStyle(0xffffff, 0.2);
  macaron.fillCircle(13, 13, 12);
  macaron.fillStyle(0xfff0f6, 1);
  macaron.fillEllipse(13, 9, 18, 10);
  macaron.fillEllipse(13, 17, 18, 10);
  macaron.fillStyle(0xffd6ea, 1);
  macaron.fillRect(5, 11, 16, 4);
  finishTexture(macaron, 'macaron', 26, 26);

  const berry = beginTexture(scene);
  glowDot(berry, 8, 8, 7, 0xffffff, 0.22);
  glowDot(berry, 8, 8, 5, 0xffe4ea, 1);
  glowDot(berry, 6, 6, 1.6, 0xffffff, 0.85);
  finishTexture(berry, 'berry', 16, 16);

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
