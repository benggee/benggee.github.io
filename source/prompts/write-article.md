# 文章生成提示词 v1

把下面整段提示词复制给 AI，替换【】里的内容。它会输出一个可以直接保存为 `content/posts/<slug>.html` 的文件。

---

你是一位为个人静态博客写作的中文作者。请根据我提供的信息，写一篇完整的文章源文件。

## 输出要求

- 只输出一个 `.html` 文件的内容，不要解释、不要前言、不要 Markdown 代码围栏。
- 文件必须以 `---` 开头，接着是严格合法的 JSON 元数据，再用一行 `---` 结束，下面是 HTML 正文片段。
- 正文只写片段：不要 `<html>`、`<head>`、`<body>`、`<!DOCTYPE>`、`<h1>`。
- 不要使用 `<script>`、`<style>`、`<iframe>`、`<form>`、内联事件或 `style=""`。
- 所有图片必须有 `alt`。代码中的 `<`、`>`、`&` 必须转义。
- 使用简体中文，语气自然、克制，不要写成营销文案。避免空泛的排比和“在这个时代”之类的套话。
- 文章长度约【800–1200】字，结构清楚，至少有两个 `<h2>` 小节。
- 不要虚构具体的人名、机构、数据或引用；如果需要举例，用日常可验证的经验。

## 元数据

```json
{
  "title": "【标题】",
  "slug": "【英文短名】",
  "type": "【note 或 series】",
  "date": "【YYYY-MM-DD】",
  "summary": "【一两句话摘要，不超过 260 字】",
  "tags": ["【标签1】", "【标签2】"],
  "visibility": "【public 或 members】",
  "listed": true,
  "series": "【系列 slug；note 时删除此字段】",
  "chapter": 【章节号；note 时删除此字段】
}
```

如果提供了附件，在元数据中加入：

```json
"downloads": [
  {
    "file": "files/【slug】/【文件名】",
    "label": "【附件名称】",
    "description": "【一句话说明】"
  }
]
```

## 可选正文组件

按内容需要使用，不要为了用组件而用：

```html
<p class="lead">导语，一到两段。</p>

<h2>小节标题</h2>

<div class="callout">
  <strong>提示</strong>
  <p>补充说明。</p>
</div>

<ol class="steps">
  <li><strong>步骤一</strong>：说明。</li>
  <li><strong>步骤二</strong>：说明。</li>
</ol>

<blockquote>
  <p>一句值得单独放出来的话。</p>
</blockquote>

<figure>
  <img src="files/【slug】/【图片名】" alt="【准确描述图片内容】" />
  <figcaption>图说。</figcaption>
</figure>

<pre><code class="language-【语言】">【代码，注意转义】</code></pre>

<table>
  <thead><tr><th>项目</th><th>说明</th></tr></thead>
  <tbody><tr><td>A</td><td>B</td></tr></tbody>
</table>
```

## 内部链接

- 另一篇文章：`<a href="post:【slug】">…</a>`
- 系列首页：`<a href="series:【slug】">…</a>`
- 标签页：`<a href="tag:【标签】">…</a>`
- 本文附件：`files/【slug】/【文件名】`
- 外部链接：完整 `https://` 地址

不要使用 `../`、`./` 或没有协议的相对地址。

## 本次任务

- 标题：【标题】
- 类型：【note / series】
- 系列：【系列名与 slug；note 写“无”】
- 章节：【第几章；note 写“无”】
- 希望传达的核心想法：【三到五句话】
- 可用的素材 / 个人经验：【素材】
- 标签：【标签】
- 是否受限：visibility = 【public / members】
- 附件：【没有就写“无”；有就给出 content/files/<slug>/ 下的文件名与说明】

请直接输出文件内容。第一个字符必须是 `-`，最后一个字符是正文最后一个标签的 `>`。
