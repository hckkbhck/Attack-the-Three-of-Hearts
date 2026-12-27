import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {randomInt,createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {build} from 'esbuild';
import {start} from '../ai/value/deal.mjs';
import {memory,record} from '../ai/value/score.mjs';
import {wire} from '../ai/value/wire.mjs';
import {hong3,estimateScores} from '../engine/hong3.ts';
import {observe,resolve as resolveMove} from '../ai/policy.mjs';
import {createDeck,cardLabel} from '../engine/core/cards.ts';
export const names=['rule','v5','B','C','D','E','deep','G2','R','netSafe'];
const modelsDir=process.env.HONG3_MODELS||resolve('../解压数据/hong3-five-red-private/red-data');
const label=c=>({id:c.id,text:cardLabel(c),red:c.suit==='H'||c.suit==='D'||c.rank===17});
const deck=createDeck();
const neuralDir=resolve('../解压数据/hong3-five-neural-private/neural-data');
const hashes={
  C:'c71e2b723f278d1fee79a4e79948b85e7bd2de52d1c227d03d3872756bd1d60f',
  D:'998b3391154b2a95fc74017c44abecf2fc0aac651dd6f3853be8ddadd0b33740',
  E:'27f0ba97ed38d2cff5831d7c57a1d8e4d7d00eea4e66bd143fbb4e1b49bdc6d0',
  deep:'70f1022001c65fb1c94fd04c90c1096dd4a2924ccf10c30b89c16b0dee30c3af',
  G2:'de55fcb8fb2c60ab275eb9ca6171459d08f281a44ad1604b24b7e2eaa9b9b18f',
  R:'9aa1b40415e173a0c8cb9e33c9eff32c41449375cacad4c1d6ddc6608d1b7e20',
  netSafe:'ee4e1b6a7be08c1593da844f20d2e51c3b91d1b9f232aee2298c62f1bea809ab'
};
export function loadModels(neural=false,root=process.env.HONG3_NEURAL_MODELS||neuralDir){
  const entries=[['C','C.json',.12],['D','wave2-wide.json',.16],['E','guard2-team.json',.15],['deep','guard2-deep.json',.15],['G2','G2.json'],['R','R.json']];
  if(neural) entries.push(['netSafe','netSafe.json']);
  return Object.fromEntries(entries.map(([name,file,margin])=>{
    const folder=neural?root:modelsDir;
    const config=neural?'HONG3_NEURAL_MODELS':'HONG3_MODELS';
    let bytes;
    try {bytes=readFileSync(join(folder,file));}
    catch {throw Error('无法读取 '+file+'，请检查 '+config+' 配置和权重目录');}
    if(neural&&createHash('sha256').update(bytes).digest('hex')!==hashes[name])
      throw Error(file+' 权重校验失败，请恢复第八阶段原始文件');
    const value=JSON.parse(bytes.toString('utf8'));
    return [name,margin===undefined?value:{...value,margin}];
  }));
}
export async function runGame(styles,reveal=false,onDecision){
  if(!Array.isArray(styles)||styles.length!==5||styles.some(x=>!names.includes(x)))throw Error('选五个可用模型');
  const models=loadModels(styles.includes('netSafe'));
  const dir=mkdtempSync(join(tmpdir(),'hong3-spectator-')), bundle=join(dir,'seat.mjs');
  const seats=[];
  try{
    await build({entryPoints:['ai/value/seat.mjs'],bundle:true,platform:'node',format:'esm',outfile:bundle,logLevel:'silent'});
    for(let i=0;i<5;i++){
      const proc=spawn(process.execPath,['--permission','--allow-fs-read='+bundle,bundle,String(i)],{env:{},stdio:['pipe','pipe','inherit'],windowsHide:true});
      proc.stdin.on('error',()=>{});
      const replies=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
      proc.stdin.write(JSON.stringify({models})+'\n');seats.push({proc,replies});
    }
    const ids=deck.map(c=>c.id);
    for(let k=53;k>0;k--){const j=randomInt(k+1);[ids[k],ids[j]]=[ids[j],ids[k]]}
    const dealer=randomInt(5);let state=start([dealer,ids]);const m=memory(),frames=[],log=[],latest=Array(5).fill(null);
    function snapshot(move=null){
      const v=hong3.view(state,null);
      frames.push({turn:v.turn,round:v.round,counts:v.counts,diamond:v.diamond,heart:v.heart,last:v.last&&{seat:v.last.seat,cards:v.last.cards.map(label)},finish:v.finish,winner:v.winner,scores:estimateScores(state),latest:structuredClone(latest),move,
        ...(reveal?{hands:state.hands.map(h=>h.map(label))}:{})});
    }
    snapshot();
    while(!state.winner && frames.length<=271){
      const o=observe(state),s=o.seat,seat=seats[s];
      const packet=wire(o,m,styles[s]); // whitelist, never pass state/hands
      seat.proc.stdin.write(JSON.stringify([packet])+'\n');
      const reply=await seat.replies.next();if(reply.done)throw Error('模型进程退出');
      const result=JSON.parse(reply.value)[0],{action,fallback}=resolveMove(o,result.i);
      if(fallback)throw Error('模型返回非法动作');
      // Local test observer only. The HTTP handler never installs a callback.
      onDecision?.(packet,result);
      const cards=(action.ids||[]).map(id=>label(deck[id]));
      const move={seat:s,round:o.round,cards,us:Math.round(result.us)};
      latest[s]=move;log.push(move);state=hong3.apply(state,s,action);record(m,o,action.ids||[]);snapshot(move);
    }
    if(!state.winner)throw Error('对局超出步数上限');
    return {styles,dealer,frames,log,observerReveal:reveal};
  }finally{for(const s of seats){s.proc.stdin.end();s.proc.kill()}setTimeout(()=>{try{rmSync(dir,{recursive:true,force:true})}catch{}},1000).unref()}
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(fileURLToPath(import.meta.url))){
  let busy=false;
  const assets={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
    try{
      if(req.method==='POST'&&req.url==='/api/match'){
        if(req.headers.origin&&req.headers.origin!==('http://127.0.0.1:'+port)&&req.headers.origin!==('http://localhost:'+port)){res.writeHead(403).end();return}
        if(busy){res.writeHead(429).end('已有对局');return}
        busy=true;
        try{
          let body='';for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error('请求过大')}
          const {styles,reveal}=JSON.parse(body);
          const game=await runGame(styles,reveal===true);
          res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(game));
        }finally{busy=false}return;
      }
      if(req.method!=='GET'||!assets[req.url]){res.writeHead(404).end();return}
      const file=assets[req.url],type=file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript';
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(await readFile(new URL(file,import.meta.url)));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify({error:String(e.message)}))}
  });
  const port=Number(process.env.SPECTATOR_PORT||4175);
  server.listen(port,'127.0.0.1',()=>console.log('AI spectator http://127.0.0.1:'+port+'/'));
}
