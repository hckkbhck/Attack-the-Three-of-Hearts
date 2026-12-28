"""Compare first intervention, later handoff and terminal score from referee logs."""
from pathlib import Path
import gzip,json,sys
from collections import Counter,defaultdict
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    tally=defaultdict(Counter)
    dealer=[json.loads(line)[0] for line in (d/f'{tag}.private').read_text().splitlines()]
    for p in range(4):
        root=d/f'{tag}-{p}'
        rows={(r['index'],r['spec']):r for r in json.loads(root.with_suffix('.rows').read_text())}
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            logs={(i,s):log for i,s,log in map(json.loads,f)}
        for (i,s),row in rows.items():
            if 'rollSeq' not in s:continue
            red=s.startswith('red/');prefix=s.split('/')[0]+'/'
            ref='red/rollPolicy' if red else 'normal/rollJoint'
            old,new=logs[i,ref],logs[i,s]
            changes=sum(m.get('keepChanged',0) for m in row['metrics'])
            assert (old!=new)==bool(changes) and changes<=3
            if red and sum(row['red'])==1:assert old==new
            if s.endswith('Once'):assert changes<=1
            if s.endswith('Two'):assert changes<=2
            if not changes:continue
            j=next(k for k,(x,y) in enumerate(zip(old,new)) if x!=y)
            seat=new[j][0]
            assert row['red'][seat]==red and row['metrics'][seat]['keepChanged']==changes
            once=prefix+'rollSeqOnce'
            if not s.endswith('Deep') and (i,once) in logs:
                assert logs[i,once][:j+1]==new[:j+1]
                if changes==1:assert logs[i,once]==new
            def events(log):
                left=[10 if (k-dealer[i])%5==4 else 11 for k in range(5)]
                blocked=0
                for k,(t,r,cards) in enumerate(log):
                    left[t]-=len(cards)
                    if k>j and r==new[j][1] and cards and not left[t] and row['red'][t]!=red:blocked=1
                return blocked,sum(n==0 and t!=seat and row['red'][t]==red for t,n in enumerate(left))
            x,a=events(old);y,b=events(new)
            def score(spec):return sum(v for t,v in enumerate(rows[i,spec]['scores']) if row['red'][t]==red)
            v,w=score(ref),score(s)
            for key in ['all',str(changes)]:
                tally[s+' '+key].update(n=1,old=x,new=y,mate=b-a,wins=int(w>0)-int(v>0),points=w-v)
    for k,v in sorted(tally.items()):print(tag,k,dict(v))
