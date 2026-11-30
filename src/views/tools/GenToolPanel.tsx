import { useEffect, useState } from 'react';
import {
  generateLorem,
  generateTokens,
  type TokenPreset,
} from '../../tools/generators.ts';
import { CopyButton } from './ToolShared.tsx';

type GenSubTab = 'qr' | 'tokens' | 'lorem';

export default function GenToolPanel() {
  const [sub, setSub] = useState<GenSubTab>('qr');

  // QR Code
  const [qrText, setQrText] = useState(
    'https://github.com/KongValley/ViteBlog',
  );
  const [qrSize, setQrSize] = useState(220);
  const [qrLevel, setQrLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrDark, setQrDark] = useState('#141414');
  const [qrLight, setQrLight] = useState('#ffffff');
  const [qrSvg, setQrSvg] = useState('');
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);

  useEffect(() => {
    if (sub !== 'qr') return;
    const text = qrText.trim();
    if (!text) {
      setQrSvg('');
      setQrPngUrl('');
      setQrError(null);
      return;
    }

    let cancelled = false;
    import('qrcode')
      .then(async ({ default: QRCode }) => {
        const opts = {
          width: qrSize,
          margin: 2,
          errorCorrectionLevel: qrLevel,
          color: { dark: qrDark, light: qrLight },
        } as const;
        const [svg, png] = await Promise.all([
          QRCode.toString(text, { ...opts, type: 'svg' }),
          QRCode.toDataURL(text, opts),
        ]);
        if (cancelled) return;
        setQrSvg(svg);
        setQrPngUrl(png);
        setQrError(null);
      })
      .catch(() => {
        if (!cancelled) setQrError('二维码生成失败，请检查输入长度');
      });

    return () => {
      cancelled = true;
    };
  }, [qrDark, qrLevel, qrLight, qrSize, qrText, sub]);

  const downloadSvg = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'qrcode.svg';
    link.click();
    URL.revokeObjectURL(url);
  };

  // Tokens / UUID
  const [preset, setPreset] = useState<TokenPreset>('uuid');
  const [count, setCount] = useState(5);
  const [length, setLength] = useState(24);
  const [useSymbols, setUseSymbols] = useState(true);
  const [tokens, setTokens] = useState<{ id: string; value: string }[]>(() =>
    generateTokens({ preset: 'uuid', count: 5, length: 24 }).map(
      (value, seq) => ({ id: `init-${seq}-${value}`, value }),
    ),
  );

  const regenerateTokens = (
    nextPreset: TokenPreset = preset,
    nextCount: number = count,
    nextLength: number = length,
    nextSymbols: boolean = useSymbols,
  ) => {
    const batch = Date.now();
    setTokens(
      generateTokens({
        preset: nextPreset,
        count: nextCount,
        length: nextLength,
        symbols: nextSymbols,
      }).map((value, seq) => ({ id: `${batch}-${seq}-${value}`, value })),
    );
  };

  // Lorem
  const [loremLang, setLoremLang] = useState<'zh' | 'en'>('zh');
  const [loremUnit, setLoremUnit] = useState<'paragraphs' | 'sentences'>(
    'paragraphs',
  );
  const [loremCount, setLoremCount] = useState(2);
  const loremOutput = generateLorem({
    lang: loremLang,
    unit: loremUnit,
    count: loremCount,
  });

  return (
    <div className="tools-panel">
      <div className="tools-subtabs" role="tablist" aria-label="生成工具类型">
        {(
          [
            ['qr', 'QR 二维码生成'],
            ['tokens', 'UUID / 随机密钥'],
            ['lorem', '中英文占位文本'],
          ] as [GenSubTab, string][]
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

      {sub === 'qr' && (
        <div className="tools-stack">
          <div className="tools-pane">
            <label htmlFor="qr-text-input" className="tools-pane-label">
              文本或链接内容
            </label>
            <textarea
              id="qr-text-input"
              className="tools-textarea tools-textarea--xs tools-code"
              value={qrText}
              onChange={(e) => setQrText(e.target.value)}
              placeholder="输入网址、JSON 或任意文本…"
              spellCheck={false}
            />
          </div>

          <div className="tools-control-grid">
            <label className="tools-field">
              <span>尺寸 ({qrSize}px)</span>
              <input
                type="range"
                min={140}
                max={360}
                step={20}
                value={qrSize}
                onChange={(e) => setQrSize(Number(e.target.value))}
              />
            </label>
            <label className="tools-field">
              <span>容错等级</span>
              <select
                className="tools-select"
                value={qrLevel}
                onChange={(e) =>
                  setQrLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')
                }
              >
                <option value="L">L (7%)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </label>
            <label className="tools-field">
              <span>前景色</span>
              <input
                type="color"
                className="tools-color-native"
                value={qrDark}
                onChange={(e) => setQrDark(e.target.value)}
              />
            </label>
            <label className="tools-field">
              <span>背景色</span>
              <input
                type="color"
                className="tools-color-native"
                value={qrLight}
                onChange={(e) => setQrLight(e.target.value)}
              />
            </label>
          </div>

          {qrError && (
            <p className="tools-alert tools-alert--error">{qrError}</p>
          )}

          {qrPngUrl && (
            <div className="tools-qr-result">
              <img
                className="tools-qr-preview"
                src={qrPngUrl}
                alt="生成的二维码"
                width={qrSize}
                height={qrSize}
              />
              <div className="tools-pane-actions">
                <a className="tools-btn" href={qrPngUrl} download="qrcode.png">
                  下载 PNG
                </a>
                <button
                  type="button"
                  className="tools-btn"
                  onClick={downloadSvg}
                >
                  下载 SVG
                </button>
                <CopyButton text={qrSvg} label="复制 SVG 代码" />
              </div>
            </div>
          )}
        </div>
      )}

      {sub === 'tokens' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-btn-group">
              {(
                [
                  ['uuid', 'UUID v4'],
                  ['urlsafe', 'URL-Safe'],
                  ['hex', 'Hex 密钥'],
                  ['alnum', '字母数字'],
                  ['password', '强密码'],
                ] as [TokenPreset, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`tools-btn ${preset === id ? 'is-active' : ''}`}
                  onClick={() => {
                    setPreset(id);
                    regenerateTokens(id, count, length, useSymbols);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => regenerateTokens()}
              >
                重新生成
              </button>
              <CopyButton
                text={tokens.map((item) => item.value).join('\n')}
                label="复制全部"
              />
            </div>
          </div>

          <div className="tools-control-grid">
            <label className="tools-field">
              <span>生成数量 ({count})</span>
              <input
                type="range"
                min={1}
                max={20}
                value={count}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setCount(next);
                  regenerateTokens(preset, next, length, useSymbols);
                }}
              />
            </label>

            {preset !== 'uuid' && (
              <label className="tools-field">
                <span>长度 ({length})</span>
                <input
                  type="range"
                  min={8}
                  max={64}
                  value={length}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setLength(next);
                    regenerateTokens(preset, count, next, useSymbols);
                  }}
                />
              </label>
            )}

            {preset === 'password' && (
              <label className="tools-check">
                <input
                  type="checkbox"
                  checked={useSymbols}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setUseSymbols(next);
                    regenerateTokens(preset, count, length, next);
                  }}
                />
                <span>包含特殊符号</span>
              </label>
            )}
          </div>

          <div className="tools-token-list">
            {tokens.map((token) => (
              <div key={token.id} className="tools-token-row">
                <code className="tools-code">{token.value}</code>
                <CopyButton text={token.value} />
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'lorem' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-controls">
              <div className="tools-btn-group">
                <button
                  type="button"
                  className={`tools-btn ${loremLang === 'zh' ? 'is-active' : ''}`}
                  onClick={() => setLoremLang('zh')}
                >
                  中文研发文案
                </button>
                <button
                  type="button"
                  className={`tools-btn ${loremLang === 'en' ? 'is-active' : ''}`}
                  onClick={() => setLoremLang('en')}
                >
                  English
                </button>
              </div>
              <div className="tools-btn-group">
                <button
                  type="button"
                  className={`tools-btn ${loremUnit === 'paragraphs' ? 'is-active' : ''}`}
                  onClick={() => setLoremUnit('paragraphs')}
                >
                  按段落
                </button>
                <button
                  type="button"
                  className={`tools-btn ${loremUnit === 'sentences' ? 'is-active' : ''}`}
                  onClick={() => setLoremUnit('sentences')}
                >
                  按句子
                </button>
              </div>
            </div>

            <div className="tools-controls">
              <label className="tools-inline-field">
                <span>数量</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  className="tools-input tools-input--sm tools-code"
                  value={loremCount}
                  onChange={(e) =>
                    setLoremCount(
                      Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                    )
                  }
                />
              </label>
              <CopyButton text={loremOutput} />
            </div>
          </div>

          <textarea
            aria-label="占位文本生成结果"
            className="tools-textarea"
            value={loremOutput}
            readOnly
          />
        </div>
      )}
    </div>
  );
}
