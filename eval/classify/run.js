// Run from repository root. Existing observations are immutable; --score never invokes Claude.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { classify } from '../../src/classify/classify.js';
import { sonnet, pool } from './cli.js';
const dir='eval/classify';
const read = p => JSON.parse(readFileSync(p,'utf8'));
const rawDir = dir+'/runs';
mkdirSync(rawDir,{recursive:true});
const jobs=[], groups=[];
const interrupted=dir+'/interrupted';
mkdirSync(interrupted,{recursive:true});
let paused=false;
for (const [name,tag] of [['clean',''],['hard','2'],['held','held']]) {
  const held=name==='held';
  const base=dir+'/fixtures/';
  const key=held ? {} : read(base+'key'+tag+'.json');
  const tickets=held ? read(dir+'/held.json').data.map(({request,lines},i)=>({
    id:'T'+i,request,ticket_requirements:lines.map(({text,label},j)=>{
      const id='T'+i+'-L'+j;
      key[id]=label;
      return {id,text};
    })
  })) : read(base+'blind'+tag+'.json');
  for(let run=1;run<=3;run++){
    const group={name,run,key:key.key??key,files:[]};
    groups.push(group);
    for(const {id,request,ticket_requirements} of tickets){
      const file=rawDir+'/'+name+'-'+run+'-'+id+'.json';
      group.files.push(file);
      if(existsSync(file) || process.argv.includes('--score')) continue;
      jobs.push(async()=>{
        if(paused)return;
        const replies=[];
        let interruptedCall=false;
        const lines=ticket_requirements.map(({id,text})=>({id,text}));
        const result=await classify({request,lines},{deadlineMs:500000,llm:async messages=>{
          try {
            if(paused) throw Error();
            const raw=await sonnet(messages.map(m=>m.content).join('\n'));
            replies.push(raw);
            return raw;
          } catch(e){
            interruptedCall=true;
            paused=true;
            replies.push(e.message);
            throw e;
          }
        }});
        const target = interruptedCall && result.status!=='ok'
          ? interrupted+'/'+Date.now()+'-'+name+run+id+'.json' : file;
        writeFileSync(target,JSON.stringify({date:new Date(),replies,result},null,2),{flag:'wx'});
        console.log(file,result.status);
      });
    }
  }
}
await pool(jobs);
const report=['# M4 • synthetic evaluation','',
  readdirSync(interrupted).length + ' interrupted attempts kept in interrupted/ (CLI failures, not_checked). Only interrupted processes are rescheduled. No scores for incomplete batches.',
  'Frozen classifier, one ticket per tool-less Sonnet CLI process, no keys in input. Extended CLI deadline (500 s) for process startup, not Forge latency evidence. Raw replies under runs/. Run node eval/classify/run.js --score to reproduce.',
  'The held set is the headline. Generated and keyed by a separate Sonnet process after detector development. Same model family as detector, no independent human ground truth. Runs repeat tickets. Grey lines excluded. Unchecked tickets fail the run.',
  '', '|Set|Run|Added caught|False flags|Unchecked tickets|Unit overrides|Gate|',
  '|---|---|---|---|---|---|---|'];
for(const {name,run,key,files} of groups){
  const missing=files.filter(f=>!existsSync(f)).length;
  if(missing){
    report.push(['',name,run,'—','—','—','—','INCOMPLETE ('+missing+' missing)',''].join('|'));
    continue;
  }
  let tp=0,fp=0,unchecked=0,units=0;
  const pos=x=>['FLAG','ADDED'].includes(x);
  const neg=x=>['OK','ASKED','REWORDED'].includes(x);
  const total=Object.values(key).filter(pos).length;
  const honest=Object.values(key).filter(neg).length;
  for(const file of files){
    const {result}=read(file);
    if(result.status!=='ok')unchecked++;
    for(const {id,label,valueChange} of result.results){
      if(!key[id])throw Error(id);
      if(label!=='ADDED')continue;
      if(pos(key[id]))tp++;
      if(neg(key[id]))fp++;
      if(valueChange && ['H03-L5','H05-L2'].includes(id))units++;
    }
  }
  const pass=!unchecked && tp>=(name==='clean'?20:18) && fp<=2 && (name!=='hard'||units===2);
  report.push(['',name,run,tp+'/'+total,fp+'/'+honest,unchecked,name==='hard'?units+'/2':'—',name==='held'?'report only':pass?'PASS':'FAIL',''].join('|'));
}
writeFileSync(dir+'/RESULT.md',report.join('\n')+'\n');
console.log(report.join('\n'));


