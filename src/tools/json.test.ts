import assert from 'node:assert/strict';
import test from 'node:test';
import {
  escapeJsonString,
  formatJson,
  jsonToTypeScript,
  minifyJson,
  unescapeJsonString,
} from './json.ts';

test('formatJson 格式化、键排序与统计信息', () => {
  const result = formatJson('{"b":1,"a":{"d":true,"c":[1,2]}}', {
    indent: '2',
    sortKeys: true,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(
    result.output,
    [
      '{',
      '  "a": {',
      '    "c": [',
      '      1,',
      '      2',
      '    ],',
      '    "d": true',
      '  },',
      '  "b": 1',
      '}',
    ].join('\n'),
  );
  assert.equal(result.stats.keys, 4);
  assert.equal(result.stats.depth, 3);
});

test('formatJson 语法错误时返回错误详情', () => {
  const result = formatJson('{\n  "a": \n}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.error.length > 0);
});

test('minifyJson 压缩 JSON 并保持数据一致', () => {
  const result = minifyJson('{\n  "name": "ViteBlog",\n  "items": [1, 2]\n}');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.output, '{"name":"ViteBlog","items":[1,2]}');
});

test('JSON 字符串转义与反转义互逆', () => {
  const raw = '第一行\n"引号"\t制表符';
  const escaped = escapeJsonString(raw);
  assert.equal(escaped, '"第一行\\n\\"引号\\"\\t制表符"');
  const unescaped = unescapeJsonString(escaped);
  assert.deepEqual(unescaped, { ok: true, output: raw });
});

test('jsonToTypeScript 生成嵌套接口与可选联合字段', () => {
  const sample = JSON.stringify({
    'content-type': 'application/json',
    user: { id: 1, name: 'Ada' },
    items: [
      { id: 1, tag: 'a' },
      { id: 2, note: null },
    ],
  });
  const result = jsonToTypeScript(sample, 'Response');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.output, /export interface Response \{/);
  assert.match(result.output, /"content-type": string;/);
  assert.match(result.output, /user: ResponseUser;/);
  assert.match(result.output, /tag\?: string;/);
  assert.match(result.output, /note\?: null;/);
});
