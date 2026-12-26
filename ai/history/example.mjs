// Synthetic public decision at seat 3. No archived hands and no deal generator.
import {readFileSync} from 'node:fs';
import {createDeck,cardLabel} from '../../engine/core/cards.ts';
import {legalPlays,validateMove} from '../../engine/hong3.ts';
import {summary,update,decide} from './model.mjs';
const {model}=JSON.parse(readFileSync(process.argv[2]||'ai/history/candidate.json'));
const deck=createDeck();
const card=label=>deck.find(c=>cardLabel(c)===label);
const o={seat:3,hand:['♠8','大王','♣J'].map(card),counts:[4,3,7,3,1],round:5,
  last:{seat:0,cards:[card('♠5')]},diamond:4,heart:4,finish:[],opening:false};
const view={...o,turn:3};
o.actions=[...legalPlays(view).map(ids=>({type:'play',ids})),{type:'pass'}];
const h=summary();
update(h,0,5,[card('♠5').id],5,4);
for(const mode of ['v5','history']) {
  const move=o.actions[decide(o,h,mode,model)];
  if(validateMove(view,move)) throw Error('invalid example');
  console.log(mode,move.ids?.map(i=>cardLabel(deck[i]))??'pass');
}
