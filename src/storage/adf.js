// Convert a Jira description (Atlassian Document Format) to plain text for splitRequirements().
// Keeps structure the splitter understands: one "- " line per list item (a multi-sentence bullet
// stays one requirement), "# " for headings (skipped by the splitter), plain lines for paragraphs.
// No dependencies, so it runs in tests without Forge.

function inline(node, breakAs) {
  if (!node) return '';
  switch (node.type) {
    case 'text': return node.text || '';
    case 'hardBreak': return breakAs;
    case 'mention': return node.attrs?.text || '';
    case 'emoji': return node.attrs?.text || node.attrs?.shortName || '';
    case 'inlineCard': return node.attrs?.url || '';
    case 'status': return node.attrs?.text || '';
    case 'date': return node.attrs?.timestamp
      ? new Date(Number(node.attrs.timestamp)).toISOString().slice(0, 10) : '';
    default: return (node.content || []).map(n => inline(n, breakAs)).join('');
  }
}

const LISTS = new Set(['bulletList', 'orderedList', 'taskList']);
const ITEMS = new Set(['listItem', 'taskItem']);

function walk(node, out) {
  if (!node) return;
  if (node.type === 'heading') { out.push('# ' + inline(node, ' ')); return; }
  if (node.type === 'paragraph') { out.push(...inline(node, '\n').split('\n')); return; }
  if (node.type === 'codeBlock') { out.push(...inline(node, '\n').split('\n')); return; }
  if (ITEMS.has(node.type)) {
    // taskItem holds inline content directly; listItem wraps it in paragraphs.
    const own = (node.content || []).filter(c => !LISTS.has(c.type));
    const text = node.type === 'taskItem' ? inline(node, ' ')
      : own.map(c => inline(c, ' ')).join(' ');
    if (text.trim()) out.push('- ' + text.replace(/\s+/g, ' ').trim());
    for (const c of node.content || []) if (LISTS.has(c.type)) walk(c, out);
    return;
  }
  for (const child of node.content || []) walk(child, out);
}

export function adfToText(doc) {
  if (doc == null) return '';
  if (typeof doc === 'string') return doc;
  const out = [];
  walk(doc, out);
  return out.map(l => l.trim()).filter(l => l && l !== '#' && l !== '-').join('\n');
}
