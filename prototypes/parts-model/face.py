# the face found by the machine: between the front picture's inner edges; its depth from the side picture's outline and first inner edge
import json,numpy as np
j=json.load(open('sphinx.job.json')); F,S=j['front'],j['side']; H=j['height']
r=F['relief']; nx,ny=r['nx'],r['ny']; R=np.array(r['height']['d'],np.float32).reshape(ny+1,nx+1)
Ef,Es=np.load('front_edges.npy'),np.load('side_edges.npy'); sny,snx=Es.shape[0]-1,Es.shape[1]-1
sm=np.array(S['mask']['d']).reshape(S['h'],S['w'])>0; ss=H/S['h']; D=S['w']*ss
c=nx//2; rows={}
for y in range(int(.45*ny)):
    xs=np.nonzero(Ef[y])[0]; L=xs[(xs<c-.06*nx)&(xs>c-.3*nx)]; G=xs[(xs>c+.06*nx)&(xs<c+.3*nx)]
    if len(L) and len(G): rows[y]=(L.max(),G.min())
run=[];best=[]
for y in sorted(rows):
    run=run+[y] if run and y-run[-1]<=4 else [y]
    if len(run)>len(best): best=run
y0,y1=best[0],best[-1]; ys=np.arange(y0,y1+1)
med=lambda a:np.array([np.median(a[max(0,i-6):i+7]) for i in range(len(a))])
L=med(np.interp(ys,best,[rows[y][0] for y in best])); G=med(np.interp(ys,best,[rows[y][1] for y in best]))
prof=[];ks=[];peak=[];edge=[]
for y,l,g in zip(ys,L,G):
    v=y/ny; zmm=H*(1-v); rs=min(S['h']-1,int(v*S['h'])); p=np.nonzero(sm[rs])[0][0]*ss
    top=np.percentile(R[y,int(l):int(g)+1],99); prof.append(p); peak.append(top)
    se=np.nonzero(Es[int(v*sny)])[0]/snx*D; se=se[(se>p+10)&(se<p+60)]
    side=[R[y,max(0,int(l)-8)],R[y,min(nx,int(g)+8)]]; drop=top-np.mean(side)
    edge.append(se[0]-p if len(se) else np.nan)
    if len(se) and drop>.05: ks.append((se[0]-p)/drop)
    if y%10==0 and len(se): print('row %.3f  nose %.0f mm  side edge %.0f mm behind  front drop %.3f'%(v,p,se[0]-p,drop))
prof,peak=med(np.array(prof)),med(np.array(peak)); K=float(np.median(ks))
edge=np.array(edge); edge=med(np.where(np.isnan(edge),np.nanmedian(edge),edge))
out=np.full(R.shape,np.nan,np.float32)
for y,l,g,p,t,e in zip(ys,L,G,prof,peak,edge):
    a,b=int(round(l))-2,int(round(g))+3; out[y,a:b]=p+np.minimum(e,K*np.maximum(0,t-R[y,a:b]))
print('face rows %.3f..%.3f, mm per unit %.0f, from %d rows'%(y0/ny,y1/ny,K,len(ks)))
json.dump({'nx':nx,'ny':ny,'d':[None if np.isnan(q) else round(float(q),2) for q in out.ravel()]},open('face.json','w'))
