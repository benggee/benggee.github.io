# 文章格式 v1 · AI 写作与构建契约

这个项目不要求你手写整页 HTML。每篇文章是一个 **带 JSON 元数据的 HTML 片段**，构建器负责把它变成完整的静态页面。格式固定，是为了让 AI 每次都能写出同样结构、同样可以被构建器接住的内容。

## 1. 放在哪里

```text
content/posts/<slug>.html
```

- 文件名必须与元数据里的 `slug` 完全一致。
- `slug` 只能使用小写英文、数字和连字符，例如 `why-static-blog`。
- 系列章节也放在同一个目录，用 `type: "series"` 和 `series` / `chapter` 标记归属。

## 2. 文件结构

```html
---
{
  "title": "文章标题",
  "slug": "article-slug",
  "type": "note",
  "date": "2026-12-01",
  "summary": "一两句话说明这篇文章在讲什么。",
  "tags": ["随笔", "日常"],
  "visibility": "public",
  "listed": true
}
---
<p class="lead">正文从这里开始。</p>

<h2>第一个小节</h2>

<p>正文……</p>
```

- 第一行必须是 `---`。
- 中间必须是**严格合法的 JSON**（不能有注释、尾逗号、单引号）。
- 再用一行 `---` 结束元数据，下面是 HTML 片段。
- 不要用 Markdown 代码围栏包住整个文件。

## 3. 元数据字段

机器可读的 JSON Schema 在 [`frontmatter.schema.json`](frontmatter.schema.json)，可用于编辑器或 AI 工具做预校验；构建器运行时还会做更严格的语义检查。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | 文章标题，1–120 字。页面会用它生成 `<h1>`。 |
| `slug` | 是 | URL 短名，小写英文/数字/连字符，必须与文件名一致。 |
| `type` | 是 | `note`（笔记）或 `series`（系列章节）。 |
| `date` | 是 | 首次发布日期，`YYYY-MM-DD`，必须是真实日期。 |
| `updated` | 否 | 最后修改日期，不能早于 `date`。 |
| `summary` | 是 | 纯文本摘要，1–260 字。用于列表、搜索、RSS 与页面 description。 |
| `tags` | 是 | 1–6 个标签，纯文本，不要带 `#`。建议在 `content/taxonomy.json` 登记 slug；未登记时会自动生成 `t-<hash>`。 |
| `visibility` | 否 | 默认 `public`。也可以填 `permissions.json` 中定义过的 realm，例如 `members`。 |
| `listed` | 否 | 默认 `true`。设为 `false` 后不出现在首页、归档、标签、搜索、RSS、站点地图，但页面仍会生成。 |
| `series` | 系列必填 | 系列 slug，对应 `content/series/<slug>.json`。 |
| `chapter` | 系列必填 | 章节序号，从 1 开始的正整数。 |
| `section` | 否 | 系列章节的分组名，例如 `Python`、`性能优化`。用于在系列目录中分组显示。 |
| `downloads` | 否 | 附件数组，最多 8 个，见第 7 节。 |

### visibility 与构建目标

- `public`：公开。GitHub Pages 构建会包含它。
- `members`（或自定义 realm）：受限。服务器构建会生成 Nginx Basic Auth 规则；GitHub Pages 构建会**完全排除**这篇内容，不会通过隐藏或前端密码来“保护”它。
- 系列章节的最终可见性取“文章 + 系列”中更严格的那个：系列受限时，章节也受限。
- `listed: false` 只是不列出，不是权限。真正的权限靠 `visibility` 与服务器配置。

## 4. 两个完整示例

### 笔记

```html
---
{
  "title": "在雨里走一段路",
  "slug": "rainy-walk",
  "type": "note",
  "date": "2026-12-04",
  "summary": "雨把城市调成了静音。那天我没有带伞，也没有赶时间。",
  "tags": ["随笔", "日常"],
  "visibility": "public",
  "listed": true
}
---
<p class="lead">下午四点，雨忽然大起来。</p>

<h2>雨把城市调成了静音</h2>

<p>我沿着河边的辅路走。</p>
```

### 系列章节

```html
---
{
  "title": "为什么我重新做一个静态博客",
  "slug": "why-static-blog",
  "type": "series",
  "date": "2026-10-08",
  "summary": "不是因为它更先进，而是因为它更安静。",
  "tags": ["静态博客", "构建"],
  "series": "paper-blog",
  "chapter": 1,
  "visibility": "public",
  "listed": true
}
---
<p class="lead">上一次认真写博客，还是在一个带后台的程序上。</p>

<h2>动态的重量</h2>

<p>动态博客需要持续照顾。</p>
```

## 5. 正文规则

### 必须

- 只写**片段**：从 `<p>`、`<h2>` 等开始，到最后一个段落结束。
- 标题层级从 `<h2>` 开始，小节内部用 `<h3>`；不要写 `<h1>`。
- 图片必须有 `alt`，装饰图可以写 `alt=""`。
- 代码块写成 `<pre><code class="language-css">…</code></pre>`；代码里的 `<`、`>`、`&` 要转义成 `&lt;`、`&gt;`、`&amp;`。
- 引用用 `<blockquote>`，列表用 `<ul>` / `<ol>`。

### 禁止

- 整页结构：`<html>`、`<head>`、`<body>`、DOCTYPE。
- `<script>`、`<style>`、`<iframe>`、`<form>`、`<base>`、`<meta>` 等会接管页面或引入脚本的标签。
- 内联事件：`onclick`、`onload` 等。
- `style=""` 内联样式。请使用下面的内置组件类名，保持全站排版一致。
- `javascript:` 链接。
- 相对路径（如 `../image.png`、`foo.html`）。请使用下文的链接写法。

## 6. 链接、图片与本地文件

正文里可以使用四种地址：

| 写法 | 变成 |
| --- | --- |
| `href="post:another-slug"` | 另一篇文章的 URL |
| `href="series:paper-blog"` | 系列首页 |
| `href="tag:设计"` | 标签页（需在 taxonomy 里登记） |
| `href="files/<slug>/name.pdf"` | 该文章自己的附件或图片 |
| `href="https://example.com"` | 外部链接 |

- 本地文件必须放在 `content/files/<slug>/` 下，`slug` 必须是当前文章自己的 slug。构建器会拒绝路径越界和跨文章引用。
- 图片示例：

```html
<figure>
  <img src="files/rainy-walk/rain.svg" alt="雨天的窗外，灰绿色的天光与斜落的雨线" />
  <figcaption>雨里的城市没有调低音量，只是被调低了。</figcaption>
</figure>
```

- 外部链接会自动加上 `target="_blank"` 与 `rel="noopener noreferrer"`。
- 指向受限文章的内部链接，在 GitHub Pages 公开构建里会退化成不可点击的灰色文字，而不是 404。

## 7. 附件下载

`downloads` 里的文件同样必须放在 `content/files/<slug>/` 下：

```json
"downloads": [
  {
    "file": "files/reading-progress/reading-progress.css",
    "label": "阅读进度条 CSS",
    "description": "本文使用的两像素进度条样式。"
  }
]
```

- 构建时自动读取文件大小与扩展名，在文章末尾生成下载卡片。
- 附件继承文章权限：服务器构建会连同 `files/<slug>/` 目录一起加锁，公开构建则不会复制受限文章的附件。
- 一个文件只能写一次；构建器会检查文件是否存在。

## 8. 可用组件

### 导语

```html
<p class="lead">开头这一段，字号略大。</p>
```

### 提示框

```html
<div class="callout">
  <strong>标题</strong>
  <p>补充说明。</p>
</div>

<div class="callout callout--tip">…</div>
<div class="callout callout--warn">…</div>
```

### 步骤

```html
<ol class="steps">
  <li><strong>第一步</strong>：说明。</li>
  <li><strong>第二步</strong>：说明。</li>
</ol>
```

### 术语表

```html
<dl class="glossary">
  <dt>术语</dt>
  <dd>解释。</dd>
</dl>
```

### 代码块

```html
<pre><code class="language-js">const answer = 42;</code></pre>
```

### 表格

```html
<table>
  <thead><tr><th>项目</th><th>说明</th></tr></thead>
  <tbody><tr><td>A</td><td>B</td></tr></tbody>
</table>
```

### 其他

- `<blockquote>`：引文
- `<mark>`：高亮
- `<kbd>`：按键
- `<hr>`：分隔
- `<strong>` / `<em>` / `<code>`：常规行内样式

## 9. 构建器会检查什么

运行 `npm run build` 时，以下问题会直接让构建失败，并指出文件名：

1. 缺少 `---`、JSON 不合法、缺少必填字段；
2. slug 不合法或与文件名不一致；
3. 日期不存在，或 `updated` 早于 `date`；
4. 标签为空、重复、超过 6 个；
5. 系列不存在、章节号不是正整数、章节号重复；
6. 正文出现禁止标签、内联事件、`style` 属性；
7. 图片缺少 `alt`；
8. 本地附件不存在、路径不在当前文章目录下；
9. 内部链接 `post:` / `series:` / `tag:` 找不到目标。

发现错误时，先修源文件，再重新构建。不要绕过校验去手改 `dist/`，因为下次构建会覆盖它。

## 10. 给 AI 的提示词

把 `prompts/write-article.md` 复制给模型，填入标题、类型、系列、章节、素材，让它只输出一个完整的 `.html` 文件内容。生成后保存到 `content/posts/<slug>.html`，运行：

```bash
npm run build
```

如果要发布到自己的服务器，再运行：

```bash
npm run build -- --target server
```

## 11. 一句话检查清单

- [ ] 第一行 `---`，JSON 合法，slug 与文件名一致
- [ ] 有 title / date / summary / tags / type
- [ ] 系列章节有 series 与 chapter
- [ ] 正文没有 h1、script、style、on\*、相对路径
- [ ] 图片有 alt，本地文件在 `files/<slug>/`
- [ ] 需要权限的文章写了 `visibility`，并重新生成了 Nginx 配置
