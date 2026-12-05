import * as THREE from 'three';
import {Rig,dispose} from './rig.js';
import {buildEnv} from './scenes.js';
import {FxPool} from './fx.js';
import {palettes,elementFor} from './palette.js';
import {rimBoost,clock,pxScale} from './toon.js';
// Cached reduced-motion query (device/C8): camera sway and per-attack push-in must not run under Reduce Motion.
let _mql=null;
export function reducedMotion(){if(typeof matchMedia!=='function')return false;if(!_mql)_mql=matchMedia('(prefers-reduced-motion: reduce)');return !!_mql.matches;}
// Soft radial pool texture for the element-coloured light pools under arena mechs.
let _poolTex=null;
export function poolTexture(){if(_poolTex)return _poolTex;const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,4,64,64,62);r.addColorStop(0,'rgba(255,255,255,.9)');r.addColorStop(.45,'rgba(255,255,255,.34)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128);_poolTex=new THREE.CanvasTexture(c);return _poolTex;}
// Lit landing pad under each arena mech: bright ring + tick marks over a soft glow disc, with a
// darker contact patch in the middle so the feet read planted. Tinted per side through the material colour.
let _padTex=null;
export function padTexture(){if(_padTex)return _padTex;const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');const r=g.createRadialGradient(128,128,10,128,128,126);r.addColorStop(0,'rgba(255,255,255,.34)');r.addColorStop(.55,'rgba(255,255,255,.16)');r.addColorStop(.8,'rgba(255,255,255,.05)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,256,256);g.strokeStyle='rgba(255,255,255,.95)';g.lineWidth=7;g.beginPath();g.arc(128,128,100,0,Math.PI*2);g.stroke();g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=3;g.beginPath();g.arc(128,128,78,0,Math.PI*2);g.stroke();g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=6;for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;g.beginPath();g.moveTo(128+Math.cos(a)*86,128+Math.sin(a)*86);g.lineTo(128+Math.cos(a)*100,128+Math.sin(a)*100);g.stroke();}_padTex=new THREE.CanvasTexture(c);return _padTex;}
// Camera presets: [x,y,z] + look target. Arena battle/duel/ko are reframed every frame from the
// DOM safe area (setSafeArea) so mechs fit the free band between HUD and action bar at any aspect.
const presets={hero:[5.1,3.55,7.4],hangar:[4.1,2.35,5.7],portrait:[3.9,3.1,7.3],victory:[3.5,2.3,6.1],battle:[0,3.2,11.9],duel:[0,2.9,10.2],ko:[0,4.2,15.2],duo:[0,3.45,14]};
const targets={hero:[0,1.85,0],hangar:[0,1.86,0],portrait:[0,1.88,0],victory:[0,1.65,0],battle:[0,2,0],duel:[0,1.9,0],ko:[0,1.5,0],duo:[0,1.86,0]};
// Rim tint per arena side (N01): player picks up a cyan edge, enemy a magenta one, so same-element
// matchups still read as two different fighters. Applied to per-rig material clones in setMecha.
const SIDE_RIM={p:[0,.5,.62],e:[.62,.05,.45],p2:[0,.5,.62],e2:[.62,.05,.45]};
const BATTLE_FOV=31;      // tight tele lens for the arena duel (studio/title keep 36)
const BATTLE_CAM_Y=1.15;  // low camera: heroic upward read of the mechs
const BATTLE_YAW=-6*Math.PI/180; // 3/4 over-the-shoulder bias toward the player side
const RAD=Math.PI/180;
const smooth=f=>f*f*(3-2*f);
const whip=f=>f<.5?8*f*f*f*f:1-Math.pow(-2*f+2,4)/2;
// Clip impact times (seconds at speed 1) mirrored from rig.js durations/hit thresholds, so shots land the whip exactly on the strike.
export const CLIP_HIT={melee:.75*.49,ranged:.6*.48,cast:.9*.65};
const FACING=.5; // arena mechs turn this much toward camera off the pure +/-X axis (3/4 fighting-game read)
// 2v2 formation: the partner stands a rank behind the front fighter and a step wider, so four mechs read as a
// squad in one wide shot. 1v1 never uses these (p/e keep z=0 and the plain duel lane).
const DUO_Z=1.25, DUO_OUT=1.35;

// ---------------------------------------------------------------------------------------------
// Camera director. A shot is a list of keyframes {t (s), w (blend with the duel frame), fa (focus along attacker->target),
// fy (focus height), d (distance multiple of the duel distance), yaw (deg, + = camera toward the target's side as seen from
// the attacker), h (camera height relative to focus), fov (multiple of the base lens), roll (deg), e ('w' = whip ease)}.
// Every shot starts and ends at w=0, so the camera always resolves back to the duel frame.
// ---------------------------------------------------------------------------------------------
const CINE_K=1.2;     // the duel frame is now ~20 percent closer (bigger mechs); shot distances keep their old absolute reach
const KD={w:1,fa:.5,fy:1.9,d:1,yaw:0,h:0,fov:1,roll:0};
const K=(t,o,e)=>Object.assign({},KD,{t,e},o);
const DUEL={w:0,fa:.5,fy:1.9,d:1,yaw:-6,h:0,fov:1,roll:0};
const lerpf=(x,y,f)=>x+(y-x)*f;
function strikeKeys(H,pre,close,ult){ // attacker push-in (or pre-roll close-up) -> whip to target on the strike -> settle -> return
 const k=[K(0,DUEL)],hold=ult?.62:.2,back=ult?.7:.46;
 if(pre>0){k.push(K(Math.min(.2,pre*.45),ult?{fa:0,fy:2.4,d:.46,yaw:14,h:-1.1,fov:.8,roll:-5}:{fa:0,fy:2.4,d:.44,yaw:20,h:-.55,fov:.86,roll:-3}));k.push(K(pre,ult?{fa:0,fy:3.0,d:.38,yaw:8,h:-1.3,fov:.74,roll:-3}:{fa:0,fy:2.45,d:.4,yaw:16,h:-.5,fov:.82,roll:-2}));}
 else k.push(K(Math.max(.1,H*.55),{fa:.1,fy:2.15,d:close,yaw:26,h:-.45,fov:.92,roll:-2}));
 const tw=pre+Math.max(.14,H-.02);
 k.push(K(tw,{fa:.9,fy:1.95,d:close*1.04,yaw:-24,h:-.4,fov:.95,roll:3},'w'));
 k.push(K(tw+hold,{fa:.92,fy:1.85,d:close*.88,yaw:-19,h:-.3,fov:.9,roll:1}));
 k.push(K(tw+hold+back,DUEL));return k;}
function rangedKeys(H,pre,ult){ // over-the-shoulder behind the attacker, then track the projectile onto the target
 const k=[K(0,DUEL)];
 if(pre>0){k.push(K(Math.min(.2,pre*.45),{fa:0,fy:ult?2.4:2.4,d:ult?.46:.44,yaw:ult?14:20,h:ult?-1.2:-.55,fov:ult?.8:.86,roll:-4}));k.push(K(pre,{fa:0,fy:ult?3.0:2.5,d:ult?.38:.4,yaw:ult?8:14,h:ult?-1.25:-.5,fov:ult?.74:.82,roll:-2}));}
 const t0=pre+Math.max(.1,H*.5);
 k.push(K(t0,{fa:0,fy:2.25,d:.6,yaw:-32,h:-.35,fov:.92,roll:2}));
 const tf=pre+H;k.push(K(tf,{fa:.08,fy:2.25,d:.62,yaw:-30,h:-.35,fov:.92,roll:2}));
 k.push(K(tf+.3,{fa:.86,fy:1.95,d:.64,yaw:-10,h:-.3,fov:.9,roll:0}));
 k.push(K(tf+.3+(ult?.6:.2),{fa:.9,fy:1.9,d:.55,yaw:16,h:-.3,fov:.9,roll:-1}));
 k.push(K(tf+.3+(ult?.6:.2)+(ult?.7:.45),DUEL));return k;}
const SHOTS={
 intro:()=>[K(0,{w:1,fa:.5,fy:1.55,d:1.5,yaw:-52,h:-1,fov:1.12,roll:5}),K(.6,{w:1,fa:.5,fy:1.8,d:1.2,yaw:-24,h:-.6,fov:1.06,roll:1.5}),K(1.25,DUEL)],
 melee:o=>strikeKeys(CLIP_HIT.melee,o.pre||0,o.ult?.52:.6,o.ult),
 cast:o=>strikeKeys(CLIP_HIT.cast,o.pre||0,o.ult?.52:.6,o.ult),
 ranged:o=>rangedKeys(CLIP_HIT.ranged,o.pre||0,o.ult),
 guard:()=>[K(0,DUEL),K(.16,{fa:0,fy:2,d:.68,yaw:20,h:-.35,fov:.94,roll:1}),K(.6,{fa:0,fy:2,d:.64,yaw:18,h:-.3,fov:.93,roll:0}),K(1,DUEL)],
 // KO: a one-beat punch-in on the reactor for the ignition, then wide enough to read the flying pieces (they reach about 5 units out), then home
 ko:()=>[K(0,DUEL),K(.12,{fa:0,fy:1.9,d:.8,yaw:12,h:-.3,fov:.92,roll:-3},'w'),K(.8,{fa:0,fy:2.2,d:1.06,yaw:20,h:-.12,fov:.96,roll:-1}),K(1.9,{fa:.06,fy:2,d:1.04,yaw:14,h:-.1,fov:.98,roll:0}),K(2.8,DUEL)]
};
export class Stage{
 constructor(kind,host){this.kind=kind;this.host=host;this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#09091d');this.scene.fog=new THREE.FogExp2('#101029',.025);this.baseFov=kind==='arena'?BATTLE_FOV:36;this.view=new THREE.PerspectiveCamera(this.baseFov,1,.1,140);this.slow=null;this.cine=null;this.rollJit=0;this.fovMul=1;this.camRoll=0;this._lastW=0;this.punchFx={aber:0,vig:0,vcol:new THREE.Color('#ffffff'),mode:0,frames:0};this._P=new THREE.Vector3();this._T=new THREE.Vector3();this._cpv=new THREE.Vector3();this._ctv=new THREE.Vector3();this._v3=new THREE.Vector3();this._duo=null;this.rigs=new Map();this.el=null;this.time=0;this.simTime=0;this.cameraTween=null;this.arena='acid';this.shakeAmt=0;this.freeze=0;this.kickAmt=0;this.orbit=null;this.safeArea=null;this.laneX=1.75;this.camName=kind==='arena'?'battle':kind==='title'?'hero':'hero';this.camBase=new THREE.Vector3(...presets[this.camName]);this.target=new THREE.Vector3(...targets[this.camName]);this._sway=new THREE.Vector3();this._v1=new THREE.Vector3();this._v2=new THREE.Vector3();this._q=new THREE.Quaternion();this._frame=null;this.view.position.copy(this.camBase);this.view.lookAt(this.target);this.env=buildEnv(this);this.fxPool=new FxPool(this);}
 // Composition model: mech band between HUD (top) and action bar/log (bottom), feet on the band floor.
 // Low tele-lens duel frame: the camera sits low (BATTLE_CAM_Y) and tilts up; dist is solved by bisection so the
 // mech's projected height equals the free band exactly with the feet on the band floor (band from real DOM rects).
 frame(){const W=this.host.width||1280,H=this.host.height||720,sa=this.safeArea||{};
  const top=Math.max(0,Math.min(H*.45,(sa.top??H*.17)+H*.005)),bot=Math.max(0,Math.min(H*.45,sa.bottom??H*.21));
  const bandBot=Math.max(top+H*.3,H-bot),bandH=bandBot-top;
  const mechFrac=Math.min(.78,Math.max(.44,bandH/H*.99));
  const mechH=3.42,tanV=Math.tan(this.baseFov*Math.PI/360),cy=BATTLE_CAM_Y;
  const feetFrac=Math.min(.82,bandBot/H-.012),s0=(.5-feetFrac)*2*tanV;
  let lo=3,hi=48,pitch=0;
  for(let i=0;i<20;i++){const d=(lo+hi)/2,a0=Math.atan(-cy/d);pitch=a0-Math.atan(s0);const s1=Math.tan(Math.atan((mechH-cy)/d)-pitch);if((s1-s0)/(2*tanV)>mechFrac)lo=d;else hi=d;}
  const dist=(lo+hi)/2,a0=Math.atan(-cy/dist);pitch=a0-Math.atan(s0);
  const ty=cy+dist*Math.tan(pitch);
  const halfW=dist*tanV*(W/H||1.78);
  const laneX=Math.min(2.9,Math.max(1.8,.345*halfW));
  return {dist,ty,camY:cy,laneX};}
 // Duo camera: one dead-on, slightly raised wide shot that fits the four-mech block (front pair on the duel lane,
 // the partners a rank back and a step wider). Solved against the base lens and the live aspect so 844x390 and
 // 667x375 both keep heads and weapons in frame; cached per aspect/lane so it costs nothing per frame.
 duoFrame(){const a=Math.max(1.2,this.view.aspect||1.78),lx=(this._frame||this.frame()).laneX+DUO_OUT+.95,back=DUO_Z+.9,key=a.toFixed(3)+'|'+lx.toFixed(3);
  if(this._duo&&this._duo.key===key)return this._duo;
  const tanV=Math.tan(this.baseFov*Math.PI/360),pts=[];
  for(const x of [-lx,lx])for(const y of [.1,3.62])for(const z of [-back,.85])pts.push(x,y,z);
  const ext=(d,cy,ty)=>{const L=Math.hypot(d,ty-cy),fy=(ty-cy)/L,fz=-d/L,uy=d/L,ut=(ty-cy)/L;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
   for(let i=0;i<pts.length;i+=3){const qy=pts[i+1]-cy,qz=pts[i+2]-d,dp=qy*fy+qz*fz;if(dp<.5)return null;const xn=pts[i]/(dp*tanV*a),yn=(qy*uy+qz*ut)/(dp*tanV);if(xn<x0)x0=xn;if(xn>x1)x1=xn;if(yn<y0)y0=yn;if(yn>y1)y1=yn;}
   return{x0,x1,y0,y1};};
  let cy=3.45,ty=1.86,d=14;
  for(let it=0;it<8;it++){let lo=3,hi=48;
   for(let i=0;i<22;i++){const m=(lo+hi)/2,e=ext(m,cy,ty);if(e&&Math.abs(e.x0)<=.93&&Math.abs(e.x1)<=.93&&e.y1<=.68&&e.y0>=-.95)hi=m;else lo=m;}
   d=hi;const e=ext(d,cy,ty);if(!e)break;
   // 2v2 hides the action bar, so the feet sit near the frame floor and the top margin keeps the four heads clear of the corner plates
   const err=e.y0+.93;if(Math.abs(err)<.01)break;
   ty=Math.max(1.2,Math.min(3.6,ty+err*d*tanV*.85));}
  this._duo={key,dist:d,cy,ty};return this._duo;}
 presetPos(name,out){const p=presets[name]||presets.hero;
  if(this.kind==='arena'&&name==='duo'){const f=this.duoFrame();return out.set(0,f.cy,f.dist);}
  if(this.kind==='arena'&&(name==='battle'||name==='duel'||name==='ko')){const f=this._frame||this.frame();const m=name==='ko'?.72:1;return out.set(Math.sin(BATTLE_YAW)*f.dist*m,name==='ko'?f.camY*.8:f.camY,Math.cos(BATTLE_YAW)*f.dist*m);}
  if(this.kind==='arena'&&name==='victory'&&this.orbit){const f=this._frame||this.frame();const d=f.dist*.78*(this.orbit.k||1),q=this.orbit.dir||[p[0],p[2]],l=Math.hypot(q[0],q[1])||1;return out.set(this.orbit.center.x+d*q[0]/l,f.camY+.5,this.orbit.center.z+d*q[1]/l);} // N11: victory shot uses the same safe-area framing as battle, orbited to 3/4 — the winner's head stays under the HUD
  out.set(p[0],p[1],p[2]);
  if(this.kind==='title'&&name==='hero'){const a=this.view.aspect||1.78,m=Math.min(1.32,Math.max(.95,a/1.78));out.set(p[0]*m*.88,p[1]*.97,p[2]*m*.88);} // wide aspects: pull back so the hero mech shrinks off the DOM logo
  if(this.kind==='arena'&&(name==='hero'||name==='hangar'||name==='portrait')){const a=this.view.aspect||1.78;out.z*=Math.min(1.7,Math.max(.72,(16/9)/a));}return out;}
 presetTarget(name,out){const t=targets[name]||targets.hero;
  if(this.kind==='arena'&&name==='duo'){const f=this.duoFrame();return out.set(0,f.ty,0);}
  if(this.kind==='arena'&&(name==='battle'||name==='duel')){const f=this._frame||this.frame();return out.set(0,f.ty,0);}
  if(this.kind==='arena'&&name==='ko'){const f=this._frame||this.frame();return out.set(0,f.ty*.8,0);}
  if(this.kind==='arena'&&name==='victory'&&this.orbit){const f=this._frame||this.frame();return out.copy(this.orbit.center).add(this._v2.set(0,f.ty,0));}
  if(this.kind==='title'&&name==='hero'){const a=this.view.aspect||1.78;out.x+=(Math.min(1.32,Math.max(.95,a/1.78))-1)*2.4;} // pan right, hero mech drifts clear of the logo
  return out.set(t[0],t[1],t[2]);}
 mount(el){if(!el||!this.host.supported)return false;this.host.activate(this,el);return true;}
 unmount(){if(this.host.active===this)this.host.deactivate();}
 resize(){if(this.el)this.host.resize(this);}
 setSafeArea(sa){this.safeArea=sa&&typeof sa==='object'?{top:+sa.top||0,bottom:+sa.bottom||0,left:+sa.left||0,right:+sa.right||0}:null;}
 reduced(){return reducedMotion();}
 kick(amount=1){if(reducedMotion())return;this.kickAmt=Math.min(1.5,this.kickAmt+amount);}
 victory(side,o={}){this.cancelCine();const rig=this.rigs.get(side),mate=o.with&&this.rigs.get(o.with);this.orbit=rig?{center:rig.object.position.clone().setY(0),ang:0}:null;if(this.orbit&&mate){this.orbit.center.lerp(mate.object.position.clone().setY(0),.5);this.orbit.k=1.5;this.orbit.dir=[-.3,.95];}this.camera('victory',{duration:.9});}
 setMecha(side,build,levels={},opts={}){const old=this.rigs.get(side);this.fxPool.dropKo(side);if(old){old.animState?.resolve();this.dropReflector(old);dispose(old.object);this.scene.remove(old.object);}const rig=new Rig(build,levels,opts);const arena=this.kind==='arena',mate=side==='p2'||side==='e2',home=side==='p'||side==='p2';rig.object.position.x=home?-(this.laneX+(mate?DUO_OUT:0)):side==='e'||mate?this.laneX+(mate?DUO_OUT:0):0;rig.object.position.z=mate?-DUO_Z:0;rig.object.rotation.y=home?(arena?Math.PI/2-FACING:Math.PI/2):side==='e'||mate?(arena?-Math.PI/2+FACING:-Math.PI/2):0;this.rigs.set(side,rig);this.scene.add(rig.object);
 const blob=new THREE.Mesh(new THREE.CircleGeometry(.72,24),new THREE.MeshBasicMaterial({color:'#000009',transparent:true,opacity:.5,depthWrite:false}));blob.rotation.x=-Math.PI/2;blob.position.y=.008;blob.renderOrder=2;rig.object.add(blob);
 if(arena){const id=build.torso||build.weapon||build.head||'t1',pool=new THREE.Mesh(new THREE.CircleGeometry(1.7,32),new THREE.MeshBasicMaterial({color:new THREE.Color(palettes[elementFor(id)].glow),map:padTexture(),transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending}));pool.rotation.x=-Math.PI/2;pool.position.y=.006;pool.renderOrder=1;rig.object.add(pool);
  // Per-rig toon material clones carry this side's rim tint (shared mats stay untouched for studio/title).
  const tint=SIDE_RIM[side],clones=new Map();
  if(tint)rig.object.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(!m||!m.uniforms||!m.uniforms.base)return;let c=clones.get(m);if(!c){c=m.clone();c.userData={...c.userData,shared:false};c.uniforms.time=clock;c.uniforms.pxScale=pxScale;c.uniforms.rimBoost=rimBoost;if(c.uniforms.joints&&rig.transforms)c.uniforms.joints.value=rig.transforms;c.uniforms.sideRim.value.set(tint[0],tint[1],tint[2]);clones.set(m,c);}o.material=c;});}
 this.env.reflect?.(rig);if(old){rig.animate('equip');this.fx('levelup',{from:side,color:'#eafaff'});}return rig.object;}
 dropReflector(rig){const m=rig?.reflector;if(!m)return;rig.reflector=null;const a=this.env?.reflectors;if(!a)return;const i=a.indexOf(m);if(i>=0)a.splice(i,1);}
 clear(side){for(const [key,rig]of this.rigs)if(!side||side===key){rig.animState?.resolve();this.dropReflector(rig);dispose(rig.object);rig.object.removeFromParent();this.rigs.delete(key);}this.fxPool.reset();}
 camera(name,{duration=.45,keepCine=false}={}){if(!keepCine)this.cancelCine();if(name!=='victory')this.orbit=null;this.camName=name;const end=this.presetPos(name,new THREE.Vector3()),endT=this.presetTarget(name,new THREE.Vector3());if(!duration){this.camBase.copy(end);this.target.copy(endT);this.view.position.copy(end);this.view.lookAt(endT);this.cameraTween=null;}else this.cameraTween={from:this.camBase.clone(),fromT:this.target.clone(),to:end,toT:endT,age:0,duration};}
 anim(side,name,opts={}){const r=this.rigs.get(side);if(!r)return Promise.resolve();return r.animate(name,opts);}
 fx(name,params={}){this.fxPool.spawn(name,params);}
 hazard(mapId){this.env.hazard(mapId);}
 setArena(id){this.arena=id;this.env.setArena(id);}
 shake(amount=1){if(reducedMotion())return;this.shakeAmt=Math.min(1.5,this.shakeAmt+amount);this.rollJit=Math.min(1.5,this.rollJit+amount);}
 hitstop(ms=70){this.freeze=Math.max(this.freeze,ms/1000);}
 slowmo(scale=.25,hold=.4,ramp=.3){this.slow={scale,hold,ramp,k:0};}
 punch(amount=1,color='#ffffff'){const f=this.punchFx;f.aber=Math.max(f.aber,.05*amount);f.vig=Math.max(f.vig,.75*amount);f.vcol.set(color);}
 impactFrame(){if(reducedMotion())return;this.punchFx.frames=2;}
 cancelCine(){const c=this.cine;if(!c)return;this.cine=null;c.resolve();}
 hitStop(ms=70){this.hitstop(ms);}
 cinema(name,o={}){if(this.kind!=='arena'||reducedMotion())return Promise.resolve();const mk=SHOTS[name];if(!mk)return Promise.resolve();
  const a=this.rigs.get(o.from||'p'),b=this.rigs.get(o.to||((o.from||'p')==='p'?'e':'p'));if(!a||!b)return Promise.resolve();
  const spd=Math.max(.25,o.speed||1),keys=mk(o),sc=1/spd;for(const k of keys)k.t*=sc;
  if(this.cine)this.cine.resolve();
  const prev=this._lastW>.02?{P:this._P.clone(),T:this._T.clone(),fov:this.fovMul,roll:this.camRoll/RAD,w:1}:null;
  return new Promise(resolve=>{this.cine={keys,age:0,A:a,B:b,P:new THREE.Vector3(),T:new THREE.Vector3(),w:0,fov:1,roll:0,prev,bt:prev?.14:0,resolve,name};});}
 _evalCine(c,dt){c.age+=dt;const k=c.keys,n=k.length;let i=0;while(i<n-2&&c.age>k[i+1].t)i++;
  const a=k[i],b=k[i+1],span=b.t-a.t;let f=span>0?Math.min(1,Math.max(0,(c.age-a.t)/span)):1;f=b.e==='w'?whip(f):smooth(f);
  const fa=lerpf(a.fa,b.fa,f),fy=lerpf(a.fy,b.fy,f),yaw=lerpf(a.yaw,b.yaw,f)*RAD,h=lerpf(a.h,b.h,f),dd=(this._frame?this._frame.dist:10)*CINE_K*lerpf(a.d,b.d,f);
  const A=c.A.object.position,B=c.B.object.position,F=this._cpv.copy(A).lerp(B,fa);F.y=fy;const sd=B.x>=A.x?1:-1;
  c.T.copy(F);c.P.set(F.x+sd*Math.sin(yaw)*dd,fy+h,F.z+Math.cos(yaw)*dd);c.w=lerpf(a.w,b.w,f);c.fov=lerpf(a.fov,b.fov,f);c.roll=lerpf(a.roll,b.roll,f);
  if(c.prev&&c.age<c.bt){const q=smooth(c.age/c.bt),p=c.prev;c.P.lerpVectors(p.P,c.P,q);c.T.lerpVectors(p.T,c.T,q);c.fov=lerpf(p.fov,c.fov,q);c.roll=lerpf(p.roll,c.roll,q);c.w=lerpf(p.w,c.w,q);}
  return c.age>=k[n-1].t;}
 screenRect(side){const rig=this.rigs.get(side);if(!rig)return{x:0,y:0,w:0,h:0};this.scene.updateMatrixWorld(true);this.view.updateMatrixWorld();const b=(rig.boundParts?rig.getBounds():new THREE.Box3().setFromObject(rig.object)),p=new THREE.Vector3(),min=new THREE.Vector2(Infinity,Infinity),max=new THREE.Vector2(-Infinity,-Infinity);const w=this.el?.clientWidth||this.host.width,h=this.el?.clientHeight||this.host.height;for(let i=0;i<8;i++){p.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).project(this.view);const x=(p.x+1)*w/2,y=(1-p.y)*h/2;min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);max.x=Math.max(max.x,x);max.y=Math.max(max.y,y);}return{x:min.x,y:min.y,w:max.x-min.x,h:max.y-min.y};}
 snapshot(w=512,h=512){return this.host.snapshot(this,w,h);}
 update(dt,time){this.time+=dt;const frozen=this.freeze>0;if(frozen)this.freeze=Math.max(0,this.freeze-dt);
 // time scale: slow-mo beat (hold, then ramp back to 1) and hit-stop (hard freeze, camera shake keeps running)
 let ts=1;const sl=this.slow;if(sl){if(sl.hold>0){sl.hold-=dt;ts=sl.scale;}else{sl.k+=dt/sl.ramp;ts=sl.scale+(1-sl.scale)*smooth(Math.min(1,sl.k));if(sl.k>=1)this.slow=null;}}
 const sim=frozen?0:dt*ts;this.simTime+=sim;const t=this.simTime;
 this.env.update(sim,t);this.fxPool.update(sim);for(const rig of this.rigs.values())rig.update(sim,t);
 if(this.kind==='arena'){this._frame=this.frame();this.laneX=this._frame.laneX;
  // Formation: p/e hold the duel lane; p2/e2 (duo only) sit a rank back and one step wider. Partners rejoin the
  // normal 1v1 spots the moment they are cleared, because their targets are plain +/-laneX with z=0.
  for(const [s,r]of this.rigs){const mate=s==='p2'||s==='e2';if(s!=='p'&&s!=='e'&&!mate)continue;const left=s==='p'||s==='p2';
   const tx=left?-(this.laneX+(mate?DUO_OUT:0)):this.laneX+(mate?DUO_OUT:0),tz=mate?-DUO_Z:0;
   if(Math.abs(r.object.position.x-tx)>.002)r.object.position.x+=(tx-r.object.position.x)*Math.min(1,dt*8);
   if(Math.abs(r.object.position.z-tz)>.002)r.object.position.z+=(tz-r.object.position.z)*Math.min(1,dt*8);}
  const p=this.rigs.get('p'),e=this.rigs.get('e'),p2=this.rigs.get('p2'),e2=this.rigs.get('e2'),A=[p,p2].filter(Boolean),B=[e,e2].filter(Boolean);
  if(A.length&&B.length){const cen=(arr,out)=>{out.set(0,0,0);for(const r of arr)out.add(r.object.position);return out.divideScalar(arr.length);};const ca=cen(A,this._v1),cb=cen(B,this._v2);
   for(const [g,to]of [[A,cb],[B,ca]])for(const r of g){this._v3.subVectors(to,r.object.position);this._v3.y=0;this._v3.normalize();this._q.copy(r.object.quaternion).invert();r.faceDir.copy(this._v3).applyQuaternion(this._q);r.lungeScale=this.laneX*2/3.6;r.aimDist=this.laneX*2;}}}
 // Camera: preset base (aspect/safe-area-adapted), tween, victory orbit, then the cinematic director blended over it,
 // push-in kick, breathing sway, impact shake/roll, chromatic + vignette pulse.
 if(this.cameraTween){const tw=this.cameraTween;tw.age+=dt;const f=Math.min(1,tw.age/tw.duration),e=f*f*(3-2*f);this.camBase.lerpVectors(tw.from,tw.to,e);this.target.lerpVectors(tw.fromT,tw.toT,e);if(f===1)this.cameraTween=null;}else{this.presetPos(this.camName,this.camBase);this.presetTarget(this.camName,this.target);}
 if(this.camName==='victory'&&this.orbit){this.orbit.ang+=dt*.14;const off=this._v1.copy(this.camBase).sub(this.orbit.center),c=Math.cos(this.orbit.ang),s=Math.sin(this.orbit.ang);this.camBase.set(this.orbit.center.x+off.x*c+off.z*s,this.camBase.y,this.orbit.center.z-off.x*s+off.z*c);}
 const P=this._P.copy(this.camBase),T=this._T.copy(this.target);let fm=1,rl=0;const cn=this.cine;
 if(cn){const done=this._evalCine(cn,frozen?0:dt*Math.min(1,ts*2.2)),w=cn.w;if(w>0){P.lerp(cn.P,w);T.lerp(cn.T,w);}fm=1+(cn.fov-1)*w;rl=cn.roll*w*RAD;this._lastW=w;this.fovMul=fm;this.camRoll=rl;if(done){this.cine=null;this._lastW=0;cn.resolve();}}
 else{const r=Math.min(1,dt*7);this.fovMul+=(1-this.fovMul)*r;this.camRoll+=(0-this.camRoll)*r;this._lastW=0;}
 this._sway.set(0,0,0);let swayRoll=0;if(this.kind!=='studio'&&!reducedMotion()){const amp=this.kind==='title'?.22:.12;this._sway.set(Math.sin(t*.23)*amp,Math.sin(t*.31+1.3)*amp*.4,Math.sin(t*.19+.6)*amp*.3);if(this.kind==='arena')swayRoll=Math.sin(t*.21+2)*.0035;}if(this.kind==='title'&&!reducedMotion()){this._sway.x+=Math.sin(t*.045)*1.05;this._sway.y+=Math.sin(t*.06+1)*.22;}rimBoost.value=this.kind==='title'?1.35:this.kind==='arena'?1.2:1;
 if(this.shakeAmt>0){if(!reducedMotion()){const s=this.shakeAmt*.2;this._sway.x+=Math.sin(this.time*47.3)*s;this._sway.y+=Math.sin(this.time*39.1+2)*s*.8;this._sway.z+=Math.sin(this.time*53.7+4)*s*.4;swayRoll+=Math.sin(this.time*61.1+1)*this.rollJit*.012;}this.shakeAmt=Math.max(0,this.shakeAmt-dt*2.4);this.rollJit=Math.max(0,this.rollJit-dt*3.4);}
 this.view.position.copy(P).add(this._sway);
 if(this.kickAmt>0){this.view.position.lerp(T,this.kickAmt*.09);this.kickAmt=Math.max(0,this.kickAmt-dt*2.6);}
 this.view.lookAt(T);const roll=(rl||this.camRoll)+swayRoll;if(roll)this.view.rotateZ(roll);
 const fov=this.baseFov*this.fovMul;if(Math.abs(fov-this.view.fov)>.002){this.view.fov=fov;this.view.updateProjectionMatrix();}
 const pf=this.punchFx;pf.aber*=Math.exp(-dt*9);pf.vig*=Math.exp(-dt*5.5);if(pf.aber<5e-4)pf.aber=0;if(pf.vig<.004)pf.vig=0;pf.mode=pf.frames>0?(pf.frames===2?1:2):0;if(pf.frames>0)pf.frames--;}
}
