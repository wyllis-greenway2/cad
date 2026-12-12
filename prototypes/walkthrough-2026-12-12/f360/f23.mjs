import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs, zoomOut, iso } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); 
await zoomOut(p,4); await iso(p); await shot(p,'f23a.png'); console.log(JSON.stringify((await model(p)).camera));
await browser.close();
