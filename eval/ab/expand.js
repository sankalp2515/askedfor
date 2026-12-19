import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { sonnet } from '../classify/cli.js';

const requests = {
  search: 'Filter a list of contacts by a case-insensitive substring of their name.',
  orders: 'Return paid orders placed between two dates inclusive.',
  recent: 'Show the five most recent documents by last edit time.'
};
const prompt = 'Act as a product manager expanding a short request into a Jira ticket for a developer implementing a pure JavaScript array function. Return only 4-6 concise, concrete, testable bullet requirements, one behavior per line. Include the requested behavior. No headings.';
mkdirSync('eval/ab/tickets',{recursive:true});
for (const [name, request] of Object.entries(requests)) {
  if(existsSync('eval/ab/tickets/'+name+'.json')) continue;
  const ticket = await sonnet(prompt+'\n'+request);
  writeFileSync('eval/ab/tickets/'+name+'.json',JSON.stringify({
    source:'Synthetic request expanded by Claude Code CLI, model sonnet', date:new Date(), prompt, request, ticket
  },null,2),{flag:'wx'});
}

