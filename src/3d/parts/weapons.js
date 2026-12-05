// Weapons w1..w9, held in the right hand. Grip at the group origin (palm), forward = +Z, up = +Y.
// w1 Plasma Cutter, w2 Shock Hammer and w3 Venom Cleaver are mesh families (art/<family>/<family>.json through meshset.js); w4..w9
// are procedural. done() anchors a `muzzle` Object3D at the business end (blade tip / barrel mouth / emitter) for fx.
// Hard-surface layering: armored shells over dark inner frames, panel lines, vents, coils, cells, cables.
// Dynamic parts (arcs, drones, orbit fins, pulsing rings) stay out of static merges via userData.dynamic (kit.dyn).
import * as THREE from 'three';
import thermal from './thermal.js';
import electric from './electric.js';
import venom from './venom.js';
// Low-poly torus (kit.ring's 6x28 is 336 tris; this is 5xseg).
const ringT=(r,t,mat,seg=20)=>new THREE.Mesh(new THREE.TorusGeometry(r,t,5,seg),mat);
function done(g,c,z,y=0){const muzzle=new THREE.Object3D();muzzle.name='muzzle';muzzle.position.set(0,y,z);g.add(muzzle);return c.kit.finish(g,c);}
export const weapons={
 w1:thermal.w1,
 w2:electric.w2,
 w3:venom.w3,
 // w4 RAIL SNIPER (electric) — very long twin-rail barrel, cyan cores, scope, stock, cell magazine.
 w4(c){const {kit:k,mat:m}=c,g=new THREE.Group();
  g.add(k.at(k.wpGrip(m,{top:.14,bottom:-.3,trigger:true}),0,0,-.12));
  g.add(k.at(k.box(.24,.3,.68,m.armor2),0,.22,-.02),k.at(k.box(.26,.05,.6,m.dark,{bevel:.01}),0,.11,0)); // receiver + seam
  g.add(k.at(k.box(.09,.06,.92,m.dark),0,.4,.08));                                                       // top rail
  for(const zz of [-.24,0,.24,.48])g.add(k.at(k.box(.1,.03,.06,m.steel,{bevel:.01}),0,.43,zz));          // rail notches
  g.add(k.at(k.box(.19,.26,.46,m.armor),0,.18,-.58),k.at(k.box(.16,.34,.08,m.armor2),0,.16,-.84),k.at(k.box(.12,.08,.3,m.dark),0,.33,-.5)); // stock + butt + cheek
  g.add(k.at(k.cyl(.045,.045,.1,8,m.glow),0,.18,-.89,Math.PI/2));                                        // rear cell (bloom)
  g.add(k.at(k.cyl(.03,.03,.12,6,m.steel),.15,.22,-.1,0,0,Math.PI/2),k.at(new THREE.Mesh(new THREE.IcosahedronGeometry(.04,0),m.dark),.22,.22,-.1)); // bolt handle
  g.add(k.at(k.box(.18,.17,.5,m.steel),0,.19,.48));                                                      // forend
  g.add(k.at(k.box(.14,.24,.2,m.dark),0,-.04,.34,.25),k.at(k.box(.06,.12,.1,m.glow),0,-.05,.36,.25));    // cell magazine (bloom)
  g.add(k.wpCable([[0,-.02,.42],[.08,.08,.6],[.06,.16,.72]],.016,m.dark));                               // power cable
  g.add(k.at(k.fin(.34,.09,.05,m.armor),0,.33,1.1,-.35));                                                // top spine fin
  for(const s of [-1,1]){g.add(k.at(k.fin(.36,.07,.045,m.armor2),s*.15,.27,1.45,-.4,0,s*.2));            // rail cooling fin
   g.add(k.at(k.fin(.28,.06,.04,m.armor2),s*.15,.27,1.95,-.4,0,s*.2));}                                  // muzzle fin
  for(const s of [-1,1]){g.add(k.at(k.box(.08,.13,1.62,m.armor),s*.12,.2,1.36));                         // rail housing
   g.add(k.at(k.box(.032,.05,1.56,m.glow),s*.055,.2,1.37));}                                             // cyan rail core (bloom)
  g.add(k.at(k.cyl(.021,.021,1.58,8,m.steel),0,.2,1.37,Math.PI/2));                                      // inner barrel rod
  for(const zz of [.82,1.34,1.86]){g.add(k.at(k.box(.32,.21,.06,m.dark),0,.2,zz));                       // brace rings
   g.add(k.at(k.bolt(m.steel),.14,.28,zz+.035)),g.add(k.at(k.bolt(m.steel),-.14,.28,zz+.035));}
  for(const s of [-1,1])for(const zz of [1.08,1.6])g.add(k.at(k.box(.03,.03,.12,m.glow),s*.165,.2,zz));  // charge nodes
  g.add(k.at(k.box(.3,.2,.2,m.dark),0,.2,2.22));                                                        // muzzle brake
  for(const s of [-1,1])g.add(k.at(k.box(.05,.06,.09,m.glow),s*.12,.2,2.18),k.at(k.box(.31,.04,.05,m.dark,{bevel:.01}),s*.06,.2,2.27)); // charged tips + ports
  g.add(k.at(k.cyl(.055,.055,.42,10,m.steel),0,.44,.04,Math.PI/2),k.at(k.cyl(.044,.044,.03,10,m.glass),0,.44,.26,Math.PI/2),k.at(k.cyl(.06,.05,.05,10,m.dark),0,.44,-.18,Math.PI/2)); // scope + lens + eyecup
  for(const zz of [-.08,.14])g.add(k.at(k.box(.05,.08,.06,m.armor2),0,.38,zz));                          // scope mounts
  g.scale.setScalar(1.15);return done(g,c,2.32,.2);},
 // w5 MAGMA CANNON (thermal) — shoulder-class cannon slung low under a carry grip; wide glowing muzzle, heat fins, core slots.
 w5(c){const {kit:k,mat:m}=c,g=new THREE.Group();
  g.add(k.at(k.wpGrip(m,{top:.16,bottom:-.3,trigger:true}),0,0,-.38));
  g.add(k.at(k.box(.2,.12,.5,m.dark),0,-.06,-.14));                                                      // under-grip rail
  g.add(k.at(k.box(.68,.62,.98,m.armor,{bevel:.05}),0,-.34,.14),k.at(k.box(.6,.5,.2,m.armor2),0,-.34,-.44)); // body + rear cap
  g.add(k.at(k.box(.72,.08,.7,m.armor2),0,-.01,.05));                                                    // top deck
  g.add(k.at(k.vents(4,.4,.045,.04,m.steel),0,-.34,-.55));                                               // rear grille
  for(const s of [-1,1])g.add(k.at(k.cyl(.06,.075,.3,8,m.steel),s*.2,-.18,-.62,1.2));                    // exhaust stubs
  for(const s of [-1,1]){g.add(k.at(k.box(.05,.24,.6,m.dark),s*.33,-.34,.16));                           // core slot frame
   g.add(k.at(k.box(.055,.13,.5,m.glow),s*.345,-.34,.18));                                               // glowing core (bloom)
   g.add(k.at(k.box(.05,.3,.3,m.armor2),s*.36,-.34,-.22));}                                              // side skirts
  g.add(k.at(k.box(.22,.05,.44,m.glow),0,-.005,.1));                                                     // top window (bloom)
  for(let i=0;i<5;i++)g.add(k.at(k.box(.44,.3,.04,m.armor2),0,.08,-.16+i*.14));                          // heat fins
  g.add(k.at(k.box(.34,.09,.22,m.trim),0,-.62,-.2));                                                     // hazard stripe
  g.add(k.at(k.cyl(.3,.33,.6,14,m.steel),0,-.34,.86,Math.PI/2));                                         // barrel
  g.add(k.at(ringT(.33,.04,m.armor2,18),0,-.34,.62),k.at(ringT(.32,.04,m.armor2,18),0,-.34,1.02));       // barrel collars
  g.add(k.at(ringT(.235,.05,m.glow,24),0,-.34,1.17),k.at(k.cyl(.2,.2,.05,14,m.dark),0,-.34,1.18,Math.PI/2),k.at(k.cyl(.11,.11,.06,12,m.glow),0,-.34,1.19,Math.PI/2)); // muzzle ring + hot throat (bloom)
  g.add(k.at(ringT(.28,.055,m.armor2,20),0,-.34,1.21));                                                  // outer muzzle crown ring
  for(const s of [-1,1])g.add(k.wpCable([[s*.24,-.5,-.4],[s*.3,-.52,.1],[s*.26,-.42,.6]],.024,m.dark));  // coolant pipes
  for(const bx of [-1,1])for(const zz of [-.1,.5])g.add(k.at(k.bolt(m.panel),bx*.3,-.06,zz));            // deck bolts
  g.scale.setScalar(1.15);return done(g,c,1.24,-.34);},
 // w6 HIVE MISSILES (chem) — 2x3 pod strapped to the forearm, pale missiles with lime tips, feed tank and cables.
 w6(c){const {kit:k,mat:m}=c,g=new THREE.Group();
  g.add(k.at(k.wpGrip(m,{top:.1,bottom:-.3}),0,0,-.05));
  g.add(k.at(k.box(.54,.09,.56,m.dark),0,.36,.05));                                                      // arm strap band
  for(const s of [-1,1])g.add(k.at(k.box(.07,.09,.3,m.dark),s*.22,.36,.36));                             // mount struts
  g.add(k.at(k.box(.56,.58,.52,m.armor2,{bevel:.045}),0,.38,.55));                                       // pod body
  g.add(k.at(k.box(.6,.14,.56,m.armor),0,.74,.55),k.at(k.box(.62,.05,.18,m.trim,{bevel:.01}),0,.74,.76)); // top slab + hazard stripe
  for(const s of [-1,1]){g.add(k.at(k.box(.05,.44,.4,m.armor),s*.3,.36,.55));                            // cheek plates
   g.add(k.at(k.vents(3,.26,.035,.03,m.steel),s*.325,.36,.55,0,Math.PI/2));}                             // side vents
  g.add(k.at(k.box(.5,.5,.06,m.dark),0,.38,.82));                                                        // front frame
  for(let i=0;i<3;i++)for(let j=0;j<2;j++){const x=(i-1)*.17,y=.38+(j-.5)*.21;
   g.add(k.at(k.cyl(.095,.095,.06,10,m.armor),x,y,.85,Math.PI/2));                                       // tube rim
   g.add(k.at(k.cyl(.064,.064,.07,8,m.dark),x,y,.87,Math.PI/2));                                         // tube
   g.add(k.at(k.cyl(.05,.05,.11,8,m.panel),x,y,.93,Math.PI/2));                                          // missile
   g.add(k.at(k.cyl(0,.05,.12,8,m.glow),x,y,1,Math.PI/2));}                                              // lime tip (bloom)
  g.add(k.at(k.cyl(.11,.11,.34,10,m.armor2),0,.86,.4,Math.PI/2),k.at(k.cyl(.085,.085,.3,8,m.glow),0,.86,.4,Math.PI/2)); // feed tank (bloom)
  for(const zz of [.26,.54])g.add(k.at(ringT(.115,.02,m.dark,14),0,.86,zz));                             // tank bands
  g.add(k.wpCable([[0,.74,.62],[.12,.82,.5],[.06,.84,.42]],.018,m.dark));                                // feed cable
  for(const bx of [-1,1])g.add(k.at(k.bolt(m.steel),bx*.2,.62,.84),k.at(k.bolt(m.steel),bx*.2,.14,.84)); // frame bolts
  g.scale.setScalar(1.15);return done(g,c,1,.38);},
 // w7 NANO REPAIR UNIT (chem) — emitter module with a caged glass tank of glowing fluid, antenna, orbiting ring drone.
 w7(c){const {kit:k,mat:m}=c,g=new THREE.Group();
  g.add(k.at(k.wpGrip(m,{top:.12,bottom:-.3}),0,0,-.12));
  g.add(k.at(k.cyl(.16,.16,.24,12,m.armor),0,.08,-.04,Math.PI/2),k.at(k.cyl(.13,.13,.05,10,m.dark),0,.08,-.17,Math.PI/2)); // rear canister + cap
  g.add(k.at(k.cyl(.125,.125,.32,12,m.glass),0,.08,.26,Math.PI/2),k.at(k.cyl(.095,.095,.28,10,m.glow),0,.08,.26,Math.PI/2)); // glass tank + fluid (bloom)
  for(const zz of [.08,.44]){g.add(k.at(k.cyl(.155,.155,.06,12,m.steel),0,.08,zz,Math.PI/2));            // tank collars
   for(const a of [0,Math.PI/2])g.add(k.at(k.cyl(.026,.026,.03,6,m.dark),Math.cos(a)*.16,.08+Math.sin(a)*.16,zz,0,0,Math.PI/2));} // collar bolts
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3+.5;g.add(k.at(k.box(.035,.035,.38,m.steel),Math.cos(a)*.14,.08+Math.sin(a)*.14,.26));} // cage ribs
  g.add(k.at(k.box(.1,.14,.2,m.armor2),-.2,.02,.18),k.at(k.box(.03,.08,.12,m.glow),-.255,.02,.18),k.at(k.box(.09,.06,.1,m.dark),-.14,.02,.18));      // side battery + charge strip + bracket
  g.add(k.wpCable([[-.2,-.02,.12],[-.14,-.12,.02],[-.05,-.2,-.08]],.016,m.dark));                        // battery cable
  g.add(k.at(k.cyl(.19,.19,.18,14,m.armor2),0,.08,.56,Math.PI/2),k.at(ringT(.185,.024,m.trim,20),0,.08,.5),k.at(k.cyl(.15,.17,.12,12,m.armor),0,.08,.7,Math.PI/2),k.at(k.cyl(.085,.085,.04,12,m.glow),0,.08,.77,Math.PI/2),k.at(ringT(.105,.02,m.dark,16),0,.08,.795)); // emitter head + lens + bezel
  g.add(k.at(k.cyl(.07,.09,.1,10,m.glass),0,.28,-.04));                                                  // sight dome
  g.add(k.at(k.cyl(.014,.014,.34,6,m.steel),.13,.34,.02,0,0,-.4),k.at(new THREE.Mesh(new THREE.IcosahedronGeometry(.032,1),m.trim),.2,.42,.02)); // antenna
  const drone=new THREE.Group();drone.position.set(0,.08,.26);drone.rotation.x=.5;                       // ring drone (tilted orbit)
  const parts=[ringT(.3,.017,m.glow,24)];
  for(const a of [0,2.1,4.2]){parts.push(k.at(k.box(.1,.05,.05,m.armor),Math.cos(a)*.3,Math.sin(a)*.3,0,0,0,a)),parts.push(k.at(k.cyl(.02,.02,.03,6,m.glow),Math.cos(a)*.3,Math.sin(a)*.3,.035));}
  k.dyn(drone,parts,{});drone.userData.spin=1.1;g.add(drone);
  g.scale.setScalar(1.15);return done(g,c,.82,.08);},
 // w8 EMP PULSER (electric) — emitter disc on a coiled neck, three pulsing concentric rings, arcs, heatsink fins.
 w8(c){const {kit:k,mat:m}=c,g=new THREE.Group();
  g.add(k.at(k.wpGrip(m,{top:.14,bottom:-.32,trigger:true}),0,0,-.05));
  g.add(k.at(k.box(.17,.36,.16,m.steel),0,.22,.05),k.at(k.wpCoil(.11,.3,3,m.dark,.014),0,.22,.05));      // neck + cable wrap
  g.add(k.at(k.cyl(.42,.42,.13,24,m.armor2),0,.52,.12,Math.PI/2),k.at(ringT(.42,.05,m.armor,26),0,.52,.12)); // disc + rim
  g.add(k.at(k.cyl(.36,.36,.04,24,m.dark),0,.52,.19,Math.PI/2));                                         // face inset
  g.add(k.at(k.cyl(.08,.08,.07,12,m.armor),0,.52,.21,Math.PI/2),k.at(k.cyl(.045,.045,.08,10,m.glow),0,.52,.22,Math.PI/2)); // hub + core (bloom)
  const rings=[];for(const [i,r]of [[0,.13],[1,.23],[2,.33]]){const ring=k.at(ringT(r,.02,m.glow,20),0,.52,.205+i*.012);
   ring.userData.dynamic=true;ring.userData.phase=i*2.1;ring.userData.update=(dt,t,o)=>{const s=1+Math.sin(t*4.4+o.userData.phase)*.07;o.scale.set(s,s,1);};g.add(ring);rings.push(ring);} // pulsing rings (bloom)
  const arcs=k.dyn(g,[0,2.1,4.2].map(a=>k.at(k.arc(.2,.09,.018,m.glow),Math.cos(a)*.18,.52+Math.sin(a)*.18,.24,0,0,a)),{});
  arcs.userData.phase=c.rng()*6;arcs.userData.update=k.flicker();                                            // arcs between rings
  for(const a of [.78,2.36,3.93,5.5]){g.add(k.at(k.box(.11,.15,.11,m.armor),Math.cos(a)*.44,.52+Math.sin(a)*.44,.12,0,0,a));
   g.add(k.at(k.cyl(.025,.025,.03,6,m.trim),Math.cos(a)*.47,.52+Math.sin(a)*.47,.16,Math.PI/2));}        // rim tabs + studs
  g.add(k.at(k.vents(3,.22,.04,.04,m.steel),0,.52,.045));                                                // back vents
  for(const s of [-1,1])g.add(k.at(k.box(.05,.3,.09,m.armor2),s*.13,.28,.02,s*.15));                     // heatsink fins
  g.scale.setScalar(1.15);return done(g,c,.27,.52);},
 // w9 DRAIN CORE (thermal) — talon cradle holding a caged glowing sphere, orbiting glow fins, feed cables.
 w9(c){const {kit:k,mat:m}=c,g=new THREE.Group();
  g.add(k.at(k.wpGrip(m,{top:.1,bottom:-.32}),0,0,-.05));
  g.add(k.at(k.cyl(.05,.05,.56,10,m.steel),0,0,.16,Math.PI/2),k.at(k.cyl(.075,.075,.22,10,m.dark),0,0,.06,Math.PI/2)); // haft + sleeve
  g.add(k.at(ringT(.09,.022,m.trim),0,0,.3),k.at(k.cyl(.1,.07,.16,10,m.armor),0,0,.4,Math.PI/2),k.at(k.vents(3,.14,.03,.03,m.steel),0,0,.4)); // collar + socket + vents
  g.add(k.at(ringT(.3,.04,m.armor,24),0,0,.6));                                                          // cradle ring
  g.add(k.at(ringT(.28,.016,m.dark,20),0,0,.6,0,Math.PI/2));                                             // cage ring
  for(let i=0;i<4;i++){const hold=new THREE.Group();hold.rotation.z=i*Math.PI/2+Math.PI/4;                // segmented talons gripping the sphere
   hold.add(k.at(k.box(.07,.1,.36,m.armor2),0,.3,.58,-.3),k.at(k.box(.06,.08,.24,m.armor2),0,.245,.8,-.85),k.at(k.cyl(.045,.045,.09,6,m.dark),0,.27,.7,Math.PI/2-.3),k.at(k.cyl(.025,.04,.07,6,m.trim),0,.21,.88,-1.1));
   g.add(hold);}
  g.add(k.at(new THREE.Mesh(new THREE.IcosahedronGeometry(.26,1),m.glow),0,0,.6));                       // drain sphere (bloom)
  for(const s of [-1,1])g.add(k.wpCable([[s*.06,-.02,.2],[s*.14,.06,.34],[s*.12,.12,.46]],.014,m.dark)); // feed cables
  const orbit=new THREE.Group();orbit.position.set(0,0,.6);orbit.rotation.x=.55;const fins=[];
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3;fins.push(k.at(k.fin(.32,.15,.05,m.glow),Math.cos(a)*.4,Math.sin(a)*.4,0,0,0,a-Math.PI/2));}
  orbit.userData.spin=1.3;k.dyn(orbit,fins,{});g.add(orbit);                                             // orbiting fins (bloom)
  g.scale.setScalar(1.15);return done(g,c,.88);},
};
