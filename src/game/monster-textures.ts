import Phaser from 'phaser';
import { ENEMIES, EnemyKind } from './monsters';

/** 貼圖用兩倍解析度繪製，上場時縮回一半，邊緣才不會鋸齒。 */
export const ENEMY_TEXTURE_SCALE = 2;
export const FOE_SHOT_TEXTURE = 'foe-shot';

type Ctx = CanvasRenderingContext2D;
type Mood = 'plain' | 'angry' | 'worried' | 'gentle' | 'evil';

const INK = '#4a2038';
const TAU = Math.PI * 2;

/** 所有怪物都畫在 -50..50 的座標裡，再依 size 縮放。 */
const PAINTERS: Record<EnemyKind, (ctx: Ctx) => void> = {
  jelly: paintJelly,
  mini: paintMini,
  spike: paintSpike,
  bat: paintBat,
  popper: paintPopper,
  shroom: paintShroom,
  puff: paintPuff,
  pudding: paintPudding,
  elite: paintElite,
  miniBoss: paintMiniBoss,
  bigBoss: paintBigBoss,
};

export function createMonsterTextures(scene: Phaser.Scene): void {
  (Object.keys(PAINTERS) as EnemyKind[]).forEach((kind) => {
    paintTexture(scene, kind, ENEMIES[kind].size * ENEMY_TEXTURE_SCALE, PAINTERS[kind]);
  });
  paintTexture(scene, FOE_SHOT_TEXTURE, 52, paintFoeShot);
}

function paintTexture(
  scene: Phaser.Scene,
  key: string,
  pixels: number,
  paint: (ctx: Ctx) => void,
): void {
  const texture = scene.textures.createCanvas(key, pixels, pixels);
  if (!texture) {
    return;
  }
  const ctx = texture.context;
  ctx.translate(pixels / 2, pixels / 2);
  ctx.scale(pixels / 100, pixels / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  paint(ctx);
  texture.refresh();
}

function shade(ctx: Ctx, light: string, dark: string, top = -45, bottom = 45): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, dark);
  return gradient;
}

function shape(ctx: Ctx, fill: string | CanvasGradient, draw: () => void, line = 3): void {
  ctx.beginPath();
  draw();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}

function oval(
  ctx: Ctx,
  fill: string | CanvasGradient,
  x: number,
  y: number,
  rx: number,
  ry: number,
  line = 3,
  turn = 0,
): void {
  shape(ctx, fill, () => ctx.ellipse(x, y, rx, ry, turn, 0, TAU), line);
}

function poly(ctx: Ctx, fill: string | CanvasGradient, points: number[][], line = 3): void {
  shape(
    ctx,
    fill,
    () => {
      points.forEach(([x, y], index) => (index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
    },
    line,
  );
}

function shine(ctx: Ctx, x: number, y: number, rx: number, ry: number, turn = -0.5): void {
  oval(ctx, 'rgba(255,255,255,0.65)', x, y, rx, ry, 0, turn);
}

function face(ctx: Ctx, y: number, gap: number, eye: number, mood: Mood): void {
  [-1, 1].forEach((side) => {
    const x = gap * side;
    oval(ctx, INK, x, y, eye, eye * 1.25, 0);
    oval(
      ctx,
      mood === 'evil' ? '#ffe066' : '#ffffff',
      x - eye * 0.25,
      y - eye * 0.45,
      eye * 0.38,
      eye * 0.42,
      0,
    );
    oval(
      ctx,
      'rgba(255,110,140,0.55)',
      x + side * eye * 1.5,
      y + eye * 1.7,
      eye * 0.95,
      eye * 0.6,
      0,
    );
    ctx.strokeStyle = INK;
    ctx.lineWidth = eye * 0.5;
    ctx.beginPath();
    if (mood === 'angry' || mood === 'evil') {
      ctx.moveTo(x + side * eye * 1.3, y - eye * 2.3);
      ctx.lineTo(x - side * eye * 0.9, y - eye * 1.4);
    } else if (mood === 'worried') {
      ctx.moveTo(x + side * eye * 1.3, y - eye * 1.5);
      ctx.lineTo(x - side * eye * 0.7, y - eye * 2.2);
    } else if (mood === 'gentle') {
      ctx.moveTo(x + side * eye * 0.7, y - eye * 0.9);
      ctx.lineTo(x + side * eye * 1.7, y - eye * 1.5);
    }
    ctx.stroke();
  });
  const mouthY = y + eye * 1.9;
  if (mood === 'evil') {
    shape(
      ctx,
      '#7a1f3d',
      () => {
        ctx.moveTo(-eye * 2, mouthY);
        ctx.quadraticCurveTo(0, mouthY + eye * 3.4, eye * 2, mouthY);
        ctx.closePath();
      },
      eye * 0.35,
    );
    [-1, 1].forEach((side) =>
      poly(
        ctx,
        '#ffffff',
        [
          [side * eye * 1.35, mouthY],
          [side * eye * 0.65, mouthY],
          [side * eye, mouthY + eye],
        ],
        0,
      ),
    );
    return;
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = eye * 0.45;
  ctx.beginPath();
  if (mood === 'angry' || mood === 'worried') {
    ctx.arc(0, mouthY + eye * 0.7, eye * 0.7, Math.PI * 1.15, Math.PI * 1.85);
  } else {
    ctx.arc(0, mouthY - eye * 0.3, eye * 0.7, Math.PI * 0.15, Math.PI * 0.85);
  }
  ctx.stroke();
}

function crown(ctx: Ctx, y: number, half: number, height: number): void {
  poly(
    ctx,
    shade(ctx, '#fff0a0', '#ffb938', y - height, y),
    [
      [-half, y],
      [-half * 1.15, y - height * 0.85],
      [-half * 0.5, y - height * 0.45],
      [0, y - height],
      [half * 0.5, y - height * 0.45],
      [half * 1.15, y - height * 0.85],
      [half, y],
    ],
    2.5,
  );
  [-1.15, 0, 1.15].forEach((at) =>
    oval(
      ctx,
      '#ff6f9c',
      at * half,
      y - height * (at === 0 ? 1 : 0.85),
      height * 0.13,
      height * 0.13,
      1.5,
    ),
  );
}

function paintJelly(ctx: Ctx): void {
  shape(ctx, shade(ctx, '#ffc4e6', '#ff7cc4'), () => {
    ctx.moveTo(-40, 30);
    ctx.bezierCurveTo(-46, -48, 46, -48, 40, 30);
    ctx.quadraticCurveTo(32, 44, 20, 34);
    ctx.quadraticCurveTo(10, 46, 0, 35);
    ctx.quadraticCurveTo(-10, 46, -20, 34);
    ctx.quadraticCurveTo(-32, 44, -40, 30);
  });
  shine(ctx, -18, -16, 11, 6);
  face(ctx, 4, 14, 5.5, 'plain');
}

function flan(
  ctx: Ctx,
  top: number,
  bottom: number,
  upper: number,
  lower: number,
  drip: number,
): void {
  shape(ctx, shade(ctx, '#fff0b0', '#ffc95c', top, bottom), () => {
    ctx.moveTo(-upper, top);
    ctx.lineTo(upper, top);
    ctx.lineTo(lower, bottom - 6);
    ctx.quadraticCurveTo(lower, bottom, lower - 8, bottom);
    ctx.lineTo(-lower + 8, bottom);
    ctx.quadraticCurveTo(-lower, bottom, -lower, bottom - 6);
    ctx.closePath();
  });
  shape(ctx, shade(ctx, '#c9783a', '#8a4520', top - 8, top + drip), () => {
    ctx.ellipse(0, top, upper, 8, 0, Math.PI, TAU);
    ctx.quadraticCurveTo(upper + 4, top + drip, upper * 0.55, top + drip * 0.5);
    ctx.quadraticCurveTo(upper * 0.25, top + drip * 1.3, 0, top + drip * 0.45);
    ctx.quadraticCurveTo(-upper * 0.4, top + drip * 1.1, -upper * 0.6, top + drip * 0.4);
    ctx.quadraticCurveTo(-upper - 4, top + drip * 0.9, -upper, top);
  });
}

function paintMini(ctx: Ctx): void {
  flan(ctx, -24, 38, 26, 38, 14);
  face(ctx, 12, 13, 6.5, 'plain');
}

function paintSpike(ctx: Ctx): void {
  const points: number[][] = [];
  for (let i = 0; i < 20; i += 1) {
    const radius = i % 2 === 0 ? 46 : 31;
    const angle = (TAU * i) / 20 - Math.PI / 2;
    points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  poly(ctx, shade(ctx, '#ffe08a', '#ff9a2e'), points);
  oval(ctx, 'rgba(255,240,190,0.55)', 0, 0, 27, 27, 0);
  face(ctx, 0, 11, 5.5, 'angry');
}

function paintBat(ctx: Ctx): void {
  [-1, 1].forEach((side) => {
    shape(ctx, shade(ctx, '#a9b8ff', '#5f6fd6'), () => {
      ctx.moveTo(side * 14, -4);
      ctx.quadraticCurveTo(side * 30, -36, side * 47, -22);
      ctx.quadraticCurveTo(side * 46, -2, side * 42, 14);
      ctx.quadraticCurveTo(side * 34, 4, side * 29, 16);
      ctx.quadraticCurveTo(side * 22, 6, side * 14, 14);
      ctx.closePath();
    });
    poly(ctx, '#7d8dec', [
      [side * 6, -20],
      [side * 20, -40],
      [side * 22, -14],
    ]);
  });
  oval(ctx, shade(ctx, '#bcc8ff', '#7384e8', -24, 26), 0, 2, 24, 24);
  face(ctx, 0, 9, 5, 'plain');
  [-1, 1].forEach((side) =>
    poly(
      ctx,
      '#ffffff',
      [
        [side * 6, 12],
        [side * 2, 12],
        [side * 4, 18],
      ],
      1,
    ),
  );
}

function paintPopper(ctx: Ctx): void {
  [-1, 1].forEach((side) =>
    poly(ctx, '#ffd0d8', [
      [side * 26, 6],
      [side * 48, -10],
      [side * 42, 6],
      [side * 48, 22],
    ]),
  );
  oval(ctx, shade(ctx, '#ff9a9a', '#e83a50', -24, 36), 0, 6, 30, 30);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 6, 28, 28, 0, 0, TAU);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 7;
  [-20, 20].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x - 6, -28);
    ctx.quadraticCurveTo(x + 12, 6, x - 6, 40);
    ctx.stroke();
  });
  ctx.restore();
  face(ctx, 6, 10, 5.5, 'worried');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(4, -38, 15, -37);
  ctx.stroke();
  oval(ctx, '#ffb038', 18, -38, 8, 8, 0);
  oval(ctx, '#fff6c0', 18, -38, 4, 4, 0);
}

function paintShroom(ctx: Ctx): void {
  shape(ctx, shade(ctx, '#fffaf0', '#ffe2c4', 0, 44), () => {
    ctx.moveTo(-20, 0);
    ctx.quadraticCurveTo(-30, 44, -14, 45);
    ctx.lineTo(14, 45);
    ctx.quadraticCurveTo(30, 44, 20, 0);
    ctx.closePath();
  });
  shape(ctx, shade(ctx, '#b8ffc6', '#46c27c', -44, 14), () => {
    ctx.moveTo(-47, 8);
    ctx.bezierCurveTo(-46, -60, 46, -60, 47, 8);
    ctx.quadraticCurveTo(0, 22, -47, 8);
  });
  oval(ctx, '#f4fff0', -22, -14, 9, 8, 0);
  oval(ctx, '#f4fff0', 6, -27, 10, 8, 0);
  oval(ctx, '#f4fff0', 28, -8, 7, 7, 0);
  face(ctx, 24, 9, 4, 'angry');
}

function paintPuff(ctx: Ctx): void {
  oval(ctx, shade(ctx, '#f6c27a', '#d98a3c', 4, 42), 0, 24, 38, 18);
  [-28, -10, 10, 28].forEach((x) => oval(ctx, '#fffaf0', x, 10, 13, 10, 2));
  shape(ctx, shade(ctx, '#ffdf9e', '#e89a48', -42, 10), () => {
    ctx.moveTo(-40, 4);
    ctx.bezierCurveTo(-44, -52, 44, -52, 40, 4);
    ctx.quadraticCurveTo(0, 14, -40, 4);
  });
  shine(ctx, -18, -24, 10, 5);
  face(ctx, -12, 15, 5, 'angry');
  oval(ctx, '#8a4520', 0, 12, 13, 12);
  oval(ctx, '#fff6e0', 0, 13, 8, 7, 0);
}

function paintPudding(ctx: Ctx): void {
  flan(ctx, -22, 44, 32, 45, 18);
  oval(ctx, shade(ctx, '#ff8a9a', '#d92a4a', -46, -28), 0, -34, 9, 9);
  ctx.strokeStyle = '#4f9a4a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(1, -42);
  ctx.quadraticCurveTo(4, -50, 12, -48);
  ctx.stroke();
  face(ctx, 12, 15, 5, 'gentle');
  [-1, 1].forEach((side) =>
    poly(
      ctx,
      '#ff9ad5',
      [
        [0, 36],
        [side * 13, 29],
        [side * 13, 43],
      ],
      2,
    ),
  );
  oval(ctx, '#ffd0ea', 0, 36, 4, 4, 2);
}

function paintElite(ctx: Ctx): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(36, 40);
  ctx.lineTo(36, -38);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#ff6f8c';
  ctx.setLineDash([6, 9]);
  ctx.stroke();
  ctx.setLineDash([]);
  poly(ctx, '#e8fbff', [
    [29, -34],
    [36, -49],
    [43, -34],
  ]);
  oval(ctx, shade(ctx, '#f2fbff', '#8cc8f4', -28, 42), 0, 10, 32, 33);
  shape(ctx, shade(ctx, '#ffffff', '#b4d8f2', -44, 0), () => {
    ctx.moveTo(-34, 0);
    ctx.bezierCurveTo(-36, -50, 36, -50, 34, 0);
    ctx.quadraticCurveTo(22, 10, 14, -2);
    ctx.quadraticCurveTo(0, 8, -14, -2);
    ctx.quadraticCurveTo(-22, 10, -34, 0);
  });
  oval(ctx, '#ff8ec8', 0, -40, 7, 7);
  face(ctx, 14, 12, 5, 'angry');
  shape(ctx, shade(ctx, '#ffd0ea', '#ff7cb4', 4, 46), () => {
    ctx.moveTo(-46, 8);
    ctx.lineTo(-18, 8);
    ctx.quadraticCurveTo(-16, 34, -32, 46);
    ctx.quadraticCurveTo(-48, 34, -46, 8);
  });
  oval(ctx, '#ffffff', -32, 22, 6, 6, 0);
}

function paintMiniBoss(ctx: Ctx): void {
  shape(ctx, shade(ctx, '#ff8fae', '#e02a56', -36, 28), () => {
    ctx.moveTo(0, 36);
    ctx.bezierCurveTo(-52, 20, -48, -34, 0, -30);
    ctx.bezierCurveTo(48, -34, 52, 20, 0, 36);
  });
  [
    [-26, -12],
    [26, -12],
    [-30, 4],
    [30, 4],
    [-8, -20],
    [8, -20],
  ].forEach(([x, y]) => oval(ctx, '#ffe38a', x, y, 1.8, 2.6, 0));
  [-28, -14, 0, 14, 28].forEach((x) => oval(ctx, '#fffaf4', x, 25, 10, 8, 2));
  poly(ctx, shade(ctx, '#f6c27a', '#c9783a', 26, 47), [
    [-44, 27],
    [44, 27],
    [33, 47],
    [-33, 47],
  ]);
  ctx.strokeStyle = 'rgba(74,32,56,0.45)';
  ctx.lineWidth = 2;
  [-22, -8, 8, 22].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x * 1.15, 31);
    ctx.lineTo(x * 0.95, 44);
    ctx.stroke();
  });
  poly(
    ctx,
    '#5cc46a',
    [
      [-24, -24],
      [-10, -32],
      [0, -28],
      [10, -32],
      [24, -24],
      [10, -20],
      [0, -14],
      [-10, -20],
    ],
    2,
  );
  crown(ctx, -27, 13, 19);
  face(ctx, 2, 13, 5.5, 'angry');
}

function paintBigBoss(ctx: Ctx): void {
  shape(
    ctx,
    shade(ctx, '#7a2a6a', '#3a1448', -20, 48),
    () => {
      ctx.moveTo(-26, -14);
      ctx.quadraticCurveTo(-54, 20, -48, 47);
      ctx.lineTo(48, 47);
      ctx.quadraticCurveTo(54, 20, 26, -14);
      ctx.closePath();
    },
    2,
  );
  const tier = (top: number, bottom: number, half: number, light: string, dark: string) => {
    shape(
      ctx,
      shade(ctx, light, dark, top, bottom),
      () => ctx.roundRect(-half, top, half * 2, bottom - top, 6),
      2,
    );
    shape(
      ctx,
      '#fff6fb',
      () => {
        ctx.moveTo(-half, top + 3);
        ctx.quadraticCurveTo(-half, top - 3, 0, top - 3);
        ctx.quadraticCurveTo(half, top - 3, half, top + 3);
        const step = half / 3;
        for (let i = 0; i < 6; i += 1) {
          const x = half - step * i;
          ctx.quadraticCurveTo(x - step / 2, top + 13, x - step, top + 3);
        }
      },
      1.5,
    );
  };
  tier(20, 46, 40, '#ffb0d6', '#e0609c');
  [-26, -9, 9, 26].forEach((x) => oval(ctx, '#ffe066', x, 38, 2.6, 2.6, 1));
  tier(-20, 23, 30, '#d9a8ff', '#8a4ad0');
  [-1, 1].forEach((side) => {
    shape(
      ctx,
      shade(ctx, '#fff1c2', '#ff8a5a', -46, -16),
      () => {
        ctx.moveTo(side * 16, -20);
        ctx.quadraticCurveTo(side * 38, -22, side * 36, -46);
        ctx.quadraticCurveTo(side * 48, -18, side * 28, -12);
        ctx.closePath();
      },
      2,
    );
    oval(ctx, '#ff5a7a', side * 41, 17, 4.5, 4.5, 1.5);
  });
  crown(ctx, -24, 13, 22);
  face(ctx, 1, 12, 5, 'evil');
}

function paintFoeShot(ctx: Ctx): void {
  oval(ctx, 'rgba(255,70,110,0.35)', 0, 0, 48, 48, 0);
  oval(ctx, '#ff3d6a', 0, 0, 34, 34, 5);
  oval(ctx, '#ffe3ea', -4, -5, 16, 15, 0);
}
