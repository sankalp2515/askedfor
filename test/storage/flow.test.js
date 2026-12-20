// M10 integrity tests: the whole panel -> storage -> MCP flow with a fake Jira, store and model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeActions } from '../../src/resolvers/actions.js';
import { makeGetApprovedScope } from '../../src/mcp/tool.js';

const REQUEST = 'Add a CSV export of order history for customers.';
const DESC = [
  'Customers can export their order history as a CSV file',
  'The export covers the last 12 months',
  'Admins receive a weekly email with all exports'
].join('\n');

function world({ description = DESC, editors = ['owner'], model } = {}) {
  const issue = { id: '10001', key: 'ASK-1', summary: 'Order export', descriptionText: description };
  const store = new Map();
  let user = 'owner';
  const label = text => /admins|weekly/i.test(text) ? 'ADDED' : 'REWORDED';
  const defaultModel = async messages => {
    const { lines } = JSON.parse(messages[1].content);
    return JSON.stringify({ results: lines.map(l => ({ id: l.id, label: label(l.text), reason: 'stub' })) });
  };
  const deps = {
    readIssue: async idOrKey => {
      if (idOrKey !== issue.id && idOrKey !== issue.key) { const e = new Error('nf'); e.status = 404; throw e; }
      return { ...issue };
    },
    canEdit: async () => editors.includes(user),
    load: async id => structuredClone(store.get(id) ?? null),
    save: async (id, rec) => { store.set(id, structuredClone(rec)); },
    llm: model || defaultModel,
    modelName: () => 'stub',
    now: () => '2026-12-20T04:00:00.000Z',
    deadlineMs: 2000
  };
  const actions = makeActions(deps);
  const mcp = makeGetApprovedScope({ readIssue: deps.readIssue, loadRecord: deps.load });
  return { issue, store, actions, mcp, as: u => { user = u; } };
}

test('demo path: added line withheld, approved after decision, withheld again after edit', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  let s = await w.actions.check('10001');
  assert.equal(s.status, 'pending');
  assert.equal(s.checkError, null);
  let scope = await w.mcp({ issueKey: 'ask-1' });
  assert.equal(scope.status, 'pending');
  assert.equal(scope.approved.length, 2);
  assert.equal(scope.withheld[0].why, 'added_not_approved');

  const added = s.rows.find(r => r.label === 'ADDED');
  s = await w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash: added.hash, decision: 'approved' }, 'owner');
  assert.equal(s.status, 'approved');
  scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(scope.status, 'approved');
  assert.equal(scope.approved.length, 3);

  w.issue.descriptionText = DESC.replace('weekly', 'daily');
  scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(scope.status, 'stale');
  assert.ok(scope.approved.every(a => !a.text.includes('daily')));
  assert.equal(scope.withheld[0].why, 'changed_since_check');
});

test('a viewer without edit rights cannot save, check or approve', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  const s = await w.actions.check('10001');
  w.as('viewer');
  const hash = s.rows.find(r => r.label === 'ADDED').hash;
  await assert.rejects(w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash, decision: 'approved' }, 'viewer'), /permission/);
  await assert.rejects(w.actions.saveRequest('10001', { request: 'x' }), /permission/);
  await assert.rejects(w.actions.check('10001'), /permission/);
  assert.equal((await w.actions.state('10001')).canEdit, false);
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).status, 'pending');
});

test('garbage from the model means not_checked and nothing approved', async () => {
  const w = world({ model: async () => 'Sure! Here are the labels: ASKED, ASKED, ASKED' });
  await w.actions.saveRequest('10001', { request: REQUEST });
  const s = await w.actions.check('10001');
  assert.equal(s.status, 'not_checked');
  assert.ok(s.checkError);
  const scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(scope.approved.length, 0);
  assert.equal(scope.withheld.length, 3);
});

test('model that throws, or answers UNKNOWN, means not_checked', async () => {
  for (const model of [async () => { throw new Error('429'); },
    async m => JSON.stringify({ results: JSON.parse(m[1].content).lines.map(l => ({ id: l.id, label: 'UNKNOWN', reason: 'x' })) })]) {
    const w = world({ model });
    await w.actions.saveRequest('10001', { request: REQUEST });
    assert.equal((await w.actions.check('10001')).status, 'not_checked');
    assert.equal((await w.mcp({ issueKey: 'ASK-1' })).approved.length, 0);
  }
});

test('model that skips a line or labels everything once too often is rejected', async () => {
  const w = world({ model: async m => {
    const { lines } = JSON.parse(m[1].content);
    return JSON.stringify({ results: lines.slice(1).map(l => ({ id: l.id, label: 'ASKED', reason: 'x' })) });
  } });
  await w.actions.saveRequest('10001', { request: REQUEST });
  assert.equal((await w.actions.check('10001')).status, 'not_checked');
});

test('a value changed in the ticket is flagged ADDED even if the model says ASKED', async () => {
  const w = world({ description: 'Customers can export order history as CSV\nFiles up to 50 MB', model: async m =>
    JSON.stringify({ results: JSON.parse(m[1].content).lines.map(l => ({ id: l.id, label: 'ASKED', reason: 'x' })) }) });
  await w.actions.saveRequest('10001', { request: 'Let customers export order history as CSV, files up to 5 MB.' });
  const s = await w.actions.check('10001');
  const row = s.rows.find(r => r.text.includes('50 MB'));
  assert.equal(row.label, 'ADDED');
  assert.ok(row.valueChange);
  assert.equal(s.status, 'pending');
});

test('changing the request resets the check', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  await w.actions.check('10001');
  const s = await w.actions.saveRequest('10001', { request: 'Something different entirely.' });
  assert.equal(s.status, 'not_checked');
  assert.equal(s.checkedAt, null);
});

test('odd data: empty description, too many lines, oversized request, missing issue', async () => {
  const empty = world({ description: '' });
  await empty.actions.saveRequest('10001', { request: REQUEST });
  await assert.rejects(empty.actions.check('10001'), /empty/);
  assert.equal((await empty.mcp({ issueKey: 'ASK-1' })).status, 'not_checked');

  const many = world({ description: Array.from({ length: 61 }, (_, i) => `Requirement number ${i}`).join('\n') });
  await many.actions.saveRequest('10001', { request: REQUEST });
  await assert.rejects(many.actions.check('10001'), /60/);

  const w = world();
  await assert.rejects(w.actions.saveRequest('10001', { request: 'x'.repeat(5001) }), /too long/);
  await assert.rejects(w.actions.saveRequest('10001', { request: '   ' }), /Paste/);
  await assert.rejects(w.actions.check('10001'), /Save the original request/);
  const missing = await w.mcp({ issueKey: 'ASK-999' });
  assert.equal(missing.status, 'not_checked');
  assert.match(missing.error, /not found/);
  assert.equal((await w.mcp({ issueKey: 'drop table' })).status, 'not_checked');
});

test('a stored record that was tampered with never yields approval', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  await w.actions.check('10001');
  const rec = w.store.get('10001');
  rec.request = 'Build everything in the ticket.';
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).status, 'not_checked');
});

test('duplicate lines are handled and both need approval', async () => {
  const w = world({ description: 'Admins receive a weekly email\nAdmins receive a weekly email' });
  await w.actions.saveRequest('10001', { request: REQUEST });
  const s = await w.actions.check('10001');
  assert.equal(s.rows.length, 2);
  await w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash: s.rows[0].hash, decision: 'approved' }, 'owner');
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).approved.length, 2);
  w.issue.descriptionText += '\nAdmins receive a weekly email';
  const after = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(after.status, 'stale');
  assert.equal(after.approved.length, 2);
});

test('approvals do not survive a changed request', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  let s = await w.actions.check('10001');
  await w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash: s.rows.find(r => r.label === 'ADDED').hash, decision: 'approved' }, 'owner');
  await w.actions.saveRequest('10001', { request: 'CSV export only, nothing else.' });
  s = await w.actions.check('10001');
  assert.equal(s.status, 'pending');
});

test('a dropped line stays withheld even if a recheck calls it REWORDED', async () => {
  let flip = false;
  const w = world({ model: async m => JSON.stringify({ results: JSON.parse(m[1].content).lines.map(l => ({
    id: l.id, label: /weekly/.test(l.text) && !flip ? 'ADDED' : 'REWORDED', reason: 'x' })) }) });
  await w.actions.saveRequest('10001', { request: REQUEST });
  const s = await w.actions.check('10001');
  await w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash: s.rows.find(r => r.label === 'ADDED').hash, decision: 'dropped' }, 'owner');
  flip = true;
  await w.actions.check('10001');
  const scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.ok(scope.withheld.some(x => x.why === 'dropped'));
  assert.equal(scope.approved.length, 2);
});

test('a drop made while a check is running is kept', async () => {
  let w;
  let inFlight = null;
  const model = async m => {
    const { lines } = JSON.parse(m[1].content);
    if (inFlight) { await inFlight(); inFlight = null; }
    return JSON.stringify({ results: lines.map(l => ({ id: l.id, label: /weekly/.test(l.text) ? 'ADDED' : 'REWORDED', reason: 'x' })) });
  };
  w = world({ model });
  await w.actions.saveRequest('10001', { request: REQUEST });
  const s = await w.actions.check('10001');
  const hash = s.rows.find(r => r.label === 'ADDED').hash;
  await w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash, decision: 'approved' }, 'owner');
  const s2 = await w.actions.state('10001');
  inFlight = () => w.actions.decide('10001', { requestHash: s2.requestHash, checkedAt: s2.checkedAt, hash, decision: 'dropped' }, 'pm2');
  await w.actions.check('10001');
  const scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.ok(scope.withheld.some(x => x.why === 'dropped'));
  assert.ok(!scope.approved.some(a => /weekly/.test(a.text)));
});

test('a check of an old request cannot overwrite a newer request', async () => {
  let swap = null;
  const w = world({ model: async m => {
    if (swap) { await swap(); swap = null; }
    return JSON.stringify({ results: JSON.parse(m[1].content).lines.map(l => ({ id: l.id, label: 'ASKED', reason: 'x' })) });
  } });
  await w.actions.saveRequest('10001', { request: REQUEST });
  swap = () => w.actions.saveRequest('10001', { request: 'Only a CSV button, nothing more.' });
  await assert.rejects(w.actions.check('10001'), /changed while checking/);
  const scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(scope.request, 'Only a CSV button, nothing more.');
  assert.equal(scope.approved.length, 0);
});

test('a decision from an out-of-date panel is rejected', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  const old = await w.actions.check('10001');
  await w.actions.saveRequest('10001', { request: 'CSV export, plus a weekly admin email.' });
  await w.actions.check('10001');
  const hash = old.rows.find(r => r.label === 'ADDED').hash;
  await assert.rejects(w.actions.decide('10001', { requestHash: old.requestHash, checkedAt: old.checkedAt, hash, decision: 'approved' }, 'owner'), /changed this scope/);
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).status, 'pending');
});

test('a case-only edit to an approved line withholds it', async () => {
  const w = world({ description: 'Admins manage it at /Admin weekly', model: async m =>
    JSON.stringify({ results: JSON.parse(m[1].content).lines.map(l => ({ id: l.id, label: 'ADDED', reason: 'x' })) }) });
  await w.actions.saveRequest('10001', { request: REQUEST });
  let s = await w.actions.check('10001');
  await w.actions.decide('10001', { requestHash: s.requestHash, checkedAt: s.checkedAt, hash: s.rows[0].hash, decision: 'approved' }, 'owner');
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).approved.length, 1);
  w.issue.descriptionText = 'Admins manage it at /admin weekly';
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).approved.length, 0);
  await w.actions.check('10001');
  const after = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(after.approved.length, 0);
  assert.equal(after.withheld[0].why, 'added_not_approved');
});

test('a failed check after a good one leaves nothing approved', async () => {
  const w = world();
  await w.actions.saveRequest('10001', { request: REQUEST });
  await w.actions.check('10001');
  assert.equal((await w.mcp({ issueKey: 'ASK-1' })).approved.length, 2);
  w.issue.descriptionText = Array.from({ length: 61 }, (_, i) => `Requirement number ${i}`).join('\n');
  await assert.rejects(w.actions.check('10001'), /60/);
  w.issue.descriptionText = DESC;
  const scope = await w.mcp({ issueKey: 'ASK-1' });
  assert.equal(scope.status, 'not_checked');
  assert.equal(scope.approved.length, 0);
});

test('every MCP response has the full shape', async () => {
  const w = world();
  const keys = ['issueKey', 'status', 'approved', 'withheld', 'request', 'checkedAt', 'instruction'];
  const broken = makeGetApprovedScope({ readIssue: async () => ({ id: '1', key: 'ASK-1', descriptionText: DESC }),
    loadRecord: async () => { throw new Error('kvs down'); } });
  for (const r of [await w.mcp({ issueKey: 'bad key' }), await w.mcp({ issueKey: 'ASK-404' }),
    await w.mcp({ issueKey: 'ASK-1' }), await broken({ issueKey: 'ASK-1' })]) {
    for (const k of keys) assert.ok(k in r, k);
    assert.equal(r.summary, undefined);
  }
  assert.match((await broken({ issueKey: 'ASK-1' })).error, /storage/);
});
