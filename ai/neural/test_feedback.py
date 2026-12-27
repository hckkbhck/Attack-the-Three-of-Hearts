from feedback import validate,ingest
import json,tempfile
from pathlib import Path
k='a'*64
a=dict(version=1,source='synthetic',case=k,choice='alternative',consent=True,reason='relay',reward=1,status='pending')
assert validate(a,{k})==a
for patch in [dict(name='x'),dict(consent=False),dict(status='approved'),dict(reward=2),dict(case='b'*64),dict(choice='uncertain')]:
    try:validate(a|patch,{k})
    except ValueError:continue
    raise AssertionError(patch)
with tempfile.TemporaryDirectory() as tmp:
    pool,source,out=[Path(tmp)/x for x in ('index','labels','queue')]
    pool.write_text(json.dumps([[0,1,2,k,[]]]))
    source.write_text(json.dumps(a))
    ingest(pool,source,out)
    assert json.loads(out.read_text())==a
print('synthetic feedback checks passed')
