"""Independent paired diagnostics by opponent pool and public role after play."""
from pathlib import Path
from statistics import mean,stdev
from math import sqrt
import sys,json
d=Path(sys.argv[1])
def interval(x):
    mu=mean(x);error=1.96*stdev(x)/sqrt(len(x))
    return f'{mu:+.4f} [{mu-error:+.4f}, {mu+error:+.4f}]'
for tag in sys.argv[2:]:
    stats=json.loads((d/(tag+'.stats.json')).read_text())
    rows={s:{} for s in stats['specs']}
    for p in range(4):
        for row in json.loads((d/f'{tag}-{p}.rows').read_text()):
            rows[row['spec']][row['index']]=row
    print(f'## {tag} 对手分组\n')
    print('|受测方|对手|副数|团队积分差|胜率差（百分点）|早中盘推演次数|')
    print('|---'*6+'|')
    for spec,group in rows.items():
        red=spec.startswith('red/')
        base='red/rollPolicy' if red else 'normal/rollJoint'
        if spec==base or not spec.split('/')[1].startswith('roll'):continue
        def score(row):return sum(v for v,t in zip(row['scores'],row['red']) if t==red)
        for pool,opp in enumerate(['G2','E','deep','rollJoint'] if red else ['D','R','D','rollPolicy']):
            if not red and pool==2:continue
            indices=[i for i,r in group.items() if r['pool']==pool or (not red and pool==0 and r['pool']==2)]
            s=[(score(group[i]),score(rows[base][i])) for i in indices]
            ds=interval([x-y for x,y in s])
            dw=interval([100*((x>0)-(y>0)) for x,y in s])
            calls=sum(m.get('searches',0) for i in indices for j,m in enumerate(group[i]['metrics']) if group[i]['red'][j]==red)
            print(f'|{spec}|{opp}|{len(s)}|{ds}|{dw}|{calls}|')
    print()
