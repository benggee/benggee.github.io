import {
  decodeEntities,
  escapeAttr,
  plainText,
  stripTags,
} from './utils.mjs';

const BANNED_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'base',
  'meta',
  'link',
  'html',
  'head',
  'body',
  'title',
];

/**
 * Reject constructs that would break the page shell, leak scripts, or fight
 * the site's typography. Inline styles are intentionally not allowed: articles
 * use the component vocabulary in docs/AI-ARTICLE-FORMAT.md.
 */
export function sanitizeContent(html, file = 'article') {
  const source = String(html || '');
  if (!source.trim()) throw new Error(`${file}: 正文是空的。`);

  for (const tag of BANNED_TAGS) {
    const re = new RegExp(`<\\/?${tag}\\b`, 'i');
    if (re.test(source)) {
      throw new Error(`${file}: 正文不能包含 <${tag}>。整页结构由构建器生成，正文只写片段。`);
    }
  }
  if (/<!doctype/i.test(source)) throw new Error(`${file}: 正文不能包含 DOCTYPE。`);
  if (/<h1\b/i.test(source)) throw new Error(`${file}: 正文不要再写 <h1>，标题由元数据生成；小节请用 <h2> / <h3>。`);
  const markupOnly = source
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code\b[\s\S]*?<\/code>/gi, ' ');
  if (/\son[a-z]+\s*=/i.test(markupOnly)) throw new Error(`${file}: 正文不能包含内联事件属性（如 onclick）。`);
  if (/\bstyle\s*=/i.test(markupOnly)) throw new Error(`${file}: 正文不要使用 style=""；请使用内置组件类名。`);
  if (/\b(?:javascript|vbscript)\s*:/i.test(markupOnly)) throw new Error(`${file}: 正文包含不安全的 javascript: 链接。`);
  if (/\bsrcdoc\s*=/i.test(markupOnly)) throw new Error(`${file}: 正文不能包含 srcdoc。`);

  const images = source.match(/<img\b[^>]*>/gi) || [];
  for (const image of images) {
    if (!/\balt\s*=\s*("[^"]*"|'[^']*')/i.test(image)) {
      throw new Error(`${file}: 每个 <img> 都必须有 alt 属性（装饰图可用 alt=""）。`);
    }
  }

  return source;
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function assertLocalFile(value, ownerSlug, availableFiles, file) {
  const clean = value.replace(/^\/+/, '').replace(/\\/g, '/');
  const prefix = `files/${ownerSlug}/`;
  if (!clean.startsWith(prefix)) {
    throw new Error(
      `${file}: 本地附件必须放在 ${prefix} 下，当前引用是 "${value}"。`,
    );
  }
  if (clean.includes('..')) throw new Error(`${file}: 附件路径不能包含 ..。`);
  if (!availableFiles.has(clean)) {
    throw new Error(`${file}: 找不到附件 ${clean}。请把文件放进 content/${prefix}。`);
  }
  return clean;
}

function rewriteUrl(rawValue, { isSrc, ctx, file }) {
  const value = decodeEntities(String(rawValue)).trim();
  if (!value) return value;
  if (value.startsWith('#')) return value;
  if (value.startsWith('//')) return value;

  if (value.startsWith('post:') || value.startsWith('series:') || value.startsWith('tag:')) {
    return value;
  }

  if (/^(https?:|mailto:|tel:)/i.test(value)) return value;

  if (value.startsWith('data:')) {
    if (isSrc && /^data:image\//i.test(value)) return value;
    throw new Error(`${file}: 只允许 data:image/... 作为图片地址。`);
  }

  if (value.startsWith('files/') || value.startsWith('/files/')) {
    const clean = assertLocalFile(value, ctx.ownerSlug, ctx.availableFiles, file);
    return ctx.url(clean);
  }

  if (value.startsWith('/')) {
    return ctx.url(value.replace(/^\/+/, ''));
  }

  throw new Error(
    `${file}: 链接 "${value}" 不是可识别的地址。请使用 files/…、post:slug、series:slug、tag:标签、/绝对路径 或 https://…。`,
  );
}

function rewritePlainUrls(html, ctx, file) {
  return html.replace(
    /(\b(?:href|src)\s*=\s*)(["'])([\s\S]*?)\2/gi,
    (match, prefix, quote, value) => {
      const isSrc = /^src/i.test(prefix.trim());
      const next = rewriteUrl(value, { isSrc, ctx, file });
      return `${prefix}${quote}${escapeAttr(next)}${quote}`;
    },
  );
}

function resolveToken(kind, rawValue, ctx, file) {
  const value = safeDecode(rawValue).trim();
  if (!value) throw new Error(`${file}: ${kind}: 后面缺少标识。`);

  if (kind === 'post') {
    if (!ctx.postsBySlug.has(value)) throw new Error(`${file}: 找不到文章 post:${value}。`);
    if (!ctx.includedPostSlugs.has(value)) {
      return { available: false, reason: '这篇文章未包含在当前构建中' };
    }
    return { available: true, href: ctx.url(`posts/${value}.html`) };
  }

  if (kind === 'series') {
    if (!ctx.seriesBySlug.has(value)) throw new Error(`${file}: 找不到系列 series:${value}。`);
    if (!ctx.includedSeriesSlugs.has(value)) {
      return { available: false, reason: '这个系列未包含在当前构建中' };
    }
    return { available: true, href: ctx.url(`series/${value}/`) };
  }

  const tag = ctx.tagByLabel.get(value) || ctx.tagBySlug.get(value);
  if (!tag) throw new Error(`${file}: 找不到标签 tag:${value}。请先在 content/taxonomy.json 登记。`);
  if (!tag.visible) return { available: false, reason: '这个标签在当前构建中没有公开文章' };
  return { available: true, href: ctx.url(`tags/${tag.slug}/`) };
}

function rewriteTokenAnchors(html, ctx, file) {
  return html.replace(
    /<a\b([^>]*?)\bhref\s*=\s*(["'])(post|series|tag):([^"']+)\2([^>]*)>([\s\S]*?)<\/a>/gi,
    (match, before, quote, kind, value, after, inner) => {
      const target = resolveToken(kind.toLowerCase(), value, ctx, file);
      if (!target.available) {
        return `<span class="link-unavailable" title="${escapeAttr(target.reason)}">${inner}</span>`;
      }
      return `<a${before.replace(/\s+$/, '')} href="${escapeAttr(target.href)}"${after}>${inner}</a>`;
    },
  );
}

function decorateExternalLinks(html) {
  return html.replace(/<a\b([^>]*)>/gi, (match, attrs) => {
    if (!/\bhref\s*=\s*["']https?:\/\//i.test(attrs)) return match;
    let next = attrs;
    if (!/\btarget\s*=/i.test(next)) next += ' target="_blank"';
    if (/\brel\s*=\s*["']([^"']*)["']/i.test(next)) {
      next = next.replace(
        /\brel\s*=\s*(["'])([^"']*)\1/i,
        (m, q, rel) => {
          const parts = new Set(rel.split(/\s+/).filter(Boolean));
          parts.add('noopener');
          parts.add('noreferrer');
          return `rel=${q}${[...parts].join(' ')}${q}`;
        },
      );
    } else {
      next += ' rel="noopener noreferrer"';
    }
    return `<a${next}>`;
  });
}

function decorateImages(html) {
  return html.replace(/<img\b([^>]*)>/gi, (match, attrs) => {
    let next = attrs;
    if (!/\bloading\s*=/i.test(next)) next += ' loading="lazy"';
    if (!/\bdecoding\s*=/i.test(next)) next += ' decoding="async"';
    return `<img${next}>`;
  });
}

function cleanHeadingId(value) {
  return String(value)
    .trim()
    .replace(/[^\p{L}\p{N}_:.-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export function addHeadingAnchors(html) {
  const toc = [];
  const used = new Set();
  let count = 0;

  const result = html.replace(
    /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (match, level, attrs, inner) => {
      count += 1;
      const idMatch = /\bid\s*=\s*(["'])(.*?)\1/i.exec(attrs);
      let id = cleanHeadingId(idMatch ? idMatch[2] : '') || `section-${count}`;
      if (used.has(id)) {
        let suffix = 2;
        while (used.has(`${id}-${suffix}`)) suffix += 1;
        id = `${id}-${suffix}`;
      }
      used.add(id);

      const text = stripTags(inner);
      if (text) toc.push({ level: Number(level), id, text });

      const cleanedAttrs = attrs.replace(/\bid\s*=\s*(["']).*?\1/i, '').trim();
      return `<h${level}${cleanedAttrs ? ` ${cleanedAttrs}` : ''} id="${escapeAttr(id)}">${inner}</h${level}>`;
    },
  );

  return { html: result, toc };
}

export function processContent(html, ctx) {
  const sanitized = sanitizeContent(html, ctx.file);
  const withUrls = rewritePlainUrls(sanitized, ctx, ctx.file);
  const withTokens = rewriteTokenAnchors(withUrls, ctx, ctx.file);
  const withLinks = decorateExternalLinks(withTokens);
  const withImages = decorateImages(withLinks);
  const { html: anchored, toc } = addHeadingAnchors(withImages);
  return {
    html: anchored,
    toc,
    text: plainText(anchored),
  };
}
