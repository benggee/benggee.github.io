# 程序员班吉 · BENGGEE

一个面向程序员的**静态知识库**，也是 `benggee.github.io` 的源代码。

内容从原来的 Docsify 知识库迁移而来：72 篇 Markdown 整理为 **66 篇文章、6 个系列**，保留原目录层级、图片、代码块与更新时间。站点仍然完全静态、零运行时依赖，支持客户端搜索、系列章节索引、RSS、Sitemap，也保留可选的 Nginx 权限控制能力。

![首页](docs/preview-home-light.png)

![文章与系列目录](docs/preview-article.png)

![系列与分组](docs/preview-series.png)

## 特性

- **两种内容形态**：独立专题「笔记」，和按章节组织的「系列」。
- **系列分组**：系列章节可用 `section` 字段分组（如 Python、Kubernetes、Vim），桌面端右侧索引和系列页都会显示分组。
- **系列章节索引**：桌面端固定在右侧，移动端折叠在正文上方；自动生成上一章 / 下一章。
- **居中阅读排版**：1120px 页面容器、720px 正文栏，系统字体、留白克制，浅色 / 深色两套主题。
- **真正的静态**：没有数据库、没有后端进程、没有 npm 运行时依赖，只有 Node 构建脚本。
- **AI 友好**：严格 JSON 元数据 + 语义化 HTML 正文，格式、组件和提示词都有文档。
- **权限控制**：文章可标记 `visibility: members`，构建时生成 Nginx Basic Auth 规则；附件目录一并保护。
- **两套构建目标**：服务器版本包含全部文章；GitHub Pages 版本自动排除受限文章、附件和搜索条目。
- **文件下载**：文章可附带 PDF / ZIP / CSS 等文件，自动生成下载卡片与文件大小。
- **客户端搜索**：零依赖搜索弹层，支持 `/` 与 `Ctrl/Cmd + K`；只索引公开文章。
- **RSS / Sitemap / 404 / 401**：开箱即用。
- **尊重阅读**：无第三方脚本、无 Cookie、无统计、无广告位。
- **旧链接兼容**：保留一份 Docsify 路径映射，旧的 `#/path.md` 书签会跳转到新地址。
- **可验证**：`npm test` 会构建服务器版与 GitHub 版，并检查权限、搜索、链接和 Nginx 规则。

![移动端](docs/preview-mobile-390.png)

![搜索](docs/preview-search.png)

## 快速开始

要求：Node.js 20 或更高版本。**不需要 `npm install`**，项目没有第三方依赖。

```bash
npm run build
npm run dev
```

打开 <http://127.0.0.1:4173/>。受保护文章在开发服务器中的测试账号是 `demo` / `demo`（可用 `BLOG_DEV_USER`、`BLOG_DEV_PASS` 修改）。

> Windows PowerShell 如果提示 `npm.ps1` 因执行策略被禁止运行，把命令换成 `npm.cmd run build` / `npm.cmd run dev`，或直接运行 `node scripts/build.mjs`。这是 Windows 的脚本执行策略，不是项目依赖问题。

```bash
npm run preview     # 构建服务器版，但关闭权限检查，直接预览全部页面
npm test            # 构建两套目标并运行回归检查
```

## 目录

```text
content/
  posts/                    每篇文章一个 .html（JSON front matter + HTML 片段）
  series/                   每个系列一个 .json
  pages/about.html          关于页
  files/<slug>/             该文章的图片、PDF、ZIP 等附件
  taxonomy.json             标签显示名 → URL slug
assets/
  css/main.css              全站样式
  js/main.js                主题、搜索、目录、筛选、复制等交互
  js/theme-init.js          避免深色模式闪烁
scripts/
  build.mjs                 构建入口
  lib/                      内容校验、HTML 处理、模板、Nginx 配置
  serve.mjs                 本地静态服务器（可模拟 Basic Auth）
  dev.mjs                   构建 + 监听 + 预览
  passwd.mjs                生成 Nginx 可读的 APR1 密码条目
  test.mjs                  回归测试
deploy/nginx/
  site.conf.example         服务器配置示例
  access.conf               构建生成，勿手改（gitignore）
  access-map.json           本地预览用的访问映射（gitignore）
docs/
  AI-ARTICLE-FORMAT.md      文章格式与组件
  frontmatter.schema.json   元数据 JSON Schema
prompts/
  write-article.md          可直接复制给 AI 的提示词
.github/workflows/pages.yml GitHub Pages 自动部署
```

## 写一篇文章

1. 打开 [`docs/AI-ARTICLE-FORMAT.md`](docs/AI-ARTICLE-FORMAT.md)，或把 [`prompts/write-article.md`](prompts/write-article.md) 复制给 AI。元数据的机器可读定义在 [`docs/frontmatter.schema.json`](docs/frontmatter.schema.json)。
2. 让它输出一个 `.html` 文件内容，保存到 `content/posts/<slug>.html`。
3. 如果需要附件，把文件放进 `content/files/<slug>/`，并在元数据 `downloads` 中登记。
4. 运行 `npm run build`，构建器会校验格式并生成页面。

也可以手动创建：

```bash
npm run new -- --title "标题" --slug my-post --tags "随笔,日常"
```

一篇笔记的最小结构：

```html
---
{
  "title": "在雨里走一段路",
  "slug": "rainy-walk",
  "type": "note",
  "date": "2026-12-04",
  "summary": "一句话摘要。",
  "tags": ["随笔", "日常"],
  "visibility": "public",
  "listed": true
}
---
<p class="lead">正文从这里开始。</p>

<h2>一个小节</h2>

<p>正文……</p>
```

### 系列

先创建 `content/series/<slug>.json`：

```json
{
  "slug": "paper-blog",
  "title": "把博客做成一张纸",
  "description": "系列简介。",
  "visibility": "public",
  "status": "ongoing",
  "startDate": "2026-10-08",
  "tags": ["静态博客", "构建"]
}
```

章节文章使用：

```json
"type": "series",
"series": "paper-blog",
"chapter": 1
```

构建器会按 `chapter` 排序，自动生成系列首页、右侧章节索引、上一章 / 下一章。章节可以单独设置 `visibility`；系列受限时，所有章节也会被视为受限。

## 权限

在 `permissions.json` 中定义认证域：

```json
{
  "realms": {
    "members": {
      "label": "会员",
      "realm": "程序员班吉 · 会员阅读",
      "htpasswd": "/etc/nginx/blog/members.htpasswd"
    }
  },
  "extraRules": []
}
```

文章元数据写：

```json
"visibility": "members"
```

然后构建服务器版本：

```bash
npm run build -- --target server
```

会生成 `deploy/nginx/access.conf`，为以下路径加上 Basic Auth：

- `/posts/<slug>.html`
- `files/<slug>/` 及其目录入口
- 受保护的系列首页

同时会生成 `deploy/nginx/access-map.json`，本地预览服务器读取它来模拟同样的 401 行为。

### 密码文件

密码文件不放在仓库里。服务器上使用 `htpasswd`：

```bash
sudo htpasswd -B /etc/nginx/blog/members.htpasswd alice
```

没有 `htpasswd` 时，可以在项目里生成 APR1 条目：

```bash
node scripts/passwd.mjs --file members.htpasswd --user alice
```

生产环境建议 bcrypt + HTTPS。Basic Auth 只做 Base64，不是加密。

### 多个权限级别

在 `realms` 中增加 `friends`、`team` 等键，文章写 `"visibility": "friends"` 即可。每个 realm 有自己的密码文件与认证提示。

可选的 `allow` 数组会生成 `satisfy any`：来自这些地址的请求可以跳过密码，其余请求仍需 Basic Auth。

```json
{
  "realms": {
    "team": {
      "label": "团队",
      "realm": "BENGGEE · Team",
      "htpasswd": "/etc/nginx/blog/team.htpasswd",
      "allow": ["127.0.0.1", "10.0.0.0/8"]
    }
  }
}
```

`extraRules` 可以为不隶属于文章的文件增加额外保护。把独立文件放在 `static/downloads/`，构建后会出现在站点根路径，再用规则保护它：

```json
"extraRules": [
  { "path": "/downloads/handbook.pdf", "realm": "members" }
]
```

（`static/` 适合 CNAME、独立下载文件等站点级资源；它会原样合并到 `dist/` 根目录。）

### `listed: false`

只控制“是否出现在列表中”，不是权限。它可以和 `visibility` 组合，得到“知道 URL 且有密码才能读”的草稿页。系列章节不允许 `listed: false`，请用 `visibility`。

## 发布到 benggee.github.io

这个仓库是 GitHub 用户站点，Pages 从 `master` 根目录直接发布。发布结构是：

```text
/                    构建产物（index.html、assets/、posts/、series/ …）
/source/             本项目的完整源码
/.nojekyll           禁用 Jekyll
```

发布命令：

```bash
npm run build:github
```

然后把 `dist/` 的内容同步到仓库根目录，把项目源码放进 `source/`，提交并推送 `master`。原 Docsify 版本已归档在 `docsify-archive` 分支，随时可以回看。

> `.github/workflows/pages.yml` 适用于其他采用 GitHub Actions 部署的仓库。在本用户站点中，它位于 `source/.github`，不会作为根工作流执行。

## 部署到其他 GitHub Pages 仓库

仓库自带 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)。

1. 把仓库推到 GitHub。
2. Settings → Pages → Source 选择 **GitHub Actions**。
3. 推送到 `main`，工作流会构建公开版本并发布。

工作流会自动处理两种站点：

- 仓库名是 `用户名.github.io`：`SITE_BASE=/`
- 普通仓库 `blog`：`SITE_BASE=/blog/`

**公开构建只包含 `visibility: public` 的文章。** 受限文章、它们的附件、以及相关搜索 / RSS / Sitemap 条目都不会写入 `dist/`。这是安全边界，不用前端密码假装保护。

自定义域名时，把工作流里的 `SITE_URL` 改成你的域名，并把 `SITE_BASE` 设为 `/`。

## 部署到自己的 Nginx

```bash
npm run build -- --target server --base /

rsync -av --delete dist/ user@server:/var/www/blog/
scp deploy/nginx/access.conf user@server:/etc/nginx/snippets/blog-access.conf
```

服务器上：

```bash
sudo htpasswd -B /etc/nginx/blog/members.htpasswd alice
sudo nginx -t && sudo systemctl reload nginx
```

以 [`deploy/nginx/site.conf.example`](deploy/nginx/site.conf.example) 为站点配置起点，确认：

- `root` 指向 `dist/` 的部署目录；
- `include /etc/nginx/snippets/blog-access.conf;` 在 `server` 块内；
- `error_page 401 /401.html;`，并让 `/401.html` 为 `internal`；
- 配置 HTTPS。Basic Auth 离开 TLS 没有安全意义。

更详细的步骤见 [`deploy/nginx/README.md`](deploy/nginx/README.md)。

> 服务器构建假设站点在域名根路径 `/`。如果必须部署到子路径，建议给博客一个独立子域名，或同时调整 Nginx 的 `root` / `alias` 与 `basePath`。

## 配置与定制

### 站点信息

编辑 [`site.config.json`](site.config.json)：

- `title` / `titleEn` / `tagline` / `description` / `author`
- `url`：正式域名。留空会省略 canonical、sitemap 和绝对 RSS 链接。
- `basePath`：默认 `/`；GitHub 项目页用 `/repo/`，通常由 `SITE_BASE` 覆盖。
- `email` / `github`
- `home.headline` / `home.intro` / `home.about`
- `startYear`

构建时也可以用环境变量覆盖：

```bash
SITE_URL=https://example.com SITE_BASE=/ npm run build
```

### 标签 URL

在 [`content/taxonomy.json`](content/taxonomy.json) 里把中文标签映射到 ASCII slug。未登记的标签会自动生成 `t-<hash>`，但建议手动登记。

### 视觉

主要颜色、字体、宽度在 `assets/css/main.css` 顶部的 CSS 变量里：

```css
:root {
  --paper: #f6f2ea;
  --ink: #211e19;
  --accent: #a8442c;
  --page: 1120px;
  --prose: 720px;
}
```

替换 `assets/favicon.svg` 与 `assets/og-default.svg` 可以换站点图标和分享图。`static/` 目录（可选）里的文件会原样合并到产物根目录，例如 `CNAME`。

### 主题与调试

- 主题跟随系统；切换后写入 `localStorage`。
- 任意页面加 `?theme=light` 或 `?theme=dark` 可以强制主题，便于截图或分享。

## 构建命令

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 服务器构建：全部文章 + Nginx 权限配置 |
| `npm run build:github` | 公开构建：只包含 public 内容，不含权限配置 |
| `npm run dev` | 构建、启动预览、监听内容变化 |
| `npm run preview` | 构建服务器版并关闭权限检查 |
| `npm test` | 双目标构建 + APR1 向量 + 链接 / 权限 / 搜索检查 |
| `npm run new` | 创建文章骨架 |
| `npm run passwd` | 生成 htpasswd 条目 |
| `npm run check` | 服务器构建并检查站内链接 |

构建输出在 `dist/`。每次构建会清空并重建，便于部署时 `rsync --delete`。

## 设计说明

- **居中而不是全屏**：内容容器最大 1120px，正文栏 720px。宽屏留出页边，窄屏自动收窄。
- **排版稳定**：系统字体、单一正文栏、明确的标题层级、克制的强调色；不使用会把中文排崩的外部字体。
- **系列索引**：桌面右侧 sticky，章节与页内目录并列；移动端变成顶部可展开的 `<details>`。
- **交互克制**：只有主题、搜索、筛选、复制、进度和目录高亮，全部渐进增强；关闭 JavaScript 仍可阅读和导航。
- **打印**：文章页有单独的打印样式，隐藏导航、侧栏与下载按钮。

## 已知边界

- 搜索是浏览器端对 `search-index.json` 的简单匹配，适合个人站点；文章非常多时应换成构建期索引或独立搜索服务。
- 权限只由 Nginx 执行。GitHub Pages 没有权限；公开构建会排除受限内容，但**不要**把真正的机密提交进公开仓库的 Git 历史。
- 不支持后台编辑、定时发布、评论、访问统计。这些都可以以后加，但不属于这个静态版本。
- 每次构建全量生成，没有增量缓存。对几十到几百篇文章足够快。

## 内容来源

- 原 Docsify 站点：<https://github.com/benggee/benggee.github.io>（`master` 旧历史与 `docsify-archive` 分支）
- 迁移后：66 篇文章，6 个系列，38 个标签
- 原站的作者、备案信息、公众号与外部文章链接均保留在「关于」页和正文中

站点名称、作者、GitHub 地址和域名都在 [`site.config.json`](site.config.json) 中。如果要在别的域名或仓库下复用，修改 `url`、`basePath` 与 `permissions.json` 即可。

这个项目属于程序员班吉。愿你也能把零散的知识，整理成一张自己的网。
