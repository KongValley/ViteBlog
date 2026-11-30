import {
  DMG,
  type GameFrameState,
  type GameInstance,
  type InputState,
  LCD_SIZE,
  type SoundCue,
} from './types.ts';

const COLS = 10;
const ROWS = 18;
const CELL = 7;
const BOARD_X = 6;
const BOARD_Y = 9;

type Matrix = number[][];

interface Piece {
  id: number;
  matrix: Matrix;
  x: number;
  y: number;
}

const SHAPES: Matrix[] = [
  // I
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // O
  [
    [2, 2],
    [2, 2],
  ],
  // T
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ],
  // S
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ],
  // Z
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ],
  // J
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ],
  // L
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ],
];

function cloneMatrix(m: Matrix): Matrix {
  return m.map((row) => [...row]);
}

function rotateCW(m: Matrix): Matrix {
  const n = m.length;
  const out = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      out[x][n - 1 - y] = m[y][x];
    }
  }
  return out;
}

function makeEmptyBoard(): number[][] {
  return Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));
}

function collides(
  board: number[][],
  matrix: Matrix,
  ox: number,
  oy: number,
): boolean {
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (!matrix[y][x]) continue;
      const bx = ox + x;
      const by = oy + y;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && board[by][bx] !== 0) return true;
    }
  }
  return false;
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  kind: number,
) {
  ctx.fillStyle = DMG.darkest;
  ctx.fillRect(px, py, size, size);
  ctx.fillStyle = kind % 2 === 0 ? DMG.dark : DMG.light;
  ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  if (kind % 3 === 0) {
    ctx.fillStyle = DMG.darkest;
    ctx.fillRect(px + 2, py + 2, size - 4, size - 4);
  }
}

export function createTetrisGame(
  rng: () => number = Math.random,
): GameInstance {
  let board = makeEmptyBoard();
  let bag: number[] = [];
  let score = 0;
  let lines = 0;
  let level = 1;
  let status: GameFrameState['status'] = 'playing';

  let fallAccum = 0;
  let dasDir: -1 | 0 | 1 = 0;
  let dasElapsed = 0;
  let arrAccum = 0;
  let softAccum = 0;

  let clearingRows: number[] = [];
  let clearFlashMs = 0;

  const refillBag = () => {
    const next = [0, 1, 2, 3, 4, 5, 6];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    bag = next;
  };

  const pullShapeId = (): number => {
    if (bag.length === 0) refillBag();
    return bag.pop() ?? 0;
  };

  const makePiece = (id: number): Piece => {
    const matrix = cloneMatrix(SHAPES[id]);
    return {
      id: id + 1,
      matrix,
      x: Math.floor((COLS - matrix[0].length) / 2),
      y: id === 0 ? -1 : 0,
    };
  };

  let nextId = pullShapeId();
  let current = makePiece(pullShapeId());

  const spawnNext = (): boolean => {
    current = makePiece(nextId);
    nextId = pullShapeId();
    fallAccum = 0;
    return !collides(board, current.matrix, current.x, current.y);
  };

  const reset = () => {
    board = makeEmptyBoard();
    bag = [];
    score = 0;
    lines = 0;
    level = 1;
    status = 'playing';
    fallAccum = 0;
    dasDir = 0;
    dasElapsed = 0;
    arrAccum = 0;
    softAccum = 0;
    clearingRows = [];
    clearFlashMs = 0;
    nextId = pullShapeId();
    current = makePiece(pullShapeId());
  };

  const lockPiece = (playSound: (cue: SoundCue) => void) => {
    for (let y = 0; y < current.matrix.length; y += 1) {
      for (let x = 0; x < current.matrix[y].length; x += 1) {
        if (!current.matrix[y][x]) continue;
        const by = current.y + y;
        const bx = current.x + x;
        if (by < 0) {
          status = 'gameover';
          playSound('gameover');
          return;
        }
        board[by][bx] = current.id;
      }
    }

    const full: number[] = [];
    for (let y = 0; y < ROWS; y += 1) {
      if (board[y].every((cell) => cell !== 0)) full.push(y);
    }

    if (full.length > 0) {
      clearingRows = full;
      clearFlashMs = 150;
      playSound('clear');
      return;
    }

    playSound('blip');
    if (!spawnNext()) {
      status = 'gameover';
      playSound('gameover');
    }
  };

  const finishClear = (playSound: (cue: SoundCue) => void) => {
    const cleared = clearingRows.length;
    const removeSet = new Set(clearingRows);
    const kept = board.filter((_, rowIdx) => !removeSet.has(rowIdx));
    while (kept.length < ROWS) {
      kept.unshift(new Array<number>(COLS).fill(0));
    }
    board = kept;
    clearingRows = [];

    const table = [0, 100, 300, 500, 800];
    score += (table[cleared] ?? 800) * level;
    lines += cleared;
    level = Math.floor(lines / 10) + 1;

    if (!spawnNext()) {
      status = 'gameover';
      playSound('gameover');
    }
  };

  const tryMove = (dx: number, dy: number): boolean => {
    if (!collides(board, current.matrix, current.x + dx, current.y + dy)) {
      current.x += dx;
      current.y += dy;
      return true;
    }
    return false;
  };

  const tryRotate = (playSound: (cue: SoundCue) => void) => {
    const rotated = rotateCW(current.matrix);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(board, rotated, current.x + kick, current.y)) {
        current.matrix = rotated;
        current.x += kick;
        playSound('move');
        return;
      }
    }
  };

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

      if (clearingRows.length > 0) {
        clearFlashMs -= dtMs;
        if (clearFlashMs <= 0) finishClear(playSound);
        return { score, status };
      }

      if (input.justPressed.a || input.justPressed.up) {
        tryRotate(playSound);
      }

      if (input.justPressed.b) {
        let dropped = 0;
        while (tryMove(0, 1)) dropped += 1;
        score += dropped * 2;
        lockPiece(playSound);
        return { score, status };
      }

      // 左右移动与长按连发 (DAS / ARR)
      if (input.justPressed.left) {
        if (tryMove(-1, 0)) playSound('move');
        dasDir = -1;
        dasElapsed = 0;
        arrAccum = 0;
      } else if (input.justPressed.right) {
        if (tryMove(1, 0)) playSound('move');
        dasDir = 1;
        dasElapsed = 0;
        arrAccum = 0;
      } else {
        const heldDir: -1 | 0 | 1 =
          input.pressed.left && !input.pressed.right
            ? -1
            : input.pressed.right && !input.pressed.left
              ? 1
              : 0;
        if (heldDir === 0 || heldDir !== dasDir) {
          dasDir = heldDir;
          dasElapsed = 0;
          arrAccum = 0;
        } else {
          dasElapsed += dtMs;
          if (dasElapsed >= 165) {
            arrAccum += dtMs;
            while (arrAccum >= 55) {
              arrAccum -= 55;
              tryMove(dasDir, 0);
            }
          }
        }
      }

      if (input.pressed.down) {
        softAccum += dtMs;
        while (softAccum >= 48 && status === 'playing') {
          softAccum -= 48;
          if (tryMove(0, 1)) {
            score += 1;
            fallAccum = 0;
          } else {
            lockPiece(playSound);
            break;
          }
        }
        return { score, status };
      }
      softAccum = 0;

      const gravityMs = Math.max(110, 680 - (level - 1) * 55);
      fallAccum += dtMs;
      while (fallAccum >= gravityMs && status === 'playing') {
        fallAccum -= gravityMs;
        if (!tryMove(0, 1)) {
          lockPiece(playSound);
          break;
        }
      }

      return { score, status };
    },

    render(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = DMG.lightest;
      ctx.fillRect(0, 0, LCD_SIZE, LCD_SIZE);

      // 棋盘边框
      ctx.fillStyle = DMG.darkest;
      ctx.fillRect(BOARD_X - 2, BOARD_Y - 2, COLS * CELL + 4, ROWS * CELL + 4);
      ctx.fillStyle = DMG.lightest;
      ctx.fillRect(BOARD_X, BOARD_Y, COLS * CELL, ROWS * CELL);

      // 已落定方块
      const flashHide =
        clearingRows.length > 0 && Math.floor(clearFlashMs / 45) % 2 === 0;
      const clearSet = new Set(clearingRows);
      for (let y = 0; y < ROWS; y += 1) {
        if (flashHide && clearSet.has(y)) continue;
        for (let x = 0; x < COLS; x += 1) {
          const val = board[y][x];
          if (!val) continue;
          drawCell(ctx, BOARD_X + x * CELL, BOARD_Y + y * CELL, CELL, val);
        }
      }

      // 幽灵落点预览 + 当前方块
      if (status !== 'gameover' && clearingRows.length === 0) {
        let ghostY = current.y;
        while (!collides(board, current.matrix, current.x, ghostY + 1)) {
          ghostY += 1;
        }
        ctx.strokeStyle = DMG.dark;
        ctx.lineWidth = 1;
        for (let y = 0; y < current.matrix.length; y += 1) {
          for (let x = 0; x < current.matrix[y].length; x += 1) {
            if (!current.matrix[y][x]) continue;
            const py = ghostY + y;
            if (py < 0) continue;
            ctx.strokeRect(
              BOARD_X + (current.x + x) * CELL + 0.5,
              BOARD_Y + py * CELL + 0.5,
              CELL - 1,
              CELL - 1,
            );
          }
        }

        for (let y = 0; y < current.matrix.length; y += 1) {
          for (let x = 0; x < current.matrix[y].length; x += 1) {
            if (!current.matrix[y][x]) continue;
            const py = current.y + y;
            if (py < 0) continue;
            drawCell(
              ctx,
              BOARD_X + (current.x + x) * CELL,
              BOARD_Y + py * CELL,
              CELL,
              current.id,
            );
          }
        }
      }

      // 右侧信息栏: NEXT / LINES / LV
      const sideX = BOARD_X + COLS * CELL + 8;
      ctx.fillStyle = DMG.darkest;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('NEXT', sideX, 9);

      ctx.strokeStyle = DMG.darkest;
      ctx.lineWidth = 2;
      ctx.strokeRect(sideX, 21, 44, 34);

      const preview = SHAPES[nextId];
      const pSize = 6;
      const pw = preview[0].length * pSize;
      const ph = preview.length * pSize;
      const px0 = sideX + Math.floor((44 - pw) / 2);
      const py0 = 21 + Math.floor((34 - ph) / 2);
      for (let y = 0; y < preview.length; y += 1) {
        for (let x = 0; x < preview[y].length; x += 1) {
          if (!preview[y][x]) continue;
          drawCell(ctx, px0 + x * pSize, py0 + y * pSize, pSize, nextId + 1);
        }
      }

      ctx.fillStyle = DMG.darkest;
      ctx.fillText('LINES', sideX, 64);
      ctx.fillText(String(lines).padStart(3, '0'), sideX, 76);

      ctx.fillText('LEVEL', sideX, 96);
      ctx.fillText(String(level).padStart(2, '0'), sideX, 108);

      ctx.fillStyle = DMG.dark;
      ctx.font = '8px monospace';
      ctx.fillText('A:ROT', sideX, 126);
      ctx.fillText('B:DROP', sideX, 135);
    },
  };
}
