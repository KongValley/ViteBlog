// 构建 Cloudflare Pages 静态产物:
//   node scripts/build-pages.mjs [--url https://bitecss.cn]
//
// 与 GitHub Pages 默认构建的区别:
//   1. VITE_BASE 固定为 / (Cloudflare Pages 托管在根域名下,不带 /ViteBlog/ 子路径)
//   2. SITE_URL 默认使用 https://bitecss.cn (可通过 --url 或环境变量 SITE_URL 覆盖)
//   3. 校验完成后移除 dist/404.html:Cloudflare Pages 在根路径不存在 404.html 时才会启用
//      200 状态的 SPA 自动回退(否则访问未预渲染路由如 /random 会返回 HTTP 404)

import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST_DIR = join(ROOT, 'dist');
const DEFAULT_SITE_URL = 'https://bitecss.cn';

function readCliUrl() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--url' && args[i + 1]) return args[i + 1].trim();
    if (args[i].startsWith('--url=')) {
      return args[i].slice('--url='.length).trim();
    }
  }
  return process.env.SITE_URL?.trim() || DEFAULT_SITE_URL;
}

function runNodeScript(scriptRelPath, env) {
  const result = spawnSync(process.execPath, [join(ROOT, scriptRelPath)], {
    cwd: ROOT,
    stdio: 'inherit',
    env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function runNpmBuild(env) {
  const result = spawnSync('npm run build', {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
    env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const started = Date.now();
const siteUrl = readCliUrl();
const buildEnv = {
  ...process.env,
  VITE_BASE: '/',
  SITE_URL: siteUrl,
};

console.log(
  `[build-pages] 1/3 以根路径 base=/ 构建 Cloudflare Pages 产物 (SITE_URL=${siteUrl})...`,
);
runNpmBuild(buildEnv);

console.log('\n[build-pages] 2/3 校验构建产物...');
runNodeScript('scripts/check-dist.mjs', buildEnv);

console.log(
  '\n[build-pages] 3/3 移除 dist/404.html 以启用 Cloudflare Pages SPA 自动回退...',
);
rmSync(join(DIST_DIR, '404.html'), { force: true });

const seconds = ((Date.now() - started) / 1000).toFixed(2);
console.log(`\n[build-pages] 完成 ✅ 输出目录: dist/ (用时 ${seconds}s)`);
