// R2-C2 review tool: weapon-only contact sheet, in-hand pose sheet, and node-side budget audit.
// usage:
//   node tools/weapon-sheet.mjs /tmp/r2c2-sheet.png [--only w1,w5] [--tiers 0,1,2]
//   node tools/weapon-sheet.mjs /tmp/r2c2-poses.png --poses [--only w1,w5]
//   node tools/weapon-sheet.mjs --audit
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {launch,address,consoleChecks} from './shot.mjs';
import {dependencies} from './build-gl.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2),flag=n=>args.includes('--'+n),val=(n,d)=>{const i=args.indexOf('--'+n);return i<0?d:args[i+1];};
const only=(val('only','w1,w2,w3,w4,w5,w6,w7,w8,w9')).split(','),tiers=val('tiers','0,1,2').split(',').map(Number);
const family={w1:1,w2:2,w3:3,w4:2,w5:1,w6:3,w7:3,w8:2,w9:1}; // matching torso/legs/head set for pose shots
async function audit(){
 const req=dependencies(),esbuild=req('esbuild');
 const entry=path.join(os.tmpdir(),'r2c2-audit-entry.js');
 fs.writeFileSync(entry,`import {part} from '${path.join(root,'src/3d/rig.js')}';\nconst out={};for(const id of ${JSON.stringify(only)})for(const tier of [0,1,2]){const {result}=part(id,tier);let meshes=0,tris=0;result.traverse(o=>{if(o.isMesh){meshes++;const g=o.geometry,p=g.attributes.position;tris+=(g.index?g.index.count:p.count)/3;}});out[id+':T'+tier]={meshes,triangles:Math.round(tris)};}console.log(JSON.stringify(out,null,1));`);
 const {outputFiles}=await esbuild.build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',target:'es2020',nodePaths:[path.join(os.homedir(),'.cache/mecha-nfc-build','node_modules')]});
 const mod={exports:{}};new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,req);
}
if(flag('audit')){await audit();process.exit(0);}
const out=path.resolve(args[0]||'/tmp/r2c2-sheet.png'),html='/tmp/r2c2-sheet.html';
execFileSync(process.execPath,[path.join(root,'tools/build.js'),html],{stdio:'pipe'});
const start=Date.now(),{browser,page,angle}=await launch('1440x900'),messages=consoleChecks(page);
try{await page.goto(address(html),{waitUntil:'load'});
 await page.evaluate(async(only,tiers,poses,family)=>{
 const main=document.createElement('main');main.id='sheet';main.innerHTML='<h1>'+(poses?'WEAPONS IN HAND / POSES':'WEAPON STUDIES')+'</h1><div id="grid"></div>';
 for(const el of document.body.children)if(el.style)el.style.display='none';document.body.append(main);
 const style=document.createElement('style');style.textContent='html,body{margin:0!important;height:auto!important;overflow:visible!important;background:#090b18!important;color:#c8efff!important;font:12px monospace!important}#sheet{padding:20px}h1{font:22px monospace;letter-spacing:4px}#grid{display:grid;grid-template-columns:repeat('+(poses?4:tiers.length*2)+',1fr);gap:5px}figure{margin:0;background:#14162b}img{width:100%;display:block}figcaption{padding:4px;color:#94bbd3;font:11px monospace}';document.head.appendChild(style);
 MECHA3D.init({quality:'high'});if(!MECHA3D.supported)throw Error(MECHA3D.error||'WebGL unavailable');const grid=document.getElementById('grid');
 const tile=(src,label)=>{const f=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src=src;cap.textContent=label;f.append(img,cap);grid.append(f);};
 if(!poses){
  for(const id of only)for(const tier of tiers)for(const [a,angle]of [.95,2.45].entries())tile(await MECHA3D.partImage(id,tier,{size:300,angle}),id+' / T'+tier+' / '+['3-4','BACK'][a]);
 }else{
  const wtier=Number(window.__wtier||3);
  const el=document.createElement('div');el.style.cssText='position:fixed;width:520px;height:520px;left:-1200px;top:0';document.body.append(el);
  const st=MECHA3D.stage('arena');st.setArena('acid');st.mount(el);st.camera('portrait',{duration:0});
  const step=n=>{for(let i=0;i<n;i++)st.update(.05,st.time+.05);};
  for(const id of only){const f=family[id],build={head:'h'+f,torso:'t'+f,legs:'l'+f,weapon:id};
   st.setMecha('solo',build,{[id]:wtier},{spin:false});step(30);                       // let equip fx fade
   for(const pose of ['idle','meleeStrike','aim','cast']){MECHA3D.debug.setPose(pose,'solo');step(2);tile(st.snapshot(420,420),id+' / '+pose);}
  }
  st.unmount();el.remove();
 }
 await Promise.all([...document.images].map(img=>img.decode()));if(MECHA3D.error)throw Error(MECHA3D.error);
 },only,tiers,flag('poses'),family);
 await page.screenshot({path:out,fullPage:true});console.log(JSON.stringify({sheet:out,seconds:+((Date.now()-start)/1000).toFixed(2),angle,messages}));if(messages.length)process.exitCode=1;}finally{await browser.close();}
