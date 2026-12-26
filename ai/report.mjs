// Aggregate only matched deals. Do not feed any of this output back to inference.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const get=p=>readFileSync(p,'utf8');
const pct=x=>(x*100).toFixed(2)+'%';
const f=x=>x.toFixed(4);
function interval(values) {
  const n=values.length;
  const mean=values.reduce((a,b)=>a+b)/n;
  const se=Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/(n*(n-1)));
  return [mean,mean-1.96*se,mean+1.96*se].map(f).join(' / ');
}
console.log('# 五人单席配对评估\n');
console.log('各组按同牌同席对原规则另外四席。胜平负以被测者个人得分正零负统计。均分差、胜率差依次列点估计和配对正态近似 95% 区间上下界，胜率差以比例表示。区间未作多重比较校正。\n');
console.log('让牌为已确认在局队友控牌、有牌可压且不能直接脱局时选择过牌。收尾为可一次打光时实际打光。拆组含拆对子或炸弹。延时为 Node 单步策略选择与 ID 检查均值，不含生成观察、网络与计时器。\n');
for(const file of process.argv.slice(2)) {
  const data=JSON.parse(get(file));
  const rows=get(file.replace('eval-','rows-').replace('.json','.jsonl')).trim().split('\n').map(s=>JSON.parse(s));
  const base=rows.filter(r=>r.name==='rule');
  console.log('## 种子 '+base[0].seed+' 至 '+base.at(-1).seed+'\n');
  console.log('|策略|胜 / 平 / 负|胜率|平率|负率|均分|非法 / 决策|让牌 / 机会|收尾 / 机会|拆组|用炸|微秒|');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for(const [name,{all:g}] of Object.entries(data))
    console.log('|'+[name,[g.win,g.draw,g.loss].join(' / '),pct(g.win/g.n),pct(g.draw/g.n),pct(g.loss/g.n),f(g.mean),g.illegal+'/'+g.moves,g.yield+'/'+g.help,g.taken+'/'+g.finish,g.split,g.bombs,(1000*g.ms/g.moves).toFixed(2)].join('|')+'|');
  for(const [name,groups] of Object.entries(data)) {
    if(name!=='rule' && !name.endsWith('.json')) continue;
    console.log('\n### '+name+'\n');
    const sample=rows.filter(r=>r.name===name);
    assert.equal(sample.length,base.length);
    sample.forEach((r,i)=>assert.ok(r.seed===base[i].seed && r.seat===base[i].seat && r.role===base[i].role));
    if(name!=='rule') {
      console.log('均分差 '+interval(sample.map((r,i)=>r.score-base[i].score))+'，胜率差 '+interval(sample.map((r,i)=>Number(r.score>0)-Number(base[i].score>0)))+'。\n');
    }
    console.log('|分层|局数|胜|平|负|胜率|均分|');
    console.log('|---|---|---|---|---|---|---|');
    for(const k of ['red','other','heart','diamond','solo','ordinary','vsSolo','seat0','seat1','seat2','seat3','seat4']) {
      const g=groups[k];
      if(g) console.log('|'+[k,g.n,g.win,g.draw,g.loss,pct(g.win/g.n),f(g.mean)].join('|')+'|');
    }
  }
  console.log('');
}
