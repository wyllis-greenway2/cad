import {oc,lst,list,subs,vol,valid,area,bbox,bool,P} from "./lib.mjs";
import {M,openTop} from "./models.mjs";
import {thick} from "./p1.mjs";
import {gfix} from "./fix.mjs";
const S=oc.TopAbs_ShapeEnum;
const empty=()=>{const c=new oc.TopoDS_Compound();new oc.TopoDS_Builder().MakeCompound(c);return c;};
const normal=(f)=>{const su=oc.BRep_Tool.Surface(f);const bb=bbox(f);return null;};
function solidOf(r){const ex=new oc.TopExp_Explorer(r,S.TopAbs_SHELL,S.TopAbs_SHAPE);let so=new oc.BRepBuilderAPI_MakeSolid(oc.TopoDS.Shell(ex.Current())).Shape();if(vol(so)<0)so=so.Reversed();return so;}
/** ids: face -> Set of names. */
const lab=(sh,give)=>{const F=subs(sh);const L=F.map(()=>new Set());give((x,ids)=>F.forEach((f,i)=>{if(f.IsSame(x))ids.forEach(v=>L[i].add(v));}));return {shape:sh,F,L};};
const carry=(b,inputs,give)=>{for(const t of inputs)t.F.forEach((f,i)=>{const m=list(b.Modified(f));for(const x of m.length?m:[f])give(x,t.L[i]);});};
function closedOffset(src,th){
 for(const [j,i,fix] of [["Intersection",false,false],["Intersection",true,false],["Intersection",true,true]]){
  try{const b=thick(src.shape,[],-th,j,i,false,false);let r=b.Shape(),map=(x)=>[x];
   if(fix){const g=gfix(r);r=g.shape;map=g.map;}
   const so=solidOf(r);if(!valid(so)||Math.abs(vol(so)-vol(src.shape))<1e-6)continue;
   return Object.assign(lab(so,give=>{src.F.forEach((f,k)=>{for(const x of [...list(b.Generated(f)),...list(b.Modified(f))])for(const y of map(x))give(y,src.L[k]);});}),{how:j[0]+(i?"+inter":"")+(fix?"+fix":"")});
  }catch(e){}
 }
 return null;
}
const boolL=(kind,a,t)=>{const r=bool(kind,a.shape,t.shape,false);return lab(r.shape,give=>carry(r.b,[a,t],give));};
/** prism from an open face along its outward normal (planar; normal from the box, axis aligned toy models) */
function prism(s,f,fname,len){const b=bbox(f),sb=bbox(s.shape);const ax=[0,1,2].find(k=>Math.abs(b[k]-b[k+3])<1e-6);const dir=[0,0,0];dir[ax]=Math.abs(b[ax]-sb[ax+3])<1e-6?len:-len;
 const m=new oc.BRepPrimAPI_MakePrism(f,new oc.gp_Vec(...dir),false,true);
 return lab(m.Shape(),give=>{give(m.FirstShape(),[fname]);give(m.LastShape(),[fname]);for(const e of subs(f,"EDGE")){const nb=s.F.map((g,i)=>[g,i]).filter(([g])=>!g.IsSame(f)&&subs(g,"EDGE").some(x=>x.IsSame(e)));for(const w of list(m.Generated(e)))give(w,nb.flatMap(([,i])=>[...s.L[i]]));}});}
export function hollow(shape,openSel,th){
 const s=lab(shape,give=>subs(shape).forEach((f,i)=>give(f,["f"+i])));
 const open=openSel(shape);const openIdx=open.map(o=>s.F.findIndex(f=>f.IsSame(o)));
 let how,res;
 if(th>0){ // inward
  let src=s;for(const [n,f] of open.entries())src=boolL("Fuse",src,prism(s,f,"f"+openIdx[n],2*th));
  const off=closedOffset(src,th);if(!off)return null;how=off.how;res=boolL("Cut",s,off);
 }else{
  const off=closedOffset(s,th);if(!off)return null;how=off.how;res=boolL("Cut",off,s);
  for(const f of open){const b=bbox(f),sb=bbox(shape),ob=bbox(res.shape);const ax=[0,1,2].find(k=>Math.abs(b[k]-b[k+3])<1e-6);const up=Math.abs(b[ax]-sb[ax+3])<1e-6;
   const lo=[ob[0]-1,ob[1]-1,ob[2]-1],hi=[ob[3]+1,ob[4]+1,ob[5]+1];if(up)lo[ax]=b[ax];else hi[ax]=b[ax];
   const h=new oc.BRepPrimAPI_MakeBox(P(lo),P(hi)).Shape();res=boolL("Cut",res,lab(h,()=>{}));}
 }
 return {...res,how,v:vol(res.shape),ok:valid(res.shape),open:open.length,openIdx};
}
const bottom=(s)=>{const z=bbox(s)[2];return subs(s).filter(f=>{const b=bbox(f);return Math.abs(b[2]-z)<.01&&Math.abs(b[5]-z)<.01});};
export const sels=[["closed",()=>[]],["topAll",openTop],["bottom",bottom]];
if(process.argv[1].endsWith("closed.mjs")){
 const s=M[process.argv[2]]();const merged=bool("Fuse",s,empty(),true).shape;
 for(const [on,sel] of sels)for(const th of [0.5,2,-0.5,-2]){
  const t=(sh)=>{try{return hollow(sh,sel,th)}catch(e){return null}};
  // merged reference: the kernel's own thick solid with openings (the app's way)
  let ref=null;const mo=sel(merged);
  if(mo.length){for(const [j,i] of [["Intersection",false],["Intersection",true]]){try{const r=thick(merged,mo,-th,j,i,false,false).Shape();if(valid(r)){ref=Math.abs(vol(r));break;}}catch(e){}}}
  else ref=t(merged)?.v;
  const d=t(s);
  console.log(process.argv[2],on,th>0?"in":"out",Math.abs(th),"ref",ref?.toFixed(1)??"FAIL","| direct",d?`${d.how} v=${d.v.toFixed(1)} ${d.ok?"":"INVALID "}faces=${d.F.length} noId=${d.L.filter(x=>!x.size).length} multi=${d.L.filter(x=>x.size>1).length}${ref&&Math.abs(ref-d.v)>.05?" VOLDIFF":""}`:"FAIL");
 }
}
