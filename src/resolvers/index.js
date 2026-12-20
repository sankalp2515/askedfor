// @forge/resolver is CommonJS (exports.default = Resolver); under ESM bundling the default import
// can be the whole module object, so unwrap it either way.
import * as resolverModule from '@forge/resolver';
import { readIssue, canEditIssue } from '../jira.js';
import { llm, modelName } from '../llm/index.js';
import { loadRecord, saveRecord } from '../storage/record.js';
import { makeActions } from './actions.js';

const actions = makeActions({ readIssue: id => readIssue(id, 'user'), canEdit: canEditIssue,
  load: loadRecord, save: saveRecord, llm, modelName });
const issueOf = context => context?.extension?.issue?.id;

const Resolver = resolverModule.default?.default ?? resolverModule.default;
const resolver = new Resolver();
resolver.define('getState', ({ context }) => actions.state(issueOf(context)));
resolver.define('saveRequest', ({ payload, context }) => actions.saveRequest(issueOf(context), payload));
resolver.define('check', ({ context }) => actions.check(issueOf(context)));
resolver.define('decide', ({ payload, context }) => actions.decide(issueOf(context), payload, context.accountId));

export const handler = resolver.getDefinitions();
