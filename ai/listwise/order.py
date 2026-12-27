"""Restore archived minibatch order after collecting from asynchronous seat workers.
Run only on a fresh replica. Never change action features, rewards or original files.
"""
import json,sys
from pathlib import Path
from collections import defaultdict
src,d,tag=sys.argv[1:]
assert tag in ('fit19','more19')
for part in range(4):
    def read(root,ext):
        return json.loads((Path(root)/f'{tag}-{part}.{ext}').read_bytes())
    ref=read(src,'links')
    new=read(d,'links')
    samples=read(d,'samples')
    assert len(ref)==len(new)==len(samples)
    buckets=defaultdict(list)
    for k,row in zip(new,samples):
        buckets[tuple(k)].append(row)
    ordered=[buckets[tuple(k)].pop(0) for k in ref]
    assert ordered==read(src,'samples'), 'newly simulated actions or rewards diverge'
    assert Path(src).resolve()!=Path(d).resolve()
    for ext,rows in [('links',ref),('samples',ordered)]:
        (Path(d)/f'{tag}-{part}.{ext}').write_text(json.dumps(rows,separators=(',',':')))
