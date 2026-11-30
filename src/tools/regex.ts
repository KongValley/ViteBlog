export interface RegexMatch {
  index: number;
  end: number;
  text: string;
  groups: string[];
  namedGroups: Record<string, string>;
}

export type HighlightSegment =
  | { text: string; hit: false; key: string }
  | { text: string; hit: true; matchIndex: number; key: string };

export type RegexRunResult =
  | {
      ok: true;
      matches: RegexMatch[];
      segments: HighlightSegment[];
      truncated: boolean;
    }
  | { ok: false; error: string };

export type RegexReplaceResult =
  | { ok: true; output: string }
  | { ok: false; error: string };

export interface RegexPreset {
  id: string;
  label: string;
  pattern: string;
  flags: string;
  sample: string;
}

export const REGEX_PRESETS: RegexPreset[] = [
  {
    id: 'email',
    label: 'Email 邮箱',
    pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+',
    flags: 'g',
    sample: '联系 dev@viteblog.dev 或 admin.test+1@sub.example.com 获取支持。',
  },
  {
    id: 'cn-phone',
    label: '中国大陆手机号',
    pattern: '(?<!\\d)1[3-9]\\d{9}(?!\\d)',
    flags: 'g',
    sample: '常用手机：13800138000，备用：19912345678，无效：12345678901。',
  },
  {
    id: 'url',
    label: 'HTTP(S) 链接',
    pattern: "https?:\\/\\/[\\w\\-._~:/?#\\[\\]@!$&'()*+,;=%]+",
    flags: 'gi',
    sample:
      '文档：https://vitejs.dev/guide/ 与 http://localhost:5173/tools?tab=regex',
  },
  {
    id: 'hex-color',
    label: 'HEX 颜色值',
    pattern: '#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b',
    flags: 'g',
    sample: '主色 #d82800，表面 #fdf6e3，半透明 #1a1c2c80，短写 #fff。',
  },
  {
    id: 'semver',
    label: 'SemVer 版本号',
    pattern:
      'v?(?<major>0|[1-9]\\d*)\\.(?<minor>0|[1-9]\\d*)\\.(?<patch>0|[1-9]\\d*)(?:-(?<pre>[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?',
    flags: 'g',
    sample: 'react 19.3.0 / vite v8.3.0-beta.1 / node 24.0.0',
  },
  {
    id: 'ipv4',
    label: 'IPv4 地址',
    pattern:
      '\\b(?:(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\b',
    flags: 'g',
    sample: '本机 127.0.0.1，网关 192.168.1.1，非法 999.10.0.1。',
  },
  {
    id: 'iso-date',
    label: 'ISO 日期 YYYY-MM-DD',
    pattern:
      '(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])',
    flags: 'g',
    sample: '发布日：2026-09-18，更新日：2026-11-30，无效：2026-13-40。',
  },
  {
    id: 'cjk',
    label: '连续中文字符',
    pattern: '[\\u4e00-\\u9fff]+',
    flags: 'g',
    sample: 'ViteBlog 前端工具箱 Tools 2026 实用集合',
  },
];

export function runRegex(
  pattern: string,
  flags: string,
  text: string,
  maxMatches = 500,
): RegexRunResult {
  if (!pattern) {
    return {
      ok: true,
      matches: [],
      segments: text ? [{ text, hit: false, key: 'plain-0' }] : [],
      truncated: false,
    };
  }

  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '正则表达式语法错误',
    };
  }

  const matches: RegexMatch[] = [];
  let truncated = false;

  if (regex.global) {
    let match = regex.exec(text);
    while (match !== null) {
      if (matches.length >= maxMatches) {
        truncated = true;
        break;
      }
      matches.push({
        index: match.index,
        end: match.index + match[0].length,
        text: match[0],
        groups: match.slice(1).map((item) => item ?? ''),
        namedGroups: match.groups ? { ...match.groups } : {},
      });
      if (match[0].length === 0) {
        regex.lastIndex += 1;
      }
      match = regex.exec(text);
    }
  } else {
    const match = regex.exec(text);
    if (match) {
      matches.push({
        index: match.index,
        end: match.index + match[0].length,
        text: match[0],
        groups: match.slice(1).map((item) => item ?? ''),
        namedGroups: match.groups ? { ...match.groups } : {},
      });
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  matches.forEach((match, idx) => {
    if (match.index > cursor) {
      segments.push({
        text: text.slice(cursor, match.index),
        hit: false,
        key: `p-${cursor}`,
      });
    }
    if (match.end > match.index) {
      segments.push({
        text: text.slice(match.index, match.end),
        hit: true,
        matchIndex: idx,
        key: `h-${match.index}-${idx}`,
      });
    }
    cursor = Math.max(cursor, match.end);
  });
  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      hit: false,
      key: `p-${cursor}`,
    });
  }

  return { ok: true, matches, segments, truncated };
}

export function replaceWithRegex(
  pattern: string,
  flags: string,
  text: string,
  replacement: string,
): RegexReplaceResult {
  if (!pattern) return { ok: true, output: text };
  try {
    const regex = new RegExp(pattern, flags);
    return { ok: true, output: text.replace(regex, replacement) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '正则表达式语法错误',
    };
  }
}
