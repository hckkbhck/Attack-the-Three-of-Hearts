import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {createDeck} from '../../engine/core/cards.ts';
import {singleValue} from '../../engine/hong3/cards.ts';
import {bin} from './pass.mjs';
const d=process.argv[2],deck=createDeck();
function data(tag){
  const rows=[];
  for(let p=0;p<4;p++){
    const raw=gunzipSync(readFileSync(d+'/'+tag+'-'+p+'.gz')).toString();
    for(const line of raw.trim().split('\n')){
      const played=Array(5).fill(0);
      let prev=0,last=0;
      for(const [s,r,ids] of JSON.parse(line)[2]){
        if(r===prev&&last)rows.push([bin(last,played[s]),Number(ids.length>0)]);
        if(ids.length)last=ids.length===1?singleValue(deck[ids[0]],5):0;
        played[s]+=ids.length;prev=r;
      }
    }
  }
  return rows;
}
const train=data('source12'),test=data('cal12');
const prior=train.reduce((a,x)=>a+x[1],0)/train.length;
const probs=Array.from({length:66},(_,i)=>{
  const row=train.filter(x=>x[0]===i);
  return (row.reduce((a,x)=>a+x[1],0)+12*prior)/(row.length+12);
});
for(const model of [probs.map(()=>prior),probs]){
  const bins=Array.from({length:10},()=>[0,0]);
  let brier=0;
  for(const [k,y] of test){
    const p=model[k],b=bins[Math.floor(10*p)];
    b[0]+=p-y;b[1]++;brier+=(p-y)**2;
  }
  console.log(train.length,test.length,'Brier',brier/test.length,'ECE',bins.reduce((a,b)=>a+Math.abs(b[0]),0)/test.length);
}
writeFileSync(d+'/response.json',JSON.stringify(probs),{flag:'wx'});
