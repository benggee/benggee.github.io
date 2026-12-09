import fs from 'node:fs/promises';
import path from 'node:path';
import {
  assert,
  extensionOf,
  formatBytes,
  isPlainObject,
  parseISODate,
  plainText,
  readingStats,
  slugifyTag,
  toPosix,
  uniq,
  warn,
} from './utils.mjs';
import { parseArticleSource, parsePageSource } from './frontmatter.mjs';
import { sanitizeContent } from './html.mjs';

const POST_KEYS = new Set([
  'title', 'slug', 'type', 'date', 'updated', 'summary', 'tags',
  'visibility', 'listed', 'series', 'chapter', 'section', 'downloads',
]);
const SERIES_KEYS = new Set([
  'slug', 'title', 'description', 'visibility', 'status', 'startDate', 'tags', 'order',
]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TAG_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function lengthOf(value) {
  return Array.from(String(value)).length;
}

function asString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateCommonMeta(meta, file) {
  assert(isPlainObject(meta), `${file}: 元数据必须是对象。`);
  const title = asString(meta.title);
  assert(title && lengthOf(title) <= 120, `${file}: title 必填，且不超过 120 字。`);

  const slug = asString(meta.slug);
  assert(SLUG_RE.test(slug), `${file}: slug 只能是小写英文、数字和连字符，例如 my-first-post。`);
  assert(
    path.basename(file, '.html') === slug,
    `${file}: 文件名必须是 ${slug}.html，与 slug 一致。`,
  );

  const date = asString(meta.date);
  assert(parseISODate(date), `${file}: date 必须是真实存在的 YYYY-MM-DD 日期。`);

  const updated = meta.updated ? asString(meta.updated) : '';
  if (updated) {
    assert(parseISODate(updated), `${file}: updated 必须是真实存在的 YYYY-MM-DD 日期。`);
    assert(updated >= date, `${file}: updated 不能早于 date。`);
  }

  const summary = asString(meta.summary);
  assert(summary, `${file}: summary 必填，用一两句话说明文章内容。`);
  assert(lengthOf(summary) <= 260, `${file}: summary 不要超过 260 字。`);
  assert(!/[<>]/.test(summary), `${file}: summary 是纯文本，不要包含 HTML。`);

  const tags = Array.isArray(meta.tags) ? meta.tags : [];
  assert(tags.length >= 1 && tags.length <= 6, `${file}: tags 需要 1–6 个标签。`);
  const cleanTags = tags.map((tag) => asString(tag));
  for (const tag of cleanTags) {
    assert(tag && lengthOf(tag) <= 24, `${file}: 每个标签需为 1–24 字的纯文本。`);
    assert(!/[#<>]/.test(tag), `${file}: 标签不要带 # 或 HTML。`);
  }
  assert(new Set(cleanTags).size === cleanTags.length, `${file}: tags 里有重复标签。`);

  const listed = meta.listed === undefined ? true : Boolean(meta.listed);
  const type = asString(meta.type);
  assert(type === 'note' || type === 'series', `${file}: type 只能是 note 或 series。`);
  const section = asString(meta.section);
  if (section) assert(lengthOf(section) <= 40, `${file}: section 不要超过 40 字。`);
  if (type === 'note') assert(!section, `${file}: note 类型不要填写 section。`);

  for (const key of Object.keys(meta)) {
    if (!POST_KEYS.has(key)) warn(`${file}: 未识别的字段 "${key}"，构建会忽略它。`);
  }

  return {
    title,
    slug,
    date,
    updated: updated || date,
    summary,
    tags: cleanTags,
    listed,
    type,
    section,
  };
}

function resolveVisibility(value, permissions, file) {
  const key = value === undefined || value === null || value === '' ? 'public' : asString(value);
  if (!key || key === 'public') {
    return {
      key: 'public',
      isProtected: false,
      label: '公开',
      authRealm: '',
      htpasswd: '',
      allow: [],
    };
  }

  const realm = permissions.realms?.[key];
  assert(
    isPlainObject(realm),
    `${file}: visibility "${key}" 没有在 permissions.json 的 realms 中定义。`,
  );
  assert(asString(realm.label), `permissions.json: realms.${key}.label 不能为空。`);
  assert(asString(realm.realm), `permissions.json: realms.${key}.realm 不能为空。`);
  assert(asString(realm.htpasswd), `permissions.json: realms.${key}.htpasswd 不能为空。`);
  const allow = Array.isArray(realm.allow) ? realm.allow.map(asString).filter(Boolean) : [];

  return {
    key,
    isProtected: true,
    label: asString(realm.label),
    authRealm: asString(realm.realm),
    htpasswd: asString(realm.htpasswd),
    allow,
  };
}

function validatePermissions(permissions) {
  assert(isPlainObject(permissions), 'permissions.json 必须是对象。');
  assert(isPlainObject(permissions.realms), 'permissions.json 需要 realms 对象。');
  for (const [key, realm] of Object.entries(permissions.realms)) {
    assert(SLUG_RE.test(key), `permissions.json: realm 名称 "${key}" 只能用小写英文、数字和连字符。`);
    assert(isPlainObject(realm), `permissions.json: realms.${key} 必须是对象。`);
    assert(asString(realm.label), `permissions.json: realms.${key}.label 不能为空。`);
    assert(asString(realm.realm), `permissions.json: realms.${key}.realm 不能为空。`);
    assert(asString(realm.htpasswd), `permissions.json: realms.${key}.htpasswd 不能为空。`);
    if (realm.allow !== undefined) {
      assert(Array.isArray(realm.allow), `permissions.json: realms.${key}.allow 必须是数组。`);
    }
  }

  const rules = permissions.extraRules ?? [];
  assert(Array.isArray(rules), 'permissions.json: extraRules 必须是数组。');
  for (const rule of rules) {
    assert(isPlainObject(rule), 'permissions.json: extraRules 的每一项必须是对象。');
    assert(asString(rule.path).startsWith('/'), 'permissions.json: extraRules.path 必须以 / 开头。');
    assert(
      permissions.realms[asString(rule.realm)],
      `permissions.json: extraRules 引用了不存在的 realm "${rule.realm}"。`,
    );
  }
}

async function walkFiles(root) {
  const result = new Map();
  async function walk(dir) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const absolute = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        warn(`忽略符号链接：${absolute}`);
        continue;
      }
      if (entry.isDirectory()) {
        await walk(absolute);
      } else if (entry.isFile()) {
        const stat = await fs.stat(absolute);
        const relative = toPosix(path.relative(root, absolute));
        result.set(`files/${relative}`, { size: stat.size, absolute });
      }
    }
  }
  await walk(root);
  return result;
}

async function listHtmlFiles(dir) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html') && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
}

async function loadSeries(contentDir, permissions, warnings) {
  const dir = path.join(contentDir, 'series');
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort();

  const series = [];
  for (const name of jsonFiles) {
    const file = path.join(dir, name);
    let meta;
    try {
      meta = JSON.parse((await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    } catch (error) {
      throw new Error(`${file}: 不是合法 JSON：${error.message}`);
    }
    assert(isPlainObject(meta), `${file}: 系列定义必须是 JSON 对象。`);
    const slug = asString(meta.slug);
    assert(SLUG_RE.test(slug), `${file}: slug 只能是小写英文、数字和连字符。`);
    assert(path.basename(name, '.json') === slug, `${file}: 文件名必须是 ${slug}.json。`);
    const title = asString(meta.title);
    const description = asString(meta.description);
    assert(title && lengthOf(title) <= 80, `${file}: title 必填，且不超过 80 字。`);
    assert(description && lengthOf(description) <= 260, `${file}: description 必填，且不超过 260 字。`);
    const status = asString(meta.status) || 'ongoing';
    assert(['ongoing', 'complete'].includes(status), `${file}: status 只能是 ongoing 或 complete。`);
    const startDate = meta.startDate ? asString(meta.startDate) : '';
    if (startDate) assert(parseISODate(startDate), `${file}: startDate 必须是 YYYY-MM-DD。`);
    const tags = Array.isArray(meta.tags) ? meta.tags.map(asString).filter(Boolean) : [];
    const visibility = resolveVisibility(meta.visibility, permissions, file);
    for (const key of Object.keys(meta)) {
      if (!SERIES_KEYS.has(key)) warn(`${file}: 未识别的字段 "${key}"，构建会忽略它。`);
    }
    series.push({
      slug,
      title,
      description,
      status,
      startDate,
      tags,
      visibility,
      order: Number.isFinite(Number(meta.order)) ? Number(meta.order) : 0,
      file,
      chapters: [],
      warnings,
    });
  }
  return series;
}

async function loadPages(contentDir, permissions, availableFiles) {
  const aboutFile = path.join(contentDir, 'pages', 'about.html');
  let raw;
  try {
    raw = await fs.readFile(aboutFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const { meta, body } = parsePageSource(raw, aboutFile);
  const title = asString(meta.title) || '关于';
  const summary = asString(meta.summary) || '';
  sanitizeContent(body, aboutFile);
  return [{
    key: 'about',
    title,
    eyebrow: asString(meta.eyebrow) || 'About',
    summary,
    body,
    path: 'about.html',
    ownerSlug: 'about',
    file: aboutFile,
    availableFiles,
  }];
}

export async function loadContent(root, permissions) {
  validatePermissions(permissions);
  const contentDir = path.join(root, 'content');
  const warnings = [];
  const fileMap = await walkFiles(path.join(contentDir, 'files'));
  const availableFiles = new Set(fileMap.keys());

  let taxonomy = {};
  try {
    taxonomy = JSON.parse((await fs.readFile(path.join(contentDir, 'taxonomy.json'), 'utf8')).replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`content/taxonomy.json: 不是合法 JSON：${error.message}`);
    warn('content/taxonomy.json 不存在，标签将使用自动生成的 slug。');
  }
  assert(isPlainObject(taxonomy), 'content/taxonomy.json 必须是对象，例如 { "随笔": "essay" }。');
  for (const [label, slug] of Object.entries(taxonomy)) {
    assert(asString(label), 'content/taxonomy.json 的标签名不能为空。');
    assert(TAG_SLUG_RE.test(String(slug)), `content/taxonomy.json: "${label}" 的 slug "${slug}" 不合法。`);
  }

  const seriesList = await loadSeries(contentDir, permissions, warnings);
  const seriesBySlug = new Map(seriesList.map((item) => [item.slug, item]));

  const postDir = path.join(contentDir, 'posts');
  const files = await listHtmlFiles(postDir);
  if (!files.length) throw new Error(`content/posts 里没有文章。请按 docs/AI-ARTICLE-FORMAT.md 添加 .html 文件。`);

  const posts = [];
  for (const name of files) {
    const file = path.join(postDir, name);
    const raw = await fs.readFile(file, 'utf8');
    const { meta, body } = parseArticleSource(raw, file);
    const common = validateCommonMeta(meta, file);
    sanitizeContent(body, file);

    const visibility = resolveVisibility(meta.visibility, permissions, file);
    const downloads = [];

    if (Array.isArray(meta.downloads)) {
      assert(meta.downloads.length <= 8, `${file}: 一篇文章最多 8 个附件。`);
      for (const [index, item] of meta.downloads.entries()) {
        assert(isPlainObject(item), `${file}: downloads[${index}] 必须是对象。`);
        const rel = toPosix(asString(item.file).replace(/^\/+/, ''));
        assert(rel.startsWith(`files/${common.slug}/`), `${file}: 附件必须放在 files/${common.slug}/ 目录下。`);
        assert(!rel.includes('..'), `${file}: 附件路径不能包含 ..。`);
        const stat = fileMap.get(rel);
        assert(stat, `${file}: 找不到附件 ${rel}。请放入 content/${rel}。`);
        const label = asString(item.label) || path.basename(rel);
        assert(lengthOf(label) <= 80, `${file}: 附件 label 不要超过 80 字。`);
        const description = asString(item.description);
        assert(lengthOf(description) <= 200, `${file}: 附件 description 不要超过 200 字。`);
        downloads.push({
          file: rel,
          label,
          description,
          size: stat.size,
          sizeLabel: formatBytes(stat.size),
          ext: extensionOf(rel),
        });
      }
    } else if (meta.downloads !== undefined) {
      throw new Error(`${file}: downloads 必须是数组。`);
    }

    if (common.type === 'note') {
      assert(!meta.series, `${file}: note 类型不要填写 series。`);
      assert(meta.chapter === undefined || meta.chapter === null, `${file}: note 类型不要填写 chapter。`);
    } else {
      const seriesSlug = asString(meta.series);
      assert(seriesSlug, `${file}: series 类型必须填写 series（系列 slug）。`);
      assert(seriesBySlug.has(seriesSlug), `${file}: 找不到系列 "${seriesSlug}"。`);
      const chapter = Number(meta.chapter);
      assert(Number.isInteger(chapter) && chapter >= 1, `${file}: series 类型必须填写 chapter（从 1 开始的正整数）。`);
      assert(common.listed, `${file}: 系列章节不能设为 listed:false；请用 visibility 控制权限。`);
      meta.chapter = chapter;
    }

    const text = plainText(sanitizeContent(body, file));
    const stats = readingStats(text);

    posts.push({
      ...common,
      body,
      file,
      bodyText: text,
      minutes: stats.minutes,
      chars: stats.chars,
      visibilityInfo: visibility,
      visibility: visibility.key,
      isProtected: visibility.isProtected,
      realm: visibility.isProtected ? visibility : null,
      downloads,
      series: common.type === 'series' ? asString(meta.series) : '',
      chapter: common.type === 'series' ? Number(meta.chapter) : null,
      seriesData: null,
      effectiveVisibility: visibility.key,
      effectiveRealm: visibility.isProtected ? visibility : null,
    });
  }

  // Connect chapters to series.
  for (const post of posts) {
    if (post.type !== 'series') continue;
    const series = seriesBySlug.get(post.series);
    series.chapters.push(post);
    post.seriesData = series;
  }

  for (const series of seriesList) {
    assert(series.chapters.length > 0, `${series.file}: 系列没有任何章节。`);
    series.chapters.sort((a, b) => a.chapter - b.chapter);
    const numbers = series.chapters.map((item) => item.chapter);
    assert(new Set(numbers).size === numbers.length, `${series.file}: 章节编号有重复。`);
    for (let i = 1; i < numbers.length; i += 1) {
      if (numbers[i] !== numbers[i - 1] + 1) {
        warnings.push(`${series.slug}: 章节编号不连续（${numbers.join(', ')}），仍会按编号排序。`);
        break;
      }
    }

    series.minutes = series.chapters.reduce((sum, item) => sum + item.minutes, 0);
    series.endDate = series.chapters.reduce((latest, item) => (item.date > latest ? item.date : latest), '');
    series.startDate = series.startDate || series.chapters[0].date;
    series.latestChapter = series.chapters[series.chapters.length - 1];
    series.tags = series.tags.length
      ? uniq(series.tags)
      : uniq(series.chapters.flatMap((item) => item.tags)).slice(0, 3);
    for (const post of series.chapters) {
      const effective = post.visibilityInfo.isProtected
        ? post.visibilityInfo
        : (series.visibility.isProtected ? series.visibility : post.visibilityInfo);
      post.effectiveVisibility = effective.key;
      post.effectiveRealm = effective.isProtected ? effective : null;
      post.isProtected = effective.isProtected;
      post.seriesData = series;
    }
  }

  // A note's effective visibility is its own visibility.
  for (const post of posts) {
    if (post.type === 'note') {
      post.effectiveVisibility = post.visibility;
      post.effectiveRealm = post.visibilityInfo.isProtected ? post.visibilityInfo : null;
      post.isProtected = post.visibilityInfo.isProtected;
    }
  }

  // Tags are keyed by their display label; slugs are stable and ASCII.
  const tagByLabel = new Map();
  const tagBySlug = new Map();
  for (const post of posts) {
    for (const label of post.tags) {
      if (!tagByLabel.has(label)) {
        const slug = asString(taxonomy[label]) || slugifyTag(label);
        const collision = tagBySlug.get(slug);
        if (collision && collision.label !== label) {
          throw new Error(
            `标签 "${label}" 与 "${collision.label}" 的 slug 都是 "${slug}"，请在 content/taxonomy.json 中指定不同的 slug。`,
          );
        }
        const tag = { label, slug, posts: [], visible: false };
        tagByLabel.set(label, tag);
        tagBySlug.set(slug, tag);
      }
      tagByLabel.get(label).posts.push(post);
    }
  }

  const pages = await loadPages(contentDir, permissions, availableFiles);

  posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'zh'));
  for (const series of seriesList) {
    const publicChapters = series.chapters;
    series.chapterCount = publicChapters.length;
    series.latestDate = publicChapters.reduce((latest, item) => (item.date > latest ? item.date : latest), '');
  }
  seriesList.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return (b.startDate || '').localeCompare(a.startDate || '') || a.title.localeCompare(b.title, 'zh');
  });

  const tags = [...tagByLabel.values()].sort((a, b) => b.posts.length - a.posts.length || a.label.localeCompare(b.label, 'zh'));
  for (const tag of tags) tag.posts.sort((a, b) => b.date.localeCompare(a.date));

  const notes = posts.filter((item) => item.type === 'note');

  return {
    root,
    contentDir,
    posts,
    notes,
    series: seriesList,
    seriesBySlug,
    pages,
    tags,
    tagByLabel,
    tagBySlug,
    taxonomy,
    permissions,
    fileMap,
    availableFiles,
    warnings,
    stats: {
      posts: posts.length,
      notes: notes.length,
      chapters: posts.filter((item) => item.type === 'series').length,
      series: seriesList.length,
    },
  };
}

export function excerptOf(text, max = 120) {
  return String(text).replace(/\s+/g, ' ').trim().slice(0, max);
}
