"""Pack only approved offline artifacts and verify a clean restore byte-for-byte."""
import json,sys,hashlib,zipfile,tempfile,platform,subprocess
from pathlib import Path
import numpy
root,out=map(Path,sys.argv[1:])
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
allowed={'.json','.verify','.rows','.gz','.fit','.samples','.links','.log','.txt','.audit','.latency','.private','.pool'}
files={f.name:dict(sha256=sha(f),bytes=f.stat().st_size) for f in sorted(root.iterdir())
       if f.is_file() and not f.is_symlink() and f.suffix in allowed and f.name!='manifest.json'}
manifest=dict(version=8,source='review/five-neural',files=files,
    python=platform.python_version(),numpy=numpy.__version__,arch=platform.machine(),
    node=subprocess.check_output(['node','--version'],text=True).strip(),
    splits={k:json.loads((root/(k+'.stats.json')).read_text()) for k in ['fit8','dev8','tune8','test8']},
    excluded=['invalid-precheck','more8 unused for training'])
with zipfile.ZipFile(out,'x',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
    for f in files:z.write(root/f,'neural-data/'+f)
    z.writestr('neural-data/manifest.json',json.dumps(manifest,indent=2))
with tempfile.TemporaryDirectory() as tmp,zipfile.ZipFile(out) as z:
    z.extractall(tmp)
    d=Path(tmp)/'neural-data'
    for f,m in files.items():assert sha(d/f)==m['sha256']
    subprocess.run(['node','--import','tsx','ai/neural/verify.mjs',d/'netA',d/'netATeacher'],check=True)
    subprocess.run(['node','--import','tsx','ai/squad/replay.mjs',d,'test8','17','red/netSafe'],check=True,stdout=subprocess.DEVNULL)
    print('restored and checked',len(files),sha(out),out.stat().st_size)
