"""Referee audit only. Reconcile the grouped samples and exact divergence point."""
import gzip,json,sys
from pathlib import Path
from collections import Counter,defaultdict
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    metadata=json.loads((d/f'{tag}.stats.json').read_text())
    simulated=steps=games=0
    calls=Counter();counts=Counter()
    for p in range(4):
        root=d/f'{tag}-{p}'
        read=lambda ext:json.loads(root.with_suffix('.'+ext).read_text())
        stats=read('stats.json')
        simulated+=stats['simulated'];steps+=stats['steps'];games+=stats['games']
        if not metadata['examples']:
            for row in read('rows'):
                for s,m in enumerate(row['metrics']):
                    if row['red'][s]==row['spec'].startswith('red/'):
                        assert m.get('rankSwitch',0)<=1
                        calls[row['spec']]+=m.get('rankSwitch',0)
            continue
        bases={};forks=defaultdict(list)
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            for line in f:
                i,mode,log=json.loads(line)
                if mode=='explore':bases[i]=log
                else:forks[i].append(log)
        links=Counter(i for i,seat,pool in read('links'))
        assert links==Counter({i:len(paths) for i,paths in forks.items()})
        for i,paths in forks.items():
            assert len(paths) in (2,3)
            base=bases[i]
            k=next(j for j,(a,b) in enumerate(zip(base,paths[0])) if a!=b)
            for path in paths:assert path[:k]==base[:k] and path[k][:2]==base[k][:2]
            assert len({tuple(path[k][2]) for path in [base,*paths]})==len(paths)+1
            counts[len(paths)+1]+=1
    assert (games,steps)==(metadata['games'],metadata['steps'])
    print(tag,'deals',metadata['deals'],'trajectories',games,'replay steps',steps,'simulated',simulated,'groups',dict(counts),'switches',dict(calls))
