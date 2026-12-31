from build import *
J=load('sphinx'); F_,S_=J['front'],J['side']
W,D=126.3,329.4
# the two pictures tied by marks made by eye: top of the head, and the top of the base (front 0.765 down, side 0.73 down)
side=lambda u,v:(u*D, 200-v*209.6)
front=lambda u,v:((u-.5)*W, 200*(1-v))
SP=lambda pts:[side(*p) for p in pts]; FP=lambda pts:[front(*p) for p in pts]
mir=lambda pts: pts+[(1-u,v) for u,v in reversed(pts)]
G=Grid((-68,68),(-4,336),(-3,205),0.65)

# base: a rounded block with its ledge
G.add(part(G,[(1,5),(328,5),(328,43),(1,43)],0,62.5,3),0.1)
G.add(part(G,[(0,38),(329,38),(329,47),(0,47)],0,63.2,2),1)
# trunk, waist narrower than chest and hips (side outline; widths across from the front picture)
trunk=SP([(0.335,0.56),(0.355,0.40),(0.40,0.30),(0.47,0.28),(0.55,0.34),(0.63,0.385),(0.72,0.385),(0.82,0.375),(0.90,0.48),(0.955,0.60),(0.955,0.72),(0.36,0.72),(0.32,0.66)])
wt=lambda y,z: np.interp(y,[105,140,200,240,270,315],[38,37,28,31,35,26]).astype(np.float32)
chestF=FP(mir([(0.5,0.28),(0.34,0.31),(0.19,0.37),(0.13,0.50),(0.08,0.66),(0.07,0.80),(0.5,0.82)]))
G.add(part(G,trunk,0,wt,34),3)
# the chest's broad front, as wide as the front picture shows it
G.add(part(G,SP([(0.335,0.56),(0.36,0.39),(0.41,0.31),(0.49,0.33),(0.51,0.55),(0.46,0.72),(0.34,0.72),(0.32,0.66)]),0,46,20,front_poly=chestF,front_r=14),5)
# haunches
G.add(part(G,SP([(0.71,0.50),(0.74,0.43),(0.80,0.405),(0.86,0.44),(0.93,0.55),(0.955,0.63),(0.93,0.70),(0.80,0.72),(0.72,0.66)]),29,15,14,mirror=True),7)
# upper forelegs and shoulders
G.add(part(G,SP([(0.33,0.58),(0.36,0.43),(0.43,0.355),(0.485,0.39),(0.48,0.48),(0.43,0.60),(0.38,0.71),(0.31,0.71),(0.29,0.62)]),34,14,13,mirror=True),5)
# forearms lying forward, and the paws
G.add(part(G,SP([(0.07,0.655),(0.20,0.615),(0.31,0.555),(0.38,0.60),(0.40,0.70),(0.30,0.715),(0.08,0.715)]),35,13.5,11,mirror=True),4)
paw=SP([(0.047,0.675),(0.06,0.645),(0.095,0.618),(0.13,0.625),(0.17,0.655),(0.17,0.718),(0.055,0.718)])
pawF=FP([(0.06,0.766),(0.065,0.66),(0.13,0.60),(0.22,0.59),(0.31,0.62),(0.355,0.70),(0.35,0.766)])
pawF2=[(-x,z) for x,z in pawF][::-1]
G.add(np.maximum(part(G,paw,-36,19,9,front_poly=pawF,front_r=6),part(G,paw,36,19,9,front_poly=pawF2,front_r=6)),2)
# tail round the haunch
for s in (1,-1):
    pts=SP([(0.72,0.47),(0.715,0.56),(0.74,0.635),(0.80,0.685),(0.88,0.70),(0.935,0.68),(0.955,0.64)])
    X=G.x[:,None,None]; f=None
    for (a,b),(c,d) in zip(pts,pts[1:]):
        px,py=G.Y-a,G.Z-b; ex,ey=c-a,d-b; h=np.clip((px*ex+py*ey)/(ex*ex+ey*ey),0,1)
        d2=np.hypot(px-h*ex,py-h*ey)[None]
        g=4.2-np.sqrt(d2**2+(X-s*42)**2); f=g if f is None else np.maximum(f,g)
    G.add(np.clip(f,-10,10).astype(np.float32),2)
# neck
G.add(part(G,SP([(0.335,0.245),(0.42,0.22),(0.45,0.36),(0.35,0.40)]),0,18,16),7)
# the face: how far back it lies at each place across, by the depth reading, set by two marks seen in both pictures (nose tip, ear)
near=cv2.GaussianBlur(F_['near'],(0,0),7)
nh,nw=near.shape
at=lambda u,v: near[int(v*(nh-1)),int(u*(nw-1))]
nose_y,ear_y=side(0.302,0.20)[0],side(0.402,0.14)[0]
n_nose,n_ear=at(0.50,0.222),at(0.30,0.175)
K=(ear_y-nose_y)/(n_nose-n_ear); print('marks: nose',nose_y,'ear',ear_y,'mm per unit of reading',K)
X,Z=np.meshgrid(G.x,G.z,indexing='ij')
u,v=X/W+.5,1-Z/200
R_=F_['R']; rh,rw=R_.shape
rat=lambda u,v: R_[int(v*(rh-1)),int(u*(rw-1))]
KR=(ear_y-nose_y)/(rat(.5,.222)-rat(.30,.175))
face=nose_y+KR*(rat(.5,.222)-map_coordinates(R_,[v*(rh-1),u*(rw-1)],order=3,mode='nearest'))
print('impression: mm per unit',KR)
# (and down the middle, set exactly on the side picture's profile)
sm=S_['mask']; sh,sw=sm.shape
prof=np.array([ (np.argmax(sm[int(np.clip((200-z)/209.6,0,1)*(sh-1))])/sw*D) for z in G.z])
mid=np.abs(G.x)<9
corr=prof-face[mid].min(0); rows=(G.z<200*(1-.09))&(G.z>200*(1-.30)); corr=gaussian_filter1d(np.where(rows,np.clip(corr,-14,14),np.median(corr[rows])),14); corr=0.5*corr+0.5*np.median(corr[rows])
face=np.minimum(face+corr[None,:],nose_y+34).astype(np.float32); face_map=face
faceF=FP(mir([(0.5,0.075),(0.37,0.09),(0.315,0.14),(0.325,0.22),(0.37,0.28),(0.43,0.315),(0.5,0.325)]))
headS=SP([(0.318,0.075),(0.36,0.045),(0.42,0.06),(0.43,0.20),(0.40,0.275),(0.345,0.298),(0.30,0.285),(0.286,0.20),(0.296,0.14),(0.306,0.11)])
G.add(part(G,headS,0,23,19,front_poly=faceF,front_r=10),2.5)
# ears
for s in (1,-1):
    ear=SP([(0.385,0.10),(0.403,0.085),(0.415,0.12),(0.405,0.17),(0.39,0.175),(0.378,0.14)])
    G.add(part(G,ear,s*23.5,4,3),1.5)
# the headdress: behind the face, spreading to the shoulders
nemF=FP(mir([(0.5,0.018),(0.36,0.035),(0.29,0.085),(0.22,0.20),(0.155,0.30),(0.20,0.345),(0.36,0.36),(0.5,0.34)]))
nem=SP([(0.335,0.045),(0.37,0.005),(0.43,0.005),(0.475,0.05),(0.492,0.13),(0.49,0.225),(0.47,0.285),(0.42,0.30),(0.385,0.25),(0.385,0.09)])
G.add(part(G,nem,0,46,12,front_poly=nemF,front_r=7),1.5)
# the band over the brow and the cobra
G.add(part(G,SP([(0.318,0.065),(0.35,0.03),(0.39,0.035),(0.39,0.085),(0.322,0.095)]),0,21,20),2.5)
G.add(part(G,SP([(0.316,0.0),(0.335,0.005),(0.338,0.07),(0.318,0.075),(0.31,0.04)]),0,4.5,3),1)
# the headdress's flaps lying on the chest: laid on whatever the chest's surface turned out to be, edges rounded
solid=G.field>0
first=np.where(solid.any(1),G.y[np.argmax(solid,1)],np.nan).astype(np.float32)   # (x,z)
from scipy.ndimage import gaussian_filter
ok=~np.isnan(first); lay=gaussian_filter(np.where(ok,first,0),4)/np.maximum(gaussian_filter(ok*1.0,4),1e-6)
flap=[(0.195,0.27),(0.335,0.27),(0.352,0.345),(0.37,0.47),(0.35,0.505),(0.30,0.51),(0.262,0.485),(0.215,0.37)]
for poly in (FP(flap),FP([(1-a,b) for a,b in flap][::-1])):
    df=sdf2(poly,-90,90,-20,240)(X,Z)[:,None,:]
    across=4.2-np.abs(G.y[None,:,None]-(lay[:,None,:]-1.0))
    qa=2.6-df; qb=2.6-across
    slab=-(np.hypot(np.maximum(qa,0),np.maximum(qb,0))+np.minimum(np.maximum(qa,qb),0)-2.6)
    G.add(np.clip(slab,-10,10).astype(np.float32),1.2)
# the braid down the back
G.add(part(G,SP([(0.475,0.23),(0.53,0.27),(0.625,0.345),(0.62,0.37),(0.54,0.335),(0.46,0.30)]),0,7,4),2)

# (inside an oval about the face, nothing stands in front of the impression's surface)
ov=np.sqrt(((u-.5)/.175)**2+((v-.19)/.128)**2)
cut=G.y[None,:,None]-np.minimum(face,nose_y+34)[:,None,:]+14*np.clip((ov[:,None,:]-1)/.12,0,1)
G.field=np.where((G.y[None,:,None]<150)&(ov[:,None,:]<1.12),np.minimum(G.field,cut),G.field).astype(np.float32)
front_of=G.y[None,:,None]-np.minimum(face,nose_y+34)[:,None,:]
body=np.minimum(np.minimum(front_of,(np.minimum(face,nose_y+34)[:,None,:]+26)-G.y[None,:,None]),12*(1.0-ov[:,None,:]))
G.add(np.clip(body,-10,10).astype(np.float32),2.0)
G.field=np.where((G.y[None,:,None]<150)&(ov[:,None,:]<1.0),np.minimum(G.field,front_of),G.field).astype(np.float32)
V,F,_,_=marching_cubes(G.field,0.0,spacing=(G.c,)*3)
V=V+[G.x[0],G.y[0],G.z[0]]; F=F[:,::-1]
Vr=V; V=smooth(V,F,6); Vl=smooth(Vr,F,2)
uv=np.sqrt(((V[:,0]/W+.5-.5)/.175)**2+((1-V[:,2]/200-.19)/.128)**2)
infc=(np.clip((1.12-uv)/.2,0,1)*np.clip((nose_y+40-V[:,1])/6,0,1))[:,None]
V=V*(1-infc)+Vl*infc
save('sphinx_block',V,F)
# the pictures' detail
fR=F_['R'].shape; sR=S_['R'].shape
ff=fine(F_,200/fR[0],6); sf=fine(S_,209.6/sR[0],8)
pf=lambda V:((V[:,0]/W+.5)*(fR[1]-1),(1-V[:,2]/200)*(fR[0]-1),V[:,1])
ps=lambda sgn:lambda V:(V[:,1]/D*(sR[1]-1),(200-V[:,2])/209.6*(sR[0]-1),sgn*V[:,0])
vv,uu=np.mgrid[0:fR[0],0:fR[1]]; uu=uu/(fR[1]-1); vv=vv/(fR[0]-1)
inface=cv2.GaussianBlur(((((uu-.5)/.17)**2+((vv-.19)/.12)**2)<1).astype(np.float32),(0,0),5)
ff=ff*(1-inface)
# the carving on the base is shallow in the reading: brought up
ff=ff*(1+0.7*np.clip((vv-.80)/.03,0,1))
V2=press(V,F,[(ff,pf,(0,-1,0),30),(sf,ps(-1),(1,0,0),30),(sf,ps(1),(-1,0,0),30)],G.c)
V2=V2*(1-infc)+V*infc
save('sphinx_parts',V2,F)
print('tris',len(F))
