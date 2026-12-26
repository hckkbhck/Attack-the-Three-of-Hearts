"""Blind to cards and private deals. Only aggregate evaluator rows."""
import json
from pathlib import Path
import sys
from math import sqrt,ceil
from statistics import stdev,mean

root=Path(sys.argv[1])
tag=sys.argv[2]
specs=json.loads((root/f'{tag}.stats.json').read_text())['specs']
data={s:[] for s in specs}
latency={s:[] for s in specs}
for part in range(4):
    for row in json.loads((root/f'{tag}-{part}.rows').read_text()):
        data[row['policy']].append(row)
    timing=root/f'{tag}-{part}.latency'
    if timing.exists():
        for spec,us in json.loads(timing.read_text()).items():
            latency[spec]+=us
print(f'## {tag} 的策略耗时\n')
print('|策略|决策次数|均值（微秒）|P50|P95|P99|')
print('|---|---|---|---|---|---|')
for spec,rows in data.items():
    rows.sort(key=lambda x:x['index'])
    moves=sum(r['moves'] for r in rows)
    mu=sum(r['us'] for r in rows)/moves
    us=sorted(latency[spec])
    q=['—']*3
    if us:
        assert len(us)==moves and abs(mean(us)-mu)<1e-6
        q=[f'{us[ceil(len(us)*p)-1]:.2f}' for p in (.5,.95,.99)]
    print('|'+ '|'.join(map(str,[spec,moves,f'{mu:.2f}',*q]))+'|')
print()
if tag!='holdout' and specs[0]!='D': sys.exit()
candidate=specs[-1]
pools=['allC','allB','allV5','mixedRule','mixedC']
if specs[0]=='D': pools=['allC','allD','allV5','mixedRule','mixedD']
def interval(values):
    m=mean(values)
    half=1.96*stdev(values)/sqrt(len(values))
    return f'{m:+.4f} [{m-half:+.4f}, {m+half:+.4f}]'
for spec in specs[:-1]:
    print(f'### {candidate} 减 {spec}\n')
    print('|分层|副数|胜率差（百分点）|均分差|每局接手差|')
    print('|---|---|---|---|---|')
    for group in ['all',*pools,'ordinary','vsSolo','heart','diamond','solo',*range(5)]:
        pairs=[(a,b) for a,b in zip(data[candidate],data[spec])
               if group in ('all',a['role'],pools[a['pool']],a['seat'])]
        assert all((a['index'],a['role'],a['pool'],a['seat'])==(b['index'],b['role'],b['pool'],b['seat']) for a,b in pairs)
        diff=[interval([f(a)-f(b) for a,b in pairs]) for f in (
            lambda r:100*int(r['score']>0),lambda r:r['score'],lambda r:r['retained'])]
        print('|'+ '|'.join(map(str,[group,len(pairs),*diff]))+'|')
    print()
