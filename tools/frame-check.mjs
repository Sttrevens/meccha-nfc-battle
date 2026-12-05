// Battle framing check: how much of the viewport height each mech fills in the duel frame, and whether HUD pieces overlap a mech.
//   node tools/frame-check.mjs <built.html> [--sizes 844x390,1280x720] [--shot /tmp/frame]    exit 1 outside 60..70 percent
// Mech height = projected body height (ground to helm top, crest/horns/weapon excluded) as a share of the arena viewport height. Overlap = HUD text elements (.plate-like boxes, badges, bars) intersecting a mech's box.
import {launch,parseArgs,address,delay} from './shot.mjs';
const a=parseArgs(process.argv.slice(2)),input=a._[0];
if(!input){console.error('usage: node tools/frame-check.mjs <built.html> [--sizes 844x390,1280x720] [--shot prefix]');process.exit(1);}
const sizes=(a.sizes||'844x390,1280x720').split(',');let bad=0;
for(const size of sizes){
 const {browser,page}=await launch(size);const errs=[];page.on('pageerror',e=>errs.push(String(e)));
 await page.goto(address(input),{waitUntil:'load'});await delay(2500);
 await page.evaluate(`(()=>{const M=__mecha;try{localStorage.setItem('mecha_coach_v1','1')}catch(e){}
  OPPONENTS.cam={id:'cam',name:'MOLTEN GUARD',build:{weapon:'w1',head:'h1',torso:'t1',legs:'l1'},lv:3,drops:null,ai:{skill:0,defend:0,ult:0}};
  PARTS.forEach(p=>M.G.owned.add(p.id));M.G.build={weapon:'w3',head:'h3',torso:'t3',legs:'l3'};M.G.oppId='cam';M.G.mapId='acid';M.goRoot('hub');M.go('sortie');M.startBattle();})()`);
 await delay(5500);
 const r=await page.evaluate(`(()=>{const st=MECHA3D.stage('arena'),el=document.querySelector('#arena'),ar=el.getBoundingClientRect(),W=innerWidth,H=innerHeight;
  const rects={},body={};for(const side of ['p','e']){const b=st.screenRect(side),rig=st.rigs.get(side),V=rig.object.position.constructor;st.scene.updateMatrixWorld(true);st.view.updateMatrixWorld();
   const head=rig.joints.head.getWorldPosition(new V()),foot=rig.object.getWorldPosition(new V());const top=head.clone().setY(head.y+rig.sockets.headTop),bot=foot.clone().setY(0);
   const pr=v=>v.clone().project(st.view),t=pr(top),f=pr(bot);const hpx=(t.y-f.y)/2*ar.height;body[side]=hpx/ar.height;
   rects[side]={x:b.x+ar.left,y:ar.top+(1-t.y)/2*ar.height,w:b.w,h:(t.y-f.y)/2*ar.height};}
  const boxes=[...document.querySelectorAll('#s-battle *')].filter(n=>{const c=getComputedStyle(n);if(c.visibility==='hidden'||c.display==='none'||c.position==='static'&&!/^(hud|mu|bt|action|battle)/.test(n.id||''))return false;const rr=n.getBoundingClientRect();return rr.width>8&&rr.height>8&&/(hud-|mu-b|bt-top|action-bar|battle-skill|skill-card|\\bplate\\b)/.test((n.id||'')+' '+n.className);}).map(n=>{const rr=n.getBoundingClientRect();return {n:(n.id||n.className).toString().slice(0,24),x:rr.left,y:rr.top,w:rr.width,h:rr.height};});
  const hit=[];for(const b of boxes)for(const s of ['p','e']){const m=rects[s],ox=Math.min(b.x+b.w,m.x+m.w)-Math.max(b.x,m.x),oy=Math.min(b.y+b.h,m.y+m.h)-Math.max(b.y,m.y);if(ox>6&&oy>6)hit.push(b.n+'~'+s+' '+Math.round(ox)+'x'+Math.round(oy));}
  return {W,H,arena:[ar.width,ar.height],p:body.p,e:body.e,top:Math.min(rects.p.y,rects.e.y)/H,bottom:Math.max(rects.p.y+rects.p.h,rects.e.y+rects.e.h)/H,hit:[...new Set(hit)].slice(0,8)};})()`);
 if(a.shot)await page.screenshot({path:`${a.shot}-${size}.png`});
 const pct=Math.round(Math.min(r.p,r.e)*100);const ok=Math.min(r.p,r.e)>=.6&&Math.max(r.p,r.e)<=.7;if(!ok)bad++;
 console.log(JSON.stringify({size,mechPct:Math.round(r.p*100)+'/'+Math.round(r.e*100),topPct:Math.round(r.top*100),bottomPct:Math.round(r.bottom*100),overlaps:r.hit,ok,errs:errs.slice(0,2)}));
 await browser.close();
}
process.exit(bad?1:0);
