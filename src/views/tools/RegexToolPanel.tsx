import { useMemo, useState } from 'react';
import {
  REGEX_PRESETS,
  replaceWithRegex,
  runRegex,
} from '../../tools/regex.ts';
import { CopyButton } from './ToolShared.tsx';

const FLAG_OPTIONS: { flag: string; label: string }[] = [
  { flag: 'g', label: 'g 全局' },
  { flag: 'i', label: 'i 忽略大小写' },
  { flag: 'm', label: 'm 多行' },
  { flag: 's', label: 's 点通配' },
  { flag: 'u', label: 'u Unicode' },
];

export default function RegexToolPanel() {
  const [pattern, setPattern] = useState(REGEX_PRESETS[4].pattern);
  const [flags, setFlags] = useState(REGEX_PRESETS[4].flags);
  const [text, setText] = useState(REGEX_PRESETS[4].sample);
  const [replacement, setReplacement] = useState('v$1.$2.$3');
  const [showReplace, setShowReplace] = useState(false);

  const toggleFlag = (flag: string) => {
    setFlags((prev) =>
      prev.includes(flag) ? prev.replace(flag, '') : `${prev}${flag}`,
    );
  };

  const result = useMemo(
    () => runRegex(pattern, flags, text),
    [flags, pattern, text],
  );

  const replaceResult = useMemo(
    () =>
      showReplace ? replaceWithRegex(pattern, flags, text, replacement) : null,
    [flags, pattern, replacement, showReplace, text],
  );

  return (
    <div className="tools-panel tools-stack">
      <div className="tools-quick-chips">
        <span className="tools-muted">常用模板：</span>
        {REGEX_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="tools-btn"
            onClick={() => {
              setPattern(preset.pattern);
              setFlags(preset.flags);
              setText(preset.sample);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="tools-regex-bar">
        <div className="tools-regex-input-wrap">
          <span className="tools-regex-slash" aria-hidden="true">
            /
          </span>
          <input
            type="text"
            className="tools-regex-input tools-code"
            aria-label="正则表达式"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="输入正则表达式…"
            spellCheck={false}
          />
          <span className="tools-regex-slash" aria-hidden="true">
            /{flags}
          </span>
        </div>

        <div className="tools-btn-group">
          {FLAG_OPTIONS.map((item) => (
            <button
              key={item.flag}
              type="button"
              className={`tools-btn ${flags.includes(item.flag) ? 'is-active' : ''}`}
              onClick={() => toggleFlag(item.flag)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {!result.ok && (
        <div className="tools-alert tools-alert--error" role="alert">
          正则语法错误：{result.error}
        </div>
      )}

      <div className="tools-split">
        <div className="tools-pane">
          <div className="tools-pane-head">
            <label htmlFor="regex-text-in" className="tools-pane-label">
              测试文本
            </label>
            <span className="tools-pane-meta">
              {result.ok ? `命中 ${result.matches.length} 处` : '—'}
              {result.ok && result.truncated ? '（已达展示上限 500）' : ''}
            </span>
          </div>
          <textarea
            id="regex-text-in"
            className="tools-textarea tools-textarea--sm tools-code"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
          />
        </div>

        <div className="tools-pane">
          <div className="tools-pane-head">
            <span className="tools-pane-label">高亮匹配预览</span>
            <CopyButton text={`/${pattern}/${flags}`} label="复制正则" />
          </div>
          <div className="tools-highlight-box tools-code" aria-live="polite">
            {result.ok ? (
              result.segments.length > 0 ? (
                result.segments.map((seg) =>
                  seg.hit ? (
                    <mark
                      key={seg.key}
                      className={`tools-regex-hit ${
                        seg.matchIndex % 2 === 1 ? 'is-alt' : ''
                      }`}
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={seg.key}>{seg.text}</span>
                  ),
                )
              ) : (
                <span className="tools-muted">（暂无测试文本）</span>
              )
            ) : (
              <span className="tools-muted">请修正正则表达式后预览</span>
            )}
          </div>
        </div>
      </div>

      <section className="tools-card">
        <div className="tools-card-head">
          <label className="tools-check">
            <input
              type="checkbox"
              checked={showReplace}
              onChange={(e) => setShowReplace(e.target.checked)}
            />
            <span>启用替换预览（支持 $1、$&amp; 等引用）</span>
          </label>
          {replaceResult?.ok && <CopyButton text={replaceResult.output} />}
        </div>

        {showReplace && (
          <div className="tools-stack">
            <input
              type="text"
              className="tools-input tools-code"
              aria-label="替换模板"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="替换模板，例如 $1-$2"
              spellCheck={false}
            />
            {replaceResult?.ok ? (
              <pre className="tools-pre tools-code">{replaceResult.output}</pre>
            ) : (
              replaceResult && (
                <p className="tools-alert tools-alert--error">
                  {replaceResult.error}
                </p>
              )
            )}
          </div>
        )}
      </section>

      {result.ok && result.matches.length > 0 && (
        <section className="tools-card">
          <h3 className="tools-card-title">
            匹配明细（共 {result.matches.length} 项）
          </h3>
          <ul className="tools-match-list">
            {result.matches.slice(0, 50).map((match, idx) => (
              <li
                key={`m-${match.index}-${match.end}`}
                className="tools-match-item"
              >
                <span className="tools-match-idx">#{idx + 1}</span>
                <span className="tools-match-range tools-code">
                  [{match.index}..{match.end}]
                </span>
                <code className="tools-match-text tools-code">
                  {match.text || '""'}
                </code>
                {match.groups.length > 0 && (
                  <span className="tools-match-groups tools-code">
                    分组:{' '}
                    {match.groups.map((g, i) => `$${i + 1}="${g}"`).join(' ')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
