import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {runGame,names,loadModels} from '../spectator/server.mjs';
const modelDir=process.env.HONG3_MODELS||resolve('../解压数据/hong3-five-red-private/red-data');
test('real five-seat spectator, isolated modes and score/hand visibility',{skip:!existsSync(resolve(modelDir,'R.json'))},async()=>{
  const lineups=[['rule','v5','B','C','D'],['E','deep','G2','R','rule']];
  assert.equal(new Set(lineups.flat()).size,names.length-1);
  for(const [j,styles] of lineups.entries()){
    const g=await runGame(styles,j===1);
    assert.equal(g.frames[0].counts.reduce((a,b)=>a+b),54);
    assert.equal(g.frames[0].heart,null);
    assert.equal(g.frames[0].hands!==undefined,j===1);
    assert.equal(g.frames.length,g.log.length+1);
    assert.ok(g.frames.at(-1).winner);
    assert.equal(g.frames.at(-1).scores.reduce((a,b)=>a+b),0);
    for(let i=1;i<g.frames.length;i++){
      const f=g.frames[i],prev=g.frames[i-1],move=f.move;
      assert.equal(move.seat,prev.turn);
      assert.equal(prev.counts[move.seat]-f.counts[move.seat],move.cards.length);
      if(j===0) assert.equal(f.hands,undefined);
      if(j===1) assert.deepEqual(f.hands.map(h=>h.length),f.counts);
    }
  }
  await assert.rejects(runGame(['rule','rule','rule','rule','fake']));
});import {neural,role} from '../ai/neural/policy.mjs';
import {choose} from '../ai/squad/gate.mjs';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
const neuralRoot=process.env.HONG3_NEURAL_MODELS||resolve('../解压数据/hong3-five-neural-private/neural-data');
test('ten unique strategies and explicit missing or corrupt model errors',()=>{
  assert.equal(new Set(names).size,10);
  const dir=mkdtempSync(resolve(tmpdir(),'spectator-model-check-'));
  const file=resolve(dir,'C.json');
  try {
    assert.throws(()=>loadModels(true,dir),/C.json.*HONG3_NEURAL_MODELS/);
    writeFileSync(file,'{}');
    assert.throws(()=>loadModels(true,dir),/C.json.*校验失败/);
  } finally {if(existsSync(file))unlinkSync(file);rmdirSync(dir)}
});
test('real netSafe seat packets agree with stage eight and count actual overrides',
  {skip:!existsSync(resolve(neuralRoot,'netSafe.json'))},async()=>{
  const models=loadModels(true);
  assert.equal(models.netSafe.parameters,1216);
  const n=Number(process.env.HONG3_AUDIT_GAMES||2);
  const stats={games:n,decisions:0,scored:0,overrides:0,roles:[0,0,0]};
  for(let j=0;j<n;j++){
    const styles=j===1?['netSafe','G2','D','R','E']:Array(5).fill('netSafe');
    const g=await runGame(styles,j===1,({o,m,mode},result)=>{
      if(mode!=='netSafe')return;
      for(const key of ['hands','heartOwner','winner','seed','pool'])assert.ok(!(key in o));
      const direct=neural(o,m,mode,models);
      assert.equal(result.i,direct.i);
      assert.equal(result.changed,direct.changed);
      stats.decisions++;
      stats.roles[role(o)]++;
      if('changed' in result) stats.scored++;
      if(result.changed) {
        assert.notEqual(result.i,choose(o,m,role(o)?'D':'G2',models).i);
        stats.overrides++;
      }
    });
    assert.ok(g.frames.at(-1).winner);
    assert.equal(g.frames.at(-1).scores.reduce((a,b)=>a+b),0);
    assert.ok(g.frames.every(f=>('hands' in f)===(j===1)));
  }
  console.log('netSafe audit',JSON.stringify(stats));
  if(n>=30) assert.ok(stats.overrides>0);
});
