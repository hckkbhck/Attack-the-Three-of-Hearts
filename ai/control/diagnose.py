"""Public first divergence plus referee outcomes. Never imported into players."""
from pathlib import Path
from collections import Counter,defaultdict
import sys,json,gzip
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    metrics=defaultdict(Counter)
    for p in range(4):
        root=d/f'{tag}-{p}'
        rows={(r['index'],r['spec']):r for r in json.loads(root.with_suffix('.rows').read_text())}
        bases={}
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            for line in f:
                i,s,path=json.loads(line)
                if s in ('normal/rollJoint','red/rollPolicy'):bases[i,s]=path
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            for line in f:
                i,s,path=json.loads(line)
                if 'rollControl' not in s and 'rollLead' not in s and 'rollShape' not in s:continue
                if 'rollLead' in s:assert sum(m.get('rankSwitch',0) for m in rows[i,s]['metrics'])<=1
                red=s.startswith('red/')
                ref='red/rollPolicy' if red else 'normal/rollJoint'
                before=bases[i,ref]
                if path==before:continue
                k=next(j for j,(a,b) in enumerate(zip(before,path)) if a!=b)
                a,b=before[k],path[k]
                assert a[:2]==b[:2] and a[2]!=b[2]
                assert rows[i,s]['red'][a[0]]==red
                def score(spec):
                    row=rows[i,spec]
                    return sum(v for v,r in zip(row['scores'],row['red']) if r==red)
                def lead(log):
                    return next((int(seat==a[0]) for seat,r,_ in log[k+1:] if r!=a[1]),-1)
                old,new=score(ref),score(s)
                name='出改过' if a[2] else '过改出'
                if 'rollLead' in s:name=f'{len(a[2])}→{len(b[2])}'
                if 'rollShape' in s:name=('领' if k==0 or before[k-1][1]!=a[1] else '跟')+str(len(a[2]))
                metrics[s,name].update(n=1,old=int(lead(before)==1),new=int(lead(path)==1),
                    end0=int(lead(before)<0),end1=int(lead(path)<0),wins=int(new>0)-int(old>0),
                    score=new-old,drop=int(old>0 and new==0),loss=int(old==0 and new<0),
                    rise=int(old==0 and new>0),save=int(old<0 and new==0))
    print(f'## {tag} 首次分歧\n')
    print('|队伍|动作|副数|本席再领（原 / 新）|无下一轮（原 / 新）|净胜变化|团队总分差|胜转平|平转负|平转胜|负转平|')
    print('|---'*11+'|')
    for (s,k),v in sorted(metrics.items()):
        print('|'+s+'|'+k+'|'+'|'.join(map(str,[v['n'],f"{v['old']} / {v['new']}",f"{v['end0']} / {v['end1']}",*[v[j] for j in ('wins','score','drop','loss','rise','save')]]))+'|')
    print()
