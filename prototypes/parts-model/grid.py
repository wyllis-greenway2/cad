import json,sys,numpy as np,cv2
def flat(name,which,h=900):
    j=json.load(open(name+'.job.json')); v=j[which]; r=v.get('relief')
    nx,ny=r['nx'],r['ny']; H=np.array(r['height']['d'],np.float32).reshape(ny+1,nx+1); I=np.array(r['inside']['d']).reshape(ny+1,nx+1)
    mmx=j['height']*v['w']/v['h']/nx; mmy=j['height']/ny
    gy,gx=np.gradient(H*30,mmy,mmx); n=np.dstack([-gx,-gy,np.ones_like(H)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    L=np.array([-.5,-.6,.62]); L/=np.linalg.norm(L)
    img=np.clip((n@L)*230+20,0,255); img[I==0]=245
    w=int(h*v['w']/v['h']); img=cv2.cvtColor(cv2.resize(img.astype(np.uint8),(w,h),interpolation=cv2.INTER_CUBIC),cv2.COLOR_GRAY2BGR)
    out=np.full((h+40,w+60,3),255,np.uint8); out[30:30+h,45:45+w]=img
    for k in range(0,21):
        t=k/20; x=45+int(t*(w-1)); y=30+int(t*(h-1)); c=(200,120,0) if k%2==0 else (235,200,150)
        cv2.line(out,(x,30),(x,30+h),c,1); cv2.line(out,(45,y),(45+w,y),c,1)
        if k%2==0: cv2.putText(out,f'{t:.1f}',(x-10,20),0,.4,(0,0,0)); cv2.putText(out,f'{t:.1f}',(5,y+4),0,.4,(0,0,0))
    cv2.imwrite(f'{name}_{which}.png',out); print(name,which,v['w'],v['h'],nx,ny)
for n in sys.argv[1:]:
    for w in ('front','side'): flat(n,w)
