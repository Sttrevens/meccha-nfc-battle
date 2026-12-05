import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
export function dependencies() {
  return createRequire(import.meta.url);
}
export async function bundle() {
  const req = dependencies();
  const {outputFiles} = await req('esbuild').build({entryPoints:[fileURLToPath(new URL('../src/3d/main.js', import.meta.url))], bundle:true, write:false, format:'iife', globalName:'MECHA3D_BUNDLE', target:'es2017', minify:true, legalComments:'none'});
  const code = outputFiles[0].text;
  // Family art payloads (art/<family>/<family>.json, mesh data for src/3d/parts/meshset.js) ride inside the bundle through esbuild's
  // json loader. They are art, not code: the 700 KiB code gate runs on the bundle minus the minified JSON text, and each family
  // payload is gated on its own (750 KiB). The final HTML includes recorded audio and reports its actual size.
  const artDir = fileURLToPath(new URL('../art/', import.meta.url));
  let jsonMin = 0;
  for (const fam of fs.readdirSync(artDir)) {
    let n = 0;
    try { n = Buffer.byteLength(JSON.stringify(JSON.parse(fs.readFileSync(path.join(artDir, fam, fam + '.json'), 'utf8')))); } catch { continue; }
    if (n > 750*1024) throw new Error(fam+'.json payload exceeds its budget: '+n);
    jsonMin += n;
  }
  const codeBytes = Buffer.byteLength(code) - jsonMin;
  if (codeBytes > 700*1024) throw new Error('3D bundle exceeds 700 KiB (family art JSON excluded): '+codeBytes);
  return code.replace(/<\/script/gi, '<\\/script');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await bundle();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], code); else process.stdout.write(code);
}
