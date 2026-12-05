// Fixed-phase comic FX review: node tools/fx-sheet.mjs <built.html> <out.png> [--only slash,guard] [--quality high|low]
// Rows: all 11 routine effects. Columns: thermal/electric/chem x onset/body/tail. Last row: three hazards.
// Keeps the game DOM intact, stops real-time stage rendering and steps the pooled effects explicitly.
import path from 'node:path';
import fs from 'node:fs';
import {launch,address,parseArgs,consoleChecks} from './shot.mjs';
const a=parseArgs(process.argv.slice(2)),[input,outArg]=a._;
if(!input||!outArg)throw Error('usage: node tools/fx-sheet.mjs <built.html> <out.png> [--only slash,guard] [--quality high|low]');
const out=path.resolve(outArg),{browser,page,angle}=await launch('1600x900'),messages=consoleChecks(page);
try{
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.goto(address(input),{waitUntil:'load'});
 const audit=await page.evaluate(async({only,quality})=>{
  for(const el of document.body.children)if(el.style)el.style.display='none';
  const main=document.createElement('main');main.id='fx-sheet';main.innerHTML='<h1>MECHA / COMIC FX</h1><p>Thermal orange / electric cyan / chemical green · onset 12% / body 42% / tail 80% · shared ink, hard bands, purple halftone shadows</p><div id="fx-grid"></div>';document.body.append(main);
  const style=document.createElement('style');style.textContent='html,body{margin:0!important;height:auto!important;overflow:visible!important;background:#0b0a18!important;color:#e4dded!important;font:13px monospace!important;display:block!important;width:max-content!important}#fx-sheet{padding:18px;width:max-content}h1{font:26px monospace;letter-spacing:3px}p{margin-bottom:16px}#fx-grid{display:grid;grid-template-columns:repeat(9,360px);gap:5px;width:max-content}figure{margin:0;background:#20182d}img{width:360px;height:220px;display:block}figcaption{padding:5px;color:#d8d0e9;font-size:11px}';document.head.append(style);
  MECHA3D.init({quality});if(!MECHA3D.supported)throw Error(MECHA3D.error||'WebGL unavailable');
  const holder=document.createElement('div');holder.style.cssText='position:fixed;left:-2000px;top:0;width:720px;height:440px';document.body.append(holder);
  const st=MECHA3D.stage('arena');st.mount(holder);st.setArena('acid');
  st.setMecha('p',{head:'h3',torso:'t3',legs:'l3',weapon:'w4'});st.setMecha('e',{head:'h1',torso:'t1',legs:'l1',weapon:'w1'});st.camera('battle',{duration:0});st.update(.2,0);st.unmount();st.imageTime=2;
  const grid=document.getElementById('fx-grid'),report=[];
  const tile=(src,label)=>{if(!src)throw Error('Empty frame: '+label);const f=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src=src;cap.textContent=label;f.append(img,cap);grid.append(f);};
  const names=only?only.split(','):['slash','shot','lightning','shockwave','poison','heal','guard','levelup','trail','aura','impact'];
  const life={slash:.3,shot:.32,lightning:.3,shockwave:.45,poison:.75,heal:.85,guard:.75,levelup:.95,trail:.5,aura:.62,impact:.26};
  for(const name of names)for(const element of ['thermal','electric','chem'])for(const phase of name==='lightning'?[.08,.35,.8]:[.12,.42,.8]){
   st.fxPool.reset();let params={from:'e',element};if(name==='slash'||name==='shot')params={from:'p',to:'e',element};if(name==='lightning')params={from:'sky',to:'e',element};if(name==='impact')params.power=.55;
   st.fx(name,params);st.fxPool.update(life[name]*phase);tile(st.snapshot(720,440),name+' / '+element+' / '+Math.round(phase*100)+'%');
   const active=st.fxPool.pool.filter(e=>e.group.visible).length,drawCalls=st.host.renderer.info.render.calls;
   if(active!==1)throw Error('Expected one active effect: '+name+' got '+active);
   report.push({name,element,phase,drawCalls});st.fxPool.update(life[name]+.05);
   if(st.fxPool.pool.some(e=>e.group.visible)||st.scene.userData.inkProxy)throw Error('Effect did not retire: '+name);
  }
  if(!only)for(const arena of ['acid','storm','lava'])for(const phase of [.05,.2,.55]){
   st.fxPool.reset();st.setArena(arena);st.hazard(arena);st.update(phase,phase);tile(st.snapshot(720,440),arena+' / HAZARD / '+Math.round(phase*1000)+' ms');st.update(2,2);
  }
  await Promise.all([...main.querySelectorAll('img')].map(img=>img.decode()));if(MECHA3D.error)throw Error(MECHA3D.error);
  return {frames:main.querySelectorAll('img').length,effects:names,retirement:'passed',drawCallsMax:Math.max(...report.map(r=>r.drawCalls)),quality};
 },{only:a.only||'',quality:a.quality||'high'});
 if(a.frames){const dir=out.replace(/\.png$/,'')+'-frames';fs.mkdirSync(dir,{recursive:true});const frames=await page.evaluate(()=>[...document.querySelectorAll('#fx-grid figure')].map(f=>({src:f.querySelector('img').src,label:f.querySelector('figcaption').textContent})));for(let i=0;i<frames.length;i++)fs.writeFileSync(path.join(dir,String(i).padStart(3,'0')+'-'+frames[i].label.replace(/[^a-z0-9]+/gi,'-')+'.png'),Buffer.from(frames[i].src.split(',')[1],'base64'));audit.frameDir=dir;}
 await page.screenshot({path:out,fullPage:true});console.log(JSON.stringify({sheet:out,angle,...audit,messages}));if(messages.length)process.exitCode=1;
}finally{await browser.close();}
