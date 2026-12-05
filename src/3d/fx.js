// Pooled combat effects: printed-comic cutouts, hard colour steps and ink, sharing one visual grammar.
// stage.fx(name, {from, to, color, element, speed}) returns immediately. KO stays in its approved module.
import * as THREE from 'three';
import * as kit from './kit.js';
import {KoFx} from './fx-ko.js';
import {comicMaterial,comicInk,tintComic} from './fx-comic.js';

const ELEMENTS={thermal:'#ff9c2e',electric:'#19f0ff',chem:'#46ff6a'};
const LIVES={slash:.3,shot:.32,shockwave:.45,lightning:.3,poison:.75,heal:.85,guard:.75,levelup:.95,trail:.5,aura:.62,impact:.26};
function crescent(R,w){const N=18,pos=[],uv=[],idx=[];
 for(let i=0;i<=N;i++){const f=i/N,a=(f-.5)*2.3,ww=w*(.12+.88*Math.pow(Math.sin(f*Math.PI),.75)),co=Math.cos(a),si=Math.sin(a);pos.push(co*R,si*R,0,co*(R-ww),si*(R-ww),0);uv.push(0,f,1,f);}
 for(let i=0;i<N;i++){const b=i*2;idx.push(b,b+1,b+2,b+1,b+3,b+2);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}

export class FxPool{
 constructor(stage){this.stage=stage;this.pool=[];this._a=new THREE.Vector3();this._b=new THREE.Vector3();this._d=new THREE.Vector3();this._s=new THREE.Vector3();this._u=new THREE.Vector3(0,1,0);
  const defs={slash:3,shot:4,shockwave:4,lightning:2,poison:2,heal:2,guard:2,levelup:2,trail:3,aura:2,impact:5};
  for(const [name,n]of Object.entries(defs))for(let i=0;i<n;i++){const e=this.build(name);e.name=name;e.age=0;e.life=0;e.group.visible=false;stage.scene.add(e.group);this.pool.push(e);}
  this.ko=[new KoFx(stage),new KoFx(stage)];}
 build(name){
  const e={group:new THREE.Group(),from:new THREE.Vector3(),to:new THREE.Vector3(),color:new THREE.Color(),mats:[],ink:[],seed:Math.random()*100};
  const M=(kind='solid',opts={})=>{const m=comicMaterial(kind,{seed:e.seed,...opts});e.mats.push(m);return m;};
  const mesh=(geo,mat,parent=e.group)=>{const o=new THREE.Mesh(geo,mat),ink=new THREE.Mesh(geo,comicInk(mat));o.renderOrder=5;ink.layers.set(1);ink.frustumCulled=o.frustumCulled=false;parent.add(o,ink);e.ink.push([o,ink]);return o;};
  const plane=(size,kind,parent=e.group)=>mesh(new THREE.PlaneGeometry(size,size),M(kind),parent);
  const ring=(radius,width,parent=e.group)=>mesh(new THREE.PlaneGeometry(radius*2,radius*2),M('ring',{width:width/radius}),parent);
  const floorRing=(radius,width)=>{const o=ring(radius,width);o.rotation.x=-Math.PI/2;return o;};
  if(name==='slash'){e.sweep=new THREE.Group();e.group.add(e.sweep);e.halo=mesh(crescent(.92,.42),M('slash'),e.sweep);e.flash=plane(1.2,'flare');e.sparks=[];for(let i=0;i<2;i++)e.sparks.push(mesh(new THREE.OctahedronGeometry(.085),M()));e.vels=new Float32Array(6);e.sweepVec=new THREE.Vector3();}
  if(name==='shot'){e.main=mesh(new THREE.CapsuleGeometry(.16,.85,3,10),M('bolt'));e.flash=plane(1.4,'flare');}
  if(name==='shockwave'){e.main=floorRing(1,.13);e.extra=floorRing(1,.065);e.extra.position.y=.02;e.bill=ring(1,.08);}
  if(name==='lightning'){const N=12,geo=new THREE.BufferGeometry(),pos=new Float32Array(N*2*3),uv=new Float32Array(N*4),idx=[];for(let i=0;i<N;i++){uv.set([0,i/(N-1),1,i/(N-1)],i*4);if(i<N-1){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}}geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(N*6),3));geo.setIndex(idx);e.N=N;e.main=mesh(geo,M('ribbon'));e.flash=plane(1.4,'flare');}
  if(name==='poison'){e.parts=[];e.offsets=new Float32Array(15);for(let i=0;i<5;i++)e.parts.push(plane(.85,'cloud'));}
  if(name==='heal'){e.main=floorRing(.66,.085);e.parts=[];for(let i=0;i<4;i++)e.parts.push(plane(.43,'plus'));}
  if(name==='guard'){e.main=mesh(new THREE.SphereGeometry(1.25,24,14,0,Math.PI*2,0,Math.PI*.62),M('shield'));e.main.position.y=-.15;e.flare=plane(1,'burst');e.flare.position.set(0,.75,.6);e.ring=ring(1,.075);e.ring.position.y=.75;}
  if(name==='levelup'){e.main=mesh(new THREE.PlaneGeometry(1.8,4.6),M('beam'));e.main.position.set(0,2.3,-.35);e.extra=floorRing(.72,.095);e.extra2=floorRing(.52,.075);e.parts=[];for(let i=0;i<3;i++)e.parts.push(mesh(new THREE.OctahedronGeometry(.11),M()));}
  if(name==='trail'){const N=7,sub=new THREE.OctahedronGeometry(.095),bp=sub.attributes.position.array.slice(),bn=sub.attributes.normal.array,geo=new THREE.BufferGeometry(),pos=new Float32Array(N*bp.length),norm=new Float32Array(N*bp.length),uv=new Float32Array(N*sub.attributes.uv.array.length);for(let i=0;i<N;i++){pos.set(bp,i*bp.length);norm.set(bn,i*bp.length);uv.set(sub.attributes.uv.array,i*sub.attributes.uv.array.length);}geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(norm,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));e.N=N;e.base=bp;e.main=mesh(geo,M());e.vels=new Float32Array(N*3);e.el='thermal';}
  if(name==='aura'){e.main=floorRing(1,.12);e.flash=plane(1.5,'flare');e.flash.position.y=1.6;}
  if(name==='impact'){e.flash=plane(1.3,'burst');e.core=plane(.7,'flare');e.ring=ring(1,.08);e.s0=.55;e.rot=0;}
  return e;}
 spawn(name,params={}){
  if(name==='ko'){const k=this.ko.find(x=>!x.rig)||this.ko.find(x=>!x.active)||this.ko[0];k.spawn(params);return;}
  let e;for(const x of this.pool)if(x.name===name){if(!e)e=x;if(x.age>=x.life){e=x;break;}}if(!e)return;
  const point=(v,fb)=>typeof v==='string'?this.sidePoint(v):v?.isVector3?this._a.copy(v):Array.isArray(v)?this._a.set(v[0],v[1],v[2]):fb;
  e.from.copy(point(params.from,this._a.set(0,1.9,0)));const to=point(params.to,null);e.to.copy(to||e.from);e.color.set(params.color||ELEMENTS[params.element]||'#19f0ff');
  e.age=0;e.regen=0;e.life=(LIVES[name]||.4)/Math.max(.1,params.speed||1);e.group.visible=true;e.group.position.copy(e.from);e.group.scale.setScalar(1);e.group.rotation.set(0,0,0);
  for(const m of e.mats){tintComic(m,e.color);m.uniforms.opacity.value=1;m.uniforms.phase.value=0;}
  if(name==='shot'){const rig=typeof params.from==='string'?this.stage.rigs.get(params.from):null,mz=rig?rig.object.getObjectByName('muzzle'):null;if(mz){mz.getWorldPosition(e.from);e.group.position.copy(e.from);}e.flash.position.set(0,0,0);e.flash.visible=true;e.flash.scale.setScalar(1.4);const dist=e.from.distanceTo(e.to),st=Math.min(1.7,Math.max(1,dist*.45));e.main.scale.set(params.big?1.7:1,st,params.big?1.7:1);if(params.big){e.flash.scale.setScalar(2.2);e.life*=1.15;}}
  if(name==='lightning'){if(params.from==='sky'){const tp=point(params.to,this._b.copy(e.from));e.to.copy(tp);e.from.set(tp.x+Math.sin(e.seed*13)*.9,tp.y+4.4,tp.z-.7);e.group.position.copy(e.from);}e.main.visible=true;e.flash.position.copy(this._b.subVectors(e.to,e.from));this.zigzag(e);}
  if(name==='slash'){e.group.position.copy(e.to);e.group.position.y+=.45;e.group.quaternion.copy(this.stage.view.quaternion);e.dir=params.from==='p'?-1:1;e.sweepVec.set(e.dir*.9,-.38,0).normalize();e.spin0=Math.atan2(e.sweepVec.y,e.sweepVec.x);
   const r=kit.rng('slash'+e.seed);for(let i=0;i<2;i++){const sp=1.6+r()*2.4,a=(r()-.5)*1.5;e.vels.set([e.sweepVec.x*sp*Math.cos(a)-e.sweepVec.y*Math.sin(a)*sp*.6,e.sweepVec.y*sp*Math.cos(a)+e.sweepVec.x*Math.sin(a)*sp*.6+.4,(r()-.5)*.7],i*3);e.sparks[i].position.set(0,0,.5);e.sparks[i].scale.setScalar(.9+r());}e.sweep.position.set(0,0,1.05);e.halo.rotation.z=e.spin0;e.flash.visible=true;
   e.group.scale.setScalar((params.big?1.5:1)*this.vs(e.to));if(params.big)e.life*=1.3;}
  if(name==='shockwave'){e.group.position.y=Math.max(.06,e.group.position.y-1.4);e.group.scale.setScalar(this.vs(e.from));e.big=!!params.big;e.bill.position.y=1.15;}
  if(name==='poison')for(let i=0;i<e.parts.length;i++){const x=(Math.random()-.5)*.85,z=(Math.random()-.5)*.55;e.offsets.set([x,i*.2,z],i*3);e.parts[i].position.set(x,i*.2,z);}
  if(name==='heal')for(let i=0;i<e.parts.length;i++){const a=i*Math.PI/2;e.parts[i].position.set(Math.cos(a)*.62,i*.25,Math.sin(a)*.62);}
  if(name==='trail'){const r=kit.rng('trail'+(e.seed|0)),el=e.el=params.element||'thermal';for(let i=0;i<e.N;i++){const a=r()*6.283,sp=el==='electric'?2+r()*2.4:1+r()*1.8;e.vels.set([Math.cos(a)*sp,el==='thermal'?1.6+r()*1.8:el==='chem'?.5+r()*.9:.9+r()*1.5,Math.sin(a)*sp*.7],i*3);}}
  if(name==='aura'){e.flash.position.y=1.6;e.flash.scale.setScalar(.6);}
  if(name==='impact'){const pw=params.power==null?.3:params.power;e.s0=(params.big?1.15:.8)*(.75+pw*.9)*this.vs(e.from);e.rot=(Math.random()-.5)*.8;e.hv=!!params.big;}
  if(name==='guard'){e.group.position.y+=.2;e.main.scale.setScalar(.6);}
  this.syncInk(e);this.stage.scene.userData.inkProxy=true;
 }
 // Keep a CSS-pixel-size FX from flooding the camera during close-ups.
 vs(p){const ref=this.stage._frame?this.stage._frame.dist:10;return Math.max(.42,Math.min(1,this.stage.view.position.distanceTo(p)/ref*1.2));}
 sidePoint(side){const rig=this.stage.rigs.get(side);if(!rig)return this._a.set(0,1.9,0);return this._a.copy(rig.object.position).setY(rig.object.position.y+1.85);}
 zigzag(e){const pos=e.main.geometry.attributes.position,N=e.N;this._d.subVectors(e.to,e.from);const len=this._d.length()||.001;this._d.divideScalar(len);this._s.crossVectors(this._d,this.stage.view.getWorldDirection(this._b)).normalize();if(this._s.lengthSq()<.01)this._s.set(1,0,0);
  let seed=(e.seed*13313+e.regen*701)|0;
  for(let i=0;i<N;i++){const f=i/(N-1),amp=Math.sin(f*Math.PI)*.5,w=.09+.13*(1-f);seed=(Math.imul(seed,1664525)+1013904223)|0;const j=(seed>>>0)/4294967296-.5;seed=(Math.imul(seed,1664525)+1013904223)|0;const k=(seed>>>0)/4294967296-.5;
   const cx=this._d.x*len*f+this._s.x*j*amp*2,cy=this._d.y*len*f+k*amp*.8,cz=this._d.z*len*f+this._s.z*j*amp*2;pos.setXYZ(i*2,cx+this._s.x*w,cy+this._s.y*w,cz+this._s.z*w);pos.setXYZ(i*2+1,cx-this._s.x*w,cy-this._s.y*w,cz-this._s.z*w);}
  pos.needsUpdate=true;}
 opacity(e,x){for(const m of e.mats)m.uniforms.opacity.value=x;}
 syncInk(e){for(const [o,ink]of e.ink){ink.position.copy(o.position);ink.quaternion.copy(o.quaternion);ink.scale.copy(o.scale);ink.visible=o.visible;}}
 reset(){for(const e of this.pool){e.age=0;e.life=0;e.group.visible=false;}for(const k of this.ko)k.reset();this.stage.scene.userData.inkProxy=false;}
 dropKo(side){for(const k of this.ko)k.drop(side);}
 update(dt){
  for(const k of this.ko)k.update(dt);let proxy=false;
  for(const e of this.pool){if(e.age>=e.life)continue;e.age+=dt;const f=Math.min(1,e.age/e.life),fade=1-f;if(f===1){e.group.visible=false;continue;}proxy=true;
   // The first beat is a solid cutout. Individual silhouettes then separate before the eroded tail.
   this.opacity(e,Math.min(1,fade*1.45));for(const m of e.mats)m.uniforms.phase.value=f;
   switch(e.name){
    case 'slash':{const sw=f*f*(3-2*f);e.sweep.position.set(e.sweepVec.x*(sw-.48)*1.7,e.sweepVec.y*(sw-.48)*1.7,1.05);e.halo.rotation.z=e.spin0+(sw-.5)*.6*e.dir;e.halo.scale.setScalar(1+f*.4);e.flash.visible=f<.34;e.flash.scale.setScalar(.7+f*1.7);e.flash.material.uniforms.opacity.value=Math.max(0,1-f*2.9);for(let i=0;i<2;i++){const p=e.sparks[i];p.position.x+=e.vels[i*3]*dt;p.position.y+=e.vels[i*3+1]*dt;p.position.z+=e.vels[i*3+2]*dt;e.vels[i*3+1]-=3.5*dt;}break;}
    case 'shot':{e.group.position.lerpVectors(e.from,e.to,Math.min(1,f*1.15));this._d.subVectors(e.to,e.from).normalize();e.main.quaternion.setFromUnitVectors(this._u,this._d);e.flash.position.copy(e.from).sub(e.group.position);e.flash.visible=f<.3;e.flash.scale.setScalar(.6+f*1.8);e.flash.quaternion.copy(this.stage.view.quaternion);break;}
    case 'shockwave':{const k=e.big?1.5:1,q=1-Math.pow(fade,2.4);e.main.scale.setScalar((.3+q*2.9)*k);e.extra.visible=e.big;e.extra.scale.setScalar((.3+q*3.9)*k);e.bill.quaternion.copy(this.stage.view.quaternion);e.bill.scale.setScalar((.25+q*3.1)*k);e.bill.material.uniforms.opacity.value=Math.max(0,1-f*1.6);break;}
    case 'lightning':{if(e.regen<3){e.regen++;this.zigzag(e);}e.main.visible=Math.floor(e.age*40)%2===0||f>.6;e.flash.quaternion.copy(this.stage.view.quaternion);e.flash.scale.setScalar(.6+f*.8);break;}
    case 'poison':for(let i=0;i<e.parts.length;i++){const p=e.parts[i],pf=Math.min(1,Math.max(0,f*1.4-i*.08));p.position.set(e.offsets[i*3]+Math.sin(i*2.1)*pf*.35,i*.2+pf*1.1,e.offsets[i*3+2]);p.scale.setScalar(.6+pf*1.15);p.quaternion.copy(this.stage.view.quaternion);p.material.uniforms.opacity.value=Math.min(1,Math.max(0,1-pf)*2.1);}break;
    case 'heal':e.main.position.y=f*1.9;e.main.scale.setScalar(1+f*.8);for(let i=0;i<e.parts.length;i++){const p=e.parts[i],a=i*Math.PI/2+f*3;p.position.set(Math.cos(a)*.62,i*.25+f*1.6,Math.sin(a)*.62);p.quaternion.copy(this.stage.view.quaternion);p.scale.setScalar(.8+Math.sin(Math.PI*f)*.3);}break;
    case 'guard':{const o=Math.min(1,f*5);e.main.scale.setScalar(.55+o*.78-Math.max(0,o-.6)*.2+f*.1);const q=this.stage.view.quaternion;e.flare.quaternion.copy(q);e.flare.scale.setScalar(.7+Math.min(1,f*4)*1.7);e.flare.material.uniforms.opacity.value=Math.max(0,1-f*3.5);e.ring.quaternion.copy(q);e.ring.scale.setScalar(.5+Math.min(1,f*4)*1.6);e.ring.material.uniforms.opacity.value=Math.max(0,1-f*2.7);break;}
    case 'levelup':e.main.quaternion.copy(this.stage.view.quaternion);e.main.scale.set(1+f*.3,1,1);e.extra.position.y=f*2.4;e.extra.scale.setScalar(1+f*1.2);e.extra2.position.y=Math.max(0,f-.2)*3;e.extra2.scale.setScalar(.8+f);for(let i=0;i<e.parts.length;i++){const p=e.parts[i],a=i*2.094;p.position.set(Math.cos(a)*.65,f*3+i*.35,Math.sin(a)*.65);p.rotation.y=f*3;p.scale.setScalar(Math.max(.1,Math.sin(Math.PI*f)));}break;
    case 'trail':{const pos=e.main.geometry.attributes.position,N=e.N,b=e.base,V=b.length/3;for(let i=0;i<N;i++){const t=e.age,vx=e.vels[i*3],vy=e.vels[i*3+1],vz=e.vels[i*3+2];let x=vx*t,y=vy*t,z=vz*t;if(e.el==='chem')y-=5*t*t;else if(e.el==='thermal')y+=1.3*t;else{x+=Math.sin(e.age*60+i*3.1)*.07;y+=Math.cos(e.age*53+i*1.7)*.07;}const s=(1-f)*.8+.25;for(let v=0;v<V;v++){const o=(i*V+v)*3,q=v*3;pos.array[o]=b[q]*s+x;pos.array[o+1]=b[q+1]*s+y;pos.array[o+2]=b[q+2]*s+z;}}pos.needsUpdate=true;break;}
    case 'aura':{e.main.scale.setScalar(1.9-f*1.5);e.main.position.y=.1+f*1.3;e.flash.quaternion.copy(this.stage.view.quaternion);e.flash.scale.setScalar(.6+f*1.2);this.opacity(e,Math.min(1,f*8)*Math.min(1,fade*1.7));break;}
    case 'impact':{const q=this.stage.view.quaternion,pop=1-Math.pow(fade,3);e.flash.quaternion.copy(q);e.flash.rotateZ(e.rot);e.flash.scale.setScalar(e.s0*(.55+pop*1.7));e.core.visible=e.hv;e.ring.visible=e.hv;e.core.quaternion.copy(q);e.core.scale.setScalar(e.s0*(.7+f*.4));e.core.material.uniforms.opacity.value=Math.max(0,1-f*2.6);e.ring.quaternion.copy(q);e.ring.scale.setScalar(e.s0*(.35+pop*2.4));e.ring.material.uniforms.opacity.value=Math.max(0,1-f*1.8);break;}
   }
   this.syncInk(e);
  }
  // KoFx also owns proxies; aggregate ownership after its update so one finished pool cannot hide another's mask.
  for(const k of this.ko)if(k.group.visible&&k.sprites.visible)proxy=true;
  this.stage.scene.userData.inkProxy=proxy;
 }
}
