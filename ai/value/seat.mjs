import {credit} from "../credit/play.mjs";
import {sequence} from "../sequence/play.mjs";
import {rescue} from "../rescue/play.mjs";
import {keep} from "../pairs/play.mjs";
import {shape} from "../shape/play.mjs";
import {lead} from "../lead/play.mjs";
import {control} from '../control/play.mjs';
import {ranked} from '../listwise/play.mjs';
import {rollout} from '../rollout/play.mjs';
import {neural} from '../neural/policy.mjs';
import {redPlay} from '../red/strategy.mjs';
import {createInterface} from 'node:readline';
import {choose} from '../squad/gate.mjs';
import {guard} from '../guard/strategy.mjs';
import {play} from '../league/strategy.mjs';
import {act} from './score.mjs';
if(!process.permission || process.permission.has('fs.read','/') ||
    process.permission.has('fs.write') || process.permission.has('child') ||
    process.permission.has('worker')) throw Error('restricted seat required');
const seat=Number(process.argv[2]);
let models={};
for await(const line of createInterface({input:process.stdin})) {
  const batch=JSON.parse(line);
  if(batch.models) {models=batch.models;continue;}
  const moves=batch.map(({o,m,mode})=>{
    if(o.seat!==seat||o.hand.length!==o.counts[seat]) throw Error('seat mismatch');
    const t=performance.now();
    const move=mode.startsWith("rollCredit")?credit(o,m,mode,models):mode.startsWith("rollSeq")?sequence(o,m,mode,models):mode.startsWith("rollRescue")?rescue(o,m,mode,models):mode.startsWith("rollKeep")?keep(o,m,mode,models):mode.startsWith("rollShape")?shape(o,m,mode,models):mode.startsWith("rollLead")?lead(o,m,mode,models):mode.startsWith("rollControl")?control(o,m,mode,models):/^roll(Delta|Gather|List|Pair|Multi|Safe|Relay|SoloList)/.test(mode)?ranked(o,m,mode,models):mode.startsWith("roll")||mode==="collect9"?rollout(o,m,mode,models):mode==='collect8'||mode.startsWith('net')?neural(o,m,mode,models):['redExplore','R','R2'].includes(mode)?redPlay(o,m,mode,models):models.E?choose(o,m,mode,models):models.D?guard(o,m,mode,models):models.C?play(o,m,mode,models):act(o,m,mode,models[mode]);
    move.us=(performance.now()-t)*1000;
    return move;
  });
  process.stdout.write(JSON.stringify(moves)+'\n');
}
