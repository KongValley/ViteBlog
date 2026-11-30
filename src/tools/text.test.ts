import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeText,
  convertCases,
  diffLines,
  transformLines,
} from './text.ts';

test('diffLines 计算增删与未变更行', () => {
  const result = diffLines('a\nb\nc', 'a\nb2\nc\nd');
  assert.equal(result.unchanged, 2);
  assert.equal(result.removed, 1);
  assert.equal(result.added, 2);
  assert.deepEqual(
    result.lines.map((line) => line.type),
    ['same', 'del', 'add', 'same', 'add'],
  );
});

test('convertCases 兼容驼峰、短横线、下划线与缩写', () => {
  const cases = convertCases('XMLHttpRequest_v2-client');
  assert.equal(cases.camelCase, 'xmlHttpRequestV2Client');
  assert.equal(cases.pascalCase, 'XmlHttpRequestV2Client');
  assert.equal(cases.snakeCase, 'xml_http_request_v2_client');
  assert.equal(cases.screamingSnakeCase, 'XML_HTTP_REQUEST_V2_CLIENT');
  assert.equal(cases.kebabCase, 'xml-http-request-v2-client');
});

test('analyzeText 与 transformLines 统计并批量转换文本行', () => {
  const stats = analyzeText('你好 Vite\n123');
  assert.equal(stats.lines, 2);
  assert.equal(stats.cjk, 2);
  assert.equal(stats.charsNoSpace, 9);

  assert.equal(transformLines('b\na\nb\n', 'dedupe'), 'b\na\n');
  assert.equal(transformLines('  a \n\n b ', 'remove-empty'), '  a \n b ');
  assert.equal(transformLines('b\na\nc', 'sort-asc'), 'a\nb\nc');
});
