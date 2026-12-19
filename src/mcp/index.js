// MCP tool get_approved_scope (docs/contracts.md §4). Runs as the calling user and
// re-reads the live description every time, so an edit made after approval is withheld.
import { splitRequirements } from '../classify/split.js';
import { readIssue } from '../jira.js';
import { loadRecord } from '../storage/record.js';
import { computeScope } from '../storage/scope.js';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

const GUIDE = {
  approved: 'Build only the approved lines.',
  pending: 'Build only the approved lines. Some added lines are waiting for a human decision; do not build them.',
  stale: 'The ticket changed after it was checked. Build only the approved lines; changed lines need a new check and approval.',
  not_checked: 'This ticket has not been checked. Nothing is approved; ask a human to run AskedFor on it before building.'
};

export async function getApprovedScope(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!KEY.test(issueKey)) return JSON.stringify({ error: 'Pass a Jira issue key such as ASK-12.' });
  let issue;
  try {
    issue = await readIssue(issueKey, 'user');
  } catch (e) {
    return JSON.stringify({ issueKey, status: 'not_checked', approved: [], withheld: [],
      error: e.status === 404 ? 'Issue not found or you cannot see it.' : 'Could not read the issue.' });
  }
  const scope = computeScope(await loadRecord(issue.id), splitRequirements(issue.descriptionText));
  return JSON.stringify({ issueKey: issue.key, summary: issue.summary, ...scope, instruction: GUIDE[scope.status] }, null, 2);
}
