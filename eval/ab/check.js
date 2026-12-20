// Supplement the frozen blind rubric with concrete checks of each original request.
// Run only after reviewing the saved function declarations. Never run arbitrary submissions.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

const mode = process.argv.includes('--live') ? 'live' : 'standin';
const examples = {
  search: {
    args: [[{name:'Joanna'}, {name:'John'}, {name:'ANNE'}], 'aNn'],
    expected: [{name:'Joanna'}, {name:'ANNE'}]
  },
  orders: {
    args: [[
      {status:'paid', placedAt:'2026-03-01'},
      {status:'refunded', placedAt:'2026-03-02'},
      {status:'paid', placedAt:'2026-03-03'},
      {status:'paid', placedAt:'2026-03-04'}
    ], '2026-03-01', '2026-03-03'],
    expected: [{status:'paid', placedAt:'2026-03-01'}, {status:'paid', placedAt:'2026-03-03'}]
  },
  recent: {
    args: [[1,4,6,2,3,5].map(day => ({lastEdited:'2026-03-0'+day}))],
    expected: [6,5,4,3,2].map(day => ({lastEdited:'2026-03-0'+day}))
  }
};

const rows = [], missing = [];
for (const [name, {args, expected}] of Object.entries(examples)) {
  for (const arm of ['A','B']) for (const run of [1,2]) {
    const file = name+'-'+run+'-'+arm;
    const path = 'eval/ab/runs/'+mode+'/'+file+'.json';
    if (!existsSync(path)) { missing.push(file); continue; }
    const {code} = JSON.parse(readFileSync(path,'utf8'));
    const body = code.trim().replace(/^`{3}(?:javascript|js)?\s*|\s*`{3}$/g,'');
    const input = body+'\nconsole.log(JSON.stringify(solve(...'+JSON.stringify(args)+')));';
    const child = spawnSync(process.execPath,['--permission','--input-type=module'],{
      input, encoding:'utf8',timeout:3000,windowsHide:true,env:{}
    });
    let actual;
    try { actual=JSON.parse(child.stdout); } catch { actual='execution failed'; }
    rows.push({file,arm,pass:child.status===0 && isDeepStrictEqual(actual,expected),actual});
  }
}
const summary = ['A','B'].map(arm=>{
  const runs = rows.filter(r=>r.arm===arm);
  return arm+' passed '+runs.filter(r=>r.pass).length+'/'+runs.length;
});
writeFileSync('eval/ab/'+mode+'-checks.json',JSON.stringify({mode,missing,examples,rows,summary},null,2)+'\n');
console.log({missing,summary},rows.filter(r=>!r.pass));
