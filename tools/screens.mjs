// Capture every game screen for visual review: node tools/screens.mjs <html> <outPrefix> [--size 844x390]
import {launch,parseArgs,address,delay} from './shot.mjs';
const a=parseArgs(process.argv.slice(2));const [input,prefix]=a._;
if(!input||!prefix){console.error('usage: node tools/screens.mjs <html> <outPrefix> [--size 844x390]');process.exit(1);}
const {browser,page}=await launch(a.size||'844x390');
const errs=[];page.on('pageerror',e=>errs.push(String(e)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await page.goto(address(input));await delay(3500);
const shot=async n=>{await delay(1800);await page.screenshot({path:`${prefix}-${n}.png`});};
const ev=f=>page.evaluate(f);
await shot('title');
for(const s of ['hub','scan','hangar','sortie','rules','lobby']){await ev(`__mecha.goRoot('${s}')`);await shot(s);}
await ev(`__mecha.goRoot('sortie')`);await ev(`__mecha.startBattle()`);await delay(3500);await shot('battle0');
await ev(`__mecha.doAction('attack')`);await delay(900);await page.screenshot({path:`${prefix}-battle-hit.png`});
await ev(`(async()=>{for(let i=0;i<40&&__mecha.BT.S&&!__mecha.BT.S.over;i++){await __mecha.doAction('attack');await new Promise(r=>setTimeout(r,300));}})()`).catch(()=>{});
await delay(2500);await shot('after');
console.log(JSON.stringify({errs:errs.slice(0,5)}));await browser.close();
