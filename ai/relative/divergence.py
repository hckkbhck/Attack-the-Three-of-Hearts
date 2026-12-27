"""Descriptive post-game audit. Public move sizes at first disagreement, not counterfactual attribution."""
from collections import Counter,defaultdict
from pathlib import Path
import gzip,json,sys
d=Path(sys.argv[1])
bins=defaultdict(Counter)
for p in range(4):
    prefix=d/f'rep22-{p}'
    rows={(r['index'],r['spec']):r for r in json.loads(prefix.with_suffix('.rows').read_text())}
    prev={}
    with gzip.open(prefix.with_suffix('.gz'),'rt') as f:
        for line in f:
            i,s,log=json.loads(line)
            row=rows[i,s]
            score=sum(v for v,r in zip(row['scores'],row['red']) if r)
            if i not in prev:
                prev[i]=(s,score,log)
                continue
            old,base,before=prev.pop(i)
            if old!='red/rollPolicy':base,score,before,log=score,base,log,before
            if before==log:
                assert score==base
                continue
            a,b=next((a,b) for a,b in zip(before,log) if a!=b)
            assert a[:2]==b[:2] and row['red'][a[0]]
            n,m=len(a[2]),len(b[2])
            name='过→出' if n==0 else '出→过' if m==0 else '张数增加' if m>n else '张数减少' if m<n else '同张数换牌'
            bins[name].update(dict(n=1,delta=score-base,wins=int(score>0)-int(base>0),drop=int(base>0 and score==0),rise=int(base==0 and score>0)))
    assert not prev
assert sum(b['n'] for b in bins.values())<=8000
print('## 首次动作分歧（赛后诊断）\n')
print('|变化类型|副数|净胜局变化|团队总分变化|胜转平|平转胜|')
print('|---'*6+'|')
for name,b in sorted(bins.items()):
    print('|'+name+'|'+'|'.join(str(b[k]) for k in ['n','wins','delta','drop','rise'])+'|')
