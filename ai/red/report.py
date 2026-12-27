"""Private post-match team summaries. One paired observation per deal."""
import json,sys
from pathlib import Path
from statistics import mean,stdev
from math import sqrt
root=Path(sys.argv[1])
def ci(xs):
    m=mean(xs)
    e=1.96*stdev(xs)/sqrt(len(xs))
    return f'{m:+.4f} [{m-e:+.4f}, {m+e:+.4f}]'
for tag in sys.argv[2:]:
    meta=json.loads((root/f'{tag}.stats.json').read_text())
    data={s:{} for s in meta['specs']}
    for part in range(4):
        for row in json.loads((root/f'{tag}-{part}.rows').read_text()):
            assert sum(row['scores'])==0
            data[row['spec']][row['index']]=row
    print(f"## {tag} · {meta['deals']} 副 · {meta['games']} 局 · {meta['wallSeconds']:.2f} 秒\n")
    print('|分组|红方策略|阵营|副数|胜/平/负|胜率|每局团队分|人均|先脱|让/可让|接手/即脱|漏收|决策|平均微秒|')
    print('|---'*14+'|')
    pairs=[]
    for group in ['全部','2v3','1v4','D','E','deep','G2']:
        for side in [True,False]:
            for s,rows in data.items():
                assert len(rows)==meta['deals']
                a=[]
                for i,r in sorted(rows.items()):
                    b=data['D'][i]
                    assert (r['red'],r['pool'])==(b['red'],b['pool'])
                    if group not in ('全部','1v4' if sum(r['red'])==1 else '2v3',r['pool']): continue
                    seats=[j for j,x in enumerate(r['red']) if x==side]
                    score=sum(r['scores'][j] for j in seats)
                    total=lambda k:sum(r['metrics'][j][k] for j in seats)
                    a.append([score,100*(score>0),int(r['first'] in seats),total('held'),total('closed'),
                        score/len(seats),total('yields'),total('chances'),total('missed'),total('moves'),total('us')])
                vals=list(zip(*a))
                t=list(map(sum,vals))
                w,d=sum(x>0 for x in vals[0]),vals[0].count(0)
                print('|'+ '|'.join(map(str,[group,s,'红' if side else '普通',len(a),f'{w}/{d}/{len(a)-w-d}',
                    f'{mean(vals[1]):.3f}%',f'{mean(vals[0]):.5f}',f'{mean(vals[5]):.5f}',t[2],
                    f'{t[6]}/{t[7]}',f'{t[3]}/{t[4]}',t[8],t[9],f'{t[10]/t[9]:.2f}']))+'|')
                if s=='D': baseline=vals
                elif side: pairs.append('|'+group+'|'+s+' 减 D|'+'|'.join(ci([x-y for x,y in zip(vals[k],baseline[k])]) for k in range(5))+'|')
    print('\n|分组|红方配对|团队分差|胜率差（百分点）|先脱率差（比例）|接手差|接手即脱差|')
    print('|---'*7+'|')
    print(*pairs,sep='\n')
    print()
