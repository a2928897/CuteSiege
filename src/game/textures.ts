import Phaser from 'phaser';

function makeCircle(
  scene: Phaser.Scene,
  key: string,
  radius: number,
  color: number,
  glow = false,
): void {
  const size = radius * 2 + 8;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  if (glow) {
    g.fillStyle(color, 0.22);
    g.fillCircle(size / 2, size / 2, radius + 3);
  }
  g.fillStyle(color, 1);
  g.fillCircle(size / 2, size / 2, radius);
  g.generateTexture(key, size, size);
  g.destroy();
}

export function createGameTextures(scene: Phaser.Scene): void {
  makeCircle(scene, 'dot', 6, 0xffffff, true);
  makeCircle(scene, 'spark', 4, 0xfff1a8, true);
  makeCircle(scene, 'xp', 7, 0x8be7ff, true);
  makeCircle(scene, 'shot', 8, 0xffc6ea, true);
  makeCircle(scene, 'needle', 5, 0xfff3c4, true);
  makeCircle(scene, 'star', 9, 0xffe38a, true);
  makeCircle(scene, 'bubble', 16, 0xb8f3ff, true);
  makeCircle(scene, 'boomerang', 10, 0xffc08a, true);
  makeCircle(scene, 'honey', 12, 0xffb15a, true);
  makeCircle(scene, 'icicle', 7, 0xb8f3ff, true);
  makeCircle(scene, 'candy', 6, 0xffe066, true);
  makeCircle(scene, 'shard', 5, 0xd7f6ff, true);
  makeCircle(scene, 'cotton', 14, 0xfff4fb, true);
  makeCircle(scene, 'macaron', 9, 0xffd0ea, true);
  makeCircle(scene, 'berry', 5, 0xff8b9a, true);
  makeCircle(scene, 'caramel', 11, 0xffc08a, true);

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
