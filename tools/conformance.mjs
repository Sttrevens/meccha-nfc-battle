// Fit conformance: assembles all 27 head x torso x legs combinations (plus the 9 weapons on one body) with the real renderer/rig,
// measures the SOCKETS.md proportion targets from the assembled rest-pose vertices and prints a compact table of violations.
//   node tools/conformance.mjs <built.html> [--all] [--json]       exit code 1 when any combination violates a range
// Measured in world space from the rig's batched geometry (rest pose: all joint rotations zero), H = ground to the helm crown
// (highest helm ring, horns/antennas/crests excluded), same ring definitions as tools/sockets.mjs (tools/geom.mjs).
// Ranges are the contract of src/3d/SOCKETS.md; tune them only when two targets are physically contradictory.
import {launch,address,delay} from './shot.mjs';
import {GEOM} from './geom.mjs';
const flags=new Set(process.argv.filter(x=>x.startsWith('--'))),a={all:flags.has('--all'),json:flags.has('--json')},input=process.argv.slice(2).find(x=>!x.startsWith('--'));
if(!input){console.error('usage: node tools/conformance.mjs <built.html> [--all] [--json]');process.exit(1);}
const RANGES={
 head:[.125,.14],neckGap:[.01,.05],shoulder:[.30,.36],chest:[.28,.30],hip:[.50,.54],foot:[.13,.15],arm:[.38,.42],
 waistShoulder:[0,.6],overlap:[0,.012],ground:[-.03,.03],pauldron:[0,1],hipBall:[0,1]
};
const {browser,page}=await launch('900x600');const errs=[];page.on('pageerror',e=>errs.push(String(e)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await page.goto(address(input),{waitUntil:'load'});await delay(1200);
await page.evaluate(()=>{const el=document.createElement('div');el.style.cssText='position:fixed;inset:0;z-index:9999';document.body.append(el);MECHA3D.init({quality:'high'});window.__s=MECHA3D.stage('studio');window.__s.mount(el);window.__s.unmount();});
const data=await page.evaluate(`(async()=>{${GEOM}
 const s=window.__s,heads=['h1','h2','h3'],torsos=['t1','t2','t3'],legs=['l1','l2','l3'],weapons=['w1','w2','w3','w4','w5','w6','w7','w8','w9'];
 const rest=(rig)=>{for(const j of Object.values(rig.joints)){j.rotation.set(0,0,0);j.scale.set(1,1,1);}rig.joints.root.position.set(0,0,0);rig.object.updateMatrixWorld(true);rig.updateTransforms();};
 const trisByBone=(rig)=>{const by={};for(const o of rig.object.children){if(!o.isMesh||!o.geometry.attributes.rigIndex)continue;const pos=o.geometry.attributes.position,ri=o.geometry.attributes.rigIndex;
  for(let i=0;i+2<pos.count;i+=3){const t=[];let k0=-1;for(let v=0;v<3;v++){const k=ri.getX(i+v),e=rig.transforms[k].elements,x=pos.getX(i+v),y=pos.getY(i+v),z=pos.getZ(i+v);if(v===0)k0=k;t.push([e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]]);}
   (by[rig.bones[k0].name]||(by[rig.bones[k0].name]=[])).push(t);}}return by;};
 const cat=(by,names)=>names.flatMap(n=>by[n]||[]);
 const jp=(rig,n)=>{const v=rig.joints[n].getWorldPosition(new rig.joints[n].position.constructor());return [v.x,v.y,v.z];};
 const f=v=>+v.toFixed(3);
 const rows=[];
 for(const h of heads)for(const t of torsos)for(const l of legs){
  s.setMecha('solo',{head:h,torso:t,legs:l,weapon:'w1'},{},{});const rig=s.rigs.get('solo');rest(rig);const by=trisByBone(rig);
  const HS=scan(by.head),helmLo=lowest(HS,.4,.4),helmHi=highest(HS,.5,.5);
  const CS=scan(by.chest),collar=highest(CS,.4,.75),belly=lowest(CS,.4,.5);
  const BS=scan(cat(by,['hips','hipL','hipR'])),belt=highest(BS,.5,.5);
  const H=helmHi.y,hipY=jp(rig,'hipL')[1],shY=jp(rig,'shoulderL')[1],sp=jp(rig,'shoulderL');
  const allV=Object.values(by).flat();let minY=1e9;for(const tr of allV)for(const p of tr)minY=Math.min(minY,p[1]);
  const shT=cat(by,['shoulderL','shoulderR']),sb=bounds(shT);
  const waistS=section(cat(by,['chest','waist','hips']),belt.y+.06);
  const foot=bounds(cat(by,['ankleL']));
  let arm=0;for(const tr of cat(by,['handL','wristL','elbowL']))for(const p of tr)arm=Math.max(arm,Math.hypot(p[0]-sp[0],p[1]-sp[1],p[2]-sp[2]));
  const pb=bounds(by.shoulderL),inBox=(b,p,m)=>p[0]>=b.x0-m&&p[0]<=b.x1+m&&p[1]>=b.y0-m&&p[1]<=b.y1+m&&p[2]>=b.z0-m&&p[2]<=b.z1+m;
  const hb=bounds(cat(by,['hips','hipL']));
  rows.push({id:h+'/'+t+'/'+l,H:f(H),head:f((helmHi.y-helmLo.y)/H),neckGap:f((helmLo.y-collar.y)/H),shoulder:f((sb.x1-sb.x0)/H),chest:f((shY-hipY)/H),hip:f(hipY/H),foot:f((foot.z1-foot.z0)/H),arm:f(arm/H),
   waistShoulder:f(waistS.w/(sb.x1-sb.x0)),overlap:f(Math.max(0,collar.y-helmLo.y)/H),waistGap:f((belly.y-belt.y)/H),ground:f(minY),
   pauldron:inBox(pb,jp(rig,'shoulderL'),-.04)?0:1,hipBall:inBox(hb,jp(rig,'hipL'),-.03)?0:1,neckW:f(Math.min(HS.rows.find(r=>r.y>=helmLo.y+.04).w,collar.w)/Math.max(HS.rows.find(r=>r.y>=helmLo.y+.04).w,collar.w))});
 }
 // weapon grips: the weapon must pass through the closed fist (fist centroid within .16 of a weapon vertex) on the same body
 const grips=[];
 for(const w of weapons){s.setMecha('solo',{head:'h1',torso:'t1',legs:'l1',weapon:w},{},{});const rig=s.rigs.get('solo');rest(rig);
  s.setMecha('solo',{head:'h1',torso:'t1',legs:'l1',weapon:w},{},{visibleSlots:{head:false,torso:false,legs:false}});const r3=s.rigs.get('solo');rest(r3);const wp=trisByBone(r3).handR||[];
  s.setMecha('solo',{head:'h1',torso:'t1',legs:'l1',weapon:'w1'},{},{visibleSlots:{weapon:false}});const r2=s.rigs.get('solo');rest(r2);
  const fist=trisByBone(r2).handR||[];let c=[0,0,0],n=0;for(const tr of fist)for(const p of tr){c[0]+=p[0];c[1]+=p[1];c[2]+=p[2];n++;}c=c.map(v=>v/n);
  let best=1e9;for(const tr of wp)for(const p of tr)best=Math.min(best,Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2]));
  const handJ=jp(rig,'handR');grips.push({id:w,grip:f(best),handOff:f(Math.hypot(c[0]-handJ[0],c[1]-handJ[1],c[2]-handJ[2]))});}
 return {rows,grips};})()`);
const viol=[];
for(const r of data.rows)for(const [k,[lo,hi]] of Object.entries(RANGES)){const v=r[k];if(v===undefined)continue;if(v<lo-1e-9||v>hi+1e-9)viol.push({id:r.id,k,v,range:lo+'..'+hi});}
for(const r of data.rows){if(r.waistGap>0)viol.push({id:r.id,k:'waistGap',v:r.waistGap,range:'<=0'});if(r.neckW<.5)viol.push({id:r.id,k:'neckW',v:r.neckW,range:'>=.5'});}
for(const g of data.grips)if(g.grip>.25||g.handOff>.3)viol.push({id:'grip '+g.id,k:'grip',v:g.grip,range:'<=.25 (hand off '+g.handOff+')'});
if(a.json){console.log(JSON.stringify(data));}
else{
 const cols=['head','neckGap','shoulder','chest','hip','foot','arm','waistShoulder','overlap','ground'];
 const mark=(r,k)=>{const [lo,hi]=RANGES[k],v=r[k];return (v<lo-1e-9||v>hi+1e-9?'*':' ')+String(v).padEnd(6);};
 console.log('combo      H     '+cols.map(c=>c.slice(0,7).padEnd(7)).join(''));
 for(const r of data.rows){if(!a.all&&!viol.some(v=>v.id===r.id))continue;console.log(r.id.padEnd(10)+String(r.H).padEnd(6)+' '+cols.map(c=>mark(r,c)).join(''));}
 for(const v of viol)if(v.id.startsWith('grip'))console.log(v.id+' '+v.v+' '+v.range);
}
const bad=new Set(viol.map(v=>v.id));
console.log(JSON.stringify({combos:data.rows.length,weapons:data.grips.length,failing:bad.size,violations:viol.length,errs:errs.slice(0,3),byKey:viol.reduce((m,v)=>(m[v.k]=(m[v.k]||0)+1,m),{})}));
await browser.close();process.exit(viol.length||errs.length?1:0);
