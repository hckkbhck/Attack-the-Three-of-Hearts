"""Offline referee check of seat, teammate and next-lead events. No player imports."""
import gzip,json,sys
from collections import Counter,defaultdict
from pathlib import Path
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    dealers=[json.loads(line)[0] for line in (d/f'{tag}.private').read_text().splitlines()]
    tally=defaultdict(Counter)
    for p in range(4):
        root=d/f'{tag}-{p}'
        rows={(r['index'],r['spec']):r for r in json.loads(root.with_suffix('.rows').read_text())}
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            paths={(i,s):log for i,s,log in map(json.loads,f)}
        for (i,s),row in rows.items():
            if 'rollLead' not in s and 'rollShape' not in s:continue
            red=s.startswith('red/')
            base='red/rollPolicy' if red else 'normal/rollJoint'
            old,new=paths[i,base],paths[i,s]
            switches=[j for j,m in enumerate(row['metrics']) if m.get('rankSwitch')]
            assert len(switches)==int(old!=new)
            if old==new:continue
            k=next(j for j,(a,b) in enumerate(zip(old,new)) if a!=b)
            seat=switches[0]
            assert old[k][0]==new[k][0]==seat and old[k][2] and new[k][2]
            if 'rollShape' in s:assert len(old[k][2])==len(new[k][2])
            else:assert k==0 or old[k-1][1]!=old[k][1]
            team={j for j,r in enumerate(row['red']) if r==red and j!=seat}
            # Referee-only strata, computed after both trajectories are complete.
            if 'rollShape' in s:
                left=[10 if (j-dealers[i])%5==4 else 11 for j in range(5)]
                for j,_,cards in old[:k]:left[j]-=len(cards)
                threat=any(0<n<=2 and row['red'][j]!=red for j,n in enumerate(left))
                def points(spec):
                    return sum(v for j,v in enumerate(rows[i,spec]['scores']) if row['red'][j]==red)
                x,y=points(base),points(s)
                revealed=any(14 in cards for _,_,cards in old[:k])  # engine/core/cards.ts H3
                for group in ['publicHeart' if revealed else 'hiddenHeart','opponentShort' if threat else 'other','late' if left[seat]<=4 else 'middle',
                              'soloTable' if sum(row['red'])==1 else 'duoTable','pool'+str(row['pool'])]:
                    tally[s+' '+group].update(n=1,points=y-x,wins=int(y>0)-int(x>0),
                        losses=int(y<0)-int(x<0),severe=int(y<=-4)-int(x<=-4))
            def events(log):
                left=[10 if (j-dealers[i])%5==4 else 11 for j in range(5)]
                for j,_,cards in log:left[j]-=len(cards)
                nxt=next((j for j,r,_ in log[k+1:] if r!=log[k][1]),None)
                return [int(nxt==seat),int(nxt in team),int(left[seat]==0),sum(left[j]==0 for j in team)]
            c=tally[s];c['changes']+=1
            for key,x,y in zip(['selfLead','mateLead','selfOut','mateOut'],events(old),events(new)):
                c[key]+=y-x
    for s,c in sorted(tally.items()):print(tag,s,dict(c))
