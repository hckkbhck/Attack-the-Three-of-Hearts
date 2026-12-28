"""Private data stewardship. Only summary statistics are suitable for publication."""
import gzip,hashlib,json,sys
from collections import Counter
from pathlib import Path
d=Path(sys.argv[1])
sha=lambda b:hashlib.sha256(b).hexdigest()
seen=set()
for path in sorted(d.glob('*.private')):
    n=0
    for line in path.read_bytes().splitlines():
        dealer,cards=json.loads(line)
        assert len(set(cards))==len(cards)==54
        groups=[[] for _ in range(5)]
        for j,i in enumerate(cards):groups[(dealer+j)%5].append(i)
        key=sha(json.dumps([sorted(g) for g in groups]).encode())
        assert key not in seen
        seen.add(key);n+=1
    print(path.stem,n,'independent partitions',sha(path.read_bytes()))
for tag in sys.argv[2:]:
    meta=json.loads((d/f'{tag}.stats.json').read_text())
    deals=set();paths=set();actions=set();cases=[];counts=Counter();buckets=Counter()
    for part in range(4):
        pre=f'{tag}-{part}'
        with gzip.open(d/(pre+'.gz'),'rt') as f:
            for line in f:
                i,s,log=json.loads(line)
                deals.add(i)
                paths.add((i,sha(json.dumps(log).encode())))
                counts['trajectories']+=1
        if meta['examples']:
            samples=json.loads((d/(pre+'.samples')).read_text())
            links=json.loads((d/(pre+'.links')).read_text())
            assert len(samples)==len(links)
            for j,((x,*reward),(i,seat,pool)) in enumerate(zip(samples,links)):
                r,a,b=x
                flags=[name for name,k in zip(['follow' if tag.endswith(('31','34','38','42','46')) else 'differentSize' if tag.endswith('28') else 'playToPass' if tag.endswith('25') else 'follow' if tag.endswith('19') else 'conflict','hidden','relay','solo','threat','end'],a[:6]) if k]
                key=sha(json.dumps(x).encode())
                actions.add(key)
                counts.update(flags+[f'role{r}',f'seat{seat}',f'pool{pool}'])
                buckets[(r,*flags)]+=1
                cases.append([part,j,i,key,flags])
        else:
            for row in json.loads((d/(pre+'.rows')).read_text()):
                counts[f"pool{row['pool']}"]+=1
                for j,r in enumerate(row['red']): counts[f'seat{j}-red']+=r
    assert len(deals)==meta['deals'] and counts['trajectories']==meta['games']
    assert len(cases)==meta['examples']
    if cases:
        with (d/(tag+'.pool')).open('w') as f: json.dump(cases,f)
    print(tag,'deals',len(deals),'same-deal repeats',meta['games']-len(paths),
          'paired vectors',len(cases),'repeated vectors',len(cases)-len(actions),'strata',len(buckets),dict(counts))
