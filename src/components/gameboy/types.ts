export type GameId = 'snake' | 'tetris' | 'shooter';

export type ButtonName =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'a'
  | 'b'
  | 'start'
  | 'select';

export type SoundCue =
  | 'boot'
  | 'blip'
  | 'move'
  | 'eat'
  | 'shoot'
  | 'hit'
  | 'clear'
  | 'gameover';

export type ButtonMap = Record<ButtonName, boolean>;

export interface InputState {
  pressed: ButtonMap;
  justPressed: ButtonMap;
}

export interface GameFrameState {
  score: number;
  status: 'playing' | 'paused' | 'gameover';
  label?: string;
}

export interface GameInstance {
  update(
    dtMs: number,
    input: InputState,
    playSound: (cue: SoundCue) => void,
  ): GameFrameState;
  render(ctx: CanvasRenderingContext2D): void;
}

/** 初代 Game Boy (DMG-01) 四阶液晶绿调色盘 */
export const DMG = {
  lightest: '#9bbc0f',
  light: '#8bac0f',
  dark: '#306230',
  darkest: '#0f380f',
} as const;

export const LCD_SIZE = 144;

export interface GameMeta {
  id: GameId;
  title: string;
  subtitle: string;
  hint: string;
}

export const GAMES: GameMeta[] = [
  {
    id: 'snake',
    title: 'SNAKE',
    subtitle: '贪吃蛇',
    hint: '方向键转向 · A 加速',
  },
  {
    id: 'tetris',
    title: 'TETRIS',
    subtitle: '方块',
    hint: '←→移动 · ↑/A旋转 · B直落',
  },
  {
    id: 'shooter',
    title: 'STAR',
    subtitle: '星际防御',
    hint: '←→移动 · A 发射激光',
  },
];

export function emptyButtons(): ButtonMap {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    a: false,
    b: false,
    start: false,
    select: false,
  };
}
