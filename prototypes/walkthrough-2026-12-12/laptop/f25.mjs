import { open, see, model, shot, rclick, clickTitle, M, drag, find, pinch, scroll } from './my.mjs';
const [w,h] = (process.argv[2]||'1280x720').split('x').map(Number); const mode = process.argv[3]||'Trackpad';
const { browser, p, errors } = await open('', {viewport:{width:w,height:h}});
await p.mouse.click(w-32,32); await p.waitForTimeout(500); await p.getByText('Open tutorial').click(); await p.waitForTimeout(1000);
await p.getByText(mode,{exact:true}).click(); await p.waitForTimeout(1200);
const card = async () => (await see(p)).text.replace(/ \| Close Tutorial.*$/,'');
await drag(p,200,500,420,380,{steps:25}); await p.waitForTimeout(1500); console.log(await card(), JSON.stringify((await model(p)).camera)); await shot(p,'f25a.png');
for (let i=0;i<8;i++){ await p.waitForTimeout(2500); console.log(i, (await card()).slice(0,300)); }
await shot(p,'f25b.png');
// click on the progress bar further along
await p.mouse.click(600,24); await p.waitForTimeout(1500); console.log('bar click:', (await card()).slice(0,400)); await shot(p,'f25c.png');
await p.mouse.click(1000,24); await p.waitForTimeout(1500); console.log('bar click2:', (await card()).slice(0,400)); await shot(p,'f25d.png');
console.log(JSON.stringify((await see(p)).titled.slice(0,8)));
console.log(errors); await browser.close();
