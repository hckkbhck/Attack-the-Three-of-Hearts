"""Offline review queue only, never consumed by training."""
import json,sys,re
from pathlib import Path
def validate(a,known):
    if not isinstance(a,dict) or set(a)!={'version','source','consent','case','choice','reason','reward','status'}:
        raise ValueError('unexpected fields')
    if type(a['version']) is not int or a['version']!=1 or a['consent'] is not True:
        raise ValueError('consent or version')
    if a['source'] not in ('synthetic','human') or a['status']!='pending':
        raise ValueError('source or status')
    if not isinstance(a['case'],str) or not re.fullmatch('[a-f0-9]{64}',a['case']) or a['case'] not in known:
        raise ValueError('unknown action pair')
    if a['choice'] not in ('base','alternative','uncertain') or a['reason'] not in ('relay','intercept','finish','reveal','other'):
        raise ValueError('invalid label')
    if type(a['reward']) is not int or a['reward'] not in (-1,0,1) or (a['choice']=='uncertain' and a['reward']):
        raise ValueError('reward')
    return a
def ingest(pool,source,out):
    known={a[3] for a in json.loads(Path(pool).read_text())}
    seen=set();batch=[]
    for line in Path(source).read_text().splitlines():
        a=validate(json.loads(line),known)
        if a['case'] in seen: raise ValueError('duplicate case in batch')
        seen.add(a['case']);batch.append(a)
    if len({a['source'] for a in batch})!=1: raise ValueError('empty or mixed sources')
    with Path(out).open('x') as f:
        for a in batch:print(json.dumps(a),file=f)
if __name__=='__main__': ingest(*sys.argv[1:])
