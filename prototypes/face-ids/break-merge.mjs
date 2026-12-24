import * as H from "./harness.mjs";
import * as E from "./engine.mjs";
const { box, cyl, click, clickEdge, at, near, buildOk, describe, fmt } = H;
E.options.oriented = true;
const show=(l,m,r,f=E.resolveFace)=>console.log(l,"->",describe(m,f(m,r)));

console.log("--- 1. merge then remove: ref to block B top, after B is merged flush then B's footprint cut away");
let doc=[box("s1",0,0,20,20,0,10), box("s2",30,0,50,20,0,10,"new","s2")];
let m=buildOk(doc);
const B=click(m,(i)=>near(i.c,[40,10,10]),"s2");
console.log(" picked",fmt(B.ids));
// bring s2 flush against s1 and join
const joined=[box("s1",0,0,20,20,0,10), box("s2",20,0,40,20,0,10,"fuse")];
m=buildOk(joined); show(" joined", m, B);
m=buildOk([...joined, box("s3",20,-1,41,21,-1,13,"cut")]); show(" B footprint cut away entirely (B's top no longer exists)", m, B);

console.log("--- 2. same, stored face is a boss top; boss height edited to 0 above (flush) then cut");
const d2=(h)=>[box("s1",0,0,40,20,0,10), box("s2",25,5,35,15,5,5+h,"fuse")];
m=buildOk(d2(3)); const boss=click(m,at(30,10,13)); console.log(" picked",fmt(boss.ids),"around",boss.around);
m=buildOk(d2(0)); show(" boss made flush", m, boss);
m=buildOk([...d2(0), box("s3",22,2,38,18,6,8,"cut")]); show(" then a pocket removes the whole boss footprint", m, boss);
m=buildOk([...d2(0), box("s3",22,2,38,18,6,8,"cut"), {id:"s4",op:"pushpull",ref:boss,vec:[0,0,4],mode:"fuse"}]); console.log(" pushpull of boss top after it is removed: errors",JSON.stringify(m.errors),"volume",H.volume(m.bodies.s1),"(plate 8000 - pocket 1024 = 6976 if nothing pushed)");

console.log("--- 3. mirror-like: two halves fused, one half removed");
doc=[box("s1",0,0,20,20,0,10), {id:"s2",op:"linear",source:"s1",n:2,d:[20,0,0],body:"s1"}];
m=buildOk([doc[0]]);
m=buildOk(doc);
const half=click(m,(i)=>i.c[2]===10); console.log(" picked merged",fmt(half.ids));
