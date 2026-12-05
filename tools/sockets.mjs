// Measures every part's sockets from its built geometry and writes the SOCKETS table (src/3d/sockets.js).
//   node tools/sockets.mjs            print the measured table (JSON) and a diff against the checked-in one
//   node tools/sockets.mjs --write    regenerate the block between BEGIN/END GENERATED in src/3d/sockets.js
// Humans never type the numbers: adjust a part's geometry, then run this. The measurement runs in node (esbuild bundle of the
// real builders, tier 0): no browser needed. HEAD_H and FOOT_CLEAR are the contract constants of src/3d/sockets.js.
// Definitions (all in the part's own joint space, static meshes only: horns, antennas, cloth and sway pieces are dynamic and ignored):
//   section(y)  = x/z extent of the plane y through the part's triangles (robust for sparse geometry);
//   ring(lo|hi) = lowest / highest section whose width and depth are both at least a fraction of the part's reference section
//                 (reference = 60th percentile of all section widths/depths), so thin crests, spines and fins never count.
//   head   seat = lowest ring of the helm (chin/jaw rim), top = highest ring (crown without crest/horns); scale = HEAD_H / (top - seat).
//   torso  neck = highest ring of the collar/gorget around the neck opening; shoulder = chest half width / shoulder line (top of the
//          widest band) and the pauldron ball radius; waistY = lowest ring of the torso mass; waist = its half width/depth.
//   legs   beltY = highest ring of the pelvis/belt, length = sole to hip joint (thigh + shin bones + ankle height), hip.x = foot half
//          width + clearance so the feet never collide, foot = sole length/width of the ankle group.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dependencies} from './build-gl.mjs';
import {GEOM} from './geom.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const req=dependencies(),esbuild=req('esbuild');
const entry=path.join(os.tmpdir(),'sockets-entry.js');
fs.writeFileSync(entry,`import * as THREE from 'three';import {part,DIM} from '${root}src/3d/rig.js';import {HEAD_H,FOOT_CLEAR} from '${root}src/3d/sockets.js';
function tris(group){group.updateMatrixWorld(true);const out=[];group.traverse(o=>{if(!o.isMesh||o.userData.dynamic)return;for(let p=o.parent;p;p=p.parent)if(p.userData&&p.userData.dynamic)return;const g=o.geometry,pos=g.attributes.position,idx=g.index,v=new THREE.Vector3(),get=i=>{v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);return [v.x,v.y,v.z];};const n=idx?idx.count:pos.count;for(let i=0;i<n;i+=3){const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;out.push([get(a),get(b),get(c)]);}});return out;}
${GEOM}
const out={};
for(const id of ['h1','h2','h3']){const T=tris(part(id,0).result),S=scan(T),lo=lowest(S,.4,.4),hi=highest(S,.5,.5),sc=HEAD_H/(hi.y-lo.y),band=at(S,lo.y+.04);
 out[id]={seat:{y:r3(lo.y*sc),rx:r3(band.w/2*sc),rz:r3(band.d/2*sc)},top:r3(hi.y*sc),scale:r3(sc)};}
for(const id of ['t1','t2','t3']){const res=part(id,0).result,C=scan(tris(res.chest)),pa=bounds(tris(res.shoulderL));
 const neck=highest(C,.4,.75),nb=at(C,neck.y-.04),waist=lowest(C,.4,.5),wb=at(C,waist.y+.04);
 const maxW=Math.max(...C.rows.map(r=>r.w)),line=highest(C,.7*maxW/C.ref.w,.5),lb=at(C,line.y-.06);
 // pauldron ball: widest section of the shoulder group above the upper-arm sleeve
 const P=scan(tris(res.shoulderL)),top=P.rows.filter(r=>r.y>=-.15),pr=Math.max(...top.map(r=>Math.max(r.w,r.d)))/2;
 out[id]={neck:{y:r3(neck.y),rx:r3(nb.w/2),rz:r3(nb.d/2)},shoulder:{x:r3(Math.max(lb.w,maxW*.96)/2),y:r3(line.y),z:r3(lb.cz),r:r3(pr)},waistY:r3(waist.y),waist:{rx:r3(wb.w/2),rz:r3(wb.d/2)}};}
for(const id of ['l1','l2','l3']){const res=part(id,0).result,H=scan(tris(res.hips)),A=scan(tris(res.ankleL)),Th=scan(tris(res.hipL));
 const belt=highest(H,.5,.5),bb=at(H,belt.y-.04),sole=A.b.y0,footHalf=Math.max(Math.abs(A.b.x0),Math.abs(A.b.x1)),thTop=Th.rows[Th.rows.length-1];
 out[id]={hip:{x:r3(footHalf+FOOT_CLEAR),y:0,r:r3(Math.max(...Th.rows.filter(r=>r.y>=thTop.y-.2).map(r=>Math.max(r.w,r.d)))/2)},beltY:r3(belt.y),waist:{rx:r3(bb.w/2),rz:r3(bb.d/2)},length:r3(DIM.thigh+DIM.shin-sole),foot:{len:r3(A.b.z1-A.b.z0),w:r3(A.b.x1-A.b.x0)}};}
console.log(JSON.stringify(out));
`);
const {outputFiles}=await esbuild.build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',target:'es2020',nodePaths:[path.join(os.homedir(),'.cache/mecha-nfc-build','node_modules')],logLevel:'error'});
const logs=[],old=console.log;console.log=s=>logs.push(s);
try{const mod={exports:{}};new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,req);}finally{console.log=old;}
const table=JSON.parse(logs[logs.length-1]);
const file=path.join(root,'src/3d/sockets.js');
const fmt=v=>JSON.stringify(v).replace(/"([a-zA-Z]+)":/g,'$1:');
const block=Object.entries(table).map(([id,v])=>' '+id+':'+fmt(v)).join(',\n');
const src=fs.readFileSync(file,'utf8'),begin='/* BEGIN GENERATED sockets (tools/sockets.mjs --write) */',end='/* END GENERATED */';
const i=src.indexOf(begin),j=src.indexOf(end);
if(i<0||j<0)throw Error('markers missing in src/3d/sockets.js');
const next=src.slice(0,i+begin.length)+'\nexport const SOCKETS={\n'+block+'\n};\n'+src.slice(j);
if(process.argv.includes('--write')){if(next!==src)fs.writeFileSync(file,next);console.log(JSON.stringify({written:file,changed:next!==src}));}
else{console.log(JSON.stringify(table,null,1));console.log(JSON.stringify({upToDate:next===src}));}
