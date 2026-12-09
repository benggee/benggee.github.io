import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/utils.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function slugify(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const args = parseArgs();
if (args.help) {
  process.stdout.write(`用法：node scripts/new-post.mjs --title "标题" --slug my-post [选项]

  --title <标题>
  --slug <英文短名>       文件名与 URL，只能用小写英文、数字和连字符
  --type note|series      默认 note
  --series <slug>         type=series 时必填
  --chapter <数字>        type=series 时必填
  --date <YYYY-MM-DD>     默认今天
  --tags <标签,标签>      默认“随笔”
  --visibility <级别>     默认 public；也可用 permissions.json 里的 realm
  --listed <true|false>   默认 true
`);
  process.exit(0);
}

let title = String(args.title || '').trim();
if (!title) title = await ask('标题：');
let slug = String(args.slug || '').trim();
if (!slug) {
  slug = slugify(title);
  if (!slug) slug = await ask('slug（英文短名）：');
}
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  throw new Error('slug 只能使用小写英文、数字和连字符，例如 my-first-post。');
}

const type = String(args.type || 'note');
if (!['note', 'series'].includes(type)) throw new Error('--type 只能是 note 或 series。');
const date = String(args.date || new Date().toISOString().slice(0, 10));
const tags = String(args.tags || '随笔').split(/[,，]/).map((tag) => tag.trim()).filter(Boolean);
const visibility = String(args.visibility || 'public');
const listed = args.listed === undefined ? true : String(args.listed) !== 'false';

const meta = {
  title,
  slug,
  type,
  date,
  summary: '用一两句话说明这篇文章在讲什么。',
  tags,
  visibility,
  listed,
};

if (type === 'series') {
  let series = String(args.series || '').trim();
  let chapter = Number(args.chapter);
  if (!series) series = await ask('系列 slug：');
  if (!Number.isInteger(chapter) || chapter < 1) {
    chapter = Number(await ask('章节编号（从 1 开始）：'));
  }
  if (!Number.isInteger(chapter) || chapter < 1) throw new Error('章节编号必须是正整数。');
  try {
    await fs.access(path.join(ROOT, 'content/series', `${series}.json`));
  } catch {
    throw new Error(`找不到系列 content/series/${series}.json。`);
  }
  meta.series = series;
  meta.chapter = chapter;
}

const body = `<p class="lead">从这里写下第一段。它应该让读者知道这篇文章为什么值得读。</p>

<h2>第一个小节</h2>

<p>正文从这里开始。可以使用 <code>&lt;strong&gt;</code>、<code>&lt;em&gt;</code>、<code>&lt;a&gt;</code> 等基础标签，以及项目内置的提示框、步骤和图片组件。</p>

<div class="callout">
  <strong>提示</strong>
  <p>这是一个提示框。写作时删掉它，或者换成真正需要强调的内容。</p>
</div>

<p>把这一行替换成结尾。</p>
`;

const source = `---\n${JSON.stringify(meta, null, 2)}\n---\n${body}`;
const file = path.join(ROOT, 'content/posts', `${slug}.html`);
try {
  await fs.access(file);
  throw new Error(`${file} 已存在，换一个 slug。`);
} catch (error) {
  if (error.message.includes('已存在')) throw error;
}
await fs.mkdir(path.dirname(file), { recursive: true });
await fs.writeFile(file, source, 'utf8');

process.stdout.write(`✓ 已创建 content/posts/${slug}.html\n`);
process.stdout.write('  修改元数据与正文后运行：npm run build\n');
process.stdout.write('  发布到自己的服务器前：npm run build -- --target server\n');
