import { createElement } from 'react';

/** Renders **bold** spans as <strong>. Works on plain strings — no HTML is ever parsed. */
function renderInline(text, keyPrefix) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, i) =>
      part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
        <strong key={`${keyPrefix}-${i}`}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );
}

/** Splits model output into paragraph and list blocks. */
export function parseBlocks(text = '') {
  const blocks = [];
  let list = null;
  const flush = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^#{1,6}\s+/, '');
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (list?.type !== type) {
        flush();
        list = { type, items: [] };
      }
      list.items.push((bullet ?? numbered)[1]);
      continue;
    }
    flush();
    if (line) blocks.push({ type: 'p', text: line });
  }
  flush();
  return blocks;
}

/**
 * Safe, minimal Markdown-ish formatter for assistant replies. Output is built
 * from React elements, so model text can never inject markup (XSS-safe).
 */
export function formatMessage(text) {
  return parseBlocks(text).map((block, i) =>
    block.type === 'p'
      ? createElement('p', { key: i }, renderInline(block.text, i))
      : createElement(
          block.type,
          { key: i },
          block.items.map((item, j) => <li key={j}>{renderInline(item, `${i}-${j}`)}</li>),
        ),
  );
}
