export interface FlexConfig {
  direction: 'row' | 'row-reverse' | 'column' | 'column-reverse';
  justifyContent:
    | 'flex-start'
    | 'center'
    | 'flex-end'
    | 'space-between'
    | 'space-around'
    | 'space-evenly';
  alignItems: 'stretch' | 'flex-start' | 'center' | 'flex-end' | 'baseline';
  wrap: 'nowrap' | 'wrap' | 'wrap-reverse';
  gap: number;
}

export interface ShadowLayer {
  id: string;
  inset: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
}

export interface GradientStop {
  id: string;
  color: string;
  position: number;
}

export interface GradientConfig {
  type: 'linear' | 'radial';
  angle: number;
  stops: GradientStop[];
}

export interface ClampResult {
  ok: true;
  css: string;
  slopeVw: number;
  interceptRem: number;
  minRem: number;
  maxRem: number;
  samplePx: number;
}

function hexToRgbaTuple(hex: string, opacity: number): string {
  const cleaned = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `rgba(0, 0, 0, ${Number(opacity.toFixed(2))})`;
  }
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Number(opacity.toFixed(2))})`;
}

export function buildFlexCss(config: FlexConfig): string {
  const lines = ['display: flex;'];
  if (config.direction !== 'row') {
    lines.push(`flex-direction: ${config.direction};`);
  }
  if (config.wrap !== 'nowrap') {
    lines.push(`flex-wrap: ${config.wrap};`);
  }
  if (config.justifyContent !== 'flex-start') {
    lines.push(`justify-content: ${config.justifyContent};`);
  }
  if (config.alignItems !== 'stretch') {
    lines.push(`align-items: ${config.alignItems};`);
  }
  if (config.gap > 0) {
    lines.push(`gap: ${config.gap}px;`);
  }
  return `.flex-box {\n${lines.map((line) => `  ${line}`).join('\n')}\n}`;
}

export function formatShadowValue(layers: ShadowLayer[]): string {
  if (layers.length === 0) return 'none';
  return layers
    .map((layer) => {
      const parts = [
        layer.inset ? 'inset' : '',
        `${layer.x}px`,
        `${layer.y}px`,
        `${layer.blur}px`,
        `${layer.spread}px`,
        hexToRgbaTuple(layer.color, layer.opacity),
      ].filter(Boolean);
      return parts.join(' ');
    })
    .join(',\n    ');
}

export function buildShadowCss(layers: ShadowLayer[]): string {
  const value = formatShadowValue(layers);
  return `.card {\n  box-shadow: ${value};\n}`;
}

export function formatGradientValue(config: GradientConfig): string {
  const sorted = [...config.stops].sort((a, b) => a.position - b.position);
  const stops = sorted
    .map((stop) => `${stop.color} ${stop.position}%`)
    .join(', ');
  if (config.type === 'radial') {
    return `radial-gradient(circle, ${stops})`;
  }
  return `linear-gradient(${config.angle}deg, ${stops})`;
}

export function buildGradientCss(config: GradientConfig): string {
  return `.gradient-box {\n  background: ${formatGradientValue(config)};\n}`;
}

export function convertCssUnits(
  px: number,
  rootSize: number,
  viewportWidth: number,
): { rem: string; em: string; vw: string; pt: string } {
  const safeRoot = rootSize > 0 ? rootSize : 16;
  const safeVw = viewportWidth > 0 ? viewportWidth : 1440;
  const fmt = (n: number) => `${Number(n.toFixed(4))}`;
  return {
    rem: `${fmt(px / safeRoot)}rem`,
    em: `${fmt(px / safeRoot)}em`,
    vw: `${fmt((px / safeVw) * 100)}vw`,
    pt: `${fmt(px * 0.75)}pt`,
  };
}

export function buildClampCss(
  minPx: number,
  maxPx: number,
  minVw: number,
  maxVw: number,
  rootSize = 16,
  testVw = 1024,
): ClampResult | { ok: false; error: string } {
  if (rootSize <= 0) return { ok: false, error: '根字号必须大于 0' };
  if (maxVw <= minVw) {
    return { ok: false, error: '最大视口宽度必须大于最小视口宽度' };
  }

  const minRem = Number((minPx / rootSize).toFixed(4));
  const maxRem = Number((maxPx / rootSize).toFixed(4));
  const slope = (maxPx - minPx) / (maxVw - minVw);
  const slopeVw = Number((slope * 100).toFixed(4));
  const interceptPx = minPx - slope * minVw;
  const interceptRem = Number((interceptPx / rootSize).toFixed(4));

  const preferred =
    Math.abs(interceptRem) < 0.0001
      ? `${slopeVw}vw`
      : interceptRem >= 0
        ? `${interceptRem}rem + ${slopeVw}vw`
        : `${interceptRem}rem + ${slopeVw}vw`.replace('+ -', '- ');

  const rawAtTest = slope * testVw + interceptPx;
  const lowerBound = Math.min(minPx, maxPx);
  const upperBound = Math.max(minPx, maxPx);
  const samplePx = Number(
    Math.max(lowerBound, Math.min(upperBound, rawAtTest)).toFixed(2),
  );

  const lowRem = Math.min(minRem, maxRem);
  const highRem = Math.max(minRem, maxRem);

  return {
    ok: true,
    css: `clamp(${lowRem}rem, ${preferred}, ${highRem}rem)`,
    slopeVw,
    interceptRem,
    minRem: lowRem,
    maxRem: highRem,
    samplePx,
  };
}
