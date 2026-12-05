// KO: the destruction of a giant robot, built as a time structure (not a sprite).
//   t=0      ignition: white-hot core flare + whole-mech heat flash (the stage freezes ~90 ms here: hit-stop + impact frame)
//   t=0+     the rig comes apart: every joint (plus the weapon and chunks of the torso) is a ballistic piece that keeps the
//            mech's own meshes, colours and tier look. Pieces are driven through the rig's shader matrix palette, so this
//            costs zero extra draw calls and nothing is cloned: the intact mech simply stops existing.
//   .0-1.0   cel fireball (white -> yellow -> orange -> red/edge, ink-outlined, halftone in the shadows), shockwave ring + dome,
//            streaked sparks and embers, 3-5 secondary pops on the flying pieces, then a smoke column and a cooling scorch.
// All sprites/sparks are analytic in the vertex shader (CPU only writes birth data), so a frame costs 4 draw calls.
// Time base: the stage simulation clock (frozen in hit-stop, stretched in slow-mo), so it replays identically in the recorder.
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {pxScale} from './toon.js';

// ---------------------------------------------------------------- data: the timeline and the look
export const KO={
 dur:2.4,                       // effect seconds (stage clock)
 gravity:12.5, bounce:[.4,.18], // pieces bounce once, then barely
 heat:{tau:.17,peak:1.5},        // whole-mech white-hot flash decay (s) and strength
 char:[.25,1.7,.62],            // debris darkens between these times (s) by up to this share
 split:[['chest',3]],           // torso comes apart into chunks (extra palette slots 25..31 are free; the weapon owns 24)
 // secondary blasts: [time (s), joint whose piece pops, size, sparks]
 pops:[[.1,'chest',1,18],[.19,'shoulderL',.8,12],[.29,'kneeR',.75,12],[.38,'head',.95,16],[.47,'handR',.7,10]],
 // billow layers: kind 2 = star flare, 0 = fire; t0 = start delay, life, s0..s1 = start/end half-size (world units), r = scatter radius,
 // v = outward drift, up = rise, hot = [white-hot gain, decay tau]
 fire:[
  {n:1,kind:2,t0:[0,0],life:[.17,.17],s0:[1.1,1.1],s1:[3.3,3.3],r:[0,0],v:[0,0],up:[0,0],hot:[3,.07]},
  {n:3,kind:0,t0:[0,.05],life:[.6,.75],s0:[.7,1],s1:[2.1,2.7],r:[0,.35],v:[.2,.8],up:[.8,1.7],hot:[1.5,.1]},
  {n:6,kind:0,t0:[.03,.14],life:[.85,1.1],s0:[.5,.8],s1:[1.5,2.2],r:[.4,.95],v:[2.4,4],up:[.4,2.2],hot:[1,.12]},
  {n:7,kind:0,t0:[.24,.55],life:[.55,.85],s0:[.25,.4],s1:[.6,1],r:[.3,1.6],v:[1.2,3.4],up:[1,3.2],hot:[.5,.1]}
 ],
 smoke:{n:7,t0:[.32,.95],life:[1.35,1.8],s0:[.5,.8],s1:[1.5,2.3],r:[0,.7],v:[0,.5],up:[1.2,2.2]},
 sparks:{n:230,speed:[4.5,15],life:[.45,1.25],size:[.03,.06],stretch:.05},
 embers:{n:60,speed:[.8,3.6],life:[1.1,2.2],size:[.05,.095]}
};
// per element: fire ramp (core, hi, mid, lo, edge), accent (rings, flare), the two spark colours, heat colour
const hex=h=>new THREE.Color(h);
const EL={
 thermal:{ramp:['#fff4c4','#ffd23a','#ff7a1a','#d3261e','#6e1250'],acc:'#ff8a2a',spark:['#ff8a1c','#ffd21f'],heat:'#ff6a14'},
 electric:{ramp:['#f4fcff','#ffe84a','#5fe6ff','#2d7bff','#3a1a8f'],acc:'#19f0ff',spark:['#19f0ff','#ffe92a'],heat:'#35c2ff'},
 chem:{ramp:['#f6ffd6','#d8ff3c','#5cff5a','#1fa84a','#0b4a30'],acc:'#46ff6a',spark:['#46ff6a','#b6ff2c'],heat:'#4dff45'}
};
const SMOKE=['#6a5e7c','#463d57','#2b2438','#17121f'];

// ---------------------------------------------------------------- shaders
const NOISE=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.07+3.1)*.3+vn(p*4.3+7.7)*.15;}`;
const spriteVert=`attribute vec4 aC;attribute vec4 aV;attribute vec4 aS;attribute vec2 aH;uniform float uTime;
varying vec2 vP;varying float vA;varying float vKind;varying float vSeed;varying float vHot;varying float vDepth;
void main(){float age=uTime-aC.w;float a=age/aV.w;vP=position.xy;vA=a;vKind=aS.z;vSeed=aS.w;vHot=aH.x*exp(-max(age,0.)/aH.y);
 if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float k=(1.-exp(-3.2*age))/3.2;vec3 w=aC.xyz+aV.xyz*k;float e=1.-pow(1.-a,3.);float size=mix(aS.x,aS.y,e);
 vec4 mv=modelViewMatrix*vec4(w,1.);mv.xy+=position.xy*size;mv.z+=size*.35;vDepth=-mv.z/60.;gl_Position=projectionMatrix*mv;}`;
const spriteFrag=`uniform vec3 uRamp[5];uniform vec3 uSmoke[4];uniform vec3 uAcc;uniform float pxScale;
varying vec2 vP;varying float vA;varying float vKind;varying float vSeed;varying float vHot;varying float vDepth;
const vec3 INK=vec3(.012,.008,.03);
${NOISE}
void main(){float a=clamp(vA,0.,1.);vec2 p=vP;float r=length(p);vec3 col;float d;
 if(vKind<1.5){float sm=step(.5,vKind);vec2 q=p*1.6+vSeed*17.;float nz=fbm(q+vec2(vSeed*3.,-a*1.2));
  d=(.84-r)+(nz-.5)*.85-a*(.78+.2*sm);d=min(d,(.98-r)*.9);if(d<=0.)discard;
  float lv=d+dot(p,vec2(-.5,.78))*.3*(1.-.5*a)+vHot*.32;
  float ink=smoothstep(0.,fwidth(d)*3.2*max(pxScale,1.)+.004,d);
  if(sm<.5)col=lv>.6?uRamp[0]:lv>.4?uRamp[1]:lv>.24?uRamp[2]:lv>.1?uRamp[3]:uRamp[4];
  else col=lv>.5?uSmoke[0]:lv>.3?uSmoke[1]:lv>.14?uSmoke[2]:uSmoke[3];
  vec2 hp=vec2(gl_FragCoord.x+gl_FragCoord.y,gl_FragCoord.y-gl_FragCoord.x)*.7071;float dm=1.-smoothstep(.22,.36,length(fract(hp/(5.5*pxScale))-.5));
  col*=1.-.5*dm*step(lv,sm<.5?.26:.3);col=mix(INK,col*(1.+vHot*1.4),ink);}
 else if(vKind<2.5){float ang=atan(p.y,p.x);float R=.24+.74*pow(abs(cos(4.*ang+vSeed*6.2832)),6.);d=R-r-a*.45;if(d<=0.)discard;
  col=r<.22*(1.-a)?vec3(1.):mix(uAcc,vec3(1.),1.-a);col=mix(INK,col*(1.+vHot*1.6),smoothstep(0.,fwidth(d)*3.2*max(pxScale,1.)+.004,d));}
 else{float w=.13*(1.-a)+.025;d=w-abs(r-.84);if(d<=0.)discard;
  col=mix(uAcc,vec3(1.),.75*(1.-a));col=mix(INK,col*(1.+vHot*1.2),smoothstep(0.,fwidth(d)*3.2*max(pxScale,1.)+.004,d));}
 #ifdef INK_PASS
 gl_FragColor=vec4(.5,.5,1.,vDepth);
 #else
 gl_FragColor=vec4(col,1.);
 #endif
}`;
const sparkVert=`attribute vec4 aP;attribute vec4 aV;attribute vec4 aS;attribute vec2 aE;uniform float uTime;uniform float uG;
varying vec2 vUv;varying float vA;varying float vKind;varying float vPick;
vec3 pos(float t){vec3 p=aP.xyz;float dr=aS.y>.5?.5:1.2;p.xz+=aV.xz*(1.-exp(-dr*t))/dr;float g=uG*aE.y;p.y+=aV.y*t-.5*g*t*t;if(p.y<0.)p.y=-p.y*.32;return p;}
void main(){float age=uTime-aP.w;float a=age/aV.w;vUv=position.xy;vA=a;vKind=aS.y;vPick=aE.x;
 if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 ph=pos(age);vec3 vel=(pos(age+.02)-ph)/.02;vec3 pt=ph-vel*aS.w;
 vec4 vh=viewMatrix*vec4(ph,1.),vt=viewMatrix*vec4(pt,1.);vec2 ax=vh.xy-vt.xy;float len=length(ax);vec2 dir=len>1e-4?ax/len:vec2(1.,0.);vec2 perp=vec2(-dir.y,dir.x);
 float w=aS.x*(1.-.55*a);vec3 c=mix(vt.xyz,vh.xyz,position.x*.5+.5);c.xy+=perp*position.y*w+dir*position.x*w*.6;gl_Position=projectionMatrix*vec4(c,1.);}`;
const sparkFrag=`uniform vec3 uS0;uniform vec3 uS1;uniform vec3 uAcc;
varying vec2 vUv;varying float vA;varying float vKind;varying float vPick;
void main(){float a=clamp(vA,0.,1.);vec3 hot=vPick>.5?uS1:uS0;vec3 col=a<.22?mix(vec3(1.4),hot*1.7,a/.22):mix(hot*1.7,hot*.28,(a-.22)/.78);
 float shape=vKind>.5?1.-length(vUv):(1.-abs(vUv.y))*smoothstep(-1.,-.15,vUv.x);float al=smoothstep(.12,.45,shape)*(1.-a*a);gl_FragColor=vec4(col,al);}`;
const groundVert=`attribute float aPart;uniform float uTime;uniform float uR;varying float vPart;varying float vE;varying float vU;varying vec3 vN;varying vec3 vV;
void main(){vec3 p=position;vPart=aPart;vU=0.;
 if(aPart<.5){float f=clamp(uTime/.6,0.,1.);float e=1.-pow(1.-f,3.);float R=.35+e*uR;float thick=mix(.4,.05,e);float rr=length(p.xz);float u=clamp((rr-.8)/.2,0.,1.);p.xz=normalize(p.xz+1e-5)*R*mix(1.-thick,1.,u);p.y=.03;vE=f;vU=u;}
 else{float f=clamp(uTime/.13,0.,1.);float e=1.-pow(1.-f,2.);float R=.7+e*2.3;p*=vec3(R,R*1.2,R);vE=f;}
 vec4 mv=modelViewMatrix*vec4(p,1.);vV=-mv.xyz;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*mv;}`;
const groundFrag=`uniform vec3 uAcc;varying float vPart;varying float vE;varying float vU;varying vec3 vN;varying vec3 vV;
void main(){float f=1.-vE;
 if(vPart<.5){vec3 col=mix(uAcc*1.3,vec3(1.),smoothstep(.5,1.,vU));col=mix(vec3(.01,.008,.03),col,smoothstep(0.,.2,vU));gl_FragColor=vec4(col*(1.+f*1.4),f*f);}
 else{float fr=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.4);gl_FragColor=vec4(mix(uAcc,vec3(1.),.75)*2.,f*f*fr*.8);}}`;
const scorchFrag=`uniform vec3 uHeat;uniform float uCool;uniform float uSeed;varying vec2 vUv;
${NOISE}
void main(){vec2 c=vUv-.5;float r=length(c)*2.;float nz=fbm(vUv*7.+uSeed);float d=.8+(nz-.5)*.55-r;if(d<=0.)discard;
 vec3 col=vec3(.03,.026,.045);float cr=1.-smoothstep(0.,.06,abs(fbm(vUv*9.+uSeed*2.)-.5));
 col+=uHeat*cr*(1.-uCool)*smoothstep(.95,.15,r)*3.2;col+=uHeat*(1.-uCool)*(1.-uCool)*smoothstep(.55,0.,r)*.8;
 gl_FragColor=vec4(col,smoothstep(0.,.06,d)*.9);}`;

// ---------------------------------------------------------------- helpers
const SP_N=64,SK_N=720;
const ram=(geo,name,size,n)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(n*size),size);a.setUsage(THREE.DynamicDrawUsage);geo.setAttribute(name,a);return a;};
const instGeo=(n)=>{const g=new THREE.InstancedBufferGeometry();g.copy(new THREE.PlaneGeometry(2,2));g.instanceCount=n;return g;};
const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
const _m=new THREE.Matrix4(),_W=new THREE.Matrix4(),_q=new THREE.Quaternion(),_dq=new THREE.Quaternion(),_v=new THREE.Vector3(),_ax=new THREE.Vector3(),_one=new THREE.Vector3(1,1,1),_h=new THREE.Color(),_C=new THREE.Vector3();

// ---------------------------------------------------------------- debris: split + scan the rig's batch geometry
function batchMeshes(rig){const a=[];for(const o of rig.object.children)if(o.isMesh&&o.userData.rigTransforms===rig.transforms&&o.geometry.attributes.rigIndex)a.push(o);return a;}
// k-means the triangles of one bone into k chunks (rewrites rigIndex on every batch mesh, aura shell included, so the shell follows its chunk)
function splitBone(rig,meshes,name,k,first,rnd){
 const parent=rig.bones.indexOf(rig.joints[name]);if(parent<0)return 0;
 const cen=[];for(const m of meshes){if(m.material.transparent)continue;const P=m.geometry.attributes.position.array,R=m.geometry.attributes.rigIndex.array;for(let i=0;i<R.length;i+=3)if(R[i]===parent)cen.push((P[i*3]+P[i*3+3]+P[i*3+6])/3,(P[i*3+1]+P[i*3+4]+P[i*3+7])/3,(P[i*3+2]+P[i*3+5]+P[i*3+8])/3);}
 const n=cen.length/3;if(n<k*40)return 0;
 const seeds=[cen.slice(3*Math.floor(rnd()*n),3*Math.floor(rnd()*n)+3)];while(seeds.length<k){let best=-1,bd=-1;for(let j=0;j<n;j+=3){let md=1e9;for(const s of seeds){const dx=cen[j*3]-s[0],dy=cen[j*3+1]-s[1],dz=cen[j*3+2]-s[2];md=Math.min(md,dx*dx+dy*dy+dz*dz);}if(md>bd){bd=md;best=j;}}seeds.push([cen[best*3],cen[best*3+1],cen[best*3+2]]);}
 const near=(x,y,z)=>{let b=0,bd=1e9;for(let s=0;s<k;s++){const q=seeds[s],d=(x-q[0])**2+(y-q[1])**2*1.3+(z-q[2])**2;if(d<bd){bd=d;b=s;}}return b;};
 for(let it=0;it<3;it++){const sum=seeds.map(()=>[0,0,0,0]);for(let j=0;j<n;j++){const b=near(cen[j*3],cen[j*3+1],cen[j*3+2]);sum[b][0]+=cen[j*3];sum[b][1]+=cen[j*3+1];sum[b][2]+=cen[j*3+2];sum[b][3]++;}for(let s=0;s<k;s++)if(sum[s][3])seeds[s]=[sum[s][0]/sum[s][3],sum[s][1]/sum[s][3],sum[s][2]/sum[s][3]];}
 for(const m of meshes){const at=m.geometry.attributes.rigIndex,P=m.geometry.attributes.position.array,R=at.array;for(let i=0;i<R.length;i+=3)if(R[i]===parent){const b=near((P[i*3]+P[i*3+3]+P[i*3+6])/3,(P[i*3+1]+P[i*3+4]+P[i*3+7])/3,(P[i*3+2]+P[i*3+5]+P[i*3+8])/3);if(b>0){const id=first+b-1;R[i]=R[i+1]=R[i+2]=id;}}at.needsUpdate=true;}
 return k-1;}
// one piece per palette slot that owns geometry: joint-local box, the bone it hangs from
function scanPieces(rig,meshes,extra){
 const box=new Map(),add=(idx,P,i)=>{let b=box.get(idx);if(!b){b={min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9],n:0};box.set(idx,b);}for(let k=0;k<3;k++){const v=P[i+k];if(v<b.min[k])b.min[k]=v;if(v>b.max[k])b.max[k]=v;}b.n++;};
 for(const pass of [0,1])for(const m of meshes){if((pass===1)!==!!m.material.transparent)continue;const P=m.geometry.attributes.position.array,R=m.geometry.attributes.rigIndex.array;for(let i=0;i<R.length;i++){if(pass===1&&box.has(R[i]))continue;add(R[i],P,i*3);}}
 const out=[];for(const [idx,b] of box){const bone=rig.bones[idx]||rig.bones[extra.get(idx)];if(!bone)continue;
  const c=[(b.min[0]+b.max[0])/2,(b.min[1]+b.max[1])/2,(b.min[2]+b.max[2])/2],h=[(b.max[0]-b.min[0])/2,(b.max[1]-b.min[1])/2,(b.max[2]-b.min[2])/2];
  out.push({idx,bone,c,h,n:b.n});}
 return out;}

export class KoFx{
 constructor(stage){
  this.stage=stage;this.active=false;this.done=true;this.age=0;this.speed=1;this.rig=null;this.pieces=[];this.mats=[];this.pads=[];this.uTime={value:0};
  this.group=new THREE.Group();this.group.visible=false;stage.scene.add(this.group);
  const col=()=>({value:new THREE.Color('#ff8a2a')});this.uAcc=col();this.uS0=col();this.uS1=col();this.uHeat=col();
  // sprites: fire / smoke billows, star flares, pop rings (one instanced draw; opaque cutouts so they ink like the mechs)
  const sg=instGeo(SP_N);this.sp={C:ram(sg,'aC',4,SP_N),V:ram(sg,'aV',4,SP_N),S:ram(sg,'aS',4,SP_N),H:ram(sg,'aH',2,SP_N)};this.sp.C.array.fill(1e9);
  this.ramp=EL.thermal.ramp.map(hex);this.smokeCols=SMOKE.map(hex);
  const sm=new THREE.ShaderMaterial({vertexShader:spriteVert,fragmentShader:spriteFrag,uniforms:{uTime:this.uTime,uRamp:{value:this.ramp},uSmoke:{value:this.smokeCols},uAcc:this.uAcc,pxScale},transparent:true,depthWrite:true,side:THREE.DoubleSide,toneMapped:false,fog:false});
  this.sprites=new THREE.Mesh(sg,sm);this.sprites.frustumCulled=false;this.sprites.renderOrder=5;
  // layer-1 twin writing flat normal + depth into the ink buffer (post.js proxy pass), so billows get the same inked silhouette as the mechs
  this.inkTwin=new THREE.Mesh(sg,new THREE.ShaderMaterial({vertexShader:spriteVert,fragmentShader:spriteFrag,defines:{INK_PASS:1},uniforms:sm.uniforms,side:THREE.DoubleSide,toneMapped:false,fog:false}));this.inkTwin.frustumCulled=false;this.inkTwin.layers.set(1);
  // sparks and embers (one instanced draw, additive, stretched along velocity in view space)
  const kg=instGeo(SK_N);this.sk={P:ram(kg,'aP',4,SK_N),V:ram(kg,'aV',4,SK_N),S:ram(kg,'aS',4,SK_N),E:ram(kg,'aE',2,SK_N)};this.sk.P.array.fill(1e9);
  const km=new THREE.ShaderMaterial({vertexShader:sparkVert,fragmentShader:sparkFrag,uniforms:{uTime:this.uTime,uG:{value:KO.gravity},uS0:this.uS0,uS1:this.uS1,uAcc:this.uAcc},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false});
  this.sparks=new THREE.Mesh(kg,km);this.sparks.frustumCulled=false;this.sparks.renderOrder=6;
  // ground ring + vertical dome (one mesh, one draw), and the scorch disc
  const ring=new THREE.RingGeometry(.8,1,56,1);ring.rotateX(-Math.PI/2);const dome=new THREE.SphereGeometry(1,28,10,0,Math.PI*2,0,Math.PI/2);
  for(const [g,v] of [[ring,0],[dome,1]]){g.setAttribute('aPart',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v),1));if(!g.attributes.normal)g.computeVertexNormals();for(const k of Object.keys(g.attributes))if(!['position','normal','aPart'].includes(k))g.deleteAttribute(k);}
  const gg=mergeGeometries([ring.toNonIndexed(),dome.toNonIndexed()],false);
  this.gm=new THREE.Mesh(gg,new THREE.ShaderMaterial({vertexShader:groundVert,fragmentShader:groundFrag,uniforms:{uTime:this.uTime,uR:{value:6.4},uAcc:this.uAcc},transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,fog:false}));this.gm.frustumCulled=false;this.gm.renderOrder=3;
  const sc=new THREE.CircleGeometry(1,40);sc.rotateX(-Math.PI/2);
  this.scU={uHeat:this.uHeat,uCool:{value:0},uSeed:{value:1}};this.scorch=new THREE.Mesh(sc,new THREE.ShaderMaterial({vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:scorchFrag,uniforms:this.scU,transparent:true,depthWrite:false,toneMapped:false,fog:false}));this.scorch.renderOrder=2;this.scorch.scale.setScalar(2.4);this.scorch.frustumCulled=false;
  this.group.add(this.scorch,this.gm,this.sprites,this.inkTwin,this.sparks);
  this.ki=0;this.dirty=false;this._s=1;this.rnd=()=>{this._s=(Math.imul(this._s,1664525)+1013904223)|0;return(this._s>>>0)/4294967296;};
 }
 reset(){this.active=false;this.done=true;this.group.visible=false;this.stage.scene.userData.inkProxy=this.stage.fxPool?.ko?.some(k=>k!==this&&k.sprites.visible)||false;this.rig=null;this.pieces=[];this.mats=[];this.pads=[];this.sp.C.array.fill(1e9);this.sk.P.array.fill(1e9);this.sp.C.needsUpdate=this.sk.P.needsUpdate=true;}
 fxVisible(v){this.sprites.visible=this.inkTwin.visible=this.sparks.visible=this.gm.visible=v;this.stage.scene.userData.inkProxy=v||this.stage.fxPool.ko.some(k=>k!==this&&k.sprites.visible);}
 // ---- pooled writers
 sprite(i,kind,x,y,z,vx,vy,vz,birth,life,s0,s1,hot,tau){const k=i*4;this.sp.C.array.set([x,y,z,birth],k);this.sp.V.array.set([vx,vy,vz,life],k);this.sp.S.array.set([s0,s1,kind,this.rnd()*10],k);this.sp.H.array.set([hot,tau],i*2);this.dirty=true;}
 spark(x,y,z,vx,vy,vz,birth,life,size,kind,stretch,pick,grav){const i=this.ki++%SK_N,k=i*4;this.sk.P.array.set([x,y,z,birth],k);this.sk.V.array.set([vx,vy,vz,life],k);this.sk.S.array.set([size,kind,0,stretch],k);this.sk.E.array.set([pick,grav],i*2);this.dirty=true;}
 burstSparks(x,y,z,n,spd,life,t0,upBias=.35){const S=KO.sparks,R=this.rnd;for(let i=0;i<n;i++){const u=R()*2-1,a=R()*6.2832,s=Math.sqrt(1-u*u),sp=spd[0]+(spd[1]-spd[0])*Math.pow(R(),.7);this.spark(x,y,z,s*Math.cos(a)*sp,(Math.abs(u)*.8+upBias)*sp*.8,s*Math.sin(a)*sp*.55,t0,life[0]+(life[1]-life[0])*R(),S.size[0]+(S.size[1]-S.size[0])*R(),0,S.stretch,R()<.45?1:0,1);}}
 // ---- ignition
 spawn(p){
  const st=this.stage,rig=st.rigs.get(p.from);if(!rig||!rig.bones||!rig.transforms)return;
  this.reset();this.rig=rig;this.side=p.from;this.speed=Math.max(.1,p.speed||1);this.onPop=p.onPop;this.red=st.reduced();this.popI=0;
  this._s=(Math.random()*4294967296)|0;
  const el=EL[p.element]||EL.thermal;this.uAcc.value.set(el.acc);this.uS0.value.set(el.spark[0]);this.uS1.value.set(el.spark[1]);this.uHeat.value.set(el.heat);el.ramp.forEach((h,i)=>this.ramp[i].set(h));this.el=el;
  this.age=0;this.done=false;this.active=true;this.group.visible=true;this.fxVisible(true);this.uTime.value=0;this.scU.uCool.value=0;this.scU.uSeed.value=this.rnd()*10;
  rig.object.updateMatrixWorld(true);rig.updateTransforms();rig.frozen=true;rig.animState?.resolve();rig.animState=null;
  rig.object.traverse(o=>{if(o.userData.dynamic)o.visible=false;});
  if(rig.reflector)rig.reflector.visible=false;
  this.pads=[];for(const o of rig.object.children)if(o.isMesh&&o.material&&o.material.isMeshBasicMaterial)this.pads.push([o.material,o.material.opacity]);
  const meshes=batchMeshes(rig);this.mats=[];const seen=new Set();for(const m of meshes)if(!m.material.transparent&&!seen.has(m.material)&&m.material.uniforms.heat){seen.add(m.material);this.mats.push([m.material.uniforms,m.material.uniforms.base.value.clone()]);}
  // blast centre = chest reactor; the floor point is the mech's feet
  rig.joints.core.getWorldPosition(_C);const cx=_C.x,cy=_C.y,cz=_C.z;rig.joints.root.getWorldPosition(_v);const fx=_v.x,fz=_v.z;
  this.scorch.position.set(fx,.014,fz);this.gm.position.set(fx,0,fz);
  this.away=Math.sign(fx)||1;this.C=new THREE.Vector3(cx,cy,cz);
  this.makePieces(meshes);
  this.layers(cx,cy,cz);
  if(!this.red){const S=KO.sparks;this.burstSparks(cx,cy,cz,S.n,S.speed,S.life,.012);const E=KO.embers,R=this.rnd;for(let i=0;i<E.n;i++){const a=R()*6.28,sp=E.speed[0]+(E.speed[1]-E.speed[0])*R();this.spark(cx+(R()-.5)*1.2,cy+(R()-.5)*1.2,cz+(R()-.5)*.6,Math.cos(a)*sp,.8+R()*2.6,Math.sin(a)*sp*.5,.05+R()*.25,E.life[0]+(E.life[1]-E.life[0])*R(),E.size[0]+(E.size[1]-E.size[0])*R(),1,0,R()<.5?1:0,.14);}}
  this.flush();this.apply(0,0);
 }
 makePieces(meshes){
  const rig=this.rig,R=this.rnd,extra=new Map();let next=rig.bones.length;
  for(const [name,k] of KO.split){const first=next,made=splitBone(rig,meshes,name,k,first,R);for(let j=0;j<made;j++)extra.set(first+j,rig.bones.indexOf(rig.joints[name]));next+=made;}
  const inv=new THREE.Matrix4().copy(rig.object.matrixWorld).invert();this.inv=inv;
  this.pieces=scanPieces(rig,meshes,extra).filter(p=>p.idx<32).map(p=>{
   const B=p.bone.matrixWorld,pos=new THREE.Vector3(),q0=new THREE.Quaternion(),sc=new THREE.Vector3();B.decompose(pos,q0,sc);
   const L=new THREE.Matrix4().copy(B).setPosition(0,0,0).multiply(new THREE.Matrix4().makeTranslation(-p.c[0],-p.c[1],-p.c[2]));
   const x=new THREE.Vector3(p.c[0],p.c[1],p.c[2]).applyMatrix4(B);
   const size=Math.cbrt(Math.max(1e-4,p.h[0]*p.h[1]*p.h[2])*8);
   return {idx:p.idx,L,q0,x,vel:new THREE.Vector3(),q:new THREE.Quaternion(),w:new THREE.Vector3(),h:[p.h[0]*Math.abs(sc.x),p.h[1]*Math.abs(sc.y),p.h[2]*Math.abs(sc.z)],size,hit:0,rest:false,trail:0,bone:p.bone};});
  const away=this.away,C=this.C,rd=this.red?.55:1;
  for(const pc of this.pieces){
   _v.subVectors(pc.x,C);const dl=_v.length();if(dl>.18)_v.divideScalar(dl);else _v.set(R()*2-1,.8,R()*2-1).normalize();
   const light=Math.min(1,Math.max(.35,1.15-pc.size*1.5)),sp=(2.8+R()*3.2)*(.55+.7*light)*rd,high=pc.x.y>1.5;
   pc.vel.set(_v.x*sp*.8+away*(.35+R()*.7)*rd,_v.y*sp*.55+(high?3.6+R()*3.6:2.2+R()*2.4)*rd,_v.z*sp*.5);
   if(pc.vel.x*away<-1.3)pc.vel.x=-1.3*away;pc.vel.x=Math.max(-5.2,Math.min(5.2,pc.vel.x));pc.vel.z=Math.max(-2.6,Math.min(1.8,pc.vel.z));
   _ax.set(R()*2-1,R()*2-1,R()*2-1).normalize();pc.w.copy(_ax).multiplyScalar((2.4+R()*7)*(.6+.8*light)*rd);}
 }
 layers(cx,cy,cz){
  const R=this.rnd,rr=([a,b])=>a+(b-a)*R();let i=8;
  for(const L of KO.fire)for(let n=0;n<L.n;n++){const a=R()*6.283,r=rr(L.r),v=rr(L.v),up=rr(L.up),dx=Math.cos(a),dz=Math.sin(a)*.55;
   this.sprite(i++,L.kind,cx+dx*r*.5,cy+rr([-.15,.35]),cz+dz*r*.4,dx*v*(this.red?.5:1),up,dz*v*.5,rr(L.t0),rr(L.life),rr(L.s0),rr(L.s1),L.hot[0],L.hot[1]);}
  const S=KO.smoke;for(let n=0;n<S.n;n++){const a=R()*6.283,r=rr(S.r);this.sprite(n,1,cx+Math.cos(a)*r,cy+.4+rr([0,1.2]),cz+Math.sin(a)*r*.4,Math.cos(a)*rr(S.v),rr(S.up),Math.sin(a)*rr(S.v)*.4,rr(S.t0),rr(S.life),rr(S.s0),rr(S.s1),0,1);}
 }
 pop(spec){
  const [,joint,size,ns]=spec,R=this.rnd,j=this.rig.joints[joint],idx=this.rig.bones.indexOf(j);
  let pc=this.pieces.find(p=>p.idx===idx);if(!pc)pc=this.pieces[(R()*this.pieces.length)|0];if(!pc)return;
  const x=pc.x.x,y=pc.x.y,z=pc.x.z,t=this.age,base=40+(this.popI%5)*3;
  this.sprite(base,2,x,y,z,0,0,0,t,.2,.35*size,1.15*size,2.4,.08);
  this.sprite(base+1,3,x,y,z,0,0,0,t,.4,.3*size,1.8*size,1.6,.1);
  this.sprite(base+2,0,x,y+.1,z,0,.9,0,t,.6,.35*size,1.2*size,1.2,.1);
  if(!this.red)this.burstSparks(x,y,z,ns,[3,9],[.4,.9],t,.2);
  this.stage.shake(.32);this.stage.punch(.3,'#fff2c0');
  try{this.onPop?.(this.popI);}catch{}
  this.popI++;this.dirty=true;}
 flush(){this.sp.C.needsUpdate=this.sp.V.needsUpdate=this.sp.S.needsUpdate=this.sp.H.needsUpdate=true;this.sk.P.needsUpdate=this.sk.V.needsUpdate=this.sk.S.needsUpdate=this.sk.E.needsUpdate=true;this.dirty=false;}
 // ---- per frame
 update(dt){
  if(!this.active)return;
  let step=dt*this.speed;this.age+=step;const t=this.age;this.uTime.value=t;
  // debris: sub-stepped so a fast-mode frame never tunnels the floor
  const n=Math.max(1,Math.ceil(step/(1/60)));for(let s=0;s<n;s++)this.integrate(step/n);
  if(t>0){while(this.popI<KO.pops.length&&t>=KO.pops[this.popI][0]&&!this.red)this.pop(KO.pops[this.popI]);if(this.red)this.popI=KO.pops.length;}
  this.apply(t,step);
  if(this.dirty)this.flush();
  if(t>=KO.dur){this.fxVisible(false);if(t>=KO.dur+1.5)for(const p of this.pieces)p.rest=true;if(this.pieces.every(p=>p.rest))this.finish();}
 }
 integrate(dt){
  const G=KO.gravity,t=this.age;
  for(const p of this.pieces){if(p.rest)continue;
   p.vel.y-=G*dt;p.x.addScaledVector(p.vel,dt);const wl=p.w.length();if(wl>1e-4){_dq.setFromAxisAngle(_ax.copy(p.w).divideScalar(wl),wl*dt);p.q.premultiply(_dq).normalize();}
   _q.multiplyQuaternions(p.q,p.q0);_m.makeRotationFromQuaternion(_q);const e=_m.elements,ext=Math.abs(e[1])*p.h[0]+Math.abs(e[5])*p.h[1]+Math.abs(e[9])*p.h[2];
   if(p.x.y<ext){p.x.y=ext;if(p.vel.y<0){const rest=KO.bounce[Math.min(p.hit,1)];p.vel.y*=-rest;p.vel.x*=.72;p.vel.z*=.72;p.w.multiplyScalar(.55);p.hit++;if(p.hit>=3||p.vel.y<.9){p.rest=true;p.vel.set(0,0,0);p.w.set(0,0,0);}}}
   if(this.age<.95&&!this.red){p.trail-=dt;if(p.trail<=0){p.trail=.035;const R=this.rnd;this.spark(p.x.x,p.x.y,p.x.z,(R()-.5)*.8,.2+R()*.6,(R()-.5)*.8,this.age,.3+R()*.2,.05+p.size*.05,0,.07,R()<.5?1:0,.35);}}
  }
 }
 apply(t,step){
  const rig=this.rig;if(!rig)return;
  for(const p of this.pieces){_q.copy(p.q);_W.compose(p.x,_q,_one).multiply(p.L);rig.transforms[p.idx].multiplyMatrices(this.inv,_W);}
  // heat: whole mech white-hot at ignition, cooling through the element's colour to charred
  const hk=Math.exp(-t/KO.heat.tau),ck=smooth(KO.char[0],KO.char[1],t)*KO.char[2];
  _h.setRGB(1,1,1).lerp(this.uHeat.value,smooth(0,.35,t)).multiplyScalar(hk*KO.heat.peak);
  for(const [u,b0] of this.mats){u.heat.value.copy(_h);u.base.value.copy(b0).multiplyScalar(1-ck);}
  const pf=1-smooth(.1,.6,t);for(const [m,o] of this.pads)m.opacity=o*pf;
  this.scU.uCool.value=smooth(.4,KO.dur+.6,t);
 }
 finish(){this.active=false;this.done=true;this.scU.uCool.value=1;}
 drop(side){if(this.side===side)this.reset();}
}
