// tools/anim-sheet.mjs <out.png> — filmstrip review of the 8 battle animations.
// Rows: idle, guard, melee, ranged, cast, hit, ko, victory. Columns: 8 evenly spaced
// phase frames. Two mechs per frame (player left, enemy right). Deterministic: rig
// animState.elapsed is set directly and the stage is stepped with dt=0, so frames are
// exact phase slices (no real-time drift).
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {launch,address,consoleChecks} from './shot.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.resolve(process.argv[2]||'/tmp/mecha-anims.png'),html='/tmp/mecha-anims.html';
execFileSync(process.execPath,[path.join(root,'tools/build.js'),html],{stdio:'pipe'});
const start=Date.now(),{browser,page,angle}=await launch('1600x900'),messages=consoleChecks(page);
try{await page.goto(address(html),{waitUntil:'load'});
 await page.evaluate(async()=>{
 const main=document.createElement('main');main.id='sheet';main.innerHTML='<h1>MECHA / ANIM FILMSTRIP</h1><p>Rows: 8 animations · Columns: 8 phase frames · P left vs E right</p><div id="grid"></div>';for(const el of document.body.children)if(el.style)el.style.display='none';document.body.append(main);
 const style=document.createElement('style');style.textContent='html,body{margin:0!important;height:auto!important;overflow:visible!important;background:#090b18!important;color:#c8efff!important;font:12px monospace!important}#sheet{padding:20px}h1{font:24px monospace;letter-spacing:4px}#grid{display:grid;grid-template-columns:repeat(8,460px);gap:4px;width:max-content}figure{margin:0;background:#101322}img{width:100%;display:block}figcaption{padding:3px;color:#94bbd3;font-size:10px}';document.head.appendChild(style);
 MECHA3D.init({quality:'mid'});if(!MECHA3D.supported)throw Error(MECHA3D.error||'WebGL unavailable');
 const holder=document.createElement('div');holder.style.cssText='position:fixed;width:560px;height:340px;left:-2000px;top:0';document.body.append(holder);
 const st=MECHA3D.stage('arena');st.mount(holder);st.setArena('acid');
 st.setMecha('p',{head:'h1',torso:'t1',legs:'l1',weapon:'w1'});
 st.setMecha('e',{head:'h3',torso:'t3',legs:'l3',weapon:'w4'});
 st.camera('battle',{duration:0});
 const grid=document.getElementById('grid');
 const durations={guard:.5,melee:.75,ranged:.6,cast:.9,hit:.4,ko:.85,victory:.7};
 const anims=['idle','guard','melee','ranged','cast','hit','ko','victory'];
 for(const name of anims){
  for(let i=0;i<8;i++){
   const u=i/7,t=4+i*.13;
   for(const side of ['p','e']){const rig=st.rigs.get(side);
    if(name==='idle'){rig.animState=null;rig.pose='idle';}
    else rig.animState={name,elapsed:Math.max(0,u-.015)* (durations[name]||.5),duration:durations[name]||.5,resolve(){},onHit:null,hit:true};
    rig.update(0,t);}
   st.update(0,40+t);
   const img=document.createElement('img');img.src=st.snapshot(560,340);
   const f=document.createElement('figure'),cap=document.createElement('figcaption');cap.textContent=name+' · '+(name==='idle'?'t'+i:'u'+u.toFixed(2));f.append(img,cap);grid.append(f);
  }
  // restore both rigs to neutral between rows
  for(const side of ['p','e']){const rig=st.rigs.get(side);rig.animState=null;rig.pose='idle';rig.update(0,0);}
 }
 await Promise.all([...document.images].map(img=>img.decode()));if(MECHA3D.error)throw Error(MECHA3D.error);
 });
 await page.screenshot({path:out,fullPage:true});console.log(JSON.stringify({sheet:out,seconds:+((Date.now()-start)/1000).toFixed(2),angle,messages}));if(messages.length)process.exitCode=1;}finally{await browser.close();}
