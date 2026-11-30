import assert from 'node:assert/strict';
import test from 'node:test';
import { replaceWithRegex, runRegex } from './regex.ts';

test('runRegex 支持捕获组、命名分组及高亮分段', () => {
  const result = runRegex(
    '(?<year>\\d{4})-(\\d{2})',
    'g',
    '发布于 2026-09 与 2026-11',
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[0].namedGroups.year, '2026');
  assert.equal(result.matches[0].groups[1], '09');
  assert.equal(
    result.segments.map((s) => s.text).join(''),
    '发布于 2026-09 与 2026-11',
  );
});

test('runRegex 防止零宽匹配死循环并支持替换预览', () => {
  const zeroWidth = runRegex('a*', 'g', 'aba');
  assert.equal(zeroWidth.ok, true);
  if (!zeroWidth.ok) return;
  assert.ok(zeroWidth.matches.length > 0);

  const replaced = replaceWithRegex('(\\w+)=(\\d+)', 'g', 'a=1&b=2', '$1:$2');
  assert.deepEqual(replaced, { ok: true, output: 'a:1&b:2' });

  const invalid = runRegex('[unclosed', 'g', 'test');
  assert.equal(invalid.ok, false);
});
