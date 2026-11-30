import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildUrlFromParts,
  computeHash,
  decodeBase64,
  decodeJwt,
  decodeUrl,
  encodeBase64,
  encodeUrl,
  escapeHtml,
  fromUnicodeEscape,
  parseUrlParts,
  toUnicodeEscape,
  unescapeHtml,
} from './codec.ts';

test('URL 编解码与 URL 参数解析/重组', () => {
  const encoded = encodeUrl('前端 & React=19', 'component');
  assert.deepEqual(encoded, {
    ok: true,
    output: '%E5%89%8D%E7%AB%AF%20%26%20React%3D19',
  });
  if (!encoded.ok) return;
  assert.deepEqual(decodeUrl(encoded.output, 'component'), {
    ok: true,
    output: '前端 & React=19',
  });
  assert.equal(decodeUrl('%E0%A4%A', 'component').ok, false);

  const parsed = parseUrlParts(
    'https://example.com/search?q=vite&tag=a&tag=b#top',
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.params.length, 3);
  const rebuilt = buildUrlFromParts(parsed, [
    { key: 'q', value: 'react 19' },
    { key: 'tag', value: '前端' },
  ]);
  assert.equal(
    rebuilt,
    'https://example.com/search?q=react+19&tag=%E5%89%8D%E7%AB%AF#top',
  );
});

test('Base64 UTF-8 与 URL-safe 编解码', () => {
  const text = '你好 ViteBlog 🚀';
  const b64 = encodeBase64(text, false);
  assert.deepEqual(decodeBase64(b64, false), { ok: true, output: text });

  const urlSafe = encodeBase64('a+b/c?d=1&中', true);
  assert.equal(/[+/=]/.test(urlSafe), false);
  assert.deepEqual(decodeBase64(urlSafe, true), {
    ok: true,
    output: 'a+b/c?d=1&中',
  });
  assert.equal(decodeBase64('!not-base64!', false).ok, false);
});

test('HTML 实体与 Unicode 转义互转', () => {
  const html = '<div class="a">5 & 3 > 1 \'ok\'</div>';
  const escaped = escapeHtml(html);
  assert.equal(
    escaped,
    '&lt;div class=&quot;a&quot;&gt;5 &amp; 3 &gt; 1 &#39;ok&#39;&lt;/div&gt;',
  );
  assert.equal(unescapeHtml(`${escaped} &#x1F680;`), `${html} 🚀`);

  const uni = toUnicodeEscape('中🚀A');
  assert.equal(uni, '\\u4e2d\\u{1f680}A');
  assert.equal(fromUnicodeEscape(uni), '中🚀A');
});

test('JWT 本地解码与过期判断', () => {
  const header = encodeBase64(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    true,
  );
  const payload = encodeBase64(
    JSON.stringify({ sub: '42', iat: 1700000000, exp: 1800000000 }),
    true,
  );
  const token = `Bearer ${header}.${payload}.sig123`;
  const validNow = decodeJwt(token, 1750000000 * 1000);
  assert.equal(validNow.ok, true);
  if (!validNow.ok) return;
  assert.equal(validNow.expired, false);
  assert.equal(validNow.payload.sub, '42');

  const expiredNow = decodeJwt(token, 1850000000 * 1000);
  assert.equal(expiredNow.ok, true);
  if (!expiredNow.ok) return;
  assert.equal(expiredNow.expired, true);
});

test('SHA-256 哈希计算与标准摘要一致', async () => {
  const digest = await computeHash('SHA-256', 'abc');
  assert.equal(
    digest.hex,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});
