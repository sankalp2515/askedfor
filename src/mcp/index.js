// rovo:mcp tool get_approved_scope (docs/contracts.md §4). Runs as the calling user and
// re-reads the live description every time, so an edit made after approval is withheld.
import { readIssue } from '../jira.js';
import { loadRecord } from '../storage/record.js';
import { makeGetApprovedScope } from './tool.js';

const run = makeGetApprovedScope({ readIssue: key => readIssue(key, 'user'), loadRecord });

export async function getApprovedScope(payload) {
  return JSON.stringify(await run(payload), null, 2);
}
