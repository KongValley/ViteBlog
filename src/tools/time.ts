export interface ParsedTimestamp {
  ok: true;
  ms: number;
  seconds: number;
  iso: string;
  utc: string;
  local: string;
  relative: string;
}

export interface CronField {
  wildcard: boolean;
  values: Set<number>;
}

export interface ParsedCron {
  minute: CronField;
  hour: CronField;
  dom: CronField;
  month: CronField;
  dow: CronField;
  raw: string[];
}

export type CronResult =
  | {
      ok: true;
      summary: string;
      runs: Date[];
    }
  | { ok: false; error: string };

const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatLocalDateTime(date: Date): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

export function formatRelativeTime(
  targetMs: number,
  nowMs: number = Date.now(),
): string {
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 5) return '刚刚';
  const suffix = diffSec < 0 ? '前' : '后';
  if (abs < 60) return `${abs} 秒${suffix}`;
  const mins = Math.round(abs / 60);
  if (mins < 60) return `${mins} 分钟${suffix}`;
  const hours = Math.round(abs / 3600);
  if (hours < 24) return `${hours} 小时${suffix}`;
  const days = Math.round(abs / 86400);
  if (days < 30) return `${days} 天${suffix}`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} 个月${suffix}`;
  const years = Math.round(days / 365);
  return `${years} 年${suffix}`;
}

export function parseTimestampInput(
  raw: string,
  nowMs: number = Date.now(),
): ParsedTimestamp | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: '请输入时间戳或日期时间字符串' };

  let ms: number;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return { ok: false, error: '时间戳数值溢出' };
    // 绝对值小于 1e11 的整数/小数按秒处理，其余按毫秒处理
    ms = Math.abs(num) < 1e11 ? Math.round(num * 1000) : Math.round(num);
  } else {
    // 兼容 "2026-11-30 22:30:00" 写法（作为本地时间解析）
    const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?$/.test(
      trimmed,
    )
      ? trimmed.replace(/\s+/, 'T')
      : trimmed;
    const parsed = Date.parse(normalized);
    if (Number.isNaN(parsed)) {
      return {
        ok: false,
        error: '无法识别的时间格式（支持秒/毫秒时间戳或 ISO 日期）',
      };
    }
    ms = parsed;
  }

  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return { ok: false, error: '超出有效日期范围' };
  }

  return {
    ok: true,
    ms,
    seconds: Math.floor(ms / 1000),
    iso: date.toISOString(),
    utc: date.toUTCString(),
    local: formatLocalDateTime(date),
    relative: formatRelativeTime(ms, nowMs),
  };
}

const MONTH_NAMES: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const DOW_NAMES: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

function parseFieldAtom(
  token: string,
  min: number,
  max: number,
  names?: Record<string, number>,
  wrapSevenToZero = false,
): number | null {
  const upper = token.trim().toUpperCase();
  let num: number;
  if (names && Object.hasOwn(names, upper)) {
    num = names[upper];
  } else if (/^\d+$/.test(upper)) {
    num = Number(upper);
  } else {
    return null;
  }
  if (num < min || num > max) return null;
  if (wrapSevenToZero && num === 7) return 0;
  return num;
}

function parseCronField(
  raw: string,
  min: number,
  max: number,
  names?: Record<string, number>,
  wrapSevenToZero = false,
): CronField | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const wildcard = trimmed === '*';
  const values = new Set<number>();

  for (const part of trimmed.split(',')) {
    const [rangeRaw, stepRaw, extra] = part.split('/');
    if (extra !== undefined) return null;

    let step = 1;
    if (stepRaw !== undefined) {
      if (!/^\d+$/.test(stepRaw) || Number(stepRaw) <= 0) return null;
      step = Number(stepRaw);
    }

    let start: number;
    let end: number;
    if (rangeRaw === '*') {
      start = min;
      end = wrapSevenToZero ? 6 : max;
    } else if (rangeRaw.includes('-')) {
      const [aRaw, bRaw, extraDash] = rangeRaw.split('-');
      if (extraDash !== undefined) return null;
      const a = parseFieldAtom(aRaw, min, max, names, false);
      const b = parseFieldAtom(bRaw, min, max, names, false);
      if (a === null || b === null || a > b) return null;
      start = a;
      end = b;
    } else {
      const single = parseFieldAtom(rangeRaw, min, max, names, wrapSevenToZero);
      if (single === null) return null;
      if (stepRaw !== undefined) {
        start = single;
        end = wrapSevenToZero ? 6 : max;
      } else {
        values.add(single);
        continue;
      }
    }

    for (let v = start; v <= end; v += step) {
      values.add(wrapSevenToZero && v === 7 ? 0 : v);
    }
  }

  return values.size > 0 ? { wildcard, values } : null;
}

export function parseCron(
  expr: string,
): { ok: true; parsed: ParsedCron } | { ok: false; error: string } {
  const parts = expr.trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 5) {
    return {
      ok: false,
      error:
        '标准 Cron 需包含 5 段：分(0-59) 时(0-23) 日(1-31) 月(1-12) 周(0-6)',
    };
  }

  const minute = parseCronField(parts[0], 0, 59);
  if (!minute) return { ok: false, error: `分钟字段无效：${parts[0]}` };
  const hour = parseCronField(parts[1], 0, 23);
  if (!hour) return { ok: false, error: `小时字段无效：${parts[1]}` };
  const dom = parseCronField(parts[2], 1, 31);
  if (!dom) return { ok: false, error: `日期字段无效：${parts[2]}` };
  const month = parseCronField(parts[3], 1, 12, MONTH_NAMES);
  if (!month) return { ok: false, error: `月份字段无效：${parts[3]}` };
  const dow = parseCronField(parts[4], 0, 7, DOW_NAMES, true);
  if (!dow) return { ok: false, error: `星期字段无效：${parts[4]}` };

  return {
    ok: true,
    parsed: { minute, hour, dom, month, dow, raw: parts },
  };
}

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function describeCron(parsed: ParsedCron): string {
  const [mRaw, hRaw, dRaw, monRaw, wRaw] = parsed.raw;
  const parts: string[] = [];

  if (monRaw !== '*') parts.push(`${monRaw} 月`);
  if (dRaw !== '*' && wRaw !== '*') {
    parts.push(`每月 ${dRaw} 日或${wRaw === '1-5' ? '工作日' : `周(${wRaw})`}`);
  } else if (dRaw !== '*') {
    parts.push(`每月 ${dRaw} 日`);
  } else if (wRaw !== '*') {
    if (wRaw === '1-5') parts.push('每周一至周五');
    else if (wRaw === '0,6' || wRaw === '6,0' || wRaw === '6-7')
      parts.push('每周末');
    else {
      const days = [...parsed.dow.values]
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_CN[d]);
      parts.push(`每${days.join('、')}`);
    }
  } else if (monRaw === '*') {
    parts.push('每天');
  }

  if (mRaw === '*' && hRaw === '*') {
    return `${parts.join(' ')}每分钟执行`;
  }
  if (mRaw.startsWith('*/') && hRaw === '*') {
    return `${parts.join(' ')}每 ${mRaw.slice(2)} 分钟执行`;
  }
  if (hRaw.startsWith('*/') && /^\d+$/.test(mRaw)) {
    return `${parts.join(' ')}每 ${hRaw.slice(2)} 小时的第 ${pad2(Number(mRaw))} 分执行`;
  }
  if (/^\d+$/.test(hRaw) && /^\d+$/.test(mRaw)) {
    return `${parts.join(' ')} ${pad2(Number(hRaw))}:${pad2(Number(mRaw))} 执行`;
  }
  return `${parts.join(' ')} · 小时(${hRaw}) 分钟(${mRaw}) 执行`;
}

function dayMatchesCron(date: Date, parsed: ParsedCron): boolean {
  const domMatch = parsed.dom.values.has(date.getDate());
  const dowMatch = parsed.dow.values.has(date.getDay());
  if (!parsed.dom.wildcard && !parsed.dow.wildcard) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

export function nextCronRuns(
  expr: string,
  fromDate: Date = new Date(),
  count = 5,
): CronResult {
  const checked = parseCron(expr);
  if (!checked.ok) return checked;
  const { parsed } = checked;

  const runs: Date[] = [];
  const cursor = new Date(fromDate.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxLimit = new Date(fromDate.getTime());
  maxLimit.setFullYear(maxLimit.getFullYear() + 5);

  let guard = 0;
  while (runs.length < count && cursor <= maxLimit && guard < 100000) {
    guard += 1;
    if (!parsed.month.values.has(cursor.getMonth() + 1)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    if (!dayMatchesCron(cursor, parsed)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    if (!parsed.hour.values.has(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }
    if (!parsed.minute.values.has(cursor.getMinutes())) {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      continue;
    }
    runs.push(new Date(cursor.getTime()));
    cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
  }

  return {
    ok: true,
    summary: describeCron(parsed),
    runs,
  };
}
