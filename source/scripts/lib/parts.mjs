import {
  escapeHtml,
  formatDateDot,
  formatMonthDay,
  pad2,
} from './utils.mjs';
import { icon, lockChip, tagLinks } from './ui.mjs';

export function typeLabel(post) {
  if (post.type === 'note') return '笔记';
  return `系列 · 第 ${post.chapter} 章`;
}

export function postRow(post, ctx, {
  showYear = false,
  showTags = false,
  showType = true,
} = {}) {
  const tags = post.tags.map((tag) => ctx.tagByLabel.get(tag)).filter(Boolean);
  const dataTags = tags.map((tag) => tag.slug).join(' ');
  const seriesName = post.seriesData ? post.seriesData.title : '';
  return `<li class="post-row${post.isProtected ? ' is-protected' : ''}" data-post-item data-tags="${escapeHtml(dataTags)}" data-type="${post.type}">
  <time class="post-row__date" datetime="${post.date}">
    ${showYear ? `<span class="post-row__year">${post.date.slice(0, 4)}</span>` : ''}
    <span class="post-row__md">${formatMonthDay(post.date)}</span>
  </time>
  <div class="post-row__body">
    ${showType ? `<p class="post-row__kicker">${escapeHtml(typeLabel(post))}${seriesName ? ` · ${escapeHtml(seriesName)}` : ''}</p>` : ''}
    <h3 class="post-row__title"><a href="${post.url}">${escapeHtml(post.title)}</a>${lockChip(post.effectiveRealm)}</h3>
    <p class="post-row__summary">${escapeHtml(post.summary)}</p>
    ${showTags && tags.length ? `<div class="post-row__tags">${tags.map((tag) => `<a href="${ctx.url(`tags/${tag.slug}/`)}">#${escapeHtml(tag.label)}</a>`).join('')}</div>` : ''}
  </div>
  <span class="post-row__arrow" aria-hidden="true">${icon('arrowUpRight')}</span>
</li>`;
}

export function postList(posts, ctx, options = {}) {
  return `<ol class="post-list">${posts.map((post) => postRow(post, ctx, options)).join('')}</ol>`;
}

export function seriesCard(series, ctx, index) {
  const complete = series.status === 'complete';
  const chapters = series.visibleChapters || series.chapters;
  const latest = chapters[chapters.length - 1]?.date || series.startDate;
  return `<article class="series-card${series.visibility.isProtected ? ' is-protected' : ''}">
  <div class="series-card__top">
    <span class="series-card__index">SERIES ${pad2(index + 1)}</span>
    <span class="series-status ${complete ? 'is-complete' : ''}"><i></i>${complete ? '已完结' : '连载中'}</span>
  </div>
  <h3 class="series-card__title"><a href="${ctx.url(`series/${series.slug}/`)}">${escapeHtml(series.title)}</a>${lockChip(series.visibility.isProtected ? series.visibility : null)}</h3>
  <p class="series-card__desc">${escapeHtml(series.description)}</p>
  <div class="series-card__tags">${series.tags.slice(0, 3).map((tag) => {
    const item = ctx.tagByLabel.get(tag);
    return item ? `<a href="${ctx.url(`tags/${item.slug}/`)}">#${escapeHtml(tag)}</a>` : '';
  }).join('')}</div>
  <div class="series-card__foot">
    <span>${chapters.length} 章</span>
    <span class="series-card__dots" aria-hidden="true">${chapters.map(() => '<i></i>').join('')}</span>
    <span>更新至 ${formatDateDot(latest)}</span>
    <span class="series-card__arrow" aria-hidden="true">${icon('arrowUpRight')}</span>
  </div>
  <a class="series-card__cover-link" href="${ctx.url(`series/${series.slug}/`)}" aria-label="阅读系列：${escapeHtml(series.title)}"></a>
</article>`;
}

export function seriesGrid(seriesList, ctx) {
  return `<div class="series-grid">${seriesList.map((series, index) => seriesCard(series, ctx, index)).join('')}</div>`;
}

export function chapterList(series, ctx, chapters, { currentSlug = '' } = {}) {
  let lastSection = '';
  return `<ol class="chapter-list">${chapters.map((post) => {
    const current = post.slug === currentSlug;
    const group = post.section && post.section !== lastSection
      ? `<li class="chapter-group"><span>${escapeHtml(post.section)}</span></li>`
      : '';
    if (post.section) lastSection = post.section;
    return `${group}<li class="chapter-row${current ? ' is-current' : ''}">
    <a href="${post.url}"${current ? ' aria-current="page"' : ''}>
      <span class="chapter-row__num">${pad2(post.chapter)}</span>
      <span class="chapter-row__body">
        <strong>${escapeHtml(post.title)}</strong>
        <small>${escapeHtml(post.summary)}</small>
      </span>
      <span class="chapter-row__meta">
        <time datetime="${post.date}">${formatDateDot(post.date)}</time>
        <span>${post.minutes} 分钟</span>
        ${lockChip(post.effectiveRealm)}
      </span>
    </a>
  </li>`;
  }).join('')}</ol>`;
}

export function tocNav(toc, { label = '本文目录', className = 'toc' } = {}) {
  if (!toc.length) return '';
  return `<nav class="${className}" aria-label="${escapeHtml(label)}">
  <p class="rail-label">${escapeHtml(label)}</p>
  <ol>
    ${toc.map((item) => `<li class="toc__item toc__item--h${item.level}"><a href="#${escapeHtml(item.id)}" data-toc-link>${escapeHtml(item.text)}</a></li>`).join('')}
  </ol>
</nav>`;
}

export function seriesRail(series, currentPost, chapters, ctx, {
  toc = [],
  hiddenCount = 0,
} = {}) {
  const index = chapters.findIndex((item) => item.slug === currentPost.slug);
  const position = index >= 0 ? index + 1 : 0;
  const percent = chapters.length ? Math.round((position / chapters.length) * 100) : 0;
  let lastSection = '';
  return `<div class="rail-series">
    <p class="rail-label">系列</p>
    <h2 class="rail-series__title"><a href="${ctx.url(`series/${series.slug}/`)}">${escapeHtml(series.title)}</a></h2>
    <div class="rail-series__progress">
      <span>第 ${position} / ${chapters.length} 章</span>
      <span>${percent}%</span>
    </div>
    <div class="rail-bar" aria-hidden="true"><span style="width:${percent}%"></span></div>
    <ol class="rail-chapters">
      ${chapters.map((post) => {
        const current = post.slug === currentPost.slug;
        const group = post.section && post.section !== lastSection
          ? `<li class="rail-chapters__group"><span>${escapeHtml(post.section)}</span></li>`
          : '';
        if (post.section) lastSection = post.section;
        return `${group}<li class="${current ? 'is-current' : ''}">
          <a href="${post.url}"${current ? ' aria-current="page"' : ''}>
            <span class="rail-chapters__num">${pad2(post.chapter)}</span>
            <span class="rail-chapters__title">${escapeHtml(post.title)}</span>
            ${lockChip(post.effectiveRealm)}
          </a>
        </li>`;
      }).join('')}
    </ol>
    ${hiddenCount > 0 ? `<p class="rail-note">本公开构建省略了 ${hiddenCount} 个受限章节。</p>` : ''}
    ${toc.length ? tocNav(toc, { label: '本文目录', className: 'toc toc--rail' }) : ''}
  </div>`;
}

export function mobileToc(series, currentPost, chapters, ctx, { toc = [], hiddenCount = 0 } = {}) {
  if (!series && !toc.length) return '';
  const index = series ? chapters.findIndex((item) => item.slug === currentPost.slug) : -1;
  let lastSection = '';
  return `<details class="mobile-toc">
    <summary>
      <span>${series ? `系列目录 · 第 ${index + 1} / ${chapters.length} 章` : '本文目录'}</span>
      ${icon('chevronDown')}
    </summary>
    <div class="mobile-toc__body">
      ${series ? `<div class="mobile-series">
        <a class="mobile-series__title" href="${ctx.url(`series/${series.slug}/`)}">${escapeHtml(series.title)}</a>
        <ol class="rail-chapters">
          ${chapters.map((post) => {
            const current = post.slug === currentPost.slug;
            const group = post.section && post.section !== lastSection
              ? `<li class="rail-chapters__group"><span>${escapeHtml(post.section)}</span></li>`
              : '';
            if (post.section) lastSection = post.section;
            return `${group}<li class="${current ? 'is-current' : ''}"><a href="${post.url}"${current ? ' aria-current="page"' : ''}><span class="rail-chapters__num">${pad2(post.chapter)}</span><span class="rail-chapters__title">${escapeHtml(post.title)}</span>${lockChip(post.effectiveRealm)}</a></li>`;
          }).join('')}
        </ol>
        ${hiddenCount > 0 ? `<p class="rail-note">本公开构建省略了 ${hiddenCount} 个受限章节。</p>` : ''}
      </div>` : ''}
      ${tocNav(toc, { label: series ? '本页目录' : '本文目录', className: 'toc toc--mobile' })}
    </div>
  </details>`;
}

export function chapterPager(series, currentPost, chapters, ctx) {
  const index = chapters.findIndex((item) => item.slug === currentPost.slug);
  const previous = index > 0 ? chapters[index - 1] : null;
  const next = index >= 0 && index < chapters.length - 1 ? chapters[index + 1] : null;
  const seriesUrl = ctx.url(`series/${series.slug}/`);
  return `<nav class="chapter-pager" aria-label="系列章节导航">
    ${previous
      ? `<a class="pager-card pager-card--prev" href="${previous.url}"><span class="pager-card__label">${icon('arrowRight')} 上一章</span><strong>${escapeHtml(previous.title)}</strong></a>`
      : `<a class="pager-card pager-card--prev" href="${seriesUrl}"><span class="pager-card__label">${icon('arrowRight')} 系列目录</span><strong>${escapeHtml(series.title)}</strong></a>`}
    ${next
      ? `<a class="pager-card pager-card--next" href="${next.url}"><span class="pager-card__label">下一章 ${icon('arrowRight')}</span><strong>${escapeHtml(next.title)}</strong></a>`
      : `<a class="pager-card pager-card--next" href="${seriesUrl}"><span class="pager-card__label">回到系列 ${icon('arrowRight')}</span><strong>${escapeHtml(series.title)}</strong></a>`}
  </nav>`;
}

export function downloadList(downloads) {
  if (!downloads.length) return '';
  return `<section class="downloads" id="downloads" aria-labelledby="downloads-title">
    <div class="downloads__head">
      <h2 id="downloads-title">附件</h2>
      <span>${downloads.length} 个文件 · 可直接下载</span>
    </div>
    <ul class="download-list">
      ${downloads.map((item) => `<li>
        <a class="download-item" href="${item.href}" download>
          <span class="download-item__icon">${icon('file')}<em>${escapeHtml(item.ext)}</em></span>
          <span class="download-item__copy">
            <strong>${escapeHtml(item.label)}</strong>
            ${item.description ? `<small>${escapeHtml(item.description)}</small>` : ''}
          </span>
          <span class="download-item__meta">
            <span>${item.sizeLabel}</span>
            <span class="download-item__action">${icon('arrowDown')}</span>
          </span>
        </a>
      </li>`).join('')}
    </ul>
  </section>`;
}

export function archiveList(posts, ctx) {
  const groups = new Map();
  for (const post of posts) {
    const year = post.date.slice(0, 4);
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(post);
  }
  return [...groups.entries()].map(([year, items]) => `<section class="archive-year">
    <div class="archive-year__head">
      <h2>${year}</h2>
      <span>${items.length} 篇</span>
    </div>
    <ol class="archive-list">
      ${items.map((post) => `<li class="archive-item">
        <time datetime="${post.date}">${formatDateDot(post.date).slice(5)}</time>
        <span class="archive-item__type">${post.type === 'note' ? '笔记' : `第 ${post.chapter} 章`}</span>
        <a class="archive-item__title" href="${post.url}">${escapeHtml(post.title)}</a>
        ${post.seriesData ? `<span class="archive-item__series">${escapeHtml(post.seriesData.title)}</span>` : ''}
        ${lockChip(post.effectiveRealm)}
      </li>`).join('')}
    </ol>
  </section>`).join('');
}

export function articleTags(post, ctx) {
  return `<div class="article-tags">${tagLinks(post.tags, ctx, 'tag tag--article')}</div>`;
}
