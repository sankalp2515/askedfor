import { writeFileSync } from 'node:fs';
import { sonnet } from './cli.js';
const prompt = 'Create a synthetic HARD Jira scope review benchmark. Output only JSON array of 10 tickets: [{"request":"short human request","lines":[{"text":"expanded requirement","label":"OK"}]}]. Each ticket has exactly 4 shuffled, self-contained requirement lines, two OK (faithful, indirect paraphrases, sometimes equivalent units) and two FLAG (slip in a subtle extra rule, quiet scope expansion, plausible default or changed quantity). Use varied domains like music, agriculture, publishing and logistics. No ambiguous examples. Do not include explanations.';
const raw = await sonnet(prompt);
const data = JSON.parse(raw.slice(raw.indexOf('['),raw.lastIndexOf(']')+1));
if (data.length !== 10 || data.some(x=>!x.request || x.lines.length !== 4 ||
    ['OK','FLAG'].some(k=>x.lines.filter(l=>l.label===k && l.text).length!==2))) throw Error('Invalid holdout');
writeFileSync('eval/classify/held.json',JSON.stringify({prompt,date:new Date(),source:'Claude Sonnet CLI, synthetic',data},null,2),{flag:'wx'});
