import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=async path=>(await readFile(new URL(path,import.meta.url))).toString();
test('page reveal is keyed to navigation and client selection, not data refreshes',async()=>{
  const jsx=await read('./main.jsx');
  assert.match(jsx,/const pageViewKey=selectedClient&&activeClient/);
  assert.match(jsx,/key=\{pageViewKey\} className="page-entry"/);
  assert.match(jsx,/data-page=\{pageViewKey\}/);
});
test('mobile navigation retains six labeled accessible buttons and active state',async()=>{
  const jsx=await read('./main.jsx');
  assert.match(jsx,/className="bottom-nav" aria-label="تنقل الموبايل" data-active=\{tab\}/);
  assert.match(jsx,/className="bottom-nav-icon" aria-hidden="true"/);
  assert.match(jsx,/className="bottom-nav-label"/);
  assert.match(jsx,/aria-current=\{tab===i&&!selectedClient\?'page':undefined\}/);
});
test('animation avoids PDF print transforms and respects reduced motion',async()=>{
  const css=await read('./style.css');
  assert.match(css,/AE-FINANCE-PAGE-MOTION/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/\.bottom-nav\[data-active="5"\]::before/);
  assert.match(css,/@media print\{\s*\.page-entry/);
  assert.match(css,/\.page-entry>:not\(\.print-container\)/);
});
