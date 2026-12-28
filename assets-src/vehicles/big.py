# Vans, trucks, buses, trams: one tall shell per body, right and left sides cut independently (doors are on the right).
from cars import *
from fleet_cars import plate, bars_h, RECT, DEF as _D
I=lambda c,r=.8:(c,0,r,0,11)     # interior surface that is lit by the saloon lamps at night
RAILM=('#d8b23c',0,.35,0,11); STEELR=('#c4c7c9',0,.25,.7,0)

def flat(uv): return uv
def win_regs(ws,q,glass='glass',rub='black',rw=.022,r=.06,d=.008):
    o=[]; n=(3,1,0)[q]
    for w in ws:
        g=w[4] if len(w)>4 else glass; pl=np.array([(w[0],w[1]),(w[2],w[1]),(w[2],w[3]),(w[0],w[3])],float) if not hasattr(w[0],'__len__') else np.array(w,float)
        if q==0: o.append(Reg(rpoly(offset(pl,rw),r+.02,n),rub))
    for w in ws:
        g=w[4] if len(w)>4 and isinstance(w[4],str) else glass; pl=np.array([(w[0],w[1]),(w[2],w[1]),(w[2],w[3]),(w[0],w[3])],float) if not hasattr(w[0],'__len__') else np.array(w,float)
        o.append(Reg(rpoly(pl,r,n) if q<2 else pl,g if q==0 else 'glassop',d if q==0 else 0,wall=rub))
    return o

def big(p,q=0):
    L=p['L']; hl=L/2; Z=lambda u:u-hl; b=p['body']
    long=L>8
    kb=dict(ns=((int(L*1.6) if long else 11),max(6,int(L*.8)),3)[q],nf=(4,3,1)[q],nc=(5,3,1)[q],dy=(.27,.5,1.2)[q],elev=(3,2,1)[q],lidn=(3,2,1)[q])
    B=Shell(L,b['y0'],b['H'],b['W'],b['F'],b['R'],rcf=b.get('rcf',.2),rcr=b.get('rcr',.15),bowf=b.get('bowf',.05),bowr=b.get('bowr',.03),er=b.get('er',.12),crown=b.get('crown',.05),taper=pch(b['taper']) if 'taper' in b else None,extra=b.get('extra',()) if q<2 else (),spine=b.get('spine',.6),m=p.get('mat','paint'),flare=b.get('flare'),**kb)
    r=p.get('r',.35); C=Soup(); out={}
    ar=[]; liners=Soup()
    for u in p.get('arches',()):
        uu,R=(u if hasattr(u,'__len__') else (u,p['Ra'])); ps,a=arch(B,uu,p.get('ay',r),R,q,L,depth=p.get('adepth',.35),lip=p.get('lip',.012),lipw=p.get('lipw',.035),lipm=p.get('lipm')); ar.append(Reg(ps,delete=True)); liners.join(a)
    pdoors=[]   # passenger door leaves
    for sd in ('R','L'):
        A=liners.copy(); regs=[]
        for z in p.get('side',()) :   # (mat, poly[, 'R'|'L'])
            if len(z)>2 and z[2] not in (sd,None): continue
            pl=np.array([v[:2] for v in z[1]],float); regs.append(Reg(pl,z[0]))
        if q==0:
            for ln in p.get('lines'+sd,())+tuple(p.get('lines',())): regs.append(Reg(ribbon(ln,.010),'dark',.008))
        doors=p.get('doors'+sd,())
        for d in doors:    # dict(name,u0,u1,y0,y1,leaves,win=(mx,yb,yt),hinge)
            u0,u1,y0,y1=d['u0'],d['u1'],d['y0'],d['y1']; n=d.get('leaves',1)
            if q==0:
                regs.append(Reg(ribbon(rpoly([(u0,y0),(u1,y0),(u1,y1),(u0,y1)],d.get('r',.03),2),.016,True),'black',.010))
                if d.get('mat'): regs.append(Reg(rect(u0,y0,u1,y1,d.get('r',.03),2),d['mat']))
            for k in range(n):
                a,c=u0+(u1-u0)*k/n,u0+(u1-u0)*(k+1)/n
                if q==0:
                    regs.append(Reg(rect(a+.004,y0+.004,c-.004,y1-.004),tag=f"{d['name']}{'ab'[k]}_{sd}" if n<=2 else f"{d['name']}{k}_{sd}"))
                    if k>0: regs.append(Reg(ribbon([(a,y0),(a,y1)],.022),'rubber',0))
                if d.get('win'):
                    mx,yb,yt=d['win']; pn=d.get('panes',1); wd=(c-a-2*mx)
                    for j in range(pn):
                        a2=a+mx+(wd+.03)*j/pn; c2=a+mx+(wd+.03)*(j+1)/pn-.03
                        regs+=win_regs([(a2,yb,c2,yt)],q,r=d.get('wr',.05),glass=d.get('glass','glass'))
        regs+=win_regs(p.get('win'+sd,p.get('win',())),q,glass=p.get('glass','glass'),r=p.get('wr',.06))
        regs+=ar
        S=cut(B.base.copy(),'side',regs,L,sel=lambda s:s.P[:,:,0].mean(1)>p.get('sidex',.35),th=p.get('sideth',.30))
        for end in ('front','rear'):
            rg=[]; n=(4,1,0)[q]
            for z in p.get(end,()):
                if q>0 and (z.get('lod0') or 'line' in z): continue
                if 'line' in z: rg.append(Reg(ribbon(z['line'],z.get('w',.012)),z.get('mat','dark'),z.get('d',.008))); continue
                pl=np.array([v[:2] for v in z['poly']],float)
                m=z['mat']; 
                if is_glass(m) and q>0: m='glassop'
                if z.get('rub') and q==0: rg.append(Reg(rpoly(offset(pl,z['rub']),z.get('r',.05)+.02,n),'black'))
                rg.append(Reg(rpoly(pl,z.get('r',.02),n) if q<2 else pl,m,z.get('d',0) if q<2 else 0,wall=z.get('wall','black'),uv=z.get('uv')))
            if rg: S=cut(S,end,rg,L,th=p.get('endth',.10),sel=(lambda s:s.P[:,:,2].mean(1)<Z(p.get('fmid',L*.4))) if end=='front' else (lambda s:s.P[:,:,2].mean(1)>Z(p.get('rmid',L*.6))))
        if p.get('topregs') : S=cut(S,'top',[Reg(np.array(z[1],float),z[0]) if z[0] else Reg(np.array(z[1],float),delete=True) for z in p['topregs']],L,sel=lambda s:s.P[:,:,1].mean(1)>1.6,th=.2)
        A.join(S)
        if q==0 and p.get('interior'):
            it=p['interior']; k=lambda c:(c[:,2]>Z(it.get('u0',.3)))&(c[:,2]<Z(it.get('u1',L)))
            holes=[Reg(z.polys,delete=True) for z in regs if z.delete or (z.mat and is_glass(z.mat))]+[Reg(z.polys,tag=z.tag) for z in regs if z.tag]+[Reg(np.array([(-1,-2),(L+1,-2),(L+1,it.get('fy',.8)-.04),(-1,it.get('fy',.8)-.04)],float),delete=True)]
            I_=cut(B.base.copy(),'side',holes,L,sel=lambda s:s.P[:,:,0].mean(1)>p.get('sidex',.35),th=p.get('sideth',.30))
            for end in ('front','rear'):
                gl=[Reg(rpoly(np.array([v[:2] for v in z['poly']],float),z.get('r',.02),2),delete=True) for z in p.get(end,()) if 'poly' in z and is_glass(z['mat'])]
                if gl: I_=cut(I_,end,gl,L,th=p.get('endth',.10),sel=(lambda s:s.P[:,:,2].mean(1)<Z(p.get('fmid',L*.4))) if end=='front' else (lambda s:s.P[:,:,2].mean(1)>Z(p.get('rmid',L*.6))))
            lo,hi=mid(it.get('low',I('#b9b2a0'))),mid(it.get('high',I('#d9d4c4'))); I_=split_y(I_,it.get('split',1.4)); A.join(lining(I_,it.get('t',.045),lambda c:np.where(c[:,1]<it.get('split',1.4),lo,hi),sel=lambda c:(c[:,2]<Z(it.get('u1',L)))&(c[:,1]>it.get('fy',.8)-.06)))
        if p.get('extraside'): p['extraside'](p,q,A,B,sd)
        if q<2: A=fix_t(A)
        out[sd]=A if sd=='R' else A.mirror()
        for i in range(len(out[sd].T)):
            pass
    A=out['R'].join(out['L'])
    if p.get('extra'): p['extra'](p,q,A,C,B)
    A.join(C); parts=[]
    pos=p['wheels']; wm=[]
    WS={}
    for w in pos: # (x,u,part,r,width,style,steer)
        WS.setdefault(w[2],(w[3],w[4],w[5])); wm.append(dict(x=w[0],y=w[3],z=Z(w[1]),r=w[3],steer=bool(w[6]),part=w[2]))
    for nm,(rr,ww,st) in WS.items():
        W0=wheel(rr,ww,st,q)
        if nm.endswith('D'): # twin rear wheel: dished, second tyre inside
            W0.join(wheel(rr,ww,'black',max(1,q)).xf(t=(-ww*1.25,0,0)))
        if q==2:
            for w,c in zip(pos,wm):
                if w[2]==nm: A.join((W0 if c['x']>0 else W0.xf(roty(math.pi))).xf(t=(c['x'],c['y'],c['z'])))
        else: parts.append((nm,q,W0,(0,0,0)))
    dm=[]
    if q==0:
        tags=sorted(set(t for t in A.T if t and t!='noao'))
        for t in tags:
            k=A.T==t; D=A.sub(k); A=A.sub(~k); base,sd=t.rsplit('_',1); sg=1 if sd=='R' else -1
            P=D.P.reshape(-1,3); z0,z1=P[:,2].min(),P[:,2].max(); x=np.abs(P[:,0]).max()
            kind='a' if base[-1]=='a' else 'b' if base[-1]=='b' else 'a'
            an=(sg*(x-.03),0,(z0 if kind=='a' else z1)); 
            nm=('door'+sd) if base.startswith('cab') else f"p{base}_{sd}"
            if base.startswith('cab'): an=(sg*(x-.03),0,z0)
            parts.append((nm,0,D.xf(t=(-an[0],0,-an[2])),an))
        if p.get('steer'):
            s=p['steer']; tl=math.radians(s[4]); parts.append(('steer',0,steering(s[3],'black',s[5] if len(s)>5 else 2).xf(rotx(-tl)).join(tube([(0,0,0),(0,-.45*math.cos(math.pi/2-tl)-.1,-.25)],.02,'black',6)),(s[0],s[1],Z(s[2]))))
        for nm,s,an in p.get('parts0',lambda q:())(q): parts.append((nm,0,s,an))
    if q==1:
        for nm,s,an in p.get('parts0',lambda q:())(q): parts.append((nm,1,s,an))
    if q==2:
        for nm,s,an in p.get('parts0',lambda q:())(q): A.join(s.xf(t=an))
    parts.insert(0,('body',q,A,(0,0,0)))
    H=max(v for _,v in b['H'])+b.get('crown',.05); W=2*max(w for _,w in b['W'])
    drv=p['driver']; seats=[dict(role='driver',x=drv[0],y=drv[1],z=Z(drv[2]),yaw=0)]+[dict(role=s[4] if len(s)>4 else 'passenger',x=s[0],y=s[1],z=Z(s[2]),yaw=s[3] if len(s)>3 else 0) for s in p.get('seats',())]
    ds=[]
    for sd in ('L','R'):
        for d in p.get('doors'+sd,()): ds.append(dict(name=d['name'],side=sd,x=(1 if sd=='R' else -1)*(W/2+.45),y=0,z=Z((d['u0']+d['u1'])/2),pass_=not d['name'].startswith('cab')))
    meta=dict(length=L,width=round(W,3),height=round(p.get('height',H),3),wheels=wm,seats=seats,doors=ds,steerTilt=p['steer'][4] if p.get('steer') else 30,eye=[drv[0],drv[1]+.68,Z(drv[2])-.05],
      head=[[p['headl'][0],p['headl'][1],Z(p['headl'][2] if len(p['headl'])>2 else .0)]],tail=[[p['taill'][0],p['taill'][1],Z(L)]],belt=1.4,roofY=round(H,3),roofZ=0,floor=p.get('interior',{}).get('fy',.5),**p.get('meta',{}))
    return parts,meta

def bucket(c,m,w=.44,back=.55,q=0,yaw=0,leg=True,rail=True,floor=0):
    """tram / bus seat: padded cushion and back on a pedestal. c = hip point"""
    s=Soup(); 
    s.join(bbox((0,-.045,-.10),(w,.09,.46),m,.035)); R=rotx(math.radians(12)); s.join(bbox(np.array((0,0,.13))+R@np.array((0,back/2,0)),(w,back,.075),m,.035,R))
    s.join(bbox(np.array((0,0,.13))+R@np.array((0,back/2,.045)),(w*.98,back*.98,.02),I('#8d8a80'),.006,R))
    if leg: s.join(bbox((0,(floor-c[1]-.09)/2-.0,-.04),(.06,abs(c[1]-floor)-.09,.24),I('#6d6f70',.5),.008,skip='TB'))
    if rail: p0=np.array((0,0,.13))+R@np.array((0,back,0)); s.join(tube([p0+[-w*.42,-.05,0],p0+[-w*.42,.045,.0],p0+[w*.42,.045,.0],p0+[w*.42,-.05,0]],.013,STEELR,6,caps=False))
    return s.xf(roty(math.radians(-yaw)),c)

def strap_rails(L,x,y,u0,u1,m=RAILM,posts=(),floor=.9,half=False):
    s=Soup(); hl=L/2
    for sg in (-1,1):
        s.join(tube([(sg*x,y,u-hl) for u in np.linspace(u0,u1,8)],.016,m,6))
    for sg,u in posts: s.join(tube([(sg*x,floor,u-hl),(sg*x,y+.25,u-hl)],.017,m,6,caps=False))
    return s
