import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRelativeTime,
  nextCronRuns,
  parseCron,
  parseTimestampInput,
} from './time.ts';

test('parseTimestampInput 自动区分秒与毫秒并解析日期字符串', () => {
  const sec = parseTimestampInput('1700000000', 1700000060 * 1000);
  assert.equal(sec.ok, true);
  if (!sec.ok) return;
  assert.equal(sec.ms, 1700000000 * 1000);
  assert.equal(sec.seconds, 1700000000);
  assert.equal(sec.relative, '1 分钟前');

  const ms = parseTimestampInput('1700000000123', 1700000000123);
  assert.equal(ms.ok, true);
  if (!ms.ok) return;
  assert.equal(ms.ms, 1700000000123);
  assert.equal(ms.relative, '刚刚');

  const iso = parseTimestampInput('2026-11-30T14:30:00Z');
  assert.equal(iso.ok, true);
  if (!iso.ok) return;
  assert.equal(iso.iso, '2026-11-30T14:30:00.000Z');
});

test('formatRelativeTime 返回前后相对时间', () => {
  const base = 1_700_000_000_000;
  assert.equal(formatRelativeTime(base + 3 * 86400_000, base), '3 天后');
  assert.equal(formatRelativeTime(base - 2 * 3600_000, base), '2 小时前');
});

test('parseCron 与 nextCronRuns 解析标准 5 段表达式并计算未来触发时间', () => {
  const invalid = parseCron('*/5 * *');
  assert.equal(invalid.ok, false);

  const every5 = nextCronRuns(
    '*/15 9 * * 1-5',
    new Date(2026, 10, 30, 8, 50),
    3,
  );
  assert.equal(every5.ok, true);
  if (!every5.ok) return;
  assert.equal(every5.runs.length, 3);
  assert.equal(every5.runs[0].getHours(), 9);
  assert.equal(every5.runs[0].getMinutes(), 0);
  assert.equal(every5.runs[1].getMinutes(), 15);
  assert.equal(every5.runs[2].getMinutes(), 30);
  assert.match(every5.summary, /周一至周五/);
});
