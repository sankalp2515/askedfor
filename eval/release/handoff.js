import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeActions } from '../../src/resolvers/actions.js';
import { makeGetApprovedScope } from '../../src/mcp/tool.js';
import { splitRequirements } from '../../src/classify/split.js';

const request = 'Customers asked to download their order history as CSV. Keep files under 5 MB.';
const csv = 'Customers can export their order history as a CSV file';
const period = 'The export covers the last 12 months';
const edited = 'The export covers the last 36 months';
const wrong = 'Files are limited to 50 MB';
const limit = 'Keep files under 5 MB.';
const email = 'Admins receive a weekly email summarising all exports';
const rows = (duration, size) => [csv, duration, size, email].map(t => '- ' + t).join('\n');

// Only this synthetic fixture. Allow list reordering, never extra or missing lines.
function verify(scope, status, approved, withheld) {
  assert.equal(scope.status, status);
  assert.equal(scope.request, request);
  assert.ok(Number.isFinite(Date.parse(scope.checkedAt)));
  assert.ok(!scope.error);
  const line = text => ({id:splitRequirements('- ' + text)[0].id, text});
  const sorted = list => [...list].sort((a,b) => a.id.localeCompare(b.id));
  assert.deepEqual(sorted(scope.approved), sorted(approved.map(line)));
  assert.deepEqual(sorted(scope.withheld), sorted(withheld.map(([text, why]) => ({...line(text), why}))));
  console.log(status, {approved, withheld});
}

async function offline() {
  const issue = {id:'100', key:'DEMO-1', descriptionText:rows(period,wrong)};
  let record;
  const readIssue = async () => ({...issue});
  const load = async () => structuredClone(record);
  const tool = makeGetApprovedScope({readIssue, loadRecord:load});
  const read = () => tool({issueKey:issue.key});
  const actions = makeActions({
    readIssue, load, save:async (_, next) => {record = structuredClone(next);},
    canEdit:async () => true,
    // Deliberately mislabel 50 MB to exercise the deterministic override.
    llm:async messages => JSON.stringify({results:JSON.parse(messages[1].content).lines.map(({id,text}) =>
      ({id, label:[period,email].includes(text) ? 'ADDED' : 'ASKED', reason:'Offline stub'}))})
  });
  await actions.saveRequest(issue.id, {request});
  const panel = await actions.check(issue.id);
  assert.equal(panel.rows.find(r => r.text === wrong).label, 'ADDED');
  const pending = await read();
  issue.descriptionText = rows(period,limit);
  const corrected = await actions.check(issue.id);
  for (const [text, decision] of [[period,'approved'], [email,'dropped']]) {
    const {requestHash, checkedAt} = corrected;
    await actions.decide(issue.id, {requestHash, checkedAt, decision,
      hash:corrected.rows.find(r => r.text === text).hash}, 'reviewer');
  }
  const approved = await read();
  issue.descriptionText = rows(edited,limit);
  const stale = await read();
  await actions.saveRequest(issue.id, {request:'Cancel export.'});
  const reset = await read();
  assert.equal(reset.status, 'not_checked');
  assert.deepEqual(reset.approved, []);
  return [pending, approved, stale];
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 3 || new Set(args).size !== 3))
  throw Error('Supply three different raw JSON paths in order: pending approved stale');
console.log(args.length ? 'Checking supplied JSON only. Origin unverified.' :
  'OFFLINE. Mock Jira, memory storage and stub labels. No live MCP or model call.');
const [before, ready, after] = args.length
  ? args.map(path => JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))) : await offline();
assert.match(before.issueKey, /^[A-Z][A-Z0-9_]+-\d+$/);
assert.equal(ready.issueKey, before.issueKey);
assert.equal(after.issueKey, before.issueKey);
assert.equal(after.checkedAt, ready.checkedAt, 'Do not recheck after the final Jira edit');
verify(before, 'pending', [csv], [period,wrong,email].map(text => [text,'added_not_approved']));
verify(ready, 'approved', [csv,period,limit], [[email,'dropped']]);
verify(after, 'stale', [csv,limit], [[email,'dropped'],[edited,'changed_since_check']]);
console.log('PASS. The corrected file limit survives. The edited duration loses approval.');
