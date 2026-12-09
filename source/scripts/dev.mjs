import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { startServer } from './serve.mjs';
import { parseArgs } from './lib/utils.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const args = parseArgs();
const port = Number(args.port || process.env.PORT || 4173);
const auth = !args['no-auth'];

let building = false;
let pending = false;
let debounceTimer = null;

async function rebuild(reason = '') {
  if (building) {
    pending = true;
    return;
  }
  building = true;
  if (reason) process.stdout.write(`\n↻ 检测到变化（${reason}），重新构建…\n`);
  try {
    await build({
      target: 'server',
      out: path.join(ROOT, 'dist'),
      deployDir: path.join(ROOT, 'deploy/nginx'),
    });
  } catch (error) {
    process.stderr.write(`构建失败：${error.message}\n`);
    process.stderr.write('修正后保存文件即可自动重试。\n');
  } finally {
    building = false;
    if (pending) {
      pending = false;
      await rebuild('排队的修改');
    }
  }
}

function schedule(reason) {
  windowClear();
  debounceTimer = setTimeout(() => rebuild(reason), 180);
}

function windowClear() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function addWatch(target) {
  const absolute = path.join(ROOT, target);
  try {
    const stat = fs.statSync(absolute);
    const watcher = fs.watch(absolute, { recursive: stat.isDirectory() }, () => schedule(target));
    watcher.on('error', () => {});
  } catch {
    // A missing optional directory is fine.
  }
}

await rebuild();
const { server } = await startServer({ port, auth });

for (const target of [
  'content/posts',
  'content/series',
  'content/pages',
  'content/files',
  'content/taxonomy.json',
  'assets/css',
  'assets/js',
  'site.config.json',
  'permissions.json',
]) {
  addWatch(target);
}

function shutdown() {
  process.stdout.write('\n正在停止…\n');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 800).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
