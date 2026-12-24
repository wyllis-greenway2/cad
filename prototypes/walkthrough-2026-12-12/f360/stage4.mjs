// shared: from s3, sketch on the floor, one 5 mm circle, tool put away, zoomed on the corner (origin at 615,494, 11.9 px/mm)
export async function circleOnFloor(p) {
  await p.mouse.click(870,370); await p.waitForTimeout(500);
  await p.keyboard.press('c'); await p.waitForTimeout(1500);
  await p.mouse.move(690,420); await p.mouse.move(700,410,{steps:3}); await p.waitForTimeout(400);
  await p.mouse.click(700,410); await p.waitForTimeout(400);
  await p.mouse.move(720,400,{steps:3}); await p.waitForTimeout(300);
  await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.mouse.move(700,410); for (let i=0;i<5;i++){ await p.mouse.wheel(0,-200); await p.waitForTimeout(150);} await p.waitForTimeout(600);
}
import { clickTitle } from '../lib.mjs';
export async function dim(p, x, y, val) { // centre + a wall edge at x,y, Dimension, then the bubble
  await p.mouse.click(1000,700); await p.waitForTimeout(300);
  await p.mouse.click(700,410); await p.waitForTimeout(300);
  await p.keyboard.down('Shift'); await p.mouse.click(x,y); await p.keyboard.up('Shift'); await p.waitForTimeout(300);
  await p.mouse.click(900,300,{button:'right'}); await p.waitForTimeout(500); await clickTitle(p,'Constraints'); await clickTitle(p,'Dimension'); await p.waitForTimeout(700);
  await clickTitle(p,'Type a new number'); await p.waitForTimeout(400);
  await p.keyboard.press('Control+a'); await p.keyboard.type(String(val)); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
}
