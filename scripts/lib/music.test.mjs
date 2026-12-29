import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_METING_API,
  extractNeteaseId,
  metingUrl,
  neteaseOuterUrl,
  normalizeMetingSong,
  normalizeMusicConfig,
  toHttps,
} from './music.mjs';

test('metingUrl 替换三个占位符,缺 api 时用默认实例', () => {
  assert.equal(
    metingUrl({ server: 'netease', type: 'playlist', id: '123' }),
    DEFAULT_METING_API.replaceAll(':server', 'netease')
      .replaceAll(':type', 'playlist')
      .replaceAll(':id', '123'),
  );
  assert.equal(
    metingUrl({
      server: 'tencent',
      type: 'song',
      id: 456,
      api: 'https://example.com/api?server=:server&id=:id',
    }),
    'https://example.com/api?server=tencent&id=456',
  );
});

test('neteaseOuterUrl 生成不带过期签名的永久外链', () => {
  assert.equal(
    neteaseOuterUrl('3347320322'),
    'https://music.163.com/song/media/outer/url?id=3347320322.mp3',
  );
});

test('toHttps 把 http 链接升级为 https', () => {
  assert.equal(
    toHttps('http://p1.music.126.net/a.jpg'),
    'https://p1.music.126.net/a.jpg',
  );
  assert.equal(toHttps(undefined), '');
});

test('extractNeteaseId 从 url 参数或 id 字段提取纯数字 ID', () => {
  assert.equal(
    extractNeteaseId({
      url: 'https://api.injahow.cn/meting/?server=netease&type=url&id=3347320322',
    }),
    '3347320322',
  );
  assert.equal(extractNeteaseId({ id: 3347320322 }), '3347320322');
  assert.equal(
    extractNeteaseId({ url: 'https://y.qq.com/xxx', id: '003qYzA508Z2yF' }),
    null,
  );
  assert.equal(extractNeteaseId({}), null);
});

test('normalizeMetingSong 同时兼容 name/artist 与 title/author 格式', () => {
  assert.deepEqual(
    normalizeMetingSong({
      title: ' 歌 ',
      author: ' 人 ',
      url: 'https://example.com/a.mp3',
      pic: 'http://example.com/p.jpg',
    }),
    {
      name: '歌',
      artist: '人',
      url: 'https://example.com/a.mp3',
      pic: 'https://example.com/p.jpg',
    },
  );
  assert.equal(normalizeMetingSong({ name: '无地址' }), null);
});

test('normalizeMusicConfig 规范化数字 id、pinned 与默认值', () => {
  assert.deepEqual(
    normalizeMusicConfig({ id: 13127182451, type: 'playlist' }),
    {
      server: 'netease',
      type: 'playlist',
      id: '13127182451',
      api: DEFAULT_METING_API,
      pinned: [],
    },
  );
  assert.deepEqual(
    normalizeMusicConfig({ id: 123, pinned: [456, ' 789 ', 456, ''] }).pinned,
    ['456', '789'],
  );
  assert.equal(normalizeMusicConfig({ id: '  ' }), null);
  assert.equal(normalizeMusicConfig(null), null);
});
