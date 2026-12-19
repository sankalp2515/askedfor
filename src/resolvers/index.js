import Resolver from '@forge/resolver';
import { classify } from '../classify/classify.js';
import { splitRequirements } from '../classify/split.js';
import { readIssue, canEditIssue } from '../jira.js';
import { llm, modelName } from '../llm/index.js';
import { loadRecord, saveRecord } from '../storage/record.js';
import { withRequest, withClassification, withDecision, computeScope } from '../storage/scope.js';

const resolver = new Resolver();
const issueOf = context => context?.extension?.issue?.id;

async function state(issueId, accountId) {
  const [issue, record, canEdit] = await Promise.all([readIssue(issueId), loadRecord(issueId), canEditIssue(issueId)]);
  const live = splitRequirements(issue.descriptionText);
  const scope = computeScope(record, live);
  const checked = new Map((record?.lines || []).map(l => [l.hash, l]));
  const rows = live.map(l => {
    const c = checked.get(l.hash);
    return { id: l.id, hash: l.hash, text: l.text, label: c?.label || null, reason: c?.reason || null,
      valueChange: c?.valueChange || null, decision: c ? record.decisions?.[l.hash]?.decision || null : null };
  });
  return { issueKey: issue.key, request: record?.request || '', checkedAt: record?.classifiedAt || null,
    model: record?.model || null, status: scope.status, rows, canEdit,
    approvedCount: scope.approved.length, withheldCount: scope.withheld.length };
}

async function requireEdit(issueId) {
  if (!(await canEditIssue(issueId))) throw new Error('You need permission to edit this issue to change its scope.');
}

resolver.define('getState', async ({ context }) => state(issueOf(context), context.accountId));

resolver.define('saveRequest', async ({ payload, context }) => {
  const issueId = issueOf(context);
  await requireEdit(issueId);
  const request = String(payload?.request || '').trim();
  if (!request) throw new Error('Paste the original request first.');
  if (request.length > 5000) throw new Error('The request is too long (5,000 characters max).');
  await saveRecord(issueId, withRequest(await loadRecord(issueId), request));
  return state(issueId, context.accountId);
});

resolver.define('check', async ({ context }) => {
  const issueId = issueOf(context);
  await requireEdit(issueId);
  const record = await loadRecord(issueId);
  if (!record?.request) throw new Error('Save the original request first.');
  const issue = await readIssue(issueId);
  const lines = splitRequirements(issue.descriptionText);
  if (!lines.length) throw new Error('The description is empty.');
  const result = await classify({ request: record.request, lines }, { llm, deadlineMs: 20000 });
  const next = withClassification(record, { lines, descriptionText: issue.descriptionText, result,
    now: new Date().toISOString() });
  if (result.status === 'ok') next.model = modelName();
  await saveRecord(issueId, next);
  const out = await state(issueId, context.accountId);
  return { ...out, checkError: result.status === 'ok' ? null : result.error || 'Not checked.' };
});

resolver.define('decide', async ({ payload, context }) => {
  const issueId = issueOf(context);
  await requireEdit(issueId);
  const record = await loadRecord(issueId);
  await saveRecord(issueId, withDecision(record, { hash: payload?.hash, decision: payload?.decision,
    by: context.accountId, now: new Date().toISOString() }));
  return state(issueId, context.accountId);
});

export const handler = resolver.getDefinitions();
