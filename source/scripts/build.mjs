import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assert,
  formatBuildTime,
  formatRfc822,
  log,
  normalizeBasePath,
  normalizeSiteUrl,
  parseArgs,
  readJson,
  truncate,
  warn,
  xmlEscape,
} from './lib/utils.mjs';
import { loadContent } from './lib/content.mjs';
import { processContent } from './lib/html.mjs';
import { generateNginxConfig } from './lib/nginx.mjs';
import {
  renderAbout,
  renderArchive,
  renderHome,
  renderNotes,
  renderNotFound,
  renderPost,
  renderSeriesIndex,
  renderSeriesPage,
  renderTagPage,
  renderTagsIndex,
  renderUnauthorized,
} from './lib/pages.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DEFAULT_OUT = 'dist';

function printHelp() {
  log(`用法：node scripts/build.mjs [选项]

  --target server|github   构建目标（默认 server）
  --out <目录>             输出目录（默认 dist）
  --base <路径>            站点子路径，例如 / 或 /blog/（也可用 SITE_BASE）
  --url <网址>             站点完整地址，例如 https://example.com（也可用 SITE_URL）
  --deploy-dir <目录>      Nginx 配置输出目录（默认 deploy/nginx）
  --check-links            构建后检查站内链接
  --help                   显示帮助

服务器构建会包含全部文章，并生成 Nginx 权限配置。
GitHub 构建只包含公开文章，不会把受限内容发布到 dist。`);
}

function parseBuildArgs() {
  const args = parseArgs();
  if (args.help) {
    printHelp();
    process.exit(0);
  }
  const target = String(args.target || 'server');
  assert(['server', 'github'].includes(target), '--target 只能是 server 或 github。');
  return {
    target,
    out: path.resolve(ROOT, String(args.out || DEFAULT_OUT)),
    deployDir: path.resolve(ROOT, String(args['deploy-dir'] || 'deploy/nginx')),
    base: args.base,
    url: args.url,
    checkLinks: Boolean(args['check-links']),
  };
}

async function writeFile(file, content) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content, 'utf8');
}

async function copyDir(from, to) {
  try {
    await fs.access(from);
  } catch {
    return false;
  }
  await fs.cp(from, to, { recursive: true });
  return true;
}

function buildContext({ config, permissions, content, target, basePath, siteUrl, buildDate }) {
  function url(input = '') {
    if (!input || input === '/') return basePath;
    return `${basePath}${String(input).replace(/^\/+/, '')}`;
  }

  function canonical(input = '') {
    if (!siteUrl) return '';
    return `${siteUrl}${url(input)}`;
  }

  return {
    config,
    permissions,
    content,
    target,
    basePath,
    siteUrl,
    buildDate,
    buildYear: Number(buildDate.slice(0, 4)),
    url,
    canonical,
    tagByLabel: content.tagByLabel,
    tagBySlug: content.tagBySlug,
  };
}

async function copyStaticAndAssets({ root, out, content, includedPosts, aboutPage }) {
  await copyDir(path.join(root, 'assets'), path.join(out, 'assets'));

  const owners = new Set(includedPosts.map((post) => post.slug));
  if (aboutPage) owners.add('about');
  const allOwners = new Set(content.posts.map((post) => post.slug));
  allOwners.add('about');
  for (const owner of owners) {
    const from = path.join(content.contentDir, 'files', owner);
    const to = path.join(out, 'files', owner);
    const copied = await copyDir(from, to);
    if (!copied) continue;
  }

  let entries = [];
  try {
    entries = await fs.readdir(path.join(content.contentDir, 'files'), { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    if (!allOwners.has(entry.name)) {
      warn(`忽略 content/files/${entry.name}：没有同名文章，也没有 about 页面。`);
    }
  }

  const staticDir = path.join(root, 'static');
  const copiedStatic = await copyDir(staticDir, out);
  if (copiedStatic) log('  已合并 static/ 中的自定义文件。');
}

function renderSearchIndex(ctx, posts) {
  return {
    generatedAt: new Date().toISOString(),
    count: posts.length,
    posts: posts.map((post) => ({
      title: post.title,
      url: post.url,
      summary: post.summary,
      tags: post.tags,
      date: post.date,
      type: post.type,
      chapter: post.chapter,
      series: post.seriesData ? post.seriesData.title : '',
      minutes: post.minutes,
      text: truncate(post.bodyText || post.summary, 4000),
    })),
  };
}

function renderFeed(ctx, posts) {
  const { config, siteUrl } = ctx;
  const link = (input) => ctx.canonical(input) || ctx.url(input);
  const latest = posts.slice(0, 20);
  const lastDate = latest[0]?.date || ctx.buildDate;
  const atom = siteUrl
    ? `  <atom:link href="${xmlEscape(link('feed.xml'))}" rel="self" type="application/rss+xml" />\n`
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEscape(config.title)}</title>
    <link>${xmlEscape(siteUrl || ctx.url(''))}</link>
    <description>${xmlEscape(config.description)}</description>
    <language>${xmlEscape(config.lang || 'zh-CN')}</language>
    <lastBuildDate>${formatRfc822(lastDate)}</lastBuildDate>
    <generator>BENGGEE static blog</generator>
${atom}${latest.map((post) => `    <item>
      <title>${xmlEscape(post.title)}</title>
      <link>${xmlEscape(link(`posts/${post.slug}.html`))}</link>
      <guid isPermaLink="true">${xmlEscape(link(`posts/${post.slug}.html`))}</guid>
      <pubDate>${formatRfc822(post.date)}</pubDate>
      <description>${xmlEscape(post.summary)}</description>
      ${post.tags.map((tag) => `<category>${xmlEscape(tag)}</category>`).join('')}
    </item>`).join('\n')}
  </channel>
</rss>
`;
}

function renderSitemap(ctx, { publicPosts, publicSeries, tags }) {
  if (!ctx.siteUrl) return '';
  const entries = new Map();
  const add = (input, lastmod) => {
    const loc = ctx.canonical(input);
    if (!loc) return;
    const existing = entries.get(loc);
    if (!existing || lastmod > existing) entries.set(loc, lastmod);
  };
  add('', ctx.buildDate);
  add('notes/', ctx.buildDate);
  add('series/', ctx.buildDate);
  add('archive.html', ctx.buildDate);
  add('tags/', ctx.buildDate);
  add('about.html', ctx.buildDate);
  for (const post of publicPosts) add(`posts/${post.slug}.html`, post.updated || post.date);
  for (const series of publicSeries) add(`series/${series.slug}/`, series.latestDate || series.startDate);
  for (const tag of tags) {
    if (tag.posts.some((post) => post.effectiveVisibility === 'public')) {
      add(`tags/${tag.slug}/`, ctx.buildDate);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...entries.entries()].map(([loc, lastmod]) => `  <url>
    <loc>${xmlEscape(loc)}</loc>
    <lastmod>${xmlEscape(lastmod)}</lastmod>
  </url>`).join('\n')}
</urlset>
`;
}

function renderRobots(ctx) {
  const lines = ['User-agent: *', 'Allow: /'];
  if (ctx.siteUrl) lines.push('', `Sitemap: ${ctx.canonical('sitemap.xml')}`);
  return `${lines.join('\n')}\n`;
}

function extractLinks(html) {
  const links = [];
  const re = /\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi;
  let match;
  while ((match = re.exec(html))) links.push(match[2]);
  return links;
}

async function checkLinks({ out, basePath, pages }) {
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const missing = [];
  for (const [pagePath, html] of Object.entries(pages)) {
    for (const raw of extractLinks(html)) {
      const link = raw.trim();
      if (!link || link.startsWith('#') || link.startsWith('//')) continue;
      if (/^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(link)) continue;
      if (!link.startsWith(normalizedBase) && link !== basePath) {
        missing.push({ page: pagePath, link, reason: '不是站内绝对路径' });
        continue;
      }
      let relative = link.slice(normalizedBase.length).split('#')[0].split('?')[0];
      try {
        relative = decodeURIComponent(relative);
      } catch {
        // keep
      }
      if (!relative) relative = 'index.html';
      if (relative.endsWith('/')) relative += 'index.html';
      const target = path.resolve(out, relative);
      if (target !== path.resolve(out) && !target.startsWith(`${path.resolve(out)}${path.sep}`)) {
        missing.push({ page: pagePath, link, reason: '路径越界' });
        continue;
      }
      try {
        const stat = await fs.stat(target);
        if (!stat.isFile()) missing.push({ page: pagePath, link, reason: '不是文件' });
      } catch {
        missing.push({ page: pagePath, link, reason: '文件不存在' });
      }
    }
  }
  return missing;
}

export async function build(options = {}) {
  const args = {
    ...parseBuildArgs(),
    ...options,
  };
  const target = args.target || 'server';
  const out = args.out || path.resolve(ROOT, DEFAULT_OUT);
  const deployDir = args.deployDir || path.resolve(ROOT, 'deploy/nginx');

  const config = await readJson(path.join(ROOT, 'site.config.json'));
  const permissions = await readJson(path.join(ROOT, 'permissions.json'));
  const basePath = normalizeBasePath(args.base ?? process.env.SITE_BASE ?? config.basePath ?? '/');
  const siteUrl = normalizeSiteUrl(args.url ?? process.env.SITE_URL ?? config.url ?? '');
  const buildDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: config.timezone || 'Asia/Shanghai',
  }).format(new Date());

  if (!siteUrl) {
    warn('site.config.json 的 url 为空，也不会使用 SITE_URL；将省略 canonical、sitemap 与绝对订阅链接。');
  }
  if (target === 'server' && basePath !== '/') {
    warn('服务器构建建议使用 --base /；生成的 Nginx 权限路径按站点根目录书写。');
  }

  log(`${config.title} · 构建开始（${target === 'server' ? '服务器 / 含权限' : 'GitHub Pages / 仅公开'}）`);
  const content = await loadContent(ROOT, permissions);
  for (const warning of content.warnings) warn(warning);

  const includedSeries = content.series.filter((series) => {
    if (target === 'server') return true;
    return series.visibility.key === 'public';
  });
  const includedSeriesSlugs = new Set(includedSeries.map((series) => series.slug));
  const includedPosts = content.posts.filter((post) => {
    if (target === 'server') return true;
    if (post.effectiveVisibility !== 'public') return false;
    if (post.seriesData && !includedSeriesSlugs.has(post.seriesData.slug)) return false;
    return true;
  });
  const includedPostSlugs = new Set(includedPosts.map((post) => post.slug));
  const excludedCount = content.posts.length - includedPosts.length;

  for (const series of content.series) {
    series.visibleChapters = series.chapters.filter((post) => includedPostSlugs.has(post.slug));
    series.hiddenCount = series.chapters.length - series.visibleChapters.length;
  }
  const visibleSeries = content.series.filter((series) => series.visibleChapters.length > 0);

  for (const tag of content.tags) {
    tag.posts = tag.posts.filter((post) => includedPostSlugs.has(post.slug) && post.listed);
    tag.visible = tag.posts.length > 0;
  }
  const visibleTags = content.tags.filter((tag) => tag.visible);

  const ctx = buildContext({
    config, permissions, content, target, basePath, siteUrl, buildDate,
  });

  for (const post of includedPosts) {
    post.url = ctx.url(`posts/${post.slug}.html`);
    for (const download of post.downloads) download.href = ctx.url(download.file);
    const processed = processContent(post.body, {
      file: post.file,
      ownerSlug: post.slug,
      url: ctx.url,
      availableFiles: content.availableFiles,
      postsBySlug: new Map(content.posts.map((item) => [item.slug, item])),
      includedPostSlugs,
      seriesBySlug: content.seriesBySlug,
      includedSeriesSlugs: new Set(visibleSeries.map((item) => item.slug)),
      tagByLabel: content.tagByLabel,
      tagBySlug: content.tagBySlug,
    });
    post.bodyHtml = processed.html;
    post.toc = processed.toc;
    post.bodyText = processed.text;
    post.minutes = Math.max(1, Math.round((processed.text.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length / 320
      + (processed.text.match(/[A-Za-z0-9]+/g) || []).length / 200));
  }

  const aboutPage = content.pages.find((page) => page.key === 'about');
  if (aboutPage) {
    const processed = processContent(aboutPage.body, {
      file: aboutPage.file,
      ownerSlug: 'about',
      url: ctx.url,
      availableFiles: content.availableFiles,
      postsBySlug: new Map(content.posts.map((item) => [item.slug, item])),
      includedPostSlugs,
      seriesBySlug: content.seriesBySlug,
      includedSeriesSlugs: new Set(visibleSeries.map((item) => item.slug)),
      tagByLabel: content.tagByLabel,
      tagBySlug: content.tagBySlug,
    });
    aboutPage.bodyHtml = processed.html;
    aboutPage.toc = processed.toc;
  }

  const listedPosts = includedPosts
    .filter((post) => post.listed)
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh'));
  const listedNotes = listedPosts.filter((post) => post.type === 'note');
  const publicListedPosts = listedPosts.filter((post) => post.effectiveVisibility === 'public');
  const publicSeries = visibleSeries.filter((series) => series.visibility.key === 'public');
  const latestDate = listedPosts[0]?.date || buildDate;

  const noteTags = visibleTags
    .map((tag) => ({
      label: tag.label,
      slug: tag.slug,
      count: tag.posts.filter((post) => post.type === 'note').length,
    }))
    .filter((tag) => tag.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh'));

  const pages = {};
  const writePage = async (relative, html) => {
    pages[relative] = html;
    await writeFile(path.join(out, relative), html);
  };

  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(out, { recursive: true });

  await writePage('index.html', renderHome(ctx, {
    latest: listedPosts.slice(0, Number(config.home?.latestCount) || 5),
    series: visibleSeries,
    ongoingSeries: visibleSeries.find((series) => series.status === 'ongoing') || visibleSeries[0] || null,
    stats: {
      posts: listedPosts.length,
      series: visibleSeries.length,
    },
    latestDate,
  }));

  await writePage('notes/index.html', renderNotes(ctx, {
    notes: listedNotes,
    noteTags,
  }));

  await writePage('series/index.html', renderSeriesIndex(ctx, {
    series: visibleSeries,
  }));

  for (const [index, series] of visibleSeries.entries()) {
    await writePage(`series/${series.slug}/index.html`, renderSeriesPage(ctx, {
      series,
      chapters: series.visibleChapters,
      chapterIndex: index + 1,
      hiddenCount: target === 'github' ? series.hiddenCount : 0,
    }));
  }

  for (const post of includedPosts) {
    const series = post.seriesData && includedSeriesSlugs.has(post.seriesData.slug) ? post.seriesData : null;
    const chapters = series ? series.visibleChapters : [];
    await writePage(`posts/${post.slug}.html`, renderPost(ctx, {
      post,
      series,
      chapters,
      hiddenCount: series && target === 'github' ? series.hiddenCount : 0,
    }));
  }

  await writePage('archive.html', renderArchive(ctx, { posts: listedPosts }));
  await writePage('tags/index.html', renderTagsIndex(ctx, { tags: visibleTags }));
  for (const tag of visibleTags) {
    await writePage(`tags/${tag.slug}/index.html`, renderTagPage(ctx, { tag }));
  }
  if (aboutPage) {
    await writePage('about.html', renderAbout(ctx, { about: aboutPage }));
  }
  await writePage('404.html', renderNotFound(ctx));
  await writePage('401.html', renderUnauthorized(ctx));

  await writeFile(path.join(out, 'search-index.json'), `${JSON.stringify(renderSearchIndex(ctx, publicListedPosts), null, 2)}\n`);
  await writeFile(path.join(out, 'feed.xml'), renderFeed(ctx, publicListedPosts));
  await writeFile(path.join(out, 'robots.txt'), renderRobots(ctx));
  const sitemap = renderSitemap(ctx, {
    publicPosts: publicListedPosts,
    publicSeries,
    tags: visibleTags,
  });
  if (sitemap) await writeFile(path.join(out, 'sitemap.xml'), sitemap);
  await writeFile(path.join(out, '.nojekyll'), '');

  await copyStaticAndAssets({
    root: ROOT,
    out,
    content,
    includedPosts,
    aboutPage,
  });

  if (target === 'server') {
    const { config: accessConfig, accessMap } = generateNginxConfig(content, permissions, { basePath });
    await writeFile(path.join(deployDir, 'access.conf'), accessConfig);
    await writeFile(path.join(deployDir, 'access-map.json'), `${JSON.stringify(accessMap, null, 2)}\n`);
  }

  if (args.checkLinks) {
    const missing = await checkLinks({ out, basePath, pages });
    if (missing.length) {
      const details = missing.slice(0, 30).map((item) => `  ${item.page} → ${item.link}（${item.reason}）`).join('\n');
      throw new Error(`发现 ${missing.length} 个失效的站内链接：\n${details}`);
    }
    log(`  ✓ 站内链接检查通过（${Object.keys(pages).length} 个页面）`);
  }

  const publicCount = publicListedPosts.length;
  const protectedCount = content.posts.filter((post) => post.isProtected).length;
  log('');
  log(`✓ 构建完成 → ${out}`);
  log(`  页面 ${Object.keys(pages).length} 个 · 文章 ${includedPosts.length} 篇（公开可索引 ${publicCount} 篇）`);
  log(`  系列 ${visibleSeries.length} 个 · 标签 ${visibleTags.length} 个 · 构建时间 ${formatBuildTime()}`);
  if (excludedCount > 0) log(`  已从公开构建排除 ${excludedCount} 篇受限文章。`);
  if (target === 'server') {
    log(`  受限文章 ${protectedCount} 篇 → ${path.join(deployDir, 'access.conf')}`);
    log(`  Nginx 访问映射 → ${path.join(deployDir, 'access-map.json')}`);
  }

  return {
    out,
    deployDir,
    target,
    basePath,
    siteUrl,
    pages: Object.keys(pages),
    includedPosts,
    excludedCount,
    protectedCount,
    visibleSeries,
    visibleTags,
    publicListedPosts,
    accessRules: target === 'server' ? generateNginxConfig(content, permissions, { basePath }).rules : [],
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  build().catch((error) => {
    process.stderr.write(`\n构建失败：${error.message}\n`);
    if (process.env.DEBUG) process.stderr.write(`${error.stack}\n`);
    process.exitCode = 1;
  });
}
