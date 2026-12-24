import {oc,lst,list,subs,vol,valid,bool} from "./lib.mjs";
import {M,openTop,openOne} from "./models.mjs";
const J=oc.GeomAbs_JoinType, Md=oc.BRepOffset_Mode;
export function thick(s,open,off,join,inter,selfi,rm){const b=new oc.BRepOffsetAPI_MakeThickSolid();b.MakeThickSolidByJoin(s,lst(open),off,1e-3,Md.BRepOffset_Skin,inter,selfi,J["GeomAbs_"+join],rm);if(!b.IsDone())throw new Error("notdone");return b;}
export function trace(b,inS,out){ // output faces with no source
 const faces=subs(inS),edges=subs(inS,"EDGE"),verts=subs(inS,"VERTEX");const o=subs(out);const got=o.map(()=>new Set());
 const add=(x,t)=>o.forEach((f,i)=>{if(f.IsSame(x))got[i].add(t)});
 faces.forEach((f,i)=>{add(f,"same"+i);for(const x of list(b.Modified(f)))add(x,"mod"+i);for(const x of list(b.Generated(f)))add(x,"gen"+i);});
 edges.forEach((e,i)=>{for(const x of list(b.Generated(e)))add(x,"egen"+i);for(const x of list(b.Modified(e)))add(x,"emod"+i);});
 verts.forEach((v,i)=>{for(const x of list(b.Generated(v)))add(x,"vgen"+i);});
 return got;}
if(process.argv[1].endsWith("p1.mjs")){
 const [name,th]=[process.argv[2],+process.argv[3]];
 const s=M[name](), open=openTop(s);
 const merged=bool("Fuse",s,(()=>{const c=new oc.TopoDS_Compound();new oc.TopoDS_Builder().MakeCompound(c);return c;})(),true).shape;
 const run=(sh,op,join,inter,selfi,rm)=>{try{const b=thick(sh,op,-th,join,inter,selfi,rm);const r=b.Shape();return {v:+vol(r).toFixed(1),ok:valid(r),nf:subs(r).length,b,r};}catch(e){return {err:e.message||"throw"};}};
 const ref=run(merged,openTop(merged),"Intersection",false,false,false);
 console.log(name,th,"in",subs(s).length,"faces, open",open.length,"| merged ref:",ref.err??`v=${ref.v} ok=${ref.ok} f=${ref.nf}`);
 for(const join of ["Intersection","Arc"])for(const inter of [false,true])for(const selfi of [false,true])for(const rm of [false,true]){
  const r=run(s,open,join,inter,selfi,rm);
  let extra="";if(!r.err){const t=trace(r.b,s,r.r);extra=` untraced=${t.filter(x=>!x.size).length} multi=${t.filter(x=>new Set([...x].filter(y=>/^(same|mod|gen)/.test(y)).map(y=>y.replace(/\D/g,""))).size>1).length}`;}
  console.log(" ",join[0],+inter,+selfi,+rm,r.err??`v=${r.v} ok=${r.ok} f=${r.nf}${extra}`);
 }
}
