export const {loadOC}=await import("../../../../app/src/compiler/kernel/occt/oc.mjs");
export const oc=await loadOC();
const S=oc.TopAbs_ShapeEnum;
export const P=(p)=>new oc.gp_Pnt(...p);
export const list=(l)=>{const c=new oc.NCollection_List_TopoDS_Shape(l);const o=[];while(!c.IsEmpty()){o.push(c.First());c.RemoveFirst();}return o;};
export const lst=(a)=>{const l=new oc.NCollection_List_TopoDS_Shape();a.forEach(s=>l.Append(s));return l;};
export function subs(sh,k="FACE"){const ex=new oc.TopExp_Explorer(sh,S["TopAbs_"+k],S.TopAbs_SHAPE);const out=[];for(;ex.More();ex.Next()){const c=ex.Current();if(!out.some(x=>x.IsSame(c)))out.push(k==="FACE"?oc.TopoDS.Face(c):k==="EDGE"?oc.TopoDS.Edge(c):oc.TopoDS.Vertex(c));}return out;}
export const box=(a,b)=>new oc.BRepPrimAPI_MakeBox(P(a),P(b)).Shape();
export const cyl=(c,r,h)=>new oc.BRepPrimAPI_MakeCylinder(new oc.gp_Ax2(P(c),new oc.gp_Dir(0,0,1)),r,h).Shape();
export function bool(kind,a,t,simplify=false){const b=new oc["BRepAlgoAPI_"+kind]();b.SetArguments(lst([a]));b.SetTools(lst([t]));b.Build();if(simplify)b.SimplifyResult(true,true,0.001);return {shape:b.Shape(),b};}
export function vol(s){const g=new oc.GProp_GProps();oc.BRepGProp.VolumeProperties(s,g,false,false,false);return g.Mass();}
export function area(s){const g=new oc.GProp_GProps();oc.BRepGProp.SurfaceProperties(s,g,false,false);return g.Mass();}
export function valid(s){return new oc.BRepCheck_Analyzer(s,true,false).IsValid();}
export function bbox(s){const b=new oc.Bnd_Box();oc.BRepBndLib.Add(s,b,false);const a=b.CornerMin(),c=b.CornerMax();return [a.X(),a.Y(),a.Z(),c.X(),c.Y(),c.Z()].map(v=>Math.round(v*100)/100);}
