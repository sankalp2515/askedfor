// Offline release gate. Replace the request while a panel action is waiting on Jira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeActions } from '../../src/resolvers/actions.js';
import { makeGetApprovedScope } from '../../src/mcp/tool.js';

for (const action of ['decide', 'empty check', 'oversized check']) {
  test(action + ' cannot undo a newer request while reading Jira', async () => {
    const issue = { id: '101', key: 'DEMO-1', descriptionText: 'Export data.' };
    let stored, duringRead;
    const load = async () => structuredClone(stored);
    const readIssue = async () => {
      const hook = duringRead;
      duringRead = undefined;
      return hook ? hook() : issue;
    };
    const actions = makeActions({
      load, readIssue, canEdit: async () => true,
      save: async (_, record) => { stored = structuredClone(record); },
      llm: async messages => JSON.stringify({
        results: JSON.parse(messages[1].content).lines.map(({id}) =>
          ({id, label:'ADDED', reason:'Synthetic extra requirement.'}))
      })
    });
    const tool = makeGetApprovedScope({readIssue, loadRecord:load});
    await actions.saveRequest(issue.id, {request:'Save data.'});
    const panel = await actions.check(issue.id);
    assert.equal(panel.status, 'pending');
    const replacement = 'Ban exports.';
    duringRead = async () => {
      await actions.saveRequest(issue.id, {request:replacement});
      if (action === 'decide') return issue;
      return {...issue, descriptionText:action === 'empty check' ? '' : '- Extra\n'.repeat(61)};
    };
    const result = await Promise.allSettled([action === 'decide'
      ? actions.decide(issue.id, {hash:panel.rows[0].hash, requestHash:panel.requestHash,
          checkedAt:panel.checkedAt, decision:'approved'}, 'reviewer')
      : actions.check(issue.id)]);
    const scope = await tool({issueKey:issue.key});
    assert.deepEqual({request:scope.request, status:scope.status, approved:scope.approved},
      {request:replacement, status:'not_checked', approved:[]});
    assert.equal(result[0].status, 'rejected');
    assert.equal(result[0].reason.code, 'CONFLICT');
  });
}
