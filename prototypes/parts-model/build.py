# Experiment: a model put together from parts, each shaped by both pictures, then each picture's impression detail laid on what faces it.
import json,numpy as np,cv2
from scipy.ndimage import map_coordinates, gaussian_filter1d
from skimage.measure import marching_cubes

def load(name):
    j=json.load(open(name+'.job.json')); out={}
    for k in ('front','side'):
        v=j[k]; r=v['relief']; nx,ny=r['nx'],r['ny']
        a=lambda d,t=np.float32:np.array(d['d'],t)
        out[k]=dict(w=v['w'],h=v['h'],R=a(r['height']).reshape(ny+1,nx+1),I=a(r['inside'],np.uint8).reshape(ny+1,nx+1),
                    mask=a(v['mask'],np.uint8).reshape(v['h'],v['w']),near=a(v['near']).reshape(v['h'],v['w']) if v.get('near') else None)
    return out

S=7   # pixels per mm of the drawing plane for outlines
def sdf2(poly,x0,x1,z0,z1):
    """signed distance (mm, + inside) to a polygon given in mm; returns sampler(a,z)"""
    W,H=int((x1-x0)*S)+1,int((z1-z0)*S)+1
    m=np.zeros((H,W),np.uint8); p=np.round((np.array(poly)-[x0,z0])*S*8).astype(np.int32); cv2.fillPoly(m,[p],1,8,3)
    d=(cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(1-m,cv2.DIST_L2,5))/S
    d=cv2.GaussianBlur(d,(0,0),0.9*S)
    return lambda a,z: map_coordinates(d,[(z-z0)*S,(a-x0)*S],order=1,mode='nearest').astype(np.float32)

class Grid:
    def __init__(s,xr,yr,zr,c):
        s.c=c; s.x=np.arange(xr[0],xr[1],c,dtype=np.float32); s.y=np.arange(yr[0],yr[1],c,dtype=np.float32); s.z=np.arange(zr[0],zr[1],c,dtype=np.float32)
        s.Y,s.Z=np.meshgrid(s.y,s.z,indexing='ij'); s.field=np.full((len(s.x),len(s.y),len(s.z)),-10,np.float32)
    def add(s,f,k):
        h=np.maximum(k-np.abs(s.field-f),0)/max(k,1e-6)
        s.field=np.maximum(s.field,f)+h*h*k*0.25

def puff(ds,t,w,r):
    """the side shape `ds` (2D) given thickness: half width `w` across, edges rounded by `r`"""
    r=np.minimum(r,w)
    qa=t-(w-r); qb=r-ds
    return -(np.hypot(np.maximum(qa,0),np.maximum(qb,0))+np.minimum(np.maximum(qa,qb),0)-r)

def part(G,side_poly,cx,w,r,front_poly=None,front_r=4,carve=None,mirror=False):
    ds=sdf2(side_poly,-20,400,-20,240)(G.Y,G.Z)[None]
    w=np.broadcast_to(w(G.Y,G.Z) if callable(w) else np.float32(w),G.Y.shape)[None]
    out=None
    for c in ([cx,-cx] if mirror else [cx]):
        t=(np.abs(G.x[:,None,None]-c(G.Y)[None]) if callable(c) else np.abs(G.x-c)[:,None,None]).astype(np.float32)
        f=puff(ds,t,w,r)
        if front_poly is not None:
            X,Z=np.meshgrid(G.x,G.z,indexing='ij')
            df=sdf2(front_poly,-90,90,-20,240)(X,Z)[:,None,:]
            qa=front_r-df; qb=front_r-f
            f=-(np.hypot(np.maximum(qa,0),np.maximum(qb,0))+np.minimum(np.maximum(qa,qb),0)-front_r)
        if carve is not None: f=np.minimum(f,G.y[None,:,None]-carve[:,None,:])
        out=f if out is None else np.maximum(out,f)
    return np.clip(out,-10,10).astype(np.float32)

def vertex_normals(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); vn=np.zeros_like(V)
    for k in range(3): np.add.at(vn,F[:,k],n)
    return vn/(np.linalg.norm(vn,axis=1,keepdims=True)+1e-12)

def smooth(V,F,times):
    E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]])
    deg=np.bincount(E.ravel(),minlength=len(V))[:,None]
    for i in range(2*times):
        s=np.zeros_like(V); np.add.at(s,E[:,0],V[E[:,1]]); np.add.at(s,E[:,1],V[E[:,0]])
        V=V+(-0.64 if i%2 else 0.62)*(s/np.maximum(deg,1)-V)
    return V

def fine(view,mm_per_cell,sig_mm):
    R,I=view['R'],view['I'].astype(np.float32); s=sig_mm/mm_per_cell
    low=cv2.GaussianBlur(R*I,(0,0),s)/np.maximum(cv2.GaussianBlur(I,(0,0),s),1e-6)
    core=cv2.distanceTransform(view['I'],cv2.DIST_L2,3)
    return np.clip(R-low,-.3,.3)*np.clip((core-1)/7,0,1)*I

def press(V,F,layers,c):
    n=vertex_normals(V,F); move=np.zeros(len(V))
    E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); deg=np.maximum(np.bincount(E.ravel(),minlength=len(V))*1.0,1)
    for H,place,axis,deep in layers:
        col,row,far=place(V)
        facing=n@np.array(axis,float)
        ci=np.round(col*4).astype(int); ri=np.round(row*4).astype(int); key=(ci//5)*100000+(ri//5)
        order=np.lexsort((far,key)); k2=key[order]; first=np.r_[True,k2[1:]!=k2[:-1]]
        best=far[order][first]; idx=np.cumsum(first)-1; near=np.empty(len(V)); near[order]=best[idx]
        t=np.clip((facing-0.2)/0.6,0,1); w=t*t*(3-2*t)*np.clip(1-(far-near-4)/8,0,1)
        for i in range(8):
            w=0.3*w+0.7*(np.bincount(E[:,0],w[E[:,1]],len(V))+np.bincount(E[:,1],w[E[:,0]],len(V)))/deg
        move+=w*deep*map_coordinates(H,[row,col],order=3,mode='constant')
    return V+n*move[:,None]

def save(name,V,F):
    V=V.astype(np.float32); F=F.astype(np.uint32)
    open(name+'.bin','wb').write(np.array([V.size,F.size],np.uint32).tobytes()+V.tobytes()+F.tobytes())
