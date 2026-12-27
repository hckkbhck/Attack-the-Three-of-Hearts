const $=id=>document.getElementById(id);
const labels={rule:'基础规则',v5:'V5 · 参数策略',B:'B · 公开历史',C:'C · 动作价值',D:'D · 混合对手',E:'E · 合作优化',deep:'deep · 高积分',G2:'G2 · 普通队',R:'R · 红方试验',netSafe:'神经网络 · netSafe'};
let game=null,idx=0,timer=null,dealCount=null,dealTimer=null;
const defaults=['G2','D','E','deep','R'];
$('selectors').innerHTML=defaults.map((x,i)=>'<label>席位 '+(i+1)+'<select aria-label="席位 '+(i+1)+' 模型">'+Object.entries(labels).map(([k,v])=>'<option '+(x===k?'selected':'')+' value="'+k+'">'+v+'</option>').join('')+'</select></label>').join('');
const seats=()=>[...document.querySelectorAll('#selectors select')].map(x=>x.value);
function updateHint(){
  $('neuralHint').hidden=!seats().includes('netSafe');
}
$('selectors').addEventListener('change',()=>{updateHint();if(!game)render()});
const cards=a=>'<div class="cards">'+a.map(c=>'<span class="card '+(c.red?'red':'')+'">'+c.text+'</span>').join('')+'</div>';
function render(){
  const f=game?.frames[idx],steps=(game?.frames.length||1)-1;
  $('players').innerHTML=defaults.map((_,i)=>{
    const n=dealCount?dealCount[i]:f?.counts[i]??0;
    const title=labels[game?.styles[i]??document.querySelectorAll('#selectors select')[i].value];
    const badge=(f?.diamond===i?'♦3 ':'')+(f?.heart===i?'♥3 ':'')+(f?.finish.includes(i)?'第 '+(f.finish.indexOf(i)+1)+' 位脱局':'');
    return '<article class="seat seat'+i+(f?.turn===i&&!f?.winner&&!dealCount?' active':'')+'"><h3>'+ (i+1)+'号 · '+title+'</h3><span class="badge">'+badge+'</span><div class="cards">'+(!dealCount&&f?.hands?f.hands[i].map(c=>'<span class="card '+(c.red?'red':'')+'">'+c.text+'</span>').join(''):'<span class="card back"></span>'.repeat(n))+'</div><div>'+n+' 张'+(f?.scores?' · '+(f.scores[i]>0?'+':'')+f.scores[i]+' 分':'')+'</div><div class="last">'+(f?.latest[i]? (f.latest[i].cards.length?cards(f.latest[i].cards):'过牌'):'')+'</div></article>';
  }).join('');
  const state=dealCount?'正在发牌':!f?'准备发牌':f.winner?({red:'红方胜',other:'普通方胜',draw:'平局'}[f.winner]):'第 '+f.round+' 轮 · '+(f.turn+1)+'号行动';
  $('center').innerHTML='<strong>'+state+'</strong>'+(f?.last&&!dealCount?'<span>'+(f.last.seat+1)+'号最近压制</span>'+cards(f.last.cards):'');
  $('history').innerHTML=(game?.log.slice(0,idx)||[]).reverse().map(m=>'<li>'+m.round+'轮 · '+(m.seat+1)+'号 '+(m.cards.map(c=>c.text).join(' ')||'过牌')+' <small>'+m.us+' μs</small></li>').join('');
  $('seek').max=steps;$('seek').value=idx;$('progress').textContent=idx+' / '+steps+' 步';
  for(const id of ['back','next','reset','play','seek']) $(id).disabled=!game||!!dealCount;
  $('status').textContent=dealCount?'正在发牌':f?.winner?'对局结束':game?'观战中':'等待开始';
}
function stop(){if(timer)clearInterval(timer);timer=null;$('play').textContent='播放'}
function step(n){if(!game)return;idx=Math.max(0,Math.min(game.frames.length-1,idx+n));render();if(idx===game.frames.length-1)stop()}
function play(){if(!game||dealCount)return;if(timer){stop();return}if(idx===game.frames.length-1)idx=0;timer=setInterval(()=>step(1),Number($('speed').value));$('play').textContent='暂停';render()}
$('play').onclick=play;$('next').onclick=()=>{stop();step(1)};$('back').onclick=()=>{stop();step(-1)};$('reset').onclick=()=>{stop();idx=0;render()};$('seek').oninput=()=>{stop();idx=Number($('seek').value);render()};$('speed').onchange=()=>{if(timer){stop();play()}};
$('start').onclick=async()=>{
  $('problem').textContent='';stop();if(dealTimer)clearInterval(dealTimer);dealCount=null;$('start').disabled=true;$('status').textContent='裁判模拟中';
  try{
    const res=await fetch('/api/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({styles:seats(),reveal:$('reveal').checked})});
    const data=await res.json();if(!res.ok)throw Error(data.error||'对局失败');
    game=data;idx=0;dealCount=[0,0,0,0,0];let dealt=0;render();
    dealTimer=setInterval(()=>{for(let k=0;k<3&&dealt<54;k++,dealt++)dealCount[(game.dealer+dealt)%5]++;render();if(dealt===54){clearInterval(dealTimer);dealTimer=null;dealCount=null;render();$('start').disabled=false;play()}},55);
  }catch(e){$('status').textContent='对局失败';$('problem').textContent=e.message;$('start').disabled=false}
};
render();
