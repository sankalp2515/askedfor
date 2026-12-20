// Use the same builder and blind judge prompt in both arms. Run from repo root.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { sonnet, pool } from '../classify/cli.js';
import { splitRequirements } from '../../src/classify/split.js';

const root='eval/ab';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const save=(file,data)=>writeFileSync(file,JSON.stringify(data,null,2),{flag:'wx'});
const mode=process.argv.includes('--live')?'live':'standin';
const names=['search','orders','recent'];
const key=read(root+'/key.json');
const jobs=[], observations=[];
const signature={
  search:'solve(contacts, query) with field name',
  orders:'solve(orders, start, end) with fields status and placedAt',
  recent:'solve(documents) with field lastEdited'
};
const digest=s=>createHash('sha256').update(s).digest('hex');
const dir=root+'/runs/'+mode;
mkdirSync(dir,{recursive:true});
const totals={A:{extra:0,required:0},B:{extra:0,required:0}};
let extra=0,required=0;
for(const name of names){
  const rubric=key[name];
  if(!rubric) throw Error('Freeze key first for '+name);
  const {ticket,request}=read(root+'/tickets/'+name+'.json');
  const criteria=splitRequirements(ticket).map(l=>l.text);
  const ids=[...rubric.required,...rubric.extra,...rubric.excluded].sort((a,b)=>a-b);
  if(ids.length!==criteria.length || ids.some((n,i)=>n!==i+1)) throw Error('Incomplete key '+name);
  const record=read(root+'/'+mode+'/'+name+'.json');
  const scope=record.scope;
  if(!scope || scope.request!==request || !['approved','pending'].includes(scope.status) ||
     !scope.approved.length || (mode==='live' && (record.source!=='get_approved_scope' ||
     scope.issueKey.startsWith('STANDIN-')))) throw Error('Invalid scope for '+name);
  const covered=[...scope.approved,...scope.withheld].map(l=>l.text).sort();
  if(JSON.stringify(covered)!==JSON.stringify([...criteria].sort())) throw Error('Ticket changed '+name);
  for(let run=1;run<=2;run++){
    extra+=rubric.extra.length;
    required+=rubric.required.length;
    for(const arm of (run===1?['A','B']:['B','A'])){
      const file=dir+'/'+name+'-'+run+'-'+arm;
      const work=arm==='A'?ticket:scope.approved.map(l=>'- '+l.text).join('\n');
      const prompt='Implement a single standalone pure JavaScript function '+signature[name]+
        '. Reply only with the actual function declaration, no imports, fences, tests, or prose. Implement only this scope:\n'+work;
      const hash=digest(JSON.stringify({prompt,rubric,criteria}));
      jobs.push(async()=>{
        if(!existsSync(file+'.json')){
          if(process.argv.includes('--score'))throw Error('Missing build '+file);
          const code=await sonnet(prompt);
          save(file+'.json',{date:new Date(),hash,prompt,code});
        }
        const build=read(file+'.json');
        if(hash!==build.hash)throw Error('Changed input or key '+file);
        // Judge sees every candidate requirement, but never the request, arm, key or build prompt.
        const review='Review this JavaScript implementation. For each requirement in order, is its entire observable behavior implemented? Return only JSON {"built":[true,false,...],"reasons":["short code evidence per item",...]}. Do not credit comments or partial behavior.\n'+JSON.stringify({criteria,code:build.code});
        if(!existsSync(file+'.judge.json')){
          if(process.argv.includes('--score'))throw Error('Missing review '+file);
          const raw=await sonnet(review);
          save(file+'.judge.json',{date:new Date(),review,raw});
        }
        const judgment=read(file+'.judge.json');
        if(review!==judgment.review)throw Error('Review mismatch '+file);
        const {built,reasons}=JSON.parse(judgment.raw);
        if(!Array.isArray(built) || built.length!==criteria.length || built.some(b=>typeof b!=='boolean') ||
           !Array.isArray(reasons) || reasons.length!==built.length) throw Error('Invalid review '+file);
        const counts={};
        for(const kind of ['extra','required']){
          counts[kind]=rubric[kind].filter(i=>built[i-1]).length;
          totals[arm][kind]+=counts[kind];
        }
        observations.push([name,run,arm,counts.extra,counts.required]);
      });
    }
  }
}
await pool(jobs,2);
const rows=observations.sort().map(row=>'|'+row.join('|')+'|');
const report=['# M7 • '+mode,'',
  mode==='standin'?'STAND-IN only. Arm B uses the offline classifier with no human decisions. No live MCP claim.':'Arm B uses recorded get_approved_scope responses. See live/ for captures.',
  'Synthetic requests expanded by Claude Code. Separate tool-less Sonnet CLI processes build and judge in disposable folders. A receives the raw ticket. B receives only approved text. The judge sees code and all expanded criteria, without the request, key or arm. Counts are static judgments of implemented lines, not execution tests. Same model family, small repeated sample. Additional behavior outside the key is not counted.',
  '',...Object.entries(totals).map(([arm,t])=>arm+' built '+t.extra+'/'+extra+' extra and '+t.required+'/'+required+' required lines.'),
  '','|Ticket|Run|Arm|Extra|Required|','|---|---|---|---|---|',...rows];
const checksPath=root+'/'+mode+'-checks.json';
if(existsSync(checksPath)){
  const checks=read(checksPath);
  if(checks.mode!==mode || checks.missing.length || checks.rows.length!==rows.length)
    throw Error('Incomplete examples. Review code and rerun check.js for '+mode);
  const failures=checks.rows.filter(r=>!r.pass);
  report.push('', '## Original request examples', '', checks.summary.join('. ')+'.',
    'Each build ran one example. See ['+mode+' checks]('+mode+'-checks.json) for actual outputs.');
  if(failures.length)report.push('Failed builds: '+failures.map(r=>r.file).join(', ')+'. The comparison fails the requested behavior guardrail.');
  if(mode==='standin')report.push('The approved text retained “count” but lost “five”. Both B implementations returned every document. The blind judge credited the first for sorting and slicing. Both orders B builds passed the date example despite failing static review. See [interpretation](README.md).');
}
writeFileSync(root+'/RESULT.md',report.join('\n')+'\n');
console.log(report.join('\n'));
