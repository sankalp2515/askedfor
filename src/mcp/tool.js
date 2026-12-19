// get_approved_scope logic with its Forge dependencies injected, so it can be tested offline.
import { splitRequirements } from '../classify/split.js';
import { computeScope } from '../storage/scope.js';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

export const GUIDE = {
  approved: 'Build only the approved lines.',
  pending: 'Build only the approved lines. Some added lines are waiting for a human decision; do not build them.',
  stale: 'The ticket changed after it was checked. Build only the approved lines; changed lines need a new check and approval.',
  not_checked: 'This ticket has not been checked. Nothing is approved; ask a human to run AskedFor on it before building.'
};

export function makeGetApprovedScope({ readIssue, loadRecord }) {
  return async function getApprovedScope(payload) {
    const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
    if (!KEY.test(issueKey)) {
      return { issueKey, status: 'not_checked', approved: [], withheld: [], instruction: GUIDE.not_checked,
        error: 'Pass a Jira issue key such as ASK-12.' };
    }
    let issue;
    try {
      issue = await readIssue(issueKey);
    } catch (e) {
      return { issueKey, status: 'not_checked', approved: [], withheld: [], instruction: GUIDE.not_checked,
        error: e?.status === 404 ? 'Issue not found, or you do not have permission to see it.' : 'Could not read the issue.' };
    }
    let record = null;
    try { record = await loadRecord(issue.id); } catch { record = null; }
    const scope = computeScope(record, splitRequirements(issue.descriptionText));
    return { issueKey: issue.key, summary: issue.summary, ...scope, instruction: GUIDE[scope.status] };
  };
}
