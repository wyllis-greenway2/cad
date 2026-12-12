import { open, see, model, shot, rclick, drag, clickTitle, clickText, under } from '../lib.mjs';
export { open, see, model, shot, rclick, drag, clickTitle, clickText, under };
export const S='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
export const w=(p,ms)=>p.waitForTimeout(ms);
export const st = async (p,t)=>{ const m=await model(p); console.log(t, JSON.stringify({cam:m.camera, sel:m.selection, tool:m.tool, op:m.op, msg:m.message, k:m.kernel, h:[m.history.count,m.history.cursor]}).slice(0,1200)); return m; };
export async function load(p,f){ const fc=p.waitForEvent('filechooser',{timeout:8000}); await p.keyboard.press('Control+o'); (await fc).setFiles(S+f); await w(p,4000); }
export async function ring(p,x,y,...names){ await rclick(p,x,y); await w(p,500); for(const n of names){ await clickTitle(p,n); await w(p,300);} }
export async function type(p,s){ for(const ch of s){ await p.keyboard.press(ch==' '?'Space':ch); await w(p,60);} }
