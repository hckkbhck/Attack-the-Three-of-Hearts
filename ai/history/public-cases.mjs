// Retrospective only. Project the public moves and dealer before parsing.
// Never decode a full row, action indices, private cards or result fields.
import {createReadStream,writeFileSync} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {createDeck,cardLabel} from '../../engine/core/cards.ts';
const [file,out]=process.argv.slice(2);
const names=createDeck().map(cardLabel);
const examples={solo:[],transfer:[]};
let lineNo=0;
for await(const raw of createInterface({input:createReadStream(file).pipe(createGunzip())})) {
  lineNo++;
  const dealer=Number(raw.match(/"dealer":([0-4])/)[1]);
  const left=Array(5).fill(11);
  left[(dealer+4)%5]=10;
  const actions=raw.slice(raw.indexOf('"steps":')+8,raw.indexOf(',"scores":'))
    .replace(/\[(\d),(\d+),\d+,\[/g,'[$1,$2,[');
  const log=[];
  let h,d,leader,first,failed;
  for(const [s,r,ids] of JSON.parse(actions)){
    const cards=ids.map(i=>names[i]);
    if(cards.includes('♥3')) h=s;
    if(cards.includes('♦3')) d=s;
    if(!ids.length && h!=null && d!=null && leader!=null && left[leader] &&
      [h,d].includes(s)===[h,d].includes(leader)) {
      log.push({s,r,cards,left:[...left],passBehind:leader});
    } else {
      if(ids.length) {
        const prior=log.at(-1);
        if(prior?.passBehind!=null && prior.r===r &&
          [h,d].includes(s)!==[h,d].includes(prior.s)) failed=log.length-1;
        leader=s;
        left[s]-=ids.length;
        if(!left[s]) first??=s;
      }
      log.push({s,r,cards,left:[...left]});
    }
  }
  if(h===undefined||d===undefined) continue;
  if(left.some((n,i)=>n>0 && [h,d].includes(i)===[h,d].includes(first))) continue; // exclude draws
  const solo=h===d && first===h;
  const key=solo?'solo':'transfer';
  if(!solo && (failed==null || [h,d].includes(first)===[h,d].includes(log[failed].s))) continue;
  if(examples[key].length>=4) continue;
  const pos=solo?log.length-5:failed;
  const entry={lineNo,log,pos};
  examples[key].push(entry);
  console.log(key,lineNo,h,d,JSON.stringify(log.slice(Math.max(0,pos-1),pos+5)));
  if(examples.solo.length===4 && examples.transfer.length===4) break;
}
writeFileSync(out,JSON.stringify(examples,null,2),{flag:'wx'});
