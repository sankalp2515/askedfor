// Panel actions with Forge dependencies injected (readIssue, canEdit, load, save, llm, now),
// so the integrity rules can be tested offline.
import { classify } from '../classify/classify.js';
import { splitRequirements } from '../classify/split.js';
import { withRequest, withClassification, withoutClassification, withDecision, computeScope,
  checkedLineFor, decisionFor } from '../storage/scope.js';

export const MAX_REQUEST = 5000;
export const MAX_LINES = 60;

const conflict = message => Object.assign(new Error(message), { code: 'CONFLICT' });

export function makeActions({ readIssue, canEdit, load, save, llm, modelName = () => null,
  now = () => new Date().toISOString(), deadlineMs = 20000 }) {

  async function state(issueId) {
    const [issue, record, editable] = await Promise.all([readIssue(issueId), load(issueId), canEdit(issueId)]);
    const live = splitRequirements(issue.descriptionText);
    const scope = computeScope(record, live);
    const rows = live.map(l => {
      const c = checkedLineFor(record, l);
      const d = c ? decisionFor(record, l) : null;
      return { id: l.id, hash: l.hash, text: l.text, label: c?.label || null, reason: c?.reason || null,
        valueChange: c?.valueChange || null, decision: d?.decision || null, decidedAt: d?.at || null };
    });
    return { issueKey: issue.key, request: record?.request || '', requestHash: record?.requestHash || null,
      checkedAt: record?.classifiedAt || null, model: record?.model || null, status: scope.status, rows,
      canEdit: editable, approvedCount: scope.approved.length, withheldCount: scope.withheld.length,
      tooMany: live.length > MAX_LINES, lineCount: live.length };
  }

  async function requireEdit(issueId) {
    if (!issueId) throw new Error('Open this panel from a Jira issue.');
    if (!(await canEdit(issueId))) throw new Error('You need permission to edit this issue to change its scope.');
  }

  // A check that cannot run must not leave an older result standing.
  async function failCheck(issueId, record, message) {
    const latest = await load(issueId);
    if (!latest || latest.rev !== record.rev || latest.requestHash !== record.requestHash) {
      throw conflict('Scope changed while checking. Refresh and check again.');
    }
    if (latest.classifiedAt) await save(issueId, withoutClassification(latest));
    throw new Error(message);
  }

  return {
    state,

    async saveRequest(issueId, payload) {
      await requireEdit(issueId);
      const request = String(payload?.request || '').trim();
      if (!request) throw new Error('Paste the original request first.');
      if (request.length > MAX_REQUEST) throw new Error('The request is too long (5,000 characters max).');
      const current = await load(issueId);
      const next = withRequest(current, request);
      if (next !== current) await save(issueId, next);
      return state(issueId);
    },

    async check(issueId) {
      await requireEdit(issueId);
      const record = await load(issueId);
      if (!record?.request) throw new Error('Save the original request first.');
      const issue = await readIssue(issueId);
      const lines = splitRequirements(issue.descriptionText);
      if (!lines.length) await failCheck(issueId, record, 'The description is empty, so there is nothing to check.');
      if (lines.length > MAX_LINES) {
        await failCheck(issueId, record, `The description has ${lines.length} lines; AskedFor checks up to ${MAX_LINES}.`);
      }
      let result;
      try {
        result = await classify({ request: record.request, lines }, { llm, deadlineMs });
      } catch {
        result = { status: 'not_checked', results: [], error: 'The AI check failed.' };
      }
      // Re-read just before writing: keep decisions made while the model ran, and never
      // let a check of an older request overwrite a newer one.
      const latest = await load(issueId);
      if (!latest || latest.requestHash !== record.requestHash) {
        throw conflict('The original request changed while checking. Check again.');
      }
      if (latest.classifiedAt !== record.classifiedAt || latest.descriptionHash !== record.descriptionHash) {
        throw conflict('Another check finished first. Refresh and check again.');
      }
      const next = withClassification(latest, { lines, descriptionText: issue.descriptionText, result, now: now() });
      next.model = result.status === 'ok' ? modelName() : null;
      await save(issueId, next);
      return { ...(await state(issueId)), checkError: result.status === 'ok' ? null : (result.error || 'Not checked.') };
    },

    // The panel sends what it showed (requestHash, checkedAt); a decision made on an
    // out-of-date view is rejected, and the line must still be in the live ticket.
    async decide(issueId, payload, accountId) {
      await requireEdit(issueId);
      const issue = await readIssue(issueId);
      const record = await load(issueId);
      if (!record?.classifiedAt) throw conflict('This ticket has no current check. Refresh and check again.');
      if (payload?.requestHash !== record.requestHash || payload?.checkedAt !== record.classifiedAt) {
        throw conflict('Someone changed this scope since you opened it. Refreshed: review and decide again.');
      }
      const live = splitRequirements(issue.descriptionText).filter(l => l.hash === payload?.hash);
      if (!live.some(l => checkedLineFor(record, l))) {
        throw conflict('That line changed in the ticket since the check. Check again before deciding.');
      }
      await save(issueId, withDecision(record, { hash: payload.hash, decision: payload.decision,
        by: accountId, now: now() }));
      return state(issueId);
    }
  };
}
