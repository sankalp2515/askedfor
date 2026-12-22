import test from 'node:test';
import assert from 'node:assert/strict';
import { splitRequirements } from '../../src/classify/split.js';
import { adfToText } from '../../src/storage/adf.js';
import { withRequest, withClassification, withDecision, computeScope } from '../../src/storage/scope.js';

const REQUEST = 'Let users export their order history as CSV.';
const DESC = '- Users can export order history as CSV\n- Export includes the last 12 months\n- Admins get a weekly export email';
const NOW = '2026-12-20T03:30:00.000Z';

function checked(desc = DESC, labels = ['REWORDED', 'ADDED', 'ADDED']) {
  const lines = splitRequirements(desc);
  const result = { status: 'ok', results: lines.map((l, i) => ({ id: l.id, label: labels[i], reason: 'r' })) };
  return { lines, record: withClassification(withRequest(null, REQUEST),
    { lines, descriptionText: desc, result, now: NOW }) };
}

test('no record means not_checked and nothing approved', () => {
  const s = computeScope(null, splitRequirements(DESC));
  assert.equal(s.status, 'not_checked');
  assert.equal(s.approved.length, 0);
  assert.ok(s.withheld.every(w => w.why === 'not_checked'));
});

test('failed classification stores nothing and stays not_checked', () => {
  const lines = splitRequirements(DESC);
  const rec = withClassification(withRequest(null, REQUEST),
    { lines, descriptionText: DESC, result: { status: 'not_checked', results: [] }, now: NOW });
  assert.equal(computeScope(rec, lines).status, 'not_checked');
});

test('added lines are withheld until approved: pending', () => {
  const { lines, record } = checked();
  const s = computeScope(record, lines);
  assert.equal(s.status, 'pending');
  assert.deepEqual(s.approved.map(a => a.text), ['Users can export order history as CSV']);
  assert.deepEqual(s.withheld.map(w => w.why), ['added_not_approved', 'added_not_approved']);
});

test('approve one, drop one: approved, dropped line withheld', () => {
  const { lines, record } = checked();
  let r = withDecision(record, { hash: lines[1].hash, decision: 'approved', now: NOW });
  r = withDecision(r, { hash: lines[2].hash, decision: 'dropped', now: NOW });
  const s = computeScope(r, lines);
  assert.equal(s.status, 'approved');
  assert.equal(s.approved.length, 2);
  assert.deepEqual(s.withheld.map(w => w.why), ['dropped']);
});

test('editing an approved line withholds it: stale', () => {
  const { lines, record } = checked();
  const r = withDecision(record, { hash: lines[1].hash, decision: 'approved', now: NOW });
  const edited = splitRequirements(DESC.replace('12 months', '36 months'));
  const s = computeScope(r, edited);
  assert.equal(s.status, 'stale');
  assert.ok(!s.approved.some(a => a.text.includes('36 months')));
  assert.equal(s.withheld.find(w => w.text.includes('36 months')).why, 'changed_since_check');
});

test('a line appended after the check is withheld', () => {
  const { record } = checked();
  const s = computeScope(record, splitRequirements(DESC + '\n- Also export to PDF'));
  assert.equal(s.status, 'stale');
  assert.equal(s.withheld.at(-1).why, 'changed_since_check');
});

test('a changed request clears the classification', () => {
  const { lines, record } = checked();
  const r = withRequest(record, 'Let users export orders as PDF.');
  assert.equal(computeScope(r, lines).status, 'not_checked');
  assert.equal(withRequest(record, REQUEST), record);
});

test('cannot approve an ASKED/REWORDED or unknown line', () => {
  const { lines, record } = checked();
  assert.throws(() => withDecision(record, { hash: lines[0].hash, decision: 'approved', now: NOW }));
  assert.throws(() => withDecision(record, { hash: 'nope', decision: 'approved', now: NOW }));
  assert.throws(() => withDecision(record, { hash: lines[1].hash, decision: 'yes', now: NOW }));
});

test('tampered request hash is treated as not_checked', () => {
  const { lines, record } = checked();
  assert.equal(computeScope({ ...record, request: 'something else' }, lines).status, 'not_checked');
});

test('ADF bullet list becomes one line per item', () => {
  const doc = { type: 'doc', version: 1, content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Scope' }] },
    { type: 'bulletList', content: [
      { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Export ' }, { type: 'text', text: 'CSV', marks: [{ type: 'strong' }] }] }] },
      { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Last 12 months' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nested item' }] }] }] }] }
    ] },
    { type: 'paragraph', content: [] }
  ] };
  assert.equal(adfToText(doc), '# Scope\n- Export CSV\n- Last 12 months\n- Nested item');
  assert.deepEqual(splitRequirements(adfToText(doc)).map(l => l.text), ['Export CSV', 'Last 12 months', 'Nested item']);
  const multi = { type: 'doc', content: [
    { type: 'heading', content: [{ type: 'text', text: 'Customer export controls' }] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [
      { type: 'text', text: 'Export as CSV. Include totals.' }, { type: 'hardBreak' }, { type: 'text', text: 'Max 5 MB.' }] }] }] }] };
  assert.deepEqual(splitRequirements(adfToText(multi)).map(l => l.text), ['Export as CSV. Include totals. Max 5 MB.']);
  assert.equal(adfToText(null), '');
});

test('a decision never stores who made it (no account IDs, see docs/privacy.md)', () => {
  const { lines, record } = checked();
  const r = withDecision(record, { hash: lines[1].hash, decision: 'approved', by: 'account-1', now: NOW });
  assert.deepEqual(Object.keys(r.decisions[lines[1].hash]).sort(), ['at', 'decision', 'text']);
  assert.ok(!JSON.stringify(r).includes('account-1'));
});
