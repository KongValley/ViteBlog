import type { GameId } from './types.ts';

const STORAGE_KEY = 'viteblog-gb-scores';

export type HighScores = Record<GameId, number>;

const EMPTY_SCORES: HighScores = {
  snake: 0,
  tetris: 0,
  shooter: 0,
};

export function loadHighScores(): HighScores {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_SCORES };
    const parsed = JSON.parse(raw) as Partial<Record<GameId, unknown>>;
    return {
      snake:
        typeof parsed.snake === 'number' && Number.isFinite(parsed.snake)
          ? Math.max(0, Math.floor(parsed.snake))
          : 0,
      tetris:
        typeof parsed.tetris === 'number' && Number.isFinite(parsed.tetris)
          ? Math.max(0, Math.floor(parsed.tetris))
          : 0,
      shooter:
        typeof parsed.shooter === 'number' && Number.isFinite(parsed.shooter)
          ? Math.max(0, Math.floor(parsed.shooter))
          : 0,
    };
  } catch {
    return { ...EMPTY_SCORES };
  }
}

export function saveHighScore(
  current: HighScores,
  gameId: GameId,
  score: number,
): HighScores {
  const clean = Math.max(0, Math.floor(score));
  if (clean <= current[gameId]) return current;
  const next: HighScores = { ...current, [gameId]: clean };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式写不了 localStorage 时仅保留在内存里
  }
  return next;
}
