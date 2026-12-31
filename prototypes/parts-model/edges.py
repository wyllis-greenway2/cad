import json,numpy as np,cv2
j=json.load(open('sphinx.job.json'))
out=[]
for k in ('front','side'):
    v=j[k]; r=v['relief']; nx,ny=r['nx'],r['ny']
    R=np.array(r['height']['d'],np.float32).reshape(ny+1,nx+1); I=np.array(r['inside']['d'],np.uint8).reshape(ny+1,nx+1)
    core=cv2.erode(I,np.ones((7,7)))>0
    gx=np.abs(cv2.Sobel(cv2.GaussianBlur(R,(0,0),0.8),cv2.CV_32F,1,0))/8*ny/400
    E=(gx>np.percentile(gx[core],93))&core
    n,lab,st,_=cv2.connectedComponentsWithStats(E.astype(np.uint8),8)
    E=np.isin(lab,[i for i in range(1,n) if st[i,3]>=ny/30])
    img=cv2.cvtColor(np.where(I>0,(60+R*180).astype(np.uint8),245).astype(np.uint8),cv2.COLOR_GRAY2BGR)
    img[E]=(0,0,255)
    w=int(900*v['w']/v['h']) if k=='front' else 900*v['w']//v['h']
    out.append(cv2.resize(img,(w,900),interpolation=cv2.INTER_NEAREST))
    np.save(k+'_edges.npy',E)
    z=int(.21*ny) if k=='front' else int(.21*200/209.6*ny)
    xs=np.nonzero(E[z-2:z+3].any(0))[0]; print(k,'edges at cheek height (share across):',np.round(xs/nx,3).tolist())
cv2.imwrite('edges.png',np.hstack([out[0],np.full((900,30,3),255,np.uint8),out[1]]))
