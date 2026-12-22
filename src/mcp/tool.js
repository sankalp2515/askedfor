// get_approved_scope logic with its Forge dependencies injected, so it can be tested offline.
// Every response has the same shape (docs/contracts.md §4) plus `instruction` and, on failure, `error`.
import { splitRequirements } from '../classify/split.js';
import { computeScope } from '../storage/scope.js';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

// The original request can hold a limit the ticket lost or contradicted. The agent must notice, not guess.
const CONSTRAINTS = ' Compare them with `request` first: if a limit, count, date or format in the request is missing from'
  + ' the approved lines or contradicts them, stop and ask a human before building the affected work.'
  + ' Never promote a withheld line yourself.';

export const GUIDE = {
  approved: 'Build only the approved lines.' + CONSTRAINTS,
  pending: 'Build only the approved lines. Some added lines are waiting for a human decision; do not build them.' + CONSTRAINTS,
  stale: 'The ticket changed after it was checked. Build only the approved lines; changed lines need a new check and approval.' + CONSTRAINTS,
  not_checked: 'Nothing is approved for this ticket. Ask a human to run AskedFor on it before building.'
};

function response(issueKey, scope, error) {
  const status = scope?.status || 'not_checked';
  const out = { issueKey, status, approved: scope?.approved || [], withheld: scope?.withheld || [],
    request: scope?.request || '', checkedAt: scope?.checkedAt || null, instruction: GUIDE[status] };
  if (error) out.error = error;
  return out;
}

export function makeGetApprovedScope({ readIssue, loadRecord }) {
  return async function getApprovedScope(payload) {
    const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
    if (!KEY.test(issueKey)) return response(issueKey, null, 'Pass a Jira issue key such as ASK-12.');
    let issue;
    try {
      issue = await readIssue(issueKey);
    } catch (e) {
      return response(issueKey, null, e?.status === 404
        ? 'Issue not found, or you do not have permission to see it.' : 'Could not read the issue from Jira.');
    }
    const live = splitRequirements(issue.descriptionText);
    let record;
    try {
      record = await loadRecord(issue.id);
    } catch {
      return response(issue.key, computeScope(null, live), 'AskedFor storage is unavailable; treat nothing as approved.');
    }
    return response(issue.key, computeScope(record, live));
  };
}
