import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { inflateSync,deflateSync } from 'node:zlib';
import { join } from 'node:path';

// The office-approved gold AE icon is preserved in a compact indexed PNG.
// Keep the source art identical at every output size; don't redraw its monogram.
const outDir=join(process.cwd(),'dist');
const approvedBytes=Buffer.from((await readFile(join(process.cwd(),'scripts/approved-icon.base64'),'utf8')).trim(),'base64');
if(approvedBytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')
  throw new Error('Approved logo asset is not a valid PNG');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function parseApprovedPng(buffer){
  let pos=8,width=0,height=0,palette=null,alpha=null;
  const compressed=[];
  while(pos<buffer.length){
    const n=buffer.readUInt32BE(pos),type=buffer.toString('ascii',pos+4,pos+8);
    const body=buffer.subarray(pos+8,pos+8+n);
    pos+=n+12;
    if(type==='IHDR'){
      width=body.readUInt32BE(0);height=body.readUInt32BE(4);
      if(body[8]!==8||body[9]!==3||width>2048||height>2048)
        throw new Error('Unsupported logo source PNG format');
    }else if(type==='PLTE')palette=body;
    else if(type==='tRNS')alpha=body;
    else if(type==='IDAT')compressed.push(body);
    else if(type==='IEND')break;
  }
  if(!width||!height||!palette||!compressed.length)
    throw new Error('The approved icon has missing PNG data');
  const bytes=inflateSync(Buffer.concat(compressed));
  const result=Buffer.alloc(width*height*4);
  let at=0,previous=Buffer.alloc(width);
  for(let y=0;y<height;y++){
    const filter=bytes[at++],current=Buffer.alloc(width);
    for(let x=0;x<width;x++){
      const raw=bytes[at++],left=x?current[x-1]:0,up=previous[x],upleft=x?previous[x-1]:0;
      let prediction=0;
      if(filter===1)prediction=left;
      else if(filter===2)prediction=up;
      else if(filter===3)prediction=Math.floor((left+up)/2);
      else if(filter===4){
        const p=left+up-upleft,a=Math.abs(p-left),b=Math.abs(p-up),c=Math.abs(p-upleft);
        prediction=a<=b&&a<=c?left:b<=c?up:upleft;
      }else if(filter!==0)throw new Error('Unknown PNG scanline filter');
      current[x]=(raw+prediction)&255;
      const idx=current[x],offset=(y*width+x)*4;
      if(idx*3+2>=palette.length)throw new Error('Palette pixel is out of range');
      result[offset]=palette[idx*3];
      result[offset+1]=palette[idx*3+1];
      result[offset+2]=palette[idx*3+2];
      result[offset+3]=alpha?.[idx]??255;
    }
    previous=current;
  }
  return {width,height,pixels:result};
}
const art=parseApprovedPng(approvedBytes);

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
function sample(u,v){
  const px=clamp(u*art.width-.5,0,art.width-1),py=clamp(v*art.height-.5,0,art.height-1);
  const x0=Math.floor(px),x1=Math.min(x0+1,art.width-1),y0=Math.floor(py),y1=Math.min(y0+1,art.height-1);
  const dx=px-x0,dy=py-y0;
  const out=[0,0,0,255];
  for(let c=0;c<3;c++){
    const idx=(x,y)=>(y*art.width+x)*4+c;
    const top=art.pixels[idx(x0,y0)]*(1-dx)+art.pixels[idx(x1,y0)]*dx;
    const bottom=art.pixels[idx(x0,y1)]*(1-dx)+art.pixels[idx(x1,y1)]*dx;
    out[c]=Math.round(top*(1-dy)+bottom*dy);
  }
  return out;
}
function iconPng(size,maskable=false){
  const rows=Buffer.alloc(size*(1+size*4));
  // Android's adaptive launcher may clip outside a central safe circle.
  // Inset the approved full icon for that variant without altering the art.
  const inset=maskable ? 0.12 : 0,scale=1-2*inset;
  for(let y=0;y<size;y++){
    const row=y*(1+size*4);rows[row]=0;
    for(let x=0;x<size;x++){
      const u=((x+.5)/size-inset)/scale,v=((y+.5)/size-inset)/scale;
      const rgb=(u>=0&&u<=1&&v>=0&&v<=1)?sample(u,v):[15,24,32,255];
      const index=row+1+x*4;
      rows[index]=rgb[0];rows[index+1]=rgb[1];rows[index+2]=rgb[2];rows[index+3]=255;
    }
  }
  const head=Buffer.alloc(13);head.writeUInt32BE(size,0);head.writeUInt32BE(size,4);
  head[8]=8;head[9]=6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    pngChunk('IHDR',head),pngChunk('IDAT',deflateSync(rows,{level:9})),
    pngChunk('IEND',Buffer.alloc(0))]);
}
await mkdir(join(outDir,'icons'),{recursive:true});
const names=[['favicon-64',64,false],['apple-touch-icon',180,false],
  ['icon-192',192,false],['icon-512',512,false],['icon-maskable-512',512,true]];
for(const [name,size,maskable] of names)
  await writeFile(join(outDir,'icons',name+'.png'),iconPng(size,maskable));

const html=await readFile(join(outDir,'index.html'),'utf8');
const assets=Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g),m=>m[1]);
if(!assets.some(path=>path.endsWith('.js'))||!assets.some(path=>path.endsWith('.css')))
  throw new Error('PWA shell generation requires hashed JavaScript and CSS in index.html');
const core=['/index.html','/manifest.webmanifest','/office-logo.png',
  ...names.map(([name])=>'/icons/'+name+'.png'),...assets];
const revision=createHash('sha256').update(JSON.stringify(core))
  .update(approvedBytes).digest('hex').slice(0,12);
const template=await readFile(join(process.cwd(),'scripts/sw-template.js'),'utf8');
const serviceWorker=template.replace('__CACHE_VERSION__',revision)
  .replace('__PRECACHE_LIST__',JSON.stringify(core));
if(serviceWorker.includes('__CACHE_VERSION__')||serviceWorker.includes('__PRECACHE_LIST__'))
  throw new Error('Unreplaced PWA service worker placeholder');
await writeFile(join(outDir,'sw.js'),serviceWorker);
console.log('PWA icons ready:',{source:`${art.width}x${art.height} (approved AE gold)`,
  revision,icons:names.map(([n,size])=>`${n}:${size}`),cachedShellPaths:core.length});
