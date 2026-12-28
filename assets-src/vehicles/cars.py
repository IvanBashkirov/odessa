# Passenger cars: one parametric builder, many archetypes. u = metres from the front end.
from kit import *

def spoke(rr, h, a, w0, w1, t, m, x0, x1):
    """tapered spoke: wide face w0 at the hub, w1 at the lip, sides falling back t; x0/x1 = face height at hub and lip"""
    r0,r1=rr*.20,rr*.965; f=.72
    A=[(x0,r0,w0/2*f),(x1,r1,w1/2*f),(x1-t,r1,w1/2),(x0-t,r0,w0/2)]
    s=Soup(); Ps=[];Ns=[]
    def q(a_,b_,c_,d_):
        P=np.array([a_,b_,c_,d_],float); n=np.cross(P[1]-P[0],P[2]-P[0]); n/=np.linalg.norm(n)
        if n[0]<0: P=P[::-1]; n=-n
        Ps.extend([[P[0],P[1],P[2]],[P[0],P[2],P[3]]]); Ns.extend([[n]*3]*2)
    m_=lambda v:(v[0],v[1],-v[2])
    q(A[0],A[1],m_(A[1]),m_(A[0])); q(A[0],A[1],A[2],A[3]); q(m_(A[0]),m_(A[1]),m_(A[2]),m_(A[3]))
    s.add(np.array(Ps),np.array(Ns),m); return s.xf(rotx(a))

def sectors(r0, r1, x, n, duty, m, seg=2):
    """n flat ring sectors facing +x (slots of a wheel at a distance)"""
    P=[]
    for i in range(n):
        A=np.linspace(-.5,.5,seg)*duty*2*math.pi/n+2*math.pi*i/n
        for a,b in zip(A[:-1],A[1:]):
            q=[(x,r*math.cos(t),r*math.sin(t)) for r,t in ((r0,a),(r1,a),(r1,b),(r0,b))]; P+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]
    P=np.array(P); g=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); f=g[:,0]<0; P[f]=P[f][:,::-1]
    s=Soup(); s.add(P,np.tile(np.array([1.,0,0]),(len(P),3,1)),m); return s

def wheel(r, w, style='steel', q=0, hub='#d8d9da'):
    """wheel centred at the origin, axis x, outer face toward +x"""
    alloy=style in ('alloy','alloy5')
    s = Soup(); seg = (18, 12, 8)[q]; rr = r * (.62 if style in ('steel','cap','moped') else .72 if alloy else .66); h = w/2
    rim = 'alu' if alloy else 'darksteel' if style=='black' else ('#c9c7bf',0,.6,0,0) if style=='truck' else ('#b4b6b6',0,.5,.35,0)
    if q == 0:
        # tyre: bead, bulging sidewall with a raised rib, shoulder, tread
        s.join(lathe([(rr, h*.78), (rr+.010, h*.90), (rr+(r-rr)*.42, h*1.0), (rr+(r-rr)*.50, h*.985), (r-.007, h*.90)][::-1], 'tyrewall', seg, sharp=1.2))
        s.join(lathe([(r-.007, h*.90), (r, h*.72), (r, -h*.66), (r-.025, -h*.95)][::-1], 'tyre', seg, sharp=.45))
        # rim lip and barrel
        s.join(lathe([(rr+.004, h*.80), (rr-.004, h*.90), (rr-.016, h*.66)], rim, seg, sharp=.9))
        def bolts(n,rad,x,m='chrome',b=.0085):
            for i in range(n): a=2*math.pi*(i+.5)/n; s.join(lathe([(b,.0),(b*.8,.011),(0,.011)],m,5,c=(x,math.cos(a)*rad,math.sin(a)*rad)))
        if alloy:
            n = 5 if style=='alloy5' else 10
            s.join(lathe([(rr-.016, h*.66), (rr-.030, -h*.45)], 'rimshade', seg))
            s.join(disc(rr*.97, 'dark', (-h*.42,0,0), seg=seg)); s.join(lathe([(rr*.74, -h*.36), (rr*.74, -h*.22), (rr*.42, -h*.22)], ('#6f6d6a',0,.45,.6,0), 14))
            for i in range(n): s.join(spoke(rr, h, 2*math.pi*i/n, rr*(.34 if n==5 else .15), rr*(.46 if n==5 else .17), .030, rim, h*.56, h*.80))
            s.join(lathe([(rr*.33, h*.30), (rr*.31, h*.57), (rr*.15, h*.55), (rr*.14, h*.66), (0, h*.67)], rim, 10, sharp=.6)); bolts(5, rr*.235, h*.56, 'darksteel', .008)
        elif style == 'truck':
            s.join(lathe([(rr*.98, h*.66), (rr*.92, h*.1), (rr*.80, h*.05), (rr*.62, h*.5), (rr*.36, h*.56), (rr*.34, h*.95), (rr*.2, h*1.02), (0, h*1.02)], rim, 20, sharp=.7))
            bolts(8, rr*.5, h*.54, 'darksteel', .016)
        elif style == 'cap':  # full plastic hub cap: domed, seven bevelled slots, stepped centre
            cp=('#a9acae',0,.5,.15,0)
            s.join(lathe([(rr*.985, h*.76), (rr*.93, h*.90), (rr*.84, h*.93), (rr*.44, h*.99), (rr*.34, h*.99), (rr*.30, h*.90), (rr*.17, h*.90), (rr*.15, h*.97), (0, h*.98)], cp, 16, sharp=.35))
            s.join(sectors(rr*.52, rr*.84, h*.992, 7, .42, 'dark', 3)); bolts(5, rr*.235, h*.90, 'rimdk', .007)
        else:  # pressed steel wheel: well, dish with vent holes, bolt circle, chrome centre cap
            s.join(lathe([(rr-.016, h*.66), (rr*.88, h*.12), (rr*.80, h*.10), (rr*.70, h*.40), (rr*.56, h*.52), (rr*.46, h*.36), (rr*.30, h*.34)], rim, seg, sharp=.4))
            for i in range(10):
                a=2*math.pi*i/10; s.join(lathe([(rr*.070,-.002),(rr*.066,.004),(0,.004)],'dark',7,c=(h*.44,0,0)).xf(t=(0,rr*.665,0)).xf(rotx(a)))
            s.join(lathe([(rr*.31, h*.33), (rr*.30, h*.62), (rr*.24, h*.76), (rr*.10, h*.82), (0, h*.83)], 'chrome' if style!='black' else 'black', 16, sharp=.9)); bolts(4 if rr<.2 else 5, rr*.395, h*.35, 'steel', .009)
    elif q==2:
        s.join(lathe([(r,-h*.6),(r,h*.9)],'tyre',seg)); s.join(lathe([(r,h*.9),(rr,h*.9)],'tyrewall',seg)); s.join(disc(rr,'rimdk' if style!='black' else 'darksteel',(h*.72,0,0),seg=seg))
    else:
        s.join(lathe([(rr, h*.80), (r-.012, h*.92), (r, h*.6), (r, -h*.8)][::-1], 'tyrewall', seg, sharp=1.5))
        lt='rimlt' if style!='black' else 'darksteel'
        s.join(lathe([(rr+.002, h*.86), (rr*.88, h*.84)], lt, seg)); s.join(lathe([(rr*.88, h*.84), (rr*.80, h*.30)], 'rimshade', seg))
        if alloy:
            n=5 if style=='alloy5' else 8; s.join(disc(rr*.86,'dark',(h*.30,0,0),seg=8)); s.join(sectors(0, rr*.9, h*.72, n, .30 if n==5 else .34, lt, 2)); s.join(disc(rr*.26,lt,(h*.74,0,0),seg=6))
        else:
            s.join(lathe([(rr*.84, h*.32), (rr*.62, h*.56), (rr*.42, h*.5), (rr*.30, h*.76), (0, h*.80)], lt if style=='cap' else 'rimdk', 10, sharp=.5)); s.join(sectors(rr*.56, rr*.78, h*.60, 6, .38, 'dark', 2))
    return s

def seat(c, w=.5, m='seat', back=.62, tilt=14, head=True, cushion_y=.0, m2=None):
    """c = hip point on top of the cushion (x,y,z)"""
    x,y,z=c; s=Soup(); m2=m2 or m
    s.join(bbox((x,y-.07,z-.12),(w,.16,.52),m,.05,rotx(math.radians(4))))
    s.join(bbox((x,y-.055,z-.12),(w*.6,.15,.44),m2,.05,rotx(math.radians(4))))
    R=rotx(math.radians(tilt)); o=np.array((x,y-.02,z+.14))
    s.join(bbox(o+R@np.array((0,back/2,0)),(w*.95,back,.12),m,.05,R)); s.join(bbox(o+R@np.array((0,back/2,-.018)),(w*.55,back*.82,.12),m2,.045,R))
    if head: s.join(bbox(o+R@np.array((0,back+.11,-.0)),(w*.5,.16,.09),m,.04,R)); s.join(bbox(o+R@np.array((0,back+.02,0)),(w*.2,.08,.03),'black',.005,R,skip='TB'))
    return s

def steering(r=.19, m='black', spokes=2, thin=False):
    """wheel in the local XY plane facing +z (toward the driver), centre at the origin"""
    s=Soup(); p=[(r*math.cos(a),r*math.sin(a),0) for a in np.linspace(0,2*math.pi,21)[:-1]]
    s.join(tube(p,.011 if thin else .015,m,6,closed=True))
    s.join(lathe([(.055,-.03),(.055,-.005),(.035,.005),(0,.006)],m,12,'z'))
    for a in ({2:(0,math.pi),3:(0,math.pi,-math.pi/2),4:(.35,math.pi-.35,-.8,math.pi+.8)}[spokes]):
        s.join(bbox((r*.55*math.cos(a),r*.55*math.sin(a),-.012),(r*.95,.028,.012),m,.004,rotz(a)))
    return s

def dashboard(w, y, zf, zb, m='dash', style='old'):
    """dash spanning x ±w, top at y, from the windscreen base zf to its rear face zb"""
    s=Soup()
    pr=[(zf,y-.10),(zf,y-.03),(zf+.08,y),(zb-.05,y+.005),(zb,y-.03),(zb+.005,y-.12),(zb-.05,y-.17),(zb-.07,y-.32),(zf,y-.36)]
    s.join(extrude(pr,-w,w,m,'x',smooth=.9))
    hx=-w*.5
    s.join(extrude([(zb-.22,y),(zb-.20,y+.055),(zb-.03,y+.07),(zb+.015,y+.055),(zb+.0,y-.02)],hx-.20,hx+.20,m,'x',smooth=.9))
    for dx,r in ((-.085,.052),(.05,.052),(.135,.028)):
        s.join(disc(r,'gauge',(hx+dx,y+.0,zb+.016),'z',1,14))
        s.join(disc(r*.86,'dark',(hx+dx,y+.0,zb+.0175),'z',1,14)); s.join(bbox((hx+dx+r*.2,y+r*.2,zb+.019),(r*.9,.004,.002),('#c8412a',0,.5,0,7),0,rotz(.7)))
    s.join(bbox((0.02,y-.075,zb+.008),(.19,.055,.02),'black',.005)); s.join(bbox((0.02,y-.14,zb-.002),(.19,.05,.02),'plastic',.005))
    for dx in (-.09,0,.09): s.join(lathe([(.014,0),(.013,.018),(0,.018)],'chrome' if style=='old' else 'greyplastic',8,'z',(0.02+dx*.8,y-.14,zb+.006)))
    s.join(bbox((w*.52,y-.09,zb-.0),(w*.62,.14,.02),m,.008)); s.join(bbox((w*.52,y-.045,zb+.013),(.07,.014,.012),'chrome' if style=='old' else 'plastic',.004))
    for dx in (-w*.93,w*.93,-.13,.17): s.join(bbox((dx,y-.035,zb+.006),(.085,.04,.012),'black',.004))
    return s

def mirror(p, q=0, m='black', w=.17, h=.105, stalk=True):
    """door mirror at surface point p on the right side"""
    s=Soup(); x,y,z=p
    if stalk: s.join(bbox((x+.035,y+.01,z),(.09,.03,.05),m,.01))
    c=(x+.06+w/2,y+.05,z+.01)
    s.join(bbox(c,(w,h,.075),m,.03 if q==0 else 0)); 
    if q==0: s.join(quad((c[0]-w*.44,c[1]-h*.40,c[2]+.0385),(c[0]+w*.44,c[1]-h*.40,c[2]+.0385),(c[0]+w*.44,c[1]+h*.4,c[2]+.0385),(c[0]-w*.44,c[1]+h*.4,c[2]+.0385),'mirrorglass',(0,0,1)))
    return s

def patch(B, view, poly, mat, off=.004, uv=None, sel=None, L=None, th=.1, uflip=False, r=0):
    """copy of the smooth base surface inside `poly`, lifted by off: lens covers, cladding, decals, stripes"""
    c=B.base.copy(); c.T[:]=''; pl=rpoly(poly,r,3) if r else np.array([v[:2] for v in poly],float)
    c=cut(c,view,[Reg(pl,mat,tag='@',uv=uv,uflip=uflip)],B.L,th=th,sel=sel); o=c.sub(c.T=='@'); o.T[:]=''; o.P=o.P+o.N*off; return o

def rlamp(B, x, y, r, q=0, end='front', bez='chrome', lens='headlens', refl='reflector', out=.02, bucket=0):
    """round lamp standing slightly proud of the face; built facing forward"""
    p,n=(B.front if end=='front' else B.rear)(x,y); z=p[2]; sg=-1 if end=='front' else 1; seg=(24,12,6)[q]
    s=Soup()
    if bucket: s.join(lathe([(r+.045,-bucket),(r+.032,-bucket*.4),(r+.017,out-.008)],'paint',seg,'z',sharp=3))
    if q==0:
        s.join(lathe([(r+.018,-.05),(r+.018,out-.004),(r+.010,out+.004),(r,out)],bez,seg,'z',sharp=1))
        s.join(orient(lathe([(r,out),(r*.9,out-.012),(r*.5,-.035),(0,-.045)],refl,seg,'z',sharp=2),(0,0,1)))
        s.join(lathe([(r,out-.002),(r*.72,out+.014),(r*.35,out+.022),(0,out+.024)],'lens' if refl=='reflector' else lens,seg,'z',sharp=3))
        if refl=='reflector': s.join(lathe([(.016,-.03),(.016,.0),(0,.004)],lens,8,'z'))
    else: s.join(lathe([(r+.012,-.03),(r+.012,out),(r,out)],bez,seg,'z')); s.join(disc(r,lens,(0,0,out),'z',1,seg))
    if sg<0: s=s.xf(np.diag([1,1,-1.]))
    return s.xf(t=(x,y,z+0))

def bumper(B, y, h, t, m='chrome', out=.05, u0=-9, u1=9, q=0, rubber=False, ends=True):
    P,N=B.ring(y,u0,u1); P=P[P[:,0]>=0]; 
    b=min(.018,h*.3); pr=[(0,-h/2),(t-b,-h/2),(t,-h/2+b),(t,h/2-b),(t-b,h/2),(0,h/2)] if q==0 else [(0,-h/2),(t,-h/2),(t,h/2),(0,h/2)]
    s=sweep(P+N*out,pr,m=m,side=N)
    if rubber and q==0: s.join(sweep(P+N*(out+t-.004),[(0,-h*.2),(.012,-h*.16),(.012,h*.16),(0,h*.2)],m='rubber',side=N))
    return s

def handle(p, n, m='chrome', q=0, w=.14):
    x,y,z=p; s=Soup(); s.join(bbox((x+.016,y,z),(.014,.022,w),m,.006)); s.join(bbox((x+.002,y,z),(.010,.034,w*.72),'black',0)); return s.tag('noao')

def wiper(B, x, u, l=.42, a=.25):
    """simple blade lying on the windscreen base; B.front gives the glass"""
    s=Soup(); pts=[]
    for t in (0,.5,1):
        xx=x+(t-.1)*l*math.cos(a); yy=u+.02+t*l*math.sin(a); p,n=B.front(abs(xx),yy); p=p.copy(); p[0]=xx; n=np.array(n); n[0]*=np.sign(xx) or 1; pts.append(p+n*.014)
    s.join(tube(pts,.006,'black',4)); return s

def tubesurf(B, pts, view, r, m, off=0, seg=6):
    f={'side':B.side,'front':B.front,'rear':B.rear}[view]; P=[]
    for a,b in pts: p,n=f(a,b); P.append(p+n*off)
    return tube(P,r,m,seg)

def undercar(L,W,uf,ur,r,y=.2,q=0,x0=.1,track=None):
    s=Soup(); s.join(bbox((0,y+.03,0),(W*1.72,.05,L-.35),'under',0,skip='T' if q==0 else 'TLRFK'))
    if q==0:
        for u in (uf,ur): s.join(tube([(-W*.8,r,u-L/2),(W*.8,r,u-L/2)],.035,'under',6))
        s.join(tube([(.25,y+.0,uf-L/2+.4),(.25,y-.02,ur-L/2-.4),(.42,y+.02,L/2-.35),(.42,y+.03,L/2-.03)],.024,'darksteel',6)); s.join(bbox((.42,y+.01,L/2-.45),(.2,.12,.42),'darksteel',.04))
    return s

def arch(B, u, y, R, q, L, depth=.27, lip=None, lipw=.035, flat=1.0, lipm=None, ybot=-1):
    """wheel-arch: returns (polygon for cutout, liner+lip geometry)."""
    n=(16,8,4)[q]; a0=math.asin(max(-1,min(1,(B_y0(B)-y)/R)))
    A=np.linspace(math.pi-a0,a0,n+1); pts=[(u-R*math.cos(math.pi-a) if 0 else u+R*math.cos(a), y+R*flat*math.sin(a)) for a in A]
    poly=[(pts[0][0],-.5)]+pts+[(pts[-1][0],-.5)]
    s=Soup(); Ps=[];Ns=[];rim=[]
    for a in pts:
        p,nn=B.side(a[0],max(a[1],B_y0(B)+.01)); rim.append((p[0],a[1],a[0]-L/2))
    rim=np.array(rim); c=np.array([0,y,u-L/2])
    for i in range(len(rim)-1):
        a,b=rim[i],rim[i+1]; a2=a-[depth,0,0]; b2=b-[depth,0,0]; na=c-a; na[0]=0; nb=c-b; nb[0]=0
        Ps+=[[a,b,b2],[a,b2,a2]]; Ns+=[[na,nb,nb],[na,nb,na]]
        if q<2: Ps+=[[a2,b2,[a2[0],y,u-L/2]]]; Ns+=[[(1,0,0)]*3]
    s.add(Ps,Ns,'under')
    if lip and q<2:
        t=np.gradient(rim,axis=0); sd=np.array([[1,0,0]]*len(rim)); o=np.array([[0,r[1]-y,r[2]-(u-L/2)] for r in rim]); o/=np.linalg.norm(o,axis=1,keepdims=True)
        G=[]; 
        for (dx,dr) in ((-.02,-.0),(lip,-.002),(lip,lipw*.5),(-.012,lipw)): G.append(rim+sd*dx+o*dr)
        s.join(orient(grid_soup(np.array(G),lipm or 'paint'),(0,y,u-L/2)).tag('noao'))
    return np.array(poly), s
def B_y0(B): return B.levels[0]

LAMPS=('tail','brake','ind','reverse','reflred')
def car(p, q=0):
    L=p['L']; hl=L/2; g=p['get']=p.get; Z=lambda u:u-hl
    kb=dict(ns=(12,8,3)[q],nf=(3,2,1)[q],nc=(4,2,1)[q],dy=(.19,.3,.9)[q],elev=(2,1,1)[q],lidn=(2,1,1)[q])
    b=p['body']; B=Shell(L,b['y0'],b['H'],b['W'],b['F'],b['R'],rcf=b.get('rcf',.12),rcr=b.get('rcr',.1),bowf=b.get('bowf',.05),bowr=b.get('bowr',.03),er=b.get('er',.05),crown=b.get('crown',.03),taper=pch(b['taper']) if 'taper' in b else None,flare=b.get('flare'),extra=b.get('extra',()) if q==0 else (),**kb)
    r=p['r']; tw=p.get('tw',.17); uf,ur=p['uf'],p['ur']; trk=p['track']/2
    gh=p['gh']; ky=dict(kb); ky['dy']=(.24,.6,.9)[q]; ky['ns']=(8,6,2)[q]
    G=Shell(L,gh['y0'],gh['H'],gh['W'],gh['F'],gh['R'],rcf=gh.get('rcf',.10),rcr=gh.get('rcr',.10),bowf=gh.get('bowf',.10),bowr=gh.get('bowr',.05),er=gh.get('er',.08),crown=gh.get('crown',.035),taper=pch(gh['taper']) if 'taper' in gh else None,spine=.35,m=p.get('roofmat','paint') if q==0 else 'paint',**ky)
    fW,fF,fR=lin(gh['W']),lin(gh['F']),lin(gh['R']); nr=(3,1,0)[q]; glass=p.get('glass','glass') if q==0 else 'glassop'
    A=Soup(); C=Soup()   # A = half geometry (mirrored), C = centred / asymmetric
    # ── wheel arches
    ps1,a1=arch(B,uf,p.get('ay',r),p['Ra'],q,L,lip=p.get('lip',.008),lipw=p.get('lipw',.03),lipm=p.get('lipm')); ps2,a2=arch(B,ur,p.get('ay',r),p.get('Rr',p['Ra']),q,L,lip=p.get('lip',.008),lipw=p.get('lipw',.03),lipm=p.get('lipm'))
    A.join(a1).join(a2)
    side=[Reg(np.asarray(z[1]),z[0]) for z in p.get('sidemats',())]
    gs=[]; doors=p['doors']
    for nm,poly in doors:
        rp=rpoly(poly,.045,nr or 1) if q<2 else np.array([v[:2] for v in poly])
        if q==0: side.append(Reg(ribbon(rp,.009,True),'dark',.012)); 
        gs.append((nm,rp)); 
        if q==0: side.append(Reg(offset(rp,-.0045),tag=nm+'_R'))
    if q==0:
        for ln in p.get('lines',()): side.append(Reg(ribbon(ln,.008),'dark',.010))
    side+=[Reg(ps1,delete=True),Reg(ps2,delete=True)]
    S=B.soup
    # bonnet / boot shut lines, cabin opening
    top=[]
    if q==0:
        for ln in p.get('toplines',()): top.append(Reg(ribbon(ln,.009),'dark',.012))
    yb=gh['y0']; ins=.035
    w0=float(fW(yb+.03))-ins; f0=float(fF(yb+.03)); r0=float(fR(yb+.03))-ins
    if q==0: top.append(Reg(np.array([(-.2,f0+ins),(w0*.7,f0+ins+.03),(w0,f0+ins+.16),(w0,r0-.12),(w0*.8,r0),(-.2,r0)]),delete=True))
    if 'bed' in p: x0_,x1_,bw_=p['bed']; top.append(Reg(np.array([(-.2,x0_),(bw_,x0_),(bw_,x1_),(-.2,x1_)]),delete=True))
    if top: S=cut(S,'top',top,L,sel=lambda s:s.P[:,:,1].mean(1)>b['y0']+.25)
    S=cut(S,'side',side,L,sel=lambda s:s.P[:,:,0].mean(1)>.3,th=.2)
    # ── front / rear faces
    if p.get('front'):
        rg=[]
        for z in p['front']:
            if q>0 and (z.get('lod0') or 'line' in z): continue
            if 'line' in z: rg.append(Reg(ribbon(z['line'],z.get('w',.009),z.get('closed',False)),z.get('mat','dark'),z.get('d',.010))); continue
            pl=rpoly(z['poly'],z.get('r',.012),nr) if q<2 else np.array([v[:2] for v in z['poly']])
            rg.append(Reg(pl,z['mat'],z.get('d',0) if q<2 else 0,wall=z.get('wall','dark')))
        S=cut(S,'front',rg,L,th=p.get('frontth',.12),sel=lambda s:s.P[:,:,2].mean(1)<Z(uf*.9 if p.get('wrapf') is None else p['wrapf']))
    if p.get('rear'):
        rg=[]
        for z in p['rear']:
            if q>0 and (z.get('lod0') or 'line' in z): continue
            if 'line' in z: rg.append(Reg(ribbon(z['line'],z.get('w',.009),z.get('closed',False)),z.get('mat','dark'),z.get('d',.010))); continue
            pl=rpoly(z['poly'],z.get('r',.012),nr) if q<2 else np.array([v[:2] for v in z['poly']])
            lamp=z['mat'] in LAMPS and q==0
            if lamp: rg.append(Reg(offset(pl,.007),'gasket'))
            rg.append(Reg(pl,z['mat'],(-.009 if lamp else z.get('d',0)) if q<2 else 0,wall=('gasket' if lamp else z.get('wall','dark'))))
        S=cut(S,'rear',rg,L,th=.12,sel=lambda s:s.P[:,:,2].mean(1)>Z(L-.75))
    if p.get('sidelamps') and q<2: S=cut(S,'side',[Reg(rpoly(z[1],.01,nr),z[0],z[2] if len(z)>2 else 0) for z in p['sidelamps']],L)
    A.join(S)
    # ── greenhouse
    d=p['dlo']; yb_,yt=d['yb'],d['yt']
    dl=[(float(fF(yb_))+d['mf'],yb_),(float(fF(yt))+d['mf']+d.get('mft',0),yt),(float(fR(yt))-d['mr']-d.get('mrt',0),yt),(float(fR(yb_))-d['mr'],yb_+d.get('kick',0))]
    if 'poly' in d: dl=d['poly']
    wins=[]; cur=np.array([v[:2] for v in dl])
    for sp in d['splits']:
        ub,ut,w=sp[:3]; a=(ub-w/2,yb_); c=(ut-w/2,yt); a2=(ub+w/2,yb_); c2=(ut+w/2,yt)
        wins.append(clip_half(cur,a,c,True)); cur=clip_half(cur,a2,c2,False)
    wins.append(cur); wins=[w for w in wins if len(w)>2 and abs(area2(w))>.004]
    priv=p.get('privacy',99)
    rb=p.get('rubbermat','black'); rw=p.get('rubber',.016)
    sr=[]
    if d.get('blackpillar') : sr.append(Reg(rpoly(offset(np.array([v[:2] for v in dl]),rw),.03,nr),'gloss'))
    for w in wins:
        if q==0: sr.append(Reg(rpoly(offset(w,rw),.045,nr),rb,-.002 if p.get('rubberout') else 0))
    if q==0:
        for nm,rp in gs: sr.append(Reg(ribbon(rp,.008,True),'dark',.010)); sr.append(Reg(offset(rp,-.004),tag=nm+'_R'))
    for i,w in enumerate(wins):
        sr.append(Reg(rpoly(w,.03,nr) if q<2 else w,('privacy' if i>=priv and q==0 else glass),.006 if q==0 else 0,wall=rb))
    X=G.soup
    X=cut(X,'side',sr,L,sel=lambda s:s.P[:,:,0].mean(1)>.25,th=.45)
    def screen(sc,f):
        y0_,y1_,m0,m1=sc; pts=[(-.3,y0_),(float(fW(y0_))-m0,y0_),(float(fW(y1_))-m1,y1_),(-.3,y1_)]; return pts
    for end in ('front','rear'):
        sc=p.get('ws' if end=='front' else 'rw')
        if not sc: continue
        pl=screen(sc,None); rg=[]
        if q==0:
            rg.append(Reg(rpoly(offset(np.array(pl),rw),.06,nr),rb))
            if p.get('chromews'): rg.append(Reg(ribbon(rpoly(offset(np.array(pl),rw*.7),.06,nr),.008,True),'chrome',-.003))
        rg.append(Reg(rpoly(pl,.05,nr) if q<2 else np.array(pl),('privacy' if priv<9 and end=='rear' and q==0 else glass),.006 if q==0 else 0,wall=rb))
        X=cut(X,end,rg,L,th=.10,sel=(lambda s:s.P[:,:,2].mean(1)<Z(gh.get('mid',L*.5))) if end=='front' else (lambda s:s.P[:,:,2].mean(1)>Z(gh.get('mid',L*.5))))
    A.join(X)
    # ── attachments supplied by the archetype
    if p.get('extra'): p['extra'](p,q,A,C,B,G)
    C.join(undercar(L,float(lin(b['W'])(b['y0']+.05))/1.0*.95,uf,ur,r,b['y0'],q) if q<2 else bbox((0,b['y0']+.02,0),(b['W'][0][1]*1.8,.03,L*.9),'under',0,skip='TLRFK'))
    # ── interior
    if q==0:
        tags=[Reg(offset(rp,-.0045),tag=nm+'_R') for nm,rp in gs if nm.startswith('doorF')]
        gi=cut(G.soup.copy(),'side',[Reg(rpoly(w,.03,2),delete=True) for w in wins]+tags,L,sel=lambda s:s.P[:,:,0].mean(1)>.25,th=.45)
        for end in ('front','rear'):
            sc=p.get('ws' if end=='front' else 'rw')
            if sc: gi=cut(gi,end,[Reg(rpoly(screen(sc,None),.05,2),delete=True)],L,th=.10,sel=(lambda s:s.P[:,:,2].mean(1)<Z(gh.get('mid',L*.5))) if end=='front' else (lambda s:s.P[:,:,2].mean(1)>Z(gh.get('mid',L*.5))))
        A.join(lining(gi,.030,'headliner' if p.get('lightin',1) else 'headdarkl'))
        cu0,cu1=f0+.12,p['cabin'][1]
        bs=cut(B.soup.copy(),'top',[t for t in top if t.delete],L,sel=lambda s:s.P[:,:,1].mean(1)>b['y0']+.25); bs=cut(bs,'side',tags+[Reg(ps1,delete=True),Reg(ps2,delete=True)],L,sel=lambda s:s.P[:,:,0].mean(1)>.3,th=.2)
        A.join(lining(bs,.050,p.get('cardmat','trim'),sel=lambda c:(c[:,2]>Z(cu0))&(c[:,2]<Z(cu1))&(c[:,1]>.36)&(c[:,0]>.45)))
        fy=p['cabin'][0]; w=b['W'][1][1]-.05
        A.join(extrude([(Z(cu0),fy),(Z(cu1),fy),(Z(cu1),fy-.03),(Z(cu0),fy-.03)],0,w,'carpet','x',caps=False))
        A.join(quad((0,fy,Z(cu0)),(w,fy,Z(cu0)),(w,yb-.02,Z(f0+.02)),(0,yb-.02,Z(f0+.02)),'under',(0,0,1)))   # firewall
        A.join(quad((0,fy,Z(cu1)),(w,fy,Z(cu1)),(w,yb+.0,Z(cu1)),(0,yb+.0,Z(cu1)),p.get('cardmat','trim'),(0,0,-1)))
        if cu1<r0-.05: A.join(quad((0,yb-.01,Z(r0+.02)),(w,yb-.01,Z(r0+.02)),(w,yb-.01,Z(cu1)),(0,yb-.01,Z(cu1)),p.get('cardmat','trim'),(0,1,0)))
        dz=Z(p['dash'][0]); dy=p['dash'][1]; C.join(dashboard(w0-.0,dy,Z(f0+.02),dz,p.get('dashmat','dash'),p.get('dashstyle','old')))
        sm=p.get('seatmat','seat'); hx=p.get('seatx',.35)
        for sx in (-hx,hx): C.join(seat((sx,p['hip'][0],Z(p['hip'][1])),.5,sm,m2=p.get('seatmat2')))
        for row in p.get('bench',()):
            bw=w*p.get('benchk',1.82)
            C.join(bbox((0,row[0]-.08,Z(row[1])-.12),(bw,.18,.52),sm,.05)); R=rotx(math.radians(16)); C.join(bbox(np.array((0,row[0],Z(row[1])+.13))+R@np.array((0,.28,0)),(bw,.62,.14),sm,.05,R))
            for sx in (-hx,hx) if p.get('rhead',p.get('dashstyle')=='new') else (): C.join(bbox(np.array((sx,row[0]+.62,Z(row[1])+.32)),(.26,.13,.08),sm,.04))
        C.join(bbox((0,fy+.12,Z(p['hip'][1])-.12),(.16,.24,.75),p.get('dashmat','dash'),.03)); C.join(tube([(0,fy+.2,Z(p['hip'][1])-.42),(0,fy+.40,Z(p['hip'][1])-.36)],.008,'chrome',6)); C.join(lathe([(.0,-.026),(.022,-.014),(.024,.008),(0,.026)],'black',8,'y',(0,fy+.42,Z(p['hip'][1])-.355)))
        C.join(bbox((0,float(gh['H'][0][1])-.14 if not callable(gh['H']) else 1.2,Z(float(fF(yt))+.10)),(.2,.055,.03),'black',.01))
        A.join(bbox((w-.075,p['hip'][0]+.16,Z(p['hip'][1])-.15),(.05,.05,.5),p.get('cardmat','trim'),.02))   # armrest
    # ── assemble
    A=fix_t(A) if q<2 else A
    A=A.sym().join(C)
    parts=[]; wh=[]
    wx=trk
    W0=wheel(r,tw,p.get('wheel','steel'),q)
    pos=[(wx,r,Z(uf)),(-wx,r,Z(uf)),(wx,r,Z(ur)),(-wx,r,Z(ur))]
    if q==2:
        for i,c in enumerate(pos): A.join((W0 if i%2==0 else W0.xf(roty(math.pi))).xf(t=c))
        parts.append(('body',2,A,(0,0,0)))
    else:
        if q==0:
            for nm,poly in doors:
                for sd,sg in (('R',1),('L',-1)):
                    t=nm+'_'+sd; k=A.T==t
                    if not k.any() or not nm.startswith('doorF'): continue
                    D=A.sub(k); A=A.sub(~k); u=min(v[0] for v in poly); an=(sg*(float(lin(b['W'])(.6))-.03),0,Z(u)); parts.append(('door'+sd,0,D.xf(t=(-an[0],0,-an[2])),an))
            sp=p.get('steer',(-p.get('seatx',.35),p['dash'][1]-.01,p['dash'][0]+.17)); tl=math.radians(p.get('steertilt',28))
            C2=tube([(0,0,-.01),(0,0,-.32)],.018,'black',6); parts.append(('steer',0,steering(p.get('steerr',.19),'black',p.get('spokes',2),p.get('dashstyle','old')=='old').join(C2).xf(rotx(-tl)),(sp[0],sp[1],Z(sp[2]))))
        parts.insert(0,('body',q,A,(0,0,0))); parts.append(('wheel',q,W0,(0,0,0)))
    # Meta
    seats=[]
    hx=p.get('seatx',.35); seats.append(dict(role='driver',x=-hx,y=p['hip'][0],z=Z(p['hip'][1]),yaw=0)); seats.append(dict(role='passenger',x=hx,y=p['hip'][0],z=Z(p['hip'][1]),yaw=0))
    for row in p.get('bench',()):
        for sx in (-hx,hx): seats.append(dict(role='passenger',x=sx,y=row[0],z=Z(row[1]),yaw=0))
    dw=float(lin(b['W'])(.6)); ud=doors[0][1]; um=sum(v[0] for v in ud)/len(ud)
    H=max(v for _,v in gh['H'])+gh.get('crown',.035)
    ys=p.get('headl',[(b['W'][2][1]*.75,.62)]); 
    meta=dict(length=L,width=round(2*max(w for _,w in b['W']),3),height=round(H,3),wheels=[dict(x=c[0],y=c[1],z=c[2],r=r,steer=i<2) for i,c in enumerate(pos)],
      seats=seats,doors=[dict(name='doorL',side='L',x=-(dw+.45),y=0,z=Z(um)),dict(name='doorR',side='R',x=dw+.45,y=0,z=Z(um))],
      steerTilt=p.get('steertilt',28),eye=[-hx,p['hip'][0]+.66,Z(p['hip'][1])-.02],
      head=[[ys[0][0],ys[0][1],Z(.02)]],tail=[[p.get('taill',(dw*.8,.65))[0],p.get('taill',(dw*.8,.65))[1],Z(L-.0)]],
      plates=p.get('plates',[]),belt=yb,roofY=round(H,3),roofZ=Z((float(fF(yt))+float(fR(yt)))/2))
    return parts,meta

def flare_fn(uf,ur,R,y,amt=.03,s=.10):
    def f(u,yy):
        o=0*u
        for uu in (uf,ur): d=np.hypot(u-uu,(yy-y)); o=o+amt*np.exp(-((np.maximum(d-R,0)/s)**2))*(yy>y-.2)
        return o
    return f
def mirrored_poly(p): return [(-x,y) for x,y in p]
