import {
  DMG,
  type GameFrameState,
  type GameInstance,
  type InputState,
  LCD_SIZE,
  type SoundCue,
} from './types.ts';

interface Bullet {
  x: number;
  y: number;
  dy: number;
}

interface Invader {
  x: number;
  y: number;
  row: number;
  alive: boolean;
}

interface Spark {
  x: number;
  y: number;
  dx: number;
  dy: number;
  ttl: number;
}

const PLAYER_W = 13;
const PLAYER_H = 8;
const PLAYER_Y = 128;
const INV_W = 10;
const INV_H = 8;

const HEART_SPRITE = [
  '.##.##.',
  '#######',
  '#######',
  '.#####.',
  '..###..',
  '...#...',
];

const PLAYER_SPRITE = [
  '......#......',
  '.....###.....',
  '.....###.....',
  '..#########..',
  '.###########.',
  '#############',
  '##..#####..##',
  '##.........##',
];

const INVADER_FRAMES = [
  [
    '..#....#..',
    '...#..#...',
    '..######..',
    '.##.##.##.',
    '##########',
    '#.######.#',
    '#.#....#.#',
    '...##.##..',
  ],
  [
    '..#....#..',
    '#..#..#..#',
    '#.######.#',
    '###.##.###',
    '##########',
    '.########.',
    '..#....#..',
    '.#......#.',
  ],
];

function drawBitmap(
  ctx: CanvasRenderingContext2D,
  sprite: string[],
  x: number,
  y: number,
  color: string,
) {
  ctx.fillStyle = color;
  for (let r = 0; r < sprite.length; r += 1) {
    const row = sprite[r];
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] === '#') {
        ctx.fillRect(Math.round(x) + c, Math.round(y) + r, 1, 1);
      }
    }
  }
}

export function createShooterGame(
  rng: () => number = Math.random,
): GameInstance {
  let playerX = (LCD_SIZE - PLAYER_W) / 2;
  let lives = 3;
  let score = 0;
  let wave = 1;
  let status: GameFrameState['status'] = 'playing';

  let bullets: Bullet[] = [];
  let enemyBullets: Bullet[] = [];
  let sparks: Spark[] = [];
  let invaders: Invader[] = [];
  let invDir = 1;
  let stepAccum = 0;
  let animFrame = 0;
  let shootCooldown = 0;
  let enemyShootAccum = 0;
  let invulnMs = 0;
  let ufo: { x: number; dir: number } | null = null;
  let ufoTimerMs = 8000;

  const spawnWave = () => {
    invaders = [];
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        invaders.push({
          x: 16 + col * 18,
          y: 20 + row * 14,
          row,
          alive: true,
        });
      }
    }
    invDir = 1;
    stepAccum = 0;
    enemyBullets = [];
  };

  const reset = () => {
    playerX = (LCD_SIZE - PLAYER_W) / 2;
    lives = 3;
    score = 0;
    wave = 1;
    status = 'playing';
    bullets = [];
    enemyBullets = [];
    sparks = [];
    shootCooldown = 0;
    enemyShootAccum = 0;
    invulnMs = 0;
    ufo = null;
    ufoTimerMs = 8000;
    spawnWave();
  };

  const addSparks = (cx: number, cy: number) => {
    for (let i = 0; i < 6; i += 1) {
      const ang = (Math.PI * 2 * i) / 6 + rng() * 0.4;
      const spd = 28 + rng() * 32;
      sparks.push({
        x: cx,
        y: cy,
        dx: Math.cos(ang) * spd,
        dy: Math.sin(ang) * spd,
        ttl: 260,
      });
    }
  };

  spawnWave();

  return {
    update(
      dtMs: number,
      input: InputState,
      playSound: (cue: SoundCue) => void,
    ) {
      if (input.justPressed.start) {
        if (status === 'playing') {
          status = 'paused';
          playSound('blip');
        } else if (status === 'paused') {
          status = 'playing';
          playSound('blip');
        } else {
          reset();
          playSound('boot');
        }
        return { score, status };
      }

      if (status === 'gameover') {
        if (input.justPressed.a) {
          reset();
          playSound('boot');
        }
        return { score, status };
      }

      if (status === 'paused') {
        if (input.justPressed.a) {
          status = 'playing';
          playSound('blip');
        }
        return { score, status };
      }

      const dtSec = dtMs / 1000;
      if (invulnMs > 0) invulnMs = Math.max(0, invulnMs - dtMs);
      if (shootCooldown > 0) shootCooldown = Math.max(0, shootCooldown - dtMs);

      // 玩家移动
      const moveDir =
        (input.pressed.right ? 1 : 0) - (input.pressed.left ? 1 : 0);
      playerX = Math.max(
        4,
        Math.min(LCD_SIZE - PLAYER_W - 4, playerX + moveDir * 96 * dtSec),
      );

      // 发射激光
      if (
        (input.justPressed.a || input.pressed.a) &&
        shootCooldown <= 0 &&
        bullets.length < 4
      ) {
        bullets.push({
          x: playerX + Math.floor(PLAYER_W / 2) - 1,
          y: PLAYER_Y - 5,
          dy: -168,
        });
        shootCooldown = 190;
        playSound('shoot');
      }

      // 更新己方子弹
      for (const b of bullets) b.y += b.dy * dtSec;
      bullets = bullets.filter((b) => b.y > -8);

      // 更新 UFO 彩蛋飞碟
      ufoTimerMs -= dtMs;
      if (!ufo && ufoTimerMs <= 0) {
        const fromLeft = rng() < 0.5;
        ufo = { x: fromLeft ? -14 : LCD_SIZE + 2, dir: fromLeft ? 1 : -1 };
        ufoTimerMs = 11000 + rng() * 5000;
      }
      if (ufo) {
        ufo.x += ufo.dir * 48 * dtSec;
        if (ufo.x < -16 || ufo.x > LCD_SIZE + 16) ufo = null;
      }

      // 己方子弹碰撞检测
      for (let bi = bullets.length - 1; bi >= 0; bi -= 1) {
        const b = bullets[bi];
        if (
          ufo &&
          b.x + 2 >= ufo.x &&
          b.x <= ufo.x + 12 &&
          b.y <= 15 &&
          b.y + 5 >= 9
        ) {
          score += 50;
          addSparks(ufo.x + 6, 12);
          ufo = null;
          bullets.splice(bi, 1);
          playSound('clear');
          continue;
        }

        for (const inv of invaders) {
          if (!inv.alive) continue;
          if (
            b.x + 2 >= inv.x &&
            b.x <= inv.x + INV_W &&
            b.y <= inv.y + INV_H &&
            b.y + 5 >= inv.y
          ) {
            inv.alive = false;
            bullets.splice(bi, 1);
            score += (3 - inv.row) * 10;
            addSparks(inv.x + INV_W / 2, inv.y + INV_H / 2);
            playSound('eat');
            break;
          }
        }
      }

      const alive = invaders.filter((inv) => inv.alive);
      if (alive.length === 0) {
        wave += 1;
        score += 50;
        playSound('clear');
        spawnWave();
        return { score, status };
      }

      // 外星编队步进
      const interval = Math.max(
        110,
        460 - wave * 35 - (18 - alive.length) * 16,
      );
      stepAccum += dtMs;
      while (stepAccum >= interval && status === 'playing') {
        stepAccum -= interval;
        animFrame = 1 - animFrame;
        const stepX = invDir * 4;
        const hitEdge = alive.some(
          (inv) => inv.x + stepX < 4 || inv.x + stepX + INV_W > LCD_SIZE - 4,
        );
        if (hitEdge) {
          invDir *= -1;
          for (const inv of alive) inv.y += 6;
        } else {
          for (const inv of alive) inv.x += stepX;
        }
        if (alive.some((inv) => inv.y + INV_H >= PLAYER_Y - 2)) {
          status = 'gameover';
          playSound('gameover');
          break;
        }
      }

      // 敌方发射弹幕
      const fireInterval = Math.max(420, 1250 - wave * 110);
      enemyShootAccum += dtMs;
      if (enemyShootAccum >= fireInterval && alive.length > 0) {
        enemyShootAccum = 0;
        const shooter = alive[Math.floor(rng() * alive.length)];
        enemyBullets.push({
          x: shooter.x + INV_W / 2 - 1,
          y: shooter.y + INV_H + 1,
          dy: 74 + wave * 6,
        });
      }

      for (const eb of enemyBullets) eb.y += eb.dy * dtSec;
      enemyBullets = enemyBullets.filter((eb) => eb.y < LCD_SIZE + 4);

      if (invulnMs <= 0) {
        for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
          const eb = enemyBullets[i];
          if (
            eb.x + 2 >= playerX + 2 &&
            eb.x <= playerX + PLAYER_W - 2 &&
            eb.y + 4 >= PLAYER_Y + 2 &&
            eb.y <= PLAYER_Y + PLAYER_H
          ) {
            enemyBullets.splice(i, 1);
            lives -= 1;
            invulnMs = 1200;
            addSparks(playerX + PLAYER_W / 2, PLAYER_Y + PLAYER_H / 2);
            if (lives <= 0) {
              status = 'gameover';
              playSound('gameover');
            } else {
              playSound('hit');
            }
            break;
          }
        }
      }

      for (const sp of sparks) {
        sp.x += sp.dx * dtSec;
        sp.y += sp.dy * dtSec;
        sp.ttl -= dtMs;
      }
      sparks = sparks.filter((sp) => sp.ttl > 0);

      return { score, status };
    },

    render(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = DMG.lightest;
      ctx.fillRect(0, 0, LCD_SIZE, LCD_SIZE);

      // 地面线与生命值
      ctx.fillStyle = DMG.dark;
      ctx.fillRect(4, LCD_SIZE - 5, LCD_SIZE - 8, 1);

      for (let i = 0; i < lives; i += 1) {
        drawBitmap(ctx, HEART_SPRITE, 5 + i * 10, 3, DMG.darkest);
      }

      ctx.fillStyle = DMG.darkest;
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`W${wave}`, LCD_SIZE - 5, 2);

      if (ufo) {
        ctx.fillStyle = DMG.darkest;
        ctx.fillRect(Math.round(ufo.x) + 3, 9, 6, 2);
        ctx.fillRect(Math.round(ufo.x) + 1, 11, 10, 3);
        ctx.fillStyle = DMG.lightest;
        ctx.fillRect(Math.round(ufo.x) + 3, 12, 2, 1);
        ctx.fillRect(Math.round(ufo.x) + 7, 12, 2, 1);
      }

      const sprite = INVADER_FRAMES[animFrame];
      for (const inv of invaders) {
        if (!inv.alive) continue;
        drawBitmap(
          ctx,
          sprite,
          inv.x,
          inv.y,
          inv.row === 0 ? DMG.darkest : DMG.dark,
        );
      }

      // 己方飞船(受击闪烁期间隔帧显示)
      if (invulnMs <= 0 || Math.floor(invulnMs / 90) % 2 === 0) {
        drawBitmap(ctx, PLAYER_SPRITE, playerX, PLAYER_Y, DMG.darkest);
      }

      ctx.fillStyle = DMG.darkest;
      for (const b of bullets) {
        ctx.fillRect(Math.round(b.x), Math.round(b.y), 2, 5);
      }

      ctx.fillStyle = DMG.dark;
      for (const eb of enemyBullets) {
        ctx.fillRect(Math.round(eb.x), Math.round(eb.y), 2, 4);
      }

      ctx.fillStyle = DMG.darkest;
      for (const sp of sparks) {
        ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
      }
    },
  };
}
