// Proportion audit + hero renders on the real renderer.
//   node tools/proportions.mjs <built.html> <outPrefix> [--sets thermal,electric,chem,venom] [--size 900] [--cam hero|front|side|q34]
// Writes <outPrefix>-hero-<set>-900.png / -300.png (hero camera, studio) and prints one JSON line per set with
// head/H, shoulder/H, legs/H, ... measured from the live rig vertices (rest pose).
// Helm top/bottom are given per head id (head-local, unscaled) because horns/antennas are dynamic and crests excluded.
import {execFileSync} from 'node:child_process';
import {launch,parseArgs,address,delay} from './shot.mjs';
const a=parseArgs(process.argv.slice(2));const [input,prefix]=a._;
if(!input||!prefix){console.error('usage: node tools/proportions.mjs <html> <outPrefix> [--sets a,b] [--size 900]');process.exit(1);}
const SETS={thermal:{head:'h1',torso:'t1',legs:'l1',weapon:'w1'},electric:{head:'h2',torso:'t2',legs:'l2',weapon:'w2'},chem:{head:'h3',torso:'t3',legs:'l3',weapon:'w3'}};
SETS.venom=SETS.chem;
const names=(a.sets||'thermal,electric,chem').split(',');const size=+(a.size||900);const cam=a.cam||'hero';
const {browser,page}=await launch(a.mix||a.busts?'1440x1130':size+'x'+size);const errs=[];page.on('pageerror',e=>errs.push(String(e)));
await page.goto(address(input),{waitUntil:'load'});await delay(1500);
await page.evaluate(()=>{const el=document.createElement('div');el.style.cssText='position:fixed;inset:0;z-index:9999';document.body.append(el);MECHA3D.init({quality:'high'});window.__s=MECHA3D.stage('studio');window.__s.mount(el);});
const rows=[];
if(a.mix||a.busts){ // nine mixed builds (every head x torso pairing, legs rotated), 3/4 view: --mix <out.png>; --busts <out.png> = same builds, upper-body close-ups (neck fit)
 const out=a.mix||a.busts,busts=!!a.busts;
 await page.evaluate(async(busts)=>{const H=['h1','h2','h3'],T=['t1','t2','t3'],L=['l1','l2','l3'],MIX=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)MIX.push([H[(i+j)%3],T[j],L[(i+2*j+i)%3],['w1','w2','w3'][(i+j)%3]]);
  const g=document.createElement('div');g.style.cssText='position:fixed;inset:0;z-index:99999;background:#090b18;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:6px;color:#c8efff;font:14px monospace';document.body.append(g);
  const s=window.__s;
  for(const m of MIX){const b={head:m[0],torso:m[1],legs:m[2],weapon:m[3]};const f=document.createElement('figure');f.style.margin=0;const i=new Image();
   if(busts){const u=await MECHA3D.mechaImage(b,{},{size:1024,angle:.45});i.src=u;i.style.cssText='display:none';const d=document.createElement('div');d.style.cssText=`height:330px;background:#101127 url(${u}) no-repeat;background-size:210% auto;background-position:50% 7%`;f.append(d);}
   else{i.style.cssText='width:100%;height:330px;object-fit:contain;background:#101127';i.src=await MECHA3D.mechaImage(b,{},{size:512,angle:.62});}
   const c=document.createElement('figcaption');c.textContent=m.join(' + ');f.append(i,c);g.append(f);}
  await Promise.all([...g.querySelectorAll('img')].map(i=>i.decode()));},busts);
 await delay(500);await page.screenshot({path:out});console.log(JSON.stringify({mix:out}));await browser.close();process.exit(0);}
for(const name of names){
 const b=SETS[name];
 await page.evaluate((b,cam)=>{const s=window.__s;s.setMecha('solo',b,{});const P={front:[0,1.9,9],side:[9,1.9,0],q34:[5.2,2.3,7.2]};if(P[cam]){s.presetPos=(n,out)=>out.set(...P[cam]);s.presetTarget=(n,out)=>out.set(0,1.8,0);}s.camera('hero',{duration:0});},b,cam);
 await delay(2600);
 const m=await page.evaluate(()=>{
  const s=window.__s,rig=s.rigs.get('solo');rig.update(0,0);
  // helm body (head-local, unscaled): [bottom, top]
  const id=rig.build.head,hb=rig.sockets.headSeat,ht=rig.sockets.headTop,hs=1; // sockets.js values are post-scale
  const J={};for(const n of Object.keys(rig.joints)){const v=rig.joints[n].getWorldPosition(new rig.joints[n].position.constructor());J[n]=[v.x,v.y,v.z];}
  const B={};const mk=()=>({x0:1e9,x1:-1e9,y0:1e9,y1:-1e9,z0:1e9,z1:-1e9,n:0});
  const P=[0,0,0,1];const all=[];
  for(const o of rig.object.children){if(!o.isMesh||!o.geometry.attributes.rigIndex)continue;const pos=o.geometry.attributes.position,ri=o.geometry.attributes.rigIndex;
   for(let i=0;i<pos.count;i++){const k=ri.getX(i),e=rig.transforms[k].elements,x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const X=e[0]*x+e[4]*y+e[8]*z+e[12],Y=e[1]*x+e[5]*y+e[9]*z+e[13],Z=e[2]*x+e[6]*y+e[10]*z+e[14];
    const nm=rig.bones[k].name;const bb=B[nm]||(B[nm]=mk());bb.x0=Math.min(bb.x0,X);bb.x1=Math.max(bb.x1,X);bb.y0=Math.min(bb.y0,Y);bb.y1=Math.max(bb.y1,Y);bb.z0=Math.min(bb.z0,Z);bb.z1=Math.max(bb.z1,Z);bb.n++;all.push([nm,X,Y,Z]);}}
  const slice=(names,y0,y1)=>{let lo=1e9,hi=-1e9;for(const [n,X,Y] of all)if(names.includes(n)&&Y>=y0&&Y<=y1){lo=Math.min(lo,X);hi=Math.max(hi,X);}return hi-lo;};
  const headY=J.head[1],H=headY+ht*hs,hipY=J.hipL[1],shY=J.shoulderL[1];
  const sh=[B.shoulderL,B.shoulderR].filter(Boolean);const span=Math.max(...sh.map(b=>b.x1))-Math.min(...sh.map(b=>b.x0));
  const chestW=slice(['chest'],hipY+.45,shY-.05),waistW=slice(['chest','waist','hips'],hipY+.12,hipY+.34);
  const foot=[B.ankleL,B.ankleR].filter(Boolean);const footLen=Math.max(...foot.map(b=>b.z1-b.z0));
  let arm=0;const sp=J.shoulderL;for(const [n,X,Y,Z] of all)if(n==='handL'||n==='wristL'||n==='elbowL'){arm=Math.max(arm,Math.hypot(X-sp[0],Y-sp[1],Z-sp[2]));}
  const collarTop=B.chest?B.chest.y1:0,chin=headY+hb*hs;
  const f=v=>+v.toFixed(3);
  return {id:[rig.build.head,rig.build.torso,rig.build.legs].join('/'),H:f(H),head_H:f((ht-hb)*hs/H),shoulder_H:f(span/H),legs_H:f(hipY/H),chest_H:f((shY-hipY)/H),waist_shoulder:f(waistW/span),chestW_shoulder:f(chestW/span),foot_H:f(footLen/H),arm_H:f(arm/H),neckGap:f(chin-collarTop),headTopAbs:f(H),crestTop:f(B.head?B.head.y1:0),pelvisW:f(B.hips?B.hips.x1-B.hips.x0:0),legW:f(B.hipL?B.hipL.x1-B.hipL.x0:0)};
 });
 rows.push({set:name,...m});
 const base=`${prefix}-${cam==='hero'?'hero':cam}-${name}`;await page.screenshot({path:base+'-'+size+'.png'});
 try{execFileSync('sips',['-Z','300',base+'-'+size+'.png','--out',base+'-300.png'],{stdio:'pipe'});}catch{}
}
for(const r of rows)console.log(JSON.stringify(r));
if(errs.length)console.log(JSON.stringify({errs:errs.slice(0,3)}));
await browser.close();
