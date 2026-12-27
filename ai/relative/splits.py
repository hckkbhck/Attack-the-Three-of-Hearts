"""Referee-only disjointness audit, including the prior training and evaluation sets."""
from pathlib import Path
import sys,json,hashlib
seen=set()
for path in [*sorted(Path(sys.argv[1]).glob('*19.private')),*sorted(Path(sys.argv[2]).glob('*22.private'))]:
    n=0
    for line in path.read_bytes().splitlines():
        start,deck=json.loads(line)
        assert sorted(deck)==list(range(54))
        key=tuple(tuple(sorted(deck[(i-start)%5::5])) for i in range(5))
        assert key not in seen
        seen.add(key);n+=1
    print(path.stem,n,hashlib.sha256(path.read_bytes()).hexdigest())
assert len(seen)==13240+(8000 if (Path(sys.argv[2])/'rep22.private').exists() else 0)
print('disjoint sorted seat partitions',len(seen))
