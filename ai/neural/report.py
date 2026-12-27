"""Deal-paired diagnostics. No private deck data."""
from pathlib import Path
from statistics import mean,stdev
from math import sqrt
import sys,json
root=Path(sys.argv[1])
def ci(x):
    a=mean(x);b=1.96*stdev(x)/sqrt(len(x))
    return f'{a:+.4f} [{a-b:+.4f}, {a+b:+.4f}]'
for tag in sys.argv[2:]:
    meta=json.loads((root/f'{tag}.stats.json').read_text())
    groups={s:{} for s in meta['specs']}
    for part in range(4):
        for row in json.loads((root/f'{tag}-{part}.rows').read_text()):
            assert sum(row['scores'])==0
            groups[row['spec']][row['index']]=row
    print(f"## {tag} · {meta['deals']} 副 · {meta['games']} 局 · {meta['wallSeconds']:.2f} 秒\n")
    for label in ['全部','2v3','1v4']:
        print(f'### {label}\n')
        print('|受测方/模型|副数|胜/平/负|胜率|团队分|人均|让/可让|接手/即脱|漏收|决策|微秒|')
        print('|---'*11+'|')
        values={}
        for key,rows in groups.items():
            assert len(rows)==meta['deals']
            red=key.startswith('red/')
            a=[]
            for i,r in sorted(rows.items()):
                b=groups['red/D'][i]
                assert (r['red'],r['pool'])==(b['red'],b['pool'])
                if label not in ('全部','1v4' if sum(r['red'])==1 else '2v3'):continue
                seats=[j for j in range(5) if r['red'][j]==red]
                total=lambda k:sum(r['metrics'][j][k] for j in seats)
                score=sum(r['scores'][j] for j in seats)
                a.append([score,100*(score>0),total('held'),total('closed'),score/len(seats),total('yields'),
                          total('chances'),total('missed'),total('moves'),total('us')])
            v=list(zip(*a));values[key]=v
            t=list(map(sum,v));w=t[1]//100;d=v[0].count(0)
            print('|'+ '|'.join(map(str,[key,len(a),f'{w}/{d}/{len(a)-w-d}',f'{mean(v[1]):.3f}%',
                f'{mean(v[0]):.5f}',f'{mean(v[4]):.5f}',f'{t[5]}/{t[6]}',f'{t[2]}/{t[3]}',t[7],t[8],f'{t[9]/t[8]:.2f}']))+'|')
        print('\n|配对|团队分差|胜率差（百分点）|接手差|接手即脱差|')
        print('|---'*5+'|')
        for key,v in values.items():
            if '/net' not in key:continue
            for base in (['red/D','red/R'] if key.startswith('red/') else ['normal/G2']):
                print('|'+key+' 减 '+base+'|'+'|'.join(ci([x-y for x,y in zip(v[j],values[base][j])]) for j in range(4))+'|')
        print()
