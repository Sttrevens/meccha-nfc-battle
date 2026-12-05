import * as THREE from 'three';
import {palettes,venomTweaks} from './palette.js';
export const clock = {value:0};
export const pxScale = {value:1};
// Per-stage rim multiplier (only one stage renders at a time; stage.update sets it).
export const rimBoost = {value:1};
export const vertexShader = `attribute float rigIndex;uniform float rigged;uniform mat4 joints[32];varying vec3 vN; varying vec3 vV; varying vec3 vWorld;
void main(){mat4 joint=mat4(1.);if(rigged>.5)joint=joints[int(rigIndex)];vec4 local=joint*vec4(position,1.);vec4 p=modelViewMatrix*local;vN=normalize(normalMatrix*mat3(joint)*normal);vV=-p.xyz;vWorld=(modelMatrix*local).xyz;gl_Position=projectionMatrix*p;}`;
const fragmentShader = `uniform vec3 base;uniform vec3 shadowTint;uniform float emissive;uniform float tier;uniform float time;uniform vec3 rim;uniform float pxScale;uniform float rimBoost;uniform vec3 sideRim;uniform float fine;uniform vec3 heat;varying vec3 vN;varying vec3 vV;varying vec3 vWorld;
void main(){vec3 n=normalize(vN),v=normalize(vV);vec3 keyDir=normalize(vec3(-.6,.85,1.2));float d=dot(n,keyDir);
float k=0.,w=0.,mf=0.;if(fine>0.){mf=fine*smoothstep(.007,.009,.5*(length(dFdx(vWorld))+length(dFdy(vWorld))));k=mf*max(smoothstep(.07,.3,length(fwidth(n))),.45);w=mf*fwidth(d)*1.5;}
float band=d>.65?1.:(d>.28?.66:.34);vec3 c=base*band;
if(fine>0.){float s1=smoothstep(.28-w,.28+w+.001,d),s2=smoothstep(.65-w,.65+w+.001,d),s3=smoothstep(-.1-w,-.1+w+.001,d);vec3 sh=base*mix(.24,.32,s3)*mix(shadowTint*shadowTint,shadowTint,s3);vec2 p=vec2(gl_FragCoord.x+gl_FragCoord.y,gl_FragCoord.y-gl_FragCoord.x)*.7071;float dm=1.-smoothstep(.22,.33,length(fract(p/(5.5*pxScale))-.5));sh*=1.-mix(.5,.32,s3)*dm*(1.-k);c=mix(sh,base*(.66+.34*s2),s1);}
else if(d<=.28){float core=step(d,-.1);c=base*(core>0.?.24:.32)*mix(shadowTint,shadowTint*shadowTint,core);vec2 p=vec2(gl_FragCoord.x+gl_FragCoord.y,gl_FragCoord.y-gl_FragCoord.x)*.7071;float dm=1.-smoothstep(.22,.33,length(fract(p/(5.5*pxScale))-.5));c*=1.-mix(.32,.5,core)*dm;}
float fres=pow(1.-max(dot(n,v),0.),mix(2.2,3.8,mf));vec3 rimC=max(dot(n,normalize(vec3(-1.,.3,-.5))),0.)*vec3(.05,.83,1.)+max(dot(n,normalize(vec3(1.,.32,-.45))),0.)*vec3(1.,.05,.66)+max(dot(n,normalize(vec3(0.,.35,-1.))),0.)*vec3(.45,.62,1.)*.55;c+=fres*(1.-.6*k)*rimC*rim*rimBoost;c+=fres*(1.-.6*k)*sideRim*rimBoost;
float glint=smoothstep(.44,.5,pow(max(dot(reflect(-keyDir,n),v),0.),48.))*step(.28,d)*(1.-max(k,.9*mf));c+=glint*vec3(.95);
if(emissive>0.){vec3 ec=base*emissive*(.84+.16*max(dot(n,v),0.))*(1.+tier*.08*sin(time*2.2));float mx=max(ec.r,max(ec.g,ec.b));c=mx>1.9?ec*(1.9/mx):ec;}gl_FragColor=vec4(c+heat,1.);}`;
export function materials(element='thermal',tier=0,fine=0){
  const result={};
  for(const [role,color] of Object.entries(fine&&element==='chem'?{...palettes[element],...venomTweaks}:palettes[element]))result[role]=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{rigged:{value:0},joints:{value:Array.from({length:32},()=>new THREE.Matrix4())},base:{value:new THREE.Color(color)},shadowTint:{value:new THREE.Color(.6,.38,1.)},emissive:{value:role==='glow'?1.85:role==='trim'?(fine?.9:1.25):role==='glass'?.65:0},tier:{value:tier},time:clock,pxScale,rim:{value:new THREE.Vector3(.85,.85,.85)},rimBoost,sideRim:{value:new THREE.Vector3(0,0,0)},fine:{value:fine},heat:{value:new THREE.Color(0,0,0)}}});
  return result;
}

export function auraMaterial(color,tier){return new THREE.ShaderMaterial({vertexShader,fragmentShader:`uniform vec3 color;uniform float opacity;uniform float time;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.4);gl_FragColor=vec4(color*1.25,opacity*(.45+f)*(.85+.15*sin(time*2.2)));}`,uniforms:{rigged:{value:0},joints:{value:Array.from({length:32},()=>new THREE.Matrix4())},color:{value:new THREE.Color(color)},opacity:{value:tier===2?.095:.05},time:clock},side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});}
