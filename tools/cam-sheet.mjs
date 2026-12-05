// Battle camera / FX filmstrips: node tools/cam-sheet.mjs <html> <outPrefix> [--size 844x390] [--scenes intro,melee,...] [--n 9] [--cols 3] [--every ms] [--arena acid] [--url-suffix ?gl=0]
// Drives window.__mecha (startBattle/doAction) in headless Chrome, screenshots a burst per scene and tiles them into <outPrefix>-<scene>.png.
import {launch,parseArgs,address,delay} from './shot.mjs';
const a=parseArgs(process.argv.slice(2)),[input,prefix]=a._;
if(!input||!prefix){console.error('usage: node tools/cam-sheet.mjs <html> <outPrefix> [--size 844x390] [--scenes duel,intro,melee,ranged,skill,ult,counter,ko,victory,guard] [--n 9] [--cols 3]');process.exit(1);}
const size=a.size||'844x390',N=+(a.n||9),COLS=+(a.cols||3),scenes=(a.scenes||'duel,intro,melee,ranged,skill,ult,counter,ko,victory,guard').split(',');
const EVERY=+(a.every||0);
const {browser,page}=await launch(size);const errs=[];
page.on('pageerror',e=>errs.push(String(e)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
const setup=(sc)=>`(async()=>{const M=__mecha;try{localStorage.setItem('mecha_coach_v1','1')}catch(e){}
 OPPONENTS.cam={id:'cam',name:'MOLTEN GUARD',build:{weapon:'${sc==='ranged'?'w5':'w1'}',head:'h1',torso:'t1',legs:'l1'},lv:3,drops:null,ai:{skill:0,defend:0,ult:0}};
 PARTS.forEach(p=>M.G.owned.add(p.id));M.G.build={weapon:'${sc==='ranged'?'w4':'w3'}',head:'h3',torso:'t3',legs:'l3'};M.G.xp={w3:450,h3:300,t3:450,l3:300,w4:450};
 M.G.oppId='cam';M.G.mapId='${a.arena||'acid'}';M.goRoot('hub');M.go('sortie');M.startBattle();window.__ready=()=>!M.BT.busy;})()`;
const names={};
for(const sc of scenes){
 await page.goto(address(input)+(a['url-suffix']||''),{waitUntil:'load'});await delay(2200);
 await page.evaluate(setup(sc));
 const shots=[];const t0=Date.now();
 const grab=async(label)=>{const buf=await page.screenshot({type:'jpeg',quality:72,encoding:'base64'});shots.push({label:label+' '+(Date.now()-t0)+'ms',buf});};
 if(sc==='intro'){for(let i=0;i<N;i++){await grab('');if(EVERY)await delay(EVERY);}}
 else{
  await page.waitForFunction('window.__ready&&window.__ready()',{timeout:9000}).catch(()=>{});await delay(500);
  if(sc==='duel'){await grab('duel');}
  else{
   const act={melee:'attack',ranged:'attack',skill:'skill',ult:'ult',counter:'attack',ko:'attack',victory:'attack',guard:'defend'}[sc];
   await page.evaluate(`(()=>{const S=__mecha.BT.S;S.p.en=100;${sc==='ko'||sc==='victory'?'S.e.hp=1;':''}${sc==='ult'?'S.e.hp=Math.round(S.e.stats.maxHp*.6);':''}__mecha.applySnap(snap(S));__mecha.BT.lastActor='';__mecha.doAction('${act}');})()`);
   await page.waitForFunction(`__mecha.BT.lastActor==='${sc==='counter'?'e':'p'}'`,{timeout:9000,polling:20}).catch(()=>{});
   if(sc==='victory')await delay(2600);
   for(let i=0;i<N;i++){await grab('');if(EVERY)await delay(EVERY);}
  }
 }
 const html=`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${COLS},1fr);gap:4px">${shots.map(s=>`<figure style="margin:0;position:relative"><img style="width:100%;display:block" src="data:image/jpeg;base64,${s.buf}"><figcaption style="position:absolute;left:4px;top:2px;color:#ff0;font:12px monospace;text-shadow:0 0 3px #000">${s.label}</figcaption></figure>`).join('')}</body>`;
 const [w]=size.split('x').map(Number);const p2=await browser.newPage();await p2.setViewport({width:COLS*Math.min(w,+(a.tile||620)),height:600});await p2.setContent(html);await delay(300);
 const out=`${prefix}-${sc}.png`;await p2.screenshot({path:out,fullPage:true});await p2.close();names[sc]=out;
}
console.log(JSON.stringify({errs:errs.slice(0,6),out:names}));await browser.close();
