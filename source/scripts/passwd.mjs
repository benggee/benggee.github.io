import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { randomBytes } from 'node:crypto';
import { apr1 } from './lib/apr1.mjs';
import { parseArgs } from './lib/utils.mjs';

const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function randomSalt() {
  const bytes = randomBytes(8);
  let salt = '';
  for (let i = 0; i < 8; i += 1) salt += ITOA64[bytes[i] & 0x3f];
  return salt;
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function readHidden(question) {
  if (!process.stdin.isTTY) return ask(question);
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
    };
    const onData = (char) => {
      if (char === '\u0003') {
        cleanup();
        stdout.write('\n');
        reject(new Error('已取消'));
      } else if (char === '\r' || char === '\n') {
        cleanup();
        stdout.write('\n');
        resolve(value);
      } else if (char === '\u007f' || char === '\b') {
        if (value) {
          value = value.slice(0, -1);
          stdout.write('\b \b');
        }
      } else if (char >= ' ' && char !== '\u001b') {
        value += char;
        stdout.write('*');
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const args = parseArgs();
  if (args.help) {
    process.stdout.write(`用法：node scripts/passwd.mjs --file <htpasswd 文件> --user <用户名>

  --file <路径>       要写入的密码文件；省略时只把结果打印到终端
  --user <用户名>     用户名
  --password <密码>   不推荐：密码会留在命令历史里
  --no-confirm        不要求第二次输入

生成 $apr1$ 格式条目，Nginx auth_basic_user_file 可直接读取。
生产环境如果装了 htpasswd，优先使用 htpasswd -B 生成 bcrypt。`);
    return;
  }

  let user = String(args.user || '').trim();
  if (!user) user = await ask('用户名：');
  if (!/^[A-Za-z0-9._-]+$/.test(user)) throw new Error('用户名只能包含英文、数字、点、下划线和连字符。');

  let password = args.password ? String(args.password) : '';
  if (!password) {
    password = await readHidden('密码：');
    if (!args['no-confirm']) {
      const confirm = await readHidden('再次输入密码：');
      if (password !== confirm) throw new Error('两次输入的密码不一致。');
    }
  }
  if (!password) throw new Error('密码不能为空。');
  if (Array.from(password).length < 8) {
    process.stderr.write('! 密码少于 8 个字符。生产环境请使用更长的密码。\n');
  }

  const entry = `${user}:${apr1(password, randomSalt())}`;
  if (!args.file) {
    process.stdout.write(`${entry}\n`);
    return;
  }

  const file = path.resolve(process.cwd(), String(args.file));
  let existing = '';
  try {
    existing = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const lines = existing
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith(`${user}:`));
  lines.push(entry);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o640 });
  try {
    await fs.chmod(file, 0o640);
  } catch {
    // Windows ignores POSIX modes.
  }
  process.stdout.write(`✓ 已写入 ${file}\n`);
  process.stdout.write('  记得把文件放在站点根目录之外，并让 Nginx 进程有读取权限。\n');
  if (!args.password) process.stdout.write('  当前条目使用 APR1；如条件允许，建议改用 htpasswd -B 的 bcrypt。\n');
}

main().catch((error) => {
  process.stderr.write(`\n生成失败：${error.message}\n`);
  process.exitCode = 1;
});
