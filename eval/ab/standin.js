import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { classify } from '../../src/classify/classify.js';
import { splitRequirements } from '../../src/classify/split.js';
import { sonnet, pool } from '../classify/cli.js';

mkdirSync('eval/ab/standin',{recursive:true});
await pool(['search','orders','recent'].map(name=>async()=>{
  if(existsSync('eval/ab/standin/'+name+'.json')) return;
  const {ticket,request}=JSON.parse(readFileSync('eval/ab/tickets/'+name+'.json'));
  const lines=splitRequirements(ticket);
  const replies=[];
  let interrupted;
  const result=await classify({request,lines},{deadlineMs:500000,llm:async messages=>{
    if(interrupted) throw interrupted;
    const raw=await sonnet(messages.map(m=>m.content).join('\n')).catch(e=>{interrupted=e; throw e;});
    replies.push(raw);
    return raw;
  }});
  if(interrupted) {
    writeFileSync('eval/ab/standin/'+name+'-interrupted-'+Date.now()+'.json',JSON.stringify({result,replies,error:interrupted.message}),{flag:'wx'});
    throw interrupted;
  }
  const approved=[], withheld=[];
  lines.forEach(({id,text},i)=>{
    if(result.status!=='ok') withheld.push({id,text,why:'not_checked'});
    else if(result.results[i].label==='ADDED') withheld.push({id,text,why:'added_not_approved'});
    else approved.push({id,text});
  });
  const status=result.status!=='ok'?'not_checked':withheld.length?'pending':'approved';
  const scope={issueKey:'STANDIN-'+name,status,approved,withheld,request,checkedAt:new Date()};
  writeFileSync('eval/ab/standin/'+name+'.json',JSON.stringify({
    source:'STAND-IN only. Offline classifier, no human decisions, no MCP call.',scope,result,replies
  },null,2),{flag:'wx'});
}));
