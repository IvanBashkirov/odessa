# Two-wheelers and the Deribasivska carriage
from kit import *
import math
DEF={}
def band(path,prof,m='black'):
    """profile [(x, out)] swept along a path in the zy plane; out = away from the ground side"""
    p=np.array(path,float); d=np.gradient(p,axis=0); nr=np.stack([np.zeros(len(p)),-d[:,2],d[:,1]],1); nr/=np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-9)
    if nr[:,1].mean()<0: nr=-nr
    return sweep(p,[(b,a) for a,b in prof],up=(1,0,0),m=m,side=nr)
def S3(v,q): return v[q]
def spoked(r,w,q,rim='alu',spokes=20,tyre='tyre',hubr=.03):
    s=lathe([(r-.035 if r>.2 else r*.68,-w*.5),(r-.012,-w*.5),(r,-w*.2),(r,w*.2),(r-.012,w*.5),(r-.035 if r>.2 else r*.68,w*.5)],tyre,(32,14,8)[q],'x')
    s.join(lathe([(r-.050,-w*.42),(r-.034,-w*.46),(r-.034,w*.46),(r-.050,w*.42),(r-.050,-w*.42)],rim,(32,14,8)[q],'x'))
    if q<2:
        n=spokes if q==0 else spokes//2
        for k in range(n):
            a=2*math.pi*k/n; b=a+(.35 if k%2 else -.35); s.join(tube([((-1)**k*.018,hubr*math.cos(b),hubr*math.sin(b)),(0,(r-.048)*math.cos(a),(r-.048)*math.sin(a))],.0016 if r<.4 and q==0 and rim!='wood' else .004 if rim!='wood' else .016,'steel' if rim!='wood' else 'paint',4 if q==0 else 3))
    s.join(lathe([(0,-.04),(hubr,-.035),(hubr,.035),(0,.04)],'steel',(12,6,4)[q],'x')); return s
def meta(L,W,H,wh,seats,eye,head,tail,doorx,**k):
    return dict(length=L,width=W,height=H,wheels=wh,seats=seats,doors=[dict(name='mount',side='L',x=-doorx,y=0,z=0)],steerTilt=20,eye=eye,head=[head],tail=[tail],belt=.8,roofY=H,roofZ=0,**k)
def merge(q,A,wh,W0):
    """LOD2: a single part"""
    if q<2: return [('body',q,A,(0,0,0)),('wheel',q,W0,(0,0,0))]
    for w in wh: A.join(W0.xf(None,(w['x'],w['y'],w['z'])))
    return [('body',2,A,(0,0,0))]

def bicycle(q):
    r=.335; zf,zr=-.52,.52; A=Soup(); n=S3((8,5,3),q); P='paint'
    bb=(0,.29,.10); st=(0,.80,.24); ht=(0,.84,-.29); hb=(0,.68,-.34); T=lambda a,b,rr=.016,m=P: A.join(tube([a,b],rr,m,n))
    T(bb,st); T((0,.77,.23),(0,.82,-.30),.015); T(bb,hb,.018); T(ht,hb,.02)
    for sg in (-1,1): T((sg*.055,r,zr),(sg*.02,.29,.12),.010); T((sg*.055,r,zr),(sg*.015,.76,.23),.008); A.join(tube([(sg*.03,.67,-.35),(sg*.05,.60,-.38),(sg*.052,r,zf)],.011,'alu',n))
    T(st,(0,.93,.285),.013,'alu'); T(ht,(0,.98,-.255),.013,'alu')
    A.join(tube([(-.29,1.02,-.17),(-.20,1.03,-.27),(0,1.0,-.29),(.20,1.03,-.27),(.29,1.02,-.17)],.011,'alu',n))
    for sg in (-1,1): A.join(tube([(sg*.29,1.02,-.17),(sg*.31,1.015,-.06)],.016,'rubber',n))
    A.join(band(np.array([(0,.945,.13),(0,.955,.24),(0,.965,.38)]),[(-.03,.0),(-.02,.025),(.02,.025),(.03,0),(.02,-.03),(-.02,-.03)],m='black')); A.join(bbox((0,.955,.34),(.15,.05,.13),'black',.02 if q==0 else 0))
    A.join(lathe([(.095,.035),(.095,.04),(0,.04)],'darksteel',S3((20,8,5),q),'x',(0,.29,.10)))
    for a,sg in ((.6,1),(.6+math.pi,-1)): e=(sg*.085,.29+.165*math.sin(a),.10+.165*math.cos(a)); T((sg*.06,.29,.10),e,.009,'alu'); A.join(bbox((e[0]+sg*.05,e[1],e[2]),(.09,.02,.07),'black',.006 if q==0 else 0))
    if q<2:
        for s in (.09,-.09): T((.038,.29+s,.10),(.038,r+s*.4,zr),.004,'black')
        for z0,z in ((zf,zf),(zr,zr)): A.join(tube([(0,r+(r+.03)*math.sin(t),z+(r+.03)*math.cos(t)) for t in np.linspace(.15 if z>0 else 1.0,2.3 if z>0 else 2.9,9)],.016,'paint',5))
        A.join(bbox((0,.80,.56),(.13,.014,.34),'steel',.004)); A.join(bbox((0,.70,-.43),(.06,.06,.05),'headlens',.012)); A.join(bbox((0,.72,.72),(.05,.05,.02),'tail',.008))
        A.join(bbox((0,.91,-.46),(.32,.20,.22),('#8a6b42',0,.9,0,0),.02))
    wh=[dict(x=0.0001,y=r,z=zf,r=r,steer=True),dict(x=0.0001,y=r,z=zr,r=r,steer=False)]
    return merge(q,A,wh,spoked(r,.036,q)),meta(1.75,.62,1.08,wh,[dict(role='driver',x=0,y=.97,z=.24,yaw=0)],[0,1.55,.0],[0,.72,-.47],[0,.72,.73],.75)
DEF['bicycle']=bicycle

def kick(q):
    r=.115; zf,zr=-.47,.42; A=Soup(); n=S3((10,6,4),q)
    A.join(bbox((0,.155,.02),(.17,.055,.66),'black',.015 if q==0 else 0)); A.join(bbox((0,.186,.03),(.15,.008,.56),'rubber',0)); A.join(bbox((0,.150,.02),(.176,.024,.60),'paint',0))
    A.join(tube([(0,.16,-.30),(0,.26,-.40),(0,.33,-.425)],.030,'paint',n)); A.join(tube([(0,.24,-.44),(0,1.13,-.33)],.026,'paint',n)); A.join(tube([(-.23,1.14,-.31),(0,1.15,-.33),(.23,1.14,-.31)],.014,'black',n))
    for sg in (-1,1):
        A.join(tube([(sg*.13,1.145,-.32),(sg*.24,1.14,-.31)],.018,'rubber',n)); A.join(tube([(sg*.045,.27,-.44),(sg*.05,r,zf)],.012,'darksteel',n)); A.join(bbox((sg*.045,r+.02,zr-.05),(.015,.05,.18),'black',0))
    A.join(band(np.array([(0,r+(r+.028)*math.sin(t),zr+(r+.028)*math.cos(t)) for t in np.linspace(-.1,2.2,7)]),[(-.045,0),(-.045,.012),(.045,.012),(.045,0)],m='black'))
    A.join(bbox((0,1.16,-.345),(.07,.02,.09),'gloss',.006)); A.join(bbox((0,1.05,-.375),(.05,.05,.03),'headlens',.01)); A.join(bbox((0,.27,.58),(.05,.03,.012),'tail',0)); A.join(bbox((0,.68,-.415),(.055,.16,.004),'white2',0))
    W=lathe([(.03,-.03),(r-.03,-.025),(r-.015,-.028),(r,-.012),(r,.012),(r-.015,.028),(r-.03,.025),(.03,.03)],'tyre',S3((24,10,6),q),'x').join(lathe([(0,-.032),(r*.62,-.029),(r*.62,.029),(0,.032)],'darksteel',S3((18,8,5),q),'x'))
    wh=[dict(x=.0001,y=r,z=zf,r=r,steer=True),dict(x=.0001,y=r,z=zr,r=r,steer=False)]
    return merge(q,A,wh,W),meta(1.17,.48,1.18,wh,[dict(role='driver',x=0,y=.19,z=.06,yaw=0)],[0,1.80,.02],[0,1.05,-.39],[0,.27,.59],.6)
DEF['kickscooter']=kick

def scooter(q):
    r=.215; zf,zr=-.62,.62; A=Soup(); n=S3((10,6,4),q); P='paint'
    def hull(sec,m,close=True):
        """sections [(z, y0, y1, w0, wm, w1)] lofted: a soft bodied cowl"""
        k=S3((14,8,6),q); G=[]
        for z,y0,y1,w0,wm,w1 in sec:
            ym=(y0+y1)/2; prof=pch([(0,w0),(.5,wm),(1,w1)]); ring=[]
            for t in np.linspace(0,1,k//2): ring.append((float(prof(t)),y0+(y1-y0)*t,z))
            for t in np.linspace(1,0,k//2): ring.append((-float(prof(t)),y0+(y1-y0)*t,z))
            G.append(ring)
        G=np.array(G); s=grid_soup(G,m,closed_u=False); 
        # close the ring + end caps
        first=G[:,:1]; last=G[:,-1:]; s.join(grid_soup(np.concatenate([last,first],1),m)); c=G.reshape(-1,3).mean(0)
        for e in (G[0],G[-1]):
            ce=e.mean(0); s.join(grid_soup(np.stack([e,np.repeat(ce[None],len(e),0)]),m))
        return orient(s,tuple(c))
    m=S3((9,5,4),q)
    def smooth(sec): # resample sections
        a=np.array(sec); t=np.linspace(0,1,len(a)); tt=np.linspace(0,1,m); return np.stack([[float(pch(list(zip(t,a[:,j])))(x)) for x in tt] for j in range(6)],1)
    A.join(hull(smooth([(.10,.36,.70,.10,.15,.10),(.30,.38,.73,.12,.18,.12),(.58,.44,.75,.11,.17,.11),(.84,.56,.76,.05,.09,.06)]),P))
    A.join(hull(smooth([(.06,.70,.79,.09,.11,.07),(.24,.71,.815,.13,.145,.10),(.50,.73,.83,.12,.135,.09),(.76,.75,.82,.07,.085,.05)]),'seatdark'))
    A.join(bbox((0,.30,-.12),(.34,.06,.52),'black',.025 if q==0 else 0)); A.join(bbox((0,.27,-.12),(.30,.05,.56),P,.02 if q==0 else 0))
    # leg shield
    k=S3((9,5,4),q); G=np.array([[(x*(w),y,z+.10*(x*x)) for x in np.linspace(-1,1,k)] for y,z,w in [(.30,-.36,.17),(.45,-.40,.20),(.62,-.41,.20),(.80,-.40,.17),(.90,-.39,.12)]]); s=grid_soup(G,P); A.join(orient(s,(0,.6,3))); A.join(orient(grid_soup(G+np.array([0,0,.018]),'black'),(0,.6,-3)))
    A.join(hull(smooth([(-.62,.80,.93,.03,.06,.03),(-.54,.80,1.0,.06,.10,.06),(-.42,.82,1.02,.06,.09,.05),(-.34,.88,1.0,.03,.05,.03)]),P)); A.join(lathe([(.0,-.012),(.055,-.01),(.062,.006),(.055,.012)],'headlens',S3((18,8,5),q),'z',(0,.89,-.622)))
    for sg in (-1,1):
        A.join(tube([(sg*.06,.98,-.43),(sg*.22,1.03,-.38),(sg*.33,1.02,-.31)],.011,'black',n)); A.join(tube([(sg*.23,1.03,-.375),(sg*.34,1.02,-.30)],.017,'rubber',n)); A.join(tube([(sg*.20,1.03,-.39),(sg*.25,1.20,-.42)],.006,'steel',4)); A.join(bbox((sg*.27,1.23,-.42),(.12,.075,.02),'black',.018 if q==0 else 0)); A.join(bbox((sg*.27,1.23,-.408),(.10,.058,.004),'reflector' if 0 else 'steel',0))
        A.join(tube([(sg*.055,.60,-.50),(sg*.065,r,zf)],.018,'darksteel',n)); A.join(tube([(sg*.12,.55,.60),(sg*.11,r+.02,zr)],.016,'steel',n)); A.join(bbox((sg*.145,.70,-.47),(.05,.035,.03),'ind' if sg>0 else MATS['ind'][:4]+(4,),.008 if q==0 else 0)); A.join(bbox((sg*.11,.63,.80),(.04,.035,.04),'ind' if sg>0 else MATS['ind'][:4]+(4,),.008 if q==0 else 0))
    A.join(band(np.array([(0,r+(r+.045)*math.sin(t),zf+(r+.045)*math.cos(t)) for t in np.linspace(.35,3.0,S3((12,6,4),q))]),[(-.075,-.05),(-.06,.0),(-.03,.016),(.03,.016),(.06,0),(.075,-.05)],m=P))
    A.join(band(np.array([(0,r+(r+.05)*math.sin(t),zr+(r+.05)*math.cos(t)) for t in np.linspace(-.1,1.5,S3((8,4,3),q))]),[(-.07,0),(-.05,.012),(.05,.012),(.07,0)],m='black'))
    A.join(tube([(.13,.24,.20),(.15,.23,.45),(.16,.30,.86)],.042,'steel',n)); A.join(bbox((-.09,.27,.42),(.10,.17,.50),'darksteel',.03 if q==0 else 0)); A.join(bbox((0,.68,.86),(.13,.055,.03),'tail',.01)); A.join(quad((-.10,.42,.885),(.10,.42,.885),(.10,.55,.86),(-.10,.55,.86),'plate',(0,.2,1),uv=(0,0,1,1)))
    if q==0:
        for sg in (-1,1): A.join(tube([(sg*.10,.79,.55),(sg*.11,.86,.80),(sg*.04,.87,.90)],.010,'steel',6))
        A.join(tube([(.13,.25,.02),(.20,.04,.08)],.008,'black',5)); A.join(bbox((0,1.02,-.41),(.14,.02,.08),'gauge',.006)); A.join(tube([(-.05,.60,-.38),(-.05,.56,-.33)],.006,'steel',4))
    W=lathe([(r-.07,-.045),(r-.03,-.052),(r-.006,-.032),(r,0),(r-.006,.032),(r-.03,.052),(r-.07,.045)],'tyre',S3((26,12,7),q),'x').join(lathe([(0,-.05),(.05,-.05),(.06,-.03),(r-.08,-.03),(r-.068,-.046),(r-.068,.046),(r-.08,.03),(.06,.03),(.05,.05),(0,.05)],'alu',S3((20,10,6),q),'x'))
    wh=[dict(x=.0001,y=r,z=zf,r=r,steer=True),dict(x=.0001,y=r,z=zr,r=r,steer=False)]
    return merge(q,A,wh,W),meta(1.78,.70,1.14,wh,[dict(role='driver',x=0,y=.82,z=.28,yaw=0),dict(role='passenger',x=0,y=.84,z=.62,yaw=0)],[0,1.50,.05],[0,.89,-.64],[0,.68,.88],.8)
DEF['scooter']=scooter

# ─────────────────────────── carriage + horse
def horse(q,z0,x0=0.,m='horse'):
    """a standing bay, nose toward -Z; z0 = z of the withers"""
    s=Soup(); n=S3((14,8,5),q); H=Soup() if q<2 else s; T=Soup() if q<2 else s; E=[Soup(),Soup()] if q<2 else [s,s]   # head+neck, tail, ears move on their own near the camera
    def loft(P,R,mm=m,k=n,s=s):  # P path, R (rx,ry)
        P=np.array(P,float); G=[]; m_=S3((3,2,1),q); t=np.linspace(0,1,len(P)); tt=np.linspace(0,1,(len(P)-1)*m_+1); C=[pch(list(zip(t,P[:,i]))) for i in range(3)]; rx=pch(list(zip(t,[r[0] for r in R]))); ry=pch(list(zip(t,[r[1] for r in R]))); Q=np.array([[float(c(v)) for c in C] for v in tt])
        for i,v in enumerate(tt):
            d=Q[min(i+1,len(Q)-1)]-Q[max(i-1,0)]; d/=np.linalg.norm(d); side=np.array([1.,0,0]); up=np.cross(d,side); up/=np.linalg.norm(up); a=np.linspace(0,2*math.pi,k+1); G.append([Q[i]+side*math.cos(b)*float(rx(v))+up*math.sin(b)*float(ry(v)) for b in a])
        G=np.array(G); g=grid_soup(G,mm); 
        mid_=Q
        # orientation per ring centre
        g2=orient(g,tuple(Q.mean(0))) if len(P)<4 else orient(g,tuple(Q[len(Q)//2])); s.join(g2)
        for e,c in ((G[0],Q[0]),(G[-1],Q[-1])): s.join(orient(grid_soup(np.stack([e,np.repeat(c[None],len(e),0)]),mm),tuple(Q[len(Q)//2])))
    X=lambda x,y,z:(x0+x,y,z0+z)
    loft([X(0,1.16,-.28),X(0,1.17,-.08),X(0,1.14,.30),X(0,1.14,.70),X(0,1.20,1.02),X(0,1.18,1.28)],[(.12,.17),(.25,.30),(.29,.33),(.29,.32),(.27,.29),(.10,.14)])
    loft([X(0,1.22,-.10),X(0,1.46,-.36),X(0,1.70,-.58),X(0,1.82,-.70)],[(.15,.28),(.115,.20),(.085,.14),(.075,.10)],s=H)
    loft([X(0,1.86,-.64),X(0,1.78,-.82),X(0,1.62,-1.02),X(0,1.50,-1.16)],[(.075,.10),(.085,.115),(.06,.075),(.055,.06)],s=H)
    for sg in (-1,1):
        loft([X(sg*.13,1.05,-.06),X(sg*.14,.72,-.08),X(sg*.14,.48,-.06),X(sg*.14,.14,-.05)],[(.085,.11),(.058,.066),(.04,.045),(.033,.036)],k=max(4,n-4)); loft([X(sg*.14,.13,-.05),X(sg*.14,.0,-.09)],[(.045,.05),(.06,.07)],'black',k=max(4,n-4))
        loft([X(sg*.15,1.10,1.02),X(sg*.16,.76,1.00),X(sg*.15,.52,1.14),X(sg*.15,.14,1.08)],[(.11,.19),(.075,.10),(.045,.055),(.035,.038)],k=max(4,n-4)); loft([X(sg*.15,.13,1.08),X(sg*.15,.0,1.04)],[(.045,.05),(.06,.07)],'black',k=max(4,n-4))
        E[sg>0].join(lathe([(.035,0),(.022,.06),(0,.13)],m,S3((7,5,3),q),'y',X(sg*.055,1.90,-.66)))
        if q==0: H.join(lathe([(0,0),(.016,.004),(0,.012)],'gloss',8,'x',X(sg*.077,1.78,-.80))); s.join(tube([X(sg*.09,1.60,-1.04),X(sg*.12,1.40,-.35),X(sg*.16,1.52,.2),X(sg*.10,1.75,1.7)],.008,'black',4))
        s.join(tube([X(sg*.30,1.02,-.10),X(sg*.34,.98,.6),X(sg*.36,.88,1.85)],.022,'wood',S3((7,5,3),q)))
    loft([X(0,1.30,1.26),X(0,1.12,1.42),X(0,.70,1.42),X(0,.45,1.38)],[(.04,.05),(.06,.07),(.07,.08),(.02,.02)],'mane',k=max(4,n-5),s=T)
    loft([X(0,1.94,-.66),X(0,1.76,-.44),X(0,1.50,-.14),X(0,1.46,.02)],[(.022,.05),(.026,.09),(.024,.08),(.01,.03)],'mane',k=max(4,n-5),s=H)
    if q<2: s.join(tube([X(.30*math.cos(a),1.13+.36*math.sin(a),.12) for a in np.linspace(0,2*math.pi,13)],.02,'black',4)); s.join(tube([X(.17*math.cos(a),1.36+.30*math.sin(a),-.25+.12*math.sin(a)) for a in np.linspace(0,2*math.pi,13)],.045,'leather',6)); H.join(lathe([(0,0),(.03,.02),(.015,.10),(0,.19)],'red',7,'y',X(0,1.95,-.70)))
    if q==2: return s,[]
    out=[]
    for nm,g,c in (('horseH',H,X(0,1.26,-.14)),('horseT',T,X(0,1.27,1.30)),('horseL',E[0],X(-.055,1.89,-.66)),('horseR',E[1],X(.055,1.89,-.66))): out.append((nm,q,g.xf(t=tuple(-v for v in c)),c))
    return s,out
def carriage(q):
    A=Soup(); n=S3((8,5,3),q); L=4.7; zf,zr=.38,1.72; rf,rr=.40,.52
    hs,hp=horse(q,-1.45); A.join(hs)
    def tub(sec,m,k=S3((12,7,5),q)):
        G=np.array([[(sx*w,y,z) for sx in (-1,1)] for (z,y,w) in sec]); return grid_soup(G,m)
    # body: a curved open victoria tub, extruded across
    side=[(.62,.80),(.80,.62),(1.28,.60),(1.62,.72),(1.98,.98),(2.06,1.38),(1.98,1.40),(1.88,1.04),(1.55,.86),(1.26,.95),(.98,.95),(.96,.70),(.82,.70),(.70,.86)]
    A.join(extrude([(z,y) for z,y in side],-.52,.52,'paint','x',smooth=.8)); 
    for sg in (-1,1): A.join(extrude([(.98,.62),(1.62,.72),(1.98,.98),(2.06,1.36),(1.86,1.26),(1.50,1.12),(1.06,1.04),(.98,.95)],sg*.52,sg*.56,'paint','x',smooth=.8)); A.join(tube([(sg*.54,1.05,1.02),(sg*.54,1.13,1.50),(sg*.54,1.27,1.86),(sg*.54,1.39,2.04)],.016,'rail',n)); A.join(tube([(sg*.62,.40,zf),(sg*.66,.62,.70),(sg*.66,.66,1.35),(sg*.62,.52,zr)],.022,'black',n))
    A.join(bbox((0,1.02,1.42),(.98,.14,.50),'seatred',.05 if q==0 else 0)); A.join(bbox((0,1.30,1.86),(.98,.46,.14),'seatred',.06 if q==0 else 0,R=rotx(.22)))
    # folded hood behind
    for k in range(4 if q==0 else 2): A.join(tube([(-.55,1.40,2.02),(-.55,1.52+k*.03,2.16+k*.05),(.55,1.52+k*.03,2.16+k*.05),(.55,1.40,2.02)],.035,'black',n))
    # driver box
    A.join(bbox((0,1.05,.48),(.86,.44,.42),'paint',.04 if q==0 else 0)); A.join(bbox((0,1.33,.50),(.90,.12,.44),'seatdark',.04 if q==0 else 0)); A.join(bbox((0,.86,.10),(.84,.04,.42),'paint',.01)); A.join(bbox((0,1.02,-.10),(.84,.34,.03),'paint',.01,R=rotx(-.25)))
    for z,r in ((zf,rf),(zr,rr)): A.join(tube([(-.72,r,z),(.72,r,z)],.026,'black',n))
    for sg in (-1,1):
        A.join(tube([(sg*.72,rf+.02,-.02+0),(sg*.45,rf+.06,.3)],.02,'black',n)); A.join(band(np.array([(sg*.72,rr+(rr+.06)*math.sin(t),zr+(rr+.06)*math.cos(t)) for t in np.linspace(.3,2.7,S3((10,6,4),q))]),[(-.09,0),(-.08,.012),(.08,.012),(.09,0)],m='paint'))
        A.join(bbox((sg*.50,1.28,.24),(.11,.18,.11),'rail',.02 if q==0 else 0)); A.join(bbox((sg*.50,1.28,.24),(.085,.12,.125),'headlens',0)); A.join(lathe([(.07,0),(.03,.06),(0,.09)],'rail',S3((8,5,4),q),'y',(sg*.50,1.37,.24)))
    A.join(tube([(-.36,.88,.36),(-.36,.60,.44)],.02,'wood',n)); A.join(tube([(.36,.88,.36),(.36,.60,.44)],.02,'wood',n))
    if q==0:
        rng=np.random.default_rng(5)
        for k in range(60):
            t=rng.uniform(0,1); x=rng.uniform(-.55,.55); c=(x,1.44+rng.uniform(-.03,.05),2.03+rng.uniform(-.03,.06)); A.join(lathe([(0,-.03),(.032,0),(0,.03)],[('#d94f6a',0,.7,0,0),('#f0e4d8',0,.7,0,0),('#e7b73a',0,.7,0,0),('#4f7a3c',0,.8,0,0)][k%4],6,'y',c))
    sc=lambda r:spoked(r,.045,q,'wood',14,'black',.06)
    W0,W1=sc(rf),sc(rr); wh=[dict(x=sg*.72,y=rf,z=zf,r=rf,steer=True,part='wheel') for sg in (1,-1)]+[dict(x=sg*.72,y=rr,z=zr,r=rr,steer=False,part='wheelB') for sg in (1,-1)]
    if q<2: parts=[('body',q,A,(0,0,0)),('wheel',q,W0,(0,0,0)),('wheelB',q,W1,(0,0,0))]+hp
    else:
        for i,w in enumerate(wh): A.join((W0 if i<2 else W1).xf(None,(w['x'],w['y'],w['z'])))
        parts=[('body',2,A,(0,0,0))]
    seats=[dict(role='driver',x=0,y=1.38,z=.50,yaw=0),dict(role='passenger',x=-.24,y=1.08,z=1.50,yaw=0),dict(role='passenger',x=.24,y=1.08,z=1.50,yaw=0)]
    return parts,meta(L,1.62,2.0,wh,seats,[0,2.1,.45],[.5,1.28,.17],[0,.9,2.1],1.15,horse=True)
DEF['carriage']=carriage
