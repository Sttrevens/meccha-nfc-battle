import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {dependencies} from './build-gl.mjs';
export const delay=ms=>new Promise(r=>setTimeout(r,ms));
export function parseArgs(args){const result={_:[]};for(let i=0;i<args.length;i++)if(args[i].startsWith('--'))result[args[i].slice(2)]=args[++i];else result._.push(args[i]);return result;}
export function address(input){return /^(https?:|file:|data:)/.test(input)?input:pathToFileURL(path.resolve(input)).href;}
export async function launch(size='1280x720'){
 const [width,height]=size.split('x').map(Number);if(!width||!height)throw Error('Invalid viewport: '+size);
 const puppeteer = dependencies()('puppeteer-core');
 const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const backends = process.platform === 'darwin' ? ['metal', 'swiftshader'] : ['swiftshader'];
 let lastError;
 for(const angle of backends){let browser;try{browser=await puppeteer.launch({executablePath,headless:true,args:['--allow-file-access-from-files','--ignore-gpu-blocklist','--enable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-first-run','--no-default-browser-check','--use-angle='+angle,...(angle==='swiftshader'?['--enable-unsafe-swiftshader']:[])]});const page=await browser.newPage();await page.setViewport({width,height,deviceScaleFactor:1});const gl=await page.evaluate(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return false;g.getExtension('WEBGL_lose_context')?.loseContext();return true;});if(!gl)throw Error('WebGL2 unavailable with '+angle);return {browser,page,angle};}catch(e){lastError=e;await browser?.close();}}
 throw lastError;
}
export function consoleChecks(page){const messages=[];page.on('console',m=>{if(['warning','warn','error'].includes(m.type()))messages.push({type:m.type(),text:m.text()});});page.on('pageerror',e=>messages.push({type:'pageerror',text:e.message,stack:e.stack}));return messages;}
async function main(){const args=parseArgs(process.argv.slice(2));const [input,out]=args._;if(!input||!out)throw Error('usage: node tools/shot.mjs <url|file> <out.png> [--size 1280x720] [--wait 1500] [--eval "JS body"]');const {browser,page,angle}=await launch(args.size);const messages=consoleChecks(page);try{await page.goto(address(input),{waitUntil:'load'});if(args.eval)await page.evaluate(async code=>{const F=Object.getPrototypeOf(async function(){}).constructor;return new F(code)();},args.eval);await delay(Number(args.wait||1500));await page.screenshot({path:out});const state=await page.evaluate(()=>({supported:window.MECHA3D?.supported,error:window.MECHA3D?.error,stats:window.MECHA3D?.debug.stats()}));console.log(JSON.stringify({screenshot:path.resolve(out),angle,...state,messages}));if(messages.length)process.exitCode=1;}finally{await browser.close();}}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exitCode=1;});
