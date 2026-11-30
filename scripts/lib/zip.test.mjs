import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { crc32, createZip } from './zip.mjs';

function parseCentralDirectory(zip) {
  let eocdOffset = -1;
  for (let i = zip.length - 22; i >= 0; i -= 1) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.notEqual(eocdOffset, -1, 'missing EOCD record');

  const entryCount = zip.readUInt16LE(eocdOffset + 10);
  const cdOffset = zip.readUInt32LE(eocdOffset + 16);

  const entries = [];
  let pos = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    assert.equal(zip.readUInt32LE(pos), 0x02014b50);
    const versionMadeBy = zip.readUInt16LE(pos + 4);
    const flags = zip.readUInt16LE(pos + 8);
    const method = zip.readUInt16LE(pos + 10);
    const crc = zip.readUInt32LE(pos + 16);
    const compSize = zip.readUInt32LE(pos + 20);
    const uncompSize = zip.readUInt32LE(pos + 24);
    const nameLen = zip.readUInt16LE(pos + 28);
    const extraLen = zip.readUInt16LE(pos + 30);
    const commentLen = zip.readUInt16LE(pos + 32);
    const externalAttrs = zip.readUInt32LE(pos + 38);
    const localOffset = zip.readUInt32LE(pos + 42);
    const name = zip.toString('utf8', pos + 46, pos + 46 + nameLen);

    const localNameLen = zip.readUInt16LE(localOffset + 26);
    const localExtraLen = zip.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawPayload = zip.subarray(dataStart, dataStart + compSize);
    const data = method === 8 ? inflateRawSync(rawPayload) : rawPayload;

    entries.push({
      name,
      versionMadeBy,
      flags,
      method,
      crc,
      uncompSize,
      unixMode: (externalAttrs >>> 16) & 0xffff,
      data,
    });

    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

test('createZip 写入 Unix 权限位(755/644)、UTF-8 中文路径与可解压内容', () => {
  const bootstrap = Buffer.from('#!/bin/bash\nexec node app.js\n', 'utf8');
  const postHtml = Buffer.from(
    '<html><title>测试中文文章</title></html>'.repeat(8),
    'utf8',
  );
  const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a]);

  const zip = createZip([
    { name: 'scf_bootstrap', data: bootstrap, mode: 0o100755 },
    { name: 'public/post/中文文章.html', data: postHtml, mode: 0o100644 },
    { name: 'public/cover.png', data: imageBytes },
  ]);

  const entries = parseCentralDirectory(zip);
  assert.equal(entries.length, 3);

  assert.equal(entries[0].name, 'scf_bootstrap');
  assert.equal(entries[0].versionMadeBy >>> 8, 3); // Unix
  assert.equal(entries[0].unixMode, 0o100755);
  assert.equal(entries[0].flags & 0x0800, 0x0800);
  assert.deepEqual(entries[0].data, bootstrap);
  assert.equal(entries[0].crc, crc32(bootstrap));

  assert.equal(entries[1].name, 'public/post/中文文章.html');
  assert.equal(entries[1].unixMode, 0o100644);
  assert.equal(entries[1].method, 8); // deflated
  assert.deepEqual(entries[1].data, postHtml);

  assert.equal(entries[2].name, 'public/cover.png');
  assert.equal(entries[2].method, 0); // stored
  assert.deepEqual(entries[2].data, imageBytes);
});
