import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { createHandler } = require('./app.cjs');

function createFixtureSite() {
  const dir = mkdtempSync(join(tmpdir(), 'viteblog-scf-test-'));
  mkdirSync(join(dir, 'assets'), { recursive: true });
  mkdirSync(join(dir, 'post'), { recursive: true });
  mkdirSync(join(dir, 'categories', '前端'), { recursive: true });

  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><link rel="canonical" href="https://__SCF_ORIGIN__/" /><body>home</body></html>',
  );
  writeFileSync(
    join(dir, 'post', 'hello-scf.html'),
    '<!doctype html><html><link rel="canonical" href="https://__SCF_ORIGIN__/post/hello-scf" /><body>post</body></html>',
  );
  writeFileSync(
    join(dir, 'categories', '前端', 'index.html'),
    '<!doctype html><html><body>cat</body></html>',
  );
  writeFileSync(
    join(dir, 'sitemap.xml'),
    '<urlset><url><loc>https://__SCF_ORIGIN__/post/hello-scf</loc></url></urlset>',
  );
  writeFileSync(
    join(dir, 'assets', 'app-123.js'),
    `console.log(${JSON.stringify('ok'.repeat(800))});`,
  );

  return dir;
}

test('SCF server 正确处理首页、无后缀文章、中文分类、动态域名重写与 404', async (t) => {
  const dir = createFixtureSite();
  const server = createServer(createHandler(dir));

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const home = await fetch(`${baseUrl}/`, {
    headers: {
      'X-Forwarded-Host': 'demo.gz.tencentscf.com',
      'X-Forwarded-Proto': 'https',
    },
  });
  assert.equal(home.status, 200);
  const homeText = await home.text();
  assert.ok(homeText.includes('href="https://demo.gz.tencentscf.com/"'));

  const post = await fetch(`${baseUrl}/post/hello-scf`);
  assert.equal(post.status, 200);
  const postText = await post.text();
  assert.ok(postText.includes(`${baseUrl}/post/hello-scf`));

  const category = await fetch(
    `${baseUrl}/categories/${encodeURIComponent('前端')}`,
  );
  assert.equal(category.status, 200);
  assert.ok((await category.text()).includes('<body>cat</body>'));

  const sitemap = await fetch(`${baseUrl}/sitemap.xml`, {
    headers: { 'X-Forwarded-Host': 'blog.example.com' },
  });
  assert.equal(sitemap.status, 200);
  assert.ok(
    (await sitemap.text()).includes('https://blog.example.com/post/hello-scf'),
  );

  const asset = await fetch(`${baseUrl}/assets/app-123.js`);
  assert.equal(asset.status, 200);
  assert.equal(
    asset.headers.get('cache-control'),
    'public, max-age=31536000, immutable',
  );
  const etag = asset.headers.get('etag');
  assert.ok(etag, '静态资源应返回 ETag');

  const notModified = await fetch(`${baseUrl}/assets/app-123.js`, {
    headers: { 'If-None-Match': etag },
  });
  assert.equal(notModified.status, 304);
  assert.equal(await notModified.text(), '');

  const spa = await fetch(`${baseUrl}/random`);
  assert.equal(spa.status, 200);
  assert.ok((await spa.text()).includes('<body>home</body>'));

  const missingImg = await fetch(`${baseUrl}/images/missing.jpg`);
  assert.equal(missingImg.status, 404);
});
