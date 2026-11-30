// 腾讯云云函数(SCF Web 函数)静态资源与 SPA 托管入口
// 兼容 Node.js 12.16+(腾讯云 Express 框架模板默认运行时)至 Node.js 24,零第三方依赖。
// 必须监听 0.0.0.0:9000(或环境变量 PORT),由 scf_bootstrap 拉起。

// biome-ignore lint/style/useNodejsImportProtocol: 兼容 Node.js 12.16 运行时(不支持 node: 前缀)
const fs = require('fs');
// biome-ignore lint/style/useNodejsImportProtocol: 兼容 Node.js 12.16 运行时(不支持 node: 前缀)
const http = require('http');
// biome-ignore lint/style/useNodejsImportProtocol: 兼容 Node.js 12.16 运行时(不支持 node: 前缀)
const path = require('path');
// biome-ignore lint/style/useNodejsImportProtocol: 兼容 Node.js 12.16 运行时(不支持 node: 前缀)
const zlib = require('zlib');

const ORIGIN_PLACEHOLDER = 'https://__SCF_ORIGIN__';
const GZIP_THRESHOLD = 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

const COMPRESSIBLE =
  /^(text\/|application\/(?:javascript|json|xml)|image\/svg\+xml)/;
const STATIC_ASSET_EXT =
  /\.(js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|eot|json|xml|txt|pdf|mp3|mp4|webm)$/i;

function isRegularFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch (_err) {
    return false;
  }
}

function safeResolve(rootDir, relativePath) {
  const cleaned = relativePath.replace(/^\/+/, '');
  const resolved = path.resolve(rootDir, cleaned);
  if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) {
    return null;
  }
  return resolved;
}

function resolveTarget(publicDir, pathname) {
  const target = safeResolve(publicDir, pathname);
  if (!target) return { status: 403, file: null };

  if (pathname === '/' || pathname.endsWith('/')) {
    const indexFile = path.join(target, 'index.html');
    if (isRegularFile(indexFile)) return { status: 200, file: indexFile };
  }

  if (isRegularFile(target)) {
    return { status: 200, file: target };
  }

  // 支持无 .html 后缀的预渲染文章页: /post/<slug> -> public/post/<slug>.html
  if (!pathname.endsWith('/')) {
    const htmlFile = safeResolve(publicDir, `${pathname}.html`);
    if (htmlFile && isRegularFile(htmlFile)) {
      return { status: 200, file: htmlFile };
    }
    const dirIndex = safeResolve(publicDir, `${pathname}/index.html`);
    if (dirIndex && isRegularFile(dirIndex)) {
      return { status: 200, file: dirIndex };
    }
  }

  if (STATIC_ASSET_EXT.test(pathname)) {
    return { status: 404, file: null };
  }

  const spaEntry = path.join(publicDir, 'index.html');
  if (isRegularFile(spaEntry)) {
    return { status: 200, file: spaEntry };
  }
  return { status: 404, file: null };
}

function getRequestOrigin(req) {
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  if (!hostHeader) return '';
  const host = String(hostHeader).split(',')[0].trim();
  const protoHeader = req.headers['x-forwarded-proto'];
  let proto = protoHeader
    ? String(protoHeader).split(',')[0].trim().toLowerCase()
    : '';
  if (!proto) {
    proto = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) ? 'http' : 'https';
  }
  return `${proto}://${host}`;
}

function cacheControlFor(publicDir, filePath) {
  const rel = path.relative(publicDir, filePath).split(path.sep).join('/');
  if (rel.startsWith('assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  if (
    rel.startsWith('images/') ||
    rel.startsWith('covers/') ||
    rel.startsWith('og/') ||
    rel.startsWith('icons/') ||
    rel === 'favicon.svg' ||
    rel === 'apple-touch-icon.png' ||
    rel === 'avatar.jpeg'
  ) {
    return 'public, max-age=86400';
  }
  return 'public, max-age=0, must-revalidate';
}

function shouldRewriteOrigin(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath).toLowerCase();
  return (
    ext === '.html' || ext === '.xml' || ext === '.txt' || base === 'feed.json'
  );
}

function createHandler(publicDir) {
  const rootDir = path.resolve(publicDir);

  return function handleRequest(req, res) {
    const method = (req.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const rawUrl = req.url || '/';
    const queryIndex = rawUrl.indexOf('?');
    const rawPath = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
    let pathname;
    try {
      pathname = decodeURIComponent(rawPath);
    } catch (_err) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    const resolved = resolveTarget(rootDir, pathname);
    if (!resolved.file) {
      res.writeHead(resolved.status, {
        'Content-Type': 'text/plain; charset=utf-8',
      });
      if (method === 'HEAD') {
        res.end();
      } else {
        res.end(resolved.status === 403 ? 'Forbidden' : '404 Not Found');
      }
      return;
    }

    fs.readFile(resolved.file, (err, rawBody) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal Server Error');
        return;
      }

      let body = rawBody;
      if (shouldRewriteOrigin(resolved.file)) {
        const origin = getRequestOrigin(req);
        if (origin) {
          const text = body.toString('utf8');
          if (text.indexOf(ORIGIN_PLACEHOLDER) !== -1) {
            body = Buffer.from(
              text.split(ORIGIN_PLACEHOLDER).join(origin),
              'utf8',
            );
          }
        }
      }

      const ext = path.extname(resolved.file).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': contentType,
        'Cache-Control': cacheControlFor(rootDir, resolved.file),
      };

      const acceptEncoding = String(req.headers['accept-encoding'] || '');
      const canGzip =
        method === 'GET' &&
        body.length >= GZIP_THRESHOLD &&
        COMPRESSIBLE.test(contentType) &&
        acceptEncoding.indexOf('gzip') !== -1;

      if (!canGzip) {
        headers['Content-Length'] = body.length;
        res.writeHead(resolved.status, headers);
        res.end(method === 'HEAD' ? undefined : body);
        return;
      }

      zlib.gzip(body, (zipErr, zipped) => {
        if (zipErr) {
          headers['Content-Length'] = body.length;
          res.writeHead(resolved.status, headers);
          res.end(body);
          return;
        }
        headers['Content-Encoding'] = 'gzip';
        headers.Vary = 'Accept-Encoding';
        headers['Content-Length'] = zipped.length;
        res.writeHead(resolved.status, headers);
        res.end(zipped);
      });
    });
  };
}

function startServer() {
  const port = Number(process.env.PORT) || 9000;
  const host = '0.0.0.0';
  const publicDir = path.join(__dirname, 'public');
  const server = http.createServer(createHandler(publicDir));

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  server.listen(port, host, () => {
    console.log(`ViteBlog SCF server listening on http://${host}:${port}`);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createHandler,
  getRequestOrigin,
  resolveTarget,
  startServer,
};
