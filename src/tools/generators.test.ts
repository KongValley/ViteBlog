import assert from 'node:assert/strict';
import test from 'node:test';
import { generateLorem, generateTokens } from './generators.ts';

test('generateTokens 生成指定数量与长度的 UUID / Hex / 密码', () => {
  const uuids = generateTokens({ preset: 'uuid', count: 3, length: 36 });
  assert.equal(uuids.length, 3);
  for (const id of uuids) {
    assert.match(
      id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  }

  const hexTokens = generateTokens({ preset: 'hex', count: 4, length: 16 });
  assert.equal(hexTokens.length, 4);
  for (const token of hexTokens) {
    assert.match(token, /^[0-9a-f]{16}$/);
  }
});

test('generateLorem 生成指定数量的中英文段落', () => {
  const zh = generateLorem({ lang: 'zh', unit: 'paragraphs', count: 2 });
  assert.equal(zh.split('\n\n').length, 2);

  const en = generateLorem({ lang: 'en', unit: 'sentences', count: 3 });
  assert.ok(en.length > 40);
});
