export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
  a: number;
}

export interface OklchColor {
  l: number;
  c: number;
  h: number;
  a: number;
}

export interface WcagEvaluation {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clampUnit(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function parseAlpha(raw: string | undefined): number | null {
  if (raw === undefined) return 1;
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const n = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(n) ? clampUnit(n / 100) : null;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? clampUnit(n) : null;
}

function parseHue(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.endsWith('deg')) {
    const n = Number.parseFloat(trimmed.slice(0, -3));
    return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null;
  }
  if (trimmed.endsWith('turn')) {
    const n = Number.parseFloat(trimmed.slice(0, -4));
    return Number.isFinite(n) ? (((n * 360) % 360) + 360) % 360 : null;
  }
  if (trimmed.endsWith('rad')) {
    const n = Number.parseFloat(trimmed.slice(0, -3));
    return Number.isFinite(n)
      ? ((((n * 180) / Math.PI) % 360) + 360) % 360
      : null;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null;
}

function parsePercentOrNumber(raw: string, scale: number): number | null {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const n = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(n) ? (n / 100) * scale : null;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function hslToRgb(h: number, s: number, l: number): RgbaColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = clampUnit(s / 100);
  const lig = clampUnit(l / 100);
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
    a: 1,
  };
}

export function rgbToHsl(r: number, g: number, b: number, a = 1): HslColor {
  const rn = clampByte(r) / 255;
  const gn = clampByte(g) / 255;
  const bn = clampByte(b) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / delta + 2) * 60;
    else h = ((rn - gn) / delta + 4) * 60;
  }

  return {
    h: Math.round(h) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
    a: clampUnit(a),
  };
}

export function parseColor(input: string): RgbaColor | null {
  const raw = input.trim();
  if (!raw) return null;

  const hexCandidate = raw.startsWith('#') ? raw.slice(1) : raw;
  if (
    /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{4}$|^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{8}$/.test(
      hexCandidate,
    )
  ) {
    if (hexCandidate.length === 3 || hexCandidate.length === 4) {
      const r = Number.parseInt(hexCandidate[0] + hexCandidate[0], 16);
      const g = Number.parseInt(hexCandidate[1] + hexCandidate[1], 16);
      const b = Number.parseInt(hexCandidate[2] + hexCandidate[2], 16);
      const a =
        hexCandidate.length === 4
          ? Number.parseInt(hexCandidate[3] + hexCandidate[3], 16) / 255
          : 1;
      return { r, g, b, a };
    }
    const r = Number.parseInt(hexCandidate.slice(0, 2), 16);
    const g = Number.parseInt(hexCandidate.slice(2, 4), 16);
    const b = Number.parseInt(hexCandidate.slice(4, 6), 16);
    const a =
      hexCandidate.length === 8
        ? Number.parseInt(hexCandidate.slice(6, 8), 16) / 255
        : 1;
    return { r, g, b, a };
  }

  const rgbMatch = raw.match(/^rgba?\(\s*([^)]+)\s*\)$/i);
  if (rgbMatch) {
    const body = rgbMatch[1].trim();
    const slashParts = body.split('/');
    const channels = slashParts[0]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    if (channels.length === 4 && slashParts.length === 1) {
      const r = parsePercentOrNumber(channels[0], 255);
      const g = parsePercentOrNumber(channels[1], 255);
      const b = parsePercentOrNumber(channels[2], 255);
      const a = parseAlpha(channels[3]);
      if (r === null || g === null || b === null || a === null) return null;
      return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a };
    }
    if (channels.length === 3) {
      const r = parsePercentOrNumber(channels[0], 255);
      const g = parsePercentOrNumber(channels[1], 255);
      const b = parsePercentOrNumber(channels[2], 255);
      const a = parseAlpha(slashParts[1]);
      if (r === null || g === null || b === null || a === null) return null;
      return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a };
    }
    return null;
  }

  const hslMatch = raw.match(/^hsla?\(\s*([^)]+)\s*\)$/i);
  if (hslMatch) {
    const body = hslMatch[1].trim();
    const slashParts = body.split('/');
    const channels = slashParts[0]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    if (channels.length < 3) return null;
    const h = parseHue(channels[0]);
    const s = parsePercentOrNumber(channels[1], 100);
    const l = parsePercentOrNumber(channels[2], 100);
    const a =
      channels.length === 4 && slashParts.length === 1
        ? parseAlpha(channels[3])
        : parseAlpha(slashParts[1]);
    if (h === null || s === null || l === null || a === null) return null;
    return { ...hslToRgb(h, s, l), a };
  }

  return null;
}

export function rgbaToHex(c: RgbaColor, includeAlpha = false): string {
  const hex = [c.r, c.g, c.b]
    .map((v) => clampByte(v).toString(16).padStart(2, '0'))
    .join('');
  if (!includeAlpha && c.a >= 0.999) return `#${hex}`;
  const alphaHex = clampByte(c.a * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${hex}${alphaHex}`;
}

export function rgbaToRgbString(c: RgbaColor): string {
  const alpha = Number(c.a.toFixed(2));
  if (alpha >= 1) return `rgb(${c.r}, ${c.g}, ${c.b})`;
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

export function rgbaToHslString(c: RgbaColor): string {
  const hsl = rgbToHsl(c.r, c.g, c.b, c.a);
  const alpha = Number(hsl.a.toFixed(2));
  if (alpha >= 1) return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
  return `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alpha})`;
}

function srgbToLinear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function rgbaToOklch(c: RgbaColor): OklchColor {
  const r = srgbToLinear(c.r);
  const g = srgbToLinear(c.g);
  const b = srgbToLinear(c.b);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(A, B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Number((L * 100).toFixed(1)),
    c: Number(C.toFixed(3)),
    h: C < 0.0005 ? 0 : Number(H.toFixed(1)),
    a: Number(c.a.toFixed(2)),
  };
}

export function rgbaToOklchString(c: RgbaColor): string {
  const oklch = rgbaToOklch(c);
  if (oklch.a >= 1) return `oklch(${oklch.l}% ${oklch.c} ${oklch.h})`;
  return `oklch(${oklch.l}% ${oklch.c} ${oklch.h} / ${oklch.a})`;
}

export function relativeLuminance(c: Pick<RgbaColor, 'r' | 'g' | 'b'>): number {
  return (
    0.2126 * srgbToLinear(c.r) +
    0.7152 * srgbToLinear(c.g) +
    0.0722 * srgbToLinear(c.b)
  );
}

export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const a = clampUnit(fg.a);
  return {
    r: clampByte(fg.r * a + bg.r * (1 - a)),
    g: clampByte(fg.g * a + bg.g * (1 - a)),
    b: clampByte(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

export function contrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function evaluateWcag(fg: RgbaColor, bg: RgbaColor): WcagEvaluation {
  const ratio = Number(contrastRatio(fg, bg).toFixed(2));
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaaNormal: ratio >= 7,
    aaaLarge: ratio >= 4.5,
  };
}

const SCALE_TARGETS: { step: number; lightness: number }[] = [
  { step: 50, lightness: 97 },
  { step: 100, lightness: 93 },
  { step: 200, lightness: 86 },
  { step: 300, lightness: 75 },
  { step: 400, lightness: 63 },
  { step: 500, lightness: 50 },
  { step: 600, lightness: 41 },
  { step: 700, lightness: 33 },
  { step: 800, lightness: 25 },
  { step: 900, lightness: 18 },
  { step: 950, lightness: 11 },
];

export function generateColorScale(
  base: RgbaColor,
): { step: number; hex: string }[] {
  const hsl = rgbToHsl(base.r, base.g, base.b, 1);
  return SCALE_TARGETS.map(({ step, lightness }) => {
    const rgb = hslToRgb(hsl.h, hsl.s, lightness);
    return { step, hex: rgbaToHex(rgb, false) };
  });
}
