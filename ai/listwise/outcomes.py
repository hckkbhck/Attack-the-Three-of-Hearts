"""Paired transitions, never used for training."""
from pathlib import Path
from collections import Counter
import json,sys
root=Path(sys.argv[1])
def sign(x):return (x>0)-(x<0)
for tag in sys.argv[2:]:
    scores={};switches=Counter()
    for part in range(4):
        rows=json.loads((root/f'{tag}-{part}.rows').read_text())
        for row in rows:
            side=row['spec'].startswith('red/')
            seats=[i for i,a in enumerate(row['red']) if a==side]
            spec=row['spec']
            scores.setdefault(spec,{})[row['index']]=sign(sum(row['scores'][i] for i in seats))
            switches[spec]+=sum(row['metrics'][i].get('rankSwitch',0) for i in seats)
    print(f'## {tag}\n')
    print('|受测方|排序改选|负转平|负转胜|平转胜|平转负|胜转负|胜转平|不变|')
    print('|---'*9+'|')
    for spec,v in scores.items():
        base=scores['red/rollPolicy' if spec.startswith('red/') else 'normal/rollJoint']
        assert v.keys()==base.keys()
        transitions=Counter((base[i],y) for i,y in v.items())
        print('|'+spec+'|'+'|'.join(map(str,[switches[spec],*[transitions[t] for t in [(-1,0),(-1,1),(0,1),(0,-1),(1,-1),(1,0)]],sum(transitions[x,x] for x in (-1,0,1))]))+'|')
    print()
