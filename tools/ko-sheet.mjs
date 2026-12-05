// KO filmstrip / perf probe: node tools/ko-sheet.mjs <built.html> <outPrefix> [--size 844x390] [--dpr 1] [--family thermal|electric|chem]
//   [--arena acid|storm|lava] [--n 16] [--every 150] [--start 30] [--cols 4] [--perf 1] [--url-suffix ?x] [--reduce 1]
// Deterministic: loads tools/vclock.js, drives a real battle (startBattle/doAction) until the enemy's last hit lands, then steps the
// virtual clock and screenshots at KO + start + i*every ms. Tiles with ffmpeg into <outPrefix>.png (frames kept in <outPrefix>-frames/).
// --perf 1 skips the virtual clock and instead samples MECHA3D.debug.stats() in real time across the KO (fps, drawCalls).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {launch,parseArgs,address,delay} from './shot.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const a=parseArgs(process.argv.slice(2)),[input,prefix]=a._;
if(!input||!prefix){console.error('usage: node tools/ko-sheet.mjs <html> <outPrefix> [--family thermal|electric|chem] [--size 844x390] [--n 16] [--every 150]');process.exit(1);}
const size=a.size||'844x390',[W,H]=size.split('x').map(Number),dpr=+(a.dpr||1),N=+(a.n||16),EVERY=+(a.every||150),START=+(a.start||30),COLS=+(a.cols||4),perf=!!a.perf;
const FAM={thermal:{weapon:'w1',head:'h1',torso:'t1',legs:'l1'},electric:{weapon:'w2',head:'h2',torso:'t2',legs:'l2'},chem:{weapon:'w3',head:'h3',torso:'t3',legs:'l3'}};
const family=a.family||'thermal',enemy=FAM[family],mine=family==='chem'?FAM.thermal:FAM.chem;
const {browser,page}=await launch(size);await page.setViewport({width:W,height:H,deviceScaleFactor:dpr});
const errs=[];page.on('pageerror',e=>errs.push(String(e)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
if(!perf)await page.evaluateOnNewDocument(fs.readFileSync(path.join(here,'vclock.js'),'utf8'));
if(a.reduce)await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
await page.goto(address(input)+(a['url-suffix']||''),{waitUntil:'load'});
const STEP=1000/60;
const step=async(ms)=>{for(let n=Math.max(1,Math.round(ms/STEP));n>0;n--)await page.evaluate(d=>window.__vc.step(d),STEP);};
const until=async(fn,max=12000)=>{for(let w=0;w<max;w+=100){if(await page.evaluate(fn))return true;if(perf)await delay(100);else await step(100);}return false;};
if(perf)await delay(2500);else{for(let i=0;i<420;i++){await page.evaluate(d=>window.__vc.step(d),STEP);if(i%4===0)await delay(12);}await page.evaluate(()=>window.__vc.reseed(7));await delay(300);}
await page.evaluate(`(()=>{const M=__mecha;try{localStorage.setItem('mecha_coach_v1','1')}catch(e){}
 OPPONENTS.ko={id:'ko',name:'TEST FOE',build:${JSON.stringify(enemy)},lv:5,drops:null,ai:{skill:0,defend:0,ult:0}};
 PARTS.forEach(p=>M.G.owned.add(p.id));M.G.build=${JSON.stringify(mine)};M.G.xp={w3:450,h3:450,t3:450,l3:450,w1:450,h1:450,t1:450,l1:450};
 M.G.oppId='ko';M.G.mapId='${a.arena||'acid'}';M.goRoot('hub');M.go('sortie');M.startBattle();
 const p=SFX.play.bind(SFX);SFX.play=(n,o)=>{if(n==='ko'||n==='ko_pop'){(window.__sfx=window.__sfx||[]).push([n,Math.round(performance.now()),JSON.stringify(o||{})]);if(n==='ko')window.__koT=performance.now();}return p(n,o);};})()`);
await until('window.__mecha.BT.S&&!window.__mecha.BT.busy');
if(perf)await delay(600);else await step(600);
const stats=[];
if(perf){await page.evaluate(()=>{window.__stats=[];setInterval(()=>{const s=MECHA3D.debug.stats();window.__stats.push([Math.round(performance.now()),s.fps,s.drawCalls,s.triangles]);},100);});}
await page.evaluate(`(()=>{const S=__mecha.BT.S;S.p.en=100;S.e.hp=1;__mecha.applySnap(snap(S));__mecha.doAction('attack');})()`);
const killed=await until('!!window.__koT',9000);
const dir=prefix+'-frames';fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
if(!killed){console.log(JSON.stringify({error:'no KO',errs}));await browser.close();process.exit(2);}
if(perf){await delay(3200);const all=await page.evaluate(()=>window.__stats),kt=await page.evaluate(()=>window.__koT),s=all.filter(x=>x[0]>=kt),fps=s.map(x=>x[1]),dc=s.map(x=>x[2]);console.log(JSON.stringify({perf:{samplesAfterKO:s.length,fpsMin:Math.min(...fps),fpsAvg:Math.round(fps.reduce((x,y)=>x+y,0)/fps.length),dcMaxKO:Math.max(...dc),dcMinKO:Math.min(...dc),dcMaxWholeFight:Math.max(...all.map(x=>x[2])),tri:Math.max(...s.map(x=>x[3]))},errs:errs.slice(0,5)}));await browser.close();process.exit(0);}
if(a.after)await page.evaluate(a.after);
const t0=await page.evaluate(()=>window.__koT);let t=await page.evaluate(()=>performance.now());
const info=[];
for(let i=0;i<N;i++){const want=t0+START+i*EVERY;if(want>t)await step(want-t);t=await page.evaluate(()=>performance.now());
 await delay(+(a.settle||80));   // virtual time is frozen: give the GPU/compositor real time to present the frame before the screenshot
 await page.screenshot({path:path.join(dir,'f'+String(i).padStart(2,'0')+'.png')});
 if(i%5===0)info.push(await page.evaluate(()=>{const s=MECHA3D.debug.stats();return [s.drawCalls,s.triangles];}));}
const sfx=await page.evaluate(()=>window.__sfx);
const out=prefix+'.png';
spawnSync('ffmpeg',['-y','-loglevel','error','-framerate','1','-i',path.join(dir,'f%02d.png'),'-vf',`tile=${COLS}x${Math.ceil(N/COLS)}`,'-frames:v','1',out]);
console.log(JSON.stringify({out,family,size,dc:info.map(x=>x[0]),sfx:sfx.map(x=>x[0]+'@'+(x[1]-Math.round(t0))),errs:errs.slice(0,5)}));
await browser.close();
