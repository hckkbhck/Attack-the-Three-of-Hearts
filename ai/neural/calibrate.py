"""Conservative off-policy update, using only stored legal observation pairs."""
import sys,json
from pathlib import Path
p=Path(sys.argv[1])
m=json.loads((p/'netA.json').read_text())
m.update(margin=1.2,requireConflict=True)
with (p/'netSafe.json').open('x') as f:json.dump(m,f,separators=(',',':'))
