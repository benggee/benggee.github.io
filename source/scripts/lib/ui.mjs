import {
  escapeAttr,
  escapeHtml,
  jsonForHtml,
} from './utils.mjs';

const ICONS = {
  search: '<circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4.5 4.5"></path>',
  moon: '<path d="M20 15.2A8.2 8.2 0 0 1 8.8 4a8.2 8.2 0 1 0 11.2 11.2Z"></path>',
  sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"></path>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"></path>',
  close: '<path d="m6 6 12 12M18 6 6 18"></path>',
  arrowRight: '<path d="M4 12h15"></path><path d="m13 6 6 6-6 6"></path>',
  arrowUpRight: '<path d="M7 17 17 7"></path><path d="M8 7h9v9"></path>',
  arrowDown: '<path d="M12 4v15"></path><path d="m6 13 6 6 6-6"></path>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1.5"></rect><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"></path>',
  rss: '<path d="M4 11a9 9 0 0 1 9 9"></path><path d="M4 4a16 16 0 0 1 16 16"></path><circle cx="5" cy="19" r="1" fill="currentColor" stroke="none"></circle>',
  github: '<path d="M9 19c-4.3 1.3-4.3-2.2-6-2.7m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.7 4.7 0 0 0-1.3-3.3 4.4 4.4 0 0 0-.1-3.3s-1.1-.3-3.5 1.3a12.2 12.2 0 0 0-6.4 0C6.3 2.9 5.2 3.2 5.2 3.2a4.4 4.4 0 0 0-.1 3.3A4.7 4.7 0 0 0 3.8 9.8c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V22"></path>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="1.5"></rect><path d="m4 7 8 6 8-6"></path>',
  clock: '<circle cx="12" cy="12" r="8.5"></circle><path d="M12 7v5l3.2 2"></path>',
  chevronDown: '<path d="m6 9 6 6 6-6"></path>',
  link: '<path d="M10 13a4.5 4.5 0 0 0 6.4 0l2.1-2.1a4.5 4.5 0 0 0-6.4-6.4L11 5.6"></path><path d="M14 11a4.5 4.5 0 0 0-6.4 0l-2.1 2.1a4.5 4.5 0 0 0 6.4 6.4l1.1-1.1"></path>',
  file: '<path d="M6 3h7l5 5v13H6z"></path><path d="M13 3v5h5"></path>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="1.5"></rect><path d="M16 8V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v10A1.5 1.5 0 0 0 6 17.5h2"></path>',
  check: '<path d="m4 12 5 5L20 6"></path>',
  quote: '<path d="M9 7H5v5h4v5H4"></path><path d="M19 7h-4v5h4v5h-5"></path>',
};

export function icon(name, className = '') {
  const body = ICONS[name];
  if (!body) throw new Error(`Unknown icon: ${name}`);
  const cls = className ? `icon ${className}` : 'icon';
  return `<svg class="${cls}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function logoMark() {
  return '<span class="brand-mark" aria-hidden="true"><span></span></span>';
}

const NAV = [
  { key: 'home', label: '首页', path: '' },
  { key: 'notes', label: '笔记', path: 'notes/' },
  { key: 'series', label: '系列', path: 'series/' },
  { key: 'archive', label: '归档', path: 'archive.html' },
  { key: 'about', label: '关于', path: 'about.html' },
];

function navItems(ctx, active) {
  return NAV.map((item) => {
    const current = item.key === active ? ' aria-current="page"' : '';
    const cls = item.key === active ? ' class="is-active"' : '';
    return `<a href="${ctx.url(item.path)}"${cls}${current}>${item.label}</a>`;
  }).join('');
}

export function siteHeader(ctx, active = '') {
  const searchLabel = '搜索';
  const fallback = `<noscript><nav class="noscript-nav" aria-label="站点导航">${NAV.map((item) => `<a href="${ctx.url(item.path)}">${item.label}</a>`).join('')}</nav></noscript>`;
  return `<header class="site-header" id="top">
  <div class="shell header-inner">
    <a class="brand" href="${ctx.url('')}" aria-label="${escapeAttr(ctx.config.title)} 首页">
      ${logoMark()}
      <span class="brand-copy">
        <strong>${escapeHtml(ctx.config.title)}</strong>
        <small>${escapeHtml(ctx.config.titleEn)}</small>
      </span>
    </a>
    <div class="header-right">
      <nav class="site-nav" id="site-nav" aria-label="主导航">${navItems(ctx, active)}</nav>
      <div class="header-actions">
        <button class="header-button search-open" type="button" data-search-open aria-label="${searchLabel}文章">
          ${icon('search')}<span class="search-open-label">${searchLabel}</span><kbd class="key-hint">/</kbd>
        </button>
        <button class="header-button icon-only theme-toggle" type="button" data-theme-toggle aria-label="切换深色模式" title="切换深色模式">
          <span class="theme-icon theme-icon-light">${icon('moon')}</span>
          <span class="theme-icon theme-icon-dark">${icon('sun')}</span>
        </button>
        <button class="header-button icon-only nav-toggle" type="button" data-nav-toggle aria-label="打开导航" aria-expanded="false" aria-controls="site-nav">
          <span class="nav-icon nav-icon-open">${icon('menu')}</span>
          <span class="nav-icon nav-icon-close">${icon('close')}</span>
        </button>
      </div>
    </div>
  </div>
</header>${fallback}`;
}

export function siteFooter(ctx) {
  const year = ctx.buildYear;
  const start = Number(ctx.config.startYear) || year;
  const range = start < year ? `${start}–${year}` : String(year);
  const email = ctx.config.email
    ? `<a href="mailto:${escapeAttr(ctx.config.email)}">${icon('mail')}<span>邮件</span></a>`
    : '';
  const github = ctx.config.github
    ? `<a href="${escapeAttr(ctx.config.github)}" target="_blank" rel="noopener noreferrer">${icon('github')}<span>GitHub</span></a>`
    : '';
  const legal = [
    ctx.config.icp
      ? `<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">${escapeHtml(ctx.config.icp)}</a>`
      : '',
    ctx.config.police
      ? `<a href="${escapeAttr(ctx.config.policeUrl || 'http://www.beian.gov.cn/')}" target="_blank" rel="noopener noreferrer">${escapeHtml(ctx.config.police)}</a>`
      : '',
  ].filter(Boolean).join('<span class="legal-sep" aria-hidden="true">·</span>');
  return `<footer class="site-footer">
  <div class="shell">
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="brand" href="${ctx.url('')}" aria-label="${escapeAttr(ctx.config.title)} 首页">
          ${logoMark()}
          <span class="brand-copy"><strong>${escapeHtml(ctx.config.title)}</strong><small>${escapeHtml(ctx.config.titleEn)}</small></span>
        </a>
        <p>${escapeHtml(ctx.config.tagline)}</p>
      </div>
      <nav class="footer-nav" aria-label="页脚导航">
        ${NAV.map((item) => `<a href="${ctx.url(item.path)}">${item.label}</a>`).join('')}
      </nav>
      <div class="footer-links">
        <a href="${ctx.url('feed.xml')}">${icon('rss')}<span>RSS</span></a>
        ${email}
        ${github}
      </div>
    </div>
    <div class="footer-bottom">
      <span>© ${range} ${escapeHtml(ctx.config.author)} · ${escapeHtml(ctx.config.title)}</span>
      <span>${escapeHtml(ctx.config.footerNote || '')}</span>
      <span class="footer-colophon">静态生成 · 无跟踪 · 无 Cookie</span>
    </div>
    ${legal ? `<div class="footer-legal">${legal}</div>` : ''}
  </div>
</footer>`;
}

export function searchDialog(ctx) {
  return `<dialog class="search-dialog" id="search-dialog" aria-labelledby="search-title">
  <div class="search-box">
    <div class="search-top">
      <span class="search-leading">${icon('search')}</span>
      <label class="sr-only" for="search-input" id="search-title">搜索文章</label>
      <input id="search-input" type="search" name="q" placeholder="搜索标题、标签或正文…" autocomplete="off" spellcheck="false" />
      <button class="search-close" type="button" data-search-close aria-label="关闭搜索">${icon('close')}</button>
    </div>
    <div class="search-status-row">
      <span class="search-status" id="search-status" aria-live="polite">输入关键词开始搜索</span>
      <span class="search-keys"><kbd>↑</kbd><kbd>↓</kbd> 选择 <kbd>Enter</kbd> 打开 <kbd>Esc</kbd> 关闭</span>
    </div>
    <ul class="search-results" id="search-results" aria-label="搜索结果"></ul>
    <div class="search-empty" id="search-empty" hidden>
      <span class="search-empty-mark">${icon('search')}</span>
      <p>没有找到相关文章。换一个词试试，或者去<a href="${ctx.url('archive.html')}" data-search-archive>归档</a>里翻翻。</p>
    </div>
    <div class="search-foot">
      <span>只索引公开文章，受限内容不会出现在这里。</span>
      <span class="search-brand">${escapeHtml(ctx.config.titleEn)}</span>
    </div>
  </div>
</dialog>`;
}

export function pageHead({ eyebrow = '', title, lede = '', meta = '' }) {
  return `<header class="page-head">
  <p class="eyebrow"><span class="eyebrow-line"></span>${escapeHtml(eyebrow)}</p>
  <h1>${escapeHtml(title)}</h1>
  ${lede ? `<p class="lede">${escapeHtml(lede)}</p>` : ''}
  ${meta ? `<div class="page-meta">${meta}</div>` : ''}
</header>`;
}

export function sectionHead({ eyebrow = '', title, href = '', linkLabel = '查看全部' }) {
  return `<div class="section-head">
  <div>
    ${eyebrow ? `<p class="eyebrow eyebrow-small"><span class="eyebrow-line"></span>${escapeHtml(eyebrow)}</p>` : ''}
    <h2>${escapeHtml(title)}</h2>
  </div>
  ${href ? `<a class="text-link" href="${href}">${escapeHtml(linkLabel)} ${icon('arrowRight')}</a>` : ''}
</div>`;
}

export function lockChip(info) {
  if (!info || !info.label || info.key === 'public') return '';
  return `<span class="lock-chip" title="需要${escapeAttr(info.label)}权限">${icon('lock')}<span>${escapeHtml(info.label)}</span></span>`;
}

export function breadcrumbs(items) {
  return `<nav class="breadcrumbs" aria-label="面包屑">${items.map((item, index) => {
    const separator = index === items.length - 1 ? '' : '<span class="crumb-sep" aria-hidden="true">/</span>';
    return item.href
      ? `<a href="${item.href}">${escapeHtml(item.label)}</a>${separator}`
      : `<span aria-current="page">${escapeHtml(item.label)}</span>${separator}`;
  }).join('')}</nav>`;
}

export function tagLinks(tags, ctx, className = 'tag') {
  return tags.map((tag) => {
    const item = ctx.tagByLabel.get(tag);
    if (!item) return '';
    return `<a class="${className}" href="${ctx.url(`tags/${item.slug}/`)}">#${escapeHtml(tag)}</a>`;
  }).join('');
}

export function emptyState(title, description, href = '', linkLabel = '') {
  return `<div class="empty-state">
    <span class="empty-mark" aria-hidden="true">${icon('file')}</span>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(description)}</p>
    ${href ? `<a class="text-link" href="${href}">${escapeHtml(linkLabel || '返回')} ${icon('arrowRight')}</a>` : ''}
  </div>`;
}

export function metaRow(parts) {
  return parts
    .filter(Boolean)
    .map((part) => `<span class="meta-item">${part}</span>`)
    .join('<span class="meta-sep" aria-hidden="true">·</span>');
}

export function layout(ctx, {
  title,
  documentTitle = '',
  description = '',
  path,
  active = '',
  bodyClass = '',
  main = '',
  robots = '',
  ogType = 'website',
  publishedTime = '',
  modifiedTime = '',
  jsonLd = null,
  readingProgress = false,
}) {
  const config = ctx.config;
  const pageUrl = ctx.canonical(path);
  const fullTitle = documentTitle || `${title} · ${config.title}`;
  const desc = description || config.description;
  const canonicalTag = pageUrl ? `<link rel="canonical" href="${escapeAttr(pageUrl)}" />` : '';
  const ogUrl = pageUrl ? `<meta property="og:url" content="${escapeAttr(pageUrl)}" />` : '';
  const ogImage = ctx.siteUrl ? `<meta property="og:image" content="${escapeAttr(`${ctx.siteUrl}${ctx.url('assets/og-default.svg')}`)}" />` : '';
  const articleMeta = ogType === 'article'
    ? `<meta property="article:published_time" content="${escapeAttr(publishedTime)}" />
    ${modifiedTime ? `<meta property="article:modified_time" content="${escapeAttr(modifiedTime)}" />` : ''}`
    : '';
  const robotsTag = robots ? `<meta name="robots" content="${escapeAttr(robots)}" />` : '';
  const themeColor = ctx.config.themeColor || '#f6f2ea';
  const ld = jsonLd
    ? `<script type="application/ld+json">${jsonForHtml(jsonLd)}</script>`
    : '';

  return `<!doctype html>
<html lang="${escapeAttr(config.lang || 'zh-CN')}" data-base="${escapeAttr(ctx.basePath)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="color-scheme" content="light dark" />
  <meta name="theme-color" content="${escapeAttr(themeColor)}" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" />
  <meta name="format-detection" content="telephone=no" />
  <meta name="generator" content="BENGGEE static blog" />
  <meta name="author" content="${escapeAttr(config.author)}" />
  ${robotsTag}
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeAttr(desc)}" />
  ${canonicalTag}
  <meta property="og:type" content="${escapeAttr(ogType)}" />
  <meta property="og:site_name" content="${escapeAttr(config.title)}" />
  <meta property="og:title" content="${escapeAttr(title)}" />
  <meta property="og:description" content="${escapeAttr(desc)}" />
  <meta property="og:locale" content="zh_CN" />
  ${ogUrl}
  ${ogImage}
  ${articleMeta}
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${escapeAttr(title)}" />
  <meta name="twitter:description" content="${escapeAttr(desc)}" />
  <link rel="icon" href="${ctx.url('assets/favicon.svg')}" type="image/svg+xml" />
  <link rel="alternate" type="application/rss+xml" title="${escapeAttr(config.title)} RSS" href="${ctx.url('feed.xml')}" />
  <script src="${ctx.url('assets/js/theme-init.js')}"></script>
  <script src="${ctx.url('assets/js/legacy-redirect.js')}"></script>
  <link rel="stylesheet" href="${ctx.url('assets/css/main.css')}" />
  ${ld}
</head>
<body class="${escapeAttr(bodyClass)}">
  <a class="skip-link" href="#main">跳到正文</a>
  ${readingProgress ? '<div class="reading-progress" aria-hidden="true"><span data-reading-progress></span></div>' : ''}
  ${siteHeader(ctx, active)}
  <main id="main" tabindex="-1">
    ${main}
  </main>
  ${siteFooter(ctx)}
  ${searchDialog(ctx)}
  <script src="${ctx.url('assets/js/main.js')}" defer></script>
</body>
</html>`;
}
