import api, { route } from '@forge/api';
import { adfToText } from './storage/adf.js';

// Reads the live issue as the given principal: 'user' respects the caller's own Jira permissions.
export async function readIssue(issueIdOrKey, as = 'user') {
  const client = as === 'app' ? api.asApp() : api.asUser();
  const res = await client.requestJira(route`/rest/api/3/issue/${issueIdOrKey}?fields=summary,description`);
  if (!res.ok) {
    const err = new Error(`Could not read issue ${issueIdOrKey} (status ${res.status}).`);
    err.status = res.status;
    throw err;
  }
  const issue = await res.json();
  return { id: issue.id, key: issue.key, summary: issue.fields?.summary || '',
    descriptionText: adfToText(issue.fields?.description) };
}

// Approving scope changes what agents may build, so it needs edit rights on the issue.
export async function canEditIssue(issueIdOrKey) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/mypermissions?issueId=${issueIdOrKey}&permissions=EDIT_ISSUES`);
  if (!res.ok) return false;
  const body = await res.json();
  return body?.permissions?.EDIT_ISSUES?.havePermission === true;
}
