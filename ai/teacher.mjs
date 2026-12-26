import { observe,resolve } from './policy.mjs';

// Local contract only. No API credentials, networking, or shared seat memory.
// The referee owns state/version, checks again atomically before applying.
export async function requestAction(state, history, isolatedCall, stillCurrent, timeout=20000) {
  const o=observe(state);
  const publicHistory=history.map(({seat,round,action})=>({
    seat,round,ids:action.type==='pass'?[]:[...action.ids]
  }));
  const payload=JSON.stringify({...o,history:publicHistory});
  const started=performance.now();
  const controller=new AbortController();
  let timer,raw,reason;
  try {
    raw=await Promise.race([
      isolatedCall(payload,controller.signal),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),timeout);})
    ]);
  } catch(e) {
    reason=e?.message==='timeout'?'timeout':'failure';
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
  if(!stillCurrent()) return {stale:true};
  const result=resolve(o,raw);
  return {...result,rawId:Number.isInteger(raw)?raw:null,
    reason:reason??(result.fallback?'invalid':null),elapsedMs:performance.now()-started};
}
