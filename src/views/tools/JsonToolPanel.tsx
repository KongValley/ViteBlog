import { useMemo, useState } from 'react';
import {
  escapeJsonString,
  formatJson,
  type JsonIndent,
  type JsonStats,
  jsonToTypeScript,
  minifyJson,
  unescapeJsonString,
} from '../../tools/json.ts';
import { CopyButton } from './ToolShared.tsx';

type JsonMode = 'format' | 'minify' | 'ts' | 'escape' | 'unescape';

const SAMPLE_JSON = `{
  "site": "ViteBlog",
  "version": 2,
  "features": ["search", "themes", "devtools"],
  "author": {
    "name": "KongZhipeng",
    "active": true
  },
  "posts": [
    { "id": 1, "title": "React 19 Notes", "draft": false },
    { "id": 2, "title": "TypeScript Tips", "views": 1280 }
  ]
}`;

export default function JsonToolPanel() {
  const [input, setInput] = useState(SAMPLE_JSON);
  const [mode, setMode] = useState<JsonMode>('format');
  const [indent, setIndent] = useState<JsonIndent>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [rootName, setRootName] = useState('Root');

  const computed = useMemo<{
    output: string;
    error: string | null;
    stats: JsonStats | null;
  }>(() => {
    if (!input.trim()) {
      return { output: '', error: null, stats: null };
    }
    if (mode === 'format') {
      const res = formatJson(input, { indent, sortKeys });
      if (!res.ok) {
        const loc =
          res.line && res.column
            ? `（第 ${res.line} 行，第 ${res.column} 列）`
            : '';
        return { output: '', error: `${res.error}${loc}`, stats: null };
      }
      return { output: res.output, error: null, stats: res.stats };
    }
    if (mode === 'minify') {
      const res = minifyJson(input);
      if (!res.ok) {
        const loc =
          res.line && res.column
            ? `（第 ${res.line} 行，第 ${res.column} 列）`
            : '';
        return { output: '', error: `${res.error}${loc}`, stats: null };
      }
      return { output: res.output, error: null, stats: res.stats };
    }
    if (mode === 'ts') {
      const res = jsonToTypeScript(input, rootName.trim() || 'Root');
      if (!res.ok) {
        return { output: '', error: res.error, stats: null };
      }
      return { output: res.output, error: null, stats: null };
    }
    if (mode === 'escape') {
      return { output: escapeJsonString(input), error: null, stats: null };
    }
    const res = unescapeJsonString(input);
    if (!res.ok) return { output: '', error: res.error, stats: null };
    return { output: res.output, error: null, stats: null };
  }, [indent, input, mode, rootName, sortKeys]);

  return (
    <div className="tools-panel">
      <div className="tools-toolbar">
        <div
          className="tools-btn-group"
          role="tablist"
          aria-label="JSON 操作模式"
        >
          {(
            [
              ['format', '格式化'],
              ['minify', '压缩'],
              ['ts', '生成 TS 类型'],
              ['escape', '字符串转义'],
              ['unescape', '反转义'],
            ] as [JsonMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={`tools-btn ${mode === id ? 'is-active' : ''}`}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="tools-controls">
          {mode === 'format' && (
            <>
              <label className="tools-inline-field">
                <span>缩进</span>
                <select
                  className="tools-select"
                  value={indent}
                  onChange={(e) => setIndent(e.target.value as JsonIndent)}
                >
                  <option value="2">2 空格</option>
                  <option value="4">4 空格</option>
                  <option value="tab">Tab</option>
                </select>
              </label>
              <label className="tools-check">
                <input
                  type="checkbox"
                  checked={sortKeys}
                  onChange={(e) => setSortKeys(e.target.checked)}
                />
                <span>按键名排序</span>
              </label>
            </>
          )}

          {mode === 'ts' && (
            <label className="tools-inline-field">
              <span>根类型名</span>
              <input
                type="text"
                className="tools-input tools-input--sm"
                value={rootName}
                onChange={(e) => setRootName(e.target.value)}
                placeholder="Root"
              />
            </label>
          )}

          <button
            type="button"
            className="tools-btn"
            onClick={() => setInput(SAMPLE_JSON)}
          >
            示例
          </button>
          <button
            type="button"
            className="tools-btn"
            onClick={() => setInput('')}
          >
            清空
          </button>
        </div>
      </div>

      {computed.error && (
        <div className="tools-alert tools-alert--error" role="alert">
          解析错误：{computed.error}
        </div>
      )}

      <div className="tools-split">
        <div className="tools-pane">
          <div className="tools-pane-head">
            <label htmlFor="json-input-area" className="tools-pane-label">
              输入
            </label>
            <span className="tools-pane-meta">{input.length} 字符</span>
          </div>
          <textarea
            id="json-input-area"
            className="tools-textarea tools-code"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="在此粘贴 JSON 或待转义字符串…"
            spellCheck={false}
          />
        </div>

        <div className="tools-pane">
          <div className="tools-pane-head">
            <span className="tools-pane-label">
              {mode === 'ts' ? 'TypeScript 接口输出' : '输出结果'}
            </span>
            <div className="tools-pane-actions">
              {computed.output && (
                <button
                  type="button"
                  className="tools-btn"
                  onClick={() => setInput(computed.output)}
                >
                  回填到输入
                </button>
              )}
              <CopyButton text={computed.output} />
            </div>
          </div>
          <textarea
            className="tools-textarea tools-code"
            aria-label="JSON 处理结果"
            value={computed.output}
            readOnly
            placeholder="结果将实时显示在这里…"
            spellCheck={false}
          />
        </div>
      </div>

      {computed.stats && (
        <div className="tools-stats-bar">
          <span>类型：{computed.stats.type}</span>
          <span>键总数：{computed.stats.keys}</span>
          <span>最大深度：{computed.stats.depth}</span>
          <span>体积：{computed.stats.bytes} B</span>
        </div>
      )}
    </div>
  );
}
