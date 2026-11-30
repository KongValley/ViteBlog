import { useEffect, useMemo, useState } from 'react';
import {
  formatLocalDateTime,
  nextCronRuns,
  parseTimestampInput,
} from '../../tools/time.ts';
import { CopyButton } from './ToolShared.tsx';

const CRON_PRESETS: { label: string; expr: string }[] = [
  { label: '每分钟', expr: '* * * * *' },
  { label: '每 5 分钟', expr: '*/5 * * * *' },
  { label: '每天 09:00', expr: '0 9 * * *' },
  { label: '工作日 09:30', expr: '30 9 * * 1-5' },
  { label: '每月 1 号零点', expr: '0 0 1 * *' },
];

export default function TimeToolPanel() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [paused, setPaused] = useState(false);
  const [input, setInput] = useState(() =>
    String(Math.floor(Date.now() / 1000)),
  );
  const [cronExpr, setCronExpr] = useState('30 9 * * 1-5');

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const nowSec = String(Math.floor(nowMs / 1000));
  const nowMsStr = String(nowMs);
  const nowLocal = formatLocalDateTime(new Date(nowMs));

  const parsedTime = useMemo(
    () => parseTimestampInput(input, nowMs),
    [input, nowMs],
  );

  const cronResult = useMemo(
    () => nextCronRuns(cronExpr, new Date(nowMs), 5),
    [cronExpr, nowMs],
  );

  return (
    <div className="tools-panel tools-stack">
      <section className="tools-card">
        <div className="tools-card-head">
          <h3 className="tools-card-title">当前系统时间</h3>
          <button
            type="button"
            className="tools-btn"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? '继续走时' : '暂停走时'}
          </button>
        </div>

        <div className="tools-format-grid">
          <div className="tools-format-card">
            <span className="tools-format-name">Unix 秒 (10位)</span>
            <code className="tools-format-val tools-code">{nowSec}</code>
            <CopyButton text={nowSec} />
          </div>
          <div className="tools-format-card">
            <span className="tools-format-name">Unix 毫秒 (13位)</span>
            <code className="tools-format-val tools-code">{nowMsStr}</code>
            <CopyButton text={nowMsStr} />
          </div>
          <div className="tools-format-card">
            <span className="tools-format-name">本地时间</span>
            <code className="tools-format-val tools-code">{nowLocal}</code>
            <CopyButton text={nowLocal} />
          </div>
        </div>
      </section>

      <section className="tools-card">
        <div className="tools-card-head">
          <h3 className="tools-card-title">时间戳 / 日期互转</h3>
          <div className="tools-pane-actions">
            <button
              type="button"
              className="tools-btn"
              onClick={() => setInput(String(Math.floor(Date.now() / 1000)))}
            >
              填入当前秒
            </button>
            <button
              type="button"
              className="tools-btn"
              onClick={() => setInput(String(Date.now()))}
            >
              填入当前毫秒
            </button>
          </div>
        </div>

        <div className="tools-time-inputs">
          <input
            type="text"
            className="tools-input tools-code"
            aria-label="输入时间戳或日期"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入 10/13 位时间戳，或 2026-11-30 22:30:00 / ISO 时间…"
            spellCheck={false}
          />
          <input
            type="datetime-local"
            className="tools-input tools-code"
            aria-label="选择日期时间"
            onChange={(e) => {
              if (e.target.value) setInput(e.target.value.replace('T', ' '));
            }}
          />
        </div>

        {!parsedTime.ok ? (
          <p className="tools-alert tools-alert--error">{parsedTime.error}</p>
        ) : (
          <div className="tools-format-grid">
            <div className="tools-format-card">
              <span className="tools-format-name">本地时间</span>
              <code className="tools-format-val tools-code">
                {parsedTime.local}
              </code>
              <CopyButton text={parsedTime.local} />
            </div>
            <div className="tools-format-card">
              <span className="tools-format-name">秒级 (s)</span>
              <code className="tools-format-val tools-code">
                {parsedTime.seconds}
              </code>
              <CopyButton text={String(parsedTime.seconds)} />
            </div>
            <div className="tools-format-card">
              <span className="tools-format-name">毫秒级 (ms)</span>
              <code className="tools-format-val tools-code">
                {parsedTime.ms}
              </code>
              <CopyButton text={String(parsedTime.ms)} />
            </div>
            <div className="tools-format-card">
              <span className="tools-format-name">ISO 8601</span>
              <code className="tools-format-val tools-code">
                {parsedTime.iso}
              </code>
              <CopyButton text={parsedTime.iso} />
            </div>
            <div className="tools-format-card">
              <span className="tools-format-name">UTC / GMT</span>
              <code className="tools-format-val tools-code">
                {parsedTime.utc}
              </code>
              <CopyButton text={parsedTime.utc} />
            </div>
            <div className="tools-format-card">
              <span className="tools-format-name">相对时间</span>
              <code className="tools-format-val tools-code">
                {parsedTime.relative}
              </code>
            </div>
          </div>
        )}
      </section>

      <section className="tools-card">
        <div className="tools-card-head">
          <h3 className="tools-card-title">
            Cron 表达式解析（5 段：分 时 日 月 周）
          </h3>
          <CopyButton text={cronExpr} label="复制表达式" />
        </div>

        <div className="tools-quick-chips">
          {CRON_PRESETS.map((preset) => (
            <button
              key={preset.expr}
              type="button"
              className={`tools-btn ${cronExpr === preset.expr ? 'is-active' : ''}`}
              onClick={() => setCronExpr(preset.expr)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          className="tools-input tools-code"
          aria-label="Cron 表达式"
          value={cronExpr}
          onChange={(e) => setCronExpr(e.target.value)}
          placeholder="例如：30 9 * * 1-5"
          spellCheck={false}
        />

        {!cronResult.ok ? (
          <p className="tools-alert tools-alert--error">{cronResult.error}</p>
        ) : (
          <div className="tools-stack">
            <p className="tools-cron-summary">
              语义说明：<strong>{cronResult.summary}</strong>
            </p>
            <div className="tools-cron-runs">
              <span className="tools-pane-label">接下来 5 次触发时间：</span>
              <ol className="tools-cron-list tools-code">
                {cronResult.runs.map((date) => (
                  <li key={date.toISOString()}>{formatLocalDateTime(date)}</li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
