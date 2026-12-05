// Shared printed-comic grammar for combat FX. KO keeps its approved timeline/look in fx-ko.js.
// Shapes have opaque cutout coverage, three hard colour bands, purple shadows and Ben-Day dots.
// A matching layer-1 material masks the normal/depth buffer with the exact same cutout.
import * as THREE from 'three';
import {pxScale} from './toon.js';

export const COMIC={solid:0,slash:1,burst:2,flare:3,shield:4,cloud:5,ring:6,beam:7,bolt:8,ribbon:9,plus:10};
const CREAM=new THREE.Color('#fff8df'),PURPLE=new THREE.Color('#39224f');
const vertexShader=`varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying float vDepth;
void main(){vUv=uv;vN=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);vV=-p.xyz;vDepth=-p.z/60.;gl_Position=projectionMatrix*p;}`;
const fragmentShader=`uniform vec3 color;uniform vec3 core;uniform vec3 shadow;
uniform float kind;uniform float opacity;uniform float phase;uniform float seed;uniform float width;uniform float pxScale;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying float vDepth;
const vec3 INK=vec3(.012,.008,.03);
void main(){
 vec2 p=vUv*2.-1.;float r=length(p),a=atan(p.y,p.x),d=1.,lv=.5;
 vec3 n=length(vN)>.001?normalize(vN):vec3(0.,0.,1.);float face=abs(dot(n,normalize(vV)));
 if(kind<.5){lv=dot(n,normalize(vec3(-.6,.85,1.2)))*.5+.45;d=face*.2;}
 else if(kind<1.5){d=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)*.8);lv=vUv.x*.9+.12;}
 else if(kind<3.5){float lobes=kind<2.5?8.:4.;float R=.35+.59*pow(abs(cos(a*lobes*.5+seed)),3.);d=R-r;lv=r<.2?.95:r<.43?.72:.38;}
 else if(kind<4.5){
  // Open shield: the mech remains legible through its centre; only the rim and broad hex ribs cover it.
  vec2 q=vUv*vec2(14.,8.);vec2 cell=vec2(1.,1.732),h=cell*.5;
  vec2 c=mod(q,cell)-h,b=mod(q-h,cell)-h;c=dot(c,c)<dot(b,b)?c:b;
  float hex=max(abs(c.x)*.866+abs(c.y)*.5,abs(c.y));
  d=max((.3-face)*.6,.055-abs(hex-.43));lv=face<.19?.78:.32;
 }
 else if(kind<5.5){float R=.76+.07*sin(a*5.+seed)+.045*cos(a*3.-seed*2.);d=R-r;lv=d*.9+dot(p,vec2(-.5,.78))*.2+.3;}
 else if(kind<6.5){float band=abs(r-(1.-width))/width;d=width*(1.-band);lv=band<.32?.87:p.y>-.2?.61:.34;}
 else if(kind<7.5){
  // Broken rising rays rather than a transparent light cylinder across the whole rig.
  float taper=.18+.38*(1.-vUv.y);d=min(.075-abs(abs(p.x)-taper),min(vUv.y,1.-vUv.y));
  d=min(d,.32-abs(fract(vUv.y*3.+phase*.25)-.5));lv=vUv.y>.6?.85:.46;
 }
 else if(kind<8.5){d=face*.2;lv=face>.86?.94:face>.5?.63:.25;}
 else if(kind<9.5){d=min(vUv.x,1.-vUv.x);lv=abs(p.x)<.36?.96:.4;}
 else{d=max(min(.24-abs(p.x),.77-abs(p.y)),min(.77-abs(p.x),.24-abs(p.y)));lv=p.y>.1?.86:p.x<0.?.54:.3;}
 if(opacity<=0.)discard;
 // Erode one coherent silhouette on the tail. Pixel-size holes in a depth mask would each
 // get a Sobel outline and turn a bright thin ring into a solid black band.
 float tail=clamp(opacity*2.5,0.,1.);
 float erosion=kind>5.5&&kind<6.5?width*.96:kind>3.5&&kind<4.5?.055:.2;
 d-=(1.-tail)*erosion;if(d<=0.||tail<.06)discard;
 vec2 hp=vec2(gl_FragCoord.x+gl_FragCoord.y,gl_FragCoord.y-gl_FragCoord.x)*.7071;
 float dots=1.-smoothstep(.22,.34,length(fract(hp/(5.5*max(pxScale,1.)))-.5));
 float edge=smoothstep(0.,max(fwidth(d)*2.1*max(pxScale,1.),.008),d);
 vec3 c=lv>.78?core:lv>.46?color:shadow;
 c*=1.-.42*dots*step(lv,.46);c=mix(INK,c,edge);
 #ifdef INK_PASS
 gl_FragColor=vec4(.5,.5,1.,vDepth);
 #else
 gl_FragColor=vec4(c,1.);
 #endif
}`;

export function comicMaterial(kind='solid',opts={}){
 const m=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{
  color:{value:new THREE.Color(opts.color||'#19f0ff')},core:{value:new THREE.Color('#fff6d5')},shadow:{value:new THREE.Color('#34234f')},
  kind:{value:COMIC[kind]??COMIC.solid},opacity:{value:1},phase:{value:0},seed:{value:opts.seed||0},width:{value:opts.width||.1},pxScale
 },transparent:true,depthWrite:true,side:THREE.DoubleSide,toneMapped:false,fog:false});
 tintComic(m,m.uniforms.color.value);return m;
}
export function tintComic(m,color){
 const u=m.uniforms;u.color.value.copy(color);
 // Warm cream and cool white highlights, while the element's orange/cyan/green stays the mid band.
 u.core.value.copy(color).lerp(CREAM,.78);
 u.shadow.value.copy(color).multiplyScalar(.32).lerp(PURPLE,.58);
}
export function comicInk(material){return new THREE.ShaderMaterial({vertexShader,fragmentShader,defines:{INK_PASS:1},uniforms:material.uniforms,side:THREE.DoubleSide,toneMapped:false,fog:false});}
export function comicRing(radius=1,thickness=.1){
 const m=comicMaterial('ring',{width:thickness/radius});return new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),m);
}
