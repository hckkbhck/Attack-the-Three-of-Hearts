"""Offline archive inventory. Never import from a seat or optimizer."""
import hashlib,json,sys,zipfile
from pathlib import Path
base=Path(sys.argv[1])
sha=lambda b:hashlib.sha256(b).hexdigest()
catalog={}
deals=set()
for p in sorted(base.glob('hong3-five-*.zip')):
    if 'neural' in p.name: continue
    entry=dict(bytes=p.stat().st_size,sha256=sha(p.read_bytes()),files={})
    catalog[p.name]=entry
    with zipfile.ZipFile(p) as archive:
        for f in archive.infolist():
            if f.is_dir(): continue
            b=archive.read(f)
            meta=dict(size=len(b),sha256=sha(b))
            if f.filename.endswith('.private') and 'checkpoint' not in p.name:
                lines=b.splitlines()
                old=len(deals)
                for row in lines: deals.add(sha(row))
                meta.update(rows=len(lines),duplicates=len(lines)-len(deals)+old)
            if f.filename.endswith('.stats.json'):
                meta['summary']=json.loads(b)
            entry['files'][f.filename]=meta
    print(p.name,len(entry['files']),entry['sha256'])
for p in (base/'neural-data').glob('*.json'):
    if p.stem in ['R','C','wave2-wide','G2','guard2-team','guard2-deep']:
        expected=catalog['hong3-five-red-private.zip']['files']['red-data/'+p.name]
        assert sha(p.read_bytes())==expected['sha256']
with (base/'neural-data/catalog.json').open('x') as out: json.dump(catalog,out)
print('unique private rows',len(deals))
