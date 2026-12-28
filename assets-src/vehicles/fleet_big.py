from big import *
DEF={}
# ═══════════════════════════ Tatra T3 type tram, Odessa livery
RED=('#a92c26',1,.26,0,0); CREAM=('#ede3c8',.5,.28,0,0)
def tram_t3(q):
    L=14.0; hl=L/2; Z=lambda u:u-hl; fy=.92
    tp=[(0,.80),(.5,.86),(1.2,.925),(2.2,.985),(3.2,1.0),(10.8,1.0),(11.8,.985),(12.8,.925),(13.5,.86),(14,.80)]
    yb,yt=1.66,2.42
    body=dict(y0=.36,H=[(0,2.80),(.8,2.90),(2.0,2.93),(12,2.93),(13.2,2.90),(14,2.80)],W=[(.36,1.14),(.55,1.215),(.95,1.25),(1.52,1.25),(1.60,1.243),(2.45,1.16),(2.93,1.08)],
      F=[(.36,.24),(.55,.10),(.85,.01),(1.15,.0),(1.50,.045),(1.62,.075),(2.45,.36),(2.70,.50),(2.93,.68)],R=[(.36,L-.24),(.55,L-.10),(.85,L-.01),(1.15,L),(1.50,L-.045),(1.62,L-.075),(2.45,L-.36),(2.70,L-.50),(2.93,L-.68)],
      rcf=.55,rcr=.55,bowf=.30,bowr=.30,er=.34,crown=.06,taper=tp,extra=(1.52,1.60),spine=1.4)
    dn=[(1.02,2.32),(6.30,7.70),(11.68,12.98)]
    dR=[dict(name=f'dT{i}',u0=a,u1=b,y0=.50,y1=2.46,leaves=2,panes=2,win=(.075,1.30,2.36),wr=.04,r=.05) for i,(a,b) in enumerate(dn)]
    wR=[]
    for a,b,n in ((2.46,6.16,3),(7.84,11.54,3)):
        w=(b-a+.10)/n
        for k in range(n): wR.append((a+k*w,yb,a+(k+1)*w-.10,yt))
    wL=[(.98,yb,1.98,yt)]; a,b,n=2.12,12.0,8; w=(b-a+.10)/n
    for k in range(n): wL.append((a+k*w,yb,a+(k+1)*w-.10,yt))
    wL.append((12.10,yb,12.98,yt))
    band=[('paint',[(-.5,.2),(L+.5,.2),(L+.5,1.53),(-.5,1.53)]),(('#8d2620',0,.3,0,0),[(-.5,1.525),(L+.5,1.525),(L+.5,1.56),(-.5,1.56)]),(('#3b3d3e',0,.7,0,0),[(-.5,.2),(L+.5,.2),(L+.5,.50),(-.5,.50)])]
    def ends(front):
        e=[dict(poly=[(-.5,.2),(2,.2),(2,1.53),(-.5,1.53)],mat='paint',r=0),dict(poly=[(-.5,1.52),(2,1.52),(2,1.555),(-.5,1.555)],mat=('#8d2620',0,.3,0,0),r=0),dict(poly=[(-.5,.2),(2,.2),(2,.50),(-.5,.50)],mat=('#3b3d3e',0,.7,0,0),r=0),
           dict(poly=[(-.5,1.64),(.735,1.64),(.71,2.38),(-.5,2.40)],mat='glass',d=.01,r=.10,rub=.03)]
        if front: e+=[dict(poly=[(-.5,2.455),(.52,2.455),(.50,2.65),(-.5,2.66)],mat='gloss',d=.012,r=.05,rub=.016)]
        else: e+=[]
        return e
    seats=[]
    for k in range(5): seats.append((-.86,fy+.44,2.55+k*.83,0))
    for k in range(6): seats.append((-.86,fy+.44,7.15+k*.80,0))
    for k in range(4): seats.append((.86,fy+.44,2.95+k*.83,0))
    for k in range(4): seats.append((.86,fy+.44,8.35+k*.83,0))
    for x in (-.55,0,.55): seats.append((x,fy+.46,13.22,0))
    st=[(0,fy,u,0,'standing') for u in (3.4,4.6,6.9,7.6,9.0,10.4,12.2)]
    def extra(p,q,A,C,B):
        # headlamps, lights
        for x in (.60,):
            for sg in (-1,1):
                l=rlamp(B,x,1.02,.105,q,out=.03); C.join(l if sg>0 else l.mirror())
                t=Soup()
                if q<2:
                    for xx,yy,m in ((.86,1.06,'ind'),(.86,.90,'tail')):
                        a,n=B.front(xx,yy); 
                        if m=='ind': t.join(bbox(a+[0,0,-.01],(.10,.08,.05),'ind',.02))
                    for xx,yy,m in ((.62,1.12,'brake'),(.62,.97,'ind'),(.80,1.12,'tail'),(.80,.97,'reverse')):
                        a,n=B.rear(xx,yy); t.join(lathe([(.062,-.05),(.062,.012),(.045,.026),(0,.030)],m,16 if q==0 else 8,'z',tuple(a),sharp=2)); 
                        if q==0: t.join(lathe([(.074,-.05),(.074,.008),(.062,.010)],'chrome',16,'z',tuple(a)))
                C.join(t if sg>0 else t.mirror())
        # bumper bars + coupler
        for end,rg in (('front',(0,.9)),('rear',(L-.9,L))):
            P,N=B.ring(.66,*rg); s=sweep(P+N*.012,[(0,-.055),(.05,-.05),(.05,.05),(0,.055)],m='rubber',side=N); C.join(s).join(s.mirror())
            sg=-1 if end=='front' else 1; C.join(bbox((0,.42,sg*(hl+.02)),(.14,.13,.42),'under',.03 if q==0 else 0)); C.join(bbox((0,.42,sg*(hl+.20)),(.20,.17,.07),'darksteel',.02 if q==0 else 0))
        # route: number box on the roof front + destination blind behind the upper glass
        def card(x0,x1,y0,y1,end,m,off,z=None):
            sg=-1 if end=='front' else 1; f=B.front if end=='front' else B.rear
            zb=z if z is not None else f(0,y0)[0][2]; zt=z if z is not None else f(0,y1)[0][2]; a,b=(x1,x0) if sg<0 else (x0,x1)
            C.join(quad((a,y0,zb+sg*off),(b,y0,zb+sg*off),(b,y1,zt+sg*off),(a,y1,zt+sg*off),m,None,uv=(0,0,1,1)))
        if q<2:
            card(-.40,.40,2.48,2.63,'front','dest',.002)
            for sg,end in ((-1,'front'),(1,'rear')):
                zc=sg*(hl-1.02 if sg<0 else hl-1.02); yy=3.12; C.join(bbox((0,yy,zc),(.62,.34,.16),'gloss',.025 if q==0 else 0))
                a,b=(.26,-.26) if sg<0 else (-.26,.26); C.join(quad((a,yy-.13,zc+sg*.082),(b,yy-.13,zc+sg*.082),(b,yy+.13,zc+sg*.082),(a,yy+.13,zc+sg*.082),'routeg',(0,0,sg),uv=(0,0,1,1)))
        # roof gear
        C.join(bbox((0,3.05,Z(5.6)),(1.5,.16,1.7),('#8f948f',0,.7,0,0),.03 if q==0 else 0)); C.join(bbox((0,3.04,Z(9.2)),(1.3,.14,2.2),('#8f948f',0,.7,0,0),.03 if q==0 else 0))
        if q==0:
            for k in range(14): C.join(bbox((0,3.135,Z(4.85+k*.115)),(1.42,.012,.05),'darksteel',0,skip='B'))
            for k in range(9): C.join(bbox((0,3.12,Z(8.25+k*.24)),(1.2,.012,.10),'darksteel',0,skip='B'))
        # pantograph (single-arm diamond), folded partly
        pz=Z(3.35); m=('#a23029',0,.5,0,0); w=.020 if q==0 else .03; sg4=(6,4,3)[q]
        top=5.62
        C.join(bbox((0,3.06,pz),(1.20,.05,1.30),'darksteel',.01 if q==0 else 0))
        for x in (-.52,.52):
            C.join(tube([(x,3.10,pz-.55),(x*.96,4.35,pz-1.02),(x*.80,top-.06,pz-.05)],w,m,sg4)); C.join(tube([(x,3.10,pz+.55),(x*.96,4.35,pz+1.02),(x*.80,top-.06,pz+.05)],w,m,sg4))
            for z in (-.5,.5): C.join(lathe([(.045,0),(.06,.03),(.04,.06),(.06,.09),(.04,.12)],('#7a3b22',0,.3,0,0),8 if q==0 else 4,'y',(x,2.96,pz+z)))
        for sg in (-1,1): C.join(tube([(-.50,4.35,pz+sg*1.02),(.50,4.35,pz+sg*1.02)],w*.8,m,sg4))
        for z in (-.12,.12): C.join(tube([(-.95,top-.13,pz+z),(-.72,top-.01,pz+z),(-.5,top,pz+z),(.5,top,pz+z),(.72,top-.01,pz+z),(.95,top-.13,pz+z)],w*1.1,'darksteel',sg4))
        if q==0:
            # gutters over the doors, side numbers, mirrors, wipers
            for sg in (-1,1):
                C.join(tube([B.side(u,2.52)[0]*[sg,1,1]+[sg*.012,0,0] for u in np.linspace(1.0,13.0,18)],.012,('#8d2620',0,.3,0,0),5).tag('noao'))
            a,n=B.front(.0,1.62)
            for x0,a0 in ((-.05,.9),(-.62,.9)):
                pts=[]
                for t in (0,.5,1): xx=x0+t*.12; yy=1.66+t*.52; pp,nn=B.front(xx,yy); pts.append(pp+nn*.02)
                C.join(tube(pts,.007,'black',4))
            for sg in (1,-1):
                a=B.side(.72,2.0)[0]*[sg,1,1]; C.join(tube([a,a+[sg*.20,.10,-.10],a+[sg*.24,.02,-.12]],.010,'black',5)); C.join(bbox(a+[sg*.25,-.12,-.13],(.15,.30,.05),'black',.02)); C.join(quad(a+[sg*.25+.065,-.26,-.104],a+[sg*.25-.065,-.26,-.104],a+[sg*.25-.065,.02,-.104],a+[sg*.25+.065,.02,-.104],'chrome',(0,0,1)))
            # sliding upper panes
            for sd,ws in ((1,wR),(-1,wL)):
                for w_ in ws:
                    for u0,u1,yy in ((w_[0],w_[2],2.20),): C.join(tube([B.side(u,yy)[0]*[sd,1,1]-[sd*.004,0,0] for u in (u0+.0,u1-.0)],.010,'black',4))
            # cast number
            for sg in (1,-1):
                a=B.side(3.3,1.30)[0]; z=a[2]; w2=.24; x=sg*(a[0]+.004); u0,u1=(z+w2,z-w2) if sg>0 else (z-w2,z+w2)
                C.join(quad((x,1.24,u0),(x,1.24,u1),(x,1.36,u1),(x,1.36,u0),('#a92c26',1,.3,0,30),(sg,0,0),uv=RECT('tramnum')))
            for sg,f in ((-1,B.front),(1,B.rear)):
                a=f(0,1.26)[0]; z=a[2]+sg*.006; u0,u1=(.21,-.21) if sg<0 else (-.21,.21)
                C.join(quad((u0,1.20,z),(u1,1.20,z),(u1,1.31,z),(u0,1.31,z),('#a92c26',1,.3,0,30),(0,0,sg),uv=RECT('tramnum')))
            interior(C)
    def interior(C):
        SR=I('#a22a25',.38); grey=I('#77746c',.9); lin_=I('#5d4a3a',.8)
        # floor with ribbed runner and step wells
        def fl(x0,x1,u0,u1,y=fy,m=lin_): C.join(quad((x0,y,Z(u1)),(x1,y,Z(u1)),(x1,y,Z(u0)),(x0,y,Z(u0)),m,(0,1,0)))
        wx=.62; fl(-1.18,wx,.55,13.5)
        cu=.55
        for a,b in dn+[(13.5,13.5)]: fl(wx,1.18,cu,a); cu=b
        for a,b in dn:
            for k,(x0,x1,y) in enumerate(((.62,.86,.70),(.86,1.17,.52))):
                C.join(quad((x0,y,Z(b)),(x1,y,Z(b)),(x1,y,Z(a)),(x0,y,Z(a)),grey,(0,1,0))); yy=(fy,.70)[k]; C.join(quad((x0,y,Z(b)),(x0,y,Z(a)),(x0,yy,Z(a)),(x0,yy,Z(b)),grey,(1,0,0)))
                C.join(bbox((x0+.01,yy-.0,Z((a+b)/2)),(.04,.015,b-a-.05),I('#cfa43a'),.003))
            for u,n in ((a,1),(b,-1)): C.join(quad((.62,.50,Z(u)),(1.18,.50,Z(u)),(1.18,fy,Z(u)),(.62,fy,Z(u)),grey,(0,0,n)))
        for s in seats:
            C.join(bucket((s[0],s[1],Z(s[2])),SR,w=.44 if abs(s[0])>.6 else .46,floor=fy))
        # grab rails, posts, straps
        posts=[(1,2.44),(1,6.22),(1,7.78),(1,11.60),(-1,6.4),(-1,7.0),(1,4.4),(-1,3.8),(-1,9.6),(1,9.8),(-1,11.8)]
        C.join(strap_rails(L,.56,2.56,1.9,12.9,RAILM,posts,fy))
        for sg in (-1,1):
            for u in np.arange(2.3,12.6,.62):
                C.join(tube([(sg*.56,2.55,Z(u)),(sg*.56,2.40,Z(u))],.008,I('#3b2b22'),4,caps=False)); C.join(tube([(sg*.56+.0,2.36+.045*math.sin(t),Z(u)+.05*math.cos(t)) for t in np.linspace(0,2*math.pi,9)[:-1]],.009,I('#e6dfcb'),4,closed=True))
        for a,b in dn[1:]:
            for u in (a-.03,b+.03): C.join(tube([(1.12,1.35,Z(u)),(.66,1.75,Z(u)),(.62,2.55,Z(u))],.015,RAILM,6)); C.join(bbox((.90,1.28,Z(u)),(.52,.72,.025),I('#c9c2ae'),.008))
        # ceiling lamps
        for u in np.arange(2.2,12.6,1.45): C.join(bbox((0,2.90,Z(u)),(.30,.05,.75),'lampin',.02)); C.join(bbox((0,2.925,Z(u)),(.36,.03,.82),I('#b8b4a8'),.01))
        # driver's cab: partition with a window, console, controller, seat
        z=Z(2.02); C.join(bbox((-.42,1.42,z),(1.42,1.0,.03),I('#c4b48f'),.006)); C.join(bbox((-.42,2.72,z),(1.42,.36,.03),I('#c4b48f'),.006)); C.join(bbox((.29,2.05,z),(.05,1.05,.035),I('#c4b48f'),.006)); C.join(bbox((-1.08,2.05,z),(.08,1.05,.035),I('#c4b48f'),.006))
        C.join(quad((-1.04,1.92,z),(.27,1.92,z),(.27,2.54,z),(-1.04,2.54,z),'glass',(0,0,1)))
        C.join(bbox((.31,1.42,Z(1.55)),(.03,1.0,.92),I('#c4b48f'),.006))
        C.join(extrude([(Z(.42),fy),(Z(.42),1.52),(Z(.60),1.60),(Z(.95),1.52),(Z(1.0),1.46),(Z(.78),1.38),(Z(.72),fy)],-.70,.70,I('#4c5250',.6),'x',smooth=.5))
        for x,m in ((-.52,'gauge'),(-.36,'gauge'),(-.20,'gauge')): C.join(disc(.06,m,(x,1.588,Z(.78)),'y',1,14)); C.join(disc(.052,'dark',(x,1.589,Z(.78)),'y',1,14))
        for k in range(9): C.join(bbox((-.02+k*.07,1.57,Z(.80)),(.035,.02,.035),[I('#b5301f'),I('#e8e2cf'),I('#3a6b45'),I('#d8a92e')][k%4],.005))
        C.join(tube([(-.66,1.50,Z(.95)),(-.66,1.62,Z(.95))],.018,'black',6)); C.join(bbox((-.66,1.64,Z(.99)),(.05,.045,.20),'black',.018))
        C.join(seat((-.45,fy+.52,Z(1.45)),.48,I('#2f3134',.7),back=.55,head=False)); C.join(bbox((-.45,fy+.22,Z(1.36)),(.12,.36,.2),'darksteel',.01))
        C.join(bbox((.55,1.5,Z(1.0)),(.12,.22,.16),I('#d8d2bd'),.02)) # ticket punch
    def extraside(p,q,A,B,sd): pass
    p=dict(L=L,mat='paint2',body=body,side=band,winR=wR,winL=wL,doorsR=dR,front=ends(True),rear=ends(False),wr=.09,sidex=.55,sideth=.42,fmid=1.6,rmid=L-1.6,lines=((((.0,.0),(.0,.01))),) if 0 else (),
      interior=dict(u0=.05,u1=L-.02,fy=fy,split=1.62,low=I('#c9b98f',.6),high=I('#e4dcc2',.7),t=.05),seats=seats+st,wheels=[],driver=(-.45,fy+.52,1.45),headl=(.60,1.02,.05),taill=(.62,1.12),height=3.3,extra=extra,
      meta=dict(bogies=[Z(3.8),Z(10.2)],doorKind='folding',pantograph=5.62,floor2=fy))
    def bog(q):
        s=Soup()
        for z in (-.95,.95):
            for sg in (-1,1):
                w=lathe([(.10,-.06),(.28,-.05),(.30,.0),(.35,.0),(.35,-.11),(.375,-.115),(.375,-.14),(.1,-.14)],'darksteel',(22,10,6)[q],'x',(sg*.79,.35,z))
                if sg<0: w=lathe([(.10,.06),(.28,.05),(.30,.0),(.35,.0),(.35,.11),(.375,.115),(.375,.14),(.1,.14)],'darksteel',(22,10,6)[q],'x',(-.79,.35,z))
                s.join(w)
            s.join(tube([(-.8,.35,z),(.8,.35,z)],.06,'under',(8,5,3)[q]))
        for sg in (-1,1): s.join(bbox((sg*.98,.40,0),(.12,.20,2.3),'under',.03 if q==0 else 0)); s.join(bbox((sg*.86,.13,0),(.07,.08,.75),'darksteel',.02 if q==0 else 0))
        s.join(bbox((0,.42,0),(1.7,.22,.5),'under',0)); return s
    p['parts0']=lambda q:[('bogieF',bog(q),(0,0,Z(3.8))),('bogieB',bog(q),(0,0,Z(10.2)))]
    # arches: shallow skirts cut over the bogies
    p['side']=p['side']
    return big(p,q)
DEF['tram_t3']=tram_t3

# ═══════════════════════════ helpers for road vehicles
def mirrors_big(C,B,u,y,q,h=.34,w=.19,out=.24,fwd=-.18):
    if q==2: return
    for sg in (1,-1):
        a=B.side(u,y)[0]*[sg,1,1]; c=a+[sg*out,-.02,fwd]
        if q==0: C.join(tube([a+[0,.12,0],c+[0,.14,.02]],.012,'black',5)); C.join(tube([a+[0,-.10,0],c+[0,-.10,.02]],.012,'black',5))
        C.join(bbox(c,(w,h,.07),'black',.025 if q==0 else 0)); 
        if q==0: C.join(quad(c+[-w*.42,-h*.42,.037],c+[w*.42,-h*.42,.037],c+[w*.42,h*.42,.037],c+[-w*.42,h*.42,.037],'mirrorglass',(0,0,1)))
def card_quad(C,B,end,x0,x1,y0,y1,m,off=.006,uv=(0,0,1,1),z=None):
    sg=-1 if end=='front' else 1; f=B.front if end=='front' else B.rear; n=8; Zs=lambda x,y: (z if z is not None else f(x,y)[0][2])+sg*off
    a,b=(x1,x0) if sg<0 else (x0,x1)
    for k in range(n):
        p,r=a+(b-a)*k/n,a+(b-a)*(k+1)/n; u0,u1=uv[0]+(uv[2]-uv[0])*k/n,uv[0]+(uv[2]-uv[0])*(k+1)/n
        C.join(quad((p,y0,Zs(p,y0)),(r,y0,Zs(r,y0)),(r,y1,Zs(r,y1)),(p,y1,Zs(p,y1)),m,None,uv=(u0,uv[1],u1,uv[3])))
def side_text(C,B,u0,u1,y0,y1,rect,base,sides=(1,-1),off=.007,ch=30,pm=0):
    for sg in sides:
        a,b=(u0,u1) if sg<0 else (u1,u0); P=[B.side(a,y0)[0],B.side(b,y0)[0],B.side(b,y1)[0],B.side(a,y1)[0]]; P=[v*[sg,1,1]+[sg*off,0,0] for v in P]
        C.join(quad(*P,(base,pm,.3,0,ch),(sg,0,0),uv=RECT(rect)))
def screenwipers(C,B,q,xs,y,l=.7,rise=.22):
    if q: return
    for x0 in xs:
        pts=[]
        for t in (0,.5,1): xx=x0+t*l; pp,n=B.front(xx,y+t*rise); pts.append(pp+n*.018)
        C.join(tube(pts,.007,'black',4))
def lamp_set(C,B,q,fr,rr):
    """round / rect lamps placed by nearest surface: (x,y,r|(w,h),mat)"""
    for lst,f,sg in ((fr,B.front,-1),(rr,B.rear,1)):
        for x,y,r,m in lst:
            for s_ in (1,-1):
                a,n=f(x,y); a=a*[s_,1,1]; mm=m
                if m=='ind' and s_<0: mm=MATS['ind'][:4]+(4,)
                if hasattr(r,'__len__'): C.join(bbox(a+[0,0,sg*.004],(r[0],r[1],.03),mm,.008 if q==0 else 0))
                else:
                    if m=='headlens':
                        l=rlamp(B,x,y,r,q,'front' if sg<0 else 'rear',out=.02); C.join(l if s_>0 else l.mirror())
                    else: C.join(lathe([(r,-.04),(r,.012),(r*.7,.024),(0,.028)],mm,(16,8,5)[q],'z',(0,0,0),sharp=2).xf(np.diag([1,1,float(sg)]),tuple(a)))
def bus_floor(C,Z,fy,W,u0,u1,doors=(),m=None,step=.45):
    m=m or I('#57544e',.9); g=I('#6f6d67',.9); wx=W*.52; f=lambda x0,x1,a,b,y,mm:C.join(quad((x0,y,Z(b)),(x1,y,Z(b)),(x1,y,Z(a)),(x0,y,Z(a)),mm,(0,1,0)))
    f(-W,wx,u0,u1,fy,m); cu=u0
    for a,b in doors:
        f(wx,W,cu,a,fy,m); cu=b
        if fy-step>.12:
            y2=fy-(fy-step)/2 if fy-step>.3 else step; f(wx,(wx+W)/2,a,b,y2,g); f((wx+W)/2,W,a,b,step,g)
            C.join(quad((wx,y2,Z(b)),(wx,y2,Z(a)),(wx,fy,Z(a)),(wx,fy,Z(b)),g,(1,0,0))); x=(wx+W)/2; C.join(quad((x,step,Z(b)),(x,step,Z(a)),(x,y2,Z(a)),(x,y2,Z(b)),g,(1,0,0))); C.join(bbox((wx+.01,fy,Z((a+b)/2)),(.04,.015,b-a-.05),I('#d9a92e'),.003))
            for u,n in ((a,1),(b,-1)): C.join(quad((wx,step,Z(u)),(W,step,Z(u)),(W,fy,Z(u)),(wx,fy,Z(u)),g,(0,0,n)))
        else: f(wx,W,a,b,fy,m)
    f(wx,W,cu,u1,fy,m)
def wheelbox(C,Z,u,fy,W,R=.5,h=.35,m=None): 
    for sg in (-1,1): C.join(bbox((sg*(W-.20),fy+h/2,Z(u)),(.42,h,R*2),m or I('#6f6d67',.9),.03,skip='B'))
def cockpit(C,Z,ud,w,y,drv,m=('#3a3c3f',0,.75,0,0),dep=.45):
    """bus / van dashboard across the front"""
    C.join(extrude([(Z(ud-dep),y-.55),(Z(ud-dep),y-.02),(Z(ud-dep+.12),y),(Z(ud-.10),y+.0),(Z(ud),y-.06),(Z(ud+.01),y-.22),(Z(ud-.10),y-.32),(Z(ud-.12),y-.55)],-w,w,m,'x',smooth=.8))
    C.join(bbox((drv[0],y+.03,Z(ud-.13)),(.50,.10,.20),m,.04,rotx(-.25)))
    for dx,r in ((-.11,.055),(.06,.055),(.17,.028)): C.join(disc(r,'gauge',(drv[0]+dx,y+.045,Z(ud-.028)),'z',1,14).xf(None)); C.join(disc(r*.86,'dark',(drv[0]+dx,y+.045,Z(ud-.0265)),'z',1,14))
    C.join(bbox((.05,y-.12,Z(ud+.006)),(.22,.10,.02),'black',.006)); 
    for k in range(4): C.join(bbox((.25+k*.05,y-.12,Z(ud+.008)),(.03,.03,.02),'greyplastic',.005))

# ═══════════════════════════ panel van family (Sprinter/Transit size)
def van_base(L=5.90,H=2.55,glassrows=False):
    F=[(.30,.10),(.44,.02),(.70,.0),(.92,.05),(1.06,.14),(1.17,.42),(1.26,.80),(1.95,1.42),(2.25,1.66),(H,2.05)]
    return dict(L=L,mat='paint',body=dict(y0=.30,H=[(0,H-.03),(2,H),(L,H-.02)],W=[(.30,.90),(.45,.955),(.80,.975),(1.15,.970),(1.30,.955),(2.2,.86),(H,.83)],F=F,R=[(.30,L-.08),(.50,L),(.62,L-.02),(2.3,L-.09),(H,L-.12)],
      rcf=.30,rcr=.09,bowf=.12,bowr=.02,er=.14,crown=.05,taper=[(0,.90),(.9,.97),(1.6,1.0),(L,1.0)],extra=(1.0,1.22,1.6),flare=flare_fn(1.02,1.02+3.66 if L>5.5 else 4.3,.40,.36,.02,.1)),
      arches=(1.02,4.68),Ra=.415,ay=.36,r=.345,lip=.012,wr=.06,sidex=.5,sideth=.30,fmid=2.6,rmid=L-1.0,lipm=None,
      wheels=[(sg*.835,1.02,'wheel',.345,.205,'steel',1) for sg in (1,-1)]+[(sg*.835,4.68,'wheel',.345,.205,'steel',0) for sg in (1,-1)],
      driver=(-.44,1.08,2.02),steer=(-.44,1.24,1.60,.205,52,3),headl=(.70,.84),taill=(.86,.95),height=H+.05)
def van_front(extra_=()):
    return [dict(poly=[(-.5,.2),(1.2,.2),(1.2,.60),(-.5,.60)],mat='plastic',r=0),dict(poly=[(.50,.70),(.90,.76),(.92,1.03),(.60,.96)],mat='headdark',d=.02,r=.03),dict(poly=[(-.5,.68),(.44,.68),(.50,.90),(-.5,.93)],mat='black',d=.03,r=.03),
            dict(poly=[(-.5,1.32),(.80,1.32),(.735,2.12),(-.5,2.15)],mat='glass',d=.008,r=.08,rub=.025),dict(line=[(0,1.255),(.55,1.24),(.84,1.13),(.93,1.04)],lod0=1)]+list(extra_)
def van_common(p,q,C,B,text=None):
    L=p['L']; hl=L/2; Z=lambda u:u-hl
    if q<2:
        plate(C,B,'front',.50,q=q,out=.02); plate(C,B,'rear',.78,q=q,x=0 if q else .0); mirrors_big(C,B,1.62,1.42,q,.30,.19,.20,-.05)
    if q==0:
        bars_h(C,B,-.42,.42,(.745,.80,.855),('#8b8f92',0,.4,.5,0),out=-.01)
        for sg in (1,-1):
            for x,y,r in ((.68,.845,.062),(.81,.90,.05)):
                pt,n=B.front(x,y); c=(sg*pt[0],pt[1],pt[2]+.012); C.join(lathe([(r,0),(r*.9,.02),(0,.034)],'headlens',14,'z',sharp=3).xf(np.diag([1,1,-1.]),c)); C.join(lathe([(r*1.2,-.01),(r*1.18,.01),(r,.01)],'alu',14,'z').xf(np.diag([1,1,-1.]),c))
        l=patch(B,'front',[(.50,.70),(.90,.76),(.92,1.03),(.60,.96)],'lens',.003,r=.03,sel=lambda s:s.P[:,:,2].mean(1)<Z(1.2)); C.join(l).join(l.mirror())
        screenwipers(C,B,q,(-.70,-.02),1.335,.58,.10)
        cockpit(C,Z,1.58,.86,1.18,(-.44,0)); 
        for x in (-.44,.44): C.join(seat((x,1.08,Z(2.02)),.50,'seatdark',back=.66)); C.join(bbox((x,.86,Z(1.92)),(.44,.28,.48),'plastic',.02))
        C.join(quad((-.90,.78,Z(2.42)),(.90,.78,Z(2.42)),(.90,.78,Z(.9)),(-.90,.78,Z(.9)),'floor',(0,1,0))); C.join(quad((-.9,.4,Z(1.0)),(.9,.4,Z(1.0)),(.9,1.2,Z(1.0)),(-.9,1.2,Z(1.0)),'under',(0,0,1)))
    C.join(bbox((0,.36,0),(1.62,.10,L-.5),'under',0))
VAN_CAB=[dict(name='cabF',u0=1.30,u1=2.22,y0=.42,y1=2.16)]
CABWIN=[[(1.50,1.33),(2.12,1.33),(2.12,2.02),(1.86,2.02)]]
def cab_line(): return [[(1.36,.42),(1.26,.80),(1.30,1.20),(1.78,2.10),(2.22,2.10),(2.22,.42)]]
def van(q,kind='van'):
    amb=kind=='ambulance'; bus=kind=='minibus'; L=5.90; p=van_base(L,2.62 if (amb or bus) else 2.50); B0=p['body']
    if amb or bus: pass
    rear=[dict(poly=[(.80,.72),(.97,.72),(.97,1.18),(.80,1.18)],mat='brake',r=.02),dict(poly=[(.80,1.06),(.97,1.06),(.97,1.18),(.80,1.18)],mat='ind',r=.012),dict(poly=[(.80,.86),(.97,.86),(.97,.93),(.80,.93)],mat='reverse',r=.01),dict(poly=[(-.5,.2),(1.2,.2),(1.2,.56),(-.5,.56)],mat='plastic',r=0),
          dict(line=[(.0,.6),(.0,2.42)],lod0=1),dict(line=[(0,.60),(.78,.60),(.78,2.40),(0,2.40)],lod0=1),dict(poly=[(.10,1.36),(.70,1.36),(.66,2.10),(.10,2.10)],mat='glass' if bus else 'privacy',d=.008,r=.05,rub=.02)]
    p.update(front=van_front(),rear=rear,side=[('plastic',[(-.3,.2),(.62,.2),(.62,.60),(-.3,.60)]),('plastic',[(L-.35,.2),(L+.3,.2),(L+.3,.56),(L-.35,.56)]),('plastic',[(1.4,.55),(4.3,.55),(4.3,.68),(1.4,.68)])],
      doorsL=[dict(name='cabF',u0=1.36,u1=2.22,y0=.44,y1=2.14)],doorsR=[dict(name='cabF',u0=1.36,u1=2.22,y0=.44,y1=2.14)]+([dict(name='sS0',u0=2.42,u1=3.72,y0=.44,y1=2.22,win=(.08,1.32,2.06))] if bus else []),
      interior=dict(u0=1.2,u1=(L-.06) if bus or amb else 2.46,fy=.78,split=1.3,low='trim' if not bus else I('#8c8a84'),high=I('#cfcabd'),t=.05))
    wr=list(CABWIN); wl=list(CABWIN)
    if bus:
        wr+=[(3.84,1.32,4.66,2.06),(4.76,1.32,5.62,2.06)]; wl+=[(2.40,1.32,3.66,2.06),(3.76,1.32,4.66,2.06),(4.76,1.32,5.62,2.06)]
    elif amb: wr+=[(2.60,1.40,3.60,2.04,'#frost')]; wl+=[(2.60,1.40,3.60,2.04,'#frost')]
    FROST=('#dfe5e4',0,.35,0,11)
    p['winR']=[tuple(w[:4])+((FROST,) if len(w)>4 and w[4]=='#frost' else ()) if not hasattr(w[0],'__len__') else w for w in wr]; p['winL']=[tuple(w[:4])+((FROST,) if len(w)>4 and w[4]=='#frost' else ()) if not hasattr(w[0],'__len__') else w for w in wl]
    if not bus: p['linesR']=([(2.42,.60),(2.42,2.24),(3.72,2.24),(3.72,.60)],[(3.75,1.28),(5.6,1.28)]); 
    seats=[(.44,1.08,2.02)]
    if bus:
        for k,u in enumerate((2.95,3.70,4.45)): seats+=[(-.62,1.22,u),(-.20,1.22,u)]+([(.64,1.22,u+.75)] if k<2 else [])
        seats+=[(x,1.24,5.35) for x in (-.66,-.22,.22,.66)]
    p['seats']=seats
    def ex(p_,q,A,C,B):
        Z=lambda u:u-L/2; van_common(p_,q,C,B)
        if bus:
            if q==0:
                bus_floor(C,Z,.78,.90,2.3,L-.12,[(2.42,3.72)],step=.46); wheelbox(C,Z,4.68,.78,.92,.42,.16)
                for s in seats[1:]: C.join(bucket((s[0],s[1],Z(s[2])),I('#3c4a63',.9),w=.42,back=.66,floor=.78))
                C.join(strap_rails(L,.30,2.36,2.6,5.4,RAILM,[(1,3.76)],.78)); C.join(bbox((0,2.54,Z(3.9)),(.24,.03,2.2),'lampin',.01))
            if q<2: # route card in the windscreen, yellow-ish number + destination
                z=B.front(.30,1.50)[0][2]; 
                C.join(quad((.70,1.40,z+.02),(.18,1.40,z+.02),(.18,1.66,z+.10),(.70,1.66,z+.10),'routeg',(0,0,-1),uv=(0,0,1,1))); C.join(quad((.12,1.38,z-.02),(-.62,1.38,z-.02),(-.62,1.50,z+.03),(.12,1.50,z+.03),'dest',(0,0,-1),uv=(0,0,1,1)))
                C.join(bbox((0,2.72,Z(2.05)),(.80,.12,.06),'black',.01)); C.join(quad((.38,2.67,Z(2.05)-.032),(-.38,2.67,Z(2.05)-.032),(-.38,2.77,Z(2.05)-.032),(.38,2.77,Z(2.05)-.032),'dest',(0,0,-1),uv=(0,0,1,1)))
        elif q==0: C.join(bbox((0,1.55,Z(2.46)),(1.72,1.5,.03),'dashgrey',0))
        if amb:
            red=('#c0271f',0,.32,0,0); s=lambda s:s.P[:,:,0].mean(1)>.5
            for u0,u1 in ((.62,.60),(1.45,4.25),(5.11,5.82)):
                if u1<=u0: continue
                t=patch(B,'side',[(u0,1.02),(u1,1.02),(u1,1.22),(u0,1.22)],red,.004,sel=s); C.join(t).join(t.mirror())
            t=patch(B,'front',[(-.01,.955),(.55,.975),(.62,1.05),(-.01,1.06)],red,.004); C.join(t).join(t.mirror())
            if q<2:
                side_text(C,B,2.45,5.75,2.12,2.36,'amb','#efefeb',ch=30); side_text(C,B,3.85,4.55,1.36,1.60,'amb103','#efefeb'); side_text(C,B,4.70,5.10,1.45,1.85,'cross','#efefeb'); 
            y=2.68
            C.join(bbox((0,y+.02,Z(2.25)),(1.50,.05,.22),'black',.01 if q==0 else 0))
            for sg in (-1,1): C.join(bbox((sg*.50,y+.11,Z(2.25)),(.48,.14,.24),'beacon',.03 if q==0 else 0))
            for sg in (-1,1): C.join(bbox((sg*.70,y+.03,Z(5.6)),(.16,.12,.16),'beacon',.02 if q==0 else 0))
        if kind=='van' and q==0:
            t=1
    p['extra']=ex; p['meta']=dict(doorKind='sliding'); 
    if bus: p['privacy']=0
    return big(p,q)
def gazelle(q):
    """the Gazelle: a short-nosed cab with a tarpaulin body on wooden dropsides"""
    L=5.48; H=2.08; cu=2.30; Z=lambda u:u-L/2
    F=[(.34,.10),(.46,.03),(.70,.0),(.92,.04),(1.04,.12),(1.12,.40),(1.20,.74),(1.86,1.30),(H,1.55)]
    side=[('plastic',[(-.3,.2),(.56,.2),(.56,.60),(-.3,.60)])]
    p=dict(L=L,mat='paint',body=dict(y0=.36,H=[(0,H-.02),(1.6,H),(cu,H-.02)],W=[(.36,.86),(.50,.93),(.80,.955),(1.12,.95),(1.26,.935),(1.95,.80),(H,.78)],F=F,R=[(.36,cu),(1.2,cu),(H,cu-.05)],rcf=.24,rcr=.06,bowf=.08,bowr=.0,er=.10,crown=.05,extra=(.96,1.2,1.5),flare=flare_fn(1.0,1.0,.40,.36,.02,.1)),
      arches=(1.0,),Ra=.40,ay=.345,r=.335,lip=.012,wr=.06,sidex=.5,sideth=.30,fmid=1.7,rmid=1.9,lipm=None,
      wheels=[(sg*.80,1.0,'wheel',.335,.19,'steel',1) for sg in (1,-1)]+[(sg*.80,3.90,'wheelD',.335,.17,'steel',0) for sg in (1,-1)],
      driver=(-.42,1.02,1.86),steer=(-.42,1.18,1.46,.205,50,2),headl=(.68,.80),taill=(.84,.62),height=2.62,
      front=[dict(poly=[(-.5,.2),(1.2,.2),(1.2,.58),(-.5,.58)],mat='plastic',r=0),dict(poly=[(.50,.68),(.80,.69),(.80,.88),(.50,.87)],mat='headdark',d=.02,r=.02),dict(poly=[(.80,.69),(.93,.70),(.93,.88),(.80,.88)],mat='ind',d=.0,r=.015),dict(poly=[(-.5,.68),(.46,.68),(.46,.86),(-.5,.87)],mat='black',d=.03,r=.02),
             dict(poly=[(-.5,1.27),(.76,1.27),(.70,1.93),(-.5,1.95)],mat='glass',d=.008,r=.07,rub=.025),dict(line=[(0,1.18),(.55,1.17),(.82,1.06),(.90,.94)],lod0=1)],
      rear=[dict(poly=[(-.5,1.36),(.60,1.36),(.58,1.86),(-.5,1.86)],mat='glass',d=.008,r=.05,rub=.02)],side=side,
      doorsL=[dict(name='cabF',u0=1.32,u1=2.14,y0=.48,y1=2.00)],doorsR=[dict(name='cabF',u0=1.32,u1=2.14,y0=.48,y1=2.00)],
      interior=dict(u0=1.15,u1=cu-.02,fy=.74,split=1.25,low='trim',high=I('#cfcabd'),t=.045),winR=[[(1.44,1.27),(2.04,1.27),(2.04,1.90),(1.76,1.90)]],winL=[[(1.44,1.27),(2.04,1.27),(2.04,1.90),(1.76,1.90)]],seats=[(.42,1.02,1.86)])
    def ex(p_,q,A,C,B):
        def rb(c,s,m,b=.02): C.join(bbox(c,s,m,b if q==0 else 0))
        if q<2: plate(C,B,'front',.48,q=q,out=.02); mirrors_big(C,B,1.50,1.36,q,.27,.17,.17,-.05); C.join(quad((-.26,.60,Z(L)+.012),(.26,.60,Z(L)+.012),(.26,.715,Z(L)+.012),(-.26,.715,Z(L)+.012),'plate',(0,0,1),uv=(0,0,1,1)))
        if q==0:
            bars_h(C,B,-.42,.42,(.73,.81),'plastic',out=-.008); l=patch(B,'front',[(.50,.68),(.80,.69),(.80,.88),(.50,.87)],'lens',.003,r=.02,sel=lambda s:s.P[:,:,2].mean(1)<Z(1.2)); C.join(l).join(l.mirror())
            for sg in (1,-1): pt,n=B.front(.66,.78); c=(sg*pt[0],pt[1],pt[2]+.012); C.join(lathe([(.066,0),(.058,.02),(0,.034)],'headlens',14,'z',sharp=3).xf(np.diag([1,1,-1.]),c))
            screenwipers(C,B,q,(-.66,-.02),1.28,.52,.10); cockpit(C,Z,1.44,.82,1.12,(-.42,0))
            for x in (-.42,.42): C.join(seat((x,1.02,Z(1.86)),.50,'seatdark',back=.62)); C.join(bbox((x,.82,Z(1.78)),(.42,.24,.44),'plastic',.02))
            C.join(quad((-.86,.74,Z(cu-.03)),(.86,.74,Z(cu-.03)),(.86,.74,Z(.95)),(-.86,.74,Z(.95)),'floor',(0,1,0))); C.join(quad((-.86,.4,Z(1.05)),(.86,.4,Z(1.05)),(.86,1.15,Z(1.05)),(-.86,1.15,Z(1.05)),'under',(0,0,1)))
        u0,u1=cu+.10,L; zc=Z((u0+u1)/2); ln=u1-u0
        for sg in (-1,1): rb((sg*.38,.62,Z(3.1)),(.08,.18,4.4),'darksteel',0); C.join(tube([(-.8,.335,Z(3.9)),(.8,.335,Z(3.9))],.06,'under',(8,5,3)[q])) if sg>0 else None
        rb((0,.76,zc),(2.02,.09,ln),'woodgrey',.01)
        for sg in (-1,1):
            for k in range(2): rb((sg*1.01,.90+k*.19,zc),(.04,.18,ln),'paint2',.008)
            rb((sg*.86,.50,Z(4.45)),(.30,.30,.02),'rubber',0)
        for k in range(2): rb((0,.90+k*.19,Z(u1-.02)),(2.0,.18,.04),'paint2',.008)
        # tarpaulin: bellied between five hoops, scalloped lower hem
        n=(13,7,3)[q]; prof=[(-1.03,1.16),(-1.035,1.60),(-1.02,2.15),(-.92,2.36),(-.55,2.50),(0,2.55),(.55,2.50),(.92,2.36),(1.02,2.15),(1.035,1.60),(1.03,1.16)]
        G=np.array([[(x*(1-.018*abs(math.sin(math.pi*4*t))),y-(.03*abs(math.sin(math.pi*4*t)) if y>2.2 else 0),Z(u0)+ln*t) for x,y in prof] for t in np.linspace(0,1,n)]); tarp=('#6f7f86',0,.9,0,0)
        C.join(orient(grid_soup(G,tarp),(0,1.6,zc)))
        for z,nz in ((Z(u0),-1),(Z(u1),1)):
            P=[]; 
            for a,b in zip(prof[:-1],prof[1:]): t=[(0,1.16,z),(a[0],a[1],z),(b[0],b[1],z)]; P.append(t if nz<0 else t[::-1])
            P=np.array(P,float); g=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); f=g[:,2]*nz<0; P[f]=P[f][:,::-1]; C.add(P,np.tile(np.array([0,0,float(nz)]),(len(P),3,1)),tarp)
        if q==0:
            for x in (-.98,0,.98): C.join(tube([(x,1.15,Z(u1)+.008),(x,2.3,Z(u1)+.008)],.007,'canvas',4))
            for sg in (-1,1): C.join(tube([(sg*1.045,1.20,Z(u)) for u in np.linspace(u0,u1,9)],.006,'canvas',4))
        for sg in (-1,1):
            z=Z(L)-.03; rb((sg*.84,.62,z),(.30,.10,.05),'gasket',.01); 
            for k,m in enumerate(('reverse','brake','ind')): rb((sg*(.75+k*.09),.62,z+.02),(.08,.08,.04),m,.01)
        rb((0,.50,Z(L)-.08),(1.7,.09,.06),'darksteel',.01)
    p['extra']=ex; return big(p,q)
DEF['gazelle']=gazelle
DEF['van']=lambda q:van(q); DEF['ambulance']=lambda q:van(q,'ambulance'); DEF['minibus']=lambda q:van(q,'minibus')

# ═══════════════════════════ «буханка»
def loaf(q,gas=False):
    L=4.36; H=2.05
    p=dict(L=L,mat='paint',body=dict(y0=.48,H=[(0,H-.05),(.8,H),(L-.6,H),(L,H-.05)],W=[(.48,.86),(.70,.925),(1.05,.945),(1.22,.935),(1.8,.86),(H,.80)],F=[(.48,.10),(.70,.02),(1.0,.0),(1.24,.04),(1.80,.17),(H,.30)],R=[(.48,L-.04),(.9,L),(1.24,L-.02),(1.8,L-.10),(H,L-.2)],rcf=.30,rcr=.28,bowf=.07,bowr=.04,er=.24,crown=.07,extra=(1.10,1.14)),
      arches=(.98,3.28),Ra=.44,ay=.42,r=.385,lip=.03,lipw=.05,sidex=.45,sideth=.35,wr=.07,
      side=[('paint2' if not gas else 'paint',[(-.3,1.14),(L+.3,1.14),(L+.3,3),(-.3,3)])] if gas else [],
      front=[dict(poly=[(.10,1.30),(.74,1.30),(.70,1.76),(.10,1.77)],mat='glass',d=.008,r=.06,rub=.022),dict(poly=[(-.3,.86),(.36,.86),(.36,1.04),(-.3,1.04)],mat='black',d=.02,r=.02)],
      rear=[dict(line=[(0,.55),(0,1.95)],lod0=1),dict(line=[(0,.56),(.62,.56),(.62,1.88),(0,1.88)],lod0=1),dict(poly=[(.12,1.32),(.54,1.32),(.52,1.72),(.12,1.72)],mat='glass',d=.008,r=.05,rub=.02)],
      doorsL=[dict(name='cabF',u0=.50,u1=1.30,y0=.62,y1=1.88)],doorsR=[dict(name='cabF',u0=.50,u1=1.30,y0=.62,y1=1.88)],
      winR=[(.60,1.26,1.20,1.74),(1.62,1.28,2.28,1.72),(2.52,1.28,3.24,1.72),(3.40,1.28,3.98,1.72)],winL=[(.60,1.26,1.20,1.74),(1.45,1.28,2.24,1.72),(2.42,1.28,3.24,1.72),(3.40,1.28,3.98,1.72)],linesR=([(1.56,.62),(1.56,1.86),(2.36,1.86),(2.36,.62)],),
      interior=dict(u0=.12,u1=L-.05,fy=.78,split=1.2,low='trimlight',high='headliner',t=.045),
      wheels=[(sg*.72,u,'wheel',.385,.21,'black',s) for u,s in ((.98,1),(3.28,0)) for sg in (1,-1)],driver=(-.46,1.14,1.12),steer=(-.46,1.30,.74,.215,62,2),seats=[(.46,1.14,1.12)]+[(x,1.16,u) for u in (2.2,3.5) for x in (-.4,.4)],headl=(.66,.96),taill=(.78,.95),height=2.12)
    def ex(p_,q,A,C,B):
        Z=lambda u:u-L/2; lamp_set(C,B,q,[(.64,.95,.092,'headlens'),(.80,1.14,.045,'ind')],[(.78,.98,(.10,.22),'brake'),(.78,1.13,(.10,.08),'ind')])
        for end,rg in (('front',(0,.45)),('rear',(L-.3,L))):
            P,N=B.ring(.62,*rg); s=sweep(P+N*.06,[(0,-.07),(.04,-.07),(.05,0),(.04,.07),(0,.07)],m='white2' if not gas else 'black',side=N); C.join(s).join(s.mirror())
        plate(C,B,'front',.64,q=q,out=.13); plate(C,B,'rear',.80,x=-.0,q=q); mirrors_big(C,B,.52,1.45,q,.24,.15,.20,-.06)
        C.join(bbox((0,.50,0),(1.3,.14,L-.4),'under',0))
        if q==0:
            screenwipers(C,B,q,(-.62,.08),1.32,.40,.14); bars_h(C,B,-.33,.33,(.90,.95,1.0),'paint',out=.0)
            cockpit(C,Z,.72,.80,1.16,(-.46,0),'paintin',.45); 
            for x in (-.46,.46): C.join(seat((x,1.14,Z(1.12)),.48,'seatdark',back=.5,head=False)); C.join(bbox((x,.95,Z(1.05)),(.4,.26,.42),'dark',.02))
            C.join(bbox((0,1.0,Z(.95)),(.42,.44,.95),'black',.08)); C.join(quad((-.9,.78,Z(L-.1)),(.9,.78,Z(L-.1)),(.9,.78,Z(.2)),(-.9,.78,Z(.2)),'floor',(0,1,0)))
            for x in (-.45,.45): C.join(bbox((x,1.05,Z(2.9)),(.42,.10,1.7),'seatbrown',.03)); 
            for sg in (-1,1): a=B.side(.95,1.06)[0]*[sg,1,1]; C.join(bbox(a+[sg*.016,0,.20],(.02,.025,.12),'black',.005))
        if gas:
            s=lambda s:s.P[:,:,0].mean(1)>.4
            for u0,u1 in ((.10,.52),(1.44,2.82),(3.74,4.26)): t=patch(B,'side',[(u0,1.10),(u1,1.10),(u1,1.18),(u0,1.18)],('#b3261e',0,.35,0,0),.004,sel=s); C.join(t).join(t.mirror())
            if q<2: side_text(C,B,1.5,2.8,.90,1.08,'gas','#e3b22c',pm=1); side_text(C,B,1.62,2.7,.68,.88,'gas104','#e3b22c',pm=1)
            C.join(lathe([(.10,0),(.10,.10),(.06,.15),(0,.16)],'beacon',(14,8,5)[q],'y',(0,2.09,Z(.75)))); C.join(lathe([(.12,0),(.12,.03),(0,.03)],'black',(14,8,5)[q],'y',(0,2.075,Z(.75))))
            for k in (-.5,.5): C.join(bbox((k,2.16,Z(2.6)),(.04,.04,2.2),'steel',0))
            for k in range(6 if q==0 else 2): C.join(bbox((0,2.18,Z(1.7+k*(.36 if q==0 else 1.8))),(1.0,.03,.04),'steel',0))
    p['extra']=ex; return big(p,q)
DEF['loaf']=lambda q:loaf(q); DEF['loaf_gas']=lambda q:loaf(q,True)

# ═══════════════════════════ yellow short bus (marshrutka)
def marsh(q):
    L=7.22; H=2.72; fy=.80; W=1.15
    p=dict(L=L,mat='paint',body=dict(y0=.36,H=[(0,H-.06),(.9,H),(L-.5,H),(L,H-.05)],W=[(.36,1.10),(.55,1.145),(1.0,1.15),(1.35,1.15),(2.2,1.10),(H,1.02)],F=[(.36,.12),(.52,.02),(.80,.0),(1.22,.03),(2.20,.24),(H,.42)],R=[(.36,L-.08),(.6,L),(1.4,L-.01),(H,L-.10)],rcf=.32,rcr=.22,bowf=.16,bowr=.05,er=.20,crown=.06,extra=(1.20,)),
      arches=(1.25,5.07),Ra=.46,ay=.42,r=.405,lip=.012,wr=.08,sidex=.6,sideth=.35,fmid=1.2,rmid=L-.9,
      side=[('black',[(1.0,1.29),(6.95,1.29),(6.95,2.12),(1.0,2.12)]),(('#2f3133',0,.6,0,0),[(-.3,.2),(L+.3,.2),(L+.3,.50),(-.3,.50)])],
      front=[dict(poly=[(-.5,.2),(1.4,.2),(1.4,.50),(-.5,.50)],mat=('#2f3133',0,.6,0,0),r=0),dict(poly=[(-.5,1.27),(.985,1.27),(.93,2.12),(-.5,2.16)],mat='glass',d=.01,r=.12,rub=.035),dict(poly=[(-.5,2.22),(.62,2.22),(.60,2.46),(-.5,2.47)],mat='gloss',d=.012,r=.05,rub=.02),dict(poly=[(-.5,.88),(.40,.88),(.40,1.0),(-.5,1.0)],mat='black',d=.02,r=.03)],
      rear=[dict(poly=[(-.5,1.35),(.86,1.35),(.82,2.10),(-.5,2.12)],mat='glass',d=.01,r=.10,rub=.03),dict(line=[(0,1.16),(.80,1.16),(.80,.56),(0,.56)],lod0=1),dict(poly=[(-.5,.2),(1.4,.2),(1.4,.50),(-.5,.50)],mat=('#2f3133',0,.6,0,0),r=0)],
      doorsR=[dict(name='dF',u0=1.86,u1=2.72,y0=.42,y1=2.30,leaves=2,win=(.07,.98,2.16),wr=.04),dict(name='dR',u0=5.72,u1=6.42,y0=.42,y1=2.30,leaves=1,win=(.09,1.02,2.16),wr=.05)],
      doorsL=[dict(name='cabF',u0=.62,u1=1.42,y0=.95 if 0 else .86,y1=2.18,win=(.07,1.36,2.06))],
      winR=[(1.02,1.36,1.70,2.06),(2.84,1.36,3.72,2.06),(3.80,1.36,4.68,2.06),(4.76,1.36,5.62,2.06)],winL=[(1.56,1.36,2.44,2.06),(2.54,1.36,3.42,2.06),(3.52,1.36,4.40,2.06),(4.50,1.36,5.38,2.06),(5.48,1.36,6.50,2.06)],
      interior=dict(u0=.05,u1=L-.03,fy=fy,split=1.3,low=I('#8f8b80'),high=I('#d5d0c2'),t=.05),
      wheels=[(sg*.92,1.25,'wheel',.405,.215,'truck',1) for sg in (1,-1)]+[(sg*.96,5.07,'wheelD',.405,.2,'truck',0) for sg in (1,-1)],driver=(-.55,1.30,1.08),steer=(-.55,1.50,.70,.23,58,2),headl=(.80,.80),taill=(.92,.90),height=2.85)
    seats=[(-.80,1.26,u) for u in (2.35,3.05,3.75,4.45,5.6)]+[(-.36,1.26,u) for u in (2.35,3.05,3.75,4.45,5.6)]+[(.80,1.26,u) for u in (3.25,3.95,4.65,5.4)]+[(x,1.30,6.82) for x in (-.82,-.40,0,.40,.82)]
    p['seats']=seats+[(0.1,fy,u,0,'standing') for u in (2.6,3.4,4.2,5.0,6.0)]
    def ex(p_,q,A,C,B):
        Z=lambda u:u-L/2
        lamp_set(C,B,q,[(.76,.80,.095,'headlens'),(.94,.82,.055,'ind'),(.56,.62,.05,'drl')],[(.93,1.06,.05,'ind'),(.93,.93,.055,'brake'),(.93,.80,.05,'reverse'),(.93,1.18,.04,'tail')])
        for end,rg in (('front',(0,.75)),('rear',(L-.35,L))):
            P,N=B.ring(.58,*rg); s=sweep(P+N*.004,[(0,-.10),(.04,-.09),(.045,.08),(0,.10)],m=('#2f3133',0,.6,0,0),side=N); C.join(s).join(s.mirror())
        plate(C,B,'front',.60,q=q,out=.06); plate(C,B,'rear',.70,q=q); mirrors_big(C,B,.50,1.72,q,.40,.20,.24,-.16); C.join(bbox((0,.45,0),(1.9,.2,L-.6),'under',0))
        if q<2:
            z=B.front(.4,2.34)[0][2]
            card_quad(C,B,'front',-.54,-.22,2.24,2.45,'routeg',-.004); card_quad(C,B,'front',-.18,.56,2.27,2.42,'dest',-.004)
            z=B.front(.55,1.40)[0][2]; C.join(quad((.90,1.33,z+.05),(.40,1.33,z+.05),(.40,1.60,z+.12),(.90,1.60,z+.12),'routeg',(0,0,-1),uv=(0,0,1,1)))
            a=B.side(2.95,1.15)[0]
        C.join(bbox((0,H+.10,Z(3.6)),(.9,.12,1.1),('#d8d5ca',0,.5,0,0),.04 if q==0 else 0)); C.join(bbox((0,H+.08,Z(5.6)),(.7,.07,.7),('#d8d5ca',0,.5,0,0),.03 if q==0 else 0))
        if q==0:
            screenwipers(C,B,q,(-.85,-.02),1.30,.72,.10); cockpit(C,Z,.72,1.02,1.32,(-.55,0),I('#3a3c3f'),.5); C.join(seat((-.55,1.30,Z(1.08)),.50,'seatdark',back=.6)); C.join(bbox((-.55,1.0,Z(1.0)),(.4,.4,.4),'dark',.02)); C.join(bbox((.1,1.02,Z(.85)),(.66,.44,.9),I('#4a4a48',.9),.10))
            bus_floor(C,Z,fy,1.09,.4,L-.08,[(1.86,2.72),(5.72,6.42)],step=.46); wheelbox(C,Z,5.07,fy,1.10,.5,.28)
            for s in seats: C.join(bucket((s[0],s[1],Z(s[2])),I('#4a5a52',.92),w=.42,back=.62,floor=fy))
            C.join(strap_rails(L,.42,2.44,1.9,6.6,RAILM,[(1,2.78),(1,1.82),(1,5.66),(-1,3.4)],fy))
            C.join(bbox((-.55,1.75,Z(1.72)),(1.02,1.2,.02),I('#a9a596'),.004)); C.join(quad((-1.0,1.5,Z(1.735)),(-.08,1.5,Z(1.735)),(-.08,2.2,Z(1.735)),(-1.0,2.2,Z(1.735)),'glass',(0,0,1)))
            for u in (2.4,4.0,5.6): C.join(bbox((0,2.70,Z(u)),(.22,.04,.8),'lampin',.012))
            # little icons and a fringe in the windscreen: every marshrutka has them
            for k in range(3): C.join(bbox((-.05+k*.075,1.345,Z(.42)),(.055,.075,.008),[I('#caa23a'),I('#7c2f2a'),I('#2e4f7c')][k],.002))
            z=Z(.40); 
            for k in range(34): x=-.92+k*.056; C.join(quad((x,2.02,z+.03),(x+.02,2.02,z+.03),(x+.03,2.10,z+.03),(x-.01,2.10,z+.03),I('#b0372c'),(0,0,-1),two=True))
            for sg in (1,-1):
                for y in (.72,): 
                    P=[B.side(u,y)[0]*[sg,1,1] for u in np.linspace(1.75,4.55,8)]; C.join(sweep(P,[(-.004,-.03),(.014,-.02),(.014,.02),(-.004,.03)],m='black',side=[[sg,0,0]]*8).tag('noao'))
    p['extra']=ex; p['meta']=dict(doorKind='folding'); return big(p,q)
DEF['marshrutka']=marsh

# ═══════════════════════════ city bus / trolleybus
def citybus(q,trolley=False):
    L=11.95 if not trolley else 11.80; H=2.92 if not trolley else 2.95; fy=.36 if not trolley else .62; low=not trolley
    uf,ur=(2.72,8.62) if low else (2.60,8.20); belt=1.12 if low else 1.30; wt=2.42 if low else 2.36
    if low: F=[(.30,.10),(.45,.02),(.9,.0),(1.15,.015),(2.45,.16),(H,.26)]
    else: F=[(.32,.08),(.48,.0),(1.2,.0),(1.36,.02),(2.45,.12),(H,.22)]
    dn=[(.72,1.92),(4.85,6.10),(9.95,11.10)] if low else [(.62,1.82),(5.0,6.26),(9.55,10.75)]
    y0d=.36 if low else .42
    p=dict(L=L,mat='paint',body=dict(y0=.30 if low else .32,H=[(0,H-.04),(1,H),(L-1,H),(L,H-.04)],W=[(.30 if low else .32,1.22),(.5,1.25),(1.3,1.25),(2.2,1.22),(H,1.16)],F=F,R=[(.30 if low else .32,L-.08),(.5,L),(1.3,L),(H,L-.10)],rcf=.26 if low else .20,rcr=.18,bowf=.14 if low else .06,bowr=.04,er=.18 if low else .15,crown=.05,spine=1.2,extra=(1.0,1.04)),
      arches=(uf,ur),Ra=.54,ay=.48,r=.48,lip=.010,wr=.05 if low else .09,sidex=.7,sideth=.35,fmid=1.2,rmid=L-1.0,
      wheels=[(sg*1.05,uf,'wheel',.48,.28,'truck',1) for sg in (1,-1)]+[(sg*1.05,ur,'wheelD',.48,.28,'truck',0) for sg in (1,-1)],driver=(-.62,fy+.74 if low else 1.42,1.45),steer=(-.62,(fy+1.02) if low else 1.62,1.02,.24,56,2),headl=(.92,.72),taill=(1.0,.95),height=3.15 if low else 3.35)
    if low:
        p['side']=[('gloss',[(.45,belt-.05),(L-.25,belt-.05),(L-.25,wt+.10),(.45,wt+.10)]),('paint2',[(-.3,.2),(L+.3,.2),(L+.3,.62),(-.3,.62)]),(('#f1c62d',0,.32,0,0),[(-.3,.62),(L+.3,.62),(L+.3,.70),(-.3,.70)])]
        p['front']=[dict(poly=[(-.5,.2),(1.4,.2),(1.4,.62),(-.5,.62)],mat='paint2',r=0),dict(poly=[(-.5,1.02),(1.12,1.02),(1.06,2.80),(-.5,2.82)],mat='gloss',r=.10),dict(poly=[(-.5,1.06),(1.09,1.06),(1.05,2.36),(-.5,2.38)],mat='glass',d=.008,r=.10),dict(poly=[(-.5,2.44),(.98,2.44),(.96,2.76),(-.5,2.77)],mat='gloss',d=.02,r=.03)]
        p['rear']=[dict(poly=[(-.5,1.45),(1.0,1.45),(.98,2.35),(-.5,2.36)],mat='glass',d=.008,r=.08,rub=.03),dict(poly=[(-.5,.2),(1.4,.2),(1.4,.62),(-.5,.62)],mat='paint2',r=0),dict(poly=[(-.5,.74),(.72,.74),(.72,1.24),(-.5,1.24)],mat='black',d=.015,r=.03,lod0=1)]
    else:
        p['side']=[('paint2',[(-.3,1.16),(L+.3,1.16),(L+.3,3.6),(-.3,3.6)]),(('#e9c23a',0,.32,0,0),[(-.3,1.10),(L+.3,1.10),(L+.3,1.16),(-.3,1.16)]),(('#303235',0,.6,0,0),[(-.3,.2),(L+.3,.2),(L+.3,.46),(-.3,.46)])]
        p['front']=[dict(poly=[(-.5,1.16),(1.4,1.16),(1.4,3.6),(-.5,3.6)],mat='paint2',r=0),dict(poly=[(-.5,1.10),(1.4,1.10),(1.4,1.16),(-.5,1.16)],mat=('#e9c23a',0,.32,0,0),r=0),dict(poly=[(.02,1.30),(1.06,1.30),(1.02,2.28),(.02,2.30)],mat='glass',d=.012,r=.09,rub=.035),dict(poly=[(-.5,2.40),(.70,2.40),(.68,2.66),(-.5,2.67)],mat='gloss',d=.012,r=.04,rub=.02),dict(poly=[(-.5,.2),(1.4,.2),(1.4,.46),(-.5,.46)],mat=('#303235',0,.6,0,0),r=0)]
        p['rear']=[dict(poly=[(-.5,1.16),(1.4,1.16),(1.4,3.6),(-.5,3.6)],mat='paint2',r=0),dict(poly=[(-.5,1.10),(1.4,1.10),(1.4,1.16),(-.5,1.16)],mat=('#e9c23a',0,.32,0,0),r=0),dict(poly=[(-.5,1.40),(.98,1.40),(.95,2.30),(-.5,2.31)],mat='glass',d=.01,r=.10,rub=.03),dict(poly=[(-.5,.2),(1.4,.2),(1.4,.46),(-.5,.46)],mat=('#303235',0,.6,0,0),r=0),dict(line=[(0,1.0),(.82,1.0),(.82,.52),(0,.52)],lod0=1)]
        p['mat']='paint'
    p['doorsR']=[dict(name=f'd{"FMR"[i]}',u0=a,u1=b,y0=y0d,y1=2.40,leaves=2,win=(.06,.62 if low else .95,2.28),wr=.04) for i,(a,b) in enumerate(dn)]
    wr_=[]
    for a,b,n in ((dn[0][1]+.14,dn[1][0]-.14,2),(dn[1][1]+.14,dn[2][0]-.14,3 if low else 2)):
        w=(b-a+.07)/n; wr_+=[(a+k*w,belt,a+(k+1)*w-.07,wt) for k in range(n)]
    a,b,n=2.05,L-.75,7 if low else 7; w=(b-a+.07)/n; p['winR']=wr_; p['winL']=[(.70,belt-.0,1.92,wt)]+[(a+k*w,belt,a+(k+1)*w-.07,wt) for k in range(n)]
    p['interior']=dict(u0=.05,u1=L-.03,fy=fy,split=belt+.02,low=I('#9b9a93'),high=I('#dcd9cf'),t=.05)
    hy=fy+.50; seats=[]
    for u in np.arange(3.6 if low else 3.4,L-2.0,.80):
        y=hy+(.24 if low and abs(u-ur)<1.2 else 0)
        for x in (-.95,-.52): seats.append((x,y,u))
        if not any(a-.35<u<b+.45 for a,b in dn): seats.append((.95,y,u))
    seats+=[(x,hy+.22,L-.55) for x in (-.92,-.46,0,.46,.92)]
    p['seats']=[tuple(map(float,s)) for s in seats]+[(.1,fy,float(u),0,'standing') for u in (3.2,4.6,5.5,6.6,7.8,9.6)]
    def ex(p_,q,A,C,B):
        Z=lambda u:u-L/2
        if low: lamp_set(C,B,q,[(.92,.74,.09,'headlens'),(.70,.74,.075,'headlens'),(1.08,.76,.045,'ind')],[(1.06,1.10,.055,'brake'),(1.06,.95,.055,'ind'),(1.06,.80,.05,'reverse'),(1.06,1.24,.05,'tail')])
        else: lamp_set(C,B,q,[(.90,.78,.10,'headlens'),(.90,.97,.045,'ind')],[(1.0,.92,.06,'brake'),(1.0,.77,.055,'ind'),(1.0,.62,.05,'reverse'),(.84,.77,.05,'tail')])
        for end,rg in (('front',(0,.6)),('rear',(L-.35,L))):
            P,N=B.ring(.46,*rg); s=sweep(P+N*.004,[(0,-.08),(.035,-.07),(.04,.07),(0,.08)],m='black',side=N); C.join(s).join(s.mirror())
        plate(C,B,'front',.48,q=q,out=.06); plate(C,B,'rear',.62 if low else .60,q=q,x=0); mirrors_big(C,B,.30,2.10,q,.42,.22,.26,-.20); C.join(bbox((0,.36,0),(2.1,.1,L-.8),'under',0))
        if q<2:
            if low: card_quad(C,B,'front',-.92,-.42,2.47,2.73,'routeg',-.012); card_quad(C,B,'front',-.36,.92,2.49,2.71,'dest',-.012)
            else: card_quad(C,B,'front',-.64,-.22,2.43,2.64,'routeg',-.004); card_quad(C,B,'front',-.18,.64,2.45,2.62,'dest',-.004)
            u0=dn[0][1]+.2; a=B.side(u0,2.2)[0]; x=a[0]-.03; C.join(quad((x,2.08,Z(u0+.9)),(x,2.08,Z(u0)),(x,2.30,Z(u0)),(x,2.30,Z(u0+.9)),'dest',(1,0,0),uv=(0,0,1,1)))
            side_text(C,B,6.6 if low else 6.6,8.0 if low else 7.9,.80,1.00 if low else 1.02,'city','#ffffff',pm=1,sides=(1,-1)) if 1 else None
        g=('#dcdad0',0,.5,0,0); C.join(bbox((0,H+.13,Z(3.2)),(1.7,.20,1.8),g,.05 if q==0 else 0)); C.join(bbox((0,H+.11,Z(7.6 if low else 9.0)),(1.6,.16,1.4),g,.05 if q==0 else 0))
        if trolley:
            # current collectors, lowered to wire height behind the vehicle
            C.join(bbox((0,H+.20,Z(5.6)),(1.0,.18,1.3),('#4b4e50',0,.6,.3,0),.03 if q==0 else 0))
            for sg in (-1,1):
                P=[(sg*.30,H+.32,Z(5.7)),(sg*.30,H+.75,Z(7.4)),(sg*.30,5.05,Z(10.6)),(sg*.30,5.70,Z(12.3))]; C.join(tube(P,[.045,.040,.030,.022] if q<2 else .05,('#5a5d60',0,.5,.5,0),(8,5,3)[q])); C.join(bbox(P[-1],(.05,.07,.26),'darksteel',.01 if q==0 else 0))
                if q==0: C.join(tube([(sg*.30,5.60,Z(12.1)),(sg*.34,3.4,Z(L)-.02),(sg*.42,1.3,Z(L)+.05)],.008,'black',4)); C.join(bbox((sg*.44,1.18,Z(L)+.05),(.16,.28,.12),'black',.03)); C.join(tube([(sg*.16,H+.30,Z(5.3)),(sg*.29,H+.55,Z(6.6))],.02,'darksteel',6))
        if q==0:
            screenwipers(C,B,q,(-.92,.06),belt+.02 if low else 1.34,.80,.16); cockpit(C,Z,1.05,1.05,fy+.88 if low else 1.42,(-.62,0),I('#383a3d'),.75)
            C.join(seat((-.62,p['driver'][1],Z(1.45)),.50,'seatdark',back=.62)); C.join(bbox((-.62,(fy+p['driver'][1])/2-.05,Z(1.38)),(.42,p['driver'][1]-fy-.2,.42),'dark',.02))
            bus_floor(C,Z,fy,1.19,.35,L-.08,dn,step=fy if low else .44); wheelbox(C,Z,uf,fy,1.20,.62,.62 if low else .34); wheelbox(C,Z,ur,fy,1.20,.62,.62 if low else .34)
            for s in seats: C.join(bucket((s[0],s[1],Z(s[2])),I('#2f5a8c' if low else '#7a3a30',.85),w=.42,back=.55,floor=min(fy,s[1]-.3)))
            rl=RAILM; pst=[(1,b+.08) for a,b in dn]+[(1,a-.08) for a,b in dn[1:]]+[(-1,4.4),(-1,7.0),(1,7.4)]
            C.join(strap_rails(L,.42,2.36,2.0,L-.9,rl,pst,fy))
            C.join(bbox((-.62,(fy+2.2)/2,Z(1.98)),(1.10,2.2-fy,.03),I('#b9b6ab'),.005)); C.join(quad((-1.1,1.3,Z(1.998)),(-.12,1.3,Z(1.998)),(-.12,2.1,Z(1.998)),(-1.1,2.1,Z(1.998)),'gloss',(0,0,1)))
            for u in np.arange(2.6,L-1,1.6):
                for sg in (-1,1): C.join(bbox((sg*.62,H-.02,Z(u)),(.14,.04,1.2),'lampin',.012))
            for sg in (1,-1):
                P=[B.side(u,2.50)[0]*[sg,1,1]+[sg*.006,0,0] for u in np.linspace(.6,L-.4,14)]; C.join(tube(P,.010,'black',4).tag('noao'))
    p['extra']=ex; p['meta']=dict(doorKind='folding'); return big(p,q)
DEF['citybus']=lambda q:citybus(q); DEF['trolleybus']=lambda q:citybus(q,True)

# ═══════════════════════════ modern low-floor tram, white / blue / yellow
def tram_modern(q):
    L=16.0; hl=L/2; Z=lambda u:u-hl; fy=.42; H=3.15
    F=[(.24,.55),(.45,.30),(.75,.08),(1.0,.0),(1.25,.03),(1.45,.16),(2.55,.98),(H,1.35)]; Rr=[(y,L-u) for y,u in F]
    body=dict(y0=.24,H=[(0,H-.05),(1.6,H),(L-1.6,H),(L,H-.05)],W=[(.24,1.17),(.5,1.225),(1.2,1.25),(2.4,1.21),(H,1.12)],F=F,R=Rr,rcf=.62,rcr=.62,bowf=.35,bowr=.35,er=.22,crown=.05,taper=[(0,.84),(1,.94),(2,.99),(2.8,1),(L-2.8,1),(L-2,.99),(L-1,.94),(L,.84)],spine=2.0,extra=(1.0,1.08))
    dn=[(2.35,3.10,1),(5.6,6.95,2),(9.05,10.40,2),(12.9,13.65,1)]; yb,yt=1.06,2.46
    dR=[dict(name=f'sD{i}',u0=a,u1=b,y0=.36,y1=2.50,leaves=n,win=(.06,.62,2.40),wr=.06,mat=('#f1c62d',0,.3,0,0)) for i,(a,b,n) in enumerate(dn)]
    wR=[(3.24,yb,4.32,yt),(4.40,yb,5.48,yt),(7.07,yb,7.98,yt),(8.04,yb,8.94,yt),(10.52,yb,11.62,yt),(11.70,yb,12.78,yt),(13.78,yb,14.5,yt)]
    wL=[(2.05+k*1.56,yb,2.05+(k+1)*1.56-.07,yt) for k in range(8)]
    side=[('gloss',[(1.75,yb-.06),(L-1.45,yb-.06),(L-1.45,yt+.12),(1.75,yt+.12)]),('paint2',[(-1,.1),(L+1,.1),(L+1,.62),(-1,.62)]),(('#f1c62d',0,.32,0,0),[(-1,.62),(L+1,.62),(L+1,.70),(-1,.70)]),
          ('paint2',[(L-3.4,.6),(L-2.4,.6),(L-1.2,3.3),(L-2.0,3.3)]),(('#f1c62d',0,.32,0,0),[(L-3.62,.6),(L-3.42,.6),(L-2.02,3.3),(L-2.2,3.3)])]
    end=lambda f:[dict(poly=[(-.5,.1),(2,.1),(2,.62),(-.5,.62)],mat='paint2',r=0),dict(poly=[(-.5,.62),(2,.62),(2,.70),(-.5,.70)],mat=('#f1c62d',0,.32,0,0),r=0),dict(poly=[(-.5,1.24),(.92,1.24),(1.02,1.7),(.94,2.90),(-.5,2.92)],mat='gloss',r=.12),dict(poly=[(-.5,1.30),(.86,1.30),(.95,1.7),(.88,2.46),(-.5,2.48)],mat='glass',d=.006,r=.10),dict(poly=[(.50,.80),(.98,.92),(.98,1.08),(.56,.98)],mat='headdark',d=.02,r=.04)]
    seats=[]
    for u in (4.0,4.75,7.3,8.1,8.75,10.9,11.6,12.35): seats.append((-.92,fy+.52,u)); seats.append((-.48,fy+.52,u))
    for u in (4.0,4.75,7.5,8.3,11.0,11.8): seats.append((.92,fy+.52,u))
    seats+=[(x,fy+.62,14.2) for x in (-.7,-.25,.25,.7)]
    p=dict(L=L,mat='paint',body=body,side=side,doorsR=dR,winR=wR,winL=wL,front=end(1),rear=end(0),wr=.05,sidex=.55,sideth=.42,fmid=2.6,rmid=L-2.6,interior=dict(u0=.4,u1=L-.4,fy=fy,split=yb,low=I('#a7aaa8'),high=I('#e6e5de'),t=.05),
      seats=seats+[(.1,fy,u,0,'standing') for u in (3.4,5.2,6.3,7.9,9.6,10.9,13.0)],wheels=[],driver=(0,fy+.86,2.0),headl=(.74,.95,.25),taill=(.74,.95),height=3.6)
    def ex(p_,q,A,C,B):
        for sg_,f,end_ in ((-1,B.front,'front'),(1,B.rear,'rear')):
            for s_ in (1,-1):
                for x,y,r,m in ((.62,.885,.05,'headlens' if sg_<0 else 'brake'),(.76,.94,.05,'headlens' if sg_<0 else 'tail'),(.90,1.0,.036,'ind')):
                    a,n=f(x,y); a=a*[s_,1,1]; mm=m if not(m=='ind' and s_<0) else MATS['ind'][:4]+(4,)
                    C.join(lathe([(r,-.03),(r,.006),(r*.7,.018),(0,.022)],mm,(14,8,4)[q],'z',sharp=2).xf(np.diag([1,1,float(sg_)]),tuple(a)))
            if q<2:
                card_quad(C,B,end_,-.78,-.36,2.56,2.80,'routeg',.014); card_quad(C,B,end_,-.32,.78,2.58,2.78,'dest',.014)
            C.join(bbox((0,.46,sg_*(hl-.18)),(.5,.16,.2),'black',.03 if q==0 else 0))
        g=('#dfe0dd',0,.5,0,0)
        for u,l in ((3.6,2.0),(8.0,2.6),(12.4,2.0)): C.join(bbox((0,H+.18,Z(u)),(1.8,.30,l),g,.06 if q==0 else 0))
        for sg in (-1,1): C.join(bbox((sg*1.02,H+.12,0),(.05,.26,L-4.2),'paint2',.015 if q==0 else 0))
        pz=Z(6.1); m=('#5a5d60',0,.45,.6,0); w=.022 if q==0 else .03; s4=(6,4,3)[q]; top=5.62
        C.join(bbox((0,H+.10,pz),(1.1,.06,1.0),'darksteel',.01 if q==0 else 0)); C.join(tube([(0,H+.15,pz-.3),(0,H+1.15,pz+1.15)],w*1.7,m,s4)); C.join(tube([(0,H+1.15,pz+1.15),(-.30,top-.08,pz-.15)],w,m,s4)).join(tube([(0,H+1.15,pz+1.15),(.30,top-.08,pz-.15)],w,m,s4))
        for z in (-.25,.0): C.join(tube([(-.92,top-.16,pz+z),(-.70,top-.02,pz+z),(-.5,top,pz+z),(.5,top,pz+z),(.70,top-.02,pz+z),(.92,top-.16,pz+z)],w,'darksteel',s4))
        if q==0:
            mirrors_big(C,B,1.55,2.2,0,.30,.14,.16,-.12); screenwipers(C,B,0,(-.50,.10),1.34,.10,.62)
            bus_floor(C,Z,fy,1.19,.8,L-.8,[(a,b) for a,b,n in dn],I('#5b6064',.9),step=fy)
            for s in seats: C.join(bucket((s[0],s[1],Z(s[2])),I('#2456a0',.8),w=.42,back=.56,floor=fy))
            for u in (3.0,13.0): pass
            C.join(strap_rails(L,.40,2.40,3.2,13.6,I('#f0c12c',.4),[(1,b+.06) for a,b,n in dn[:3]]+[(1,a-.06) for a,b,n in dn[1:]]+[(-1,6.2),(-1,9.8)],fy))
            C.join(bbox((0,1.6,Z(2.28)),(2.3,2.36,.03),I('#cfd2d0'),.005)); C.join(quad((-1.0,1.35,Z(2.30)),(.55,1.35,Z(2.30)),(.55,2.4,Z(2.30)),(-1.0,2.4,Z(2.30)),'gloss',(0,0,1)))
            cockpit(C,Z,1.55,.88,1.24,(0,0),I('#3a3d40'),.75); C.join(seat((0,fy+.86,Z(2.0)),.5,'seatdark')); C.join(bbox((0,fy+.35,Z(1.95)),(.4,.6,.4),'dark',.02))
            for u in np.arange(3.2,13.6,1.7):
                for sg in (-1,1): C.join(bbox((sg*.5,H-.05,Z(u)),(.12,.03,1.5),'lampin',.01))
    p['extra']=ex
    def bog(q):
        s=Soup()
        for z in (-.9,.9):
            for sg in (-1,1): s.join(lathe([(.1,sg*.06),(.24,sg*.05),(.27,0),(.31,0),(.31,sg*.11),(.33,sg*.115),(.33,sg*.14),(.1,sg*.14)],'darksteel',(20,8,6)[q],'x',(sg*.76,.31,z)))
        for sg in (-1,1): s.join(bbox((sg*.96,.30,0),(.10,.20,2.2),'under',.03 if q==0 else 0))
        s.join(bbox((0,.27,0),(1.4,.16,.5),'under',0)); return s
    p['parts0']=lambda q:[('bogieF',bog(q),(0,0,Z(3.9))),('bogieB',bog(q),(0,0,Z(12.1)))]
    p['meta']=dict(bogies=[Z(3.9),Z(12.1)],doorKind='sliding',pantograph=5.62); return big(p,q)
DEF['tram_modern']=tram_modern

# ═══════════════════════════ trucks
def cab_over(L,cab_u1,H,W,y0,F,**k):
    """forward-control cab as a short shell of length cab_u1 sitting at the front of a vehicle of length L"""
    return None
def truck(q,kind):
    """bonnetless / bonneted lorries: the shell is the CAB only; the rest is built as solids"""
    bon=kind=='flatbed'
    if kind=='flatbed': L,cu,H,W=6.40,2.62,2.16,1.05; uf,ur,r,tr=1.25,4.95,.455,.80
    elif kind=='tipper': L,cu,H,W=6.90,1.95,2.62,1.20; uf,ur,r,tr=1.35,4.95,.50,.96
    elif kind=='garbage': L,cu,H,W=8.10,1.95,2.70,1.22; uf,ur,r,tr=1.35,5.35,.50,.98
    else: L,cu,H,W=7.60,2.70,2.62,1.20; uf,ur,r,tr=1.35,5.15,.50,.98
    hl=L/2; Z=lambda u:u-hl
    if bon:
        body=dict(y0=.80,H=[(0,H),(cu,H)],W=[(.80,.80),(1.05,.86),(1.45,.88),(1.52,.87),(H,.76)],F=[(.80,.16),(.95,.06),(1.20,.04),(1.36,.12),(1.44,.40),(1.50,1.28),(2.02,1.50),(H,1.66)],R=[(.80,cu),(H,cu-.05)],rcf=.22,rcr=.10,bowf=.10,bowr=.01,er=.12,crown=.05,taper=[(0,.72),(.6,.80),(1.35,1.0),(3,1.0)],extra=(1.42,))
        front=[dict(poly=[(-.5,.92),(.50,.92),(.50,1.26),(-.5,1.26)],mat='black',d=.03,r=.05),dict(poly=[(.05,1.56),(.76,1.56),(.70,2.0),(.05,2.0)],mat='glass',d=.008,r=.06,rub=.025)]
        du=(1.52,2.42); dw=[[(1.72,1.52),(2.34,1.52),(2.34,1.98),(1.80,1.98)]]; dy0=.90
    else:
        body=dict(y0=.62,H=[(0,H),(cu,H)],W=[(.62,W-.04),(.9,W),(1.5,W),(H,W-.10)],F=[(.62,.10),(.80,.0),(1.40,.0),(1.50,.02),(2.35,.14),(H,.24)],R=[(.62,cu),(H,cu)],rcf=.18,rcr=.06,bowf=.08,bowr=.01,er=.12,crown=.05,extra=(1.44,))
        front=[dict(poly=[(-.5,.92),(.62,.92),(.62,1.30),(-.5,1.30)],mat='black',d=.03,r=.04),dict(poly=[(-.5,1.52),(W-.17,1.52),(W-.21,2.30),(-.5,2.32)],mat='glass',d=.01,r=.08,rub=.03)]
        du=(.42,1.34); dw=[(.52,1.52,1.24,2.26)]; dy0=.86
    if kind=='fire': dw=dw+[(1.62,1.52,2.42,2.26)]
    nm={'garbage':'paint','fire':'paint','tipper':'paint','flatbed':'paint'}[kind]
    doors=[dict(name='cabF',u0=du[0],u1=du[1],y0=dy0,y1=H-.16)]
    arches=[] if bon else [(uf,.62)]
    p=dict(L=L,mat='paint',body=body,front=front,doorsL=doors,doorsR=doors,winL=dw,winR=dw,arches=tuple(arches),Ra=.62,ay=r+.06,r=r,lip=.02,lipm='black',sidex=.35,sideth=.30,fmid=cu*.75,rmid=cu*.75,
      rear=[dict(poly=[(-.5,H-.72),(.6,H-.72),(.6,H-.28),(-.5,H-.28)],mat='glass',d=.008,r=.05,rub=.02)],interior=dict(u0=.06 if not bon else 1.30,u1=cu-.02,fy=dy0,split=1.5,low='trim',high='trimlight',t=.04),
      wheels=[(sg*tr,uf,'wheel',r,.24,'truck',1) for sg in (1,-1)]+[(sg*(tr+.02),ur,'wheelD',r,.23,'truck',0) for sg in (1,-1)],
      driver=(-.44 if bon else -.60,1.28 if bon else 1.46,2.12 if bon else 1.12),steer=(-.44,1.44,1.74,.23,40,3) if bon else (-.60,1.66,.72,.25,62,2),headl=(.70,1.05) if bon else (.88,.82),taill=(.95,.90),height=max(H,{'flatbed':2.3,'tipper':2.7,'garbage':3.25,'fire':2.95}[kind]),
      seats=[(.44 if bon else .60,1.28 if bon else 1.46,2.12 if bon else 1.12)])
    fr=('#2a2c2e',0,.7,.1,0)
    def rbox(C,c,s,m,b=.02): C.join(bbox(c,s,m,b if q==0 else 0))
    def ex(p_,q,A,C,B):
        for sg in (-1,1): rbox(C,(sg*.40,.66,Z((uf+L)/2-.2)),(.09,.20,L-uf+.2),fr,0)
        for u in (uf,ur): C.join(tube([(-tr,r,Z(u)),(tr,r,Z(u))],.075,'under',(8,5,3)[q]))
        rbox(C,(0,.62,Z(uf)),(.7,.4,.9),'under',0)
        if q<2: rbox(C,(sg*.78,.72,Z(uf+1.75)),(.45,.42,.85),('#4b4e50',0,.5,.4,0),.08); rbox(C,(.78,.72,Z(uf+1.75)),(.40,.36,.65),'black',.03)
        # bumper, lamps
        if bon:
            rbox(C,(0,.72,Z(.0)),(1.80,.20,.06),('#d9d6cc',0,.5,0,0),.02)
            for sg in (-1,1):
                # separate front wings
                n=(12,7,4)[q]; a=np.linspace(math.pi*1.02,-.12,n+1); R=.60; pr=[(Z(uf)+R*math.cos(t)*1.12,r+.08+R*math.sin(t)*.92) for t in a]; pi=[(z*1+(Z(uf)-z)*.05,y-.03) for z,y in pr[::-1]]
                C.join(extrude(pr+pi,sg*.62,sg*1.08,'paint','x',smooth=1.0)); P=[(sg*1.08,y,z) for z,y in pr]; C.join(tube(P,.018,'paint',(6,4,3)[q],caps=False))
                C.join(extrude([(z,y) for z,y in pr if y>r+.05]+[(pr[-1][0],r+.05),(pr[0][0],r+.05)],sg*.615,sg*.635,'under','x'))
                l=Soup(); c=(sg*.80,1.06,Z(uf)-.66)
                if q==0:
                    l=lathe([(.03,-.20),(.09,-.12),(.115,0),(.112,.02),(.10,.02)],'paint',18,'z').join(lathe([(.10,.018),(.06,.035),(0,.04)],'headlens',18,'z',sharp=3))
                else: l=lathe([(.03,-.18),(.115,0),(0,.02)],'headlens',8,'z')
                C.join(l.xf(np.diag([1,1,-1.]),c)); C.join(bbox((sg*.80,1.24,Z(uf)-.60),(.07,.05,.07),'ind' if sg>0 else MATS['ind'][:4]+(4,),.015 if q==0 else 0))
                rbox(C,(sg*.90,.72,Z(2.15)),(.30,.05,.95),'black',.01)
        else:
            rbox(C,(0,.70,Z(.02)),(2*W-.06,.30,.16),('#e2dfd4',0,.5,0,0) if kind!='fire' else ('#efece2',0,.4,0,0),.04)
            for sg in (-1,1):
                a=(sg*.86,.72,Z(-.055))
                C.join(lathe([(.10,-.02),(.10,.012),(.085,.014)],'black',(18,8,5)[q],'z').join(lathe([(.085,.012),(.05,.026),(0,.03)],'headlens',(18,8,5)[q],'z',sharp=3)).xf(np.diag([1,1,-1.]),a))
                rbox(C,(sg*1.07,.72,Z(-.05)),(.10,.09,.03),'ind' if sg>0 else MATS['ind'][:4]+(4,),.01)
                rbox(C,(sg*(W-.12),.60,Z(uf-.62)),(.22,.05,.4),'black',.01)
        plate(C,B,'front',.72 if not bon else .72,q=q,out=.17 if not bon else .16) if not bon else C.join(quad((.26,.665,Z(-.035)),(-.26,.665,Z(-.035)),(-.26,.777,Z(-.035)),(.26,.777,Z(-.035)),'plate',(0,0,-1),uv=(0,0,1,1)))
        mirrors_big(C,B,du[0]+.02,1.85 if not bon else 1.72,q,.34,.18,.24,-.10)
        for sg in (-1,1):
            rbox(C,(sg*.92,.82,Z(L-.05)),(.30,.10,.05),'brake',.01); rbox(C,(sg*1.04,.82,Z(L-.045)),(.07,.10,.05),'ind' if sg>0 else MATS['ind'][:4]+(4,),.01)
            n=(8,5,3)[q]; a=np.linspace(math.pi,0,n+1); R=r+.10; C.join(extrude([(Z(ur)+R*math.cos(t),r+R*math.sin(t)) for t in a]+[(Z(ur)+(R-.03)*math.cos(t),r+(R-.03)*math.sin(t)) for t in a[::-1]],sg*(tr-.42),sg*(tr+.14),'black','x',smooth=1)) if kind!='flatbed' else rbox(C,(sg*.95,.55,Z(ur+.62)),(.40,.42,.02),'rubber',0)
        z=Z(L)+.02; C.join(quad((-.26,.60,z),(.26,.60,z),(.26,.712,z),(-.26,.712,z),'plate',(0,0,1),uv=(0,0,1,1))); rbox(C,(0,.66,Z(L-.02)),(2.0,.16,.06),fr,0)
        if q==0:
            screenwipers(C,B,0,(-.62,.06) if bon else (-.92,.02),1.585 if bon else 1.54,.50 if bon else .75,.12)
            if bon:
                C.join(extrude([(Z(1.36),1.0),(Z(1.36),1.50),(Z(1.62),1.52),(Z(1.70),1.44),(Z(1.66),1.30)],-.80,.80,'paintin','x',smooth=.7)); C.join(bbox((0,1.20,Z(2.18)),(1.45,.14,.45),'seatbrown',.05)); C.join(bbox((0,1.52,Z(2.46)),(1.45,.50,.12),'seatbrown',.05)); C.join(quad((-.84,.92,Z(2.56)),(.84,.92,Z(2.56)),(.84,.92,Z(1.36)),(-.84,.92,Z(1.36)),'floor',(0,1,0)))
                for y in np.linspace(.96,1.22,6): C.join(tube([B.front(x,y)[0]+[0,0,-.0] for x in np.linspace(-.48,.48,5)],.012,'paint',5))
            else:
                cockpit(C,Z,.70,W-.09,1.50,(-.60,0),'dashgrey',.6); 
                for x in (-.60,.60): C.join(seat((x,1.46,Z(1.12)),.5,'seatdark',back=.62)); C.join(bbox((x,1.14,Z(1.05)),(.42,.45,.42),'dark',.02))
                C.join(quad((-W+.05,.90,Z(cu-.03)),(W-.05,.90,Z(cu-.03)),(W-.05,.90,Z(.1)),(-W+.05,.90,Z(.1)),'floor',(0,1,0)))
                for y in np.linspace(.96,1.26,6): C.join(tube([B.front(x,y)[0] for x in np.linspace(-.60,.60,5)],.011,'black' if kind!='tipper' else 'paint',5))
            if kind=='fire':
                C.join(bbox((0,1.35,Z(2.35)),(2.1,.14,.46),'seatdark',.04)); C.join(bbox((0,1.7,Z(2.60)),(2.1,.55,.10),'seatdark',.04))
        if kind=='flatbed':
            u0,u1=2.74,L; zc=Z((u0+u1)/2); ln=u1-u0; rbox(C,(0,1.02,zc),(2.24,.10,ln),'woodgrey',.01); 
            for sg in (-1,1): rbox(C,(sg*.55,.90,zc),(.10,.16,ln),'wood',0)
            for sg in (-1,1):
                for k in range(3): rbox(C,(sg*1.12,1.16+k*.155,zc),(.045,.145,ln),'paint2' if k!=1 else 'paint2',.008)
                if q==0:
                    for u in np.linspace(u0+.3,u1-.3,5): C.join(bbox((sg*1.15,1.30,Z(u)),(.025,.50,.06),'darksteel',.004))
            for u in (u0+.02,u1-.02):
                for k in range(3 if u>4 else 4): rbox(C,(0,1.16+k*.155,Z(u)),(2.20,.145,.045),'paint2',.008)
            if q<2: # a load of watermelon crates and sacks: late August
                rng=np.random.default_rng(3)
                for i in range(3):
                    for j in range(2): rbox(C,(-.62+j*1.2,1.28,Z(3.35+i*.95)),(1.0,.40,.80),('#a07a4c',0,.9,0,0),.01)
                for k in range(70 if q==0 else 16): 
                    c=(rng.uniform(-.95,.95),1.52+rng.uniform(-.03,.10),Z(rng.uniform(3.0,5.6))); rr=rng.uniform(.11,.15); C.join(lathe([(0,-rr*1.1),(rr*.7,-rr*.8),(rr,0),(rr*.7,rr*.8),(0,rr*1.1)],[('#2f5a2c',0,.4,0,0),('#4d7a3a',0,.4,0,0),('#3a6a35',0,.4,0,0)][k%3],8 if q==0 else 5,'x',c,sharp=3))
        elif kind=='tipper':
            u0,u1=2.10,L+.05; z0,z1=Z(u0),Z(u1); m='paint'; w=1.18; yb,yt=1.18,2.10
            rbox(C,(0,yb,(z0+z1)/2),(2*w,.08,z1-z0),m,.01)
            for sg in (-1,1): C.join(extrude([(sg*(w-.02),yb),(sg*(w+.06),yt),(sg*(w+.0),yt),(sg*(w-.08),yb)],z0,z1,m,'z')); rbox(C,(sg*(w+.05),yt,(z0+z1)/2),(.12,.08,z1-z0+.04),m,.015)
            for sg in (-1,1):
                for k in range(6 if q==0 else 3): rbox(C,(sg*(w+.055),(yb+yt)/2,z0+(k+.5)*(z1-z0)/(6 if q==0 else 3)),(.09,yt-yb,.09),m,.01)
            rbox(C,(0,(yb+yt)/2+.12,z0),(2*w+.08,yt-yb+.24,.06),m,.01); rbox(C,(0,(yb+yt)/2,z1),(2*w+.02,yt-yb,.06),m,.01); rbox(C,(0,yt+.22,z0-.30),(2*w,.05,.66),m,.01)
            n=(12,6,3)[q]; G=np.array([[(x,1.80+.28*math.cos(x*1.2)*math.cos(z*1.0)+.05*math.sin(x*7+z*5),z) for x in np.linspace(-w+.02,w-.02,n)] for z in np.linspace(z0+.05,z1-.05,n)]); C.join(orient(grid_soup(G,('#cdb486',0,.97,0,0)),(0,-5,0)))
            C.join(tube([(0,.75,Z(3.0)),(0,1.12,Z(3.6))],.08,'steel',(10,5,3)[q]))
        elif kind=='garbage':
            u0,u1=2.20,L-1.35; zc=Z((u0+u1)/2); ln=u1-u0
            C.join(extrude([(-1.20,1.0),(-1.22,1.4),(-1.18,2.85),(-1.02,3.08),(1.02,3.08),(1.18,2.85),(1.22,1.4),(1.20,1.0)],Z(u0),Z(u1),'paint2','z',smooth=.9))
            for k in range(5 if q==0 else 2): u=u0+.15+k*(ln-.3)/(4 if q==0 else 1); C.join(extrude([(-1.235,1.0),(-1.255,1.4),(-1.21,2.87),(-1.04,3.115),(1.04,3.115),(1.21,2.87),(1.255,1.4),(1.235,1.0)],Z(u)-.045,Z(u)+.045,'paint2','z',smooth=.9))
            C.join(extrude([(Z(u1),1.0),(Z(u1),3.10),(Z(L-.75),3.14),(Z(L-.18),2.55),(Z(L-.12),1.75),(Z(L-.45),1.05),(Z(L-.8),.86)],-1.20,1.20,'paint2','x',smooth=.5)); C.join(extrude([(Z(L-.38),1.10),(Z(L-.09),1.72),(Z(L-.09),1.30),(Z(L-.30),1.05)],-1.02,1.02,'black','x'))
            for sg in (-1,1): C.join(tube([(sg*1.24,2.9,Z(u1+.1)),(sg*1.24,1.6,Z(L-.45))],.045,'steel',(8,5,3)[q])); rbox(C,(sg*.95,.62,Z(L-.28)),(.42,.04,.36),'darksteel',.008)
            if q<2:
                for sg in (1,-1):
                    x=sg*1.262; a,b=(Z(5.6),Z(3.0)) if sg>0 else (Z(3.0),Z(5.6)); y0_=1.72; C.join(quad((x,y0_,a),(x,y0_,b),(x,y0_+.34,b),(x,y0_+.34,a),('#4c8a4a',.5,.35,0,30),(sg,0,0),uv=RECT('garbage')))
            C.join(lathe([(.09,0),(.09,.09),(.05,.13),(0,.14)],('#e08a1e',0,.2,0,8),(12,6,4)[q],'y',(0,H+.05,Z(.9))))
        else: # fire engine
            u0,u1=2.72,L-.05; zc=Z((u0+u1)/2); ln=u1-u0; rbox(C,(0,1.72,zc),(2.42,1.75,ln),'paint',.05); 
            for sg in (-1,1):
                for k in range(4): rbox(C,(sg*1.215,1.72 if k not in (1,2) else 2.02,Z(u0+.62+k*1.16)),(.03,1.45 if k not in (1,2) else .90,1.04),('#b9bcbe',0,.35,.8,0),.01)
                if q==0:
                    for k in range(4):
                        for j in range(9): 
                            yy=1.05+j*.16
                            if k in (1,2) and yy<1.62: continue
                            C.join(bbox((sg*1.232,yy,Z(u0+.62+k*1.16)),(.008,.012,1.02),'darksteel',0))
                C.join(bbox((sg*1.21,2.72 if 0 else 1.02,Z(1.5)),(.012,.16,2.2),'paint2',0)) if 0 else None
                t=patch(B,'side',[(.14,1.22),(2.66,1.22),(2.66,1.40),(.14,1.40)],'paint2',.006,sel=lambda s:s.P[:,:,0].mean(1)>.6); C.join(t if sg>0 else t.mirror())
            if q<2:
                for sg in (1,-1):
                    x=sg*1.225; a,b=(Z(L-.4),Z(3.2)) if sg>0 else (Z(3.2),Z(L-.4)); C.join(quad((x,2.50,a),(x,2.50,b),(x,2.60+.02,b),(x,2.62,a),'paint2',(sg,0,0))); x=sg*(W+.012); a,b=(Z(1.28),Z(.48)) if sg>0 else (Z(.48),Z(1.28)); C.join(quad((x,.98,a),(x,.98,b),(x,1.18,b),(x,1.18,a),('#b3201b',1,.3,0,30),(sg,0,0),uv=RECT('fire101')))
            # ladder on the roof, hose reel, beacons
            for sg in (-1,1): C.join(tube([(sg*.28+.35,2.80,Z(2.2)),(sg*.28+.35,2.80,Z(L))],.028,'alu',(6,4,3)[q]))
            for k in range(14 if q==0 else 4): C.join(tube([(.07,2.80,Z(2.4)+k*(L-2.7)/(14 if q==0 else 4)),(.63,2.80,Z(2.4)+k*(L-2.7)/(14 if q==0 else 4))],.016,'alu',(5,3,3)[q]))
            C.join(tube([(-.55,2.78,Z(3.2)),(-.55,2.78,Z(7.0))],.09,('#3b3d3f',0,.6,0,0),(10,6,4)[q]))
            rbox(C,(0,H+.09,Z(.75)),(1.7,.05,.22),'black',.01)
            for sg in (-1,1): rbox(C,(sg*.56,H+.18,Z(.75)),(.52,.15,.24),'beacon',.04)
    p['extra']=ex
    # the Shell is only cu long: feed Shell with its own length but output space of the full vehicle
    return big_offset(p,q,cu,L)
def big_offset(p,q,cu,L):
    """Shell() centres z on L/2 with L = full vehicle length, so R() of the cab simply ends at cu."""
    return big(p,q)
for k in ('flatbed','tipper','garbage','fire'): DEF[k]=(lambda k:lambda q:truck(q,k))(k)
