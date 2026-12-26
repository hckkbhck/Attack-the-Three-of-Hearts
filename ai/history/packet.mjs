// Validate the public wire format before crossing a process boundary.
function only(object,keys) {
  if(!object || Object.keys(object).sort().join(' ')!==keys) throw Error('unexpected field');
}
export function packet(o,h,mode) {
  only(o,'actions counts diamond finish hand heart last opening round seat');
  only(h,'cap high last round');
  if(o.last) only(o.last,'cards seat');
  for(const c of [...o.hand,...(o.last?.cards??[])]) only(c,'id rank suit');
  for(const a of o.actions) only(a,a.type==='pass'?'type':'ids type');
  for(const list of [o.counts,o.finish,h.cap,h.high,...o.actions.map(a=>a.ids??[])])
    if(!list.every(Number.isInteger)) throw Error('unexpected nested data');
  if(!['rule','v5','static','history','feed'].includes(mode)) throw Error('invalid mode');
  return JSON.stringify({o,h,mode});
}
