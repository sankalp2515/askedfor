// Panel actions with Forge dependencies injected (readIssue, canEdit, load, save, llm, now),
// so the integrity rules can be tested offline.
import { classify } from '../classify/classify.js';
import { splitRequirements } from '../classify/split.js';
import { withRequest, withClassification, withDecision, computeScope } from '../storage/scope.js';

export const MAX_REQUEST = 5000;

export function makeActions({ readIssue, canEdit, load, save, llm, modelName = () => null,
  now = () => new Date().toISOString(), deadlineMs = 20000 }) {

  async function state(issueId) {
    const [issue, record, editable] = await Promise.all([readIssue(issueId), load(issueId), canEdit(issueId)]);
    const live = splitRequirements(issue.descriptionText);
    const scope = computeScope(record, live);
    const current = record?.classifiedAt ? new Map(record.lines.map(l => [l.id, l])) : new Map();
    const rows = live.map(l => {
      const hit = current.get(l.id); const c = hit && hit.hash === l.hash ? hit : null;
      return { id: l.id, hash: l.hash, text: l.text, label: c?.label || null, reason: c?.reason || null,
        valueChange: c?.valueChange || null, decision: c ? record.decisions?.[l.hash]?.decision || null : null };
    });
    return { issueKey: issue.key, request: record?.request || '', checkedAt: record?.classifiedAt || null,
      model: record?.model || null, status: scope.status, rows, canEdit: editable,
      approvedCount: scope.approved.length, withheldCount: scope.withheld.length };
  }

  async function requireEdit(issueId) {
    if (!issueId) throw new Error('Open this panel from a Jira issue.');
    if (!(await canEdit(issueId))) throw new Error('You need permission to edit this issue to change its scope.');
  }

  return {
    state,

    async saveRequest(issueId, payload) {
      await requireEdit(issueId);
      const request = String(payload?.request || '').trim();
      if (!request) throw new Error('Paste the original request first.');
      if (request.length > MAX_REQUEST) throw new Error('The request is too long (5,000 characters max).');
      await save(issueId, withRequest(await load(issueId), request));
      return state(issueId);
    },

    async check(issueId) {
      await requireEdit(issueId);
      const record = await load(issueId);
      if (!record?.request) throw new Error('Save the original request first.');
      const issue = await readIssue(issueId);
      const lines = splitRequirements(issue.descriptionText);
      if (!lines.length) throw new Error('The description is empty, so there is nothing to check.');
      if (lines.length > 60) throw new Error(`The description has ${lines.length} lines; AskedFor checks up to 60.`);
      let result;
      try {
        result = await classify({ request: record.request, lines }, { llm, deadlineMs });
      } catch {
        result = { status: 'not_checked', results: [], error: 'The AI check failed.' };
      }
      const latest = await load(issueId);
      if (latest?.requestHash !== record.requestHash || (latest?.rev || 0) !== (record.rev || 0)) {
        throw new Error('The request changed while checking. Check again.');
      }
      const next = withClassification(record, { lines, descriptionText: issue.descriptionText, result, now: now() });
      next.model = result.status === 'ok' ? modelName() : null;
      await save(issueId, next);
      return { ...(await state(issueId)), checkError: result.status === 'ok' ? null : (result.error || 'Not checked.') };
    },

    async decide(issueId, payload, accountId) {
      await requireEdit(issueId);
      const record = await load(issueId);
      await save(issueId, withDecision(record, { hash: payload?.hash, decision: payload?.decision,
        by: accountId, now: now() }));
      return state(issueId);
    }
  };
}
