import {
  escapeHtml,
  formatDateCN,
  formatDateDot,
  formatMonthCN,
} from './utils.mjs';
import {
  icon,
  layout,
  metaRow,
  pageHead,
  sectionHead,
  lockChip,
  breadcrumbs,
} from './ui.mjs';
import {
  archiveList,
  articleTags,
  chapterList,
  chapterPager,
  downloadList,
  mobileToc,
  postList,
  seriesGrid,
  seriesRail,
  tocNav,
} from './parts.mjs';

function heroSide(series, ctx) {
  if (!series) return '';
  const chapters = series.visibleChapters || series.chapters;
  const latest = chapters[chapters.length - 1];
  return `<aside class="hero-side" aria-label="正在连载">
    <div class="hero-side__top">
      <span class="mono-label">NOW SERIALIZING</span>
      <span class="hero-side__status"><i></i>${series.status === 'complete' ? '已完结' : '连载中'}</span>
    </div>
    <a class="hero-side__title" href="${ctx.url(`series/${series.slug}/`)}">${escapeHtml(series.title)}${lockChip(series.visibility.isProtected ? series.visibility : null)}</a>
    <p class="hero-side__desc">${escapeHtml(series.description)}</p>
    <div class="hero-side__foot">
      <span>第 ${latest.chapter} 章 · ${formatMonthCN(latest.date)}</span>
      <span class="hero-side__arrow" aria-hidden="true">${icon('arrowUpRight')}</span>
    </div>
    <a class="hero-side__cover" href="${ctx.url(`series/${series.slug}/`)}" aria-label="阅读系列：${escapeHtml(series.title)}"></a>
  </aside>`;
}

export function renderHome(ctx, {
  latest,
  series,
  ongoingSeries,
  stats,
  latestDate,
}) {
  const config = ctx.config;
  const headline = (config.home?.headline || [config.tagline])
    .map((line) => escapeHtml(line))
    .join('<br />');
  const latestCount = latest.length;
  return layout(ctx, {
    title: `${config.title} — ${config.tagline}`,
    documentTitle: `${config.title} · ${config.titleEn}`,
    description: config.description,
    path: '',
    active: 'home',
    bodyClass: 'page-home',
    main: `<div class="shell">
      <section class="hero">
        <div class="hero-grid">
          <div class="hero-main">
            <p class="eyebrow"><span class="eyebrow-line"></span>${escapeHtml(config.home?.eyebrow || 'Notes · Series')}</p>
            <h1 class="hero-title">${headline}</h1>
            <p class="lede hero-lede">${escapeHtml(config.home?.intro || config.description)}</p>
            <div class="hero-actions">
              <a class="button button--primary" href="${ctx.url('notes/')}">开始阅读 ${icon('arrowRight')}</a>
              <a class="text-link" href="${ctx.url('series/')}">浏览系列 ${icon('arrowRight')}</a>
            </div>
            <p class="hero-meta">${stats.posts} 篇文字 · ${stats.series} 个系列 · 最近更新 ${formatDateDot(latestDate)}</p>
          </div>
          ${heroSide(ongoingSeries, ctx)}
        </div>
      </section>

      <section class="home-section">
        ${sectionHead({ eyebrow: 'Recent', title: '最近更新', href: ctx.url('notes/'), linkLabel: '全部笔记' })}
        ${latestCount ? postList(latest, ctx, { showYear: true }) : '<p class="muted">还没有公开文章。</p>'}
      </section>

      ${series.length ? `<section class="home-section home-series">
        ${sectionHead({ eyebrow: 'Series', title: '系列', href: ctx.url('series/'), linkLabel: '全部系列' })}
        ${seriesGrid(series, ctx)}
      </section>` : ''}

      <section class="home-about">
        <div class="home-about__label">
          <p class="eyebrow eyebrow-small"><span class="eyebrow-line"></span>About</p>
          <span class="home-about__number">01</span>
        </div>
        <div class="home-about__body">
          <h2>${escapeHtml(config.home?.aboutTitle || `${config.author}，写字与做界面。`)}</h2>
          <p>${escapeHtml(config.home?.about || '')}</p>
          <a class="text-link" href="${ctx.url('about.html')}">关于我 ${icon('arrowRight')}</a>
        </div>
      </section>
    </div>`,
  });
}

export function renderNotes(ctx, { notes, noteTags }) {
  const activeTags = noteTags.filter((tag) => tag.count > 0);
  return layout(ctx, {
    title: '笔记',
    documentTitle: `笔记 · ${ctx.config.title}`,
    description: ctx.config.notes?.intro || '随时记录的想法、片段，与还没有长成系列的笔记。',
    path: 'notes/',
    active: 'notes',
    bodyClass: 'page-notes',
    main: `<div class="shell">
      ${pageHead({
        eyebrow: 'Notes',
        title: '笔记',
        lede: ctx.config.notes?.intro || '随时记录的想法、片段，与还没有长成系列的东西。它们不必完整，但值得留下。',
        meta: `<span>${notes.length} 篇</span><span class="meta-sep" aria-hidden="true">·</span><span>按时间倒序</span>`,
      })}
      <div class="notes-toolbar">
        <div class="filter-bar" role="group" aria-label="按标签筛选笔记">
          <button class="filter-chip is-active" type="button" data-filter="all">全部 <span>${notes.length}</span></button>
          ${activeTags.map((tag) => `<button class="filter-chip" type="button" data-filter="${escapeHtml(tag.slug)}">${escapeHtml(tag.label)} <span>${tag.count}</span></button>`).join('')}
        </div>
        <p class="filter-status" id="filter-status" aria-live="polite">显示 ${notes.length} 篇</p>
      </div>
      <div data-note-list>
        ${notes.length ? postList(notes, ctx, { showYear: true, showTags: true }) : '<p class="muted">还没有笔记。</p>'}
      </div>
      <div class="empty-state" id="notes-empty" hidden>
        <span class="empty-mark" aria-hidden="true">${icon('file')}</span>
        <h2>这个标签下还没有笔记</h2>
        <p>换一个标签看看，或者回到全部笔记。</p>
      </div>
    </div>`,
  });
}

export function renderSeriesIndex(ctx, { series }) {
  return layout(ctx, {
    title: '系列',
    documentTitle: `系列 · ${ctx.config.title}`,
    description: ctx.config.series?.intro || '成组写作的系列文章：按章节顺序阅读，也可以从任意一章开始。',
    path: 'series/',
    active: 'series',
    bodyClass: 'page-series',
    main: `<div class="shell">
      ${pageHead({
        eyebrow: 'Series',
        title: '系列',
        lede: ctx.config.series?.intro || '有些话题值得慢慢写。这里是由若干章节组成的系列，按顺序读，或者从感兴趣的一章开始。',
        meta: `<span>${series.length} 个系列</span><span class="meta-sep" aria-hidden="true">·</span><span>每一章都可以独立阅读</span>`,
      })}
      ${series.length ? seriesGrid(series, ctx) : '<p class="muted">还没有系列。</p>'}
    </div>`,
  });
}

export function renderSeriesPage(ctx, {
  series,
  chapters,
  chapterIndex,
  hiddenCount,
}) {
  const first = chapters[0];
  const totalMinutes = chapters.reduce((sum, item) => sum + item.minutes, 0);
  const status = series.status === 'complete' ? '已完结' : '连载中';
  return layout(ctx, {
    title: series.title,
    documentTitle: `${series.title} · 系列 · ${ctx.config.title}`,
    description: series.description,
    path: `series/${series.slug}/`,
    active: 'series',
    bodyClass: 'page-series-detail',
    robots: series.visibility.isProtected ? 'noindex, nofollow' : '',
    main: `<div class="shell">
      <div class="series-hero">
        <nav class="breadcrumbs" aria-label="面包屑">
          <a href="${ctx.url('')}">首页</a><span class="crumb-sep" aria-hidden="true">/</span>
          <a href="${ctx.url('series/')}">系列</a><span class="crumb-sep" aria-hidden="true">/</span>
          <span aria-current="page">${escapeHtml(series.title)}</span>
        </nav>
        <p class="eyebrow"><span class="eyebrow-line"></span>Series ${String(chapterIndex).padStart(2, '0')} · ${status}</p>
        <h1>${escapeHtml(series.title)}</h1>
        <p class="lede">${escapeHtml(series.description)}</p>
        <div class="series-hero__meta">
          <span>${chapters.length} 章</span>
          <span>约 ${totalMinutes} 分钟</span>
          <span>始于 ${formatMonthCN(series.startDate)}</span>
          ${lockChip(series.visibility.isProtected ? series.visibility : null)}
        </div>
        ${first ? `<a class="button button--primary" href="${first.url}">从第一章开始 ${icon('arrowRight')}</a>` : ''}
      </div>
      ${hiddenCount > 0 ? `<p class="build-note">${icon('lock')} 当前构建面向公开站点，已省略 ${hiddenCount} 个受限章节。服务器构建会显示完整目录。</p>` : ''}
      <section class="series-chapters" aria-labelledby="chapters-title">
        <div class="section-head section-head--compact">
          <div><p class="eyebrow eyebrow-small"><span class="eyebrow-line"></span>Contents</p><h2 id="chapters-title">章节目录</h2></div>
          <span class="muted">${chapters.length} 章</span>
        </div>
        ${chapterList(series, ctx, chapters)}
      </section>
      <div class="series-foot">
        <a class="text-link" href="${ctx.url('series/')}">${icon('arrowRight')} 返回全部系列</a>
      </div>
    </div>`,
  });
}

export function renderPost(ctx, { post, series, chapters, hiddenCount }) {
  const isSeries = Boolean(series);
  const showRail = isSeries || post.toc.length >= 2;
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.summary,
    datePublished: post.date,
    dateModified: post.updated,
    author: { '@type': 'Person', name: ctx.config.author },
    publisher: { '@type': 'Organization', name: ctx.config.title },
    inLanguage: ctx.config.lang,
    articleSection: post.tags,
    ...(ctx.siteUrl ? { mainEntityOfPage: ctx.canonical(`posts/${post.slug}.html`) } : {}),
  };

  const crumbs = [
    { label: '首页', href: ctx.url('') },
    isSeries
      ? { label: series.title, href: ctx.url(`series/${series.slug}/`) }
      : { label: '笔记', href: ctx.url('notes/') },
    { label: post.title },
  ];

  const body = `<div class="shell">
    ${mobileToc(series, post, chapters, ctx, { toc: post.toc, hiddenCount })}
    <div class="article-layout${showRail ? ' has-rail' : ' is-single'}">
      <article class="article">
        <header class="article-head">
          ${breadcrumbs(crumbs)}
          <p class="eyebrow"><span class="eyebrow-line"></span>${isSeries ? `第 ${post.chapter} 章 · ${escapeHtml(series.title)}` : '笔记'}</p>
          <h1>${escapeHtml(post.title)}</h1>
          <p class="article-summary">${escapeHtml(post.summary)}</p>
          <div class="article-meta">
            ${metaRow([
              `<time datetime="${post.date}">${formatDateCN(post.date)}</time>`,
              `<span>${post.minutes} 分钟阅读</span>`,
              isSeries ? `<a href="${ctx.url(`series/${series.slug}/`)}">${escapeHtml(series.title)} · 第 ${post.chapter} 章</a>` : '',
              lockChip(post.effectiveRealm),
            ])}
          </div>
        </header>
        <div class="prose">
          ${post.bodyHtml}
        </div>
        ${downloadList(post.downloads)}
        ${isSeries ? chapterPager(series, post, chapters, ctx) : ''}
        <footer class="article-foot">
          <div class="end-mark" aria-hidden="true"><span></span><span></span><span></span></div>
          <div class="article-foot__row">
            ${articleTags(post, ctx)}
            <a class="text-link article-return" href="${isSeries ? ctx.url(`series/${series.slug}/`) : ctx.url('notes/')}">${isSeries ? '返回系列' : '更多笔记'} ${icon('arrowRight')}</a>
          </div>
          <p class="article-colophon">写于 ${formatDateDot(post.date)}${post.updated !== post.date ? `，最后修改于 ${formatDateDot(post.updated)}` : ''}。文中内容仅代表个人当时的理解。</p>
        </footer>
      </article>
      ${showRail ? `<aside class="article-rail" aria-label="${isSeries ? '系列目录与本页目录' : '本页目录'}">
        ${isSeries
          ? seriesRail(series, post, chapters, ctx, { toc: post.toc, hiddenCount })
          : tocNav(post.toc, { label: '本文目录', className: 'toc toc--rail' })}
      </aside>` : ''}
    </div>
  </div>`;

  return layout(ctx, {
    title: post.title,
    documentTitle: `${post.title} · ${ctx.config.title}`,
    description: post.summary,
    path: `posts/${post.slug}.html`,
    active: isSeries ? 'series' : 'notes',
    bodyClass: `page-post${isSeries ? ' page-chapter' : ' page-note'}`,
    robots: post.isProtected ? 'noindex, nofollow' : '',
    ogType: 'article',
    publishedTime: post.date,
    modifiedTime: post.updated,
    readingProgress: true,
    jsonLd: articleJsonLd,
    main: body,
  });
}

export function renderArchive(ctx, { posts }) {
  return layout(ctx, {
    title: '归档',
    documentTitle: `归档 · ${ctx.config.title}`,
    description: ctx.config.archive?.intro || '按年份浏览全部笔记与系列章节。',
    path: 'archive.html',
    active: 'archive',
    bodyClass: 'page-archive',
    main: `<div class="shell">
      ${pageHead({
        eyebrow: 'Archive',
        title: '归档',
        lede: ctx.config.archive?.intro || '所有公开文字，按年份放在一起。笔记是零散的，系列章节按顺序排列。',
        meta: `<span>${posts.length} 篇</span><span class="meta-sep" aria-hidden="true">·</span><span>${new Set(posts.map((item) => item.date.slice(0, 4))).size} 个年份</span>`,
      })}
      ${posts.length ? archiveList(posts, ctx) : '<p class="muted">还没有文章。</p>'}
    </div>`,
  });
}

export function renderTagsIndex(ctx, { tags }) {
  return layout(ctx, {
    title: '标签',
    documentTitle: `标签 · ${ctx.config.title}`,
    description: ctx.config.tags?.intro || '按标签浏览文章。',
    path: 'tags/',
    active: '',
    bodyClass: 'page-tags',
    main: `<div class="shell">
      ${pageHead({
        eyebrow: 'Index',
        title: '标签',
        lede: ctx.config.tags?.intro || '一些反复出现的词。它们不是分类，只是阅读时可以抓住的线头。',
        meta: `<span>${tags.length} 个标签</span>`,
      })}
      <div class="tag-grid">
        ${tags.map((tag) => `<a class="tag-card" href="${ctx.url(`tags/${tag.slug}/`)}">
          <span class="tag-card__hash">#</span>
          <strong>${escapeHtml(tag.label)}</strong>
          <small>${tag.posts.length} 篇</small>
          <span class="tag-card__arrow" aria-hidden="true">${icon('arrowUpRight')}</span>
        </a>`).join('')}
      </div>
    </div>`,
  });
}

export function renderTagPage(ctx, { tag }) {
  return layout(ctx, {
    title: `标签：${tag.label}`,
    documentTitle: `标签：${tag.label} · ${ctx.config.title}`,
    description: `带有「${tag.label}」标签的笔记与系列章节。`,
    path: `tags/${tag.slug}/`,
    active: '',
    bodyClass: 'page-tag',
    main: `<div class="shell">
      <nav class="breadcrumbs" aria-label="面包屑">
        <a href="${ctx.url('')}">首页</a><span class="crumb-sep" aria-hidden="true">/</span>
        <a href="${ctx.url('tags/')}">标签</a><span class="crumb-sep" aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(tag.label)}</span>
      </nav>
      ${pageHead({
        eyebrow: 'Tag',
        title: `#${tag.label}`,
        lede: `带有这个标签的 ${tag.posts.length} 篇文字。`,
        meta: `<a class="text-link" href="${ctx.url('tags/')}">全部标签 ${icon('arrowRight')}</a>`,
      })}
      ${postList(tag.posts, ctx, { showYear: true, showTags: true })}
    </div>`,
  });
}

export function renderAbout(ctx, { about }) {
  return layout(ctx, {
    title: about.title,
    documentTitle: `${about.title} · ${ctx.config.title}`,
    description: about.summary || ctx.config.description,
    path: 'about.html',
    active: 'about',
    bodyClass: 'page-about',
    main: `<div class="shell">
      ${pageHead({
        eyebrow: about.eyebrow,
        title: about.title,
        lede: about.summary,
      })}
      <div class="about-layout">
        <article class="prose about-prose">${about.bodyHtml}</article>
        <aside class="about-aside" aria-label="站点信息">
          <div class="about-card">
            <p class="rail-label">Colophon</p>
            <dl>
              <div><dt>作者</dt><dd>${escapeHtml(ctx.config.author)}</dd></div>
              <div><dt>站点</dt><dd>${escapeHtml(ctx.config.title)} · ${escapeHtml(ctx.config.titleEn)}</dd></div>
              <div><dt>生成</dt><dd>零依赖 Node 静态构建</dd></div>
              <div><dt>排版</dt><dd>系统字体 · 居中阅读栏</dd></div>
              <div><dt>更新</dt><dd>${formatDateDot(ctx.buildDate)}</dd></div>
            </dl>
          </div>
          <div class="about-links">
            ${ctx.config.email ? `<a href="mailto:${escapeHtml(ctx.config.email)}">${icon('mail')} ${escapeHtml(ctx.config.email)}</a>` : ''}
            ${ctx.config.github ? `<a href="${escapeHtml(ctx.config.github)}" target="_blank" rel="noopener noreferrer">${icon('github')} GitHub</a>` : ''}
            <a href="${ctx.url('feed.xml')}">${icon('rss')} RSS 订阅</a>
          </div>
          <p class="about-note">本站不加载第三方脚本，不设置 Cookie，也不统计访问。</p>
        </aside>
      </div>
    </div>`,
  });
}

export function renderNotFound(ctx) {
  return layout(ctx, {
    title: '页面未找到',
    documentTitle: `页面未找到 · ${ctx.config.title}`,
    description: '这个页面不存在，可能已经被移动或删除。',
    path: '404.html',
    active: '',
    bodyClass: 'page-error',
    robots: 'noindex, nofollow',
    main: `<div class="shell">
      <div class="error-page">
        <p class="error-code">404</p>
        <p class="eyebrow"><span class="eyebrow-line"></span>Lost page</p>
        <h1>这一页不在纸上。</h1>
        <p class="lede">链接可能已经失效，或者文章被移到了别处。回到首页，或者去笔记里翻翻。</p>
        <div class="error-actions">
          <a class="button button--primary" href="${ctx.url('')}">回到首页 ${icon('arrowRight')}</a>
          <a class="text-link" href="${ctx.url('notes/')}">浏览笔记 ${icon('arrowRight')}</a>
        </div>
      </div>
    </div>`,
  });
}

export function renderUnauthorized(ctx) {
  return layout(ctx, {
    title: '需要访问权限',
    documentTitle: `需要访问权限 · ${ctx.config.title}`,
    description: '这篇文章需要登录后才能阅读。',
    path: '401.html',
    active: '',
    bodyClass: 'page-error',
    robots: 'noindex, nofollow',
    main: `<div class="shell">
      <div class="error-page">
        <p class="error-code">401</p>
        <p class="eyebrow"><span class="eyebrow-line"></span>Members only</p>
        <h1>这页纸需要一把钥匙。</h1>
        <p class="lede">你访问的内容属于受限文章。输入正确的账号密码后刷新页面即可阅读；如果还没有访问权限，可以联系站点作者。</p>
        <div class="error-actions">
          <a class="button button--primary" href="${ctx.url('')}">回到首页 ${icon('arrowRight')}</a>
          ${ctx.config.email ? `<a class="text-link" href="mailto:${escapeHtml(ctx.config.email)}">联系作者 ${icon('arrowRight')}</a>` : ''}
        </div>
      </div>
    </div>`,
  });
}
