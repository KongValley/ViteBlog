import { useMemo, useState } from 'react';
import {
  buildClampCss,
  buildFlexCss,
  buildGradientCss,
  buildShadowCss,
  convertCssUnits,
  type FlexConfig,
  formatGradientValue,
  formatShadowValue,
  type GradientConfig,
  type ShadowLayer,
} from '../../tools/css.ts';
import { CopyButton } from './ToolShared.tsx';

type CssSubTab = 'flex' | 'shadow' | 'gradient' | 'units';

const COMMON_PX_SCALE = [12, 14, 16, 18, 20, 24, 32, 48];

export default function CssToolPanel() {
  const [sub, setSub] = useState<CssSubTab>('flex');

  // Flexbox 状态
  const [flex, setFlex] = useState<FlexConfig>({
    direction: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    wrap: 'wrap',
    gap: 12,
  });
  const [flexCount, setFlexCount] = useState(4);
  const flexCss = useMemo(() => buildFlexCss(flex), [flex]);

  // Box Shadow 状态
  const [layers, setLayers] = useState<ShadowLayer[]>([
    {
      id: 's-1',
      inset: false,
      x: 0,
      y: 12,
      blur: 28,
      spread: -6,
      color: '#14161c',
      opacity: 0.22,
    },
  ]);
  const [activeLayerId, setActiveLayerId] = useState('s-1');
  const activeLayer =
    layers.find((layer) => layer.id === activeLayerId) ?? layers[0];
  const shadowValue = useMemo(() => formatShadowValue(layers), [layers]);
  const shadowCss = useMemo(() => buildShadowCss(layers), [layers]);

  const updateActiveLayer = (patch: Partial<ShadowLayer>) => {
    if (!activeLayer) return;
    setLayers((prev) =>
      prev.map((layer) =>
        layer.id === activeLayer.id ? { ...layer, ...patch } : layer,
      ),
    );
  };

  // Gradient 状态
  const [gradient, setGradient] = useState<GradientConfig>({
    type: 'linear',
    angle: 135,
    stops: [
      { id: 'g-1', color: '#2f6bff', position: 0 },
      { id: 'g-2', color: '#d82800', position: 100 },
    ],
  });
  const gradientValue = useMemo(
    () => formatGradientValue(gradient),
    [gradient],
  );
  const gradientCss = useMemo(() => buildGradientCss(gradient), [gradient]);

  // Units & Clamp 状态
  const [pxInput, setPxInput] = useState(16);
  const [rootFontSize, setRootFontSize] = useState(16);
  const [viewportWidth, setViewportWidth] = useState(1440);
  const unitsResult = useMemo(
    () => convertCssUnits(pxInput, rootFontSize, viewportWidth),
    [pxInput, rootFontSize, viewportWidth],
  );

  const [minPx, setMinPx] = useState(16);
  const [maxPx, setMaxPx] = useState(32);
  const [minVw, setMinVw] = useState(375);
  const [maxVw, setMaxVw] = useState(1280);
  const [testVw, setTestVw] = useState(768);
  const clampResult = useMemo(
    () => buildClampCss(minPx, maxPx, minVw, maxVw, rootFontSize, testVw),
    [maxPx, maxVw, minPx, minVw, rootFontSize, testVw],
  );

  return (
    <div className="tools-panel">
      <div className="tools-subtabs" role="tablist" aria-label="CSS 生成器类型">
        {(
          [
            ['flex', 'Flexbox 沙盒'],
            ['shadow', 'Box Shadow 阴影'],
            ['gradient', '渐变生成器'],
            ['units', '单位换算 & Clamp()'],
          ] as [CssSubTab, string][]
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

      {sub === 'flex' && (
        <div className="tools-stack">
          <div className="tools-control-grid">
            <label className="tools-field">
              <span>flex-direction</span>
              <select
                className="tools-select"
                value={flex.direction}
                onChange={(e) =>
                  setFlex({
                    ...flex,
                    direction: e.target.value as FlexConfig['direction'],
                  })
                }
              >
                <option value="row">row</option>
                <option value="row-reverse">row-reverse</option>
                <option value="column">column</option>
                <option value="column-reverse">column-reverse</option>
              </select>
            </label>

            <label className="tools-field">
              <span>justify-content</span>
              <select
                className="tools-select"
                value={flex.justifyContent}
                onChange={(e) =>
                  setFlex({
                    ...flex,
                    justifyContent: e.target
                      .value as FlexConfig['justifyContent'],
                  })
                }
              >
                <option value="flex-start">flex-start</option>
                <option value="center">center</option>
                <option value="flex-end">flex-end</option>
                <option value="space-between">space-between</option>
                <option value="space-around">space-around</option>
                <option value="space-evenly">space-evenly</option>
              </select>
            </label>

            <label className="tools-field">
              <span>align-items</span>
              <select
                className="tools-select"
                value={flex.alignItems}
                onChange={(e) =>
                  setFlex({
                    ...flex,
                    alignItems: e.target.value as FlexConfig['alignItems'],
                  })
                }
              >
                <option value="stretch">stretch</option>
                <option value="flex-start">flex-start</option>
                <option value="center">center</option>
                <option value="flex-end">flex-end</option>
                <option value="baseline">baseline</option>
              </select>
            </label>

            <label className="tools-field">
              <span>flex-wrap</span>
              <select
                className="tools-select"
                value={flex.wrap}
                onChange={(e) =>
                  setFlex({
                    ...flex,
                    wrap: e.target.value as FlexConfig['wrap'],
                  })
                }
              >
                <option value="nowrap">nowrap</option>
                <option value="wrap">wrap</option>
                <option value="wrap-reverse">wrap-reverse</option>
              </select>
            </label>

            <label className="tools-field">
              <span>gap ({flex.gap}px)</span>
              <input
                type="range"
                min={0}
                max={48}
                value={flex.gap}
                onChange={(e) =>
                  setFlex({ ...flex, gap: Number(e.target.value) })
                }
              />
            </label>

            <div className="tools-field">
              <span>子项数量 ({flexCount})</span>
              <div className="tools-btn-group">
                <button
                  type="button"
                  className="tools-btn"
                  onClick={() => setFlexCount((n) => Math.max(1, n - 1))}
                >
                  -1
                </button>
                <button
                  type="button"
                  className="tools-btn"
                  onClick={() => setFlexCount((n) => Math.min(8, n + 1))}
                >
                  +1
                </button>
              </div>
            </div>
          </div>

          <div
            className="tools-flex-stage"
            style={{
              display: 'flex',
              flexDirection: flex.direction,
              justifyContent: flex.justifyContent,
              alignItems: flex.alignItems,
              flexWrap: flex.wrap,
              gap: `${flex.gap}px`,
            }}
          >
            {Array.from({ length: flexCount }, (_, idx) => {
              const id = idx + 1;
              return (
                <div
                  key={`flex-item-${id}`}
                  className="tools-flex-box"
                  style={{ minHeight: id % 2 === 0 ? '68px' : '48px' }}
                >
                  Item {id}
                </div>
              );
            })}
          </div>

          <div className="tools-pane">
            <div className="tools-pane-head">
              <span className="tools-pane-label">生成的 CSS</span>
              <CopyButton text={flexCss} />
            </div>
            <pre className="tools-pre tools-code">{flexCss}</pre>
          </div>
        </div>
      )}

      {sub === 'shadow' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-btn-group">
              {layers.map((layer, idx) => (
                <button
                  key={layer.id}
                  type="button"
                  className={`tools-btn ${layer.id === activeLayer?.id ? 'is-active' : ''}`}
                  onClick={() => setActiveLayerId(layer.id)}
                >
                  阴影层 {idx + 1}
                </button>
              ))}
              {layers.length < 4 && (
                <button
                  type="button"
                  className="tools-btn"
                  onClick={() => {
                    const id = `s-${Date.now()}`;
                    setLayers((prev) => [
                      ...prev,
                      {
                        id,
                        inset: false,
                        x: 0,
                        y: 4,
                        blur: 10,
                        spread: 0,
                        color: '#000000',
                        opacity: 0.14,
                      },
                    ]);
                    setActiveLayerId(id);
                  }}
                >
                  + 新增层
                </button>
              )}
              {layers.length > 1 && activeLayer && (
                <button
                  type="button"
                  className="tools-btn"
                  onClick={() => {
                    const next = layers.filter((l) => l.id !== activeLayer.id);
                    setLayers(next);
                    setActiveLayerId(next[0].id);
                  }}
                >
                  删除当前层
                </button>
              )}
            </div>

            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  const id = `s-${Date.now()}`;
                  setLayers([
                    {
                      id,
                      inset: false,
                      x: 6,
                      y: 6,
                      blur: 0,
                      spread: 0,
                      color: '#141414',
                      opacity: 1,
                    },
                  ]);
                  setActiveLayerId(id);
                }}
              >
                硬阴影预设
              </button>
            </div>
          </div>

          {activeLayer && (
            <div className="tools-control-grid">
              <label className="tools-field">
                <span>水平偏移 X ({activeLayer.x}px)</span>
                <input
                  type="range"
                  min={-48}
                  max={48}
                  value={activeLayer.x}
                  onChange={(e) =>
                    updateActiveLayer({ x: Number(e.target.value) })
                  }
                />
              </label>
              <label className="tools-field">
                <span>垂直偏移 Y ({activeLayer.y}px)</span>
                <input
                  type="range"
                  min={-48}
                  max={48}
                  value={activeLayer.y}
                  onChange={(e) =>
                    updateActiveLayer({ y: Number(e.target.value) })
                  }
                />
              </label>
              <label className="tools-field">
                <span>模糊半径 Blur ({activeLayer.blur}px)</span>
                <input
                  type="range"
                  min={0}
                  max={80}
                  value={activeLayer.blur}
                  onChange={(e) =>
                    updateActiveLayer({ blur: Number(e.target.value) })
                  }
                />
              </label>
              <label className="tools-field">
                <span>扩展半径 Spread ({activeLayer.spread}px)</span>
                <input
                  type="range"
                  min={-32}
                  max={32}
                  value={activeLayer.spread}
                  onChange={(e) =>
                    updateActiveLayer({ spread: Number(e.target.value) })
                  }
                />
              </label>
              <label className="tools-field">
                <span>不透明度 ({activeLayer.opacity})</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={activeLayer.opacity}
                  onChange={(e) =>
                    updateActiveLayer({ opacity: Number(e.target.value) })
                  }
                />
              </label>
              <div className="tools-field">
                <span>颜色与内阴影</span>
                <div className="tools-wcag-pair">
                  <input
                    type="color"
                    className="tools-color-native"
                    aria-label="阴影颜色"
                    value={activeLayer.color}
                    onChange={(e) =>
                      updateActiveLayer({ color: e.target.value })
                    }
                  />
                  <label className="tools-check">
                    <input
                      type="checkbox"
                      checked={activeLayer.inset}
                      onChange={(e) =>
                        updateActiveLayer({ inset: e.target.checked })
                      }
                    />
                    <span>inset</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="tools-shadow-stage">
            <div
              className="tools-shadow-box"
              style={{ boxShadow: shadowValue }}
            >
              Box Shadow 实时预览
            </div>
          </div>

          <div className="tools-pane">
            <div className="tools-pane-head">
              <span className="tools-pane-label">生成的 CSS</span>
              <CopyButton text={shadowCss} />
            </div>
            <pre className="tools-pre tools-code">{shadowCss}</pre>
          </div>
        </div>
      )}

      {sub === 'gradient' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-btn-group">
              <button
                type="button"
                className={`tools-btn ${gradient.type === 'linear' ? 'is-active' : ''}`}
                onClick={() => setGradient({ ...gradient, type: 'linear' })}
              >
                线性渐变 Linear
              </button>
              <button
                type="button"
                className={`tools-btn ${gradient.type === 'radial' ? 'is-active' : ''}`}
                onClick={() => setGradient({ ...gradient, type: 'radial' })}
              >
                径向渐变 Radial
              </button>
            </div>

            {gradient.type === 'linear' && (
              <label className="tools-inline-field">
                <span>角度 {gradient.angle}°</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={gradient.angle}
                  onChange={(e) =>
                    setGradient({
                      ...gradient,
                      angle: Number(e.target.value),
                    })
                  }
                />
              </label>
            )}
          </div>

          <div
            className="tools-gradient-stage"
            style={{ background: gradientValue }}
          />

          <div className="tools-param-list">
            {gradient.stops.map((stop) => (
              <div key={stop.id} className="tools-gradient-stop">
                <input
                  type="color"
                  className="tools-color-native"
                  aria-label="色标颜色"
                  value={stop.color}
                  onChange={(e) =>
                    setGradient({
                      ...gradient,
                      stops: gradient.stops.map((s) =>
                        s.id === stop.id ? { ...s, color: e.target.value } : s,
                      ),
                    })
                  }
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  aria-label="色标位置"
                  value={stop.position}
                  onChange={(e) =>
                    setGradient({
                      ...gradient,
                      stops: gradient.stops.map((s) =>
                        s.id === stop.id
                          ? { ...s, position: Number(e.target.value) }
                          : s,
                      ),
                    })
                  }
                />
                <code className="tools-code">{stop.position}%</code>
                {gradient.stops.length > 2 && (
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() =>
                      setGradient({
                        ...gradient,
                        stops: gradient.stops.filter((s) => s.id !== stop.id),
                      })
                    }
                  >
                    删除
                  </button>
                )}
              </div>
            ))}
            {gradient.stops.length < 5 && (
              <button
                type="button"
                className="tools-btn"
                onClick={() =>
                  setGradient({
                    ...gradient,
                    stops: [
                      ...gradient.stops,
                      {
                        id: `g-${Date.now()}`,
                        color: '#f8b800',
                        position: 50,
                      },
                    ],
                  })
                }
              >
                + 添加色标
              </button>
            )}
          </div>

          <div className="tools-pane">
            <div className="tools-pane-head">
              <span className="tools-pane-label">生成的 CSS</span>
              <CopyButton text={gradientCss} />
            </div>
            <pre className="tools-pre tools-code">{gradientCss}</pre>
          </div>
        </div>
      )}

      {sub === 'units' && (
        <div className="tools-stack">
          <section className="tools-card">
            <h3 className="tools-card-title">PX / REM / VW 换算</h3>
            <div className="tools-control-grid">
              <label className="tools-field">
                <span>目标像素 (px)</span>
                <input
                  type="number"
                  className="tools-input tools-code"
                  value={pxInput}
                  onChange={(e) => setPxInput(Number(e.target.value) || 0)}
                />
              </label>
              <label className="tools-field">
                <span>根字号 root font-size (px)</span>
                <input
                  type="number"
                  min={1}
                  className="tools-input tools-code"
                  value={rootFontSize}
                  onChange={(e) =>
                    setRootFontSize(Math.max(1, Number(e.target.value) || 16))
                  }
                />
              </label>
              <label className="tools-field">
                <span>设计稿视口宽度 (px)</span>
                <input
                  type="number"
                  min={1}
                  className="tools-input tools-code"
                  value={viewportWidth}
                  onChange={(e) =>
                    setViewportWidth(
                      Math.max(1, Number(e.target.value) || 1440),
                    )
                  }
                />
              </label>
            </div>

            <div className="tools-format-grid">
              {(
                [
                  ['REM', unitsResult.rem],
                  ['EM', unitsResult.em],
                  ['VW', unitsResult.vw],
                  ['PT', unitsResult.pt],
                ] as [string, string][]
              ).map(([label, val]) => (
                <div key={label} className="tools-format-card">
                  <span className="tools-format-name">{label}</span>
                  <code className="tools-format-val tools-code">{val}</code>
                  <CopyButton text={val} />
                </div>
              ))}
            </div>

            <div className="tools-quick-chips">
              {COMMON_PX_SCALE.map((px) => (
                <button
                  key={px}
                  type="button"
                  className="tools-btn"
                  onClick={() => setPxInput(px)}
                >
                  {px}px →{' '}
                  {convertCssUnits(px, rootFontSize, viewportWidth).rem}
                </button>
              ))}
            </div>
          </section>

          <section className="tools-card">
            <div className="tools-card-head">
              <h3 className="tools-card-title">CSS clamp() 流式响应式计算器</h3>
              {clampResult.ok && <CopyButton text={clampResult.css} />}
            </div>

            <div className="tools-control-grid">
              <label className="tools-field">
                <span>最小尺寸 min (px)</span>
                <input
                  type="number"
                  className="tools-input tools-code"
                  value={minPx}
                  onChange={(e) => setMinPx(Number(e.target.value) || 0)}
                />
              </label>
              <label className="tools-field">
                <span>最大尺寸 max (px)</span>
                <input
                  type="number"
                  className="tools-input tools-code"
                  value={maxPx}
                  onChange={(e) => setMaxPx(Number(e.target.value) || 0)}
                />
              </label>
              <label className="tools-field">
                <span>最小视口 minVw (px)</span>
                <input
                  type="number"
                  className="tools-input tools-code"
                  value={minVw}
                  onChange={(e) => setMinVw(Number(e.target.value) || 0)}
                />
              </label>
              <label className="tools-field">
                <span>最大视口 maxVw (px)</span>
                <input
                  type="number"
                  className="tools-input tools-code"
                  value={maxVw}
                  onChange={(e) => setMaxVw(Number(e.target.value) || 0)}
                />
              </label>
            </div>

            {!clampResult.ok ? (
              <p className="tools-alert tools-alert--error">
                {clampResult.error}
              </p>
            ) : (
              <>
                <div className="tools-output-line">
                  <code className="tools-code">{clampResult.css}</code>
                </div>
                <label className="tools-field">
                  <span>
                    模拟视口宽度：{testVw}px → 当前实际计算值{' '}
                    <strong>{clampResult.samplePx}px</strong>
                  </span>
                  <input
                    type="range"
                    min={320}
                    max={1920}
                    value={testVw}
                    onChange={(e) => setTestVw(Number(e.target.value))}
                  />
                </label>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
