import { useMemo, useState } from 'react';
import {
  analyzeText,
  convertCases,
  diffLines,
  type LineTransformAction,
  transformLines,
} from '../../tools/text.ts';
import { CopyButton } from './ToolShared.tsx';

type TextSubTab = 'diff' | 'case' | 'stats';

const SAMPLE_OLD = `export interface UserConfig {
  name: string;
  theme: "light" | "dark";
  pageSize: number;
}`;

const SAMPLE_NEW = `export interface UserConfig {
  name: string;
  theme: "pixel" | "swiss" | "bento";
  pageSize: number;
  enableTools: boolean;
}`;

export default function TextToolPanel() {
  const [sub, setSub] = useState<TextSubTab>('diff');

  // Diff
  const [leftText, setLeftText] = useState(SAMPLE_OLD);
  const [rightText, setRightText] = useState(SAMPLE_NEW);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);

  const diff = useMemo(
    () => diffLines(leftText, rightText, { ignoreWhitespace, ignoreCase }),
    [ignoreCase, ignoreWhitespace, leftText, rightText],
  );

  // Case
  const [caseInput, setCaseInput] = useState('getUserProfileById');
  const cases = useMemo(() => convertCases(caseInput), [caseInput]);

  // Stats & Line Ops
  const [statsInput, setStatsInput] = useState(
    'react\nvite\ntypescript\nreact\n\nbiome\n',
  );
  const stats = useMemo(() => analyzeText(statsInput), [statsInput]);

  const applyTransform = (action: LineTransformAction) => {
    setStatsInput((prev) => transformLines(prev, action));
  };

  return (
    <div className="tools-panel">
      <div className="tools-subtabs" role="tablist" aria-label="文本工具类型">
        {(
          [
            ['diff', '文本 Diff 对比'],
            ['case', '变量命名转换'],
            ['stats', '字符统计 & 行处理'],
          ] as [TextSubTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sub === id}
            className={`tools-subtab ${sub === id ? 'is-active' : ''}`}
            onClick={() => setSub(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {sub === 'diff' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-controls">
              <label className="tools-check">
                <input
                  type="checkbox"
                  checked={ignoreWhitespace}
                  onChange={(e) => setIgnoreWhitespace(e.target.checked)}
                />
                <span>忽略首尾与连续空白</span>
              </label>
              <label className="tools-check">
                <input
                  type="checkbox"
                  checked={ignoreCase}
                  onChange={(e) => setIgnoreCase(e.target.checked)}
                />
                <span>忽略大小写</span>
              </label>
            </div>
            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  setLeftText(rightText);
                  setRightText(leftText);
                }}
              >
                交换左右
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  setLeftText(SAMPLE_OLD);
                  setRightText(SAMPLE_NEW);
                }}
              >
                示例
              </button>
            </div>
          </div>

          <div className="tools-split">
            <div className="tools-pane">
              <div className="tools-pane-head">
                <label htmlFor="diff-left" className="tools-pane-label">
                  原文本（旧）
                </label>
              </div>
              <textarea
                id="diff-left"
                className="tools-textarea tools-textarea--sm tools-code"
                value={leftText}
                onChange={(e) => setLeftText(e.target.value)}
                spellCheck={false}
              />
            </div>

            <div className="tools-pane">
              <div className="tools-pane-head">
                <label htmlFor="diff-right" className="tools-pane-label">
                  新文本（新）
                </label>
              </div>
              <textarea
                id="diff-right"
                className="tools-textarea tools-textarea--sm tools-code"
                value={rightText}
                onChange={(e) => setRightText(e.target.value)}
                spellCheck={false}
              />
            </div>
          </div>

          <div className="tools-stats-bar">
            <span className="tools-badge is-pass">+{diff.added} 新增行</span>
            <span className="tools-badge is-fail">-{diff.removed} 删除行</span>
            <span>{diff.unchanged} 未变更行</span>
          </div>

          <div className="tools-diff-view tools-code">
            {diff.lines.length === 0 ? (
              <p className="tools-muted tools-diff-empty">两边均为空文本</p>
            ) : (
              diff.lines.map((line) => (
                <div
                  key={`d-${line.type}-${line.oldLine ?? 'n'}-${line.newLine ?? 'n'}`}
                  className={`tools-diff-line is-${line.type}`}
                >
                  <span className="tools-diff-num">{line.oldLine ?? ''}</span>
                  <span className="tools-diff-num">{line.newLine ?? ''}</span>
                  <span className="tools-diff-sign">
                    {line.type === 'add'
                      ? '+'
                      : line.type === 'del'
                        ? '-'
                        : ' '}
                  </span>
                  <span className="tools-diff-text">{line.text || ' '}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {sub === 'case' && (
        <div className="tools-stack">
          <div className="tools-pane">
            <label htmlFor="case-input" className="tools-pane-label">
              输入变量名或短语（支持驼峰、短横线、下划线、空格）
            </label>
            <input
              id="case-input"
              type="text"
              className="tools-input tools-code"
              value={caseInput}
              onChange={(e) => setCaseInput(e.target.value)}
              placeholder="例如 getUserProfile、user-card-item、API_BASE_URL"
              spellCheck={false}
            />
          </div>

          <div className="tools-format-grid">
            {(
              [
                ['camelCase', cases.camelCase],
                ['PascalCase', cases.pascalCase],
                ['snake_case', cases.snakeCase],
                ['CONSTANT_CASE', cases.screamingSnakeCase],
                ['kebab-case', cases.kebabCase],
                ['dot.case', cases.dotCase],
                ['Title Case', cases.titleCase],
                ['path/case', cases.pathCase],
              ] as [string, string][]
            ).map(([label, val]) => (
              <div key={label} className="tools-format-card">
                <span className="tools-format-name">{label}</span>
                <code className="tools-format-val tools-code">
                  {val || '—'}
                </code>
                <CopyButton text={val} />
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'stats' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => applyTransform('dedupe')}
              >
                行去重
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => applyTransform('sort-asc')}
              >
                升序 A→Z
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => applyTransform('sort-desc')}
              >
                降序 Z→A
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => applyTransform('trim')}
              >
                去除首尾空白
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => applyTransform('remove-empty')}
              >
                删除空行
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => applyTransform('reverse')}
              >
                反转行序
              </button>
            </div>
            <CopyButton text={statsInput} />
          </div>

          <textarea
            className="tools-textarea tools-code"
            aria-label="待统计与行处理文本"
            value={statsInput}
            onChange={(e) => setStatsInput(e.target.value)}
            spellCheck={false}
          />

          <div className="tools-stats-bar">
            <span>字符：{stats.chars}</span>
            <span>不含空白：{stats.charsNoSpace}</span>
            <span>UTF-8 字节：{stats.bytes} B</span>
            <span>行数：{stats.lines}</span>
            <span>中文：{stats.cjk}</span>
            <span>词元：{stats.words}</span>
          </div>
        </div>
      )}
    </div>
  );
}
