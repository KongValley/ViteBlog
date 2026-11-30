import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { site } from '../data/site';
import { RetroSynth } from './gameboy/audio';
import {
  type HighScores,
  loadHighScores,
  saveHighScore,
} from './gameboy/scores';
import {
  type ButtonMap,
  type ButtonName,
  emptyButtons,
  GAMES,
  type GameFrameState,
  type GameId,
  type SoundCue,
} from './gameboy/types';
import PlayerScreen from './PlayerScreen';

const GameScreen = lazy(() => import('./gameboy/GameScreen'));

type ConsoleMode = 'standby' | 'menu' | 'game';

const KEY_TO_BUTTON: Record<string, ButtonName> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  z: 'a',
  j: 'a',
  ' ': 'a',
  Enter: 'a',
  x: 'b',
  k: 'b',
  Backspace: 'b',
  p: 'start',
};

export default function PlayerCard() {
  const shellRef = useRef<HTMLDivElement>(null);
  const synthRef = useRef<RetroSynth | null>(null);
  const pressedRef = useRef<ButtonMap>(emptyButtons());
  const justPressedRef = useRef<ButtonMap>(emptyButtons());

  const [mode, setMode] = useState<ConsoleMode>('standby');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeGame, setActiveGame] = useState<GameId>('snake');
  const [gameStatus, setGameStatus] =
    useState<GameFrameState['status']>('playing');
  const [highScores, setHighScores] = useState<HighScores>(loadHighScores);
  const [muted, setMuted] = useState(false);
  const [pauseSignal, setPauseSignal] = useState(0);
  const [uiPressed, setUiPressed] = useState<ButtonMap>(emptyButtons);

  const getSynth = useCallback(() => {
    if (!synthRef.current) {
      synthRef.current = new RetroSynth();
    }
    return synthRef.current;
  }, []);

  const playSound = useCallback(
    (cue: SoundCue) => {
      getSynth().play(cue);
    },
    [getSynth],
  );

  useEffect(() => {
    synthRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    return () => {
      synthRef.current?.dispose();
    };
  }, []);

  const clearInputs = useCallback(() => {
    pressedRef.current = emptyButtons();
    justPressedRef.current = emptyButtons();
    setUiPressed(emptyButtons());
  }, []);

  const focusShell = useCallback(() => {
    shellRef.current?.focus({ preventScroll: true });
  }, []);

  const enterMenu = useCallback(() => {
    clearInputs();
    setMode('menu');
    playSound('boot');
    focusShell();
  }, [clearInputs, focusShell, playSound]);

  const launchGame = useCallback(
    (id: GameId) => {
      clearInputs();
      setActiveGame(id);
      setGameStatus('playing');
      setMode('game');
      playSound('boot');
      focusShell();
    },
    [clearInputs, focusShell, playSound],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      const synth = getSynth();
      synth.setMuted(next);
      if (!next) synth.play('blip');
      return next;
    });
  }, [getSynth]);

  const handleScoreUpdate = useCallback((id: GameId, score: number) => {
    setHighScores((prev) => saveHighScore(prev, id, score));
  }, []);

  const triggerDiscrete = useCallback(
    (btn: ButtonName) => {
      if (mode === 'standby') {
        enterMenu();
        return;
      }
      if (mode === 'menu') {
        if (btn === 'up') {
          playSound('blip');
          setSelectedIndex((i) => (i - 1 + GAMES.length) % GAMES.length);
        } else if (btn === 'down') {
          playSound('blip');
          setSelectedIndex((i) => (i + 1) % GAMES.length);
        } else if (btn === 'a' || btn === 'start') {
          launchGame(GAMES[selectedIndex].id);
        } else if (btn === 'select') {
          toggleMute();
        } else if (btn === 'b') {
          playSound('blip');
          clearInputs();
          setMode('standby');
        }
      }
    },
    [
      clearInputs,
      enterMenu,
      launchGame,
      mode,
      playSound,
      selectedIndex,
      toggleMute,
    ],
  );

  const setVisualPressed = useCallback((btn: ButtonName, down: boolean) => {
    setUiPressed((prev) =>
      prev[btn] === down ? prev : { ...prev, [btn]: down },
    );
  }, []);

  const pressButtonDown = useCallback(
    (btn: ButtonName) => {
      focusShell();
      setVisualPressed(btn, true);

      if (mode !== 'game') {
        triggerDiscrete(btn);
        return;
      }

      if (btn === 'select') {
        toggleMute();
        return;
      }

      pressedRef.current[btn] = true;
      justPressedRef.current[btn] = true;
    },
    [focusShell, mode, setVisualPressed, toggleMute, triggerDiscrete],
  );

  const pressButtonUp = useCallback(
    (btn: ButtonName) => {
      setVisualPressed(btn, false);
      pressedRef.current[btn] = false;
    },
    [setVisualPressed],
  );

  // 仅在开机进入菜单/游戏后监听机身内的键盘事件与失焦事件
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || mode === 'standby') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (
        event.target instanceof HTMLButtonElement &&
        event.target.closest('.gb-screen--game') &&
        (event.key === 'Enter' || event.key === ' ')
      ) {
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (mode === 'menu') {
          playSound('blip');
          clearInputs();
          setMode('standby');
        } else if (gameStatus === 'playing') {
          justPressedRef.current.start = true;
        } else {
          playSound('blip');
          clearInputs();
          setMode('menu');
        }
        return;
      }

      const normalized =
        event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const btn = KEY_TO_BUTTON[normalized];
      if (!btn) return;

      event.preventDefault();
      event.stopPropagation();

      if (event.repeat) return;

      setVisualPressed(btn, true);
      if (mode === 'menu') {
        triggerDiscrete(btn);
        return;
      }

      pressedRef.current[btn] = true;
      justPressedRef.current[btn] = true;
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const normalized =
        event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const btn = KEY_TO_BUTTON[normalized];
      if (!btn) return;
      setVisualPressed(btn, false);
      pressedRef.current[btn] = false;
    };

    const onFocusOut = (event: FocusEvent) => {
      const nextFocus = event.relatedTarget;
      if (nextFocus instanceof Node && shell.contains(nextFocus)) {
        return;
      }
      clearInputs();
      if (mode === 'game' && gameStatus === 'playing') {
        setPauseSignal((n) => n + 1);
      }
    };

    const onWindowBlur = () => {
      clearInputs();
      if (mode === 'game' && gameStatus === 'playing') {
        setPauseSignal((n) => n + 1);
      }
    };

    shell.addEventListener('keydown', onKeyDown);
    shell.addEventListener('keyup', onKeyUp);
    shell.addEventListener('focusout', onFocusOut);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      shell.removeEventListener('keydown', onKeyDown);
      shell.removeEventListener('keyup', onKeyUp);
      shell.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    clearInputs,
    gameStatus,
    mode,
    playSound,
    setVisualPressed,
    triggerDiscrete,
  ]);

  const pointerHandlers = (btn: ButtonName) => ({
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      pressButtonDown(btn);
    },
    onPointerUp: () => pressButtonUp(btn),
    onPointerLeave: () => pressButtonUp(btn),
    onPointerCancel: () => pressButtonUp(btn),
  });

  const dpadDir = uiPressed.up
    ? 'up'
    : uiPressed.down
      ? 'down'
      : uiPressed.left
        ? 'left'
        : uiPressed.right
          ? 'right'
          : undefined;

  return (
    <aside className="player-card" aria-label="站长信息与掌机">
      <div
        ref={shellRef}
        className="gb-shell"
        tabIndex={mode === 'standby' ? undefined : -1}
        data-game-active={mode !== 'standby' ? 'true' : undefined}
      >
        {/* 机身顶部凹槽线 */}
        <div className="gb-grooves" aria-hidden="true">
          <i />
          <i />
        </div>

        {/* 深色条纹:电源灯 + 屏幕 */}
        <div className="gb-stripe">
          <span className="gb-stripe-text pixel-en">
            DOT MATRIX WITH STEREO SOUND
          </span>
          <span
            className={`gb-led${mode !== 'standby' ? ' is-gaming' : ''}`}
            aria-hidden="true"
          />
          {/* 电源图标(替代 BATTERY 文字,小字号点阵字会缺字) */}
          <svg
            className="gb-power-icon"
            viewBox="0 0 12 12"
            width={11}
            height={11}
            aria-hidden="true"
          >
            <path
              d="M6 1v5"
              stroke="#b9bdc4"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M3.2 2.8a4.4 4.4 0 1 0 5.6 0"
              stroke="#b9bdc4"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
          </svg>

          {mode === 'standby' ? (
            <PlayerScreen />
          ) : (
            <Suspense
              fallback={
                <div className="gb-screen gb-screen--game">
                  <div className="gb-hud pixel-en">
                    <span>BOOTING...</span>
                  </div>
                </div>
              }
            >
              <GameScreen
                mode={mode}
                selectedIndex={selectedIndex}
                activeGame={activeGame}
                highScores={highScores}
                muted={muted}
                pressedRef={pressedRef}
                justPressedRef={justPressedRef}
                pauseSignal={pauseSignal}
                onSelectIndex={setSelectedIndex}
                onLaunchGame={launchGame}
                onToggleMute={toggleMute}
                onScoreUpdate={handleScoreUpdate}
                onStatusChange={setGameStatus}
                onExitToMenu={() => {
                  clearInputs();
                  setMode('menu');
                  focusShell();
                }}
                onExitToStandby={() => {
                  clearInputs();
                  playSound('blip');
                  setMode('standby');
                }}
                onFocusShell={focusShell}
                playSound={playSound}
              />
            </Suspense>
          )}
        </div>

        {/* 仿 GB 机身 logo */}
        <p className="gb-logo">
          {site.name} <b>GAME BOY</b>
          <sup>™</sup>
        </p>

        {/* 按键:D-pad 左,B/A 右(A 高 B 低) */}
        <div className="gb-controls">
          <div className="gb-dpad" data-dir={dpadDir}>
            <i aria-hidden="true" />
            <button
              type="button"
              className={`gb-dpad-btn gb-dpad-up${uiPressed.up ? ' is-pressed' : ''}`}
              aria-label="上 (W / ↑)"
              {...pointerHandlers('up')}
            />
            <button
              type="button"
              className={`gb-dpad-btn gb-dpad-down${uiPressed.down ? ' is-pressed' : ''}`}
              aria-label="下 (S / ↓)"
              {...pointerHandlers('down')}
            />
            <button
              type="button"
              className={`gb-dpad-btn gb-dpad-left${uiPressed.left ? ' is-pressed' : ''}`}
              aria-label="左 (A / ←)"
              {...pointerHandlers('left')}
            />
            <button
              type="button"
              className={`gb-dpad-btn gb-dpad-right${uiPressed.right ? ' is-pressed' : ''}`}
              aria-label="右 (D / →)"
              {...pointerHandlers('right')}
            />
          </div>
          <div className="gb-ab">
            <span className="gb-key">
              <button
                type="button"
                className={`gb-btn-round${uiPressed.b ? ' is-pressed' : ''}`}
                aria-label="B 键 (X / 返回)"
                title="B 键 (进入游戏 / 菜单返回)"
                {...pointerHandlers('b')}
              />
              <b className="gb-key-label pixel-en">B</b>
            </span>
            <span className="gb-key gb-key-a">
              <button
                type="button"
                className={`gb-btn-round${uiPressed.a ? ' is-pressed' : ''}`}
                aria-label="A 键 (Z / 空格 / 确认)"
                title="A 键 (开机 / 确认 / 动作)"
                {...pointerHandlers('a')}
              />
              <b className="gb-key-label pixel-en">A</b>
            </span>
          </div>
        </div>

        {/* SELECT / START 胶囊键 */}
        <div className="gb-mid">
          <button
            type="button"
            className={`gb-pill-wrap gb-pill-btn${uiPressed.select ? ' is-pressed' : ''}`}
            title={mode === 'standby' ? '开机玩小游戏' : '开关音效'}
            {...pointerHandlers('select')}
          >
            <span className="gb-pill" />
            <b className="gb-pill-label">SELECT</b>
          </button>

          {mode === 'standby' ? (
            <a
              className="gb-pill-wrap gb-pill-link"
              href={`https://github.com/${site.githubUser}`}
              target="_blank"
              rel="noopener"
              title="GitHub 主页"
            >
              <span className="gb-pill" />
              <b className="gb-pill-label">START</b>
            </a>
          ) : (
            <button
              type="button"
              className={`gb-pill-wrap gb-pill-link gb-pill-btn${uiPressed.start ? ' is-pressed' : ''}`}
              title={mode === 'menu' ? '开始游戏' : '暂停 / 继续'}
              {...pointerHandlers('start')}
            >
              <span className="gb-pill" />
              <b className="gb-pill-label">START</b>
            </button>
          )}
        </div>

        {/* 右下角喇叭格栅 */}
        <div className="gb-speaker" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>

      {/* 玩家信息放在机身下方 */}
      <div className="gb-id">
        <div className="gb-id-head">
          <p className="gb-name">{site.author}</p>
          {mode === 'standby' ? (
            <button
              type="button"
              className="gb-mode-btn"
              title="开机玩小游戏 (也可直接点掌机上的 SELECT / A 键)"
              onClick={enterMenu}
            >
              ▶ 小游戏
            </button>
          ) : (
            <button
              type="button"
              className="gb-mode-btn is-active"
              onClick={() => {
                clearInputs();
                playSound('blip');
                setMode('standby');
              }}
            >
              退出掌机
            </button>
          )}
        </div>
        <p className="gb-handle pixel-en">@{site.githubUser}</p>
        <p className="gb-motto">
          {mode === 'standby'
            ? site.tagline
            : mode === 'menu'
              ? '↑↓选关 · A开始 · B返回'
              : '方向键/WASD · Z/空格=A · X=B · Esc=菜单'}
        </p>
      </div>
    </aside>
  );
}
