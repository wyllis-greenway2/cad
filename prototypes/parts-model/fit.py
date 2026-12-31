# the two pieces fitted: a solid inside both outlines, its front the front piece, its flanks the side piece; where they differ near the front, the front wins
import numpy as np
from scipy.ndimage import map_coordinates,gaussian_filter,distance_transform_edt as edt
from skimage.measure import marching_cubes
exec(open('pieces.py').read().split("def front_piece")[0])
from build import smooth as taubin, save
KF,KS=110,70
c=0.6
x=np.arange(-W/2-2,W/2+2,c); y=np.arange(-4,D+4,c); z=np.arange(-4,H+4,c)
def outline(I,px): d=(edt(I)-edt(~I)).astype(np.float32); return d*px
soft=lambda a,sig=7: cv2.GaussianBlur(a.astype(np.float32).reshape(-1,1),(1,6*sig+1),sigmaX=0.1,sigmaY=sig,borderType=cv2.BORDER_REPLICATE).ravel()
fy,fx=F.shape; sy,sx=S.shape
yf=(soft(prof+KK(F,If,KF))-soft(KK(F,If,KF)))[:,None]+soft(KK(F,If,KF))[:,None]-KF*F
# near the outline's edge the front piece runs away backwards in shreds: held to its row's middling depth, and smoothed
cap=np.array([np.percentile(yf[r][If[r]],75)+12 if If[r].any() else yf[r].max() for r in range(fy)])
yf=np.minimum(yf,cv2.GaussianBlur(cap.astype(np.float32).reshape(-1,1),(1,13),0,sigmaY=2)).astype(np.float32)
yf=np.where(edt(If)<5,cv2.GaussianBlur(yf,(0,0),sigmaX=0.6,sigmaY=3),yf)
xs=soft(half-KK(S,Is,KS))[:,None]+KS*S
xs=np.maximum(xs,0.6*soft(half)[:,None])   # (a flank never pinches the body to less than this)
def take(A,u,v,order=1): return map_coordinates(A,[v,u],order=order,mode='nearest')
X,Z=np.meshgrid(x,z,indexing='ij'); uf=(X/W+.5)*(fx-1); vf=(1-Z/H)*(fy-1)
front_in=take(outline(If,H/(fy-1)),uf,vf); front_y=take(yf.astype(np.float32),uf,vf,3)
Y,Zs=np.meshgrid(y,z,indexing='ij'); us=Y/D*(sx-1); vs=(1-Zs/H)*(sy-1)
side_in=take(outline(Is,H/(sy-1)),us,vs); side_x=take(xs.astype(np.float32),us,vs)
front_in=np.minimum(front_in,(Z-0.02*H).astype(np.float32))   # nothing under the front picture's base
f=np.minimum(front_in[:,None,:],side_in[None])
behind=(y[None,:,None]-front_y[:,None,:]).astype(np.float32)
f=np.minimum(f,behind)
gate=cv2.GaussianBlur(front_y.astype(np.float32),(0,0),9)
softly=(y[None,:,None]-gate[:,None,:]).astype(np.float32)
flank=side_x[None]-np.abs(x)[:,None,None].astype(np.float32)
f=np.minimum(f,flank+np.maximum(0,18-softly)*0.6).astype(np.float32)   # the side cuts only well behind the front piece
V,T,_,_=marching_cubes(f,0.0,spacing=(c,)*3); V=V+[x[0],y[0],z[0]]; T=T[:,::-1]
save('fitted',taubin(V,T,6),T); print('tris',len(T))
