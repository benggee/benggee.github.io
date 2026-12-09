/**
 * Article source format v1:
 *
 *   ---
 *   { "title": "...", ... }
 *   ---
 *   <p>HTML fragment…</p>
 *
 * The front matter is strict JSON on purpose: easy for AI to emit, impossible
 * to half-parse, and validated before anything is written to dist/.
 */
export function parseArticleSource(raw, file = 'article') {
  const text = String(raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('---\n')) {
    throw new Error(
      `${file}: 文件必须以一行 --- 开头，接着是 JSON 元数据，再用一行 --- 结束。`,
    );
  }

  const closing = text.indexOf('\n---', 4);
  if (closing === -1) {
    throw new Error(`${file}: 找不到结束元数据的 --- 行。`);
  }

  const jsonText = text.slice(4, closing).trim();
  if (!jsonText) {
    throw new Error(`${file}: 元数据是空的，至少需要 title、slug、日期等字段。`);
  }

  let meta;
  try {
    meta = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(`${file}: 元数据不是合法 JSON：${error.message}`);
  }

  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
    throw new Error(`${file}: 元数据必须是一个 JSON 对象。`);
  }

  let cursor = closing + 4;
  if (text[cursor] === '\n') cursor += 1;
  const body = text.slice(cursor).trim();

  return { meta, body };
}

export function parsePageSource(raw, file = 'page') {
  const text = String(raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('---\n')) {
    return { meta: {}, body: text.trim() };
  }

  const closing = text.indexOf('\n---', 4);
  if (closing === -1) throw new Error(`${file}: 找不到结束元数据的 --- 行。`);

  let meta;
  try {
    meta = JSON.parse(text.slice(4, closing).trim());
  } catch (error) {
    throw new Error(`${file}: 元数据不是合法 JSON：${error.message}`);
  }

  return {
    meta: meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {},
    body: text.slice(closing + 4).trim(),
  };
}
