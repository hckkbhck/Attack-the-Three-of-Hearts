"""Private referee only. Publish aggregated positional diagnostics after lock."""
import json,sys
from pathlib import Path
from statistics import mean,stdev
from math import sqrt
d=Path(sys.argv[1])
by={}
for p in range(4):
    for r in json.loads((d/f'rep22-{p}.rows').read_text()):
        by.setdefault(r['index'],{})[r['spec']]=r
def ci(x):
    m=mean(x);w=1.96*stdev(x)/sqrt(len(x))
    return f'{m:+.4f} [{m-w:+.4f}, {m+w:+.4f}]'
lines=(d/'rep22.private').read_text().splitlines()
assert len(lines)==len(by)==8000
print('## 发牌起点分层（探索）\n')
print('|起点座号（从零开始）|副数|红团队分差|胜率差（百分点）|接手即脱差|')
print('|---'*5+'|')
for s in range(5):
    a=[]
    for i,line in enumerate(lines):
        if json.loads(line)[0]!=s:continue
        base=by[i]['red/rollPolicy'];new=by[i]['red/rollDeltaLoose']
        assert base['red']==new['red'] and base['pool']==new['pool']
        seats=[j for j,r in enumerate(base['red']) if r]
        def v(row):
            score=sum(row['scores'][j] for j in seats)
            return score,100*(score>0),sum(row['metrics'][j]['closed'] for j in seats)
        a.append([x-y for x,y in zip(v(new),v(base))])
    print('|'+str(s)+'|'+str(len(a))+'|'+'|'.join(map(ci,zip(*a)))+'|')
