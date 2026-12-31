# each picture's Impression alone, as a whole surface; depth set by the other picture's outline; then both in one place
import json,numpy as np,cv2
j=json.load(open('sphinx.job.json')); H=j['height']
def load(k):
    v=j[k]; r=v['relief']; nx,ny=r['nx'],r['ny']
    R=np.array(r['height']['d'],np.float32).reshape(ny+1,nx+1); I=np.array(r['inside']['d']).reshape(ny+1,nx+1)>0
    return R,I,H*v['w']/v['h']
F,If,W=load('front'); S,Is,D=load('side')
def smooth(a,n): return np.array([np.median(a[max(0,i-n):i+n+1]) for i in range(len(a))])
def per_row(I,pick,rows):
    ny=I.shape[0]-1; out=[]
    for y in range(rows+1):
        xs=np.nonzero(I[int(round(y/rows*ny))])[0]; out.append(pick(xs/(I.shape[1]-1)) if len(xs) else np.nan)
    a=np.array(out); ok=~np.isnan(a); return np.interp(np.arange(len(a)),np.nonzero(ok)[0],a[ok])
def surface(R,I,other,K):
    """mm back from the nearest place of the row, which lands on the other picture's outline"""
    ny=R.shape[0]-1
    top=smooth(np.array([np.percentile(R[y][I[y]],98) if I[y].any() else 0 for y in range(ny+1)]),8)
    return K, (top[:,None]-R)*K
def soft(a,sig=7): return cv2.GaussianBlur(a.astype(np.float32).reshape(-1,1),(1,0 or 6*sig+1),sigmaX=0.1,sigmaY=sig,borderType=cv2.BORDER_REPLICATE).ravel()
ny=F.shape[0]-1
prof=smooth(per_row(Is,lambda x:x.min()*D,ny),3)                # front-most per row, from the side
nyS=S.shape[0]-1
half=smooth(per_row(If,lambda x:(x.max()-x.min())/2*W,nyS),3)   # half width per row, from the front
def KK(R,I,K):
    ny=R.shape[0]-1
    return K*smooth(np.array([np.percentile(R[y][I[y]],98) if I[y].any() else 0 for y in range(ny+1)]),8)
def mesh(P,I,flip):
    ny,nx=I.shape[0]-1,I.shape[1]-1; idx=np.arange(P.shape[0]*P.shape[1]).reshape(P.shape[:2])
    a,b,c,d=idx[:-1,:-1],idx[:-1,1:],idx[1:,:-1],idx[1:,1:]
    ok=(I[:-1,:-1]&I[:-1,1:]&I[1:,:-1]&I[1:,1:])
    T=np.concatenate([np.stack([a,c,b],-1)[ok],np.stack([b,c,d],-1)[ok]])
    return P.reshape(-1,3).astype(np.float32),(T[:,::-1] if flip else T).astype(np.uint32)
def front_piece(K):
    _,back=surface(F,If,None,K); nx=F.shape[1]-1
    u,v=np.meshgrid(np.arange(nx+1)/nx,np.arange(ny+1)/ny)
    return mesh(np.stack([(u-.5)*W,(soft(prof+KK(F,If,K))-soft(KK(F,If,K)))[:,None]+soft(KK(F,If,K))[:,None]-K*F,H*(1-v)],-1),If,False)
def side_piece(K,sign):
    _,back=surface(S,Is,None,K); nx=S.shape[1]-1
    u,v=np.meshgrid(np.arange(nx+1)/nx,np.arange(nyS+1)/nyS)
    return mesh(np.stack([sign*np.maximum(0,soft(half-KK(S,Is,K))[:,None]+K*S),u*D,H*(1-v)],-1),Is,sign>0)
def save(n,parts):
    V=[];T=[];k=0
    for v,t in parts: V.append(v);T.append(t+k);k+=len(v)
    V=np.concatenate(V);T=np.concatenate(T)
    with open(n+'.bin','wb') as f: np.array([V.size,T.size],np.uint32).tofile(f);V.tofile(f);T.tofile(f)
KF,KS=110,70
f=front_piece(KF); l=side_piece(KS,-1); r=side_piece(KS,1)
save('piece_front',[f]); save('piece_side',[l,r]); save('piece_both',[f,l,r])
# where do the two say different things about the face?
at=lambda A,u,v:float(A[int(v*(A.shape[0]-1)),int(u*(A.shape[1]-1))])
fb=surface(F,If,None,KF)[1]; sb=surface(S,Is,None,KS)[1]
for name,fu,fv,su,sv in (('nose tip',.5,.222,.302,.21),('ear',.30,.175,.402,.167)):
    print(name,': front picture says %.0f mm back, %.0f mm off centre; side picture says %.0f mm back, %.0f mm off centre'%(
      prof[int(fv*ny)]+at(fb,fu,fv), abs(fu-.5)*W, su*D, half[int(sv*nyS)]-at(sb,su,sv)))
