import { createHash } from 'node:crypto';

const marker = /^(?:[-*+•‣▪–—]|\d+[.)]|\(\d+\))\s+/u;
const heading = /^(?:#{1,6}\s+.*|(?:acceptance criteria|requirements|description|user story|scope|summary|notes|background):?|[^.!?:]+:)$/iu;
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

export function splitRequirements(text) {
  if (typeof text !== 'string') throw new TypeError('Expected plain text');
  const occurrences = new Map();
  const lines = [];
  function append(value) {
    const clean = value.trim();
    if (!clean) return;
    const normalized = clean.replace(/\s+/gu, ' ').toLowerCase();
    const hash = createHash('sha256').update(normalized).digest('hex').slice(0, 16);
    const count = (occurrences.get(hash) ?? 0) + 1;
    occurrences.set(hash, count);
    lines.push({ id: 'r-' + hash + (count > 1 ? '-' + count : ''),
      index: lines.length, text: clean, hash });
  }
  for (const raw of text.split(/\r\n?|\n/u)) {
    const line = raw.trim();
    if (!line || heading.test(line)) continue;
    if (marker.test(line)) {
      append(line.replace(marker, '').replace(/^\[[ xX]\]\s+/, ''));
      continue;
    }
    for (const { segment } of sentences.segment(line)) append(segment);
  }
  return lines;
}
