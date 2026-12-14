import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const outDir=join(process.cwd(),'dist');
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
function lineDistance(px,py,ax,ay,bx,by){
  const dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy;
  const t=clamp(((px-ax)*dx+(py-ay)*dy)/len2);
  return Math.hypot(px-(ax+t*dx),py-(ay+t*dy));
}
function crc32(data){
  let crc=0xffffffff;
  for(const byte of data){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc&1)?(crc>>>1)^0xedb88320:crc>>>1;
  }
  return (crc^0xffffffff)>>>0;
}
function pngChunk(type,content){
  const tag=Buffer.from(type,'ascii');
  const len=Buffer.alloc(4);len.writeUInt32BE(content.length,0);
  const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(Buffer.concat([tag,content])),0);
  return Buffer.concat([len,tag,content,crc]);
}
function rgbaPng(size){
  const rows=Buffer.alloc(size*(1+size*4));
  const strokesA=[
    [.23,.675,.367,.342],[.367,.342,.505,.675],[.282,.554,.452,.554]
  ];
  const strokesE=[
    [.565,.345,.565,.675],[.565,.345,.781,.345],
    [.565,.507,.742,.507],[.565,.675,.781,.675]
  ];
  for(let y=0;y<size;y++){
    const row=y*(1+size*4);rows[row]=0;
    for(let x=0;x<size;x++){
      const u=(x+.5)/size,v=(y+.5)/size;
      const halo=clamp((.77-Math.hypot(u-.48,v-.48))*.15,0,.07);
      let rgb=[Math.round(20+halo*120),Math.round(45+halo*130),Math.round(59+halo*130)];
      if(u>.12&&u<.88&&v>.78&&v<.793)rgb=[66,87,98];
      const mask=(segments,width)=>Math.max(0,...segments.map(([ax,ay,bx,by])=>
        clamp((width-lineDistance(u,v,ax,ay,bx,by))*size+.6)));
      const a=mask(strokesA,.028);
      const e=mask(strokesE,.027);
      if(a>0)rgb=rgb.map((c,i)=>Math.round(c*(1-a)+[215,181,119][i]*a));
      if(e>0)rgb=rgb.map((c,i)=>Math.round(c*(1-e)+[244,247,248][i]*e));
      const at=row+1+x*4;
      rows[at]=rgb[0];rows[at+1]=rgb[1];rows[at+2]=rgb[2];rows[at+3]=255;
    }
  }
  const head=Buffer.alloc(13);head.writeUInt32BE(size,0);head.writeUInt32BE(size,4);
  head[8]=8;head[9]=6; // truecolour RGBA, 8-bit, noninterlaced
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    pngChunk('IHDR',head),
    pngChunk('IDAT',deflateSync(rows,{level:9})),
    pngChunk('IEND',Buffer.alloc(0))
  ]);
}

await mkdir(join(outDir,'icons'),{recursive:true});
for(const [name,size] of [['icon-192',192],['icon-512',512],['apple-touch-icon',180]]){
  await writeFile(join(outDir,'icons',name+'.png'),rgbaPng(size));
}
const html=await readFile(join(outDir,'index.html'),'utf8');
const assets=Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g),m=>m[1]);
if(!assets.some(path=>path.endsWith('.js'))||!assets.some(path=>path.endsWith('.css')))
  throw new Error('PWA shell generation requires hashed JavaScript and CSS in index.html');
const core=['/index.html','/manifest.webmanifest','/office-logo.png',
  '/icons/icon-192.png','/icons/icon-512.png','/icons/apple-touch-icon.png',...assets];
const revision=createHash('sha256').update(JSON.stringify(core)).digest('hex').slice(0,12);
const template=await readFile(join(process.cwd(),'scripts/sw-template.js'),'utf8');
const serviceWorker=template.replace('__CACHE_VERSION__',revision)
  .replace('__PRECACHE_LIST__',JSON.stringify(core));
if(serviceWorker.includes('__CACHE_VERSION__')||serviceWorker.includes('__PRECACHE_LIST__'))
  throw new Error('Unreplaced PWA service worker placeholder');
await writeFile(join(outDir,'sw.js'),serviceWorker);
console.log('PWA assets ready:',{revision,iconSizes:[180,192,512],cachedShellPaths:core.length});
