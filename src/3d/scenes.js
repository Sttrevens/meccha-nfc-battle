// WP-D: cyberpunk environments — acid / storm / lava arenas, title skyline, studio holo platform.
// Owns all environment visuals, hazards, fake wet-ground reflections, and the scene flash dome.
// Combat effects live in fx.js. Everything here is static-merged or instanced: no per-frame allocation.
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as kit from './kit.js';
import {pxScale} from './toon.js';

// Toon-shaded instanced towers (N01): the same 3-band cel shading and Ben-Day halftone dots as the
// mechs, so the skyline stops reading as flat placeholder boxes. Ink outlines come from the post
// normal/depth pass (towers are opaque, so they are included automatically). Fog matches FogExp2.
function towerMaterial(cfg){return new THREE.ShaderMaterial({
 uniforms:{fogColor:{value:new THREE.Color(cfg.fog)},fogDensity:{value:cfg.fogD},pxScale},
 vertexShader:`varying vec3 vN;varying vec3 vV;varying vec3 vC;varying float vD;
 void main(){vec3 n=normal;vec4 p=vec4(position,1.);
#ifdef USE_INSTANCING
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
#endif
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#else
vC=vec3(1.);
#endif
vec4 mv=modelViewMatrix*p;vN=normalize(normalMatrix*n);vV=-mv.xyz;vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform vec3 fogColor;uniform float fogDensity;uniform float pxScale;varying vec3 vN;varying vec3 vV;varying vec3 vC;varying float vD;
 void main(){vec3 n=normalize(vN),v=normalize(vV);vec3 keyDir=normalize(vec3(-.6,.85,1.2));float d=dot(n,keyDir);
float band=d>.65?1.:(d>.28?.62:.32);vec3 c=vC*band;
if(d<=.28){c*=vec3(.72,.6,1.05);vec2 p=vec2(gl_FragCoord.x+gl_FragCoord.y,gl_FragCoord.y-gl_FragCoord.x)*.7071;float dm=1.-smoothstep(.22,.33,length(fract(p/(5.5*pxScale))-.5));c*=1.-.34*dm;}
float fres=pow(1.-max(dot(n,v),0.),2.6);vec3 rimC=max(dot(n,normalize(vec3(-1.,.3,-.5))),0.)*vec3(.04,.4,.5)+max(dot(n,normalize(vec3(1.,.32,-.45))),0.)*vec3(.5,.03,.28);c+=fres*rimC;
float f=1.-exp(-fogDensity*fogDensity*vD*vD);gl_FragColor=vec4(mix(c,fogColor,clamp(f,0.,1.)),1.);}`});
}

const neon=(color,i=1.6)=>new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(i),toneMapped:false,fog:false});
const flat=(color,o={})=>new THREE.MeshBasicMaterial({color,...o});
const add=(color,o={})=>new THREE.MeshBasicMaterial({color,toneMapped:false,fog:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,...o});

export const MAPS={
 acid:{name:'ACID RAIN DISTRICT',bg:'#061114',fog:'#0d2b23',fogD:.03,ground:'#040a0c',grid:'#1d5a4a',neonA:'#3dffa0',neonB:'#ff2ea6',neonC:'#19f0ff',rain:'#8dff5e',rainOp:.5,sheen:'#16453a',smear:'#1d7a55',refl:'#1d5a4c',flash:'#9dff4a',tower:'#0a1220',windows:['#3dffa0','#ff2ea6','#19f0ff','#b8ff4d'],signs:['NOODLE','BIO-LAB','24H','NEON','RAMEN','DATA','CLUB','TOXIC'],signColors:['#3dffa0','#ff2ea6','#19f0ff','#d6ff4d']},
 storm:{name:'STORM GRID',bg:'#0a0c26',fog:'#151b40',fogD:.026,ground:'#05060f',grid:'#243a6e',neonA:'#19f0ff',neonB:'#8f5bff',neonC:'#bfe9ff',rain:'#5fa8ff',rainOp:.42,sheen:'#12204a',smear:'#1a3a7a',refl:'#1a3260',flash:'#e8f4ff',tower:'#0a0e22',windows:['#19f0ff','#4f7dff','#bfe9ff','#8f5bff'],signs:['VOLT','NEON','24H','GRID','HOTEL','DATA','CLUB','STORM'],signColors:['#19f0ff','#8f5bff','#bfe9ff','#4f7dff']},
 lava:{name:'MAGMA FOUNDRY',bg:'#150a0c',fog:'#2c1013',fogD:.024,ground:'#0a0507',grid:'#5e2a1a',neonA:'#ff8a2a',neonB:'#ff2e6e',neonC:'#ffb347',rain:null,rainOp:0,sheen:'#3a1408',smear:'#7a2a10',refl:'#5a2412',flash:'#ff6a2a',tower:'#120a12',windows:['#ff8a2a','#ff2e6e','#ffb347','#ff5a2a'],signs:['FORGE','NEON','24H','MAGMA','HOTEL','DATA','CLUB','IRON'],signColors:['#ff8a2a','#ff2e6e','#ffb347','#ff5a2a']}
};

let _dot=null,_grad=null,_atlasCache={};
function dotTexture(){if(_dot)return _dot;const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.4,'rgba(255,255,255,.5)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);_dot=new THREE.CanvasTexture(c);return _dot;}
function gradTexture(){if(_grad)return _grad;const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d'),r=g.createLinearGradient(0,0,0,256);r.addColorStop(0,'rgba(255,255,255,.9)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,256);_grad=new THREE.CanvasTexture(c);return _grad;}
function signAtlas(words,colors){const key=words.join()+colors.join();if(_atlasCache[key])return _atlasCache[key];const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,512,512);g.textAlign='center';g.textBaseline='middle';for(let i=0;i<8;i++){const x=(i%2)*256+128,y=Math.floor(i/2)*128+64,color=colors[i%colors.length];g.font='900 52px monospace';g.shadowColor=color;g.shadowBlur=22;g.fillStyle=color;g.fillText(words[i],x,y);g.shadowBlur=5;g.fillStyle='#fff';g.font='900 52px monospace';g.globalAlpha=.85;g.fillText(words[i],x,y);g.globalAlpha=1;}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=2;_atlasCache[key]=t;return t;}

// Merged-quad builder: one draw call for many textured/faded quads.
function quads(){const pos=[],uv=[],col=[],idx=[];return{add(c,u,c3){const b=pos.length/3;for(const p of c)pos.push(p[0],p[1],p[2]);for(const t of u)uv.push(t[0],t[1]);for(let i=0;i<4;i++)col.push(c3.r,c3.g,c3.b);idx.push(b,b+1,b+2,b,b+2,b+3);},build(mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);return new THREE.Mesh(g,mat);}};}
const cellUv=i=>{const u0=(i%2)*.5,v0=1-(Math.floor(i/2)+1)*.25;return[[u0,v0],[u0+.5,v0],[u0+.5,v0+.25],[u0,v0+.25]];};

// Fake mech reflection: merged joint-local geometry + shared matrix palette, mirrored about y=0.
export const reflShader={vertexShader:`attribute float rigIndex;uniform float rigged;uniform mat4 joints[32];varying float vY;void main(){mat4 joint=mat4(1.);if(rigged>.5)joint=joints[int(rigIndex)];vec4 w=modelMatrix*joint*vec4(position,1.);vY=w.y;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`uniform vec3 color;uniform float alpha;varying float vY;void main(){gl_FragColor=vec4(color,alpha*smoothstep(-3.4,-.05,vY));}`};

function skyline(cfg,rand,flare=1,towerMat=null){
 const group=new THREE.Group(),dummy=new THREE.Object3D(),c=new THREE.Color(),towers=[];
 const N=Math.min(240,Math.round(150*flare));
 for(let i=0;i<N;i++){const x=(rand()-.5)*84,z=-7-rand()*15,w=(.8+rand()*2.4)*flare,h=2.5+Math.pow(rand(),1.6)*15*flare,d=.8+rand()*2.4;towers.push({x,z,w,h,d});}
 const tm=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),towerMat||flat('#ffffff'),N);
 towers.forEach((t,i)=>{dummy.position.set(t.x,t.h/2-.05,t.z);dummy.scale.set(t.w,t.h,t.d);dummy.updateMatrix();tm.setMatrixAt(i,dummy.matrix);tm.setColorAt(i,c.set(cfg.tower).offsetHSL(0,0,rand()*.06));});
 tm.instanceMatrix.needsUpdate=true;group.add(tm);
 // Emissive facade windows: a strict per-tower grid (rows of lit windows, some floors dark), one
 // dominant colour per tower plus a few accents. Rooftop antenna dots share the same instanced mesh.
 const spots=[];
 for(const t of towers){const cols=Math.max(1,Math.round(t.w/.5)),rows=Math.max(1,Math.floor(t.h/.95));
  const main=cfg.windows[Math.floor(rand()*cfg.windows.length)],acc=cfg.windows[Math.floor(rand()*cfg.windows.length)];
  for(let r=0;r<rows;r++){const rowLit=rand()<.78;for(let q=0;q<cols;q++){if(!rowLit||rand()>.82)continue;spots.push([t.x-t.w/2+(q+.5)*t.w/cols,.5+(r+.5)*t.h/rows,t.z+t.d/2+.03,rand()<.88?main:acc,.8+rand()*.5]);}}}
 for(const t of towers.filter(t=>t.h>9*flare).slice(0,14))spots.push([t.x,t.h+.12,t.z+t.d/4,rand()<.5?'#ff2a3c':cfg.neonC,.38]);
 if(spots.length>5200)spots.length=5200;
 const wm=new THREE.InstancedMesh(new THREE.PlaneGeometry(.16,.26),new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false,fog:true}),spots.length);
 spots.forEach((s,i)=>{dummy.position.set(s[0],s[1],s[2]);dummy.scale.setScalar(s[4]);dummy.rotation.set(0,0,0);dummy.updateMatrix();wm.setMatrixAt(i,dummy.matrix);wm.setColorAt(i,c.set(s[3]).multiplyScalar(.7+rand()*.55));});
 wm.instanceMatrix.needsUpdate=true;if(wm.instanceColor)wm.userData.base=wm.instanceColor.array.slice();group.add(wm);
 // Neon signs: one merged batch, mounted LOW (below the HUD band) and off the combat lane.
 const hosts=towers.filter(t=>Math.abs(t.x)>2.9&&t.z>-15&&t.h>4.5*flare).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)).slice(0,8);
 const tex=signAtlas(cfg.signs,cfg.signColors),signs=quads(),smear=quads(),white=new THREE.Color('#fff');
 hosts.forEach((t,i)=>{const w=1.9+rand()*1.3,h=w*.42,x=t.x+(rand()-.5)*t.w*.3,y=1.7+rand()*1.35,z=t.z+t.d/2+.06,cell=Math.floor(rand()*8);signs.add([[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],cellUv(cell),white);const sc=new THREE.Color(cfg.signColors[cell%cfg.signColors.length]).multiplyScalar(.5);smear.add([[x-w*.4,.02,z+.4],[x+w*.4,.02,z+.4],[x+w*.55,.02,z+.4+w*1.5],[x-w*.55,.02,z+.4+w*1.5]],[[0,1],[1,1],[1,0],[0,0]],sc);});
 const sg=signs.build(new THREE.MeshBasicMaterial({map:tex,toneMapped:false,fog:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,opacity:.95}));
 const sm=smear.build(new THREE.MeshBasicMaterial({map:gradTexture(),vertexColors:true,toneMapped:false,fog:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
 sm.renderOrder=3;group.add(sg,sm);
 return {group,flicker:sg.material,windows:wm};
}

// Distant skyline layers: pure silhouettes with sparse windows, eaten by fog -> depth.
// Both depth layers share ONE instanced tower mesh and ONE instanced window mesh (2 draws total).
function farLayers(cfg,rand,towerMat=null){
 const group=new THREE.Group(),dummy=new THREE.Object3D(),c=new THREE.Color(),spots=[],towers=[];
 for(const [z0,z1,n,hMax,spread,shade,winP]of [[-19,-38,120,22,1.15,.78,.3],[-36,-72,140,30,1.6,.5,.13]])
  for(let i=0;i<n;i++){const x=(rand()-.5)*90*spread,z=z0+rand()*(z1-z0),w=1.2+rand()*3.4,h=3+Math.pow(rand(),1.4)*hMax,d=1+rand()*3;towers.push({x,z,w,h,d,shade});
   if(winP>0){const cols=Math.max(1,Math.round(w/.85)),rows=Math.max(1,Math.floor(h/1.2));const wc=cfg.windows[Math.floor(rand()*cfg.windows.length)];for(let r=0;r<rows;r++){const rowLit=rand()<winP*2.4;for(let q=0;q<cols;q++){if(!rowLit||rand()>winP*2.6)continue;spots.push([x-w/2+(q+.5)*w/cols,.5+(r+.5)*h/rows,z+d/2+.03,wc]);}}}}
 const tm=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),towerMat||flat('#ffffff'),towers.length);
 towers.forEach((t,i)=>{dummy.position.set(t.x,t.h/2-.05,t.z);dummy.scale.set(t.w,t.h,t.d);dummy.updateMatrix();tm.setMatrixAt(i,dummy.matrix);tm.setColorAt(i,c.set(cfg.tower).multiplyScalar(t.shade).offsetHSL(0,0,rand()*.05));});
 tm.instanceMatrix.needsUpdate=true;group.add(tm);
 if(spots.length){if(spots.length>2600)spots.length=2600;const wm=new THREE.InstancedMesh(new THREE.PlaneGeometry(.18,.3),new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false,fog:true}),spots.length);spots.forEach((s,i)=>{dummy.position.set(s[0],s[1],s[2]);dummy.scale.setScalar(1);dummy.rotation.set(0,0,0);dummy.updateMatrix();wm.setMatrixAt(i,dummy.matrix);wm.setColorAt(i,c.set(s[3]).multiplyScalar(.35+rand()*.5));});wm.instanceMatrix.needsUpdate=true;if(wm.instanceColor)wm.userData.base=wm.instanceColor.array.slice();group.add(wm);group.userData.windows=wm;}
 return group;
}

function backdrop(top,mid,low){const g=new THREE.PlaneGeometry(260,110,1,8),p=g.attributes.position,col=[];const t=new THREE.Color(top),m=new THREE.Color(mid),l=new THREE.Color(low),tmp=new THREE.Color();for(let i=0;i<p.count;i++){const f=(p.getY(i)+55)/110;if(f<.45)tmp.lerpColors(l,m,f/.45);else tmp.lerpColors(m,t,(f-.45)/.55);col.push(tmp.r,tmp.g,tmp.b);}g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,fog:false}));mesh.position.set(0,30,-88);return mesh;}

function groundGrid(cfg){const pos=[],col=[];const gc=new THREE.Color(cfg.grid),lc=new THREE.Color(cfg.neonA),cc=new THREE.Color(cfg.grid).multiplyScalar(.5);
 const line=(x0,z0,x1,z1,cl,s=1)=>{pos.push(x0,.005,z0,x1,.005,z1);col.push(cl.r*s,cl.g*s,cl.b*s,cl.r*s,cl.g*s,cl.b*s);};
 for(let i=-16;i<=16;i++)line(i*2,-30,i*2,16,gc);for(let z=-30;z<=16;z+=2)line(-32,z,32,z,gc);
 for(const x of [-3.6,3.6])line(x,7,x,-30,lc,1.7); // glowing lane lines flanking the fight lane
 line(0,7,0,-30,cc);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 return new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.34,blending:THREE.AdditiveBlending,depthWrite:false}));}

function rainCloud(color,count,slant,rand=Math.random,box=[15,14,6]){const pos=new Float32Array(count*6);for(let i=0;i<count;i++){const x=(rand()-.5)*2*box[0],y=rand()*box[1],z=-12+rand()*(box[2]+12);pos.set([x,y,z,x+slant*.04,y-.42,z],i*6);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));const m=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color,transparent:true,opacity:.4,fog:false}));m.userData={slant,box,speed:9};return m;}

function particles(kind,cfg,count,rand=Math.random){const pos=new Float32Array(count*3),seed=new Float32Array(count*4);for(let i=0;i<count;i++){const a=kind==='ember'?[-16+rand()*32,rand()*8,-11+rand()*9]:[3.5+rand()*6.5,0,-6.5+rand()*4];if(kind==='steam'&&rand()<.5)a[0]*=-1;pos.set(a,i*3);seed.set([a[0],a[2],.5+rand(),rand()*6.28],i*4);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));const m=new THREE.Points(g,new THREE.PointsMaterial({color:kind==='ember'?cfg.neonA:'#9dffcf',size:kind==='ember'?.07:.5,transparent:true,opacity:kind==='ember'?.9:.12,map:dotTexture(),toneMapped:false,fog:false,depthWrite:false,blending:THREE.AdditiveBlending}));m.userData={seed,kind};return m;}

function lavaRiver(){const mat=new THREE.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float time;varying vec2 vUv;void main(){float a=sin(vUv.x*46.+time*1.4+sin(vUv.y*9.+time*.8)*2.)*.5+.5;float b=sin(vUv.x*13.-time*.6+vUv.y*5.)*.5+.5;vec3 c=mix(vec3(1.,.14,.02),vec3(1.,.72,.12),a*.55+b*.45);float edge=smoothstep(0.,.3,vUv.y)*smoothstep(1.,.7,vUv.y);gl_FragColor=vec4(c*(.55+edge*.9),1.);}`,fog:false});mat.toneMapped=false;const m=new THREE.Mesh(new THREE.PlaneGeometry(90,7.5),mat);m.rotation.x=-Math.PI/2;m.position.set(0,.03,-8.2);m.userData.mat=mat;return m;}

function mergeStatic(group){group.updateMatrixWorld(true);return kit.merge(group);}

// Flicker a handful of facade windows every tick: dim or relight in place (base colours cached).
const _flickC=new THREE.Color();
function flickerWindows(wm){const base=wm.userData.base;if(!base||!wm.instanceColor)return;const n=base.length/3;for(let k=0;k<10;k++){const i=Math.floor(Math.random()*n),f=Math.random()<.4?.2+Math.random()*.2:.75+Math.random()*Math.random()*.6;_flickC.setRGB(base[i*3]*f,base[i*3+1]*f,base[i*3+2]*f);wm.setColorAt(i,_flickC);}wm.instanceColor.needsUpdate=true;}
// Low ground-fog banks between the fight lane and the skyline: extra depth layer, one merged draw.
function fogBanks(cfg){const q=quads(),c=new THREE.Color(cfg.fog).multiplyScalar(2.2);for(const [z,y,w,h]of [[-5.5,1,60,2.4],[-10.5,1.7,84,3.4],[-17,2.4,110,4.8]])q.add([[-w/2,y-h/2,z],[w/2,y-h/2,z],[w/2,y+h/2,z],[-w/2,y+h/2,z]],[[0,1],[1,1],[1,0],[0,0]],c);const m=q.build(new THREE.MeshBasicMaterial({map:gradTexture(),vertexColors:true,toneMapped:false,fog:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,opacity:.14}));m.renderOrder=2;return m;}

function acidProps(cfg){const g=new THREE.Group(),dark=flat('#101822'),glowM=neon(cfg.neonA,1.4);for(const s of [-1,1]){const x=s*6.2,z=-4.5-s*1.2;g.add(kit.at(kit.box(1.1,.7,.9,dark),x,.35,z),kit.at(kit.cyl(.13,.13,2.6,8,dark),x+.5,.9,z-.6,0,0,Math.PI/2.3),kit.at(kit.cyl(.16,.2,1.1,8,dark),x-.4,.55,z+.5),kit.at(kit.box(.8,.06,.06,glowM,{bevel:0}),x,.62,z+.46),kit.at(kit.box(.5,.05,.05,glowM,{bevel:0}),x+.15,.3,z+.46));}for(const s of [-1,1]){const x=s*10.5;g.add(kit.at(kit.box(.9,2.6,.9,dark),x,1.3,-7),kit.at(kit.vents(4,.5,.05,.08,flat('#0a0f16')),x,1.4,-6.53),kit.at(kit.box(.95,.07,.07,glowM,{bevel:0}),x,2.45,-6.5));}return mergeStatic(g);}

function stormProps(cfg){const g=new THREE.Group(),dark=flat('#11162a'),glowM=neon(cfg.neonA,1.5);const wires=[];let prev=null;for(let i=0;i<6;i++){const x=-20+i*8,z=-8.5-i%3;g.add(kit.at(kit.box(.34,7.5,.34,dark),x,3.75,z),kit.at(kit.box(2.6,.14,.14,dark),x,5.6,z),kit.at(kit.box(2,.12,.12,dark),x,6.6,z));for(const s of [-1,1]){g.add(kit.at(kit.cyl(.05,.07,.3,6,glowM),x+s*1.1,5.45,z),kit.at(kit.cyl(.05,.07,.3,6,glowM),x+s*.85,6.45,z));}if(prev)for(const s of [-1,1])for(let k=0;k<4;k++){const f0=k/4,f1=(k+1)/4,y0=6.6-Math.sin(f0*Math.PI)*.5,y1=6.6-Math.sin(f1*Math.PI)*.5;wires.push(prev[0]+(x-prev[0])*f0+s*(1.1-f0*.25),y0,prev[1]+(z-prev[1])*f0,prev[0]+(x-prev[0])*f1+s*(1.1-f1*.25),y1,prev[1]+(z-prev[1])*f1);}prev=[x,z];}
 const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));g.add(new THREE.LineSegments(wg,new THREE.LineBasicMaterial({color:'#2a3a66',transparent:true,opacity:.75})));
 // Two billboards near the fight zone, batched into one mesh.
 const tex=signAtlas(cfg.signs,cfg.signColors);const bq=quads();for(const [x,y,w,cell]of [[-8,4.6,3.4,3],[9,5.4,4,0]]){bq.add([[x-w/2,y-w*.25,-7.2],[x+w/2,y-w*.25,-7.2],[x+w/2,y+w*.25,-7.2],[x-w/2,y+w*.25,-7.2]],cellUv(cell),new THREE.Color('#fff'));g.add(kit.at(kit.box(.18,y,.18,dark),x,y/2,-7.3));}
 g.add(bq.build(new THREE.MeshBasicMaterial({map:tex,toneMapped:false,fog:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide})));
 return mergeStatic(g);}

function lavaProps(cfg){const g=new THREE.Group(),dark=flat('#161014'),glowM=neon('#ff7a1a',1.5);for(let i=0;i<5;i++){const x=-14+i*7,z=-9.5-(i%2)*2,h=4+((i*37)%3);g.add(kit.at(kit.cyl(.42,.62,h,10,dark),x,h/2,z),kit.at(kit.cyl(.46,.46,.16,10,glowM),x,h+.05,z));}g.add(kit.at(kit.box(30,.32,.4,dark),0,4.4,-7.4),kit.at(kit.box(.36,4.4,.36,dark),-11,2.2,-7.4),kit.at(kit.box(.36,4.4,.36,dark),11,2.2,-7.4),kit.at(kit.box(30,.05,.06,glowM,{bevel:0}),0,4.62,-7.2));for(const s of [-1,1])g.add(kit.at(kit.box(6,.9,1.1,dark),s*7.5,.45,-5.8),kit.at(kit.box(5.6,.06,.08,glowM,{bevel:0}),s*7.5,.82,-5.25));return mergeStatic(g);}

function buildArena(stage,cfg,mapId){
 const g=new THREE.Group(),rand=kit.rng('arena-'+mapId);
 g.add(backdrop(cfg.bg,cfg.fog,new THREE.Color(cfg.fog).multiplyScalar(1.4).getStyle()));
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,60),flat(cfg.ground));ground.rotation.x=-Math.PI/2;ground.position.set(0,-.01,-8);g.add(ground);g.add(groundGrid(cfg));
 const sheen=new THREE.Mesh(new THREE.PlaneGeometry(18,11),add(cfg.sheen,{map:gradTexture(),opacity:.5}));sheen.rotation.x=-Math.PI/2;sheen.position.set(0,.015,-1);sheen.renderOrder=1;g.add(sheen);
 const towerMat=towerMaterial(cfg);
 const sky=skyline(cfg,rand,1,towerMat);g.add(sky.group);
 const far=farLayers(cfg,rand,towerMat);g.add(far);                    // mid + far skylines (one batch each)
 const banks=fogBanks(cfg);g.add(banks);                              // low fog sheets: one more depth layer
 let rain=null;if(cfg.rain){rain=rainCloud(cfg.rain,150,mapId==='storm'?-2.4:-.5,rand);rain.material.opacity=cfg.rainOp;g.add(rain);}
 let steam=null,embers=null,lava=null,shimmer=null;
 if(mapId==='acid'){steam=particles('steam',cfg,70,rand);g.add(steam);g.add(acidProps(cfg));}
 if(mapId==='storm'){g.add(stormProps(cfg));}
 if(mapId==='lava'){embers=particles('ember',cfg,90,rand);g.add(embers);g.add(lavaProps(cfg));lava=lavaRiver();g.add(lava);shimmer=new THREE.Mesh(new THREE.PlaneGeometry(46,4),add('#ff5a1a',{map:gradTexture(),opacity:.1}));shimmer.position.set(0,2,-7.6);g.add(shimmer);}
 return {group:g,rain,steam,embers,lava,shimmer,flicker:sky.flicker,windows:[sky.windows,far.userData.windows].filter(Boolean),banks};
}

function buildStudio(stage){
 const s=stage.scene;s.background=new THREE.Color('#07071a');s.fog=new THREE.FogExp2('#0b0b22',.02);
 const floor=kit.at(new THREE.Mesh(new THREE.CylinderGeometry(2.45,2.55,.12,64),flat('#17172e')),0,-.06,0);s.add(floor);
 const grid=new THREE.GridHelper(30,40,'#203e5c','#15162e');grid.position.y=-.16;s.add(grid);
 const cyan=neon('#19dfff',2),pink=neon('#ff269f',2);
 const rings=new THREE.Group();for(const [r,m]of [[2.25,cyan],[2.42,pink]])rings.add(kit.at(kit.ring(r,.022,m),0,.012,0,Math.PI/2));for(let i=0;i<12;i++){const a=i*Math.PI/6;rings.add(kit.at(kit.box(.23,.017,.065,i%3===0?pink:cyan,{bevel:0}),Math.cos(a)*2.12,.014,Math.sin(a)*2.12,0,-a,0));}
 // Polish: rim glow, counter-rotating outer dashes, pulsing scan ring, backdrop glow.
 rings.add(kit.at(kit.ring(2.55,.03,neon('#19f0ff',1.2)),0,-.01,0,Math.PI/2));
 const outer=new THREE.Group();for(let i=0;i<8;i++){const a=i*Math.PI/4+.2;outer.add(kit.at(kit.box(.42,.02,.09,i%2?cyan:pink,{bevel:0}),Math.cos(a)*2.95,.01,Math.sin(a)*2.95,0,-a,0));}s.add(outer);
 const scan=kit.at(kit.ring(1.85,.02,add('#19f0ff',{opacity:.35})),0,.05,0,Math.PI/2);s.add(scan);
 const glowDisc=new THREE.Mesh(new THREE.PlaneGeometry(16,9),add('#123a6e',{map:dotTexture(),opacity:.35}));glowDisc.position.set(0,2.6,-7);s.add(glowDisc);
 const beamMat=add('#494cda',{opacity:.03});for(const x of [-3.3,3.3])s.add(kit.at(new THREE.Mesh(new THREE.CylinderGeometry(.16,.5,7,12,1,true),beamMat),x,3.5,-2));
 const rand=kit.rng('stage-studio'),pos=new Float32Array(70*3);for(let i=0;i<70;i++)pos.set([(rand()-.5)*9,rand()*6,(rand()-.5)*7],i*3);const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pos,3));const dust=new THREE.Points(pg,new THREE.PointsMaterial({color:'#7dcfff',size:.03,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false,map:dotTexture()}));s.add(dust);
 return {update(dt,t){rings.rotation.y+=dt*.08;outer.rotation.y-=dt*.05;dust.rotation.y+=dt*.025;scan.scale.setScalar(1+Math.sin(t*1.6)*.06);scan.material.opacity=.25+.15*(Math.sin(t*2.3)*.5+.5);}};
}

function buildTitle(stage){
 const s=stage.scene;s.background=new THREE.Color('#120a2e');s.fog=new THREE.FogExp2('#241238',.018);
 s.add(backdrop('#0e0826','#3d1445','#ff5a2a'));
 const sun=new THREE.Mesh(new THREE.CircleGeometry(6,40),add('#ff6a2a',{opacity:.55}));sun.position.set(0,5.5,-35);s.add(sun);
 const cfg={...MAPS.storm,tower:'#0c0a1e',windows:['#ffb347','#19f0ff','#ff2ea6','#ff8a2a']};
 const sky=skyline(cfg,kit.rng('title'),1.15,towerMaterial({fog:'#241238',fogD:.018}));s.add(sky.group);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,50),flat('#05040c'));ground.rotation.x=-Math.PI/2;ground.position.set(0,-.01,-6);s.add(ground);
 const sheen=new THREE.Mesh(new THREE.PlaneGeometry(20,12),add('#3a1a4a',{map:gradTexture(),opacity:.4}));sheen.rotation.x=-Math.PI/2;sheen.position.set(0,.015,-1);sheen.renderOrder=1;s.add(sheen);
 const trand=kit.rng('title-rain');const rain=rainCloud('#8fb8ff',110,-.6,trand);rain.material.opacity=.22;s.add(rain);
 // Hero light: warm ground pool under the hero mech (ui.js places it at x=-3) + soft glow cards
 // behind it, so the silhouette reads rim-lit against the dusk skyline and the feet sit in light.
 const pool=new THREE.Mesh(new THREE.CircleGeometry(2.6,36),add('#ff8a3a',{map:dotTexture(),opacity:.45}));pool.rotation.x=-Math.PI/2;pool.position.set(-3,.004,0);pool.renderOrder=1;s.add(pool);
 const heroGlow=new THREE.Mesh(new THREE.PlaneGeometry(9,8),add('#ff7a3a',{map:dotTexture(),opacity:.26}));heroGlow.position.set(-4.8,2.5,-4);s.add(heroGlow);
 const rimGlow=new THREE.Mesh(new THREE.PlaneGeometry(6,6),add('#19f0ff',{map:dotTexture(),opacity:.13}));rimGlow.position.set(2.8,3.2,-6);s.add(rimGlow);
 return {update(dt,t){sky.flicker.opacity=.8+.2*(Math.sin(t*11)*.5+.5)*(Math.sin(t*2.7)*.5+.5);const p=rain.geometry.attributes.position;rain.position.y=-(t*2.2)%3;sun.material.opacity=.5+Math.sin(t*.8)*.06;pool.material.opacity=.4+.07*Math.sin(t*1.1);}};
}

export function buildEnv(stage){
 const kind=stage.kind,s=stage.scene;
 const flashMat=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false,fog:false,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.BackSide});
 const dome=new THREE.Mesh(new THREE.SphereGeometry(42,24,16),flashMat);dome.position.set(0,2,-4);dome.visible=false;s.add(dome);
 const env={reflectors:[],flash:(color,o=.8)=>{flashMat.color.set(color);flashMat.opacity=o;dome.visible=true;},map:'acid',surge:0,emberBoost:0};
 if(kind==='studio'){env.sub=buildStudio(stage);return Object.assign(env,{setArena(){},hazard(){env.flash('#19f0ff',.4);},update(dt,t){env.sub.update(dt,t);if(flashMat.opacity>0){flashMat.opacity=Math.max(0,flashMat.opacity-dt*2.4);dome.visible=flashMat.opacity>0;}},reflect(){}});}
 if(kind==='title'){env.sub=buildTitle(stage);return Object.assign(env,{setArena(){},hazard(){env.flash('#ff8a2a',.5);},update(dt,t){env.sub.update(dt,t);if(flashMat.opacity>0){flashMat.opacity=Math.max(0,flashMat.opacity-dt*2.4);dome.visible=flashMat.opacity>0;}},reflect(){}});}
 // arena
 const maps={};for(const id of Object.keys(MAPS)){maps[id]=buildArena(stage,MAPS[id],id);maps[id].group.visible=false;s.add(maps[id].group);}
 env.setArena=id=>{if(!maps[id])id='acid';env.map=id;for(const [k,m]of Object.entries(maps))m.group.visible=k===id;const cfg=MAPS[id];s.background=new THREE.Color(cfg.bg);s.fog=new THREE.FogExp2(cfg.fog,cfg.fogD);for(const m of env.reflectors)m.uniforms.color.value.set(cfg.refl);};
 // Hazards speak the same ink/cel language as combat; the arena light is only a brief accent.
 env.hazard=id=>{if(id!==env.map)env.setArena(id);const cfg=MAPS[env.map];if(env.map==='acid'){env.surge=1;env.flash(cfg.flash,.14);stage.fx('poison',{from:[-1.6,.12,-.35],element:'chem'});stage.fx('poison',{from:[1.6,.12,-.35],element:'chem'});}else if(env.map==='storm'){env.flash(cfg.flash,.28);const x=(kit.rng('hazard'+stage.time)()-.5)*10;stage.fx('lightning',{from:[x,13,-5],to:[x*.3,0,-1],element:'electric'});stage.fx('shockwave',{from:[x*.3,.2,-1],element:'electric'});}else{env.emberBoost=1;env.flash(cfg.flash,.18);stage.fx('shockwave',{from:[0,.2,-.5],element:'thermal',big:true});stage.fx('trail',{from:[-1.3,.2,-.4],element:'thermal'});stage.fx('trail',{from:[1.3,.2,-.4],element:'thermal'});}};
 env.update=(dt,t)=>{const m=maps[env.map],cfg=MAPS[env.map];if(flashMat.opacity>0){flashMat.opacity=Math.max(0,flashMat.opacity-dt*2.6);dome.visible=flashMat.opacity>0;}
  if(env.map==='storm'){env.boltT=(env.boltT??5)-dt;if(env.boltT<=0){env.boltT=5.5+Math.random()*6.5;env.flash(cfg.flash,.45);stage.fx('lightning',{from:[(Math.random()-.5)*18,14,-8],to:[(Math.random()-.5)*12,0,-3],color:'#bfe9ff'});}}
  if(m.rain){env.surge=Math.max(0,env.surge-dt/1.5);const p=m.rain.geometry.attributes.position,sp=m.rain.userData.speed*(1+env.surge*1.5),top=m.rain.userData.box[1];for(let i=0;i<p.count;i+=2){let y=p.getY(i)-sp*dt;if(y<0)y+=top;p.setY(i,y);p.setY(i+1,y-.42);}p.needsUpdate=true;m.rain.material.opacity=cfg.rainOp*(1+env.surge*1.7);}
  if(m.steam)updateParticles(m.steam,dt,1+env.surge,2.6);
  if(m.embers){env.emberBoost=Math.max(0,env.emberBoost-dt/.9);updateParticles(m.embers,dt*(1+env.emberBoost*2),1+env.emberBoost*1.5,8);}
  if(m.lava)m.lava.userData.mat.uniforms.time.value=t;
  if(m.shimmer)m.shimmer.material.opacity=.07+.05*(Math.sin(t*3.1)*.5+.5);
  if(m.banks)m.banks.position.x=Math.sin(t*.045)*2.5;
  env.winT=(env.winT??0)-dt;if(env.winT<=0){env.winT=.38;for(const w of m.windows)flickerWindows(w);}
  m.flicker.opacity=.8+.2*(Math.sin(t*12.7)*.5+.5)*(Math.sin(t*3.3)*.5+.5);};
 env.reflect=rig=>{const geos=[];rig.object.traverse(o=>{if(o.isMesh&&o.userData.rigTransforms&&!o.material.transparent)geos.push(o.geometry);});if(!geos.length)return;const g=mergeGeometries(geos,false);const mat=new THREE.ShaderMaterial({...reflShader,uniforms:{rigged:{value:1},joints:{value:rig.transforms},color:{value:new THREE.Color(MAPS[env.map].refl)},alpha:{value:.38}},transparent:true,depthWrite:false});const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=2;mesh.userData.rigTransforms=rig.transforms;const flip=new THREE.Group();flip.scale.y=-1;flip.add(mesh);rig.object.add(flip);rig.reflector=mat;env.reflectors.push(mat);};
 env.setArena('acid');
 return env;
}

function updateParticles(points,dt,rate,top){const p=points.geometry.attributes.position,seed=points.userData.seed,kind=points.userData.kind;for(let i=0;i<p.count;i++){const x0=seed[i*4],sp=seed[i*4+2],ph=seed[i*4+3];let y=p.getY(i)+dt*sp*rate;if(y>top)y=kind==='ember'?Math.random()*.4:0;p.setY(i,y);p.setX(i,x0+Math.sin(y*(kind==='ember'?1.3:.9)+ph)*(kind==='ember'?.5:.3));}p.needsUpdate=true;}
