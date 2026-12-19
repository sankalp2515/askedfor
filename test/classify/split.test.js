import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { splitRequirements as split } from '../../src/classify/split.js';

for (const [input, expected] of [
  ['', []],
  ['# Export\nAcceptance criteria:\n- Save it. Keep it.\n* Retry', ['Save it. Keep it.', 'Retry']],
  ['1. Edit\r\n2) Undo\r(3) Redo', ['Edit','Undo','Redo']],
  ['Save changes. Then exit!', ['Save changes.', 'Then exit!']],
  ['• Pay $1.50\n  – Refund', ['Pay $1.50','Refund']],
  ['Use v1.2. Limit to 1.5 days.', ['Use v1.2.', 'Limit to 1.5 days.']],
  ['  A   B\n• a b\n3. A B', ['A   B','a b','A B']],
  ['Requirements\n- [ ] Export\n- [x] Print', ['Export','Print']],
  ['## Scope\n\nSecurity:\nUse https://a.example.com', ['Use https://a.example.com']],
  ['• 20 minutes\nKeep 1,800 seconds', ['20 minutes','Keep 1,800 seconds']],
]) test(JSON.stringify(input), () => {
  const lines = split(input);
  assert.deepEqual(lines, split(input));
  assert.deepEqual(lines.map(l => l.text), expected);
  const ids = new Set();
  for (const [index, text] of expected.entries()) {
    const hash = createHash('sha256').update(text.toLowerCase().replace(/\s+/g,' ')).digest('hex').slice(0,16);
    let id = 'r-' + hash;
    for (let n = 2; ids.has(id); n++) id = 'r-' + hash + '-' + n;
    ids.add(id);
    assert.deepEqual(lines[index], { id, index, text, hash });
  }
});
