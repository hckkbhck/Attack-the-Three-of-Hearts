"""Run after each stage. Output must be a new private zip outside the repository."""
import json,sys,hashlib,zipfile,tempfile,platform,subprocess
from pathlib import Path
import numpy
root,out,stage=sys.argv[1:]
root=Path(root);out=Path(out)
sets={'9':['smoke9','dev9'],'10':['fit9','more9','tune9','extra9'],'11':['alpha9','beta9']}
sources={'9':['D','E','deep','R','G2','netSafe'],'10':['fit8','fit9','more9'],'11':['frozen developer selection']}
if int(stage)>=12:
    sets={'12':['source12','cal12','probe12'],'13':['fit12','dev12'],'14':['seal12']}
    sources={'12':['d1769be','public actions'],'13':['fit9','fit12'],'14':['frozen development selection']}
if int(stage)>=15:
    sets={'15':['fit15','dev15'],'16':['trial15'],'17':['seal15'],'18':['confirm15']}
    sources={'15':['d05d6dc','fit12','fit15'],'16':['training-only model selection'],'17':['frozen developer selection'],'18':['frozen red gate replication']}
if int(stage)>=19:
    sets={'19':['fit19','dev19'],'20':['more19','trial19'],'21':['seal19']}
    sources={'19':['809041e','fit19'],'20':['fit19','more19'],'21':['frozen team settings']}
if int(stage)>=22:
    sets={'22':['dev22'],'23':['seal22'],'24':['rep22']}
    sources={'22':['fit19','more19','relative outcomes'],'23':['frozen relative policies'],'24':['locked red relative policy']}
if int(stage)>=25:
    sets={'25':['fit25'],'26':['late25','cal25','dev25'],'27':['seal25']}
    sources={'25':['a54145a','fit25'],'26':['fit25','late25','cal25'],'27':['frozen pass control']}
if int(stage)>=28:
    sets={'28':['fit28'],'29':['late28','cal28','dev28'],'30':['seal28']}
    sources={'28':['18474ba'],'29':['fit28','late28','cal28'],'30':['frozen lead']}
if int(stage)>=31:
    sets={'31':['fit31'],'32':['late31','cal31','dev31'],'33':['seal31']}
    sources={'31':['abb1a20'],'32':['fit31','late31','cal31'],'33':['frozen shape']}
if int(stage)>=34:
    sets={'34':['fit34'],'35':['late34','cal34','dev34'],'36':['seal34']}
    sources={'34':['8fb1110'],'35':['fit34','late34','cal34'],'36':['frozen pair policies']}
if stage=='37':
    sets={'37':['rare34']}
    sources={'37':['frozen rollJoint and rollPolicy, wait for an actual split']}
if int(stage)>=38:
    sets={'38':['pilot38','fit38','cal38'],'39':['dev38'],'40':['seal38']}
    sources={'38':['8aabaf5','stage36 training and stage37'],'39':['stage38 plus train-only samples'],'40':['frozen rescue lineups']}
if stage=='41':
    sets={'41':['confirm38']}
    sources={'41':['stage40 unchanged ordinary policy and frozen baseline']}
if int(stage)>=42:
    sets={'42':['pilot42','fit42','cal42'],'43':['dev42'],'44':['seal42'],'45':['confirm42']}
    sources={'42':['c8105d1'],'43':['paired horizon training'],'44':['frozen plans'],'45':['unchanged replication']}
if int(stage)>=46:
    sets={'46':['pilot46','fit46','cal46'],'47':['dev46'],'48':['seal46'],'49':['confirm46']}
    sources={'46':['d14e522'],'47':['public teammate groups'],'48':['frozen roster comparisons'],'49':['independent replication']}
if int(stage)>=50:
    sets={'50':['pilot46','fit46','cal46'],'51':['dev46'],'52':['seal46'],'53':['confirm46']}
    sources={'50':['2d0ac34','new private holder splits'],'51':['holder returns'],'52':['locked policy'],'53':['independent replication']}
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
allowed={'.json','.verify','.rows','.gz','.fit','.samples','.links','.log','.txt','.audit','.latency','.private','.pool','.md'}
files={f.name:dict(sha256=sha(f),bytes=f.stat().st_size) for f in sorted(root.iterdir())
       if f.is_file() and not f.is_symlink() and f.suffix in allowed and f.name!='manifest.json'
       and (stage!='9' or f.name.startswith(('smoke9','dev9','pre.','C.json','wave2-wide.json','guard2-','G2.json','R.json','netSafe.json')) or f.suffix=='.private')
       and not any(f.name.startswith(x) for s in sets if int(s)>int(stage) for x in sets[s] if f.suffix!='.private')}
manifest=dict(stage=stage,source='review/five-protect' if int(stage)>=50 else 'review/five-credit' if int(stage)>=46 else 'review/five-sequence' if int(stage)>=42 else 'review/five-rescue' if int(stage)>=38 else 'review/five-pairs' if int(stage)>=34 else 'review/five-shape' if int(stage)>=31 else 'review/five-lead' if int(stage)>=28 else 'review/five-control' if int(stage)>=25 else 'review/five-listwise' if int(stage)>=19 else 'review/five-budget' if int(stage)>=15 else 'review/five-response' if int(stage)>=12 else 'review/five-rollout',inputs=sources,files=files,
    python=platform.python_version(),numpy=numpy.__version__,arch=platform.machine(),
    node=subprocess.check_output(['node','--version'],text=True).strip(),
    splits={k:json.loads((root/(k+'.stats.json')).read_text()) for s in sets if int(s)<=int(stage) for k in sets[s]})
with zipfile.ZipFile(out,'x',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
    for f in files:z.write(root/f,'roll-data/'+f)
    z.writestr('roll-data/manifest.json',json.dumps(manifest,indent=2))
with tempfile.TemporaryDirectory() as tmp,zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    z.extractall(tmp)
    d=Path(tmp)/'roll-data'
    for f,m in files.items():assert sha(d/f)==m['sha256']
    if int(stage)>=25:
        if int(stage)>=26 and stage not in ('28','31','34','37','38','42','46','50'):
            subprocess.run(['node','ai/control/verify.mjs',d],check=True,stdout=subprocess.DEVNULL)
    elif int(stage)>=22:
        subprocess.run(['node','ai/relative/verify.mjs',d],check=True,stdout=subprocess.DEVNULL)
    elif int(stage)>=19:
        for flags in ([[]] if stage=='19' else [[],['--large']]):
            subprocess.run(['node','ai/listwise/verify.mjs',d,*flags],check=True,stdout=subprocess.DEVNULL)
    elif int(stage)>=15:
        subprocess.run(['node','ai/budget/verify.mjs',d],check=True,stdout=subprocess.DEVNULL)
    elif int(stage)>=10 and stage!="12":
        for flags in [[],['--large']]:
            subprocess.run(['node','ai/rollout/verify.mjs',d,*flags,*(['--early'] if int(stage)>=13 else [])],check=True,stdout=subprocess.DEVNULL)
    tag=sets[stage][-1]
    spec=manifest['splits'][tag]['specs'][0 if stage in ('25','28','31','34','37','38','42','46','50') else 1]
    subprocess.run(['node','--import','tsx','ai/squad/replay.mjs',d,tag,'17',spec],check=True,stdout=subprocess.DEVNULL)
    print('restored CRC and SHA256',len(files),sha(out),out.stat().st_size,tag,spec)
