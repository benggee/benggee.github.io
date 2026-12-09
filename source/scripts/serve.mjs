import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { normalizeBasePath, parseArgs, readJson } from './lib/utils.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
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
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function basicCredentials(header) {
  if (!header || !header.startsWith('Basic ')) return null;
  try {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const index = decoded.indexOf(':');
    if (index === -1) return null;
    return { user: decoded.slice(0, index), password: decoded.slice(index + 1) };
  } catch {
    return null;
  }
}

function latin1HeaderValue(value) {
  return Buffer.from(String(value), 'utf8')
    .toString('latin1')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

async function loadAccessMap(file) {
  try {
    return await readJson(file);
  } catch (error) {
    if (error.message.includes('无法读取')) {
      return { basePath: '/', locations: [] };
    }
    throw error;
  }
}

export async function startServer({
  root = path.join(ROOT, 'dist'),
  port = 4173,
  host = '127.0.0.1',
  auth = true,
  accessMapFile = path.join(ROOT, 'deploy/nginx/access-map.json'),
} = {}) {
  const accessMap = await loadAccessMap(accessMapFile);
  const basePath = normalizeBasePath(accessMap.basePath || '/');
  const locations = [...(accessMap.locations || [])].sort((a, b) => b.path.length - a.path.length);
  const devUser = process.env.BLOG_DEV_USER || 'demo';
  const devPass = process.env.BLOG_DEV_PASS || 'demo';
  const rootPath = path.resolve(root);

  function authRuleFor(pathname) {
    if (!auth) return null;
    return locations.find((rule) => (
      rule.mode === 'prefix' ? pathname.startsWith(rule.path) : pathname === rule.path
    )) || null;
  }

  async function readPage(name) {
    try {
      return await fs.readFile(path.join(rootPath, name));
    } catch {
      return Buffer.from('Not found');
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        pathname = url.pathname;
      }
      if (pathname.includes('\0')) {
        res.writeHead(400).end('Bad request');
        return;
      }

      if (basePath !== '/' && pathname === basePath.slice(0, -1)) {
        res.writeHead(301, { Location: basePath }).end();
        return;
      }
      if (!pathname.startsWith(basePath)) {
        res.writeHead(404, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
        res.end(await readPage('404.html'));
        return;
      }

      const rule = authRuleFor(pathname);
      if (rule) {
        const credentials = basicCredentials(req.headers.authorization);
        const ok = credentials
          && safeEqual(credentials.user, devUser)
          && safeEqual(credentials.password, devPass);
        if (!ok) {
          const realmText = /^[\x20-\x7e]+$/.test(rule.authRealm || '')
            ? rule.authRealm
            : 'BENGGEE Members';
          res.writeHead(401, {
            'Content-Type': MIME['.html'],
            'Cache-Control': 'no-store',
            'WWW-Authenticate': `Basic realm="${latin1HeaderValue(realmText)}", charset="UTF-8"`,
          });
          res.end(await readPage('401.html'));
          return;
        }
      }

      let relative = pathname.slice(basePath.length).replace(/^\/+/, '');
      if (!relative) relative = 'index.html';
      let target = path.resolve(rootPath, relative);
      if (target !== rootPath && !target.startsWith(`${rootPath}${path.sep}`)) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      let stat;
      try {
        stat = await fs.stat(target);
      } catch {
        res.writeHead(404, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
        res.end(await readPage('404.html'));
        return;
      }

      if (stat.isDirectory()) {
        if (!pathname.endsWith('/')) {
          res.writeHead(301, { Location: `${pathname}/` }).end();
          return;
        }
        target = path.join(target, 'index.html');
        try {
          stat = await fs.stat(target);
        } catch {
          res.writeHead(403).end('Forbidden');
          return;
        }
      }

      if (!stat.isFile()) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      const ext = path.extname(target).toLowerCase();
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...(rule ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
      };
      if (req.method === 'HEAD') {
        res.writeHead(200, headers).end();
        return;
      }
      if (req.method !== 'GET') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed');
        return;
      }
      const body = await fs.readFile(target);
      res.writeHead(200, headers).end(body);
    } catch (error) {
      if (process.env.DEBUG) process.stderr.write(`${error.stack}\n`);
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Internal server error');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });

  const address = server.address();
  const actualPort = address && typeof address === 'object' ? address.port : port;
  const shownBase = basePath === '/' ? '' : basePath.slice(0, -1);
  const url = `http://${host}:${actualPort}${shownBase || '/'}`;
  process.stdout.write(`\n预览地址：${url}\n`);
  if (auth) {
    process.stdout.write(`受限页面测试账号：${devUser} / ${devPass}（可用 BLOG_DEV_USER、BLOG_DEV_PASS 修改）\n`);
  } else {
    process.stdout.write('权限检查已关闭：所有页面都可直接访问。\n');
  }
  process.stdout.write('按 Ctrl+C 停止。\n\n');

  return { server, url, basePath };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs();
  const port = Number(args.port || process.env.PORT || 4173);
  const auth = !args['no-auth'];
  startServer({
    port,
    host: String(args.host || '127.0.0.1'),
    auth,
    root: path.resolve(ROOT, String(args.root || 'dist')),
  }).catch((error) => {
    process.stderr.write(`预览服务器启动失败：${error.message}\n`);
    process.exitCode = 1;
  });
}
