// Shared geometry measurement helpers (plain function source), injected into the node harness of tools/sockets.mjs and into the
// browser page of tools/conformance.mjs, so a socket is measured with exactly one definition everywhere.
// Triangles are [[x,y,z],[x,y,z],[x,y,z]]. `scan` samples cross sections every .01; reference = 60th percentile section;
// lowest/highest return the first ring (from below/above) whose width and depth reach the given fractions of the reference.
export const GEOM=String.raw`function section(T,y){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const t of T){for(let e=0;e<3;e++){const a=t[e],b=t[(e+1)%3];if((a[1]-y)*(b[1]-y)<=0&&a[1]!==b[1]){const f=(y-a[1])/(b[1]-a[1]),x=a[0]+(b[0]-a[0])*f,z=a[2]+(b[2]-a[2])*f;x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}}}return x1<x0?null:{x0,x1,z0,z1,w:x1-x0,d:z1-z0,cx:(x0+x1)/2,cz:(z0+z1)/2};}
function bounds(T){const b={x0:1e9,x1:-1e9,y0:1e9,y1:-1e9,z0:1e9,z1:-1e9};for(const t of T)for(const p of t){b.x0=Math.min(b.x0,p[0]);b.x1=Math.max(b.x1,p[0]);b.y0=Math.min(b.y0,p[1]);b.y1=Math.max(b.y1,p[1]);b.z0=Math.min(b.z0,p[2]);b.z1=Math.max(b.z1,p[2]);}return b;}
const pct=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};
function scan(T){const b=bounds(T),rows=[];for(let y=Math.floor(b.y0*100)/100;y<=b.y1+1e-9;y+=.01){const s=section(T,y);if(s&&s.w>1e-4)rows.push({y:+y.toFixed(3),...s});}const ref={w:pct(rows.map(r=>r.w),.6),d:pct(rows.map(r=>r.d),.6)};return {rows,ref,b};}
// ring finders: fw/fd are fractions of the reference section
const lowest=(S,fw,fd)=>S.rows.find(r=>r.w>=fw*S.ref.w&&r.d>=fd*S.ref.d);
const highest=(S,fw,fd)=>[...S.rows].reverse().find(r=>r.w>=fw*S.ref.w&&r.d>=fd*S.ref.d);
const at=(S,y)=>S.rows.reduce((best,r)=>Math.abs(r.y-y)<Math.abs(best.y-y)?r:best,S.rows[0]);
const r3=v=>+v.toFixed(3);
`;
