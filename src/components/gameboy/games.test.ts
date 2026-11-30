import assert from 'node:assert/strict';
import test from 'node:test';
import { loadHighScores, saveHighScore } from './scores.ts';
import { createShooterGame } from './shooter.ts';
import { createSnakeGame } from './snake.ts';
import { createTetrisGame } from './tetris.ts';
import { emptyButtons } from './types.ts';

const noopSound = () => {};

test('贪吃蛇:方向切换防掉头,撞墙后进入 gameover 并支持重开', () => {
  const snake = createSnakeGame(() => 0.1);
  const pressed = emptyButtons();

  // 向右行进时立即按左不能掉头自撞
  let just = { ...emptyButtons(), left: true };
  let state = snake.update(200, { pressed, justPressed: just }, noopSound);
  assert.equal(state.status, 'playing');

  // 持续向右直到撞到右墙(x=7 -> 15 需要 8~9 步)
  for (let i = 0; i < 12; i += 1) {
    state = snake.update(
      200,
      { pressed, justPressed: emptyButtons() },
      noopSound,
    );
    if (state.status === 'gameover') break;
  }
  assert.equal(state.status, 'gameover');

  // 按 A 重开
  just = { ...emptyButtons(), a: true };
  state = snake.update(16, { pressed, justPressed: just }, noopSound);
  assert.equal(state.status, 'playing');
  assert.equal(state.score, 0);
});

test('俄罗斯方块:硬降落底加分、支持暂停与恢复', () => {
  const tetris = createTetrisGame(() => 0.3);
  const pressed = emptyButtons();

  const paused = tetris.update(
    16,
    { pressed, justPressed: { ...emptyButtons(), start: true } },
    noopSound,
  );
  assert.equal(paused.status, 'paused');

  const resumed = tetris.update(
    16,
    { pressed, justPressed: { ...emptyButtons(), a: true } },
    noopSound,
  );
  assert.equal(resumed.status, 'playing');

  // B 键硬降直接落底并获得降落分
  const afterDrop = tetris.update(
    16,
    { pressed, justPressed: { ...emptyButtons(), b: true } },
    noopSound,
  );
  assert.equal(afterDrop.status, 'playing');
  assert.ok(afterDrop.score > 0);
});

test('星际防御:按 A 发射激光并命中敌人得分', () => {
  const shooter = createShooterGame(() => 0.5);
  const pressed = emptyButtons();

  // 开火并推进若干帧让子弹飞到第一排敌人
  let state = shooter.update(
    16,
    { pressed, justPressed: { ...emptyButtons(), a: true } },
    noopSound,
  );
  assert.equal(state.status, 'playing');

  for (let i = 0; i < 40; i += 1) {
    state = shooter.update(
      25,
      { pressed: { ...pressed, a: true }, justPressed: emptyButtons() },
      noopSound,
    );
  }
  assert.ok(state.score > 0);
});

test('高分记录只保留最大值且不抛异常', () => {
  const base = loadHighScores();
  const higher = saveHighScore(base, 'snake', base.snake + 15);
  assert.equal(higher.snake, base.snake + 15);

  const lower = saveHighScore(higher, 'snake', 1);
  assert.equal(lower.snake, higher.snake);
});
