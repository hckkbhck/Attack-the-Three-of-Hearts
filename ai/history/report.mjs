// Post-match scoring only. These rows never go into fit or decide.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [dir,...keys]=process.argv.slice(2);
const load=k=>JSON.parse(readFileSync(dir+'/'+k+'.json'));
const baseline=load(keys[0]).rows;
function paired(d) {
  const mean=d.reduce((a,b)=>a+b)/d.length;
  const hw=1.96*Math.sqrt(d.reduce((s,x)=>s+(x-mean)**2,0)/(d.length*(d.length-1)));
  return [mean,mean-hw,mean+hw].map(x=>x.toFixed(5)).join(' / ');
}
function aggregate(rows) {
  const sum=f=>rows.reduce((s,r)=>s+f(r),0);
  return [rows.length,sum(r=>r.score>0),sum(r=>r.score===0),sum(r=>r.score<0),
    (100*sum(r=>r.score>0)/rows.length).toFixed(3)+'%', (sum(r=>r.score)/rows.length).toFixed(5),
    ...['illegal','moves','chances','yields','retained','closed','finish','missed'].map(k=>sum(r=>r[k]))];
}
for(const key of keys) {
  const {rows,seconds}=load(key);
  assert.equal(rows.length,baseline.length);
  assert.ok(rows.every((r,i)=>r.seat===baseline[i].seat&&r.role===baseline[i].role));
  console.log('### '+key+' · '+seconds.toFixed(2)+' 秒\n');
  console.log('配对均分差 '+paired(rows.map((r,i)=>r.score-baseline[i].score))+
    '，胜率差 '+paired(rows.map((r,i)=>Number(r.score>0)-Number(baseline[i].score>0)))+'。\n');
  console.log('|分组|局数|胜|平|负|胜率|均分|非法|决策|可让|让牌|接手|接手走完|可收尾|漏收|');
  console.log('|---'.repeat(15)+'|');
  for(const group of ['all','heart','diamond','solo','ordinary','vsSolo',0,1,2,3,4]) {
    const part=rows.filter(r=>group==='all'||r.role===group||r.seat===group);
    if(part.length) console.log('|'+[group,...aggregate(part)].join('|')+'|');
  }
  console.log('');
}
