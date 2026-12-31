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

  const player = scene.make.graphics({ x: 0, y: 0 }, false);
  player.fillStyle(0xffd6ea, 1);
  player.fillEllipse(32, 36, 46, 40);
  player.fillStyle(0xfff7fb, 1);
  player.fillEllipse(32, 30, 34, 24);
  player.fillStyle(0x3b2448, 1);
  player.fillCircle(24, 30, 3.2);
  player.fillCircle(40, 30, 3.2);
  player.fillStyle(0xff8ec8, 1);
  player.fillCircle(20, 36, 3);
  player.fillCircle(44, 36, 3);
  player.lineStyle(2, 0x3b2448, 1);
  player.beginPath();
  player.arc(32, 38, 6, 0.15, Math.PI - 0.15);
  player.strokePath();
  player.generateTexture('player', 64, 64);
  player.destroy();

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
