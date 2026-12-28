// Only the referee owns the private shuffled order. Players are five
// stateless, restricted processes, one per seat, with independent input pipes.
import {start,sizes as previousSizes} from './deal.mjs';
import {sizes as leagueSizes,lineup} from '../league/protocol.mjs';
import {createHash} from 'node:crypto';
import {memory,record} from './score.mjs';
import {wire} from './wire.mjs';
import {hong3,estimateScores} from '../../engine/hong3.ts';
import {observe,resolve,ally} from '../policy.mjs';
import {build} from 'esbuild';
import {spawn} from 'node:child_process';
import {resolve as path} from 'node:path';
import {createInterface} from 'node:readline';
import {createReadStream,createWriteStream,readFileSync,writeFileSync} from 'node:fs';
import {createGzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';

const [dir,set,tag,...specs]=process.argv.slice(2);
import {guardSizes} from '../guard/protocol.mjs';
import {sizes as squadSizes,roster,track} from '../squad/protocol.mjs';
import {sizes as redSizes,redTable,opponent} from '../red/protocol.mjs';
import {sizes as neuralSizes,table} from '../neural/protocol.mjs';
const neural=Object.hasOwn(neuralSizes,set);
const redTrial=neural||Object.hasOwn(redSizes,set);
const squad=redTrial||Object.hasOwn(squadSizes,set);
const guard=squad||Object.hasOwn(guardSizes,set);
const league=guard||Object.hasOwn(leagueSizes,set);
const sizes=neural?neuralSizes:redTrial?redSizes:squad?squadSizes:guard?guardSizes:league?leagueSizes:previousSizes;
const continuation=redTrial?'D':squad?'E':guard?'D':league?'C':'B';
const train=specs.length===1&&specs[0]==='explore';
const parts=Number(process.env.PARTS||1),part=Number(process.env.PART||0);
assert.ok(sizes[set]&&sizes[set]%parts===0&&part>=0&&part<parts);
assert.ok(['smoke','smoke4','guardSmoke'].includes(set)||train===['pilot','scale','extend','wave1','wave2','guard1','guard2','learn6','scale6','redPilot','redMore','fit8','more8','fit9','more9','fit12','fit15','fit19','more19','pilot46','fit46','cal46','pilot42','fit42','cal42','pilot38','fit38','cal38','rare34','fit34','late34','cal34','fit31','late31','cal31','fit28','late28','cal28','fit25','late25','cal25'].includes(set));
const file=name=>path(dir,name);
const prefix=file(tag+'-'+part);
const models={};
if(league) {
  const frozen=readFileSync(file('C.json'));
  assert.equal(createHash('sha256').update(frozen).digest('hex'),'c71e2b723f278d1fee79a4e79948b85e7bd2de52d1c227d03d3872756bd1d60f');
  models.C={...JSON.parse(frozen),margin:.12};
  if(guard) {
    const d=readFileSync(file('wave2-wide.json'));
    assert.equal(createHash('sha256').update(d).digest('hex'),'998b3391154b2a95fc74017c44abecf2fc0aac651dd6f3853be8ddadd0b33740');
    models.D={...JSON.parse(d),margin:.16};
  }
  if(set==='wave2') models.previous=JSON.parse(readFileSync(file('previous.json')));
}
if(redTrial) {
  const g=readFileSync(file('G2.json'));
  assert.equal(createHash('sha256').update(g).digest('hex'),'de55fcb8fb2c60ab275eb9ca6171459d08f281a44ad1604b24b7e2eaa9b9b18f');
  models.G2=JSON.parse(g);
  for(const key of specs) if(['R','R2'].includes(key)) models[key]=JSON.parse(readFileSync(file(key+'.json')));
}
for(const prefix of ['', 'wide']) if((!prefix&&['fit12','dev12','seal12','fit15','dev15','trial15','seal15','confirm15','fit19','dev19','more19','trial19','seal19','dev22','seal22','rep22','pilot46','fit46','cal46','pilot42','fit42','cal42','pilot38','fit38','cal38','rare34','fit34','late34','cal34','fit31','late31','cal31','fit28','late28','cal28','fit25','late25','cal25','dev25','seal25','dev28','seal28','dev31','seal31','dev34','seal34','dev38','seal38','confirm38','dev42','seal42','confirm42','dev46','seal46','confirm46'].includes(set))||specs.some(s=>prefix?s.includes('/rollWide'):/\/roll(Value|Policy|Joint|Weighted)$/.test(s))) {
  for(const key of ['value91','value137','policy91','policy137'])
    models[prefix+key]=JSON.parse(readFileSync(file(prefix+key+'.json')));
}
if(set.match(/25$|28$|31$|34$|38$|42$|46$/)&&!train)for(const prefix of ['control','deepControl']){
  if(prefix==='deepControl'&&!specs.some(s=>s.endsWith('Deep')))continue;
  for(const seed of [67,173]){
    const k=prefix+seed;
    models[k]=JSON.parse(readFileSync(file(k+'.json')));
  }
}
if(set.endsWith('38')&&!train)for(const seed of [67,173]){
  models['old'+seed]=JSON.parse(readFileSync(file('old'+seed+'.json')));
}
if(set.endsWith('22'))for(const seed of [821,907]){
  const k='delta'+seed;
  models[k]=JSON.parse(readFileSync(file(k+'.json')));
}
if(set.endsWith('19')&&!train){
  for(const size of ['compact','large']){
    if(size==='large'&&!specs.some(s=>s.endsWith('Wide')))continue;
    for(const seed of [401,619]){
      const k=size+seed;
      models[k]=JSON.parse(readFileSync(file(k+'.json')));
    }
  }
}
const budget=set.endsWith('15')&&!train;
if(budget)for(const prefix of ['lite','max'])for(const seed of [211,317]){
  const k=prefix+seed;
  models[k]=JSON.parse(readFileSync(file(k+'.json')));
}
for(const prefix of ['small','big']) {
  if(budget||specs.some(s=>prefix==='small'?s.endsWith('/rollSmall'):/\/roll(Big|Tight)$/.test(s)))
    for(const k of ['value91','value137','policy91','policy137']){
      const key=prefix+k;
      models[key]=JSON.parse(readFileSync(file(key+'.json')));
    }
}
if((set.endsWith('12')||set.endsWith('15'))&&!['source12','cal12'].includes(set))models.response=JSON.parse(readFileSync(file('response.json')));
if(neural) {
  const r=readFileSync(file('R.json'));
  assert.equal(createHash('sha256').update(r).digest('hex'),'9aa1b40415e173a0c8cb9e33c9eff32c41449375cacad4c1d6ddc6608d1b7e20');
  models.R=JSON.parse(r);
  for(const spec of specs) {
    const name=spec.split('/')[1];
    if(name?.startsWith('net')) models[name]=JSON.parse(readFileSync(file(name+'.json')));
  }
}
if(squad) {
  for(const key of ['F','G','F2','G2']) if(specs.some(s=>s.split('/').includes(key))) {
    models[key]=JSON.parse(readFileSync(file(key+'.json')));
  }
  for(const [key,name,hash] of [
    ['E','team','27f0ba97ed38d2cff5831d7c57a1d8e4d7d00eea4e66bd143fbb4e1b49bdc6d0'],
    ['deep','deep','70f1022001c65fb1c94fd04c90c1096dd4a2924ccf10c30b89c16b0dee30c3af']]) {
    const bytes=readFileSync(file('guard2-'+name+'.json'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
    models[key]={...JSON.parse(bytes),margin:.15};
  }
}
for(const spec of specs) if(!squad&& !['explore','rule','v5','B','C','D'].includes(spec)) {
  const [name,margin]=spec.split(':');
  models[spec]={...JSON.parse(readFileSync(file(name+'.json'))),margin:Number(margin)};
  assert.ok(Number.isFinite(models[spec].margin));
}
const bundle=prefix+'-seat.mjs';
await build({entryPoints:['ai/value/seat.mjs'],bundle:true,platform:'node',format:'esm',outfile:bundle});
const seats=Array.from({length:5},(_,seat)=>{
  const proc=spawn(process.execPath,['--permission','--allow-fs-read='+bundle,bundle,String(seat)],
    {env:{},stdio:['pipe','pipe','inherit']});
  const replies=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  proc.stdin.write(JSON.stringify({models})+'\n');
  return {proc,replies};
});
const stream=createGzip({level:1});
const job=pipeline(stream,createWriteStream(prefix+'.gz',{flags:'wx',mode:0o600}));
const links=[],rows=[],examples=[];
const latency=new Map(specs.map(spec=>[spec,[]]));
let games=0,steps=0,deals=0,simulated=0;
const begin=performance.now();
const limit=set.match(/25$|28$|31$|34$|38$|42$|46$/)?1:league||['scale','extend'].includes(set)?3:2;
function legacyLineup(index,spec) {
  const seat=index%5;
  const pool=Math.floor(index/5)%4;
  const styles=Array(5).fill('rule');
  if(pool>=2) styles[(seat+1)%5]='v5';
  if(pool===3) styles[(seat+3)%5]='B';
  styles[seat]=spec==='explore' && set==='pilot'?'pilot':spec;
  return {seat,pool,styles};
}
function make(initial,index,spec) {
  const {seat,pool,styles}=league?lineup(index,spec,set==='wave2',guard):legacyLineup(index,spec);
  const squadFields=neural?table(initial,index,spec,train,['fit12','dev12','seal12','fit15','dev15','trial15','seal15','confirm15','fit19','dev19','more19','trial19','seal19','dev22','seal22','rep22','pilot46','fit46','cal46','pilot42','fit42','cal42','pilot38','fit38','cal38','rare34','fit34','late34','cal34','fit31','late31','cal31','fit28','late28','cal28','fit25','late25','cal25','dev25','seal25','dev28','seal28','dev31','seal31','dev34','seal34','dev38','seal38','confirm38','dev42','seal42','confirm42','dev46','seal46','confirm46'].includes(set)):redTrial?redTable(initial,index,spec,train):squad?roster(initial,index,train?'E/'+['D','C','B','v5','rule'][pool]:spec):{};
  if(!redTrial&&squad&&train) squadFields.styles[squadFields.seat]='explore';
  if(train&&set.match(/25$|28$|31$|34$|38$|42$|46$/)){
    const focal=squadFields.seat;
    if(set==='late25'||set==='late28'||set==='late31'||set==='late34'||set==='fit38'||set==='fit42'||set==='fit46')squadFields.styles.forEach((style,j)=>{
      if(j!==focal&&squadFields.red[j]===squadFields.red[focal])
        squadFields.styles[j]=squadFields.red[j]?['D','R'][index%2]:['G2','E','deep'][index%3];
    });
    squadFields.styles[focal]=set.endsWith('46')?(process.env.HOLDER_FIT==='1'?'rollCreditHolderFit':'rollCreditFit'):set.endsWith('42')?'rollSeqFit0':set.endsWith('38')?'rollRescueFit':set==='rare34'?'rollKeepRare':set.endsWith('34')?(set==='late34'?'rollKeepLate':'rollKeepFit'):set.endsWith('31')?(set==='late31'?'rollShapeLate':'rollShapeFit'):set.endsWith('28')?(set==='late28'?'rollLeadLate':'rollLeadFit'):set==='late25'?'rollControlLate':'rollControlFit';
  }
  if(!train&&set.endsWith('46')&&/Single|Rest/.test(spec)){
    const side=spec.startsWith('red/');
    const seats=squadFields.styles.map((_,j)=>j).filter(j=>squadFields.red[j]===side);
    const focus=seats[Math.floor(index/16)%seats.length];
    for(const j of seats)if((j!==focus)!==spec.includes('Rest'))squadFields.styles[j]=side?'rollPolicy':'rollJoint';
  }
  if(train&&set.endsWith('19'))squadFields.styles[squadFields.seat]=set==='more19'?'rollGatherLate':'rollGather';
  if(set==='fit12'||set==='fit15')squadFields.styles[squadFields.seat]='rollCollect';
  if(train&&['fit9','more9'].includes(set)) squadFields.styles[squadFields.seat]='collect9';
  return {state:initial,index,seat,pool,spec,styles,...squadFields,m:memory(),log:[],pending:null,branches:0,
    stats:{moves:0,illegal:0,chances:0,yields:0,retained:0,closed:0,finish:0,missed:0,us:0,changed:0}};
}
function apply(g,o,move) {
  const {seat,round}=o;
  const {action,fallback}=resolve(o,move.i);
  assert.ok(!fallback,'illegal move');
  const ids=action.ids??[],m=g.stats;
  if(move.advance){
    g.styles=g.styles.map(s=>s.startsWith("rollSeq")?"rollDone":s);
    g.styles[seat]=move.advance;
    const metric=g.metrics[seat];
    metric.depth=(metric.depth||0)+1;
  }
  if(move.keepChanged){
    const metric=g.metrics[seat];
    metric.keepChanged=(metric.keepChanged||0)+1;
  }
  if(move.rankSwitch){
    const metric=g.metrics[seat];
    assert.ok(!metric.rankSwitch);
    metric.rankSwitch=1;
    if(set.endsWith('31'))g.styles=g.styles.map(s=>s.startsWith('rollShape')?'rollDone':s);
    else if(set.endsWith('28'))g.styles=g.styles.map(s=>s.startsWith('rollLead')?(g.red[seat]?'rollPolicy':'rollJoint'):s);
    else g.styles[seat]='rollDone';
  }
  if(move.spent||move.direct){
    const metrics=g.metrics[seat];
    if(move.spent){
      assert.ok(!metrics.searches);
      metrics.searches=1;
      metrics.earlyPlies=move.plies;
      g.styles[seat]='rollDone';
    }else metrics.direct=(metrics.direct||0)+Number(!!move.changed);
  }
  if(move.trials) {
    simulated+=move.plies;
    const x=g.metrics[seat];
    x.trials=(x.trials||0)+move.trials;
    x.plies=(x.plies||0)+move.plies;
    x.switches=(x.switches||0)+Number(!!move.changed);
  }
  if(g.metrics) track(g,o,ids,move.us);
  if(g.pending && g.pending.round!==round) {
    if(seat===g.pending.seat) {
      m.retained++;
      if(ids.length===o.hand.length) m.closed++;
    }
    g.pending=null;
  }
  if(seat===g.seat) {
    if(league && !train) latency.get(g.spec).push(move.us);
    m.moves++;
    m.us+=move.us;
    m.changed+=Number(!!move.changed);
    if(o.actions[0].ids?.length===o.hand.length) {
      m.finish++;
      m.missed+=Number(ids.length!==o.hand.length);
    } else if(ally(o)&&o.counts[o.last.seat]>0&&o.actions.length>1) {
      m.chances++;
      if(!ids.length) {m.yields++;g.pending={round,seat:o.last.seat};}
    }
  }
  g.state=hong3.apply(g.state,seat,action);
  record(g.m,o,ids);
  g.log.push([seat,round,ids]);
  assert.ok(g.log.length<=270);
}
async function play(batch) {
  const all=batch.slice();
  let active=batch;
  while(active.length) {
    const packets=seats.map(()=>[]),list=seats.map(()=>[]);
    for(const g of active) {
      const o=observe(g.state);
      const mode=g.styles[o.seat];
      packets[o.seat].push(wire(o,g.m,mode));
      list[o.seat].push([g,o]);
    }
    const next=[];
    await Promise.all(seats.map(async({proc,replies},s)=>{
      if(!packets[s].length) return;
      proc.stdin.write(JSON.stringify(packets[s])+'\n');
      const reply=await replies.next();
      assert.ok(!reply.done);
      const moves=JSON.parse(reply.value);
      assert.equal(moves.length,list[s].length);
      for(let j=0;j<moves.length;j++) {
        const [g,o]=list[s][j],move=moves[j];
        if(move.options?.length && g.branches<limit) {
          // Only fork at the current decision, never select from the future.
          const chosen=move.options[(league?(Math.floor(g.index/25)+g.branches):(g.index+g.branches))%move.options.length];
          const grouped=set.endsWith('19')||set.endsWith('46');
          if(grouped)assert.ok((set.endsWith('46')?[1,2,3]:[2,3]).includes(move.options.length));
          for(const option of grouped?move.options:[chosen]){
          const alt={...g,initialCounts:o.counts.slice(),parent:g,fork:g.log.length,x:option.x,m:structuredClone(g.m),stats:{...g.stats},
            log:g.log.slice(),styles:g.styles.slice(),metrics:structuredClone(g.metrics)};
          alt.styles[g.seat]=g.back??continuation;
          if(set.endsWith('46'))alt.depth=g.branches+1;
          if(set.endsWith('42')){
            alt.depth=(g.depth||0)+1;
            if(alt.depth<3)alt.styles[g.seat]='rollSeqFit'+alt.depth;
          }
          g.branches++;
          if(grouped||g.branches===limit) g.styles[g.seat]=g.back??continuation;
          apply(alt,o,{i:option.i,us:0});
          all.push(alt);
          if(!alt.state.winner) next.push(alt);
          }
        }
        apply(g,o,move);
        if(!g.state.winner) next.push(g);
      }
    }));
    active=next;
  }
  for(const g of all) {
    const {seat,state,stats}=g;
    const score=estimateScores(state)[seat];
    if(train && g.parent) {
      const base=estimateScores(g.parent.state)[seat],prior=g.parent.stats;
      if(neural) {
        const side=g.red[seat];
        const reward=a=>[estimateScores(a.state).reduce((v,x,j)=>v+(a.red[j]===side?x:0),0),
          +(a.red[a.state.finish[0]]===side),a.metrics.reduce((n,m,j)=>n+(a.red[j]===side?m.closed:0),0)];
        const [t,f,c]=reward(g),[bt,bf,bc]=reward(g.parent);
        const leads=a=>{
          const round=a.log[g.fork][1];
          const next=a.log.slice(g.fork+1).find(step=>step[1]!==round);
          return next?Number(next[0]===seat):-1;
        };
        if(set.endsWith('46')){
          const own=a=>Number(a.state.finish.includes(seat));
          const mates=a=>a.state.finish.filter(j=>j!==seat&&a.red[j]===side).length;
          examples.push([g.x,t-bt,Number(t>0)-Number(bt>0),f-bf,c-bc,bt,t,own(g)-own(g.parent),mates(g)-mates(g.parent)]);
        } else if(set.endsWith('34')||set.endsWith('38')||set.endsWith('42')){
          const danger=a=>{
            const left=g.initialCounts.slice();
            for(let j=g.fork+1;j<a.log.length;j++){
              const [s,round,ids]=a.log[j];
              if(round!==a.log[g.fork][1])break;
              left[s]-=ids.length;
              if(ids.length&&!left[s]&&a.red[s]!==side)return 1;
            }
            return 0;
          };
          examples.push([g.x,t-bt,Number(t>0)-Number(bt>0),f-bf,c-bc,bt,t,danger(g.parent),danger(g)]);
        } else if(set.endsWith('31')){
          const done=a=>Number(a.red.every((v,j)=>v!==side||a.state.finish.includes(j)));
          examples.push([g.x,t-bt,Number(t>0)-Number(bt>0),f-bf,c-bc,bt,t,done(g.parent),done(g)]);
        } else if(set.endsWith('28')){
          const exits=a=>a.state.finish.filter(j=>j!==seat && a.red[j]===side).length;
          examples.push([g.x,t-bt,Number(t>0)-Number(bt>0),f-bf,c-bc,bt,t,leads(g.parent),leads(g),exits(g)-exits(g.parent)]);
        } else {
          const extra=set.endsWith('25')?[bt,t,leads(g.parent),leads(g)]:set.endsWith('19')?[bt,t]:[];
          examples.push([g.x,t-bt,Number(t>0)-Number(bt>0),f-bf,c-bc,...extra]);
        }
        links.push([g.index,seat,g.pool]);
      } else if(redTrial) {
        const rewards=a=>[estimateScores(a.state).reduce((v,x,j)=>v+(a.red[j]?x:0),0),
          +a.red[a.state.finish[0]],a.metrics.reduce((n,m,j)=>n+(a.red[j]?m.closed:0),0)];
        const [t,f,c]=rewards(g),[bt,bf,bc]=rewards(g.parent);
        examples.push([g.x,t-bt,Number(t>0)-Number(bt>0),f-bf,c-bc]);
      } else if(squad) {
        const sum=(a,k)=>a.metrics.reduce((n,m,i)=>n+(a.red[i]?0:m[k]),0);
        const delta=k=>sum(g,k)-sum(g.parent,k);
        examples.push([g.x,score-base,Number(score>0)-Number(base>0),delta('held'),delta('closed')]);
      } else examples.push([g.x,score-base,Number(score>0)-Number(base>0),
        stats.retained-prior.retained,stats.closed-prior.closed]);
    } else if(g.metrics&&!train) {
      const scores=estimateScores(state);
      assert.equal(Object.values(scores).reduce((a,b)=>a+b,0),0);
      rows.push({index:g.index,spec:g.spec,red:g.red,metrics:g.metrics,scores,...(redTrial?{first:state.finish[0],pool:neural?g.pool:opponent(g.index)}:{})});
    } else if(!train) {
      const role=seat===state.heartOwner?(seat===state.diamond?'solo':'heart'):
        seat===state.diamond?'diamond':state.heartOwner===state.diamond?'vsSolo':'ordinary';
      rows.push({index:g.index,seat,role,score,policy:g.spec,pool:g.pool,...stats});
    }
    const row=[g.index,g.parent?(g.depth?'branch'+g.depth:'branch'):g.spec,g.log];
    if(!stream.write(JSON.stringify(row)+'\n')) await once(stream,'drain');
    games++;
    steps+=g.log.length;
  }
}
try {
  let batch=[],index=-1;
  for await(const line of createInterface({input:createReadStream(file(set+'.private'))})) {
    index++;
    if(Math.floor(index*parts/sizes[set])!==part) continue;
    const initial=start(JSON.parse(line));
    for(const spec of specs) batch.push(make(initial,index,spec));
    deals++;
    if(batch.length>=96) {await play(batch);batch=[];}
    if(deals%1000===0) console.log(tag,part,deals);
  }
  if(batch.length) await play(batch);
  assert.equal(deals,sizes[set]/parts);
  stream.end();
  await job;
  const stats={set,deals,games,steps,simulated,examples:examples.length,seconds:(performance.now()-begin)/1000};
  writeFileSync(prefix+'.stats.json',JSON.stringify(stats),{flag:'wx'});
  writeFileSync(prefix+(train?'.samples':'.rows'),JSON.stringify(train?examples:rows),{flag:'wx',mode:0o600});
  if(neural&&train) writeFileSync(prefix+'.links',JSON.stringify(links),{flag:'wx',mode:0o600});
  if(league && !train) writeFileSync(prefix+'.latency',JSON.stringify(Object.fromEntries(latency)),{flag:'wx',mode:0o600});
  console.log(stats);
} finally {
  for(const {proc} of seats) proc.stdin.end();
}
