import {
  DMG,
  type GameFrameState,
  type GameInstance,
  type InputState,
  LCD_SIZE,
  type SoundCue,
} from './types.ts';

interface Point {
  x: number;
  y: number;
}

const GRID = 16;
const CELL = LCD_SIZE / GRID; // 9px

function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

function randomFreeCell(occupied: Point[], rng: () => number): Point | null {
  const free: Point[] = [];
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      const candidate = { x, y };
      if (!occupied.some((item) => samePoint(item, candidate))) {
        free.push(candidate);
      }
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(rng() * free.length)];
}

export function createSnakeGame(rng: () => number = Math.random): GameInstance {
  let snake: Point[] = [
    { x: 7, y: 8 },
    { x: 6, y: 8 },
    { x: 5, y: 8 },
  ];
  let dir: Point = { x: 1, y: 0 };
  const turnQueue: Point[] = [];
  let food: Point = randomFreeCell(snake, rng) ?? { x: 11, y: 8 };
  let bonus: { pos: Point; ttlMs: number } | null = null;
  let eatenCount = 0;
  let score = 0;
  let status: GameFrameState['status'] = 'playing';
  let stepAccum = 0;
  let pulseMs = 0;

  const queueTurn = (next: Point) => {
    const base = turnQueue[turnQueue.length - 1] ?? dir;
    if (base.x + next.x === 0 && base.y + next.y === 0) return;
    if (base.x === next.x && base.y === next.y) return;
    if (turnQueue.length < 2) turnQueue.push(next);
  };

  const reset = () => {
    snake = [
      { x: 7, y: 8 },
      { x: 6, y: 8 },
      { x: 5, y: 8 },
    ];
    dir = { x: 1, y: 0 };
    turnQueue.length = 0;
    food = randomFreeCell(snake, rng) ?? { x: 11, y: 8 };
    bonus = null;
    eatenCount = 0;
    score = 0;
    status = 'playing';
    stepAccum = 0;
    pulseMs = 0;
  };

  const stepInterval = (boosting: boolean): number => {
    const base = Math.max(85, 185 - Math.floor((snake.length - 3) * 3.5));
    return boosting ? Math.max(55, Math.floor(base * 0.52)) : base;
  };

  return {
    update(
      dtMs: number,
      input: InputState,
      playSound: (cue: SoundCue) => void,
    ) {
      pulseMs += dtMs;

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

      if (input.justPressed.up) queueTurn({ x: 0, y: -1 });
      if (input.justPressed.down) queueTurn({ x: 0, y: 1 });
      if (input.justPressed.left) queueTurn({ x: -1, y: 0 });
      if (input.justPressed.right) queueTurn({ x: 1, y: 0 });

      if (bonus) {
        bonus.ttlMs -= dtMs;
        if (bonus.ttlMs <= 0) bonus = null;
      }

      stepAccum += dtMs;
      const interval = stepInterval(input.pressed.a);
      while (stepAccum >= interval && status === 'playing') {
        stepAccum -= interval;
        if (turnQueue.length > 0) {
          const nextDir = turnQueue.shift();
          if (nextDir) dir = nextDir;
        }

        const head = snake[0];
        const nextHead = { x: head.x + dir.x, y: head.y + dir.y };

        if (
          nextHead.x < 0 ||
          nextHead.x >= GRID ||
          nextHead.y < 0 ||
          nextHead.y >= GRID
        ) {
          status = 'gameover';
          playSound('gameover');
          break;
        }

        const eatingFood = samePoint(nextHead, food);
        const eatingBonus = bonus !== null && samePoint(nextHead, bonus.pos);
        const bodyToCheck =
          eatingFood || eatingBonus ? snake : snake.slice(0, -1);

        if (bodyToCheck.some((part) => samePoint(part, nextHead))) {
          status = 'gameover';
          playSound('gameover');
          break;
        }

        snake.unshift(nextHead);

        if (eatingFood) {
          score += 1;
          eatenCount += 1;
          playSound('eat');
          const nextFood = randomFreeCell(
            bonus ? [...snake, bonus.pos] : snake,
            rng,
          );
          if (!nextFood) {
            status = 'gameover';
            playSound('clear');
            break;
          }
          food = nextFood;
          if (eatenCount % 5 === 0 && !bonus) {
            const bonusPos = randomFreeCell([...snake, food], rng);
            if (bonusPos) bonus = { pos: bonusPos, ttlMs: 7000 };
          }
        } else if (eatingBonus) {
          score += 3;
          bonus = null;
          playSound('clear');
        } else {
          snake.pop();
        }
      }

      return { score, status };
    },

    render(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = DMG.lightest;
      ctx.fillRect(0, 0, LCD_SIZE, LCD_SIZE);

      // 细微点阵底纹
      ctx.fillStyle = DMG.light;
      for (let y = 0; y < GRID; y += 1) {
        for (let x = 0; x < GRID; x += 1) {
          ctx.fillRect(x * CELL + 4, y * CELL + 4, 1, 1);
        }
      }

      // 普通果子
      const fx = food.x * CELL;
      const fy = food.y * CELL;
      const pulse = Math.floor(pulseMs / 240) % 2 === 0;
      ctx.fillStyle = DMG.darkest;
      ctx.fillRect(fx + 2, fy + 2, 5, 5);
      ctx.fillStyle = pulse ? DMG.dark : DMG.lightest;
      ctx.fillRect(fx + 3, fy + 3, 2, 2);
      ctx.fillStyle = DMG.darkest;
      ctx.fillRect(fx + 4, fy + 1, 1, 1);

      // 限时奖励果
      if (bonus && Math.floor(pulseMs / 130) % 2 === 0) {
        const bx = bonus.pos.x * CELL;
        const by = bonus.pos.y * CELL;
        ctx.fillStyle = DMG.darkest;
        ctx.fillRect(bx + 3, by + 1, 3, 7);
        ctx.fillRect(bx + 1, by + 3, 7, 3);
        ctx.fillStyle = DMG.lightest;
        ctx.fillRect(bx + 4, by + 4, 1, 1);
      }

      // 蛇身与蛇头
      for (let i = snake.length - 1; i >= 0; i -= 1) {
        const seg = snake[i];
        const sx = seg.x * CELL;
        const sy = seg.y * CELL;
        if (i === 0) {
          ctx.fillStyle = DMG.darkest;
          ctx.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
          ctx.fillStyle = DMG.lightest;
          if (dir.x === 1) {
            ctx.fillRect(sx + 5, sy + 2, 2, 2);
            ctx.fillRect(sx + 5, sy + 5, 2, 2);
          } else if (dir.x === -1) {
            ctx.fillRect(sx + 2, sy + 2, 2, 2);
            ctx.fillRect(sx + 2, sy + 5, 2, 2);
          } else if (dir.y === -1) {
            ctx.fillRect(sx + 2, sy + 2, 2, 2);
            ctx.fillRect(sx + 5, sy + 2, 2, 2);
          } else {
            ctx.fillRect(sx + 2, sy + 5, 2, 2);
            ctx.fillRect(sx + 5, sy + 5, 2, 2);
          }
        } else {
          ctx.fillStyle = i % 2 === 0 ? DMG.darkest : DMG.dark;
          ctx.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
          ctx.fillStyle = DMG.light;
          ctx.fillRect(sx + 3, sy + 3, 2, 2);
        }
      }
    },
  };
}
