import { useMemo, useState } from 'react';
import {
  evaluateWcag,
  generateColorScale,
  parseColor,
  rgbaToHex,
  rgbaToHslString,
  rgbaToOklchString,
  rgbaToRgbString,
} from '../../tools/color.ts';
import { CopyButton, copyToClipboard } from './ToolShared.tsx';

const PRESET_COLORS = [
  '#d82800',
  '#2f6bff',
  '#0f7a35',
  '#f8b800',
  '#6844fc',
  '#1a1c2c',
  '#fdf6e3',
  '#e11d48',
];

export default function ColorToolPanel() {
  const [rawColor, setRawColor] = useState('#2f6bff');
  const [fgRaw, setFgRaw] = useState('#141414');
  const [bgRaw, setBgRaw] = useState('#fdf6e3');
  const [copiedStep, setCopiedStep] = useState<number | null>(null);

  const parsed = useMemo(
    () => parseColor(rawColor) ?? { r: 47, g: 107, b: 255, a: 1 },
    [rawColor],
  );
  const isValid = useMemo(() => parseColor(rawColor) !== null, [rawColor]);

  const formats = useMemo(() => {
    const hex = rgbaToHex(parsed, false);
    const hexAlpha = rgbaToHex(parsed, true);
    const rgb = rgbaToRgbString(parsed);
    const hsl = rgbaToHslString(parsed);
    const oklch = rgbaToOklchString(parsed);
    return [
      { label: 'HEX', value: hex },
      ...(parsed.a < 0.999 ? [{ label: 'HEX8', value: hexAlpha }] : []),
      { label: 'RGB', value: rgb },
      { label: 'HSL', value: hsl },
      { label: 'OKLCH', value: oklch },
    ];
  }, [parsed]);

  const scale = useMemo(() => generateColorScale(parsed), [parsed]);

  const fgColor = useMemo(
    () => parseColor(fgRaw) ?? { r: 20, g: 20, b: 20, a: 1 },
    [fgRaw],
  );
  const bgColor = useMemo(
    () => parseColor(bgRaw) ?? { r: 253, g: 246, b: 227, a: 1 },
    [bgRaw],
  );
  const wcag = useMemo(
    () => evaluateWcag(fgColor, bgColor),
    [bgColor, fgColor],
  );

  const pickerHex = rgbaToHex({ ...parsed, a: 1 }, false).slice(0, 7);

  return (
    <div className="tools-panel tools-stack">
      <section className="tools-card">
        <div className="tools-color-top">
          <div className="tools-color-picker-wrap">
            <input
              type="color"
              className="tools-color-native"
              aria-label="选择颜色"
              value={pickerHex}
              onChange={(e) => setRawColor(e.target.value)}
            />
            <div
              className="tools-color-swatch-lg"
              style={{ backgroundColor: rgbaToRgbString(parsed) }}
              aria-hidden="true"
            />
          </div>

          <div className="tools-color-input-col">
            <label htmlFor="color-text-input" className="tools-pane-label">
              颜色值（支持 HEX / RGB / RGBA / HSL）
            </label>
            <input
              id="color-text-input"
              type="text"
              className="tools-input tools-code"
              value={rawColor}
              onChange={(e) => setRawColor(e.target.value)}
              placeholder="#2f6bff 或 rgb(47, 107, 255) 或 hsl(223, 100%, 59%)"
              spellCheck={false}
            />
            {!isValid && (
              <span className="tools-inline-error">
                未能解析当前输入，以下沿用上次有效颜色
              </span>
            )}
            <div className="tools-swatch-presets">
              {PRESET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className="tools-preset-dot"
                  style={{ backgroundColor: hex }}
                  title={hex}
                  aria-label={`选择预设颜色 ${hex}`}
                  onClick={() => setRawColor(hex)}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="tools-format-grid">
          {formats.map((item) => (
            <div key={item.label} className="tools-format-card">
              <span className="tools-format-name">{item.label}</span>
              <code className="tools-format-val tools-code">{item.value}</code>
              <CopyButton text={item.value} />
            </div>
          ))}
        </div>
      </section>

      <section className="tools-card">
        <div className="tools-card-head">
          <h3 className="tools-card-title">色阶调色板（50 – 950，点击复制）</h3>
        </div>
        <div className="tools-scale-grid">
          {scale.map((item) => (
            <button
              key={item.step}
              type="button"
              className="tools-scale-chip"
              onClick={async () => {
                if (await copyToClipboard(item.hex)) {
                  setCopiedStep(item.step);
                  window.setTimeout(() => setCopiedStep(null), 1200);
                }
              }}
            >
              <span
                className="tools-scale-swatch"
                style={{ backgroundColor: item.hex }}
              />
              <span className="tools-scale-step">{item.step}</span>
              <code className="tools-scale-hex tools-code">
                {copiedStep === item.step ? '已复制' : item.hex}
              </code>
            </button>
          ))}
        </div>
      </section>

      <section className="tools-card">
        <div className="tools-card-head">
          <h3 className="tools-card-title">WCAG 2.1 对比度检测</h3>
          <button
            type="button"
            className="tools-btn"
            onClick={() => {
              setFgRaw(bgRaw);
              setBgRaw(fgRaw);
            }}
          >
            交换前 / 背景
          </button>
        </div>

        <div className="tools-wcag-inputs">
          <label className="tools-wcag-field">
            <span>前景色（文字）</span>
            <div className="tools-wcag-pair">
              <input
                type="color"
                className="tools-color-native"
                aria-label="前景色选择器"
                value={rgbaToHex({ ...fgColor, a: 1 }, false).slice(0, 7)}
                onChange={(e) => setFgRaw(e.target.value)}
              />
              <input
                type="text"
                className="tools-input tools-code"
                value={fgRaw}
                onChange={(e) => setFgRaw(e.target.value)}
                spellCheck={false}
              />
            </div>
          </label>

          <label className="tools-wcag-field">
            <span>背景色</span>
            <div className="tools-wcag-pair">
              <input
                type="color"
                className="tools-color-native"
                aria-label="背景色选择器"
                value={rgbaToHex({ ...bgColor, a: 1 }, false).slice(0, 7)}
                onChange={(e) => setBgRaw(e.target.value)}
              />
              <input
                type="text"
                className="tools-input tools-code"
                value={bgRaw}
                onChange={(e) => setBgRaw(e.target.value)}
                spellCheck={false}
              />
            </div>
          </label>
        </div>

        <div
          className="tools-wcag-preview"
          style={{
            color: rgbaToRgbString(fgColor),
            backgroundColor: rgbaToRgbString(bgColor),
          }}
        >
          <p className="tools-wcag-sample-lg">
            大号粗体标题示例 24px Bold — ViteBlog
          </p>
          <p className="tools-wcag-sample-sm">
            正文阅读示例 16px
            Regular：清晰的对比度能显著提升暗光与强光下的可读性。
          </p>
        </div>

        <div className="tools-stats-bar">
          <strong>对比度：{wcag.ratio} : 1</strong>
          <span
            className={`tools-badge ${wcag.aaNormal ? 'is-pass' : 'is-fail'}`}
          >
            AA 正文 (≥4.5) {wcag.aaNormal ? '✓' : '✗'}
          </span>
          <span
            className={`tools-badge ${wcag.aaLarge ? 'is-pass' : 'is-fail'}`}
          >
            AA 大字 (≥3.0) {wcag.aaLarge ? '✓' : '✗'}
          </span>
          <span
            className={`tools-badge ${wcag.aaaNormal ? 'is-pass' : 'is-fail'}`}
          >
            AAA 正文 (≥7.0) {wcag.aaaNormal ? '✓' : '✗'}
          </span>
          <span
            className={`tools-badge ${wcag.aaaLarge ? 'is-pass' : 'is-fail'}`}
          >
            AAA 大字 (≥4.5) {wcag.aaaLarge ? '✓' : '✗'}
          </span>
        </div>
      </section>
    </div>
  );
}
