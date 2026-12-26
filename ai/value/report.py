import json
import sys
from pathlib import Path
from statistics import mean, stdev
from math import sqrt

root = Path(sys.argv[1])
def interval(d):
    m = mean(d)
    e = 1.96 * stdev(d) / sqrt(len(d))
    return f"{m:+.5f} [{m-e:+.5f}, {m+e:+.5f}]"

for tag in sys.argv[2:]:
    stats = json.loads((root/f'{tag}.stats.json').read_text())
    league=stats['set'].startswith('guard') or stats['set'] in ('smoke4','tune1','tune2','holdout')
    pools=['allC','allB','allV5','mixedRule','mixedC'] if league else ['rule','rule','mixedV5','mixedB']
    if stats['set'].startswith('guard'): pools=['allC','allD','allV5','mixedRule','mixedD']
    data = [r for i in range(4) for r in json.loads((root/f'{tag}-{i}.rows').read_text())]
    print(f"## {tag} · {stats['deals']} 副 · {stats['games']} 局 · {stats['wallSeconds']:.2f} 秒\n")
    for j,spec in enumerate(stats['specs']):
        print('### '+spec+'\n')
        rows = sorted([r for r in data if r['policy']==spec],key=lambda r:r['index'])
        assert [r['index'] for r in rows]==list(range(stats['deals']))
        if not j:
            base = rows
        else:
            assert all((r['role'],r['seat'],r['pool'])==(b['role'],b['seat'],b['pool']) for r,b in zip(rows,base))
            print('与 '+stats['specs'][0]+' 的配对差，均分 '+interval([r['score']-b['score'] for r,b in zip(rows,base)])+
                  '，胜率 '+interval([(r['score']>0)-(b['score']>0) for r,b in zip(rows,base)])+'。\n')
            print('每局接手差 '+interval([r['retained']-b['retained'] for r,b in zip(rows,base)])+
                  '，每局接手出完差 '+interval([r['closed']-b['closed'] for r,b in zip(rows,base)])+'。\n')
        if tag=='final' and spec=='scale-team:0.12':
            old=sorted([r for r in data if r['policy']=='v5'],key=lambda r:r['index'])
            print('与 V5 的配对差，均分 '+interval([r['score']-b['score'] for r,b in zip(rows,old)])+
                  '，胜率 '+interval([(r['score']>0)-(b['score']>0) for r,b in zip(rows,old)])+'。\n')
        print('|组别|胜|平|负|胜率|均分|可让|让牌|接手|接手出完|漏收|非法|决策|改动|微秒|')
        print('|---'*15+'|')
        for key in ['all','heart','diamond','solo','ordinary','vsSolo',*dict.fromkeys(pools),0,1,2,3,4]:
            g=[r for r in rows if key in ['all',r['role'],r['seat'],pools[r['pool']]]]
            if not g: continue
            total=lambda k:sum(r[k] for r in g)
            w=sum(r['score']>0 for r in g)
            d=sum(r['score']==0 for r in g)
            print('|'+ '|'.join(map(str,[key,w,d,len(g)-w-d,f'{100*w/len(g):.3f}%',f"{total('score')/len(g):.5f}",
              *[total(k) for k in ['chances','yields','retained','closed','missed','illegal','moves','changed']],
              f"{total('us')/total('moves'):.2f}"]))+'|')
        print()
