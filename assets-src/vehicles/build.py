# blender -b -P assets-src/vehicles/build.py -- <id,id,...|all>      -> data/work/vehicles/models/<id>.{bin,json}
import sys, os, time, importlib, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
DEF={}
for m in ('fleet_cars','fleet_big','fleet_misc'):
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)),m+'.py')): DEF.update(importlib.import_module(m).DEF)
ids=sys.argv[sys.argv.index('--')+1].split(',')
if ids==['all']: ids=list(DEF)
if ids==['list']: print('IDS',' '.join(DEF)); ids=[]
OUT=os.path.join(os.getcwd(),'data/work/vehicles/models')
BASE=kit.REDUCE[0]
for v in ids:
    try:
        t=time.time(); parts=[]; meta=None
        for q in (0,1,2):
            ps,m=DEF[v](q); parts+=ps; meta=meta or m
        kit.perches(parts,meta)
        k={'estate':1.75,'saloon':1.42,'hybrid_police':1.12,'minibus':1.75}.get(v,1); kit.REDUCE[0]=tuple(a*k for a in BASE)   # heavier simplification where the shape needs more triangles
        res=kit.finalize(parts,meta['length']); kit.write(v,res,meta,OUT); print(f'  {v} {time.time()-t:.1f}s',flush=True)
    except Exception: print('FAILED',v); traceback.print_exc()
