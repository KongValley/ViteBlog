import { useEffect, useRef, useState } from 'react';
import { createShooterGame } from './shooter';
import { createSnakeGame } from './snake';
import { createTetrisGame } from './tetris';
import {
  type ButtonMap,
  emptyButtons,
  GAMES,
  type GameFrameState,
  type GameId,
  type GameInstance,
  LCD_SIZE,
  type SoundCue,
} from './types';

export interface GameScreenProps {
  mode: 'menu' | 'game';
  selectedIndex: number;
  activeGame: GameId;
  highScores: Record<GameId, number>;
  muted: boolean;
  pressedRef: React.RefObject<ButtonMap>;
  justPressedRef: React.RefObject<ButtonMap>;
  pauseSignal: number;
  onSelectIndex: (index: number) => void;
  onLaunchGame: (id: GameId) => void;
  onToggleMute: () => void;
  onScoreUpdate: (id: GameId, score: number) => void;
  onStatusChange: (status: GameFrameState['status']) => void;
  onExitToMenu: () => void;
  onExitToStandby: () => void;
  onFocusShell: () => void;
  playSound: (cue: SoundCue) => void;
}

function createInstance(id: GameId): GameInstance {
  if (id === 'snake') return createSnakeGame();
  if (id === 'tetris') return createTetrisGame();
  return createShooterGame();
}

export default function GameScreen({
  mode,
  selectedIndex,
  activeGame,
  highScores,
  muted,
  pressedRef,
  justPressedRef,
  pauseSignal,
  onSelectIndex,
  onLaunchGame,
  onToggleMute,
  onScoreUpdate,
  onStatusChange,
  onExitToMenu,
  onExitToStandby,
  onFocusShell,
  playSound,
}: GameScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frameState, setFrameState] = useState<GameFrameState>({
    score: 0,
    status: 'playing',
  });
  const [restartTick, setRestartTick] = useState(0);
  const [newRecord, setNewRecord] = useState(false);

  const statusRef = useRef<GameFrameState['status']>('playing');
  const scoreRef = useRef(0);
  const initialBestRef = useRef(0);
  const lastPauseSignalRef = useRef(pauseSignal);

  const callbacksRef = useRef({
    onScoreUpdate,
    onStatusChange,
    onExitToMenu,
    playSound,
  });
  callbacksRef.current = {
    onScoreUpdate,
    onStatusChange,
    onExitToMenu,
    playSound,
  };

  // 游戏主循环:仅在 mode === 'game' 时挂载 requestAnimationFrame
  // biome-ignore lint/correctness/useExhaustiveDependencies: restartTick 仅用于重开一局时重建实例
  useEffect(() => {
    if (mode !== 'game') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const game = createInstance(activeGame);
    statusRef.current = 'playing';
    scoreRef.current = 0;
    initialBestRef.current = highScores[activeGame];
    setNewRecord(false);
    setFrameState({ score: 0, status: 'playing' });
    callbacksRef.current.onStatusChange('playing');

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - lastTime, 50);
      lastTime = now;

      const just = { ...justPressedRef.current };
      justPressedRef.current = emptyButtons();

      // 外部失焦(点到文章或页面其它区域)时自动暂停进行中的游戏
      if (lastPauseSignalRef.current !== pauseSignal) {
        lastPauseSignalRef.current = pauseSignal;
        if (statusRef.current === 'playing') {
          just.start = true;
        }
      }

      // 暂停或结束时按 B 直接退回选关菜单
      if (
        just.b &&
        (statusRef.current === 'paused' || statusRef.current === 'gameover')
      ) {
        callbacksRef.current.playSound('blip');
        callbacksRef.current.onExitToMenu();
        return;
      }

      const next = game.update(
        dt,
        { pressed: pressedRef.current, justPressed: just },
        callbacksRef.current.playSound,
      );

      if (next.score !== scoreRef.current) {
        scoreRef.current = next.score;
        if (next.score > initialBestRef.current && next.score > 0) {
          setNewRecord(true);
        }
        callbacksRef.current.onScoreUpdate(activeGame, next.score);
      }

      if (next.status !== statusRef.current) {
        if (statusRef.current === 'gameover' && next.status === 'playing') {
          setNewRecord(false);
        }
        statusRef.current = next.status;
        callbacksRef.current.onStatusChange(next.status);
      }

      setFrameState((prev) =>
        prev.score === next.score && prev.status === next.status ? prev : next,
      );

      game.render(ctx);
      rafId = requestAnimationFrame(tick);
    };

    game.render(ctx);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeGame, restartTick]);

  // 更新 pauseSignal ref,避免非游戏模式下累积触发
  useEffect(() => {
    if (mode !== 'game') {
      lastPauseSignalRef.current = pauseSignal;
    }
  }, [mode, pauseSignal]);

  if (mode === 'menu') {
    const selected = GAMES[selectedIndex];
    return (
      <section
        className="gb-screen gb-screen--game"
        aria-label="掌机小游戏选关菜单"
      >
        <div className="gb-hud pixel-en">
          <span>GAME CART</span>
          <button
            type="button"
            className="gb-hud-btn"
            title={muted ? '开启音效 (SELECT)' : '关闭音效 (SELECT)'}
            onClick={() => {
              onToggleMute();
              onFocusShell();
            }}
          >
            {muted ? 'MUTE' : 'SFX'}
          </button>
        </div>

        <ul className="gb-menu" aria-label="游戏列表">
          {GAMES.map((game, idx) => {
            const active = idx === selectedIndex;
            return (
              <li key={game.id}>
                <button
                  type="button"
                  className={`gb-menu-item${active ? ' is-selected' : ''}`}
                  onMouseEnter={() => onSelectIndex(idx)}
                  onClick={() => onLaunchGame(game.id)}
                >
                  <span className="gb-menu-cursor" aria-hidden="true">
                    {active ? '▶' : ' '}
                  </span>
                  <span className="gb-menu-name">{game.subtitle}</span>
                  <span className="gb-menu-hi pixel-en">
                    {String(highScores[game.id]).padStart(3, '0')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="gb-menu-foot">
          <span className="gb-menu-tip">{selected.hint}</span>
          <div className="gb-menu-actions">
            <button
              type="button"
              className="gb-mini-act"
              onClick={() => onLaunchGame(selected.id)}
            >
              A 开始
            </button>
            <button
              type="button"
              className="gb-mini-act"
              onClick={onExitToStandby}
            >
              B 名片
            </button>
          </div>
        </div>
      </section>
    );
  }

  const meta = GAMES.find((item) => item.id === activeGame) ?? GAMES[0];
  const displayHi = Math.max(highScores[activeGame], frameState.score);

  return (
    <section
      className="gb-screen gb-screen--game"
      aria-label={`正在运行 ${meta.subtitle}`}
    >
      <div className="gb-hud pixel-en">
        <span>{String(frameState.score).padStart(4, '0')}</span>
        <span>HI:{String(displayHi).padStart(4, '0')}</span>
        <button
          type="button"
          className="gb-hud-btn"
          title={muted ? '开启音效 (SELECT)' : '关闭音效 (SELECT)'}
          onClick={() => {
            onToggleMute();
            onFocusShell();
          }}
        >
          {muted ? '×' : '♪'}
        </button>
      </div>

      <div className="gb-stage">
        <canvas
          ref={canvasRef}
          className="gb-canvas"
          width={LCD_SIZE}
          height={LCD_SIZE}
        />

        {frameState.status !== 'playing' && (
          <div className="gb-overlay">
            <p className="gb-overlay-title pixel-en">
              {frameState.status === 'paused'
                ? 'PAUSED'
                : newRecord
                  ? 'NEW BEST!'
                  : 'GAME OVER'}
            </p>
            <p className="gb-overlay-score pixel-en">
              SCR {String(frameState.score).padStart(4, '0')}
            </p>
            <div className="gb-overlay-actions">
              <button
                type="button"
                className="gb-mini-act"
                onClick={() => {
                  if (frameState.status === 'paused') {
                    justPressedRef.current.a = true;
                  } else {
                    playSound('boot');
                    setRestartTick((n) => n + 1);
                  }
                  onFocusShell();
                }}
              >
                {frameState.status === 'paused' ? 'A 继续' : 'A 重玩'}
              </button>
              <button
                type="button"
                className="gb-mini-act"
                onClick={() => {
                  playSound('blip');
                  onExitToMenu();
                }}
              >
                B 菜单
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
