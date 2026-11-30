export type CodecResult =
  | { ok: true; output: string }
  | { ok: false; error: string };

export interface UrlParamItem {
  id: string;
  key: string;
  value: string;
}

export interface ParsedUrlResult {
  ok: true;
  origin: string;
  pathname: string;
  hash: string;
  isQueryOnly: boolean;
  isRelative: boolean;
  params: UrlParamItem[];
}

export function encodeUrl(
  input: string,
  mode: 'component' | 'uri' = 'component',
): CodecResult {
  try {
    return {
      ok: true,
      output:
        mode === 'component' ? encodeURIComponent(input) : encodeURI(input),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'URL 编码失败',
    };
  }
}

export function decodeUrl(
  input: string,
  mode: 'component' | 'uri' = 'component',
): CodecResult {
  try {
    return {
      ok: true,
      output:
        mode === 'component' ? decodeURIComponent(input) : decodeURI(input),
    };
  } catch {
    return { ok: false, error: '包含无效的百分号转义序列（例如孤立的 %）' };
  }
}

export function parseUrlParts(
  raw: string,
): ParsedUrlResult | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: '请输入 URL 或查询字符串' };

  const queryOnly =
    !trimmed.includes('://') &&
    !trimmed.startsWith('/') &&
    (trimmed.startsWith('?') || trimmed.includes('='));

  try {
    if (queryOnly) {
      const search = trimmed.startsWith('?') ? trimmed.slice(1) : trimmed;
      const searchParams = new URLSearchParams(search);
      const params: UrlParamItem[] = [];
      let index = 0;
      for (const [key, value] of searchParams.entries()) {
        params.push({ id: `p-${index}`, key, value });
        index += 1;
      }
      return {
        ok: true,
        origin: '',
        pathname: '',
        hash: '',
        isQueryOnly: true,
        isRelative: false,
        params,
      };
    }

    const isRelative = trimmed.startsWith('/');
    const url = isRelative
      ? new URL(trimmed, 'https://example.invalid')
      : new URL(trimmed);
    const params: UrlParamItem[] = [];
    let index = 0;
    for (const [key, value] of url.searchParams.entries()) {
      params.push({ id: `p-${index}`, key, value });
      index += 1;
    }

    return {
      ok: true,
      origin: isRelative ? '' : url.origin,
      pathname: url.pathname,
      hash: url.hash,
      isQueryOnly: false,
      isRelative,
      params,
    };
  } catch {
    return { ok: false, error: 'URL 格式无效，请输入完整 URL 或 ?key=value' };
  }
}

export function buildUrlFromParts(
  parts: Pick<
    ParsedUrlResult,
    'origin' | 'pathname' | 'hash' | 'isQueryOnly' | 'isRelative'
  >,
  params: { key: string; value: string }[],
): string {
  const searchParams = new URLSearchParams();
  for (const item of params) {
    if (item.key === '' && item.value === '') continue;
    searchParams.append(item.key, item.value);
  }
  const query = searchParams.toString();
  const suffix = query ? `?${query}` : '';
  if (parts.isQueryOnly) return query ? `?${query}` : '';
  const path = parts.pathname || '/';
  return `${parts.origin}${path}${suffix}${parts.hash}`;
}

export function encodeBase64(input: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);
  if (!urlSafe) return base64;
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64(input: string, urlSafe = false): CodecResult {
  const cleaned = input.replace(/\s+/g, '');
  if (!cleaned) return { ok: true, output: '' };

  let normalized = cleaned;
  if (urlSafe || /[-_]/.test(cleaned)) {
    normalized = normalized.replace(/-/g, '+').replace(/_/g, '/');
  }
  const mod = normalized.length % 4;
  if (mod === 1) {
    return { ok: false, error: 'Base64 长度无效' };
  }
  if (mod > 0) {
    normalized = normalized.padEnd(normalized.length + (4 - mod), '=');
  }

  try {
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const output = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, output };
  } catch {
    return { ok: false, error: '无效的 Base64 或非 UTF-8 编码内容' };
  }
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const HTML_NAMED_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '©',
  reg: '®',
  trade: '™',
};

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function unescapeHtml(input: string): string {
  return input.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g,
    (full, entity: string) => {
      if (entity.startsWith('#x') || entity.startsWith('#X')) {
        const code = Number.parseInt(entity.slice(2), 16);
        return code >= 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : full;
      }
      if (entity.startsWith('#')) {
        const code = Number.parseInt(entity.slice(1), 10);
        return code >= 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : full;
      }
      return HTML_NAMED_MAP[entity.toLowerCase()] ?? full;
    },
  );
}

export function toUnicodeEscape(input: string, asciiOnly = true): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    if (asciiOnly && code < 0x80) {
      out += ch;
      continue;
    }
    if (code <= 0xffff) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      out += `\\u{${code.toString(16)}}`;
    }
  }
  return out;
}

export function fromUnicodeEscape(input: string): string {
  return input
    .replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (full, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : full;
    })
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
}

export interface JwtDecodeResult {
  ok: true;
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  headerJson: string;
  payloadJson: string;
  expired: boolean | null;
  expiresAt: string | null;
  issuedAt: string | null;
}

function formatClaimDate(value: unknown): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return new Date(value * 1000).toISOString();
}

export function decodeJwt(
  rawToken: string,
  nowMs: number = Date.now(),
): JwtDecodeResult | { ok: false; error: string } {
  const token = rawToken.trim().replace(/^Bearer\s+/i, '');
  if (!token) return { ok: false, error: '请输入 JWT Token' };

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'JWT 格式应为 header.payload.signature 三段' };
  }

  const headerDecoded = decodeBase64(parts[0], true);
  if (!headerDecoded.ok) {
    return { ok: false, error: `Header 解码失败: ${headerDecoded.error}` };
  }
  const payloadDecoded = decodeBase64(parts[1], true);
  if (!payloadDecoded.ok) {
    return { ok: false, error: `Payload 解码失败: ${payloadDecoded.error}` };
  }

  try {
    const header = JSON.parse(headerDecoded.output) as Record<string, unknown>;
    const payload = JSON.parse(payloadDecoded.output) as Record<
      string,
      unknown
    >;
    const exp =
      typeof payload.exp === 'number' && Number.isFinite(payload.exp)
        ? payload.exp
        : null;

    return {
      ok: true,
      header,
      payload,
      signature: parts[2],
      headerJson: JSON.stringify(header, null, 2),
      payloadJson: JSON.stringify(payload, null, 2),
      expired: exp === null ? null : exp * 1000 < nowMs,
      expiresAt: formatClaimDate(payload.exp),
      issuedAt: formatClaimDate(payload.iat),
    };
  } catch {
    return { ok: false, error: 'Header 或 Payload 不是合法的 JSON' };
  }
}

export type HashAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export interface HashDigestResult {
  hex: string;
  upperHex: string;
  base64: string;
}

export async function computeHash(
  algorithm: HashAlgorithm,
  text: string,
): Promise<HashDigestResult> {
  const data = new TextEncoder().encode(text);
  const buffer = await globalThis.crypto.subtle.digest(algorithm, data);
  const bytes = new Uint8Array(buffer);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return {
    hex,
    upperHex: hex.toUpperCase(),
    base64: btoa(binary),
  };
}
