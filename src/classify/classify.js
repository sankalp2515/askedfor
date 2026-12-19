import { messages } from './prompt.js';
import { valueChange } from './units.js';

// Scan top-level objects only. Never accept a nested result inside a broken envelope.
function parse(raw, lines) {
  if (typeof raw !== 'string') throw new Error();
  let depth = 0, start, last, quoted = false, escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (escaped) escaped = false;
    else if (quoted && c === '\\') escaped = true;
    else if (depth && c === '"') quoted = !quoted;
    else if (!quoted && c === '{' && depth++ === 0) start = i;
    else if (!quoted && c === '}' && depth && --depth === 0) last = raw.slice(start, i+1);
  }
  const { results } = JSON.parse(last);
  if (!Array.isArray(results) || results.length !== lines.length) throw new Error();
  const byId = new Map();
  for (const { id, label, reason } of results) {
    if (byId.has(id) || !['ASKED','REWORDED','ADDED'].includes(label) ||
        typeof reason !== 'string' || !reason.trim()) throw new Error();
    byId.set(id, { id, label, reason: reason.trim() });
  }
  return lines.map(({id}) => {
    if (!byId.has(id)) throw new Error();
    return byId.get(id);
  });
}

const failed = error => ({status:'not_checked', results:[], error});

export async function classify({request, lines}, {llm, deadlineMs = 20000}) {
  if (typeof request !== 'string' || !request.trim() || !Array.isArray(lines) ||
      !lines.length || lines.length > 60 || lines.some(l => typeof l?.id !== 'string' ||
        !l.id.trim() || typeof l.text !== 'string' || !l.text.trim()) ||
      new Set(lines.map(l => l.id)).size !== lines.length) return failed('Invalid request or lines.');
  const end = Date.now() + deadlineMs;
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = end - Date.now();
    if (!(remaining > 0)) break;
    let timer;
    try {
      const raw = await Promise.race([
        llm(messages(request, lines)),
        new Promise((_, reject) => { timer = setTimeout(reject, remaining); })
      ]);
      const results = parse(raw, lines);
      for (const [i, row] of results.entries()) {
        const change = valueChange(request, lines[i].text);
        if (change) Object.assign(row, {label:'ADDED', valueChange:change,
          reason:'The request says ' + change.request + ' but the ticket says ' + change.ticket + '.'});
      }
      if (Date.now() >= end) break;
      return {status:'ok', results};
    } catch {
      // No partial approvals. Retry at most once within the original deadline.
    } finally { clearTimeout(timer); }
  }
  return failed('Could not check all requirements.');
}
