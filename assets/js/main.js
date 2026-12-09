(() => {
  'use strict';

  const root = document.documentElement;
  const base = root.dataset.base || '/';
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  /* ------------------------------------------------------------------ theme */
  const STORAGE_KEY = 'paperline-theme';
  const themeMeta = $('meta[name="theme-color"]');
  const themeToggle = $('[data-theme-toggle]');

  function themeName() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function updateThemeButton() {
    if (!themeToggle) return;
    const dark = themeName() === 'dark';
    themeToggle.setAttribute('aria-label', dark ? '切换到浅色模式' : '切换到深色模式');
    themeToggle.setAttribute('title', dark ? '切换到浅色模式' : '切换到深色模式');
    themeToggle.setAttribute('aria-pressed', String(dark));
  }

  function setTheme(theme, persist = true) {
    root.dataset.theme = theme;
    if (themeMeta) themeMeta.content = theme === 'dark' ? '#171512' : '#f6f2ea';
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // Ignore private browsing / disabled storage.
      }
    }
    updateThemeButton();
  }

  updateThemeButton();
  themeToggle?.addEventListener('click', () => {
    setTheme(themeName() === 'dark' ? 'light' : 'dark');
  });

  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  systemTheme.addEventListener?.('change', (event) => {
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Ignore.
    }
    if (!stored) setTheme(event.matches ? 'dark' : 'light', false);
  });

  /* -------------------------------------------------------------- mobile nav */
  const header = $('.site-header');
  const navToggle = $('[data-nav-toggle]');

  function closeNav() {
    if (!header || !navToggle) return;
    header.classList.remove('nav-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', '打开导航');
  }

  navToggle?.addEventListener('click', () => {
    if (!header) return;
    const open = header.classList.toggle('nav-open');
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  });

  $$('.site-nav a').forEach((link) => link.addEventListener('click', closeNav));
  document.addEventListener('click', (event) => {
    if (!header?.classList.contains('nav-open')) return;
    if (!header.contains(event.target)) closeNav();
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 860) closeNav();
  });

  /* ------------------------------------------------------------------ search */
  const dialog = $('#search-dialog');
  const searchInput = $('#search-input');
  const resultsEl = $('#search-results');
  const statusEl = $('#search-status');
  const emptyEl = $('#search-empty');
  let searchIndex = null;
  let searchPromise = null;
  let activeIndex = -1;
  let results = [];
  let searchTimer = 0;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));

  const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function indexUrl() {
    return `${base.replace(/\/?$/, '/')}search-index.json`;
  }

  function loadIndex() {
    if (searchIndex) return Promise.resolve(searchIndex);
    if (searchPromise) return searchPromise;
    searchPromise = fetch(indexUrl(), { headers: { Accept: 'application/json' } })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        searchIndex = data;
        return data;
      })
      .catch((error) => {
        searchPromise = null;
        throw error;
      });
    return searchPromise;
  }

  function typeLabel(post) {
    if (post.type === 'series') {
      return post.series ? `系列 · 第 ${post.chapter} 章` : '系列';
    }
    return '笔记';
  }

  function scorePost(post, query) {
    const haystack = [
      post.title,
      post.summary,
      (post.tags || []).join(' '),
      post.series || '',
      post.text || '',
    ].join(' ').toLowerCase();
    const tokens = query.split(/\s+/).filter(Boolean);
    if (!tokens.length || !tokens.every((token) => haystack.includes(token))) return -1;

    let score = 0;
    for (const token of tokens) {
      if (post.title.toLowerCase().includes(token)) score += 14;
      if ((post.tags || []).join(' ').toLowerCase().includes(token)) score += 8;
      if (post.summary.toLowerCase().includes(token)) score += 5;
      score += 1;
    }
    if (post.title.toLowerCase().includes(query)) score += 12;
    return score;
  }

  function highlight(text, query) {
    const tokens = query.split(/\s+/).filter(Boolean).map(escapeRegExp).sort((a, b) => b.length - a.length);
    const escaped = escapeHtml(text);
    if (!tokens.length) return escaped;
    return escaped.replace(new RegExp(`(${tokens.join('|')})`, 'gi'), '<mark>$1</mark>');
  }

  function setActive(index, focus = false) {
    activeIndex = index;
    $$('.search-result', resultsEl).forEach((item, itemIndex) => {
      const active = itemIndex === activeIndex;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
      if (active && focus) item.querySelector('a')?.focus();
    });
  }

  function render(query = '') {
    if (!resultsEl) return;
    const trimmed = query.trim();
    const source = searchIndex?.posts || [];
    if (!trimmed) {
      results = source.slice(0, 6);
      if (statusEl) {
        statusEl.textContent = source.length
          ? `共 ${source.length} 篇公开文章 · 最近更新`
          : '还没有公开文章';
      }
    } else {
      results = source
        .map((post) => ({ post, score: scorePost(post, trimmed.toLowerCase()) }))
        .filter((item) => item.score >= 0)
        .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))
        .slice(0, 10)
        .map((item) => item.post);
      if (statusEl) {
        statusEl.textContent = results.length
          ? `找到 ${results.length} 篇${results.length === 10 ? '（最多显示 10 篇）' : ''}`
          : '没有找到相关文章';
      }
    }

    resultsEl.innerHTML = results.map((post, index) => `<li class="search-result" role="option" aria-selected="${index === 0}">
      <a href="${escapeHtml(post.url)}" data-search-result data-index="${index}">
        <span class="search-result__meta">${escapeHtml(typeLabel(post))} · ${escapeHtml(post.date.replace(/-/g, '.'))} · ${post.minutes} 分钟</span>
        <strong class="search-result__title">${highlight(post.title, trimmed)}</strong>
        <span class="search-result__summary">${highlight(post.summary, trimmed)}</span>
      </a>
    </li>`).join('');

    if (emptyEl) emptyEl.hidden = results.length > 0 || (!trimmed && source.length > 0);
    setActive(results.length ? 0 : -1);
    resultsEl.scrollTop = 0;
  }

  function openSearch() {
    if (!dialog) return;
    closeNav();
    if (dialog.open) {
      searchInput?.focus();
      return;
    }
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    document.body.classList.add('search-open');
    searchInput?.focus();
    searchInput?.select();
    if (searchIndex) render(searchInput?.value || '');
    if (statusEl && !searchIndex) statusEl.textContent = '正在加载搜索索引…';
    loadIndex()
      .then(() => {
        if (dialog.open) render(searchInput?.value || '');
      })
      .catch(() => {
        if (statusEl) statusEl.textContent = '搜索索引加载失败，请刷新页面后重试。';
        if (emptyEl) emptyEl.hidden = false;
      });
  }

  function closeSearch() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
    document.body.classList.remove('search-open');
  }

  $$('[data-search-open]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openSearch();
    });
  });
  $$('[data-search-close]').forEach((button) => button.addEventListener('click', closeSearch));
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) closeSearch();
  });
  dialog?.addEventListener('close', () => {
    document.body.classList.remove('search-open');
  });
  resultsEl?.addEventListener('click', (event) => {
    if (event.target.closest('[data-search-result]')) closeSearch();
  });

  searchInput?.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => render(searchInput.value), 70);
  });

  searchInput?.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (results.length) setActive((activeIndex + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length) setActive((activeIndex - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      const active = resultsEl?.querySelector('.search-result.is-active a');
      if (active) {
        event.preventDefault();
        active.click();
      }
    }
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing = target instanceof HTMLElement
      && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === '/' && !typing && !dialog?.open) {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === 'Escape') closeNav();
  });

  const preload = () => {
    loadIndex().catch(() => {});
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(preload, { timeout: 2200 });
  else window.setTimeout(preload, 1600);

  /* -------------------------------------------------------- reading progress */
  const progress = $('[data-reading-progress]');
  const article = $('.article');

  function updateProgress() {
    if (!progress || !article) return;
    const top = article.getBoundingClientRect().top + window.scrollY;
    const height = article.offsetHeight;
    const start = top - 80;
    const end = top + height - window.innerHeight * 0.45;
    const ratio = end > start ? (window.scrollY - start) / (end - start) : 0;
    const value = Math.min(1, Math.max(0, ratio));
    progress.style.transform = `scaleX(${value.toFixed(4)})`;
  }

  /* ------------------------------------------------------------- scrollspy */
  const tocLinks = $$('[data-toc-link]');
  const tocTargets = [];
  const tocMap = new Map();
  for (const link of tocLinks) {
    const id = decodeURIComponent((link.getAttribute('href') || '').replace(/^#/, ''));
    if (!id) continue;
    const target = document.getElementById(id);
    if (!target) continue;
    if (!tocMap.has(id)) {
      tocMap.set(id, []);
      tocTargets.push(target);
    }
    tocMap.get(id).push(link);
  }

  function updateToc() {
    if (!tocTargets.length) return;
    const marker = window.scrollY + 150;
    let current = tocTargets[0];
    for (const target of tocTargets) {
      if (target.getBoundingClientRect().top + window.scrollY <= marker) current = target;
    }
    for (const [id, links] of tocMap) {
      const active = current.id === id;
      for (const link of links) {
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
  }

  let scrollTicking = false;
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(() => {
      updateProgress();
      updateToc();
      scrollTicking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  updateProgress();
  updateToc();

  /* --------------------------------------------------------------- code copy */
  $$('.prose table').forEach((table) => {
    if (table.parentElement?.classList.contains('table-wrap')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-wrap';
    table.parentNode.insertBefore(wrapper, table);
    wrapper.appendChild(table);
  });

  function copyText(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (error) {
        reject(error);
      } finally {
        area.remove();
      }
    });
  }

  $$('.prose pre').forEach((pre) => {
    if (pre.closest('.code-block')) return;
    const code = pre.querySelector('code');
    if (!code) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);
    pre.setAttribute('tabindex', '0');

    const bar = document.createElement('div');
    bar.className = 'code-block__bar';
    const languageClass = Array.from(code.classList).find((name) => name.startsWith('language-'));
    const language = languageClass ? languageClass.slice('language-'.length) : 'code';
    const label = document.createElement('span');
    label.className = 'code-block__lang';
    label.textContent = language;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy';
    button.textContent = '复制';
    button.setAttribute('aria-label', '复制代码');
    bar.append(label, button);
    wrapper.insertBefore(bar, pre);

    button.addEventListener('click', () => {
      copyText(pre.innerText).then(() => {
        button.textContent = '已复制';
        button.classList.add('is-copied');
        window.setTimeout(() => {
          button.textContent = '复制';
          button.classList.remove('is-copied');
        }, 1600);
      }).catch(() => {
        button.textContent = '复制失败';
        window.setTimeout(() => { button.textContent = '复制'; }, 1600);
      });
    });
  });

  /* ------------------------------------------------------------ note filters */
  const filterBar = $('.filter-bar');
  if (filterBar) {
    const items = $$('[data-post-item]');
    const buttons = $$('.filter-chip', filterBar);
    const filterStatus = $('#filter-status');
    const empty = $('#notes-empty');

    const applyFilter = (slug, updateUrl = true) => {
      let visible = 0;
      for (const item of items) {
        const tags = (item.dataset.tags || '').split(/\s+/).filter(Boolean);
        const show = slug === 'all' || tags.includes(slug);
        item.hidden = !show;
        if (show) visible += 1;
      }
      for (const button of buttons) {
        const active = button.dataset.filter === slug;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      }
      if (filterStatus) filterStatus.textContent = `显示 ${visible} / ${items.length} 篇`;
      if (empty) empty.hidden = visible > 0;
      if (updateUrl) {
        try {
          const url = new URL(window.location.href);
          if (slug === 'all') url.searchParams.delete('tag');
          else url.searchParams.set('tag', slug);
          window.history.replaceState(null, '', url);
        } catch {
          // Ignore.
        }
      }
    };

    for (const button of buttons) {
      button.addEventListener('click', () => applyFilter(button.dataset.filter || 'all'));
    }

    const initial = new URLSearchParams(window.location.search).get('tag') || 'all';
    const known = buttons.some((button) => button.dataset.filter === initial);
    applyFilter(known ? initial : 'all', false);
  }
})();
