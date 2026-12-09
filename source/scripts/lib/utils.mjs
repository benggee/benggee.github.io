import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item.startsWith('--')) {
      const body = item.slice(2);
      const eq = body.indexOf('=');
      if (eq !== -1) {
        args[body.slice(0, eq)] = body.slice(eq + 1);
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        args[body] = argv[i + 1];
        i += 1;
      } else {
        args[body] = true;
      }
    } else {
      args._.push(item);
    }
  }
  return args;
}

export function normalizeBasePath(value = '/') {
  let base = String(value || '/').trim();
  if (!base.startsWith('/')) base = `/${base}`;
  if (!base.endsWith('/')) base = `${base}/`;
  return base.replace(/\/{2,}/g, '/');
}

export function normalizeSiteUrl(value = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`site.url 不是合法网址：${raw}`);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`site.url 必须是 http(s) 地址：${raw}`);
  }
  return url.href.replace(/\/+$/, '');
}

export async function readJson(file) {
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    throw new Error(`无法读取 ${file}：${error.message}`);
  }
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`${file} 不是合法 JSON：${error.message}`);
  }
}

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

export const escapeAttr = escapeHtml;

export function xmlEscape(value = '') {
  return String(value).replace(/[<>&"']/g, (char) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  }[char]));
}

export function jsonForHtml(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  middot: '·',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  times: '×',
};

export function decodeEntities(value = '') {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&([a-z][a-z0-9]+);/gi, (match, name) => NAMED_ENTITIES[name] ?? match);
}

export function stripTags(html = '') {
  return decodeEntities(String(html).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function plainText(html = '') {
  return stripTags(
    String(html)
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' '),
  );
}

export function truncate(value = '', max = 160) {
  const chars = Array.from(String(value).trim());
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, Math.max(0, max - 1)).join('').trimEnd()}…`;
}

export function pad2(value) {
  return String(value).padStart(2, '0');
}

export function parseISODate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, date };
}

export function formatDateCN(value) {
  const parsed = parseISODate(value);
  if (!parsed) return String(value || '');
  return `${parsed.year} 年 ${parsed.month} 月 ${parsed.day} 日`;
}

export function formatDateDot(value) {
  const parsed = parseISODate(value);
  if (!parsed) return String(value || '');
  return `${parsed.year}.${pad2(parsed.month)}.${pad2(parsed.day)}`;
}

export function formatMonthDay(value) {
  const parsed = parseISODate(value);
  if (!parsed) return String(value || '');
  return `${pad2(parsed.month)}.${pad2(parsed.day)}`;
}

export function formatMonthCN(value) {
  const parsed = parseISODate(value);
  if (!parsed) return String(value || '');
  return `${parsed.year} 年 ${parsed.month} 月`;
}

export function formatRfc822(value) {
  const parsed = parseISODate(value);
  if (!parsed) return new Date().toUTCString();
  return new Date(`${value}T00:00:00+08:00`).toUTCString();
}

export function readingStats(text = '') {
  const content = String(text);
  const cjk = (content.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length;
  const latinWords = (content.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
  const minutes = Math.max(1, Math.round(cjk / 320 + latinWords / 200));
  return {
    minutes,
    cjk,
    latinWords,
    chars: content.replace(/\s+/g, '').length,
  };
}

export function normalizeWhitespace(value = '') {
  return String(value).replace(/\s+/g, ' ').trim();
}

export function slugifyTag(tag) {
  const ascii = String(tag)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii) return ascii;
  return `t-${crypto.createHash('sha1').update(String(tag)).digest('hex').slice(0, 8)}`;
}

export function hashId(value, length = 8) {
  return crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, length);
}

export function formatBytes(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) {
    const kb = size / 1024;
    return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1).replace(/\.0$/, '')} KB`;
  }
  const mb = size / (1024 * 1024);
  return `${mb.toFixed(mb >= 10 ? 0 : 1).replace(/\.0$/, '')} MB`;
}

export function extensionOf(file) {
  const ext = path.extname(String(file)).replace(/^\./, '').toUpperCase();
  return ext || 'FILE';
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function uniq(values) {
  return [...new Set(values)];
}

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function toPosix(value) {
  return String(value).replace(/\\/g, '/');
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function fileExists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

export function log(message = '') {
  process.stdout.write(`${message}\n`);
}

export function warn(message) {
  process.stderr.write(`! ${message}\n`);
}

export function formatBuildTime(date = new Date()) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date).replace(/\//g, '.');
}
