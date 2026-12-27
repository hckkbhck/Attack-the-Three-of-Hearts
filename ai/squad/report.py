"""Team statistics. Each paired difference has one observation per deal."""
import sys,json,gzip
from pathlib import Path
from statistics import mean,stdev
from math import sqrt
root=Path(sys.argv[1])
def ci(xs):
    d=mean(xs)
    e=1.96*stdev(xs)/sqrt(len(xs))
    return f'{d:+.4f} [{d-e:+.4f}, {d+e:+.4f}]'
for tag in sys.argv[2:]:
    stats=json.loads((root/f'{tag}.stats.json').read_text())
    specs=stats['specs']
    data={s:{} for s in specs}
    for part in range(4):
        for r in json.loads((root/f'{tag}-{part}.rows').read_text()):
            assert sum(r['scores'])==0
            data[r['spec']][r['index']]=r
        if tag=='swap6':
            logs={}
            with gzip.open(root/f'{tag}-{part}.gz','rt') as f:
                for line in f:
                    i,s,moves=json.loads(line)
                    if s in ('D/D','E/D'): logs[i,s[0]]=moves
                    if s in ('D/E','E/E'): assert moves==logs[i,s[0]]
    assert all(len(g)==stats['deals'] for g in data.values())
    print(f"## {tag} · {stats['deals']} 副 · {stats['games']} 局 · {stats['wallSeconds']:.2f} 秒\n")
    for count in (0,2,1):
        print('### '+['全部','1 对 4','2 对 3'][count]+'\n')
        print('|普通/红|方|副数|胜/平/负|胜率|累计分|每局团队分|局内人均分的均值|让/可让|接手/接手出完|漏收|决策|平均微秒|')
        print('|---'*13+'|')
        groups={}
        for s,g in data.items():
            for side in (False,True):
                a=[]
                for i,r in sorted(g.items()):
                    if count and sum(r['red'])!=count: continue
                    assert r['red']==data[specs[0]][i]['red']
                    seats=[j for j,x in enumerate(r['red']) if x==side]
                    score=sum(r['scores'][j] for j in seats)
                    total=lambda k:sum(r['metrics'][j][k] for j in seats)
                    a.append([score,score/len(seats),100*(score>0),total('held'),total('closed'),
                              total('yields'),total('chances'),total('missed'),total('moves'),total('us')])
                if not a: continue
                vals=list(zip(*a))
                if not side: groups[s]=vals
                t=[sum(v) for v in vals]
                w,d=sum(x>0 for x in vals[0]),vals[0].count(0)
                print('|'+ '|'.join(map(str,[s,'红' if side else '普通',len(a),f'{w}/{d}/{len(a)-w-d}',
                    f'{mean(vals[2]):.3f}%',t[0],f'{mean(vals[0]):.5f}',f'{mean(vals[1]):.5f}',
                    f'{t[5]}/{t[6]}',f'{t[3]}/{t[4]}',t[7],t[8],f'{t[9]/t[8]:.2f}']))+'|')
        print('\n|普通方配对|每局团队分差|人均差|胜率差（百分点）|每局接手差|每局接手出完差|')
        print('|---'*6+'|')
        pairs=[(s,specs[0]) for s in specs[1:] if s not in ('E/E','D/E')]
        if 'one/D' in specs: pairs.append(('E/D','one/D'))
        if tag=='test6': pairs.append(('G2/D','deep/D'))
        for s,b in pairs:
            print('|'+s+' 减 '+b+'|'+'|'.join(ci([x-y for x,y in zip(groups[s][k],groups[b][k])]) for k in range(5))+'|')
        print()
