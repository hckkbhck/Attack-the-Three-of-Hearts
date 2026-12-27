import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {runGame,names} from '../spectator/server.mjs';
const modelDir=process.env.HONG3_MODELS||resolve('../解压数据/hong3-five-red-private/red-data');
test('real five-seat spectator, isolated modes and score/hand visibility',{skip:!existsSync(resolve(modelDir,'R.json'))},async()=>{
  const lineups=[['rule','v5','B','C','D'],['E','deep','G2','R','rule']];
  assert.equal(new Set(lineups.flat()).size,names.length);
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
});