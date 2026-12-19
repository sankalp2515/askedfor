// Convert a Jira description (Atlassian Document Format) to plain text,
// one list item, paragraph, heading or code line per line (docs/contracts.md §1).
// No dependencies, so it runs in tests without Forge.

const BLOCKS = new Set(['paragraph', 'heading', 'codeBlock']);

function inline(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention') return node.attrs?.text || '';
  if (node.type === 'emoji') return node.attrs?.text || node.attrs?.shortName || '';
  if (node.type === 'inlineCard') return node.attrs?.url || '';
  if (node.type === 'date') return node.attrs?.timestamp
    ? new Date(Number(node.attrs.timestamp)).toISOString().slice(0, 10) : '';
  return (node.content || []).map(inline).join('');
}

function walk(node, out) {
  if (!node) return;
  if (BLOCKS.has(node.type)) {
    for (const line of inline(node).split('\n')) out.push(line);
    return;
  }
  for (const child of node.content || []) walk(child, out);
}

export function adfToText(doc) {
  if (doc == null) return '';
  if (typeof doc === 'string') return doc;
  const out = [];
  walk(doc, out);
  return out.map(l => l.trim()).filter(Boolean).join('\n');
}
