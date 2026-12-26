"""Post-match diagnostics on focal-seat counts only."""
import json
import sys
from pathlib import Path
from math import sqrt
from statistics import stdev, mean

root=Path(sys.argv[1])
for tag in sys.argv[2:]:
    stats=json.loads((root/f'{tag}.stats.json').read_text())
    rows={s:{} for s in stats['specs']}
    for part in range(4):
        for r in json.loads((root/f'{tag}-{part}.rows').read_text()):
            rows[r['policy']][r['index']]=r
    print(f'## {tag} 接力分析\n')
    print('|角色|策略|可让未让|让牌后接手率|接手后当轮脱局率|每局接手脱局差与 95% 区间（相对 D）|')
    print('|---|---|---|---|---|---|')
    for role in ('all','ordinary','vsSolo'):
        for name,group in rows.items():
            assert len(group)==stats['deals']
            g=[r for r in group.values() if role=='all' or role==r['role']]
            decisions=sum(r['chances']-r['yields'] for r in g)
            retained=sum(r['retained'] for r in g)
            yields=sum(r['yields'] for r in g)
            closed=sum(r['closed'] for r in g)
            delta=[r['closed']-rows['D'][r['index']]['closed'] for r in g]
            d=mean(delta)
            e=1.96*stdev(delta)/sqrt(len(g))
            print(f'|{role}|{name}|{decisions}|{retained/yields:.2%}|{closed/retained:.2%}|{d:+.5f} [{d-e:+.5f}, {d+e:+.5f}]|')
    print()
