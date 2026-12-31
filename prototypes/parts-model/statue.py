from build import *
J=load('nykara_seated'); F_,S_=J['front'],J['side']
W,D=200*F_['w']/F_['h'],200*S_['w']/S_['h']
side=lambda u,v:(u*D,200*(1-v)); front=lambda u,v:((u-.5)*W,200*(1-v))
SP=lambda p:[side(*q) for q in p]; FP=lambda p:[front(*q) for q in p]
X_=lambda u:(u-.5)*W
G=Grid((-46,46),(-3,117),(-3,203),0.45)
X,Z=np.meshgrid(G.x,G.z,indexing='ij')
def P(side_poly,u0,hw,r,front_poly=None,fr=3,k=2.0,cx=None):
    G.add(part(G,SP(side_poly),X_(u0) if cx is None else cx,hw,r,front_poly=FP(front_poly) if front_poly else None,front_r=fr),k)
# base plate, seat
P([(0.0,0.999),(0.015,0.95),(0.06,0.85),(0.92,0.85),(0.97,0.96),(0.97,0.99)],0.5,44,2,front_poly=[(0,1.0),(0.0,0.93),(0.12,0.81),(0.93,0.79),(1.0,0.93),(1.0,1.0)],fr=2,k=0.5)
P([(0.47,0.56),(0.56,0.55),(0.92,0.535),(1.0,0.56),(0.97,0.85),(0.86,0.915),(0.47,0.915)],0.53,31,3,k=1)
# torso, neck, head
P([(0.69,0.215),(0.75,0.19),(0.90,0.19),(0.945,0.27),(0.94,0.48),(0.90,0.55),(0.68,0.52),(0.66,0.36),(0.655,0.29)],0.525,30,16,
  front_poly=[(.33,.175),(.20,.205),(.17,.27),(.22,.36),(.30,.47),(.34,.55),(.74,.55),(.78,.45),(.86,.34),(.885,.24),(.83,.195),(.70,.175)],fr=10,k=4)
P([(0.66,0.16),(0.82,0.16),(0.84,0.23),(0.70,0.23)],0.525,10,9,k=4)
P([(0.60,0.075),(0.66,0.018),(0.80,0.0),(0.92,0.03),(0.96,0.10),(0.955,0.20),(0.80,0.19),(0.70,0.185),(0.605,0.175),(0.595,0.12)],0.525,18,16,
  front_poly=[(.32,.175),(.305,.09),(.37,.025),(.525,.0),(.66,.02),(.735,.085),(.74,.175),(.63,.20),(.42,.20)],fr=11,k=2)
# arms: upper arms at the sides, forearms coming in to the lap
for u,uh in ((0.235,0.36),(0.815,0.72)):
    P([(0.74,0.215),(0.89,0.22),(0.93,0.34),(0.90,0.45),(0.78,0.45),(0.73,0.33)],u,7,6.5,k=2.5)
    cx=lambda y,u=u,uh=uh: X_(uh)+(X_(u)-X_(uh))*np.clip((y-side(.45,0)[0])/(side(.82,0)[0]-side(.45,0)[0]),0,1)
    P([(0.72,0.37),(0.88,0.40),(0.84,0.47),(0.56,0.495),(0.42,0.475),(0.385,0.42),(0.47,0.40),(0.58,0.425)],u,6.5,6,k=2,cx=cx)
# lap, shins, feet, the slab they stand on
P([(0.33,0.50),(0.40,0.47),(0.75,0.465),(0.80,0.57),(0.50,0.59),(0.34,0.56)],0.525,21,8,k=2.5)
for u in (0.40,0.655):
    P([(0.31,0.52),(0.34,0.49),(0.47,0.50),(0.49,0.56),(0.47,0.80),(0.44,0.87),(0.25,0.855),(0.275,0.74),(0.295,0.62)],u,8.6,8,k=2)
    P([(0.10,0.815),(0.13,0.795),(0.27,0.755),(0.42,0.80),(0.45,0.89),(0.13,0.89),(0.105,0.86)],u,8.6,5,k=1.5)
P([(0.10,0.86),(0.20,0.85),(0.90,0.86),(0.92,0.915),(0.30,0.93),(0.13,0.915)],0.53,31,3,k=0.6)
# the face, as on the sphinx: the impression's surface, its depth set by the nose tip and the ear
R_=F_['R']; rh,rw=R_.shape
rat=lambda u,v:R_[int(v*(rh-1)),int(u*(rw-1))]
nose_y,ear_y=side(.535,0)[0],side(.75,0)[0]
KR=min(115,(ear_y-nose_y)/max(0.08,rat(.525,.12)-rat(.36,.115))); print('nose',rat(.525,.12),'ear',rat(.36,.115),'mm per unit',KR)
u=X/W+.5; v=1-Z/200
face=nose_y+KR*(rat(.525,.12)-map_coordinates(R_,[v*(rh-1),u*(rw-1)],order=3,mode='nearest'))
face=np.minimum(face,nose_y+16).astype(np.float32)
ov=np.sqrt(((u-.525)/.135)**2+((v-.112)/.066)**2)
front_of=G.y[None,:,None]-face[:,None,:]
body=np.minimum(np.minimum(front_of,face[:,None,:]+14-G.y[None,:,None]),6*(1-ov[:,None,:]))
G.add(np.clip(body,-10,10).astype(np.float32),1.2)
G.field=np.where((G.y[None,:,None]<nose_y+18)&(ov[:,None,:]<1.0),np.minimum(G.field,front_of),G.field).astype(np.float32)

V,F,_,_=marching_cubes(G.field,0.0,spacing=(G.c,)*3)
V=V+[G.x[0],G.y[0],G.z[0]]; F=F[:,::-1]
Vl=smooth(V,F,2); V=smooth(V,F,12)
uv=np.sqrt(((V[:,0]/W+.5-.525)/.135)**2+((1-V[:,2]/200-.112)/.066)**2)
infc=(np.clip((1.15-uv)/.25,0,1)*np.clip((nose_y+22-V[:,1])/4,0,1))[:,None]
V=V*(1-infc)+Vl*infc
save('statue_block',V,F)
fR=R_.shape; sR=S_['R'].shape
ff=cv2.GaussianBlur(fine(F_,200/fR[0],5),(0,0),0.8); sf=cv2.GaussianBlur(fine(S_,200/sR[0],5),(0,0),0.8)
pf=lambda V:((V[:,0]/W+.5)*(fR[1]-1),(1-V[:,2]/200)*(fR[0]-1),V[:,1])
ps=lambda sg:lambda V:(V[:,1]/D*(sR[1]-1),(1-V[:,2]/200)*(sR[0]-1),sg*V[:,0])
V2=press(V,F,[(ff,pf,(0,-1,0),14),(sf,ps(-1),(1,0,0),12),(sf,ps(1),(-1,0,0),12)],G.c)
V2=V2*(1-infc)+V*infc
save('statue_parts',V2,F)
print('tris',len(F))
