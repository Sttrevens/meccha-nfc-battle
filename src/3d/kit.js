import * as THREE from 'three';
import {auraMaterial} from './toon.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const at=(o,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{o.position.set(x,y,z);o.rotation.set(rx,ry,rz);return o;};
function bevelGeometry(w,h,d,b){
  const a=[w/2,h/2,d/2],p=[];
  const face=vs=>{for(let i=1;i<vs.length-1;i++)p.push(...vs[0],...vs[i],...vs[i+1]);};
  // Six face quads, twelve chamfer quads, eight corner triangles.
  const push=vs=>{const n=new THREE.Vector3().subVectors(new THREE.Vector3(...vs[1]),new THREE.Vector3(...vs[0])).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...vs[2]),new THREE.Vector3(...vs[0])));const c=vs.reduce((s,v)=>s.add(new THREE.Vector3(...v)),new THREE.Vector3());if(n.dot(c)<0)vs.reverse();face(vs);};
  for(let axis=0;axis<3;axis++)for(const s of [-1,1]){const u=(axis+1)%3,v=(axis+2)%3;push([[-1,-1],[1,-1],[1,1],[-1,1]].map(([su,sv])=>{let q=[0,0,0];q[axis]=s*a[axis];q[u]=su*(a[u]-b);q[v]=sv*(a[v]-b);return q;}));}
  for(let axis=0;axis<3;axis++)for(const su of [-1,1])for(const sv of [-1,1]){const u=(axis+1)%3,v=(axis+2)%3;push([[-1,0],[1,0],[1,1],[-1,1]].map(([s,k])=>{let q=[0,0,0];q[axis]=s*(a[axis]-b);q[u]=su*(a[u]-(k?b:0));q[v]=sv*(a[v]-(k?0:b));return q;}));}
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])push([0,1,2].map(i=>[x*(a[0]-(i===0?0:b)),y*(a[1]-(i===1?0:b)),z*(a[2]-(i===2?0:b))]));
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();return g;
}
export const box=(w,h,d,mat,{bevel=.035}={})=>new THREE.Mesh(bevel?bevelGeometry(w,h,d,Math.min(bevel,w/3,h/3,d/3)):new THREE.BoxGeometry(w,h,d).toNonIndexed(),mat);
export function plate(points,depth,mat){const shape=points?.type==='Shape'?points:new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1});g.translate(0,0,-depth/2);return new THREE.Mesh(g,mat);}
export const cyl=(rTop,rBot,h,seg=12,mat)=>new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBot,h,seg,1,false),mat);
export const ring=(r,t,m)=>new THREE.Mesh(new THREE.TorusGeometry(r,t,6,28),m);
export function vents(n,w,h,gap,m){const g=new THREE.Group();for(let i=0;i<n;i++)g.add(at(box(w,h,.035,m,{bevel:0}),0,(i-(n-1)/2)*(h+gap),0));return g;}
export const bolt=(m)=>at(cyl(.035,.035,.02,6,m),0,0,0,Math.PI/2);
export const fin=(len,w,t,m)=>plate([[0,0],[w,0],[w*.4,len],[0,len*.65]],t,m);
export function merge(group){
  group.updateMatrixWorld(true);const batches=new Map(),remove=[];const inv=group.matrixWorld.clone().invert();
  group.traverse(o=>{if(!o.isMesh||o.userData.dynamic)return;for(let p=o.parent;p&&p!==group;p=p.parent)if(p.userData.dynamic)return;const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();for(const k of Object.keys(geo.attributes))if(k!=='position'&&k!=='normal')geo.deleteAttribute(k);geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));if(!batches.has(o.material))batches.set(o.material,[]);batches.get(o.material).push(geo);remove.push(o);});
  for(const o of remove){o.removeFromParent();o.geometry.dispose();}
  for(const [m,geos]of batches){const g=mergeGeometries(geos,false);group.add(new THREE.Mesh(g,m));geos.forEach(x=>x.dispose());}return group;
}
export function aura(object,color,tier,sharedMaterial,withSparks=true){if(!tier)return object;const gs=[];object.updateMatrixWorld(true);const inv=object.matrixWorld.clone().invert();object.traverse(o=>{if(o.isMesh&&!o.userData.dynamic){const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));gs.push(g);}});if(gs.length){const mesh=new THREE.Mesh(mergeGeometries(gs,false),sharedMaterial||auraMaterial(color,tier));mesh.scale.setScalar(1.035+tier*.012);mesh.userData.dynamic=true;mesh.userData.rigid=true;object.add(mesh);gs.forEach(g=>g.dispose());}if(tier===2&&withSparks)sparks(object,color,tier);return object;}
export function sparks(parent,color,tier){if(tier<2)return;const g=new THREE.Group(),m=new THREE.MeshBasicMaterial({color,blending:THREE.AdditiveBlending});for(let i=0;i<4;i++){const a=i*Math.PI/2;g.add(at(new THREE.Mesh(new THREE.OctahedronGeometry(.027),m),Math.cos(a)*.45,.1+i*.12,Math.sin(a)*.45));}merge(g);g.userData.dynamic=true;g.userData.spin=1;parent.add(g);return g;}
export function rng(seed=1){let x=typeof seed==='string'?[...seed].reduce((a,c)=>a*31+c.charCodeAt(0),7):seed;return()=>{x=Math.imul(x,1664525)+1013904223|0;return(x>>>0)/4294967296;};
}
// R2-C2 weapon helpers (wp-prefixed, additive).
export function wpCable(points,r,mat,seg=5){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(8,points.length*5),r,seg,false),mat);}
export function wpCoil(r,len,turns,mat,tubeR=.018){const n=turns*7,pts=[];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2*turns;pts.push(new THREE.Vector3(Math.cos(a)*r,(i/n-.5)*len,Math.sin(a)*r));}return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),n,tubeR,5,false),mat);}
// Hero grip that sits inside the fist: steel core, dark wrap bands, pommel + trim ring below the hand, optional trigger guard.
export function wpGrip(m,{top=.16,bottom=-.36,trigger=false}={}){const g=new THREE.Group(),len=top-bottom,cy=(top+bottom)/2;
 g.add(at(box(.135,len,.135,m.steel),0,cy,0));
 for(const y of [top-.06,cy,bottom+.08])g.add(at(box(.15,.045,.15,m.dark,{bevel:.02}),0,y,0));
 g.add(at(box(.17,.08,.17,m.dark),0,bottom-.02,0),at(cyl(.09,.11,.05,8,m.trim),0,bottom+.045,0));
 if(trigger)g.add(at(box(.03,.1,.04,m.dark,{bevel:.01}),0,top-.08,.1,-.15),at(plate([[.0,-.09],[.1,-.09],[.12,.02],[.1,.05],[.02,0]],.025,m.dark),0,top-.02,.1));
 return g;}
export function finish(g,ctx){merge(g);const color=ctx.mat.glow.uniforms.base.value;if(ctx.tier&&!ctx.auraMat)ctx.auraMat=auraMaterial(color,ctx.tier);aura(g,color,ctx.tier,ctx.auraMat,!ctx.sparked);ctx.sparked=true;return g;}
// Shared dynamic-FX builders (mesh families and weapons). All per-frame hooks below allocate nothing.
export const scaled=(s,...o)=>{const g=new THREE.Group();g.scale.set(s[0],s[1],s[2]);g.add(...o);return g;}; // static scaled sub-group, baked by finish()
// Jagged lightning-arc strip running +X, len long, h tall, t thick.
export function arc(len,h,t,mat){const z=[[0,0],[.16,.55],[.34,.15],[.5,.8],[.68,.2],[.86,.55],[1,0]];
 return plate(z.map(([x,y])=>[x*len-len/2,y*h]).concat(z.slice().reverse().map(([x,y])=>[x*len-len/2,y*h-.05])),t,mat);}
// Cheap lightning flicker for a mesh with userData.phase: visible while the beat product exceeds thr, scale base +- amp.
export const flicker=(thr=-.5,base=.88,amp=.32)=>(dt,t,x)=>{const p=x.userData.phase;x.visible=Math.sin(t*31+p)*Math.sin(t*17+p*2.3)>thr;x.scale.setScalar(base+amp*Math.abs(Math.sin(t*13+p)));};
// Merge same-material pieces into one dynamic mesh group (kept out of static merges, rigid batches and the aura shell).
export function dyn(parent,pieces,flags={}){const g=new THREE.Group();g.add(...pieces);merge(g);for(const o of g.children)o.userData.dynamic=true;Object.assign(g.userData,{dynamic:true},flags);parent.add(g);return g;}
// One merged additive particle mesh, positions rewritten per frame. spots: [x, y, z, phase, rise, size, speed, drift]
export function particles(spots,color){
 const N=spots.length,unit=new THREE.OctahedronGeometry(1,0).attributes.position.array,U=unit.length,geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*U),3));
 const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,fog:false}));
 mesh.frustumCulled=false;mesh.userData.dynamic=true;
 mesh.userData.update=(dt,t)=>{const a=geo.attributes.position.array;
  for(let i=0;i<N;i++){const s=spots[i],f=(t*s[6]+s[3])%1,sc=s[5]*Math.sin(Math.PI*Math.min(1,f*1.15)),ox=s[0]+Math.sin(t*2+s[3]*9)*s[7],oy=s[1]+f*s[4],oz=s[2]+Math.cos(t*1.7+s[3]*7)*s[7];
   for(let v=0;v<U;v+=3){const b=i*U+v;a[b]=ox+unit[v]*sc;a[b+1]=oy+unit[v+1]*sc;a[b+2]=oz+unit[v+2]*sc;}}
  geo.attributes.position.needsUpdate=true;};
 return mesh;}
