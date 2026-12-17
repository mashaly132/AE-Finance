import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url));
test('manifest has real 192 and 512 icons and standalone display',async()=>{
  const manifest=JSON.parse((await read('../public/manifest.webmanifest')).toString());
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.scope,'/');
  assert.equal(manifest.lang,'ar');
  assert.deepEqual(manifest.icons.map(icon=>icon.sizes),['192x192','512x512','512x512']);
  assert.ok(manifest.icons.some(icon=>icon.purpose==='maskable'));
});
test('postbuild generated PNG icons with correct dimensions',async()=>{
  for(const size of [192,512]){
    const png=await read(`../dist/icons/icon-${size}.png`);
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
    assert.ok(png.length>1000);
  }
  const favicon=await read('../dist/icons/favicon-64.png');
  assert.equal(favicon.readUInt32BE(16),64);
  const maskable=await read('../dist/icons/icon-maskable-512.png');
  assert.equal(maskable.readUInt32BE(16),512);
});
test('precache is deployment-versioned and includes entry JS and CSS',async()=>{
  const sw=(await read('../dist/sw.js')).toString();
  assert.match(sw,/ae-finance-shell-[a-f0-9]{12}/);
  assert.match(sw,/\/assets\/index-[^"\]]+\.js/);
  assert.match(sw,/\/assets\/index-[^"\]]+\.css/);
  assert.doesNotMatch(sw,/__PRECACHE_LIST__|__CACHE_VERSION__/);
  assert.match(sw,/url\.origin!==self\.location\.origin/);
  assert.match(sw,/request\.headers\.has\('Authorization'\)/);
  assert.match(sw,/SAFE_STATIC\.test\(url\.pathname\)/);
});
test('HTML advertises manifest and iOS icon and SW is not rewritten',async()=>{
  const html=(await read('../dist/index.html')).toString();
  const vercel=JSON.parse((await read('../vercel.json')).toString());
  assert.match(html,/rel="manifest"/);
  assert.match(html,/apple-touch-icon/);
  assert.match(vercel.rewrites[0].source,/sw/);
  assert.ok(vercel.headers.some(x=>x.source==='/sw.js'));
});
