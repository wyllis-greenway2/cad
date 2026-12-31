# can the two pictures' heights be lined up by their level edges (base top, chin, brow), with nothing marked?
import json,numpy as np,cv2
j=json.load(open('sphinx.job.json')); N=800
def load(k):
    v=j[k]; r=v['relief']; nx,ny=r['nx'],r['ny']
    R=np.array(r['height']['d'],np.float32).reshape(ny+1,nx+1); I=(np.array(r['inside']['d'],np.uint8).reshape(ny+1,nx+1))
    core=cv2.erode(I,np.ones((3,3)))>0
    g=np.abs(cv2.Sobel(cv2.GaussianBlur(R,(0,0),1),cv2.CV_32F,0,1))
    # level edges: how much of each row runs level
    strong=(g>np.percentile(g[core],85))&core
    sig=np.array([strong[y].sum()/max(1,core[y].sum()) for y in range(ny+1)])
    return np.interp(np.linspace(0,1,N),np.linspace(0,1,ny+1),sig),R,I
F,S=load('front'),load('side')
f=cv2.GaussianBlur(F[0].reshape(-1,1).astype(np.float32),(0,0),sigmaX=.1,sigmaY=3).ravel()
s=cv2.GaussianBlur(S[0].reshape(-1,1).astype(np.float32),(0,0),sigmaX=.1,sigmaY=3).ravel()
v=np.linspace(0,1,N); res=[]
for a in np.arange(.88,1.1201,.004):
    for b in np.arange(-.08,.0801,.004):
        sv=a*v+b; ok=(sv>=0)&(sv<=1)
        x=f[ok]-f[ok].mean(); y=np.interp(sv[ok],v,s); y=y-y.mean()
        res.append((float((x*y).sum()/np.sqrt((x*x).sum()*(y*y).sum())),a,b))
res.sort(reverse=True)
same=[r for r in res if abs(r[1]-1)<.002 and abs(r[2])<.002]
print('as the app has it: match %.2f'%same[0][0])
for c,a,b in res[:1]+[r for r in res[1:] if abs(r[1]-res[0][1])>.02 or abs(r[2]-res[0][2])>.02][:2]: print('match %.2f: side_v = %.3f*front_v %+.3f'%(c,a,b))
print('by hand: side_v = 0.954*front_v +0.000')
