import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as kit from './kit.js';
import {materials,auraMaterial} from './toon.js';
import {elementFor} from './palette.js';
import {heads} from './parts/heads.js';
import {torsos} from './parts/torsos.js';
import {legs} from './parts/legs.js';
import {weapons} from './parts/weapons.js';
import {isMeshPart} from './parts/meshset.js';
import {solve,NECK_GAP,WEAPON_FIT,FINE} from './sockets.js';
// Per-frame part hooks (additive convention): a mesh/group may set userData.spin (rad/s about local Z),
// userData.pulse (fast scale flicker), or userData.update = (dt, time, object) => {} for custom cheap motion
// (e.g. t2 lightning arcs). Hooks must not allocate per frame. Dynamic hooks need userData.dynamic = true
// so kit.merge / Rig.batch leave the node live under its joint.
// Heroic proportions (V7, ~7.5 heads): hip joint =52% of height H (3.47 to the helm crown), thigh = shin = .83,
// neck visible, shoulders (pauldrons included) ~.36 H, head ~.135 H. Soles y=0: ankle .16 + shin .83 + thigh .83 = hips 1.82.
// Waist 1.92, chest 2.30, shoulders 2.80 (x=+-.38), neck 2.96, head joint 3.22; helm crown ~3.47, crests/horns ~3.75.
// DIM is the chassis (bones and the fallback when a slot is empty). Everything that depends on a part (leg length, torso height, neck,
// shoulders, helm scale) is solved from the measured sockets in sockets.js (contract: SOCKETS.md), never typed here.
export const DIM=Object.freeze({hips:1.82,hipX:.23,thigh:.83,shin:.83,ankle:.16,waist:.1,chest:.38,shoulderX:.38,shoulderY:.5,upperArm:.5,forearm:.46,hand:.28,neck:.52,head:.26});
export const JOINTS=['root','hips','waist','chest','neck','head','shoulderL','shoulderR','elbowL','elbowR','wristL','wristR','handL','handR','hipL','hipR','kneeL','kneeR','ankleL','ankleR'];
export const poses={
 idle:{shoulderL:[0,0,.16],shoulderR:[0,0,-.16],handR:[-1.05,0,0]},
 guard:{shoulderL:[-1.1,0,-.55],shoulderR:[-.95,0,.5],elbowL:[-1,0,0],elbowR:[-.8,0,0],chest:[.05,.15,0]},
 meleeWind:{chest:[0,-.5,0],shoulderR:[-.65,-.9,-.8],elbowR:[-1.2,0,0],hipL:[-.12,0,0],handR:[-.5,0,.4]},
 meleeStrike:{chest:[.1,.5,0],shoulderR:[-1.5,.55,.15],elbowR:[-.12,0,0],hipR:[-.2,0,0],handR:[0,0,0]},
 aim:{shoulderR:[-1.5,0,-.05],elbowR:[-.2,0,0],shoulderL:[-1.05,0,-.35],elbowL:[-.7,0,0],handR:[1.05,0,0]},
 cast:{shoulderR:[-2.6,0,-.2],shoulderL:[-.6,0,.8],elbowR:[-.3,0,0],handR:[0,0,0],chest:[-.1,0,0]},
 hit:{chest:[-.46,0,.3],waist:[-.18,0,.08],shoulderL:[.55,0,.72],shoulderR:[.55,0,-.72],kneeL:[.34,0,0],kneeR:[.26,0,0],head:[.34,0,-.18]},
 ko:{root:[-1.35,0,.16],hipL:[-.5,0,0],hipR:[-.4,0,0],kneeL:[.8,0,0],shoulderR:[.1,0,-.8]},
 victory:{shoulderL:[.35,0,.5],shoulderR:[-1.95,0,-.35],elbowR:[-.3,0,0],chest:[-.1,.15,0],head:[-.14,0,0]}
};
const timelines={guard:[[0,'idle'],[.25,'guard'],[.72,'guard'],[1,'idle']],melee:[[0,'idle'],[.32,'meleeWind'],[.51,'meleeStrike'],[1,'idle']],ranged:[[0,'idle'],[.35,'aim'],[.6,'aim'],[1,'idle']],cast:[[0,'idle'],[.45,'cast'],[.75,'cast'],[1,'idle']],hit:[[0,'idle'],[.15,'hit'],[.46,'hit'],[1,'idle']],ko:[[0,'idle'],[1,'ko']],victory:[[0,'idle'],[1,'victory']],equip:[[0,'idle'],[.5,'guard'],[1,'idle']]};
const durations={guard:.5,melee:.75,ranged:.6,cast:.9,hit:.4,ko:.85,victory:.7,equip:.45};
// Weapon classes (mirror core.js kinds): melee blades keep theatrical raised casts; ranged/special
// weapons get aim assist — the muzzle is rotated onto the opponent in aim/cast, and melee blades at the strike frame.
const WEAPON_KIND={w1:'melee',w2:'melee',w3:'melee',w4:'ranged',w5:'ranged',w6:'ranged',w7:'special',w8:'special',w9:'special'};
const ASSIST={melee:{meleeStrike:.9},ranged:{aim:1,cast:1},special:{aim:1,cast:1}};
// Scratch objects for the aim assist (no per-frame allocation).
const _qI=new THREE.Quaternion(),_qO=new THREE.Quaternion(),_qP=new THREE.Quaternion(),_qD=new THREE.Quaternion(),_vH=new THREE.Vector3(),_vT=new THREE.Vector3(),_vD=new THREE.Vector3(),_vC=new THREE.Vector3(),_Z=new THREE.Vector3(0,0,1);
// Root translation keys [u, amount] along faceDir (+ toward opponent, - away). Lunge only during melee strike.
const rootMotion={melee:[[0,0],[.3,-.12],[.51,.66],[.66,.66],[1,0]],ranged:[[0,0],[.42,0],[.56,-.18],[1,0]],hit:[[0,0],[.15,-.52],[.46,-.4],[1,0]],cast:[[0,0],[.4,-.1],[.8,-.1],[1,0]],guard:[[0,0],[.25,-.07],[.75,-.07],[1,0]],ko:[[0,0],[.3,-.34],[1,-.62]]};
// Clip-driven root squash (scale.y of the root joint): hit compresses on impact then overshoots back.
const squash={hit:[[0,1],[.15,.82],[.42,1.07],[1,1]]};
// One toon material set per element/tier, shared across parts and rigs (batching + program reuse).
const matCache=new Map();
function matsFor(element,tier,fine=0){const key=element+':'+tier+(fine?':f'+fine:'');let m=matCache.get(key);if(!m){m=materials(element,tier,fine);for(const r of Object.values(m))r.userData.shared=true;matCache.set(key,m);}return m;}
export function part(id,tier=0){const element=elementFor(id),mat=matsFor(element,tier,isMeshPart(id)?FINE[id[0]]:0),ctx={kit,DIM,mat,tier,rng:kit.rng(id),id,element};if(tier){ctx.auraMat=matCache.get(element+':'+tier+':aura')||(()=>{const m=auraMaterial(mat.glow.uniforms.base.value,tier);m.userData.shared=true;matCache.set(element+':'+tier+':aura',m);return m;})();}const builder=({...heads,...torsos,...legs,...weapons})[id];if(!builder)throw new Error('Unknown part: '+id);const result=builder(ctx);return {result,mat};}
export function dispose(object){const gs=new Set(),ms=new Set();object.traverse(o=>{if(o.geometry)gs.add(o.geometry);const m0=o.material;if(m0)for(const m of Array.isArray(m0)?m0:[m0])if(!m.userData||!m.userData.shared)ms.add(m);});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());}
export function tierFor(level){return level>=5?2:level>=3?1:0;}
export class Rig{
 constructor(build,levels={},opts={}){this.object=new THREE.Group();this.joints={};this.parts={};this.animState=null;this.pose=opts.pose||'idle';this.spin=opts.spin;this.phase=0;this.hold=0;this.baseY=0;this.faceDir=new THREE.Vector3(0,0,1);this.rootOff=0;this.wkind=WEAPON_KIND[build.weapon]||'melee';this.aimDist=3.6;
 const add=(name,parent,x=0,y=0,z=0)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);this.joints[name]=g;if(parent)this.joints[parent].add(g);else this.object.add(g);return g;};
 const S=solve(build,DIM);this.sockets=S;
 add('root');add('hips','root',0,S.hips);add('waist','hips',0,S.waist);add('chest','waist',0,S.chest);add('neck','chest',0,S.neck);add('head','neck',0,S.head);add('backMount','chest',0,0,-.35);add('core','chest',0,0,.28);
 for(const side of ['L','R']){const s=side==='L'?1:-1;add('shoulder'+side,'chest',s*S.shoulder.x,S.shoulder.y,S.shoulder.z);add('elbow'+side,'shoulder'+side,0,-DIM.upperArm);add('wrist'+side,'elbow'+side,0,-DIM.forearm);add('hand'+side,'wrist'+side,0,-.1);add('hip'+side,'hips',s*S.hipX);add('knee'+side,'hip'+side,0,-DIM.thigh);add('ankle'+side,'knee'+side,0,-DIM.shin);add('eye'+side,'head',s*.08,0,.2);}
 const m=materials('electric').steel;if(opts.frame!==false){{const nh=.36+NECK_GAP,nc=(NECK_GAP+.06-.3)/2;this.joints.neck.add(kit.at(kit.cyl(.075,.085,nh,10,m),0,nc),kit.at(kit.cyl(.025,.025,nh-.04,8,m),.1,nc,0,0,0,-.1),kit.at(kit.cyl(.025,.025,nh-.04,8,m),-.1,nc,0,0,0,.1),kit.at(kit.cyl(.1,.12,.08,10,m),0,NECK_GAP*.5));}this.joints.waist.add(kit.box(.28,.22,.24,m));
 for(const name of JOINTS.filter(x=>/^(shoulder|elbow|hip[LR]|knee)/.test(x)))this.joints[name].add(new THREE.Mesh(new THREE.IcosahedronGeometry(name.startsWith('shoulder')?.14:name.startsWith('hip')?.12:.1,1),m));
 for(const side of ['L','R'])this.joints['wrist'+side].add(kit.cyl(.09,.1,.14,10,m));
 if(typeof opts.frame==='string'){const remove=[];this.object.traverse(o=>{if(o.isMesh){const name=o.parent.name,keep=opts.frame==='torso'?/^(neck|waist|shoulder|elbow|wrist)/.test(name):/^(hip[LR]|knee|ankle)/.test(name);if(!keep)remove.push(o);}});for(const o of remove){o.geometry.dispose();o.removeFromParent();}}
 }
 // The weapon wrapper is its own palette slot (weaponRoot) so KO debris can drop it from the hand; it is named like the hand so per-bone tools (conformance, proportions) still group it there.
 this.build={...build};for(const slot of ['head','torso','legs','weapon']){if(opts.visibleSlots&&opts.visibleSlots[slot]===false)continue;const id=build[slot];if(!id)continue;const {result}=part(id,tierFor(levels[id]||1));this.parts[slot]=result;
 if(result.isObject3D){if((slot==='head'&&S.headScale!==1)||slot==='weapon'){const w=new THREE.Group();w.scale.setScalar(slot==='weapon'?WEAPON_FIT:S.headScale);w.add(result);if(slot==='weapon'){this.weaponRoot=w;w.name='handR';}this.joints[slot==='weapon'?'handR':'head'].add(w);}else this.joints[slot==='weapon'?'handR':'head'].add(result);}else for(const [joint,g]of Object.entries(result))this.joints[joint].add(g);}
 this.update(0,0);if(opts.batch!==false)this.batch();
 }
 batch(){
 // Rigid skinning: one mesh per material, while Group joints remain the API authority.
 this.bones=Object.values(this.joints);if(this.weaponRoot)this.bones.push(this.weaponRoot);this.transforms=Array.from({length:32},()=>new THREE.Matrix4());this.boundParts=[];this.object.updateMatrixWorld(true);const batches=new Map(),remove=[];
 this.object.traverse(o=>{if(!o.isMesh||(o.userData.dynamic&&!o.userData.rigid))return;for(let p=o.parent;p&&p!==this.object;p=p.parent)if(p.userData.dynamic)return;
 let joint=o.parent;while(joint&&!this.bones.includes(joint))joint=joint.parent;if(!joint)return;
 const index=this.bones.indexOf(joint),g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);
 const matrix=new THREE.Matrix4().multiplyMatrices(joint.matrixWorld.clone().invert(),o.matrixWorld);g.applyMatrix4(matrix);
 if(matrix.determinant()<0)for(const attr of Object.values(g.attributes))for(let i=0;i<attr.count;i+=3)for(let j=0;j<attr.itemSize;j++){const a=(i+1)*attr.itemSize+j,b=(i+2)*attr.itemSize+j,v=attr.array[a];attr.array[a]=attr.array[b];attr.array[b]=v;}
 g.computeBoundingBox();this.boundParts.push({joint,box:g.boundingBox.clone()});
 g.setAttribute('rigIndex',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(index),1));
 if(!batches.has(o.material))batches.set(o.material,[]);batches.get(o.material).push(g);remove.push(o);
 });
 for(const o of remove){o.geometry.dispose();o.removeFromParent();}
 for(const [mat,gs]of batches){mat.uniforms.rigged.value=1;mat.uniforms.joints.value=this.transforms;const mesh=new THREE.Mesh(mergeGeometries(gs,false),mat);mesh.frustumCulled=false;mesh.userData.rigTransforms=this.transforms;this.object.add(mesh);gs.forEach(g=>g.dispose());}
 this.object.userData.getBounds=()=>this.getBounds();this.updateTransforms();
 }
 getBounds(){this.object.updateMatrixWorld(true);const box=new THREE.Box3();for(const item of this.boundParts)box.union(item.box.clone().applyMatrix4(item.joint.matrixWorld));return box;}
 updateTransforms(){if(!this.transforms)return;this.object.updateMatrixWorld(true);const inverse=this.object.matrixWorld.clone().invert();for(let i=0;i<this.bones.length;i++)this.transforms[i].multiplyMatrices(inverse,this.bones[i].matrixWorld);}
 // Rotate handR so the equipped weapon's +Z (muzzle axis) points at the opponent's chest,
 // preserving the pose's roll. weight blends between the posed and the corrected orientation.
 pointWeapon(w){const hand=this.joints.handR;if(!hand)return;
  this.object.updateMatrixWorld(true);
  _vH.setFromMatrixPosition(hand.matrixWorld);this.object.worldToLocal(_vH);
  _vT.copy(this.faceDir).multiplyScalar(this.aimDist||3.6);_vT.y=2.35;
  _vD.subVectors(_vT,_vH).normalize();if(_vD.lengthSq()<.5)return;
  hand.getWorldQuaternion(_qO);_qI.copy(this.object.quaternion).invert();_qO.premultiply(_qI); // object-space hand orientation
  _vC.copy(_Z).applyQuaternion(_qO).normalize();
  _qD.setFromUnitVectors(_vC,_vD);_qO.premultiply(_qD);
  hand.parent.getWorldQuaternion(_qP).premultiply(_qI).invert().multiply(_qO); // to wrist-local
  hand.quaternion.slerp(_qP,w);}
 animate(name,opts={}){if(this.animState){this.animState.resolve();this.animState=null;}if(name==='idle'){this.pose='idle';return Promise.resolve();}const duration=(durations[name]||.5)/Math.max(.1,opts.speed||1);return new Promise(resolve=>{this.animState={name,elapsed:0,duration,resolve,onHit:opts.onHit,hit:false};});}
 update(dt,time){if(this.frozen){this.animState?.resolve();this.animState=null;return;}if(this.hold>0){this.hold-=dt;return;}let a=this.pose,b=this.pose,f=0,anim=this.animState,rv=0,u=0;
 if(anim){anim.elapsed+=dt;u=Math.min(1,anim.elapsed/anim.duration);const tl=timelines[anim.name]||timelines.equip;for(let i=1;i<tl.length;i++)if(u<=tl[i][0]){a=tl[i-1][1];b=tl[i][1];f=(u-tl[i-1][0])/(tl[i][0]-tl[i-1][0]);f=f*f*(3-2*f);break;}const rk=rootMotion[anim.name];if(rk){rv=rk[rk.length-1][1];for(let i=1;i<rk.length;i++)if(u<=rk[i][0]){const q=(u-rk[i-1][0])/(rk[i][0]-rk[i-1][0]),e=q*q*(3-2*q);rv=rk[i-1][1]+(rk[i][1]-rk[i-1][1])*e;break;}this.rootOff=rv;}if(!anim.hit&&u>=(anim.name==='cast'?.65:anim.name==='ranged'?.48:.49)){anim.hit=true;try{anim.onHit?.();}catch{}if(anim.name==='melee')this.hold=.065;}
 if(u===1){a=b=anim.name==='ko'?'ko':anim.name==='victory'?'victory':'idle';this.pose=b;anim.resolve();this.animState=null;}}
 else if(this.pose==='ko')rv=rootMotion.ko[rootMotion.ko.length-1][1];
 const ls=this.lungeScale||1;
 this.joints.root.position.x=this.faceDir.x*rv*ls;this.joints.root.position.z=this.faceDir.z*rv*ls;
 const sq=anim&&squash[anim.name];let sy=1;if(sq){sy=sq[sq.length-1][1];for(let i=1;i<sq.length;i++)if(u<=sq[i][0]){const q=(u-sq[i-1][0])/(sq[i][0]-sq[i-1][0]),se=q*q*(3-2*q);sy=sq[i-1][1]+(sq[i][1]-sq[i-1][1])*se;break;}}
 this.joints.root.scale.y=sy;
 for(const name of JOINTS){const v=poses[a]?.[name]||poses.idle[name]||[0,0,0],w=poses[b]?.[name]||poses.idle[name]||[0,0,0];this.joints[name].rotation.set(v[0]+(w[0]-v[0])*f,v[1]+(w[1]-v[1])*f,v[2]+(w[2]-v[2])*f);}
 // Aim assist: ranged/special weapons track the opponent through aim/cast (cast also lowers the
 // raised arm into a braced-fire stance); melee blades point through the opponent at the strike frame.
 const aw=ASSIST[this.wkind]||{},aww=(aw[a]||0)+((aw[b]||0)-(aw[a]||0))*f;
 if(aww>.01&&this.parts.weapon){if(this.wkind!=='melee'){const cw=(a==='cast'?1-f:0)+(b==='cast'?f:0);if(cw>0)this.joints.shoulderR.rotation.x+=1.35*cw;}this.pointWeapon(Math.min(1,aww));}
 this.joints.root.position.y=this.baseY+(this.pose==='ko'? .12:Math.sin(time*1.9)*.018);this.joints.chest.scale.y=1+Math.sin(time*1.9)*.008;
 if(this.spin)this.object.rotation.y+=dt*(typeof this.spin==='number'?this.spin:.25);
 this.object.traverse(o=>{if(o.userData.spin)o.rotation.z+=dt*o.userData.spin;if(o.userData.pulse)o.scale.setScalar(1+Math.sin(time*15)*.025);if(o.userData.update)o.userData.update(dt,time,o);});
 this.updateTransforms();
 if(anim?.name==='equip'){const f=1-Math.min(1,anim.elapsed/anim.duration);for(const r of Object.values(this.parts)){for(const g of r.isObject3D?[r]:Object.values(r))g.scale.setScalar(1+Math.sin(f*Math.PI)*.09);}}
 }
}
