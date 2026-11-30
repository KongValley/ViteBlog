export type TokenPreset = 'uuid' | 'urlsafe' | 'hex' | 'alnum' | 'password';

export interface TokenOptions {
  preset: TokenPreset;
  count: number;
  length: number;
  uppercase?: boolean;
  lowercase?: boolean;
  digits?: boolean;
  symbols?: boolean;
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?';
const HEX_CHARS = '0123456789abcdef';
const URLSAFE_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function randomInt(maxExclusive: number): number {
  const range = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  while (true) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < range) return buf[0] % maxExclusive;
  }
}

function randomFromCharset(charset: string, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += charset[randomInt(charset.length)];
  }
  return out;
}

function fallbackUuidV4(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateTokens(options: TokenOptions): string[] {
  const count = Math.max(1, Math.min(50, Math.round(options.count)));
  const length = Math.max(4, Math.min(128, Math.round(options.length)));

  if (options.preset === 'uuid') {
    return Array.from({ length: count }, () =>
      typeof globalThis.crypto.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : fallbackUuidV4(),
    );
  }

  if (options.preset === 'hex') {
    return Array.from({ length: count }, () =>
      randomFromCharset(HEX_CHARS, length),
    );
  }

  if (options.preset === 'urlsafe') {
    return Array.from({ length: count }, () =>
      randomFromCharset(URLSAFE_CHARS, length),
    );
  }

  if (options.preset === 'alnum') {
    return Array.from({ length: count }, () =>
      randomFromCharset(UPPER + LOWER + DIGITS, length),
    );
  }

  let charset = '';
  if (options.uppercase !== false) charset += UPPER;
  if (options.lowercase !== false) charset += LOWER;
  if (options.digits !== false) charset += DIGITS;
  if (options.symbols) charset += SYMBOLS;
  if (!charset) charset = LOWER + DIGITS;

  return Array.from({ length: count }, () =>
    randomFromCharset(charset, length),
  );
}

const ZH_SENTENCES = [
  '前端工程化的核心在于以清晰的边界和可靠的自动化流程降低长期维护成本。',
  '合理的组件拆分能够让状态流转更加可预测，同时减少不必要的重渲染开销。',
  '在设计响应式布局时，流式排版与自适应网格往往比硬编码断点更加稳健。',
  '保持语义化标签与足够的对比度，不仅有助于无障碍访问，也能改善整体阅读体验。',
  '静态站点配合按需加载与资源预取，可以在首屏体积与交互响应之间取得平衡。',
  '构建期生成的索引和元数据，让纯前端应用依然拥有完善的搜索与分享能力。',
  '良好的工具链应当安静地服务于内容创作，而不是成为日常开发中的额外负担。',
  '通过纯函数封装业务逻辑并配合单元测试，许多边界错误可以在上线前被及时拦截。',
];

const EN_SENTENCES = [
  'Modern web interfaces benefit from predictable state management and composable design tokens.',
  'Subtle micro-interactions clarify feedback without distracting readers from the main content.',
  'Static pre-rendering combined with progressive code splitting delivers fast initial loads.',
  'Accessible color contrast and keyboard navigation make developer tools comfortable for daily use.',
  'Clean typography relies on consistent vertical rhythm, balanced line length, and clear hierarchy.',
  'Local-first browser utilities respect privacy by keeping sensitive payloads off remote servers.',
  'Deterministic build pipelines turn plain markdown files into structured feeds and search indexes.',
  'Well-tested pure functions simplify refactoring when requirements evolve over time.',
];

export function generateLorem(options: {
  lang: 'zh' | 'en';
  unit: 'paragraphs' | 'sentences';
  count: number;
}): string {
  const count = Math.max(1, Math.min(20, Math.round(options.count)));
  const pool = options.lang === 'zh' ? ZH_SENTENCES : EN_SENTENCES;
  const separator = options.lang === 'zh' ? '' : ' ';

  if (options.unit === 'sentences') {
    const picked = Array.from(
      { length: count },
      (_, idx) => pool[idx % pool.length],
    );
    return picked.join(separator);
  }

  const paragraphs: string[] = [];
  for (let p = 0; p < count; p += 1) {
    const sentences: string[] = [];
    for (let s = 0; s < 3; s += 1) {
      sentences.push(pool[(p * 3 + s) % pool.length]);
    }
    paragraphs.push(sentences.join(separator));
  }
  return paragraphs.join('\n\n');
}
