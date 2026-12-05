import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {launch,address,consoleChecks} from './shot.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.resolve(process.argv[2]||'/tmp/mecha-sheet.png'),html='/tmp/mecha-sheet.html';
const arenasMode=process.argv.includes('--arenas');
execFileSync(process.execPath,[path.join(root,'tools/build.js'),html],{stdio:'pipe'});
const start=Date.now(),{browser,page,angle}=await launch('1440x900'),messages=consoleChecks(page);
try{await page.goto(address(html),{waitUntil:'load'});
 if(!arenasMode){await page.evaluate(async()=>{
 const main=document.createElement('main');main.id='sheet';main.innerHTML='<h1>MECHA / PART STUDIES</h1><p>Rows: 18 parts · Columns: tier 0 / 1 / 2 × front / three-quarter / side</p><div id="grid"></div>';for(const el of document.body.children)if(el.style)el.style.display='none';document.body.append(main);
 const style=document.createElement('style');style.textContent='html,body{margin:0!important;height:auto!important;overflow:visible!important;background:#090b18!important;color:#c8efff!important;font:12px monospace!important}#sheet{padding:20px}h1{font:24px monospace;letter-spacing:4px}#grid{display:grid;grid-template-columns:repeat(9,1fr);gap:5px}figure{margin:0;background:#14162b}img{width:100%;display:block}figcaption{padding:5px;color:#94bbd3}';document.head.appendChild(style);
 MECHA3D.init({quality:'mid'});if(!MECHA3D.supported)throw Error(MECHA3D.error||'WebGL unavailable');const grid=document.getElementById('grid');
 const tile=(src,label)=>{const f=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src=src;cap.textContent=label;f.append(img,cap);grid.append(f);};
 for(const id of ['h1','h2','h3','t1','t2','t3','l1','l2','l3','w1','w2','w3','w4','w5','w6','w7','w8','w9'])for(let tier=0;tier<3;tier++)for(const [a,angle]of [0,.65,1.35].entries())tile(await MECHA3D.partImage(id,tier,{size:256,angle}),id+' / T'+tier+' / '+['FRONT','3/4','SIDE'][a]);
 for(let family=1;family<=3;family++)for(const angle of [0,.65,1.35])tile(await MECHA3D.mechaImage({head:'h'+family,torso:'t'+family,legs:'l'+family,weapon:'w'+family},{},{size:256,angle}),'FULL / FAMILY '+family);
 const el=document.createElement('div');el.style.cssText='position:fixed;width:480px;height:270px;left:-1000px;top:0';document.body.append(el);for(const map of ['acid','storm','lava']){const st=MECHA3D.stage('arena');st.mount(el);st.setArena(map);st.setMecha('p',{head:'h1',torso:'t1',legs:'l1',weapon:'w1'});st.setMecha('e',{head:'h3',torso:'t3',legs:'l3',weapon:'w3'});st.camera('battle',{duration:0});tile(st.snapshot(480,270),'ARENA / '+map);st.unmount();}el.remove();
 await Promise.all([...document.images].map(img=>img.decode()));if(MECHA3D.error)throw Error(MECHA3D.error);
 });}
 else{await page.evaluate(async()=>{
 // WP-D arena/effect review sheet: every arena × every effect mid-attack, hazards, title, studio.
 const main=document.createElement('main');main.id='sheet';main.innerHTML='<h1>MECHA / ARENAS + FX</h1><p>Per arena: battle base, 9 effects mid-attack, hazard. Plus title + studio.</p><div id="grid"></div>';for(const el of document.body.children)if(el.style)el.style.display='none';document.body.append(main);
 const style=document.createElement('style');style.textContent='html,body{margin:0!important;height:auto!important;overflow:visible!important;background:#090b18!important;color:#c8efff!important;font:12px monospace!important}#sheet{padding:20px}h1{font:24px monospace;letter-spacing:4px}#grid{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}figure{margin:0;background:#14162b}img{width:100%;display:block}figcaption{padding:5px;color:#94bbd3}';document.head.appendChild(style);
 MECHA3D.init({quality:'high'});if(!MECHA3D.supported)throw Error(MECHA3D.error||'WebGL unavailable');const grid=document.getElementById('grid');
 const tile=(src,label)=>{const f=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src=src;cap.textContent=label;f.append(img,cap);grid.append(f);};
 const step=(st,secs)=>{const n=Math.max(1,Math.round(secs/.05));for(let i=0;i<n;i++)st.update(.05,st.time+.05);};
 const FX=[['slash',{from:'p',to:'e',color:'#ff9c2e'}],['shot',{from:'p',to:'e',color:'#19f0ff'}],['shockwave',{from:'e',color:'#ffb347'}],['lightning',{from:[1.5,7,-3],to:'e',color:'#bfe9ff'}],['poison',{from:'e',color:'#b8ff28'}],['heal',{from:'p',color:'#5aff8a'}],['guard',{from:'p',color:'#19f0ff'}],['ko',{from:'e',color:'#ff5a2a'}],['levelup',{from:'p',color:'#d6ff4d'}]];
 const P={head:'h1',torso:'t1',legs:'l1',weapon:'w1'},E={head:'h3',torso:'t3',legs:'l3',weapon:'w3'};
 for(const map of ['acid','storm','lava']){const st=MECHA3D.stage('arena');st.setArena(map);st.setMecha('p',P);st.setMecha('e',E);st.camera('battle',{duration:0});step(st,.4);tile(st.snapshot(480,270),map.toUpperCase()+' / BASE');
  for(const [name,params]of FX){st.anim('p','melee');st.anim('e','hit');step(st,.34);st.fx(name,params);step(st,.09);tile(st.snapshot(480,270),map.toUpperCase()+' / '+name);step(st,1.4);st.anim('p','equip');st.anim('e','equip');step(st,.55);}
  st.hazard(map);step(st,.14);tile(st.snapshot(480,270),map.toUpperCase()+' / HAZARD');step(st,1.6);}
 const tt=MECHA3D.stage('title');tt.setMecha('solo',P);tt.camera('hero',{duration:0});step(tt,.5);tile(tt.snapshot(480,270),'TITLE');
 const sd=MECHA3D.stage('studio');sd.setMecha('solo',{head:'h2',torso:'t2',legs:'l2',weapon:'w8'});sd.camera('hero',{duration:0});step(sd,.5);tile(sd.snapshot(480,270),'STUDIO');
 await Promise.all([...document.images].map(img=>img.decode()));if(MECHA3D.error)throw Error(MECHA3D.error);
 });}
 await page.screenshot({path:out,fullPage:true});console.log(JSON.stringify({sheet:out,seconds:+((Date.now()-start)/1000).toFixed(2),angle,messages}));if(messages.length)process.exitCode=1;}finally{await browser.close();}
