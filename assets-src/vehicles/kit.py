# Vehicle modelling kit (Blender python: uses mathutils CDT + BVH + numpy). Authored geometry only.
# Design space: u = metres back from the front end, y = up, x = right.  Output space: x right, y up, z = u - L/2 (forward = -Z).
import math, json, struct, sys, os
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from mathutils.bvhtree import BVHTree

def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) / 255 for i in (0, 2, 4))

# name: (color sRGB, paintmask 0/0.5/1, rough, metal, channel)
CH = dict(none=0, head=1, tail=2, brake=3, indL=4, indR=5, reverse=6, interior=7, beacon=8, route=9, drl=10, plate=20, routeg=21, decal=30, dest=31)
MATS = {
  'paint': ('#ffffff', 1, .44, 0, 0), 'paint2': ('#ffffff', .5, .44, 0, 0), 'paintin': ('#c9c9c9', 1, .55, 0, 0),
  'mirrorglass': ('#6d7982', 0, .07, 1, 0),
  'chrome': ('#d6d8da', 0, .14, 1, 0), 'steel': ('#a9acaf', 0, .38, .85, 0), 'alu': ('#c2c5c8', 0, .3, .9, 0), 'darksteel': ('#54575a', 0, .5, .7, 0),
  'black': ('#1c1d1f', 0, .55, 0, 0), 'gloss': ('#0d0e10', 0, .12, 0, 0), 'plastic': ('#2c2e30', 0, .7, 0, 0), 'greyplastic': ('#55585a', 0, .7, 0, 0),
  'rubber': ('#131315', 0, .85, 0, 0), 'tyre': ('#1b1b1c', 0, .93, 0, 0), 'dark': ('#08080a', 0, .95, 0, 0), 'under': ('#17171a', 0, .95, 0, 0),
  'glass': ('#1a2326', 0, .04, 0, 0), 'glassgreen': ('#23332e', 0, .04, 0, 0), 'lens': ('#c8d0d4', 0, .04, 0, 0), 'glassop': ('#1d272b', 0, .07, .0, 0), 'privacy': ('#07090a', 0, .05, 0, 0),
  'white': ('#e9e6de', 0, .35, 0, 0), 'cream': ('#ede3c8', 0, .34, 0, 0), 'red': ('#b8322a', 0, .34, 0, 0), 'yellow': ('#e8b92e', 0, .34, 0, 0), 'blue': ('#1f4e9c', 0, .34, 0, 0),
  'headlens': ('#dfe6ea', 0, .06, 0, 1), 'reflector': ('#eef0f0', 0, .16, .9, 1), 'headdark': ('#3a3e42', 0, .25, .3, 0), 'drl': ('#eef4f8', 0, .1, 0, 10),
  'tail': ('#7a1212', 0, .16, 0, 2), 'brake': ('#8a1512', 0, .16, 0, 3), 'ind': ('#b8621c', 0, .16, 0, 5), 'reverse': ('#c4c6c4', 0, .16, 0, 6), 'gasket': ('#0c0c0d', 0, .6, 0, 0),
  'tyrewall': ('#222224', 0, .88, 0, 0), 'rimshade': ('#2a2c2e', 0, .7, .2, 0), 'rimlt': ('#8f9294', 0, .45, .35, 0), 'rimdk': ('#6d7073', 0, .5, .35, 0), 'reflred': ('#7c1512', 0, .2, 0, 0),
  'beacon': ('#1c50c8', 0, .08, 0, 8), 'taxi': ('#f0b91e', 0, .3, 0, 7), 'lampin': ('#f2f1e6', 0, .4, 0, 7),
  'seat': ('#4b4640', 0, .92, 0, 0), 'seatdark': ('#2b2b2e', 0, .9, 0, 0), 'seatbeige': ('#a48e6e', 0, .85, 0, 0), 'seatred': ('#a5302a', 0, .45, 0, 0), 'seatblue': ('#31476e', 0, .85, 0, 0), 'seatbrown': ('#6b4630', 0, .75, 0, 0),
  'dash': ('#26272a', 0, .8, 0, 0), 'dashgrey': ('#4b4d50', 0, .8, 0, 0), 'carpet': ('#242322', 0, .97, 0, 0), 'headliner': ('#cfcabd', 0, .95, 0, 0), 'headdarkl': ('#6d6b66', 0, .95, 0, 0), 'trim': ('#3f3c38', 0, .85, 0, 0), 'trimlight': ('#b9b3a3', 0, .8, 0, 0),
  'floor': ('#4a4a48', 0, .85, 0, 0), 'gauge': ('#d7d9d0', 0, .5, 0, 7), 'wood': ('#8a6240', 0, .8, 0, 0), 'woodgrey': ('#8b8172', 0, .9, 0, 0), 'canvas': ('#6b7057', 0, .95, 0, 0), 'cover': ('#ffffff', 1, .8, 0, 0),
  'rail': ('#d9b43a', 0, .4, 0, 0), 'leather': ('#5a2f1f', 0, .5, 0, 0), 'horse': ('#5b3a25', 0, .75, 0, 0), 'mane': ('#1e1613', 0, .9, 0, 0),
  'plate': ('#f4f4f0', 0, .35, 0, 20), 'decal': ('#ffffff', 0, .4, 0, 30), 'routeg': ('#111111', 0, .3, 0, 21), 'dest': ('#111111', 0, .3, 0, 31), 'white2': ('#f5f5f2', 0, .3, 0, 0),
}
MID = {}; MLIST = []
def mid(m):
    if m not in MID: MID[m] = len(MLIST); MLIST.append(m)
    return MID[m]
def matdef(m):
    if isinstance(m, tuple):  # ('#hex', paint, rough, metal, channel)
        t = list(m) + [0, .5, 0, 0][len(m) - 1:]; return tuple(t)
    return MATS[m]
def is_glass(m): return m in ('glass', 'glassgreen', 'privacy', 'lens')

# ───────────────────────────── curves
def lin(p):
    p = np.array(p, float); return lambda t: np.interp(t, p[:, 0], p[:, 1])
def pch(p):
    p = np.array(p, float); x, y = p[:, 0], p[:, 1]; n = len(x)
    if n < 3: return lin(p)
    h = np.diff(x); d = np.diff(y) / h; m = np.zeros(n)
    for i in range(1, n - 1):
        if d[i-1] * d[i] > 0:
            w1 = 2*h[i] + h[i-1]; w2 = h[i] + 2*h[i-1]; m[i] = (w1 + w2) / (w1 / d[i-1] + w2 / d[i])
    m[0], m[-1] = d[0], d[-1]
    def f(t):
        t = np.clip(np.asarray(t, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, n - 2)
        s = (t - x[i]) / h[i]; s2 = s*s; s3 = s2*s
        return (2*s3-3*s2+1)*y[i] + (s3-2*s2+s)*h[i]*m[i] + (-2*s3+3*s2)*y[i+1] + (s3-s2)*h[i]*m[i+1]
    return f

# ───────────────────────────── triangle soup
class Soup:
    def __init__(s):
        s.P = np.zeros((0,3,3)); s.N = np.zeros((0,3,3)); s.M = np.zeros(0,int); s.T = np.zeros(0,object); s.UV = np.zeros((0,3,2)); s.UM = np.zeros(0)
    def add(s, P, N, m, tag='', uv=None, um=None):
        P = np.asarray(P, float).reshape(-1,3,3); N = np.asarray(N, float).reshape(-1,3,3); n = len(P)
        if n == 0: return s
        g = np.cross(P[:,1]-P[:,0], P[:,2]-P[:,0]); ar = np.linalg.norm(g, axis=1); ok = ar > 1e-10
        ln = np.linalg.norm(N, axis=2, keepdims=True); bad = ln[:,:,0] < 1e-6
        N = N / np.where(ln < 1e-9, 1, ln)
        if bad.any(): N[bad] = np.repeat((g/np.maximum(ar,1e-12)[:,None])[:,None,:],3,1)[bad]
        flip = (g * N.sum(1)).sum(1) < 0
        P = P.copy(); N = N.copy()
        P[flip] = P[flip][:, ::-1]; N[flip] = N[flip][:, ::-1]
        UV = np.zeros((n,3,2)) if uv is None else np.asarray(uv, float).reshape(-1,3,2).copy(); UV[flip] = UV[flip][:, ::-1]
        M = np.full(n, mid(m)) if not isinstance(m, np.ndarray) else m
        T = np.full(n, tag, object) if not isinstance(tag, np.ndarray) else tag
        U = np.zeros(n) if um is None else (np.full(n, um) if np.isscalar(um) else um)
        s.P = np.concatenate([s.P, P[ok]]); s.N = np.concatenate([s.N, N[ok]]); s.M = np.concatenate([s.M, M[ok]]); s.T = np.concatenate([s.T, T[ok]])
        s.UV = np.concatenate([s.UV, UV[ok]]); s.UM = np.concatenate([s.UM, U[ok]]); return s
    def join(s, o): return s.add(o.P, o.N, o.M, o.T, o.UV, o.UM)
    def sub(s, k):
        o = Soup(); o.P, o.N, o.M, o.T, o.UV, o.UM = s.P[k], s.N[k], s.M[k], s.T[k], s.UV[k], s.UM[k]; return o
    def copy(s): return s.sub(np.ones(len(s.P), bool))
    def xf(s, R=None, t=(0,0,0), scale=None):
        o = s.copy()
        if scale is not None: o.P = o.P * np.array(scale); o.N = o.N / np.array(scale)
        if R is not None: o.P = o.P @ np.asarray(R).T; o.N = o.N @ np.asarray(R).T
        o.P = o.P + np.array(t); r = Soup(); r.join(o); return r
    def mirror(s):
        o = s.copy(); o.P = o.P * [-1,1,1]; o.N = o.N * [-1,1,1]
        dm = (o.UM != 0); o.UV[dm, :, 0] = o.UM[dm][:, None] - o.UV[dm, :, 0]
        ir = mid('ind'); il = mid(MATS['ind'][:4] + (4,)); o.M = np.where(o.M == ir, il, o.M)
        o.T = np.array([t[:-1] + 'L' if t.endswith('_R') else t for t in o.T], object); r = Soup(); r.join(o); return r
    def sym(s): return s.copy().join(s.mirror())
    def setmat(s, m, k=None):
        if k is None: s.M[:] = mid(m)
        else: s.M[k] = mid(m)
        return s
    def tag(s, t): s.T[:] = t; return s
    def __len__(s): return len(s.P)

def rotx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def roty(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rotz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])

def grid_soup(G, m, closed_u=False, tag='', flat=False):
    """G[j,i,3] grid -> area-weighted smooth normals. Orientation is fixed by the caller through `out` check: normals follow (dj x di)."""
    J, I, _ = G.shape
    q = []
    for j in range(J-1):
        for i in range(I-1 if not closed_u else I):
            i2 = (i+1) % I; q.append((j*I+i, j*I+i2, (j+1)*I+i2, (j+1)*I+i))
    q = np.array(q); V = G.reshape(-1,3)
    return quads_soup(V, q, m, tag)
def quads_soup(V, q, m, tag=''):
    a, b, c, d = V[q[:,0]], V[q[:,1]], V[q[:,2]], V[q[:,3]]
    fn = np.cross(c - a, d - b)
    key = np.round(V, 5); _, w = np.unique(key, axis=0, return_inverse=True); w = w.reshape(-1)
    N = np.zeros((w.max()+1, 3))
    for k in range(4): np.add.at(N, w[q[:,k]], fn)
    N = N[w]; ln = np.linalg.norm(N, axis=1, keepdims=True); N = N / np.where(ln < 1e-12, 1, ln)
    T = np.concatenate([q[:, [0,1,2]], q[:, [0,2,3]]])
    s = Soup(); s.add(V[T], N[T], m, tag); return s
def orient(s, center):
    """flip all normals if they point toward center on average"""
    c = s.P.mean(1); d = ((c - np.array(center)) * s.N.mean(1)).sum(1)
    if d.sum() < 0: o = s.copy(); o.N = -o.N; r = Soup(); r.join(o); return r
    return s

# ───────────────────────────── primitives (output space)
def bbox(c, size, m, bevel=0.01, R=None, tag='', skip=''):
    c = np.array(c, float); h = np.array(size, float) / 2; b = min(bevel, h.min() * .95)
    s = Soup(); Ps = []; Ns = []
    ax = [(0,1,2),(1,2,0),(2,0,1)]
    names = {(0,1):'R',(0,-1):'L',(1,1):'T',(1,-1):'B',(2,1):'K',(2,-1):'F'}
    def P(sg, a):  # corner vertex belonging to face axis a
        p = sg * (h - b); p[a] = sg[a] * h[a]; return p
    for a, u, v in ax:
        for sa in (1,-1):
            if names[(a,sa)] in skip: continue
            cs = []
            for su, sv in ((-1,-1),(1,-1),(1,1),(-1,1)):
                sg = np.zeros(3); sg[a]=sa; sg[u]=su; sg[v]=sv; cs.append(P(sg, a))
            n = np.zeros(3); n[a]=sa
            for t in ((0,1,2),(0,2,3)): Ps.append([cs[k] for k in t]); Ns.append([n]*3)
    if b > 1e-5:
        for a, u, v in ax:  # edges parallel to a, between faces u and v
            for su in (1,-1):
                for sv in (1,-1):
                    if names[(u,su)] in skip or names[(v,sv)] in skip: continue
                    q = []; nn = []
                    for sa, f in ((-1,u),(1,u),(1,v),(-1,v)):
                        sg = np.zeros(3); sg[a]=sa; sg[u]=su; sg[v]=sv; q.append(P(sg,f)); n=np.zeros(3); n[f]=sg[f]; nn.append(n)
                    for t in ((0,1,2),(0,2,3)): Ps.append([q[k] for k in t]); Ns.append([nn[k] for k in t])
        for sx in (1,-1):
            for sy in (1,-1):
                for sz in (1,-1):
                    sg = np.array([sx,sy,sz],float); 
                    if any(names[(a,int(sg[a]))] in skip for a in range(3)): continue
                    Ps.append([P(sg,a) for a in range(3)]); nn=[]
                    for a in range(3): n=np.zeros(3); n[a]=sg[a]; nn.append(n)
                    Ns.append(nn)
    P_ = np.array(Ps); N_ = np.array(Ns)
    if R is not None: P_ = P_ @ np.asarray(R).T; N_ = N_ @ np.asarray(R).T
    s.add(P_ + c, N_, m, tag); return s

def lathe(profile, m, seg=24, axis='x', c=(0,0,0), tag='', a0=0, a1=2*math.pi, sharp=0.5):
    """profile [(r, h)] revolved around axis; hard edges where the profile turns more than ~sharp rad are split."""
    p = np.array(profile, float); s = Soup(); n = len(p)
    d = np.diff(p, axis=0); ln = np.linalg.norm(d, axis=1); d = d / np.maximum(ln, 1e-9)[:, None]
    nr = np.stack([d[:,1], -d[:,0]], 1)  # segment normals in (r,h)
    closed = abs(a1 - a0 - 2*math.pi) < 1e-6
    A = np.linspace(a0, a1, seg+1)
    def vtx(k, sgm):
        nn = nr[sgm].copy()
        for o in (sgm-1, sgm+1):
            if 0 <= o < n-1 and ((o == sgm-1 and k == sgm) or (o == sgm+1 and k == sgm+1)):
                if np.dot(nr[o], nr[sgm]) > math.cos(sharp): nn = nr[sgm]*ln[sgm] + nr[o]*ln[o]
        return p[k], nn / max(np.linalg.norm(nn), 1e-9)
    Ps = []; Ns = []
    def w(rh, a):
        r, h = rh; ca, sa = math.cos(a), math.sin(a)
        return {'x': (h, r*ca, r*sa), 'y': (r*ca, h, -r*sa), 'z': (r*ca, r*sa, h)}[axis]
    for sgm in range(n-1):
        (p0,n0),(p1,n1) = vtx(sgm,sgm), vtx(sgm+1,sgm)
        for i in range(seg):
            a,b = A[i],A[i+1]
            q = [w(p0,a),w(p0,b),w(p1,b),w(p1,a)]; k = [w(n0,a),w(n0,b),w(n1,b),w(n1,a)]
            Ps += [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]; Ns += [[k[0],k[1],k[2]],[k[0],k[2],k[3]]]
    s.add(np.array(Ps)+np.array(c), Ns, m, tag); return s
def disc(r, m, c, axis='x', sgn=1, seg=20, tag='', dome=0.0, rings=1):
    pr = [(r*(1-k/rings), sgn*dome*(1-(1-k/rings)**2)) for k in range(rings+1)]
    s = lathe(pr, m, seg, axis, c, tag, sharp=3)
    i = {'x':0,'y':1,'z':2}[axis]
    if (s.N[:,:,i].mean()*sgn) < 0: o = s.copy(); o.N=-o.N; s=Soup(); s.join(o)
    return s
def tube(path, r, m, seg=8, tag='', caps=True, closed=False):
    p = np.array(path, float); n = len(p); rings = []
    t = np.gradient(p, axis=0) if not closed else (np.roll(p,-1,0)-np.roll(p,1,0))
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True),1e-9)
    up = np.array([0,1,0.]) if abs(t[0][1]) < .9 else np.array([1,0,0.])
    rr = r if hasattr(r,'__len__') else [r]*n
    for i in range(n):
        a = np.cross(t[i], up); a /= max(np.linalg.norm(a),1e-9); b = np.cross(a, t[i]); up = b
        rings.append([(a*math.cos(k*2*math.pi/seg)+b*math.sin(k*2*math.pi/seg)) for k in range(seg)])
    Ps=[];Ns=[]; N=np.array(rings)
    for i in range(n if closed else n-1):
        i2=(i+1)%n
        for k in range(seg):
            k2=(k+1)%seg; q=[(i,k),(i,k2),(i2,k2),(i2,k)]
            for tr in ((0,1,2),(0,2,3)): Ps.append([p[q[z][0]]+N[q[z]]*rr[q[z][0]] for z in tr]); Ns.append([N[q[z]] for z in tr])
    if caps and not closed:
        for i,sg in ((0,-1),(n-1,1)):
            for k in range(1,seg-1): Ps.append([p[i]+N[i,z]*rr[i] for z in (0,k,k+1)]); Ns.append([t[i]*sg]*3)
    s=Soup(); s.add(Ps,Ns,m,tag); return s
def quad(a,b,c,d,m,n=None,tag='',uv=None,um=0,two=False):
    """a,b,c,d = bottom-left, bottom-right, top-right, top-left as seen from the front face. uv = (u0,v0,u1,v1)"""
    a,b,c,d=[np.array(v,float) for v in (a,b,c,d)]
    if n is None: n=np.cross(b-a,d-a)
    U=None
    if uv: u0,v0,u1,v1=uv; U=[[(u0,v0),(u1,v0),(u1,v1)],[(u0,v0),(u1,v1),(u0,v1)]]
    s=Soup(); s.add([[a,b,c],[a,c,d]],[[n]*3]*2,m,tag,U,um)
    if two: s.add([[a,b,c],[a,c,d]],[[-np.array(n)]*3]*2,m,tag,U,um)
    return s
def extrude(poly, x0, x1, m, axis='x', bevel=0, tag='', caps=True, smooth=.6):
    """poly in (z,y) (axis x) or (x,y) (axis z) or (x,z) (axis y), extruded along the axis from x0 to x1."""
    p=np.array(poly,float); n=len(p)
    a=sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(n))
    if a<0: p=p[::-1]
    e=np.roll(p,-1,0)-p; ln=np.linalg.norm(e,axis=1); en=np.stack([e[:,1],-e[:,0]],1)/np.maximum(ln,1e-9)[:,None]
    def w(q,h): return {'x':(h,q[1],q[0]),'z':(q[0],q[1],h),'y':(q[0],h,q[1])}[axis]
    def wn(q): return {'x':(0,q[1],q[0]),'z':(q[0],q[1],0),'y':(q[0],0,q[1])}[axis]
    Ps=[];Ns=[]
    def nv(i,k):  # normal at vertex k for edge i
        o=i-1 if k==i else (i+1)%n
        if np.dot(en[i],en[o])>math.cos(smooth): v=en[i]*ln[i]+en[o]*ln[o]; return v/np.linalg.norm(v)
        return en[i]
    for i in range(n):
        j=(i+1)%n; q=[w(p[i],x0),w(p[j],x0),w(p[j],x1),w(p[i],x1)]; a,b=wn(nv(i,i)),wn(nv(i,j)); nn=[a,b,b,a]
        for t in ((0,1,2),(0,2,3)): Ps.append([q[k] for k in t]); Ns.append([nn[k] for k in t])
    if caps:
        out=delaunay_2d_cdt([Vector(v) for v in p],[],[list(range(n))],1,1e-6,True); V=out[0]
        for f in out[2]:
            for h,sg in ((min(x0,x1),-1),(max(x0,x1),1)):
                Ps.append([w(V[k],h) for k in f]); nn={'x':(sg,0,0),'z':(0,0,sg),'y':(0,sg,0)}[axis]; Ns.append([nn]*3)
    s=Soup(); s.add(Ps,Ns,m,tag); return s
def sweep(path, prof, up=(0,1,0), m='black', tag='', side=None, caps=True):
    """profile [(out, up)] closed polygon swept on path; out = horizontal normal given per point in `side`."""
    p=np.array(path,float); n=len(p); pr=np.array(prof,float); k=len(pr); sd=np.array(side,float); sd/=np.maximum(np.linalg.norm(sd,axis=1,keepdims=True),1e-9); up=np.array(up,float)
    G=p[:,None,:]+sd[:,None,:]*pr[None,:,0:1]+up[None,None,:]*pr[None,:,1:2]
    a=sum(pr[i-1][0]*pr[i][1]-pr[i][0]*pr[i-1][1] for i in range(k)); s=Soup(); Ps=[];Ns=[]
    e=np.roll(pr,-1,0)-pr; en=np.stack([e[:,1],-e[:,0]],1)*(1 if a>0 else -1); el=np.linalg.norm(en,axis=1); en/=np.maximum(el,1e-9)[:,None]
    def nn(i,kk): o=(i-1)%k if kk==i else (i+1)%k; v=en[i]*el[i]+en[o]*el[o] if np.dot(en[i],en[o])>.55 else en[i]; return v/np.linalg.norm(v)
    for i in range(k):
        j=(i+1)%k; na,nb=nn(i,i),nn(i,j)
        for q in range(n-1):
            A=[G[q,i],G[q,j],G[q+1,j],G[q+1,i]]; N=[sd[q]*na[0]+up*na[1],sd[q]*nb[0]+up*nb[1],sd[q+1]*nb[0]+up*nb[1],sd[q+1]*na[0]+up*na[1]]
            for t in ((0,1,2),(0,2,3)): Ps.append([A[z] for z in t]); Ns.append([N[z] for z in t])
    if caps:
        for q,sg in ((0,-1),(n-1,1)):
            tdir=(p[1]-p[0]) if q==0 else (p[-1]-p[-2]); c=G[q].mean(0)
            for i in range(k): Ps.append([c,G[q,i],G[q,(i+1)%k]]); Ns.append([tdir*sg]*3)
    s.add(Ps,Ns,m,tag); return s

# ───────────────────────────── 2D polygons
def rpoly(p, r=0.02, n=3):
    """round the corners of a polygon. p entries may be (x,y) or (x,y,r)."""
    out=[]; k=len(p); q=[np.array(v[:2],float) for v in p]
    if n<1: return np.array(q)
    for i in range(k):
        rr=p[i][2] if len(p[i])>2 else r; a,b,c=q[i-1],q[i],q[(i+1)%k]; d1=a-b; d2=c-b; l1=np.linalg.norm(d1); l2=np.linalg.norm(d2)
        if rr<=1e-4 or l1<1e-6 or l2<1e-6: out.append(b); continue
        d1/=l1; d2/=l2; ang=math.acos(max(-1,min(1,float(np.dot(d1,d2))))); 
        if ang>math.pi-.12: out.append(b); continue
        t=min(rr/math.tan(ang/2),l1*.48,l2*.48); s0=b+d1*t; s1=b+d2*t
        for z in range(n+1): w=z/n; out.append((1-w)**2*s0+2*w*(1-w)*b+w*w*s1)
    return np.array(out)
def area2(p): p=np.asarray(p); x,y=p[:,0],p[:,1]; return float((x*np.roll(y,-1)-np.roll(x,-1)*y).sum()/2)
def offset(p, d):
    p=np.asarray(p,float); n=len(p); sg=1 if area2(p)>0 else -1; out=[]
    for i in range(n):
        a=p[i]-p[i-1]; b=p[(i+1)%n]-p[i]; la,lb=np.linalg.norm(a),np.linalg.norm(b)
        if la<1e-7 or lb<1e-7: out.append(p[i]); continue
        na=np.array([a[1],-a[0]])/la; nb=np.array([b[1],-b[0]])/lb; m=na+nb; l=np.linalg.norm(m); m=m/l if l>1e-6 else na; c=max(.35,float(np.dot(m,na)))
        out.append(p[i]+m*(d*sg/c))
    return np.array(out)
def ribbon(p, w, closed=False):
    """polyline -> polygons (even-odd) of width w"""
    p=np.asarray([v[:2] for v in p],float)
    if closed: return [offset(p,w/2),offset(p,-w/2)]
    n=len(p); L=[];Rr=[]
    for i in range(n):
        a=p[i]-p[i-1] if i>0 else p[1]-p[0]; b=p[i+1]-p[i] if i<n-1 else a; a=a/max(np.linalg.norm(a),1e-9); b=b/max(np.linalg.norm(b),1e-9)
        na=np.array([-a[1],a[0]]); nb=np.array([-b[1],b[0]]); m=na+nb; m/=max(np.linalg.norm(m),1e-9); c=max(.4,float(np.dot(m,na))); L.append(p[i]+m*w/2/c); Rr.append(p[i]-m*w/2/c)
    return [np.array(L+Rr[::-1])]
def clip_half(p, a, b, keep_left=True):
    """clip polygon by the line a->b"""
    a=np.array(a,float); b=np.array(b,float); d=b-a; f=lambda q:(d[0]*(q[1]-a[1])-d[1]*(q[0]-a[0]))*(1 if keep_left else -1)
    out=[]; n=len(p)
    for i in range(n):
        P,Q=np.array(p[i][:2],float),np.array(p[(i+1)%n][:2],float); fp,fq=f(P),f(Q)
        if fp>=0: out.append(P)
        if fp*fq<0: out.append(P+(Q-P)*fp/(fp-fq))
    return np.array(out)
def circle(cx,cy,r,n=24,a0=0,a1=None):
    if a1 is None: return np.array([(cx+r*math.cos(2*math.pi*i/n),cy+r*math.sin(2*math.pi*i/n)) for i in range(n)])
    return np.array([(cx+r*math.cos(a0+(a1-a0)*i/n),cy+r*math.sin(a0+(a1-a0)*i/n)) for i in range(n+1)])
def rect(x0,y0,x1,y1,r=0,n=3): return rpoly([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],r,n)
def inpoly(P, poly):
    x,y=P[:,0],P[:,1]; inside=np.zeros(len(P),bool); n=len(poly); j=n-1
    for i in range(n):
        xi,yi=poly[i]; xj,yj=poly[j]
        if yi!=yj: inside^=((yi>y)!=(yj>y))&(x<(xj-xi)*(y-yi)/(yj-yi)+xi)
        j=i
    return inside

# ───────────────────────────── region cutter ("knife project")
class Reg:
    def __init__(s, polys, mat=None, inset=0, tag=None, delete=False, wall='dark', uv=None, bb=None, uflip=False, where=None):
        if isinstance(polys, np.ndarray) and polys.ndim==2: polys=[polys]
        s.polys=[np.asarray(p,float) for p in polys]; s.mat=mat; s.inset=inset; s.tag=tag; s.delete=delete; s.wall=wall; s.uv=uv; s.uflip=uflip; s.where=where
        q=np.concatenate(s.polys); s.bb=bb or (q[:,0].min(),q[:,1].min(),q[:,0].max(),q[:,1].max())
    def inside(s,P):
        r=np.zeros(len(P),bool)
        for p in s.polys: r^=inpoly(P,p)
        return r

STAT={}
def cut(S, view, regs, L, sel=None, th=.25, clipbb=True):
    r=cut_(S,view,regs,L,sel,th,clipbb)
    if '--vv' in sys.argv: print('   cut',view,len(S),'->',len(r))
    return r
def cut_(S, view, regs, L, sel=None, th=.25, clipbb=True):
    """view: side (u,y) | front (x,y) | rear (x,y) | top (x,u). Regions apply in order (later wins); tags are independent of materials."""
    if not len(S) or not regs: return S
    n=S.N.mean(1); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); hl=L/2
    pr={'side':lambda p:np.stack([p[...,2]+hl,p[...,1]],-1),'front':lambda p:p[...,:2],'rear':lambda p:p[...,:2],'top':lambda p:np.stack([p[...,0],p[...,2]+hl],-1)}[view]
    g=np.cross(S.P[:,1]-S.P[:,0],S.P[:,2]-S.P[:,0]); g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-12)
    d={'side':g[:,0],'front':-g[:,2],'rear':g[:,2],'top':g[:,1]}[view]
    k=d>th
    if sel is not None: k&=sel(S)
    Q=pr(S.P)
    if clipbb:
        lo=np.min([r.bb[:2] for r in regs],0)-.01; hi=np.max([r.bb[2:] for r in regs],0)+.01
        k&=(Q.max(1)>=lo).all(1)&(Q.min(1)<=hi).all(1)
    if not k.any(): return S
    rest=S.sub(~k); A=S.sub(k); Q=Q[k]
    key=np.round(Q.reshape(-1,2),5); uq,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1,3)
    a2=(uq[inv[:,1]]-uq[inv[:,0]]); b2=(uq[inv[:,2]]-uq[inv[:,0]]); ar=a2[:,0]*b2[:,1]-a2[:,1]*b2[:,0]
    good=np.abs(ar)>1e-9; A=A.sub(good); inv=inv[good]; ar=ar[good]; inv2=inv.copy(); inv2[ar<0]=inv2[ar<0][:,::-1]
    V=[Vector(v) for v in uq]; E=[]
    for r in regs:
        for p in r.polys:
            b=len(V); V+= [Vector(v) for v in p]; m=len(p); E+=[(b+i,b+(i+1)%m) for i in range(m)]
    o=delaunay_2d_cdt(V,E,[list(map(int,f)) for f in inv2],1,1e-6,True)
    OV=np.array([tuple(v) for v in o[0]]); F=[];src=[]
    for f,of in zip(o[2],o[5]):
        if of: F.append(f); src.append(of[0])
    if not F: return S
    F=np.array(F); src=np.array(src); tri=uq[inv[src]]; pts=OV[F]
    a,b,c=tri[:,0],tri[:,1],tri[:,2]; den=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1])
    w0=((b[:,1]-c[:,1])[:,None]*(pts[:,:,0]-c[:,0:1])+(c[:,0]-b[:,0])[:,None]*(pts[:,:,1]-c[:,1:2]))/den[:,None]
    w1=((c[:,1]-a[:,1])[:,None]*(pts[:,:,0]-c[:,0:1])+(a[:,0]-c[:,0])[:,None]*(pts[:,:,1]-c[:,1:2]))/den[:,None]
    W=np.stack([w0,w1,1-w0-w1],-1)
    W=np.clip(W,-.02,1.02)
    P=np.einsum('ijk,ikl->ijl',W,A.P[src]); N=np.einsum('ijk,ikl->ijl',W,A.N[src]); UV=np.einsum('ijk,ikl->ijl',W,A.UV[src])
    N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-9)
    M=A.M[src].copy(); T=A.T[src].copy(); UM=A.UM[src].copy(); cen=pts.mean(1); own=np.full(len(F),-1); dele=np.zeros(len(F),bool)
    for ri,r in enumerate(regs):
        ins=r.inside(cen)
        if r.where is not None: ins&=r.where(P.mean(1))
        if r.tag is not None: T[ins]=r.tag
        if r.mat is not None or r.delete or r.inset:
            own[ins]=ri; dele[ins]=r.delete
            if r.mat is not None: M[ins]=mid(r.mat)
            if r.uv is not None:
                u0,v0,u1,v1=r.uv; bx=r.bb; t=(pts[ins]-np.array(bx[:2]))/np.array([bx[2]-bx[0],bx[3]-bx[1]])
                if r.uflip: t[...,0]=1-t[...,0]
                UV[ins]=np.stack([u0+(u1-u0)*t[...,0],v0+(v1-v0)*t[...,1]],-1); UM[ins]=u0+u1
    out=Soup()
    walls=Soup()
    for ri,r in enumerate(regs):
        if not r.inset or r.delete: continue
        k=np.where(own==ri)[0]
        if not len(k): continue
        cnt={}
        for f in k:
            for e in range(3):
                i,j=F[f][e],F[f][(e+1)%3]; cnt.setdefault((min(i,j),max(i,j)),[]).append((f,e))
        Ps=[];Ns=[];Tt=[]
        for ed,l in cnt.items():
            if len(l)!=1: continue
            f,e=l[0]; e2=(e+1)%3; p0,p1=P[f][e],P[f][e2]
            if abs(p0[0])<1e-4 and abs(p1[0])<1e-4: continue
            n0,n1=N[f][e],N[f][e2]; q0,q1=p0-n0*r.inset,p1-n1*r.inset
            inn=P[f].mean(0)-(p0+p1)/2; dd=(p1-p0)/max(np.linalg.norm(p1-p0),1e-9); inn-=dd*np.dot(inn,dd); inn-=n0*np.dot(inn,n0)
            Ps+=[[p0,p1,q1],[p0,q1,q0]]; Ns+=[[inn]*3]*2; Tt+=[T[f]]*2
        P[k]=P[k]-N[k]*r.inset
        if Ps: walls.add(Ps,Ns,r.wall,np.array(Tt,object))
    kk=~dele; out.add(P[kk],N[kk],M[kk],T[kk],UV[kk],UM[kk]); out.join(walls); out.join(rest); return out

# ───────────────────────────── body shell
class Shell:
    """Half (x>=0) smooth body: stacked rounded-rectangle outlines + rounded top edge + crowned lid."""
    def __init__(s, L, y0, H, W, F, R, Hm=None, rcf=.12, rcr=.1, bowf=.06, bowr=.03, er=.05, crown=.03, taper=None, ns=24, nf=6, nc=4, dy=.12, elev=3, lidn=5, extra=(), flare=None, m='paint', tag='', spine=.4, ulist=None, ytw=None, lid=True):
        fH=pch(H) if not callable(H) else H; fW=lin(W); fF=lin(F); fR=lin(R)
        Hm=Hm or max(v for _,v in H); s.L=L; top=Hm-er
        ks=sorted(set([round(v,4) for v in [y0,top,*extra,*[p[0] for p in W],*[p[0] for p in F],*[p[0] for p in R]] if y0-1e-6<=v<=top+1e-6]))
        lv=[ks[0]]
        for v in ks[1:]:
            n=max(1,math.ceil((v-lv[-1])/dy-1e-6)); b=lv[-1]; lv+=[b+(v-b)*(i+1)/n for i in range(n)]
        mg=.004 if dy<.2 else dy*.45; o=[lv[0]]
        for v in lv[1:-1]:
            if v-o[-1]>mg and lv[-1]-v>mg: o.append(v)
        lv=o+[lv[-1]]
        tp=taper or (lambda u:np.ones_like(u)); fl=flare or (lambda u,y:0*u)
        # outline parameters
        def loop(yn, inset=0., rise=0., rk=None):
            w=float(fW(min(yn,Hm)))-inset; uf=float(fF(min(yn,Hm)))+inset; ur=float(fR(min(yn,Hm)))-inset
            rf=max(.01,min(rcf-inset*.6,w*.8)); rr=max(.01,min(rcr-inset*.6,w*.8))
            pts=[]
            for i in range(nf): x=(w-rf)*i/nf; pts.append((x,uf+bowf*(x/w)**2))
            for i in range(nc+1): a=math.pi/2*i/nc; x=w-rf+rf*math.sin(a); pts.append((x,uf+rf*(1-math.cos(a))+bowf*(x/w)**2))
            u0=uf+rf+bowf; u1=ur-rr-bowr
            if ulist is not None:
                us=[u for u in ulist if u0+.02<u<u1-.02]
                # constant count: map list linearly
                t=np.array(ulist); t=(t-t[0])/(t[-1]-t[0]); us=u0+(u1-u0)*t[1:-1]
            else: us=[u0+(u1-u0)*i/ns for i in range(1,ns)]
            pts+=[(w,u) for u in us]
            for i in range(nc+1): a=math.pi/2*i/nc; x=w-rr+rr*math.cos(a); pts.append((x,ur-rr+rr*math.sin(a)-bowr*(x/w)**2))
            for i in range(nf-1,-1,-1): x=(w-rr)*i/nf; pts.append((x,ur-bowr*(x/w)**2))
            pts=np.array(pts); x=pts[:,0]*tp(pts[:,1]); u=pts[:,1]
            yy0=y0 if ytw is None else y0+ytw(u)
            h=fH(u); y=yy0+(min(yn,top)-y0)/(top-y0)*(h-er-yy0)+rise
            x=x+np.where(x>.4*w,fl(u,y),0)
            return np.stack([x,y,u-L/2],1)
        rows=[loop(v) for v in lv]
        for k in range(1,elev+1):
            a=math.pi/2*k/elev; rows.append(loop(top,er*(1-math.cos(a)),er*math.sin(a)))
        s.rim=rows[-1].copy(); s.levels=lv
        if lid:
            e=rows[-1]; u=e[:,2]+L/2; ua,ub=u.min()+spine,u.max()-spine
            q=np.stack([np.zeros(len(u)),e[:,1],np.clip(u,ua,ub)-L/2],1); mx=e[:,0].max()
            for k in range(1,lidn+1):
                t=k/lidn; p=e*(1-t)+q*t; uu=p[:,2]+L/2
                edge=np.minimum(1,(1-(1-t)**2))
                p[:,1]=np.interp(0,[0,1],[0,1])+fH(uu)+crown*edge; rows.append(p)
        G=np.array(rows); s.G=G; s.fH=fH
        sp=grid_soup(G,m,tag=tag); sp=orient(sp,(0,(y0+Hm)/2,G[:,:,2].mean()))
        s.soup=sp; s._bvh=None; s.base=sp.copy()
    def bvh(s):
        if s._bvh is None:
            P=s.base.P.reshape(-1,3); s._bvh=BVHTree.FromPolygons([tuple(p) for p in P],[(i,i+1,i+2) for i in range(0,len(P),3)])
        return s._bvh
    def ray(s,o,d):
        r=s.bvh().ray_cast(Vector(o),Vector(d)); return (np.array(r[0]),np.array(r[1])) if r[0] is not None else (None,None)
    def side(s,u,y):
        p,n=s.ray((3,y,u-s.L/2),(-1,0,0)); 
        if p is None: q=s.bvh().find_nearest(Vector((2,y,u-s.L/2))); p,n=np.array(q[0]),np.array(q[1])
        return p,(n if n[0]>0 else -n)
    def front(s,x,y):
        if x<0: p,n=s.front(-x,y); return p*[-1,1,1],n*[-1,1,1]
        p,n=s.ray((x,y,-20),(0,0,1))
        if p is None: q=s.bvh().find_nearest(Vector((x,y,-20))); p,n=np.array(q[0]),np.array(q[1])
        return p,(n if n[2]<0 else -n)
    def rear(s,x,y):
        if x<0: p,n=s.rear(-x,y); return p*[-1,1,1],n*[-1,1,1]
        p,n=s.ray((x,y,20),(0,0,-1))
        if p is None: q=s.bvh().find_nearest(Vector((x,y,20))); p,n=np.array(q[0]),np.array(q[1])
        return p,(n if n[2]>0 else -n)
    def top(s,x,u):
        if x<0: p,n=s.top(-x,u); return p*[-1,1,1],n*[-1,1,1]
        p,n=s.ray((x,9,u-s.L/2),(0,-1,0))
        if p is None: q=s.bvh().find_nearest(Vector((x,9,u-s.L/2))); p,n=np.array(q[0]),np.array(q[1])
        return p,(n if n[1]>0 else -n)
    def ring(s,y,u0=-99,u1=99,front=True,step=.06):
        """outline path at height y (x>=0 half), by nearest-surface lookups, from the centre outward."""
        out=[];nr=[]
        G=s.G; 
        for i in range(G.shape[1]):
            col=G[:len(s.levels)+1,i]; yy=col[:,1]
            j=np.searchsorted(yy,y); 
            if j<=0: p=col[0]
            elif j>=len(yy): p=col[-1]
            else: t=(y-yy[j-1])/(yy[j]-yy[j-1]); p=col[j-1]*(1-t)+col[j]*t
            p=p.copy(); p[1]=y; u=p[2]+s.L/2
            out.append(p)
        P=np.array(out); t=np.gradient(P,axis=0); n=np.stack([-t[:,2],0*t[:,0],t[:,0]],1); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
        c=np.array([0,y,P[:,2].mean()]); 
        if ((P-c)*n).sum()<0: n=-n
        n[0]=[0,0,-1]; n[-1]=[0,0,1]
        u=P[:,2]+s.L/2; k=(u>=u0)&(u<=u1); return P[k],n[k]

def inner(S, t, m, tagkeep=True, sel=None):
    """inward offset copy facing inside (door cards, headliner, pillars)"""
    k=np.array([not is_glass(MLIST[v]) and MLIST[v] not in ('dark',) for v in S.M]) if len(S) else np.zeros(0,bool)
    if sel is not None: k&=sel(S.P.mean(1))
    a=S.sub(k); o=Soup(); o.add(a.P-a.N*t,-a.N,m,a.T.copy()); return o

def split_y(S, y):
    """cut every triangle that crosses the height y"""
    d=S.P[:,:,1]-y; k=(d.min(1)<-1e-4)&(d.max(1)>1e-4); o=S.sub(~k)
    for i in np.nonzero(k)[0]:
        for sg in (1,-1):
            P=[];N=[]
            for a in range(3):
                b=(a+1)%3; da,db=d[i,a]*sg,d[i,b]*sg
                if da>=0: P.append(S.P[i,a]); N.append(S.N[i,a])
                if (da>0)!=(db>0) and abs(da-db)>1e-9: q=da/(da-db); P.append(S.P[i,a]*(1-q)+S.P[i,b]*q); N.append(S.N[i,a]*(1-q)+S.N[i,b]*q)
            for c in range(1,len(P)-1): o.add([[P[0],P[c],P[c+1]]],[[N[0],N[c],N[c+1]]],np.array([S.M[i]]),np.array([S.T[i]],object))
    return o

def lining(S, t, m, sel=None, rim=True):
    """watertight inner lining: S (clean skin, openings already cut out) moved inward by t with one shared normal per point, and a reveal back to the skin round every opening. m = material or function(face centres) -> list of materials"""
    if sel is not None: S=S.sub(sel(S.P.mean(1)))
    S=fix_t(S); n=len(S); o=Soup()
    if not n: return o
    K=np.round(S.P.reshape(-1,3)*2000).astype(np.int64); u,inv=np.unique(K,axis=0,return_inverse=True); inv=inv.reshape(-1); V=u/2000.
    N=np.zeros_like(V); g=np.cross(S.P[:,1]-S.P[:,0],S.P[:,2]-S.P[:,0]); w=np.linalg.norm(g,axis=1); np.add.at(N,inv,S.N.reshape(-1,3)*np.repeat(np.sqrt(w)+1e-6,3)[:,None]); N[np.abs(V[:,0])<.002,0]=0; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    W=V-N*t; F=inv.reshape(-1,3); mm=m(S.P.mean(1)) if callable(m) else np.full(n,mid(m)); mm=np.asarray(mm); o.add(W[F],-N[F],mm,S.T.copy())
    if rim:
        E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); E2=np.sort(E,1); code=E2[:,0]*len(V)+E2[:,1]; _,ix,ct=np.unique(code,return_index=True,return_counts=True); out=V-N*.006; C=S.P.mean(1)
        for e in ix[ct==1]:
            a,b=E[e]; f=e%n
            if abs(V[a,0])<.004 and abs(V[b,0])<.004: continue
            d=V[b]-V[a]; nn=np.cross(d,N[a]+N[b]); nn/=max(np.linalg.norm(nn),1e-9); 
            if nn@(C[f]-(V[a]+V[b])/2)>0: nn=-nn
            o.add([[W[a],W[b],out[b]],[W[a],out[b],out[a]]],[[nn]*3]*2,np.array([mm[f]]*2),np.array([S.T[f]]*2,object))
    return o

def fix_t(S, tol=.0009):
    """remove T-junctions left by the region cuts (cracks sparkle against the sky)"""
    from mathutils.kdtree import KDTree
    S=S.copy(); S.P=np.round(S.P*2000)/2000
    for it in range(4):
        n=len(S); K=np.round(S.P.reshape(-1,3)*2000).astype(np.int64); u,inv=np.unique(K,axis=0,return_inverse=True); inv=inv.reshape(-1,3)
        ok=(inv[:,0]!=inv[:,1])&(inv[:,1]!=inv[:,2])&(inv[:,0]!=inv[:,2])
        if not ok.all(): S=S.sub(ok); inv=inv[ok]; n=len(S)
        E=np.concatenate([inv[:,[0,1]],inv[:,[1,2]],inv[:,[2,0]]]); E2=np.sort(E,1); code=E2[:,0]*len(u)+E2[:,1]; _,ix,ct=np.unique(code,return_index=True,return_counts=True)
        sg=ix[ct==1]
        if not len(sg): break
        vs=np.unique(E2[sg]); V=u/2000.; kd=KDTree(len(vs))
        for i in vs: kd.insert(Vector(V[i]),int(i))
        kd.balance(); todo={}
        for e in sg:
            a,b=E[e]; t=e%n; k=e//n
            if t in todo: continue
            A,Bb=V[a],V[b]; d=Bb-A; l=np.linalg.norm(d)
            if l<.004: continue
            hits=[]
            for co,i,_ in kd.find_range(Vector((A+Bb)/2),l/2+1e-4):
                if i==a or i==b: continue
                q=V[i]-A; s=float(np.dot(q,d))/l/l
                if s<=.001 or s>=.999: continue
                if np.linalg.norm(q-d*s)<tol: hits.append((s,i))
            if hits: hits.sort(); todo[t]=(k,hits)
        if not todo: break
        keep=np.ones(n,bool); add=[]
        for t,(k,hits) in todo.items():
            keep[t]=False; o=[k,(k+1)%3,(k+2)%3]; P=S.P[t][o]; N=S.N[t][o]; U=S.UV[t][o]
            pts=[(P[0],N[0],U[0])]+[(V[i],N[0]*(1-s)+N[1]*s,U[0]*(1-s)+U[1]*s) for s,i in hits]+[(P[1],N[1],U[1])]
            for x,y in zip(pts,pts[1:]): add.append((np.array([x[0],y[0],P[2]]),np.array([x[1],y[1],N[2]]),np.array([x[2],y[2],U[2]]),S.M[t],S.T[t],S.UM[t]))
        S=S.sub(keep); S.P=np.concatenate([S.P,[a[0] for a in add]]); S.N=np.concatenate([S.N,[a[1] for a in add]]); S.UV=np.concatenate([S.UV,[a[2] for a in add]])
        S.M=np.concatenate([S.M,[a[3] for a in add]]); S.T=np.concatenate([S.T,np.array([a[4] for a in add],object)]); S.UM=np.concatenate([S.UM,[a[5] for a in add]])
    return S

# ───────────────────────────── reduction
INNER={'headliner','headdarkl','trim','trimlight','carpet','under','paintin','seat','seatdark','seatbeige','seatblue','seatbrown','dash','dashgrey','floor','dark','black','rubber','darksteel','plastic','greyplastic'}
SOFT={'chrome','steel','alu','tyre'}
def collapse(bm, target):
    """quadric edge collapse (Blender's Decimate) down to about target triangles"""
    import bpy, bmesh
    n=len(bm.faces)
    if n<=target: return bm
    me=bpy.data.meshes.new('t'); 
    for i in range(max([f.material_index for f in bm.faces])+1): me.materials.append(None)
    free_={i for i,m in enumerate(MLIST) if m in ('paint','under','black','dark','rubber')}
    target=max(target,min(480,sum(f.material_index//2 not in free_ for f in bm.faces)+190))
    if n<=target: return bm
    bm.verts.index_update(); loose=[v.index for v in bm.verts if all(f.material_index//2 in free_ for f in v.link_faces)]
    bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(ob); d=ob.modifiers.new('d','DECIMATE'); d.ratio=target/n; vg=ob.vertex_groups.new(name='k'); vg.add(loose,1.,'REPLACE'); d.vertex_group='k'; d.vertex_group_factor=1000
    ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); out=bmesh.new(); out.from_mesh(ev.to_mesh()); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return out
def reduce(s, outer, inside, shiny, target=0):
    """limited dissolve: merges nearly coplanar faces of one material (degrees per class); vertex normals of the original surface are kept"""
    import bmesh
    if len(s)<40: return s
    keep=(np.abs(s.UV).max((1,2))>0)|(s.UM!=0); a=s.sub(~keep)
    if len(a)<40: return s
    na=(a.T=='noao').astype(int); cls=a.M*2+na; key=np.round(a.P.reshape(-1,3)*5000).astype(np.int64); uk,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); V=a.P.reshape(-1,3)[first]
    bm=bmesh.new(); vs=[bm.verts.new(v) for v in V]; F=inv.reshape(-1,3); nl=[[] for _ in V]; N=a.N.reshape(-1,3); MM=np.repeat(cls,3); left=[]
    for i,(x,y,z) in enumerate(F):
        for k in range(3): nl[F[i,k]].append((MM[i*3+k],N[i*3+k]))
        if x==y or y==z or x==z: continue
        try: f=bm.faces.new((vs[x],vs[y],vs[z])); f.material_index=int(cls[i])
        except ValueError: left.append(i)
    bm.normal_update()
    names=[m if isinstance(m,str) else '' for m in MLIST]
    def go(sel,deg):
        if not deg: return
        ed=[e for e in bm.edges if len(e.link_faces)==2 and sel(e.link_faces[0].material_index//2) and sel(e.link_faces[1].material_index//2)]
        vv={v for e in ed for v in e.verts}
        # a vertex may only go when every face around it is of this class
        vv=[v for v in vv if all(sel(f.material_index//2) for f in v.link_faces) and not any(len(e.link_faces)!=2 for e in v.link_edges)]
        if ed: bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(deg),use_dissolve_boundaries=False,verts=vv,edges=ed,delimit={'MATERIAL'})
    go(lambda m:names[m] in INNER,inside); go(lambda m:names[m] in SOFT,shiny); go(lambda m:True,outer)
    bm.verts.index_update(); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3],quad_method='BEAUTY',ngon_method='BEAUTY')
    if target:
        from mathutils.kdtree import KDTree
        bm=collapse(bm,max(20,target-int(keep.sum()))); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]); kd=KDTree(len(V)); [kd.insert(v,i) for i,v in enumerate(V)]; kd.balance()
    bm.normal_update()
    pos={tuple(k):i for i,k in enumerate(uk)}; Ps=[];Ns=[];Ms=[];Ts=[]
    for f in bm.faces:
        if f.calc_area()<1e-9: continue
        fn=np.array(f.normal); c=f.material_index; P=[];Q=[]
        for v in f.verts:
            p=np.array(v.co); i=pos.get(tuple(np.round(p*5000).astype(np.int64))) if not target else kd.find(v.co)[1]; best=fn; bs=-2
            if i is not None:
                for m,n in nl[i]:
                    d=float(n@fn)+(.5 if m==c else 0)
                    if d>bs: bs=d; best=n
            P.append(p); Q.append(best if best@fn>.2 else fn)
        Ps.append(P);Ns.append(Q);Ms.append(c//2);Ts.append('noao' if c%2 else '')
    bm.free(); r=Soup(); r.add(Ps,Ns,np.array(Ms),np.array(Ts,object)); r.join(s.sub(keep))
    if left: r.join(a.sub(np.array(left)))
    return r
def perches(parts, meta):
    """where something can lie on a car: meta.bonnet / meta.roof = [z, y, slope] (slope = rise per metre toward the back)"""
    P=np.concatenate([(s.P+np.array(a)).reshape(-1,3) for n,l,s,a in parts if l==0 and not n.startswith('wheel') and n!='steer']); g=len(P); t=BVHTree.FromPolygons([tuple(p) for p in P],[(k,k+1,k+2) for k in range(0,g,3)]); L=meta['length']
    def h(z,x=.18):
        v=[r[0][1] for r in (t.ray_cast(Vector((sg*x,4.,z)),Vector((0,-1,0))) for sg in (-1,1)) if r[0] is not None]; return min(v) if v else None
    zs=np.arange(-L/2+.12,L/2-.12,.05); H=[h(z) for z in zs]; run=[]; best=[]; up=[v for v in H if v is not None and v>1.2]; top=float(np.percentile(up,85)) if up else 0
    for i in range(1,len(zs)):
        ok=H[i] is not None and H[i-1] is not None and abs(H[i]-H[i-1])/.05<.22 and .5<H[i]<min(1.25,top-.28) and zs[i]<.1*L
        if ok: run.append(i)
        else:
            if len(run)>len(best): best=run
            run=[]
    if len(run)>len(best): best=run
    def rec(i,j): m=(i+j)//2; return [round(float(zs[m]),3),round(float(H[m]),3),round(float((H[j]-H[i])/max(.05,zs[j]-zs[i])),4)]
    if len(best)>=9: k=len(best)//5; meta['bonnet']=rec(best[k],best[-1-k])
    fl=[i for i in range(1,len(zs)) if H[i] is not None and H[i-1] is not None and top-.10<H[i]<top+.06 and abs(H[i]-H[i-1])/.05<.2]
    if len(fl)>=8 and top<3.4: k=len(fl)//5; meta['roof']=rec(fl[k],fl[-1-k])
def lod2_target(L): return 180 if L<1.4 else 240 if L<2.3 else 340 if L<5.2 else 420 if L<6.5 else 520 if L<9 else 700 if L<13 else 950
REDUCE={0:(6.2,28,16),1:(7,16,16),2:(24,40,40)}
# ───────────────────────────── export
def finalize(parts, L, ao_rays=14, ao_dist=.9, quiet=False):
    """parts: list of (name, lod, Soup). Bakes AO against the assembled lod0 (or own lod) and returns arrays per part/group."""
    rng=np.random.default_rng(7); res=[]
    # hemisphere directions (cosine weighted, local z)
    n=ao_rays; i=np.arange(n)+.5; r=np.sqrt(i/n); ph=i*2.399963; D=np.stack([r*np.cos(ph),r*np.sin(ph),np.sqrt(1-i/n)],1)
    parts=[(n,l,reduce(s,*REDUCE[l],target=lod2_target(L) if l==2 else 0),a) for n,l,s,a in parts]
    bylod={}
    for name,lod,s,anchor in parts: bylod.setdefault(lod,[]).append((s,anchor))
    trees={}
    glassid=[i for i,m in enumerate(MLIST) if is_glass(m)]
    for lod,l in bylod.items():
        P=np.concatenate([(s.P[(~np.isin(s.M,glassid))&(s.T!='noao')]+np.array(a)).reshape(-1,3) for s,a in l]); g=len(P)
        V=[tuple(p) for p in P]+[(-30,0,-30),(30,0,-30),(30,0,30),(-30,0,30)]
        trees[lod]=BVHTree.FromPolygons(V,[(k,k+1,k+2) for k in range(0,g,3)]+[(g,g+2,g+1),(g,g+3,g+2)])
    for name,lod,s,anchor in parts:
        if not len(s): continue
        gl=np.isin(s.M,glassid)
        for grp,k in (('o',~gl),('g',gl)):
            if not k.any(): continue
            a=s.sub(k); P=a.P.reshape(-1,3); N=a.N.reshape(-1,3); UV=a.UV.reshape(-1,2); M=np.repeat(a.M,3)
            key=np.concatenate([np.round(P*2000),np.round(N*60),np.round(UV*8000),M[:,None]],1).astype(np.int64)
            _,idx,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
            P,N,UV,M=P[idx],N[idx],UV[idx],M[idx]; ao=np.ones(len(P)); I=inv.reshape(-1,3)
            I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]
            if grp=='o':
                t=trees[lod]; rc=t.ray_cast; A=np.array(anchor)
                for v in range(len(P)):
                    nn=N[v]; b=np.array([0,1,0]) if abs(nn[1])<.9 else np.array([1,0,0]); tx=np.cross(b,nn); tx/=np.linalg.norm(tx); ty=np.cross(nn,tx)
                    d=D[:,0:1]*tx+D[:,1:2]*ty+D[:,2:3]*nn; o=Vector(P[v]+A+nn*.006); occ=0.
                    for q in d:
                        h=rc(o,Vector(q),ao_dist)
                        if h[0] is not None: occ+=1-(h[3]/ao_dist)**.7
                    ao[v]=1-occ/n
            C=np.zeros((len(P),4),np.uint8); X=np.zeros((len(P),4),np.uint8)
            for m in np.unique(M):
                c,pm,ro,me,ch=matdef(MLIST[m]); q=M==m; C[q,:3]=np.round(np.array(hexc(c))*255); X[q]=[round(pm*255),round(ro*255),round(me*255),ch]
            C[:,3]=np.round(np.clip(ao,0,1)*255)
            res.append(dict(name=name,lod=lod,grp=grp,anchor=[float(v) for v in anchor],P=P,N=N,UV=UV,C=C,X=X,I=I))
    return res

def write(vid, res, meta, outdir):
    blob=bytearray(); recs=[]
    for r in res:
        while len(blob)%4: blob+=b'\0'
        n=len(r['P']); rec=dict(name=r['name'],lod=r['lod'],grp=r['grp'],anchor=[round(v,4) for v in r['anchor']],off=len(blob),n=n,tris=len(r['I']))
        p=np.zeros((n,4),np.int16); p[:,:3]=np.round(np.clip(r['P'],-16,16)*2000); blob+=p.tobytes()
        q=np.zeros((n,4),np.int8); q[:,:3]=np.round(np.clip(r['N'],-1,1)*127); blob+=q.tobytes()
        blob+=r['C'].tobytes(); blob+=r['X'].tobytes(); blob+=np.round(np.clip(r['UV'],0,1)*65535).astype(np.uint16).tobytes()
        i=r['I'].astype(np.uint32 if n>65535 else np.uint16); rec['i32']=bool(n>65535); blob+=i.tobytes(); recs.append(rec)
    os.makedirs(outdir,exist_ok=True)
    open(f'{outdir}/{vid}.bin','wb').write(blob); json.dump(dict(id=vid,meta=meta,parts=recs),open(f'{outdir}/{vid}.json','w'))
    t={}
    for r in recs: t.setdefault(r['lod'],0); t[r['lod']]+=r['tris']*(4 if r['name'].startswith('wheel') and r['lod']<2 and not meta.get('allwheels') else 1)
    if '--v' in sys.argv: print([(r['name'],r['lod'],r['grp'],r['tris']) for r in recs])
    print(f"[{vid}] tris by lod {t}  {len(blob)/1024:.0f} KB",flush=True)
