import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { startServer } from './serve.mjs';
import { apr1, verifyApr1 } from './lib/apr1.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TEST_DIR = path.join(ROOT, '.test');
const SERVER_OUT = path.join(TEST_DIR, 'server');
const GITHUB_OUT = path.join(TEST_DIR, 'github');
const DEPLOY_DIR = path.join(TEST_DIR, 'nginx');

async function read(file) {
  return fs.readFile(path.join(file), 'utf8');
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function assertHtmlDocument(html, label) {
  assert.match(html, /^<!doctype html>/i, `${label}: 缺少 doctype`);
  assert.match(html, /<html\b/i, `${label}: 缺少 html`);
  assert.match(html, /<\/html>\s*$/i, `${label}: html 未闭合`);
  assert.match(html, /<main id="main"/i, `${label}: 缺少 main`);
  assert.match(html, /<title>[^<]+<\/title>/i, `${label}: 缺少 title`);
}

async function main() {
  process.stdout.write('· 测试 APR1 密码算法\n');
  const vector = '$apr1$rOioh4Wh$bVD3DRwksETubcpEH90ww0';
  assert.equal(apr1('apache', 'rOioh4Wh'), vector);
  assert.equal(verifyApr1('apache', vector), true);
  assert.equal(verifyApr1('wrong', vector), false);

  await fs.rm(TEST_DIR, { recursive: true, force: true });
  await fs.mkdir(TEST_DIR, { recursive: true });

  process.stdout.write('· 构建服务器版本（包含受限文章）\n');
  const server = await build({
    target: 'server',
    out: SERVER_OUT,
    deployDir: DEPLOY_DIR,
    base: '/',
    url: 'https://example.com',
    checkLinks: true,
  });
  assert.equal(server.target, 'server');
  assert.equal(server.excludedCount, 0, '服务器构建不应排除任何文章');
  assert.ok(server.includedPosts.length > 0, '示例内容至少应有一篇文章');

  const protectedPosts = server.includedPosts.filter((post) => post.isProtected);
  const listedProtected = protectedPosts.filter((post) => post.listed);
  const publicListed = server.publicListedPosts;

  const home = await read(path.join(SERVER_OUT, 'index.html'));
  assertHtmlDocument(home, 'server/index.html');
  assert.match(home, /data-base="\/"/);
  if (listedProtected.length) {
    assert.match(home, /class="lock-chip"/, '服务器首页应显示受限文章的锁标');
  }

  for (const post of protectedPosts) {
    const file = path.join(SERVER_OUT, 'posts', `${post.slug}.html`);
    assert.equal(await exists(file), true, `服务器构建缺少受限文章 ${post.slug}`);
    const html = await read(file);
    assertHtmlDocument(html, `server/posts/${post.slug}.html`);
    assert.match(html, /noindex, nofollow/, `${post.slug}: 受限文章应 noindex`);
  }

  const seriesWithProtected = server.visibleSeries.find(
    (series) => series.chapters.some((post) => post.isProtected)
      && series.chapters.some((post) => post.effectiveVisibility === 'public'),
  );
  if (seriesWithProtected) {
    const page = await read(path.join(SERVER_OUT, 'series', seriesWithProtected.slug, 'index.html'));
    const protectedChapter = seriesWithProtected.chapters.find((post) => post.isProtected);
    assert.match(page, new RegExp(protectedChapter.slug), '服务器系列页应包含受限章节');
    assert.match(page, /class="lock-chip"/, '服务器系列页应显示锁标');
  }

  const accessFile = path.join(DEPLOY_DIR, 'access.conf');
  const access = await read(accessFile);
  for (const post of protectedPosts) {
    assert.ok(access.includes(`location = /posts/${post.slug}.html`), `缺少 ${post.slug} 的 Nginx 规则`);
    for (const download of post.downloads) {
      assert.equal(await exists(path.join(SERVER_OUT, download.file)), true, `缺少附件 ${download.file}`);
      assert.ok(
        access.includes(`location ^~ /files/${post.slug}/`),
        `缺少 ${post.slug} 附件目录的 Nginx 规则`,
      );
    }
  }
  if (protectedPosts.length) {
    assert.match(access, /auth_basic_user_file/, 'Nginx 规则应包含密码文件');
    assert.match(access, /Cache-Control "private, no-store"/, '受限页面应禁止缓存');
    const openBraces = (access.match(/\{/g) || []).length;
    const closeBraces = (access.match(/\}/g) || []).length;
    assert.equal(openBraces, closeBraces, 'Nginx 配置花括号不平衡');
  }

  const accessMap = JSON.parse(await read(path.join(DEPLOY_DIR, 'access-map.json')));
  const protectedRealms = new Set(protectedPosts.map((post) => post.realm.key));
  for (const realm of protectedRealms) {
    assert.ok(accessMap.locations.some((item) => item.realm === realm), `访问映射缺少 realm ${realm}`);
  }

  const search = JSON.parse(await read(path.join(SERVER_OUT, 'search-index.json')));
  assert.equal(search.posts.length, publicListed.length, '搜索索引应只包含公开且列出的文章');
  for (const post of protectedPosts) {
    assert.equal(search.posts.some((item) => item.url === post.url), false, '搜索索引不应包含受限文章');
  }
  for (const post of server.includedPosts.filter((item) => !item.listed)) {
    assert.equal(search.posts.some((item) => item.url === post.url), false, '搜索索引不应包含未列出文章');
  }

  const feed = await read(path.join(SERVER_OUT, 'feed.xml'));
  assert.match(feed, /<rss version="2.0"/);
  assert.equal((feed.match(/<item>/g) || []).length, Math.min(publicListed.length, 20));
  for (const post of protectedPosts) {
    assert.equal(feed.includes(post.slug), false, 'RSS 不应包含受限文章');
  }

  if (server.siteUrl) {
    const sitemap = await read(path.join(SERVER_OUT, 'sitemap.xml'));
    for (const post of protectedPosts) {
      assert.equal(sitemap.includes(`posts/${post.slug}.html`), false, '站点地图不应包含受限文章');
    }
    if (publicListed.length) {
      assert.match(sitemap, new RegExp(`https://example\\.com/posts/${publicListed[0].slug}\\.html`));
    }
  }

  for (const post of server.includedPosts) {
    for (const download of post.downloads) {
      assert.equal(await exists(path.join(SERVER_OUT, download.file)), true, `服务器构建缺少附件 ${download.file}`);
    }
  }

  process.stdout.write('· 测试预览服务器的 Basic Auth\n');
  const preview = await startServer({
    root: SERVER_OUT,
    accessMapFile: path.join(DEPLOY_DIR, 'access-map.json'),
    auth: true,
    port: 0,
  });
  const previewBase = preview.url.replace(/\/$/, '');
  const previewAuth = `Basic ${Buffer.from('demo:demo').toString('base64')}`;
  try {
    const homeResponse = await fetch(`${previewBase}/`);
    assert.equal(homeResponse.status, 200);
    if (protectedPosts.length) {
      const locked = await fetch(`${previewBase}${protectedPosts[0].url}`);
      assert.equal(locked.status, 401, '预览服务器应拦截受限文章');
      assert.match(locked.headers.get('www-authenticate') || '', /^Basic /);
      assert.match(await locked.text(), /这页纸需要一把钥匙/);
      const unlocked = await fetch(`${previewBase}${protectedPosts[0].url}`, {
        headers: { Authorization: previewAuth },
      });
      assert.equal(unlocked.status, 200, '预览服务器应接受 demo/demo');
    }
    const withDownload = protectedPosts.find((post) => post.downloads.length);
    if (withDownload) {
      const download = withDownload.downloads[0];
      const lockedPdf = await fetch(`${previewBase}${download.href}`);
      assert.equal(lockedPdf.status, 401, '受限附件也应被预览服务器拦截');
      const unlockedPdf = await fetch(`${previewBase}${download.href}`, {
        headers: { Authorization: previewAuth },
      });
      assert.equal(unlockedPdf.status, 200);
    }
  } finally {
    await new Promise((resolve) => preview.server.close(resolve));
  }

  process.stdout.write('· 构建 GitHub Pages 版本（仅公开文章，子路径 /blog/）\n');
  const github = await build({
    target: 'github',
    out: GITHUB_OUT,
    deployDir: path.join(TEST_DIR, 'nginx-github'),
    base: '/blog/',
    url: 'https://example.com',
    checkLinks: true,
  });
  assert.equal(github.target, 'github');
  assert.equal(github.excludedCount, server.protectedCount, '公开构建应排除全部受限文章');
  assert.equal(
    github.includedPosts.length,
    server.includedPosts.length - server.protectedCount,
    '公开构建应保留其余文章',
  );

  for (const post of protectedPosts) {
    assert.equal(
      await exists(path.join(GITHUB_OUT, 'posts', `${post.slug}.html`)),
      false,
      `公开构建不应包含 ${post.slug}`,
    );
    for (const download of post.downloads) {
      assert.equal(
        await exists(path.join(GITHUB_OUT, download.file)),
        false,
        `公开构建不应包含受限附件 ${download.file}`,
      );
    }
  }

  const githubHome = await read(path.join(GITHUB_OUT, 'index.html'));
  assertHtmlDocument(githubHome, 'github/index.html');
  assert.match(githubHome, /data-base="\/blog\/"/);
  assert.equal(/(?:href|src)="\/assets\//.test(githubHome), false, '子路径构建不应出现根路径资源引用');
  assert.match(githubHome, /\/blog\/assets\/css\/main\.css/);
  if (listedProtected.length) {
    assert.equal(githubHome.includes('class="lock-chip"'), false, '公开构建不应出现锁标');
  }

  if (seriesWithProtected) {
    const publicSeries = await read(path.join(GITHUB_OUT, 'series', seriesWithProtected.slug, 'index.html'));
    const hidden = seriesWithProtected.chapters.filter((post) => post.isProtected).length;
    assert.match(publicSeries, new RegExp(`已省略 ${hidden} 个受限章节`), '公开系列页应说明省略的章节');
    for (const post of seriesWithProtected.chapters.filter((item) => item.isProtected)) {
      assert.equal(publicSeries.includes(post.slug), false);
    }
  }

  const githubSearch = JSON.parse(await read(path.join(GITHUB_OUT, 'search-index.json')));
  assert.equal(githubSearch.posts.length, publicListed.length);
  for (const post of protectedPosts) {
    assert.equal(githubSearch.posts.some((item) => item.url.includes(post.slug)), false);
  }

  if (github.siteUrl && publicListed.length) {
    const sitemap = await read(path.join(GITHUB_OUT, 'sitemap.xml'));
    assert.match(sitemap, new RegExp(`https://example\\.com/blog/posts/${publicListed[0].slug}\\.html`));
  }

  const generatedHtml = (await fs.readdir(SERVER_OUT, { recursive: true }))
    .filter((name) => name.endsWith('.html'));
  for (const relative of generatedHtml) {
    const html = await read(path.join(SERVER_OUT, relative));
    assert.equal(/href="(?:post|series|tag):/.test(html), false, `${relative}: 存在未展开的内部链接标记`);
  }

  process.stdout.write('\n✓ 全部测试通过\n');
  process.stdout.write(`  服务器构建 ${server.pages.length} 页，公开构建 ${github.pages.length} 页\n`);
  process.stdout.write(`  公开可索引 ${publicListed.length} 篇，受限 ${protectedPosts.length} 篇\n`);
  process.stdout.write(`  产物保留在 ${TEST_DIR}\n`);
}

main().catch((error) => {
  process.stderr.write(`\n✗ 测试失败：${error.message}\n`);
  if (process.env.DEBUG) process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
