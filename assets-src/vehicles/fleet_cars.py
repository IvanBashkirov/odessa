# Archetypes of passenger cars (generic: no badges).
from cars import *

def plate(C,B,end,y,x=0,tilt=0,w=.52,h=.112,q=0,out=.012):
    if q==2: return
    p,n=(B.front if end=='front' else B.rear)(x,y); z=p[2]; sg=-1 if end=='front' else 1; z+=sg*out
    # the face may lean: take the most protruding of the top and bottom edge
    z=(min if sg<0 else max)([ (B.front if sg<0 else B.rear)(x,yy)[0][2] for yy in (y-h/2,y,y+h/2)])+sg*out
    if q==0: C.join(bbox((x,y,z),(w+.02,h+.02,.012),'black',.003))
    a,b=(x+w/2,x-w/2) if sg<0 else (x-w/2,x+w/2); zz=z+sg*.0075
    C.join(quad((a,y-h/2,zz),(b,y-h/2,zz),(b,y+h/2,zz),(a,y+h/2,zz),'plate',(0,0,sg),uv=(0,0,1,1)))

def bars_h(C,B,x0,x1,ys,m='chrome',t=.007,out=.0,end='front',n=6):
    for y in ys:
        P=[(B.front if end=='front' else B.rear)(x,y)[0]+np.array([0,0,(-1 if end=='front' else 1)*out]) for x in np.linspace(x0,x1,n)]
        C.join(tube(P,t,m,4,caps=False))

DEF={}

# ─────────────────────────── classic Soviet boxy sedan
def ex_zhig(p,q,A,C,B,G):
    L=p['L']
    for x in () if p.get('moskvich') else (.655,.49) if p.get('quad') else (.60,): A.join(rlamp(B,x,.655,.083 if p.get('quad') else .098,q))
    if q<2:
        A.join(bumper(B,.44,.10,.045,'chrome',.045,u1=.52,q=q,rubber=q==0)); A.join(bumper(B,.44,.10,.045,'chrome',.045,u0=L-.52,q=q,rubber=q==0))
        plate(C,B,'front',.44,q=q,out=.105); plate(C,B,'rear',.60 if not p.get('estate') else .60,q=q)
    if q==0:
        A.join(bbox((.42,.44,-L/2-.045),(.035,.17,.05),'rubber',.012)); A.join(bbox((.42,.44,L/2+.045),(.035,.17,.05),'rubber',.012))
        # chrome belt strip + rub strip
        for y,h,m in ((.60,.022,'chrome'),):
            us=np.linspace(.30,L-.30,26); P=[];N=[]
            for u in us:
                if min(abs(u-p['uf']),abs(u-p['ur']))<0: continue
                a,n=B.side(u,y); P.append(a); N.append([1,0,0])
            A.join(sweep(P,[(0,-h/2),(.009,-h/3),(.009,h/3),(0,h/2)],m=m,side=N).tag('noao'))
        if p.get('moskvich'):
            bars_h(C,B,-.36,.36,np.linspace(.59,.72,4),t=.009,out=.0)
            A.join(patch(B,'front',[(.40,.58),(.715,.58),(.715,.735),(.40,.735)],'lens',.003,r=.03,th=.02,sel=lambda s:s.P[:,:,2].mean(1)<-L/2+1.0))
            A.join(tubesurf(B,[(x,y) for x,y in ((.39,.57),(.725,.57),(.725,.745),(.39,.745),(.39,.57))],'front',.010,'chrome',off=.004,seg=5))
        else: bars_h(C,B,-.40,.40,np.linspace(.585,.725,8),out=.004)
        A.join(tube([B.front(x,y)[0]+[0,0,-.006] for x,y in ((0,.567),(.42,.567),(.42,.745),(0,.745))],.009,'chrome',6))
        for u in (1.72,2.62) : 
            if u<p['doors'][1][1][2][0]+.2: pass
        a,n=B.side(2.05,.80); A.join(handle(a,n)); a,n=B.side(2.86,.80); A.join(handle(a,n))
        a,n=B.side(1.42,.93); A.join(mirror((.70,.93,1.50-L/2),0,'chrome',.13,.095))
        C.join(wiper(G,-.05,1.24)).join(wiper(G,-.55,1.24,.40))
        C.join(tube([B.top(-.62,1.05)[0],B.top(-.62,1.05)[0]+[0.02,.75,.32]],.004,'chrome',4))
        # drip rail
        A.join(tube([(float(lin(G_W(p))(1.375))+.0,1.375,u-L/2) for u in np.linspace(1.75,p['gh']['R'][-1][1]-.12,8)],.010,'chrome',5))
def G_W(p): return p['gh']['W']

def zhiguli(estate=False,quad=False):
    L=4.06; e=estate
    Rg=[(.86,3.40),(1.40,2.98)] if not e else [(.86,L-.09),(1.40,L-.42)]
    H=[(0,.80),(.12,.835),(1.2,.895),(1.6,.915),(3.3,.91),(L-.12,.875),(L,.85)] if not e else [(0,.80),(.12,.835),(1.2,.895),(1.6,.915),(L,.90)]
    p=dict(L=L,uf=.70,ur=3.12,r=.292,tw=.165,track=1.34,Ra=.345,ay=.30,wheel='steel',estate=e,quad=quad,chromews=True,rubberout=False,
      body=dict(y0=.23,H=H,W=[(.23,.735),(.33,.775),(.56,.803),(.615,.805),(.80,.79),(.915,.75)],F=[(.23,.13),(.36,.075),(.55,.05),(.80,.075),(.92,.10)],R=[(.23,L-.13),(.40,L-.06),(.62,L-.045),(.92,L-.075)],rcf=.10,rcr=.09,bowf=.035,bowr=.02,er=.035,crown=.022,extra=(.60,)),
      gh=dict(y0=.875,H=[(1.2,1.375),(1.8,1.40),(2.5,1.405),(3.1,1.39),(4.1,1.365 if not e else 1.395)],W=[(.875,.745),(1.32,.60),(1.38,.585)],F=[(.875,1.19),(1.34,1.66),(1.38,1.70)],R=Rg,rcf=.09,rcr=.10,bowf=.08,bowr=.05,er=.055,crown=.04),
      doors=[('doorF',[(1.36,.30),(1.32,.62),(1.36,.90),(1.77,1.355),(2.235,1.355),(2.235,.30)]),('doorB',[(2.245,.30),(2.245,1.355),(2.80,1.355),(3.02,.93),(3.02,.74),(2.80,.55),(2.72,.42),(2.72,.30)])],
      dlo=dict(yb=.945,yt=1.325,mf=.20,mr=.20 if not e else .16,splits=[(2.24,2.24,.075),(2.94 if e else 2.93,2.80 if e else 2.80,.05)]+([] if e else [])),
      ws=(.935,1.335,.085,.075),rw=(.96,1.325,.12,.11) if not e else (.95,1.32,.11,.11),
      toplines=[[(0,1.17),(.60,1.15),(.655,1.08),(.70,.13),(.60,.11),(0,.09)]]+([] if e else [[(0,3.47),(.60,3.45),(.66,3.50),(.68,L-.09)]]),
      lines=[],
      front=[dict(poly=[(-.2,.565),(.70,.565),(.70,.75),(-.2,.75)],mat='dark',d=.03,r=.01),dict(poly=[(.60,.485),(.745,.485),(.745,.535),(.60,.535)],mat='ind',d=.0,r=.008)],
      rear=[dict(poly=[(.52,.60),(.745,.60),(.745,.73),(.52,.73)],mat='brake',r=.012),dict(poly=[(.665,.60),(.745,.60),(.745,.73),(.665,.73)],mat='ind',r=.008),dict(poly=[(.52,.60),(.575,.60),(.575,.655),(.52,.655)],mat='reverse',r=.006,lod0=1)] if not e else
           [dict(poly=[(.62,.56),(.745,.56),(.745,.82),(.62,.82)],mat='brake',r=.012),dict(poly=[(.62,.74),(.745,.74),(.745,.82),(.62,.82)],mat='ind',r=.008),dict(poly=[(.62,.56),(.745,.56),(.745,.61),(.62,.61)],mat='reverse',r=.006,lod0=1)],
      cabin=(.30,2.98),dash=(1.66,.90),hip=(.53,2.13),bench=[(.55,2.82)],seatmat='seatbrown' if quad else 'seatdark',seatmat2='seat',cardmat='trim',dashmat='dash',spokes=2,steerr=.20,headl=[(.60,.655)],taill=(.66,.66),extra=ex_zhig)
    if quad: p['front'][0]['poly']=[(-.2,.565),(.755,.565),(.755,.75),(-.2,.75)]
    return p
DEF['zhiguli']=lambda q:car(zhiguli(),q)
DEF['zhiguli_estate']=lambda q:car(zhiguli(True),q)
DEF['zhiguli_lux']=lambda q:car(zhiguli(False,True),q)

# ─────────────────────────── the Moskvich 412: straighter back, oblong headlamps, upright tail lamps in the wing tips
def moskvich():
    p=zhiguli(); L=4.12; p.update(L=L,uf=.72,ur=3.12,moskvich=True,benchk=1.62,bench=[(.53,2.74)],track=1.28,seatmat='seatbrown',seatmat2='seatbeige',headl=[(.56,.655)],taill=(.70,.70))
    p['body'].update(H=[(0,.79),(.12,.825),(1.2,.885),(1.6,.91),(3.3,.925),(L-.16,.915),(L,.90)],W=[(.23,.715),(.33,.755),(.56,.778),(.615,.782),(.80,.775),(.93,.74)],F=[(.23,.14),(.36,.09),(.55,.07),(.80,.055),(.92,.09)],R=[(.23,L-.13),(.40,L-.07),(.62,L-.055),(.92,L-.03)])
    p['gh'].update(H=[(1.2,1.42),(1.8,1.45),(2.5,1.455),(3.1,1.435),(4.1,1.40)],W=[(.875,.735),(1.32,.605),(1.43,.58)],F=[(.875,1.17),(1.36,1.60),(1.43,1.65)],R=[(.86,3.33),(1.36,3.02),(1.45,2.96)],rcr=.16)
    p['dlo']=dict(yb=.955,yt=1.365,mf=.19,mr=.19,splits=[(2.22,2.22,.075),(2.90,2.80,.04)]); p['ws']=(.945,1.375,.085,.075); p['rw']=(.97,1.37,.13,.12)
    p['doors']=[('doorF',[(1.34,.30),(1.30,.62),(1.34,.90),(1.72,1.395),(2.215,1.395),(2.215,.30)]),('doorB',[(2.225,.30),(2.225,1.395),(2.80,1.395),(3.00,.94),(3.00,.74),(2.80,.55),(2.72,.42),(2.72,.30)])]
    p['toplines']=[[(0,1.14),(.58,1.12),(.63,1.05),(.67,.13),(.57,.10),(0,.09)],[(0,3.42),(.56,3.40),(.60,3.46),(.61,L-.09)]]
    p['front']=[dict(poly=[(-.2,.565),(.735,.565),(.735,.75),(-.2,.75)],mat='dark',d=.03,r=.01),dict(poly=[(.40,.58),(.715,.58),(.715,.735),(.40,.735)],mat='reflector',d=.022,r=.03),dict(poly=[(.60,.485),(.72,.485),(.72,.535),(.60,.535)],mat='ind',d=.0,r=.008)]
    p['rear']=[dict(poly=[(.635,.58),(.735,.58),(.735,.86),(.655,.86)],mat='brake',r=.015),dict(poly=[(.645,.75),(.735,.75),(.735,.86),(.655,.86)],mat='ind',r=.01),dict(poly=[(.54,.60),(.62,.60),(.62,.66),(.54,.66)],mat='reverse',r=.008,lod0=1)]
    return p
DEF['moskvich']=lambda q:car(moskvich(),q)

def ex_modern(p,q,A,C,B,G):
    """shared trim of 1985+ cars, driven by p['tr']"""
    t=p['tr']; L=p['L']; hl=L/2
    if q<2:
        plate(C,B,'front',t['pf'],q=q,out=.016); plate(C,B,'rear',t['pr'],q=q,out=.014)
        m=t.get('mir',(None,)); 
        if m[0]:
            u,y=m[0]; a,n=B.side(u,min(y,float(lin(p['body']['H'])(u))-.03)); a=a.copy(); a[1]=y; A.join(mirror(a-[.02,0,0],q,t.get('mirm','paint'),t.get('mirw',.18),t.get('mirh',.12)))
    if q==0:
        for poly in t.get('lens',()): A.join(patch(B,'front',poly,'lens',.002,r=.012,th=.02,sel=lambda s:s.P[:,:,2].mean(1)<-hl+1.0))
        for x,y,r in t.get('proj',()):
            pt,n=B.front(x,y); c=pt+np.array([0,0,.028]); s=lathe([(r,-.0),(r*.96,.018),(r*.7,.03),(0,.038)],'headlens',14,'z',sharp=3).xf(np.diag([1,1,-1.]),tuple(c)); A.join(s); A.join(lathe([(r*1.22,-.012),(r*1.2,.012),(r,.012)],'alu',14,'z').xf(np.diag([1,1,-1.]),tuple(c)))
        for poly in t.get('rlens',()): pass
        for (u,y) in t.get('handles',()): a,n=B.side(u,y); A.join(handle(a,n,t.get('hm','paint'),w=.15))
        w=t.get('wipe',(p['gh']['F'][0][1]+.05,))
        C.join(wiper(G,-.02,p['gh']['y0']+.045,.52,.16)).join(wiper(G,-.55,p['gh']['y0']+.045,.45,.18))
        if t.get('bars'):
            x,ys,m=t['bars']; bars_h(C,B,-x,x,ys,m,out=t.get('barout',-.012))
        if t.get('rwiper'): 
            a,n=G.rear(0.,t['rwiper']); C.join(tube([a+n*.02,G.rear(.32,t['rwiper']+.05)[0]+n*.015],.007,'black',4))
        if t.get('rub'):
            y,h,mm=t['rub'][:3]; u0,u1=t['rub'][3:5] if len(t['rub'])>3 else (.4,L-.4); P=[];N=[]
            seg=[(u0,p['uf']-p['Ra']-.03),(p['uf']+p['Ra']+.03,p['ur']-p['Ra']-.03),(p['ur']+p['Ra']+.03,u1)]
            for a0,a1 in seg:
                if a1-a0<.1: continue
                P=[B.side(u,y)[0] for u in np.linspace(a0,a1,8)]; A.join(sweep(P,[(-.004,-h/2),(.012,-h/3),(.012,h/3),(-.004,h/2)],m=mm,side=[[1,0,0]]*8).tag('noao'))
        if t.get('fin'): a,n=G.top(0,t['fin']); C.join(extrude([(a[2]-.07,a[1]-.01),(a[2]+.09,a[1]-.01),(a[2]+.08,a[1]+.055),(a[2]+.04,a[1]+.05)],-.014,.014,'paint','x').tag('noao'))
        if t.get('ant'): a,n=G.top(0,t['ant']); C.join(tube([a,a+[0,.30,.24]],.003,'black',4))
        if t.get('rails'):
            u0,u1,x=t['rails']; P=[G.top(x,u)[0]+[0,.045,0] for u in np.linspace(u0,u1,7)]; P=[G.top(x,u0-.06)[0]]+P+[G.top(x,u1+.06)[0]]; A.join(tube(P,.015,t.get('railm','black'),6))
        if t.get('exh'): 
            for x in t['exh']: C.join(lathe([(.030,-.12),(.032,.0),(.026,.0),(.024,-.10)],'steel',12,'z',(x,p['body']['y0']+.06,hl-.02)))
        if t.get('skirt'):  # bridge light
            pass

def warp_lamps(w,x0,yb,yt,xi=.0): return [(x0,yb),(w,yb+.02),(w,yt),(x0+xi,yt)]

# ─────────────────────────── 1980s hatch
def samara():
    L=4.0
    return dict(L=L,uf=.78,ur=3.24,r=.282,tw=.165,track=1.40,Ra=.345,ay=.29,wheel='steel',glass='glass',rubber=.02,lip=.006,
      body=dict(y0=.21,H=[(0,.70),(.10,.745),(.9,.86),(1.15,.885),(3.0,.93),(L,.93)],W=[(.21,.75),(.30,.79),(.52,.822),(.60,.822),(.80,.80),(.93,.77)],F=[(.21,.10),(.30,.02),(.52,.0),(.53,.045),(.72,.085)],R=[(.21,L-.10),(.32,L-.01),(.56,L),(.57,L-.05),(.93,L-.09)],rcf=.13,rcr=.12,bowf=.07,bowr=.03,er=.03,crown=.02,extra=(.525,.565)),
      gh=dict(y0=.86,H=[(1.1,1.33),(1.75,1.365),(2.4,1.37),(3.2,1.345),(4,1.31)],W=[(.86,.775),(1.30,.615),(1.37,.60)],F=[(.86,1.08),(1.33,1.78)],R=[(.86,L-.07),(1.0,L-.17),(1.33,L-.68)],rcf=.10,rcr=.10,bowf=.10,bowr=.05,er=.05,crown=.03,mid=2.3),
      doors=[('doorF',[(1.36,.27),(1.33,.60),(1.36,.87),(1.88,1.325),(2.52,1.325),(2.56,.90),(2.52,.40),(2.46,.27)])],
      dlo=dict(yb=.935,yt=1.285,mf=.20,mr=.36,splits=[(2.60,2.56,.07)]),ws=(.915,1.30,.07,.075),rw=(1.0,1.30,.10,.09),
      toplines=[[(0,1.05),(.62,1.02),(.69,.94),(.72,.13)]],
      front=[dict(poly=[(.42,.565),(.80,.575),(.80,.70),(.42,.695)],mat='reflector',d=.014,r=.01),dict(poly=[(.72,.57),(.83,.575),(.83,.70),(.72,.70)],mat='ind',d=.0,r=.008),dict(poly=[(-.2,.59),(.41,.59),(.41,.68),(-.2,.68)],mat='black',d=.025,r=.01)],
      rear=[dict(poly=[(.50,.60),(.80,.60),(.80,.80),(.50,.80)],mat='brake',r=.015),dict(poly=[(.50,.74),(.80,.74),(.80,.80),(.50,.80)],mat='ind',r=.01),dict(poly=[(.50,.60),(.62,.60),(.62,.66),(.50,.66)],mat='reverse',r=.008,lod0=1),dict(line=[(0,.585),(.80,.585)]),dict(poly=[(-.3,.62),(.47,.62),(.47,.80),(-.3,.80)],mat='plastic',r=.01,lod0=1)],
      sidemats=[('plastic',[(-.1,.2),(.42,.2),(.42,.535),(-.1,.535)]),('plastic',[(L-.38,.2),(L+.1,.2),(L+.1,.57),(L-.38,.57)])],
      cabin=(.29,3.15),dash=(1.75,.90),hip=(.50,2.15),bench=[(.52,2.95)],seatmat='seatdark',seatmat2='seat',dashstyle='new',spokes=2,steerr=.19,headl=[(.62,.63)],taill=(.66,.70),privacy=9,
      tr=dict(pf=.40,pr=.71,mir=((1.52,.93),),mirm='black',mirw=.17,mirh=.11,handles=((2.40,.80),),hm='black',bars=(.40,np.linspace(.60,.67,4),'plastic'),barout=-.004,rub=(.57,.05,'plastic'),rwiper=1.02,exh=(.45,)),extra=ex_modern)
def bump_black(p,yf,yr):
    """unpainted bumpers via front/rear regions"""
    p['front'].insert(0,dict(poly=[(-.3,.1),(1.1,.1),(1.1,yf),(-.3,yf)],mat='plastic',r=0)); p['rear'].insert(0,dict(poly=[(-.3,.1),(1.1,.1),(1.1,yr),(-.3,yr)],mat='plastic',r=0)); return p
DEF['samara']=lambda q:car(bump_black(samara(),.527,.567),q)

# ─────────────────────────── the ZAZ Slavuta: short five-door liftback with a hint of a boot
def slavuta():
    L=3.98; p=samara(); p.update(L=L,uf=.72,ur=3.04,r=.270,tw=.155,track=1.32,Ra=.325,ay=.28,wheel='steel',privacy=99,cabin=(.28,2.95),dash=(1.62,.90),hip=(.50,2.02),bench=[(.52,2.76)],headl=[(.58,.64)],taill=(.62,.72))
    p['body']=dict(y0=.20,H=[(0,.68),(.10,.73),(.9,.85),(1.1,.875),(2.9,.925),(3.55,.945),(L-.06,.935),(L,.92)],W=[(.20,.71),(.30,.75),(.52,.777),(.60,.777),(.80,.76),(.94,.73)],F=[(.20,.10),(.30,.02),(.50,.0),(.51,.03),(.72,.07)],R=[(.20,L-.10),(.32,L-.01),(.53,L),(.54,L-.04),(.93,L-.05)],rcf=.16,rcr=.12,bowf=.08,bowr=.03,er=.035,crown=.02,extra=(.505,.535))
    p['gh']=dict(y0=.86,H=[(1.1,1.35),(1.65,1.385),(2.3,1.39),(3.0,1.355),(4,1.26)],W=[(.86,.735),(1.30,.59),(1.39,.57)],F=[(.86,1.02),(1.35,1.66)],R=[(.86,3.66),(1.35,2.82)],rcf=.11,rcr=.12,bowf=.10,bowr=.05,er=.055,crown=.03,mid=2.2)
    p['doors']=[('doorF',[(1.30,.27),(1.27,.60),(1.30,.87),(1.76,1.34),(2.13,1.345),(2.15,.90),(2.13,.27)]),('doorB',[(2.14,.27),(2.16,.90),(2.14,1.345),(2.62,1.325),(2.98,.93),(2.94,.74),(2.72,.58),(2.64,.42),(2.62,.27)])]
    p['dlo']=dict(yb=.935,yt=1.30,mf=.21,mr=.27,splits=[(2.16,2.12,.07),(2.84,2.72,.045)]); p['ws']=(.915,1.32,.07,.075); p['rw']=(.965,1.32,.11,.10)
    p['toplines']=[[(0,.99),(.58,.96),(.64,.88),(.67,.13)],[(0,3.70),(.58,3.68),(.62,3.72),(.63,L-.06)]]
    p['front']=[dict(poly=[(.38,.565),(.74,.572),(.74,.69),(.38,.685)],mat='headdark',d=.02,r=.015),dict(poly=[(.66,.57),(.77,.575),(.77,.69),(.66,.69)],mat='ind',d=.0,r=.01),dict(poly=[(-.2,.585),(.36,.585),(.36,.67),(-.2,.67)],mat='black',d=.025,r=.015)]
    p['rear']=[dict(poly=[(.40,.62),(.755,.62),(.755,.82),(.42,.82)],mat='brake',r=.018),dict(poly=[(.40,.75),(.755,.75),(.755,.82),(.42,.82)],mat='ind',r=.012),dict(poly=[(.40,.62),(.52,.62),(.52,.68),(.40,.68)],mat='reverse',r=.008,lod0=1)]
    p['sidemats']=[('plastic',[(-.1,.2),(.39,.2),(.39,.51),(-.1,.51)]),('plastic',[(L-.60,.2),(L+.1,.2),(L+.1,.54),(L-.60,.54)])]
    p['tr']=dict(pf=.40,pr=.70,mir=((1.44,.93),),mirm='black',mirw=.16,mirh=.11,handles=((2.00,.79),(2.76,.80)),hm='black',lens=[[(.38,.565),(.66,.57),(.66,.688),(.38,.685)]],proj=[(.52,.628,.05)],bars=(.35,np.linspace(.60,.655,3),'plastic'),barout=-.004,rub=(.56,.045,'plastic'),exh=(.40,))
    return p
DEF['slavuta']=lambda q:car(bump_black(slavuta(),.507,.537),q)

# ─────────────────────────── the taxi saloon + hatch
def lanos(hatch=False):
    L=4.07 if hatch else 4.24
    fl=flare_fn(.83,3.35,.33,.30,.022,.09)
    H=[(0,.66),(.08,.71),(.30,.775),(1.0,.895),(1.25,.92),(2.6,.945),(3.6,.965),(L-.10,.945),(L,.90)] if not hatch else [(0,.66),(.08,.71),(.30,.775),(1.0,.895),(1.25,.92),(2.6,.945),(L,.96)]
    return dict(L=L,uf=.83,ur=3.35,r=.288,tw=.18,track=1.42,Ra=.35,ay=.295,wheel='cap',rubber=.016,lip=.004,taxi=True,
      body=dict(y0=.20,H=H,W=[(.20,.76),(.30,.805),(.50,.835),(.62,.838),(.78,.822),(.94,.775)],F=[(.20,.12),(.32,.035),(.45,.0),(.55,.015),(.66,.075),(.76,.16)],R=[(.20,L-.12),(.34,L-.02),(.55,L),(.62,L-.035),(.95,L-.09)],rcf=.26,rcr=.20,bowf=.14,bowr=.06,er=.05,crown=.035,flare=fl),
      gh=dict(y0=.88,H=[(1.1,1.345),(1.9,1.39),(2.4,1.395),(3.0,1.37),(4.2,1.30)],W=[(.88,.775),(1.30,.60),(1.39,.575)],F=[(.88,1.12),(1.34,1.84)],R=[(.88,3.80),(1.34,3.08)] if not hatch else [(.88,L-.06),(1.02,L-.14),(1.34,L-.60)],rcf=.14,rcr=.14,bowf=.12,bowr=.08,er=.07,crown=.035,mid=2.4),
      doors=[('doorF',[(1.42,.27),(1.38,.62),(1.42,.90),(1.95,1.335),(2.38,1.345),(2.40,.90),(2.38,.27)]),('doorB',[(2.39,.27),(2.41,.90),(2.39,1.345),(2.95,1.325),(3.28,.95),(3.25,.78),(3.02,.62),(2.92,.42),(2.90,.27)])],
      dlo=dict(yb=.965,yt=1.295,mf=.24,mr=.30 if not hatch else .42,splits=[(2.41,2.37,.075)]+([(3.12,3.00,.035)] if not hatch else [(3.10,3.02,.06)])),
      ws=(.945,1.315,.075,.075),rw=(.985,1.315,.13,.11) if not hatch else (1.04,1.31,.12,.11),
      toplines=[[(0,1.10),(.60,1.06),(.66,.98),(.55,.22),(.45,.15),(0,.09)]]+([] if hatch else [[(0,3.84),(.58,3.80),(.64,3.84),(.66,L-.08)]]),
      front=[dict(poly=[(.36,.575),(.79,.60),(.80,.70),(.70,.725),(.37,.665)],mat='headdark',d=.028,r=.03),dict(poly=[(.70,.585),(.83,.60),(.83,.71),(.72,.71)],mat='ind',d=.004,r=.015),dict(poly=[(-.2,.585),(.30,.585),(.32,.655),(-.2,.665)],mat='black',d=.03,r=.02),dict(poly=[(-.2,.28),(.50,.28),(.47,.36),(-.2,.36)],mat='black',d=.03,r=.03),dict(line=[(0,.555),(.84,.565)])],
      rear=[dict(poly=[(.46,.66),(.84,.66),(.84,.85),(.48,.85)],mat='brake',r=.03),dict(poly=[(.46,.795),(.84,.795),(.84,.85),(.48,.85)],mat='ind',r=.015),dict(poly=[(.46,.66),(.58,.66),(.58,.72),(.46,.72)],mat='reverse',r=.01,lod0=1),dict(line=[(0,.60),(.86,.60)])],
      sidelamps=[('brake',[(L-.16,.66),(L-.02,.66),(L-.02,.795),(L-.13,.795)]),('ind',[(L-.13,.797),(L-.02,.797),(L-.02,.85),(L-.10,.85)]),('ind',[(1.26,.70),(1.32,.70),(1.32,.725),(1.26,.725)])],
      cabin=(.28,3.0),dash=(1.86,.93),hip=(.50,2.18),bench=[(.52,2.90)],seatmat='seat',seatmat2='seatblue',dashstyle='new',dashmat='dashgrey',spokes=4,steerr=.19,headl=[(.58,.64)],taill=(.66,.74),
      tr=dict(pf=.45,pr=.52,mir=((1.62,.965),),mirw=.18,mirh=.115,handles=((2.22,.79),(3.02,.79)),lens=[[(.36,.575),(.70,.592),(.72,.71),(.70,.72),(.37,.665)]],proj=[(.53,.638,.045),(.645,.655,.036)],bars=(.29,[.615,.64],'chrome'),barout=-.004,rub=(.56,.04,'plastic'),ant=2.9 if hatch else 1.95,exh=(.42,)),extra=ex_taxi)
def taxisign(C,G,u,q=0):
    if q==2: return
    a,n=G.top(0,u); y=a[1]; z=a[2]; m=('#f3c21d',0,.35,0,9)
    C.join(bbox((0,y+.075,z),(.42,.13,.13),m,.03 if q==0 else 0)); 
    if q==0:
        ink=('#141416',0,.5,0,9)
        for sg in (-1,1): C.join(quad((-sg*-.17,y+.03,z+sg*.0665),(sg*-.17*-1*-1,y+.03,z+sg*.0665),(sg*-.17*-1*-1,y+.12,z+sg*.0665),(-sg*-.17,y+.12,z+sg*.0665),('#f3c21d',0,.35,0,32),(0,0,sg),uv=RECT('taxi')) if 0 else sign_quad(y,z,sg))
_AT=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/systems/vehicles/atlas.json')))
def RECT(k): x,y,w,h=_AT['rects'][k]; W,H=_AT['size']; return (x/W,(y+h)/H,(x+w)/W,y/H)
def sign_quad(y,z,sg):
    a,b=(.18,-.18) if sg<0 else (-.18,.18)
    return quad((a,y+.03,z+sg*.0668),(b,y+.03,z+sg*.0668),(b,y+.12,z+sg*.0668),(a,y+.12,z+sg*.0668),('#f3c21d',0,.35,0,32),(0,0,sg),uv=RECT('taxi'))
def ex_taxi(p,q,A,C,B,G):
    ex_modern(p,q,A,C,B,G); taxisign(C,G,p['gh']['F'][-1][1]+.34,q)
DEF['lanos']=lambda q:car(lanos(),q)
DEF['lanos_hatch']=lambda q:car(lanos(True),q)

# ─────────────────────────── 2000s German-type saloon / estate
def saloon(estate=False):
    L=4.70; fl=flare_fn(.84,3.54,.36,.33,.028,.10)
    H=[(0,.70),(.06,.75),(.25,.81),(1.1,.93),(1.4,.955),(2.8,.985),(3.8,1.00),(L-.12,.985),(L,.94)] if not estate else [(0,.70),(.06,.75),(.25,.81),(1.1,.93),(1.4,.955),(2.8,.985),(L,1.0)]
    return dict(L=L,uf=.84,ur=3.54,r=.322,tw=.205,track=1.52,Ra=.375,ay=.33,wheel='alloy5' if not estate else 'alloy',rubber=.014,lip=.004,chromews=False,taxi=True,
      body=dict(y0=.19,H=H,W=[(.19,.80),(.30,.85),(.50,.878),(.70,.880),(.76,.872),(.90,.845),(1.0,.81)],F=[(.19,.12),(.30,.03),(.44,.0),(.58,.012),(.60,.03),(.75,.07),(.83,.14)],R=[(.19,L-.12),(.32,L-.02),(.55,L),(.62,L-.03),(1.0,L-.07)],rcf=.26,rcr=.22,bowf=.15,bowr=.07,er=.05,crown=.03,flare=fl,extra=(.70,.73)),
      gh=dict(y0=.92,H=[(1.2,1.37),(2.0,1.415),(2.6,1.42),(3.3,1.39),(4.7,1.33 if not estate else 1.37)],W=[(.92,.812),(1.30,.63),(1.42,.59)],F=[(.92,1.27),(1.37,2.03)],R=[(.92,4.18),(1.37,3.30)] if not estate else [(.92,L-.07),(1.04,L-.13),(1.37,L-.52)],rcf=.14,rcr=.14,bowf=.13,bowr=.09,er=.075,crown=.035,mid=2.6),
      doors=[('doorF',[(1.50,.28),(1.45,.65),(1.50,.94),(2.10,1.365),(2.56,1.375),(2.60,.95),(2.58,.28)]),('doorB',[(2.59,.28),(2.61,.95),(2.57,1.375),(3.12,1.36),(3.52,1.0),(3.50,.86),(3.20,.66),(3.10,.46),(3.08,.28)])],
      dlo=dict(yb=.995,yt=1.325,mf=.27,mr=.36 if not estate else .28,splits=[(2.61,2.56,.08)]+([(3.35,3.20,.03)] if not estate else [(3.40,3.32,.07)])),
      ws=(.985,1.345,.07,.075),rw=(1.03,1.345,.14,.11) if not estate else (1.06,1.33,.12,.11),
      toplines=[[(0,1.26),(.63,1.21),(.70,1.12),(.62,.24),(.50,.16),(.30,.12)]]+([] if estate else [[(0,4.22),(.62,4.17),(.68,4.22),(.70,L-.08)]]),
      front=[dict(poly=[(.40,.60),(.86,.62),(.86,.735),(.74,.755),(.42,.725)],mat='headdark',d=.03,r=.02),dict(poly=[(-.2,.60),(.33,.60),(.36,.735),(-.2,.745)],mat='black',d=.035,r=.03),dict(poly=[(-.2,.27),(.52,.27),(.56,.37),(-.2,.37)],mat='black',d=.03,r=.02),dict(poly=[(.60,.285),(.74,.285),(.74,.36),(.60,.36)],mat='black',d=.03,r=.02,lod0=1),dict(line=[(.40,.585),(.90,.60)])],
      rear=[dict(poly=[(.47,.68),(.88,.68),(.88,.90),(.50,.90)],mat='brake',r=.025),dict(poly=[(.48,.84),(.88,.84),(.88,.90),(.50,.90)],mat='ind',r=.012),dict(poly=[(.47,.76),(.62,.76),(.62,.82),(.47,.82)],mat='reverse',r=.01,lod0=1),dict(line=[(0,.62),(.90,.62)]),dict(line=[(0,.30),(.7,.30)])],
      sidelamps=[('brake',[(L-.22,.70),(L-.02,.68),(L-.02,.84),(L-.18,.84)]),('ind',[(L-.18,.842),(L-.02,.842),(L-.02,.90),(L-.13,.90)]),('ind',[(1.34,.72),(1.40,.72),(1.40,.745),(1.34,.745)])],
      cabin=(.27,3.2),dash=(2.02,.95),hip=(.50,2.34),bench=[(.52,3.12)],seatmat='seatdark',seatmat2='seatdark',dashstyle='new',spokes=4,steerr=.185,headl=[(.64,.67)],taill=(.70,.78),
      tr=dict(pf=.45,pr=.76 if not estate else .76,mir=((1.72,1.0),),mirw=.19,mirh=.125,handles=((2.42,.83),(3.24,.84)),lens=[[(.40,.60),(.86,.62),(.86,.735),(.74,.755),(.42,.725)]],proj=[(.53,.665,.05),(.66,.675,.044)],bars=(.33,np.linspace(.625,.725,5),'chrome'),barout=-.012,rub=(.50,.03,'paint'),fin=3.1 if not estate else 3.9,exh=(.45,.53),rails=(2.1,4.1,.50) if estate else None,rwiper=1.06 if estate else None),extra=ex_taxi)
DEF['saloon']=lambda q:car(saloon(),q)
DEF['estate']=lambda q:car(saloon(True),q)

# ─────────────────────────── modern crossover
def cladding(p,q,A,B,w=.055):
    """black plastic arch and sill cladding"""
    L=p['L']
    for u in (p['uf'],p['ur']):
        R=p['Ra']; y=p['ay']; a=np.linspace(math.pi+.35,-.35,(14,6,4)[q]+1); o=[(u+(R+w)*math.cos(t),y+(R+w)*math.sin(t)) for t in a]; i=[(u+(R-.0)*math.cos(t),y+R*math.sin(t)) for t in a[::-1]]
        A.join(patch(B,'side',o+i,'plastic',.010,sel=lambda s:s.P[:,:,0].mean(1)>.4))
    yb=p['body']['y0']; A.join(patch(B,'side',[(p['uf']+p['Ra'],yb-.05),(p['ur']-p['Ra'],yb-.05),(p['ur']-p['Ra'],yb+.15),(p['uf']+p['Ra'],yb+.15)],'plastic',.009,sel=lambda s:s.P[:,:,0].mean(1)>.4))
def crossover():
    L=4.48; fl=flare_fn(.88,3.55,.40,.36,.03,.11)
    p=dict(L=L,uf=.88,ur=3.55,r=.352,tw=.225,track=1.57,Ra=.405,ay=.365,wheel='alloy5',rubber=.012,lip=.0,lipm='plastic',
      body=dict(y0=.24,H=[(0,.86),(.06,.92),(.22,.97),(1.0,1.06),(1.3,1.08),(2.6,1.125),(3.6,1.18),(L,1.17)],W=[(.24,.82),(.40,.88),(.60,.912),(.85,.915),(.93,.90),(1.12,.865)],F=[(.24,.14),(.38,.03),(.55,.0),(.75,.02),(.95,.10)],R=[(.24,L-.14),(.45,L-.02),(.70,L),(.80,L-.04),(1.15,L-.08)],rcf=.30,rcr=.26,bowf=.16,bowr=.09,er=.06,crown=.035,flare=fl,extra=(.88,)),
      gh=dict(y0=1.04,H=[(1.2,1.58),(1.95,1.635),(2.6,1.645),(3.4,1.61),(4.4,1.56)],W=[(1.04,.862),(1.50,.68),(1.63,.64)],F=[(1.04,1.17),(1.59,1.98)],R=[(1.04,L-.05),(1.22,L-.12),(1.59,L-.52)],rcf=.15,rcr=.18,bowf=.13,bowr=.11,er=.08,crown=.035,mid=2.5),
      doors=[('doorF',[(1.50,.36),(1.45,.75),(1.50,1.06),(2.08,1.58),(2.56,1.59),(2.60,1.08),(2.58,.36)]),('doorB',[(2.59,.36),(2.61,1.08),(2.57,1.59),(3.20,1.57),(3.62,1.18),(3.58,1.0),(3.26,.76),(3.12,.52),(3.10,.36)])],
      dlo=dict(yb=1.125,yt=1.535,mf=.26,mr=.30,poly=[(1.45,1.115),(2.06,1.535),(3.45,1.525),(3.98,1.33),(3.96,1.245),(3.4,1.185)],splits=[(2.61,2.56,.07),(3.46,3.40,.06)],blackpillar=True),
      ws=(1.105,1.565,.07,.075),rw=(1.24,1.55,.13,.12),
      toplines=[[(0,1.17),(.66,1.12),(.74,1.02),(.66,.30),(.55,.20),(.30,.13)]],
      front=[dict(poly=[(.44,.72),(.90,.80),(.90,.88),(.80,.895),(.46,.80)],mat='headdark',d=.03,r=.02),dict(poly=[(-.2,.66),(.42,.66),(.44,.80),(-.2,.82)],mat='gloss',d=.03,r=.03),dict(poly=[(-.2,.30),(.62,.30),(.58,.52),(-.2,.52)],mat='plastic',d=.03,r=.04),dict(poly=[(.66,.46),(.82,.50),(.82,.56),(.66,.53)],mat='drl',d=.006,r=.012)],
      rear=[dict(poly=[(.42,.93),(.92,.90),(.92,1.05),(.44,1.05)],mat='brake',r=.03),dict(poly=[(.60,.98),(.92,.97),(.92,1.01),(.60,1.01)],mat='ind',r=.01),dict(poly=[(-.2,.24),(.9,.24),(.86,.52),(-.2,.52)],mat='plastic',r=.03),dict(line=[(0,.80),(.60,.80),(.72,.90)]),dict(poly=[(.60,.44),(.76,.44),(.76,.48),(.60,.48)],mat='reverse',r=.008,lod0=1)],
      sidelamps=[('brake',[(L-.36,.95),(L-.02,.90),(L-.02,1.05),(L-.30,1.04)])],
      cabin=(.34,3.5),dash=(2.02,1.07),hip=(.66,2.36),bench=[(.68,3.16)],seatmat='seatdark',seatmat2='seatdark',dashstyle='new',spokes=3,steerr=.185,headl=[(.66,.80)],taill=(.74,.97),privacy=1,
      tr=dict(pf=.58,pr=.70,mir=((1.72,1.13),),mirw=.20,mirh=.14,handles=((2.42,.96),(3.32,.98)),lens=[[(.44,.72),(.90,.80),(.90,.88),(.80,.895),(.46,.80)]],proj=[(.56,.785,.036),(.67,.815,.036),(.77,.838,.028)],bars=(.40,[.69,.735,.78],'chrome'),barout=-.012,fin=3.55,rails=(2.0,3.85,.57),railm='alu',rwiper=1.24,exh=(.55,)),extra=None)
    def ex(p_,q,A,C,B,G): ex_taxi(p_,q,A,C,B,G); cladding(p_,q,A,B)
    p['extra']=ex; return p
DEF['crossover']=lambda q:car(crossover(),q)

# ─────────────────────────── big black SUV
def suv():
    L=4.95; fl=flare_fn(.92,3.78,.44,.40,.035,.10)
    p=dict(L=L,uf=.92,ur=3.78,r=.392,tw=.265,track=1.66,Ra=.45,ay=.41,wheel='alloy5',rubber=.012,lip=.006,
      body=dict(y0=.30,H=[(0,1.06),(.05,1.12),(.18,1.155),(1.2,1.20),(1.5,1.21),(3.0,1.225),(L,1.23)],W=[(.30,.88),(.42,.93),(.62,.955),(1.0,.962),(1.08,.95),(1.23,.92)],F=[(.30,.13),(.42,.03),(.60,.0),(.90,.015),(1.10,.06)],R=[(.30,L-.10),(.45,L-.01),(.72,L),(.78,L-.05),(1.23,L-.07)],rcf=.24,rcr=.20,bowf=.11,bowr=.05,er=.05,crown=.035,flare=fl),
      gh=dict(y0=1.17,H=[(1.4,1.80),(2.1,1.845),(3.0,1.855),(4.2,1.84),(4.9,1.80)],W=[(1.17,.918),(1.65,.76),(1.85,.71)],F=[(1.17,1.42),(1.80,2.08)],R=[(1.17,L-.06),(1.80,L-.24)],rcf=.13,rcr=.16,bowf=.10,bowr=.05,er=.09,crown=.035,mid=2.9),
      doors=[('doorF',[(1.62,.44),(1.57,.85),(1.62,1.18),(2.14,1.785),(2.70,1.795),(2.72,1.18),(2.70,.44)]),('doorB',[(2.71,.44),(2.73,1.18),(2.71,1.795),(3.52,1.79),(3.70,1.20),(3.66,1.02),(3.40,.86),(3.30,.62),(3.28,.44)])],
      dlo=dict(yb=1.265,yt=1.735,mf=.22,mr=.24,splits=[(2.73,2.70,.08),(3.64,3.55,.10)],blackpillar=True),
      ws=(1.235,1.77,.07,.07),rw=(1.30,1.76,.12,.10),
      toplines=[[(0,1.38),(.72,1.34),(.80,1.24),(.76,.22),(.62,.14),(.40,.10)]],
      front=[dict(poly=[(.52,.86),(.93,.88),(.93,1.05),(.55,1.05)],mat='headdark',d=.03,r=.025),dict(poly=[(-.2,.74),(.47,.74),(.50,1.05),(-.2,1.07)],mat='gloss',d=.04,r=.04),dict(poly=[(-.2,.38),(.60,.38),(.56,.52),(-.2,.52)],mat='plastic',d=.03,r=.03),dict(poly=[(.68,.44),(.82,.44),(.82,.54),(.68,.54)],mat='headdark',d=.02,r=.03,lod0=1),dict(line=[(.52,.80),(.98,.82)])],
      rear=[dict(poly=[(.70,.84),(.95,.84),(.95,1.20),(.72,1.20)],mat='brake',r=.025),dict(poly=[(.71,1.0),(.95,1.0),(.95,1.06),(.72,1.06)],mat='reverse',r=.01),dict(line=[(0,.76),(.95,.76)]),dict(line=[(0,1.27),(.0,1.27)],lod0=1),dict(poly=[(-.2,.30),(.7,.30),(.7,.44),(-.2,.44)],mat='plastic',r=.02)],
      sidelamps=[('brake',[(L-.16,.86),(L-.02,.84),(L-.02,1.2),(L-.12,1.2)])],
      cabin=(.44,3.7),dash=(2.12,1.17),hip=(.80,2.46),bench=[(.82,3.32)],seatmat='seatbeige',seatmat2='seatbeige',dashstyle='new',spokes=4,steerr=.195,headl=[(.74,.95)],taill=(.82,.98),privacy=1,
      tr=dict(pf=.60,pr=.92,mir=((1.84,1.27),),mirw=.22,mirh=.18,handles=((2.52,1.04),(3.40,1.04)),hm='chrome',lens=[[(.52,.86),(.93,.88),(.93,1.05),(.55,1.05)]],proj=[(.64,.955,.062),(.79,.965,.055)],bars=(.45,np.linspace(.79,1.02,6),'chrome'),barout=-.008,rub=(.70,.05,'chrome'),fin=4.1,rails=(2.2,4.4,.62),railm='alu',rwiper=1.30,exh=(.62,)),extra=None)
    def ex(p_,q,A,C,B,G):
        ex_modern(p_,q,A,C,B,G)
        if q<2: A.join(bbox((.86,.42,(1.40+3.30)/2-L/2),(.16,.045,1.80),'black',.015 if q==0 else 0))
        if q==0: A.join(bbox((.835,.445,(1.40+3.30)/2-L/2),(.05,.006,1.70),'alu',0))
    p['extra']=ex; return p
DEF['suv']=lambda q:car(suv(),q)

# ─────────────────────────── small city car
def citycar():
    L=3.50; fl=flare_fn(.62,2.96,.30,.28,.028,.08)
    return dict(L=L,uf=.62,ur=2.96,r=.272,tw=.165,track=1.32,Ra=.325,ay=.28,wheel='cap',rubber=.014,lip=.004,
      body=dict(y0=.20,H=[(0,.72),(.06,.77),(.20,.83),(.65,.93),(.85,.955),(2.2,.99),(L,1.01)],W=[(.20,.70),(.32,.745),(.55,.768),(.70,.768),(.85,.75),(1.0,.715)],F=[(.20,.10),(.32,.02),(.46,.0),(.60,.02),(.80,.12)],R=[(.20,L-.10),(.34,L-.01),(.56,L),(.62,L-.04),(1.01,L-.06)],rcf=.26,rcr=.20,bowf=.13,bowr=.06,er=.05,crown=.035,flare=fl),
      gh=dict(y0=.92,H=[(.8,1.41),(1.4,1.455),(2.0,1.465),(2.8,1.44),(3.5,1.40)],W=[(.92,.712),(1.35,.575),(1.46,.545)],F=[(.92,.72),(1.41,1.36)],R=[(.92,L-.05),(1.06,L-.08),(1.41,L-.32)],rcf=.13,rcr=.13,bowf=.12,bowr=.07,er=.07,crown=.035,mid=1.9),
      doors=[('doorF',[(1.02,.28),(.98,.62),(1.02,.94),(1.46,1.405),(1.96,1.415),(1.99,.98),(1.97,.28)]),('doorB',[(1.98,.28),(2.0,.98),(1.97,1.415),(2.56,1.40),(2.84,1.02),(2.82,.84),(2.62,.62),(2.52,.40),(2.50,.28)])],
      dlo=dict(yb=1.01,yt=1.365,mf=.22,mr=.24,splits=[(2.0,1.97,.07),(2.76,2.62,.10)]),ws=(.985,1.385,.07,.07),rw=(1.08,1.38,.10,.09),
      toplines=[[(0,.72),(.55,.68),(.60,.60),(.52,.20),(.40,.12),(0,.08)]],
      front=[dict(poly=[(.38,.60),(.72,.64),(.72,.77),(.60,.80),(.40,.72)],mat='headdark',d=.026,r=.04),dict(poly=[(-.2,.60),(.30,.60),(.28,.66),(-.2,.67)],mat='black',d=.025,r=.02),dict(poly=[(-.2,.28),(.46,.28),(.42,.42),(-.2,.42)],mat='black',d=.03,r=.04),dict(line=[(0,.57),(.74,.60)])],
      rear=[dict(poly=[(.52,.70),(.76,.70),(.76,.98),(.56,.98)],mat='brake',r=.03),dict(poly=[(.52,.80),(.76,.80),(.76,.86),(.54,.86)],mat='ind',r=.012),dict(poly=[(.52,.70),(.62,.70),(.62,.76),(.52,.76)],mat='reverse',r=.01,lod0=1),dict(line=[(0,.61),(.76,.61)])],
      sidelamps=[('brake',[(L-.16,.72),(L-.02,.70),(L-.02,.80),(L-.14,.80)]),('brake',[(L-.13,.862),(L-.02,.862),(L-.02,.98),(L-.09,.98)])],
      cabin=(.28,2.75),dash=(1.36,.97),hip=(.55,1.72),bench=[(.57,2.52)],seatx=.31,seatmat='seat',seatmat2='seatblue',dashstyle='new',dashmat='dashgrey',spokes=3,steerr=.18,headl=[(.54,.68)],taill=(.64,.84),
      tr=dict(pf=.48,pr=.76,mir=((1.16,1.02),),mirw=.17,mirh=.12,mirm='paint',handles=((1.84,.84),(2.62,.85)),lens=[[(.38,.60),(.72,.64),(.72,.77),(.60,.80),(.40,.72)]],proj=[(.51,.685,.052),(.625,.715,.034)],rub=(.52,.035,'plastic'),ant=1.45,rwiper=1.08,exh=(.36,)),extra=ex_modern)
DEF['citycar']=lambda q:car(citycar(),q)

# ─────────────────────────── hybrid hatch (police patrol car)
def hybrid(police=False):
    L=4.48; fl=flare_fn(.86,3.56,.35,.31,.024,.10)
    p=dict(L=L,uf=.86,ur=3.56,r=.312,tw=.20,track=1.51,Ra=.365,ay=.32,wheel='alloy',rubber=.012,lip=.003,
      body=dict(y0=.18,H=[(0,.70),(.06,.76),(.22,.83),(.8,.955),(1.1,.99),(2.6,1.0),(3.7,1.04),(L,1.06)],W=[(.18,.79),(.30,.84),(.55,.868),(.74,.870),(.90,.845),(1.06,.80)],F=[(.18,.12),(.30,.03),(.44,.0),(.60,.03),(.82,.16)],R=[(.18,L-.12),(.36,L-.02),(.60,L),(.70,L-.03),(1.06,L-.05)],rcf=.30,rcr=.22,bowf=.17,bowr=.07,er=.055,crown=.03,flare=fl),
      gh=dict(y0=.95,H=[(1.0,1.42),(1.9,1.455),(2.35,1.46),(3.2,1.39),(4.0,1.25),(4.48,1.13)],W=[(.95,.808),(1.30,.65),(1.46,.60)],F=[(.95,.95),(1.44,1.96)],R=[(.95,L-.04),(1.07,L-.06),(1.16,L-.35),(1.44,L-.98)],rcf=.16,rcr=.14,bowf=.14,bowr=.07,er=.07,crown=.03,mid=2.6),
      doors=[('doorF',[(1.46,.27),(1.40,.68),(1.46,.98),(2.0,1.40),(2.54,1.415),(2.58,1.0),(2.56,.27)]),('doorB',[(2.57,.27),(2.59,1.0),(2.55,1.415),(3.10,1.36),(3.56,1.06),(3.54,.88),(3.24,.66),(3.12,.42),(3.10,.27)])],
      dlo=dict(yb=1.045,yt=1.36,mf=.30,mr=.3,poly=[(1.36,1.035),(2.00,1.37),(2.7,1.375),(3.25,1.30),(3.92,1.10),(3.88,1.06)],splits=[(1.66,1.70,.05),(2.59,2.55,.075),(3.44,3.36,.07)]),
      ws=(1.02,1.415,.07,.075),rw=(1.13,1.36,.13,.11),
      toplines=[[(0,.97),(.60,.92),(.68,.84),(.62,.32),(.50,.20),(.25,.12)]],
      front=[dict(poly=[(.44,.60),(.86,.70),(.86,.84),(.72,.84),(.46,.70)],mat='headdark',d=.03,r=.03),dict(poly=[(-.2,.60),(.34,.60),(.34,.64),(-.2,.645)],mat='black',d=.02,r=.015),dict(poly=[(-.2,.26),(.56,.26),(.50,.42),(-.2,.42)],mat='black',d=.035,r=.05)],
      rear=[dict(poly=[(.60,.76),(.87,.74),(.87,1.03),(.70,1.04)],mat='brake',r=.03),dict(poly=[(.62,.76),(.87,.75),(.87,.82),(.64,.82)],mat='reverse',r=.012),dict(line=[(0,.68),(.87,.70)])],
      sidelamps=[('brake',[(L-.22,.84),(L-.02,.82),(L-.02,1.03),(L-.10,1.03)])],
      cabin=(.26,3.35),dash=(1.96,1.0),hip=(.52,2.34),bench=[(.54,3.14)],seatmat='seat',seatmat2='seat',dashstyle='new',dashmat='dashgrey',spokes=3,steerr=.18,headl=[(.64,.72)],taill=(.76,.88),
      tr=dict(pf=.48,pr=.80,mir=((1.62,1.05),),mirw=.19,mirh=.13,handles=((2.40,.86),(3.26,.88)),lens=[[(.44,.60),(.86,.70),(.86,.84),(.72,.84),(.46,.70)]],proj=[(.58,.682,.046),(.69,.735,.036)],fin=3.0,exh=()),extra=ex_modern)
    if police:
        def ex(p_,q,A,C,B,G):
            ex_modern(p_,q,A,C,B,G)
            s=lambda s:s.P[:,:,0].mean(1)>.4
            # blue side band with a yellow lower stripe
            yy=lambda u:.60
            segs=[(.50,.50),(1.245,3.175),(3.95,4.30)]
            for u0,u1 in ((1.26,3.16),(3.96,4.30),(.30,.46)):
                A.join(patch(B,'side',[(u0,.56),(u1,.56),(u1,.74),(u0,.74)],'blue',.0035,sel=s)); A.join(patch(B,'side',[(u0,.515),(u1,.515),(u1,.557),(u0,.557)],'yellow',.0035,sel=s))
            if q<2:
                A.join(patch(B,'side',[(1.62,.565),(2.50,.565),(2.50,.735),(1.62,.735)],('#1f4e9c',0,.34,0,33),.006,uv=RECT('police'),uflip=True,sel=s))
                A.join(patch(B,'side',[(2.70,.565),(2.96,.565),(2.96,.735),(2.70,.735)],('#1f4e9c',0,.34,0,33),.006,uv=RECT('police102'),uflip=True,sel=s))
                a,n=G.top(0,2.25); y=a[1]; z=a[2]
                C.join(bbox((0,y+.035,z),(1.10,.03,.10),'black',.01)); 
                for sg in (-1,1): C.join(bbox((sg*.36,y+.095,z),(.40,.10,.24),'beacon',.03 if q==0 else 0))
                C.join(bbox((0,y+.09,z),(.30,.08,.20),'white',.02 if q==0 else 0))
        p['extra']=ex
    else: p['extra']=ex_taxi
    return p
DEF['hybrid']=lambda q:car(hybrid(),q)
DEF['hybrid_police']=lambda q:car(hybrid(True),q)

# ─────────────────────────── rounded 1950s saloon
def ex_volga(p,q,A,C,B,G):
    L=p['L']; A.join(rlamp(B,.64,.80,.098,q,out=.03,bucket=.16))
    if q<2:
        A.join(bumper(B,.45,.13,.06,'chrome',.07,u1=.70,q=q)); A.join(bumper(B,.45,.13,.06,'chrome',.07,u0=L-.75,q=q)); plate(C,B,'front',.45,q=q,out=.15); plate(C,B,'rear',.66,q=q)
    if q==0:
        for x in np.linspace(-.46,.46,15): a,n=B.front(x,.66); b,_=B.front(x,.78); C.join(tube([B.front(x,y)[0]+[0,0,-.004] for y in np.linspace(.585,.79,4)],.010,'chrome',6))
        A.join(tube([B.front(x,y)[0]+[0,0,-.008] for x,y in ((0,.565),(.45,.565),(.53,.62),(.53,.75),(.45,.81),(0,.83))],.014,'chrome',6))
        for sg in (.30,): 
            a,n=B.front(sg,.45); A.join(bbox((sg,.47,a[2]-.13),(.06,.20,.08),'chrome',.03)); a,n=B.rear(sg,.45); A.join(bbox((sg,.47,a[2]+.13),(.06,.20,.08),'chrome',.03))
        P=[B.side(u,.80+.02*math.sin(u))[0] for u in np.linspace(1.35,3.2,14)]; A.join(sweep(P,[(-.004,-.012),(.010,-.008),(.010,.008),(-.004,.012)],m='chrome',side=[[1,0,0]]*14).tag('noao'))
        for u,y in ((2.33,.90),(2.55,.90)): a,n=B.side(u,y); A.join(handle(a,n))
        a,n=B.side(1.7,1.0); A.join(mirror((.82,1.06,1.80-L/2),0,'chrome',.12,.10)); C.join(wiper(G,-.05,1.10,.36)).join(wiper(G,-.50,1.10,.34))
        P=[B.top(0,u)[0]+[0,.012,0] for u in np.linspace(.18,1.3,8)]; C.join(tube(P,.012,'chrome',6)); a=B.top(0,.16)[0]; C.join(bbox((0,a[1]+.035,a[2]-.02),(.035,.05,.22),'chrome',.02))
def volga():
    L=4.82; fl=flare_fn(.86,3.56,.36,.36,.03,.13)
    return dict(L=L,uf=.86,ur=3.56,r=.338,tw=.17,track=1.42,Ra=.375,ay=.35,wheel='steel',rubber=.02,chromews=True,lip=.012,lipw=.035,rubbermat='rubber',
      body=dict(y0=.24,H=[(0,.90),(.12,.98),(.45,1.055),(1.4,1.10),(3.3,1.075),(4.0,1.02),(4.5,.94),(L,.84)],W=[(.24,.76),(.36,.83),(.60,.885),(.78,.895),(.95,.87),(1.10,.80)],F=[(.24,.20),(.38,.08),(.60,.02),(.80,.0),(.95,.06)],R=[(.24,L-.22),(.40,L-.07),(.65,L-.01),(.80,L-.03),(1.10,L-.15)],rcf=.40,rcr=.42,bowf=.16,bowr=.16,er=.16,crown=.05,flare=fl),
      gh=dict(y0=1.02,H=[(1.3,1.50),(1.9,1.565),(2.5,1.58),(3.1,1.55),(3.8,1.47)],W=[(1.02,.76),(1.35,.665),(1.56,.60)],F=[(1.02,1.42),(1.50,1.80)],R=[(1.02,3.86),(1.30,3.62),(1.50,3.30)],rcf=.22,rcr=.26,bowf=.12,bowr=.14,er=.17,crown=.04,mid=2.5),
      doors=[('doorF',[(1.52,.34),(1.48,.72),(1.54,1.06),(1.88,1.47),(2.44,1.49),(2.45,.34)]),('doorB',[(2.46,.34),(2.45,1.49),(3.08,1.46),(3.30,1.08),(3.28,.88),(3.10,.60),(3.06,.34)])],
      dlo=dict(yb=1.125,yt=1.43,mf=.20,mr=.42,splits=[(2.455,2.45,.085),(3.12,3.06,.05)]),ws=(1.125,1.455,.09,.09),rw=(1.14,1.44,.14,.12),
      toplines=[[(0,1.36),(.52,1.33),(.60,1.24),(.52,.26),(0,.18)],[(0,3.92),(.50,3.90),(.58,3.98),(.55,4.62),(0,4.70)]],
      front=[dict(poly=[(-.2,.575),(.45,.575),(.52,.63),(.52,.745),(.45,.80),(-.2,.82)],mat='dark',d=.05,r=.03),dict(poly=[(.60,.60),(.74,.60),(.74,.645),(.60,.645)],mat='ind',r=.02)],
      rear=[dict(poly=[(.68,.62),(.76,.62),(.76,.86),(.70,.86)],mat='brake',d=-.02,r=.03,wall='chrome'),dict(poly=[(.68,.62),(.76,.62),(.76,.69),(.68,.69)],mat='ind',d=-.02,r=.02)],
      cabin=(.36,3.3),dash=(1.95,1.06),hip=(.68,2.33),bench=[(.70,3.08)],seatmat='seatbrown',seatmat2='seatbeige',cardmat='seatbeige',dashmat='paintin',spokes=2,steerr=.215,headl=[(.655,.80)],taill=(.72,.74),extra=ex_volga)
DEF['volga']=lambda q:car(volga(),q)

# ─────────────────────────── rear-engined little saloon
def ex_zap(p,q,A,C,B,G):
    L=p['L']; A.join(rlamp(B,.57,.66,.088,q,out=.025,bucket=.10))
    if q<2:
        A.join(bumper(B,.40,.085,.04,'chrome',.045,u1=.45,q=q)); A.join(bumper(B,.40,.085,.04,'chrome',.045,u0=L-.45,q=q)); plate(C,B,'front',.40,q=q,out=.10); plate(C,B,'rear',.56,q=q)
    if q==0:
        A.join(tube([B.front(x,y)[0]+[0,0,-.005] for x,y in ((0,.60),(.42,.60))],.008,'chrome',5)); A.join(tube([B.front(x,y)[0]+[0,0,-.005] for x,y in ((0,.70),(.42,.70))],.008,'chrome',5))
        for u,y in ((2.02,.80),): a,n=B.side(u,y); A.join(handle(a,n))
        # side air scoops of the rear engine
        for k in range(6): a,n=B.side(2.78+k*.05,.76); A.join(bbox((a[0]+.006,.77,a[2]),(.02,.20,.022),'paint',.006))
        for k in range(9): a,n=B.top(0,L-.75+k*.055); C.join(bbox((0,a[1]+.004,a[2]),(.62,.012,.022),'paint',.004))
        a,n=B.side(1.3,.88); A.join(mirror((.68,.93,1.32-L/2),0,'chrome',.11,.09)); C.join(wiper(G,-.05,.955,.34)).join(wiper(G,-.46,.955,.32))
def zap():
    L=3.73
    return dict(L=L,uf=.74,ur=2.90,r=.272,tw=.145,track=1.22,Ra=.315,ay=.28,wheel='steel',rubber=.016,chromews=True,
      body=dict(y0=.22,H=[(0,.76),(.10,.815),(1.0,.87),(2.7,.88),(3.3,.865),(L,.80)],W=[(.22,.68),(.34,.735),(.60,.775),(.72,.780),(.80,.765),(.88,.73)],F=[(.22,.14),(.36,.05),(.58,.02),(.80,.06)],R=[(.22,L-.15),(.40,L-.04),(.65,L-.02),(.88,L-.08)],rcf=.16,rcr=.16,bowf=.07,bowr=.05,er=.05,crown=.03,extra=(.72,)),
      gh=dict(y0=.85,H=[(1.0,1.33),(1.5,1.355),(2.1,1.36),(2.7,1.33),(3.3,1.28)],W=[(.85,.715),(1.28,.575),(1.35,.55)],F=[(.85,1.05),(1.33,1.45)],R=[(.85,3.02),(1.33,2.62)],rcf=.11,rcr=.14,bowf=.09,bowr=.08,er=.07,crown=.03,mid=2.),
      doors=[('doorF',[(1.14,.28),(1.12,.60),(1.16,.87),(1.52,1.31),(2.12,1.32),(2.16,.88),(2.13,.28)])],
      dlo=dict(yb=.93,yt=1.275,mf=.18,mr=.22,splits=[(1.42,1.55,.02),(2.16,2.13,.07)]),ws=(.92,1.295,.08,.08),rw=(.93,1.28,.11,.10),
      toplines=[[(0,.98),(.52,.96),(.58,.88),(.56,.16),(0,.11)],[(0,L-.86),(.46,L-.86),(.52,L-.78),(.52,L-.12)]],
      front=[dict(poly=[(-.2,.605),(.42,.605),(.42,.695),(-.2,.695)],mat='black',d=.012,r=.02),dict(poly=[(.54,.49),(.68,.49),(.68,.53),(.54,.53)],mat='ind',r=.01)],
      rear=[dict(poly=[(.56,.58),(.70,.58),(.70,.74),(.56,.74)],mat='brake',r=.012),dict(poly=[(.56,.69),(.70,.69),(.70,.74),(.56,.74)],mat='ind',r=.008)],
      sidemats=[('dark',[(2.75,.67),(3.08,.67),(3.08,.86),(2.75,.86)])],
      cabin=(.30,2.65),dash=(1.46,.88),hip=(.52,1.82),bench=[(.54,2.42)],seatx=.31,seatmat='seatdark',seatmat2='seatbrown',dashmat='paintin',spokes=2,steerr=.20,headl=[(.585,.66)],taill=(.63,.66),extra=ex_zap)
DEF['zaporozhets']=lambda q:car(zap(),q)

# ─────────────────────────── pickup
def pickup():
    L=5.22; fl=flare_fn(.90,3.98,.42,.40,.035,.10); bu0,bu1,bw,bf=3.12,L-.07,.76,.66
    p=dict(L=L,uf=.90,ur=3.98,r=.375,tw=.24,track=1.52,Ra=.43,ay=.39,wheel='alloy',rubber=.012,lip=.008,
      body=dict(y0=.34,H=[(0,.98),(.06,1.03),(.20,1.07),(1.1,1.13),(1.4,1.14),(3.0,1.14),(L,1.14)],W=[(.34,.82),(.48,.865),(.70,.885),(.95,.888),(1.14,.86)],F=[(.34,.12),(.46,.03),(.62,.0),(.85,.02),(1.03,.08)],R=[(.34,L-.10),(.50,L),(.62,L),(.64,L-.06),(1.14,L-.07)],rcf=.24,rcr=.06,bowf=.12,bowr=.01,er=.035,crown=.025,flare=fl),
      gh=dict(y0=1.10,H=[(1.2,1.72),(2.0,1.765),(3.1,1.75)],W=[(1.10,.862),(1.55,.71),(1.75,.67)],F=[(1.10,1.28),(1.72,1.98)],R=[(1.10,3.10),(1.72,2.98)],rcf=.14,rcr=.10,bowf=.10,bowr=.03,er=.075,crown=.03,mid=2.2),
      doors=[('doorF',[(1.52,.44),(1.47,.80),(1.52,1.11),(2.04,1.69),(2.36,1.70),(2.38,.44)]),('doorB',[(2.39,.44),(2.37,1.70),(2.92,1.68),(3.02,1.11),(3.0,.44)])],
      dlo=dict(yb=1.19,yt=1.64,mf=.24,mr=.13,splits=[(2.385,2.365,.075)]),ws=(1.165,1.675,.07,.07),rw=(1.24,1.64,.16,.12),
      toplines=[[(0,1.26),(.66,1.22),(.74,1.12),(.68,.22),(.50,.14),(.3,.1)]],
      front=[dict(poly=[(.48,.80),(.87,.82),(.87,.98),(.52,.97)],mat='headdark',d=.03,r=.025),dict(poly=[(-.2,.76),(.43,.76),(.46,.97),(-.2,.98)],mat='black',d=.035,r=.03),dict(poly=[(-.2,.42),(.60,.42),(.56,.58),(-.2,.58)],mat='plastic',d=.03,r=.03),dict(line=[(0,.72),(.88,.74)])],
      rear=[dict(poly=[(.72,.70),(.88,.70),(.88,1.08),(.72,1.08)],mat='brake',r=.015),dict(poly=[(.72,.84),(.88,.84),(.88,.92),(.72,.92)],mat='ind',r=.01),dict(line=[(0,.68),(.70,.68),(.70,1.12)]),dict(poly=[(-.2,.34),(.89,.34),(.89,.63),(-.2,.63)],mat='plastic',r=.02)],
      sidelamps=[('brake',[(L-.14,.70),(L-.02,.70),(L-.02,1.08),(L-.14,1.08)])],lines=[[(3.10,.44),(3.10,1.2)]],
      cabin=(.44,2.98),dash=(1.98,1.10),hip=(.74,2.16),bench=[(.76,2.78)],seatmat='seatdark',seatmat2='seat',dashstyle='new',spokes=4,steerr=.19,headl=[(.68,.89)],taill=(.80,.88),
      tr=dict(pf=.52,pr=.52,mir=((1.72,1.20),),mirw=.20,mirh=.17,handles=((2.24,.98),(2.88,.98)),lens=[[(.48,.80),(.87,.82),(.87,.98),(.52,.97)]],proj=[(.60,.885,.058),(.74,.895,.048)],bars=(.40,np.linspace(.80,.94,4),'chrome'),barout=-.01,ant=2.1,exh=(.60,)),extra=None)
    def ex(p_,q,A,C,B,G):
        ex_modern(p_,q,A,C,B,G)
        # load bed: open the lid, build the tub
        z0,z1=bu0-L/2,bu1-L/2; S=B.soup
        yt=1.165; m='paint'
        C.join(quad((-bw,bf,z1),(bw,bf,z1),(bw,bf,z0),(-bw,bf,z0),'black',(0,1,0)))
        C.join(quad((-bw,bf,z0),(bw,bf,z0),(bw,yt,z0),(-bw,yt,z0),m,(0,0,1))); C.join(quad((-bw,bf,z1),(bw,bf,z1),(bw,yt,z1),(-bw,yt,z1),m,(0,0,-1)))
        for sg in (-1,1): C.join(quad((sg*bw,bf,z0),(sg*bw,bf,z1),(sg*bw,yt,z1),(sg*bw,yt,z0),m,(-sg,0,0)))
        for sg in (-1,1): C.join(bbox((sg*(bw+.03),yt+.0,(z0+z1)/2),(.075,.02,z1-z0),'black',.006 if q==0 else 0)); 
        C.join(bbox((0,yt,z1+.02),(bw*2+.1,.02,.06),'black',.006 if q==0 else 0))
        if q==0:
            for sg in (-1,1): C.join(tube([(sg*.66,1.16,z0+.05),(sg*.60,1.62,z0+.02),(sg*.52,1.66,z0+.02)],.022,'black',8))
            C.join(tube([(-.54,1.66,z0+.02),(.54,1.66,z0+.02)],.022,'black',8))
    p['extra']=ex; p['bed']=(bu0,bu1,bw); return p
def b_pickup(q):
    return car(pickup(),q)
DEF['pickup']=b_pickup

# ─────────────────────────── car under a cover
def covered(q):
    L=4.35; s=Soup()
    rng=np.random.default_rng(4)
    B=Shell(L,.10,[(0,.72),(.3,.86),(1.1,.98),(1.9,1.42),(2.9,1.42),(3.7,1.02),(L-.2,.94),(L,.86)],[(.10,.90),(.5,.86),(.86,.82),(1.42,.62)],[(.10,-.0),(.6,.03),(1.42,.10)],[(.10,L),(.6,L-.03),(1.42,L-.10)],Hm=1.42,rcf=.3,rcr=.3,bowf=.12,bowr=.10,er=.14,crown=.03,ns=(30,12,5)[q],nf=(8,3,2)[q],nc=(5,2,1)[q],dy=(.10,.3,.6)[q],elev=(4,2,1)[q],lidn=(5,2,1)[q],m='cover',
      taper=lambda u:np.interp(u,[0,1.2,2.0,2.9,3.8,L],[1,.99,.97,.97,.99,1]))
    G=B.G.copy()
    if q<2:
        J=len(B.levels)
        for i in range(G.shape[1]):
            u=G[0,i,2]; w=.022*math.sin(i*2.1)+.014*math.sin(i*4.7+1)
            for j in range(G.shape[0]):
                f=max(0,1-(G[j,i,1])/.95)**.8; n=np.array([1 if G[j,i,0]>.5 else 0,0,np.sign(u) if abs(u)>L/2-.4 else 0]); G[j,i]+=n*w*f*2.0
    s=orient(grid_soup(G,'cover'),(0,.6,0)); A=s.sym()
    if q==0:
        for u in (.95,3.35): A.join(tube([(x,1.5,u-L/2) if 0 else (B.side(u,y)[0]*[sg,1,1]+[sg*.012,0,0]) for sg,y in [(1,.15),(1,.45),(1,.75)]],.007,'rubber',4)); 
    wh=[]
    pos=[(.70,.285,.78-L/2),(-.70,.285,.78-L/2),(.70,.285,3.28-L/2),(-.70,.285,3.28-L/2)]; W0=wheel(.285,.17,'steel',max(q,1))
    for i,c in enumerate(pos): A.join((W0 if i%2==0 else W0.xf(roty(math.pi))).xf(t=c))
    meta=dict(length=L,width=1.8,height=1.45,wheels=[],seats=[],doors=[],steerTilt=0,eye=[0,1,0],head=[],tail=[],belt=1,roofY=1.45,roofZ=0)
    return [('body',q,A,(0,0,0))],meta
DEF['covered']=covered
