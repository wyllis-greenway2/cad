import {oc,lst,list,subs,vol,valid,area,bbox,bool} from "./lib.mjs";
/** rebuild the faces of an invalid offset solid so coincident vertices/edges are shared; returns {shape, map(inFace)->outFace} */
export function resew(r){
 const F=subs(r);const sw=new oc.BRepBuilderAPI_Sewing(1e-4,true,true,true,false);
 F.forEach(f=>sw.Add(f));try{sw.Perform(new oc.Message_ProgressRange())}catch(e){sw.Perform()}
 const q=sw.SewedShape();
 const ex=new oc.TopExp_Explorer(q,oc.TopAbs_ShapeEnum.TopAbs_SHELL,oc.TopAbs_ShapeEnum.TopAbs_SHAPE);const sh=[];for(;ex.More();ex.Next())sh.push(oc.TopoDS.Shell(ex.Current()));
 let shape=q;if(sh.length===1){shape=new oc.BRepBuilderAPI_MakeSolid(sh[0]).Shape();if(vol(shape)<0)shape=shape.Reversed();}
 return {shape,shells:sh.length,map:(f)=>sw.IsModified(f)?sw.Modified(f):f};
}
/** general-fuse the faces (each its own argument, so coincident vertices merge), then sew into a solid */
export function gfix(r){
 const F=subs(r);const b=new oc.BRepAlgoAPI_Fuse();b.SetArguments(lst([F[0]]));b.SetTools(lst(F.slice(1)));b.Build();
 const g=b.Shape();const s=resew(g);
 return {shape:s.shape,shells:s.shells,map:(f)=>{const m=list(b.Modified(f));return (m.length?m:[f]).map(s.map);}};
}
