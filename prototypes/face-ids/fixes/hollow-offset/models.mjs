import {oc,box,cyl,bool,subs,list,lst,bbox,area} from "./lib.mjs";
const fuse=(a,b)=>bool("Fuse",a,b).shape;
// top face at z (planar) open
export const M={
 sideBySide:()=>fuse(box([0,0,0],[20,20,10]),box([20,0,0],[40,20,10])),
 flushBoss:()=>fuse(bool("Cut",box([0,0,0],[40,30,10]),box([10,10,7],[20,20,10])).shape,box([10,10,7],[20,20,10])),
 stackCyl:()=>fuse(cyl([0,0,0],10,10),cyl([0,0,10],10,10)),
 sideCyl:()=>fuse(box([0,0,0],[30,30,10]),cyl([30,15,0],10,10)),
 Lshape:()=>fuse(box([0,0,0],[30,10,10]),box([0,10,0],[10,30,10])),
 coplanarStep:()=>fuse(box([0,0,0],[20,20,10]),box([20,5,0],[40,15,10])),
 rounded:()=>{const s=fuse(box([0,0,0],[20,20,10]),box([20,0,0],[40,20,10]));const f=new oc.BRepFilletAPI_MakeFillet(s,oc.ChFi3d_FilletShape.ChFi3d_Rational);
   for(const e of subs(s,"EDGE")){const b=bbox(e);if(Math.abs(b[2]-b[5])>9&&(b[0]<0.1||b[0]>39.9))f.Add(3,e);} f.Build();return f.Shape();},
};
// opened faces: all planar faces whose box lies at z = zmax (split top opens both pieces)
export function openTop(s){const z=bbox(s)[5];return subs(s).filter(f=>{const b=bbox(f);return Math.abs(b[2]-z)<0.01&&Math.abs(b[5]-z)<0.01;});}
export function openOne(s){return openTop(s).slice(0,1);}
