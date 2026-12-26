"""Describe only first divergence, from public actions and focal reward."""
import gzip
import json
from pathlib import Path
from collections import defaultdict
import sys

root = Path(sys.argv[1])
stats = defaultdict(lambda: [0,0,0,0])
for i in range(4):
    rows = json.loads((root / f'final-{i}.rows').read_text())
    score = {(r['index'],r['policy']):r['score'] for r in rows}
    baseline={}
    with gzip.open(root / f'final-{i}.gz','rt') as moves:
        for line in moves:
            index,policy,log=json.loads(line)
            if policy=='B':
                baseline[index]=log
            if policy!='scale-team:0.12':
                continue
            before=baseline.pop(index)
            key='identical'
            for a,b in zip(before,log):
                if a==b:
                    continue
                assert a[:2]==b[:2] and a[0]==index%5
                k=lambda action: ('pass' if not action[2] else 'single' if len(action[2])==1
                    else 'pair' if len(action[2])==2 and min(action[2])<52 else 'bomb')
                key=k(a)+' -> '+k(b)
                break
            x,y=score[index,policy],score[index,'B']
            r=stats[key]
            r[0]+=1
            r[1]+=x-y
            r[2]+=(x>0)-(y>0)
            r[3]+=(x<0)-(y<0)
print('first divergence, games, points delta, wins delta, losses delta')
for key,row in sorted(stats.items()):
    print(key,*row)
