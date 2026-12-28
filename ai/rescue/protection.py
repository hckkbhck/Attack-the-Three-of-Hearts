"""Postgame only. Verify protected policies by entire action path on each deal."""
from pathlib import Path
from collections import Counter
import gzip,json,sys
def audit(d,tag):
    count=Counter()
    for p in range(4):
        root=d/f'{tag}-{p}'
        rows={(x['index'],x['spec']):x for x in json.loads(root.with_suffix('.rows').read_text())}
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            logs={(i,s):path for i,s,path in map(json.loads,f)}
        assert logs.keys()==rows.keys()
        for (i,s),row in rows.items():
            if s!='red/rollPolicy':continue
            solo=sum(row['red'])==1
            count['solo' if solo else 'duo']+=1
            checks=[]
            if solo:
                for mode in ['Guard','Policy','Deep','Duo']:
                    name='red/rollRescue'+mode
                    if (i,name) in rows:checks.append((s,name))
            elif (i,'red/rollRescueDuo') in rows:
                checks.append(('red/rollRescueOld','red/rollRescueDuo'))
            for ref,name in checks:
                assert logs[i,ref]==logs[i,name] and rows[i,ref]['scores']==rows[i,name]['scores']
                count['identical paths']+=1
    assert sum(count[k] for k in ['solo','duo'])==json.loads((d/f'{tag}.stats.json').read_text())['deals']
    print(tag,dict(count))
for tag in sys.argv[2:]:audit(Path(sys.argv[1]),tag)
