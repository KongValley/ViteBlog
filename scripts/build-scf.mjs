// 构建腾讯云云函数(SCF Web 函数)部署包:
//   node scripts/build-scf.mjs [--url https://your-domain-or-scf-url]
//
// 产物:
//   1. dist-scf/       可直接用于控制台「上传文件夹」的完整目录
//   2. scf-blog.zip    可直接用于控制台「本地上传 ZIP 包」的压缩包(根目录含 scf_bootstrap、755 权限)

import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip } from './lib/zip.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST_DIR = join(ROOT, 'dist');
const SCF_DIR = join(ROOT, 'dist-scf');
const PUBLIC_DIR = join(SCF_DIR, 'public');
const ZIP_OUT = join(ROOT, 'scf-blog.zip');
const APP_SRC = join(ROOT, 'scripts', 'scf', 'app.cjs');

function readCliUrl() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--url' && args[i + 1]) return args[i + 1].trim();
    if (args[i].startsWith('--url='))
      return args[i].slice('--url='.length).trim();
  }
  return process.env.SITE_URL?.trim() || 'https://__SCF_ORIGIN__';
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

function collectFiles(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc.sort();
}

const started = Date.now();
const siteUrl = readCliUrl();
const buildEnv = {
  ...process.env,
  VITE_BASE: '/',
  SITE_URL: siteUrl,
};

console.log('[build-scf] 1/4 以根路径 base=/ 构建博客产物...');
runNpmBuild(buildEnv);

console.log('\n[build-scf] 2/4 校验构建产物...');
runNodeScript('scripts/check-dist.mjs', buildEnv);

console.log('\n[build-scf] 3/4 组装腾讯云函数运行目录 dist-scf/...');
rmSync(SCF_DIR, { recursive: true, force: true });
mkdirSync(PUBLIC_DIR, { recursive: true });
cpSync(DIST_DIR, PUBLIC_DIR, { recursive: true });
cpSync(APP_SRC, join(SCF_DIR, 'app.js'));

const pkg = {
  name: 'viteblog-scf',
  version: '1.0.0',
  private: true,
  main: 'app.js',
  scripts: {
    start: 'node app.js',
  },
};
writeFileSync(
  join(SCF_DIR, 'package.json'),
  `${JSON.stringify(pkg, null, 2)}\n`,
  'utf8',
);

// 必须用 LF 换行符,并在 PATH 与 /var/lang/node*/bin/node 间自动查找 node
const bootstrap = [
  '#!/bin/bash',
  'cd "$(dirname "$0")"',
  'if [ -z "$PORT" ]; then export PORT=9000; fi',
  '',
  'if command -v node >/dev/null 2>&1; then',
  '  exec node app.js',
  'fi',
  '',
  'for bin in /var/lang/node*/bin/node /usr/local/bin/node /usr/bin/node; do',
  '  if [ -x "$bin" ]; then',
  '    exec "$bin" app.js',
  '  fi',
  'done',
  '',
  'echo "node binary not found" >&2',
  'exit 1',
  '',
].join('\n');
writeFileSync(join(SCF_DIR, 'scf_bootstrap'), bootstrap, 'utf8');

console.log(
  '[build-scf] 4/4 生成 scf-blog.zip(含 scf_bootstrap 755 权限与 UTF-8 路径)...',
);
const files = collectFiles(SCF_DIR);
const zipEntries = files.map((filePath) => {
  const name = relative(SCF_DIR, filePath).replace(/\\/g, '/');
  const stats = statSync(filePath);
  return {
    name,
    data: readFileSync(filePath),
    mode: name === 'scf_bootstrap' ? 0o100755 : 0o100644,
    mtime: stats.mtime,
  };
});

const zipBuffer = createZip(zipEntries);
writeFileSync(ZIP_OUT, zipBuffer);

const rawBytes = zipEntries.reduce((sum, item) => sum + item.data.length, 0);
const rawMB = (rawBytes / 1024 / 1024).toFixed(2);
const zipMB = (zipBuffer.length / 1024 / 1024).toFixed(2);
const seconds = ((Date.now() - started) / 1000).toFixed(2);

console.log('\n[build-scf] 打包完成:');
console.log(`  运行目录: dist-scf/ (${files.length} 个文件, ${rawMB} MB)`);
console.log(`  上传压缩包: scf-blog.zip (${zipMB} MB)`);
console.log(`  用时: ${seconds}s`);
if (zipBuffer.length > 50 * 1024 * 1024) {
  console.warn(
    '  ⚠ scf-blog.zip 超过 50 MB 控制台直接上传限制,请改用「上传文件夹(dist-scf)」或通过 COS 上传。',
  );
} else {
  console.log('  ✅ 小于 50 MB,可在腾讯云控制台直接「本地上传 ZIP 包」!');
}
