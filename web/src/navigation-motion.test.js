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
test('mobile navigation retains seven labeled accessible buttons and active state',async()=>{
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
  assert.match(css,/\.bottom-nav\[data-active="6"\]::before/);
  assert.match(css,/@media print\{\s*\.page-entry/);
  assert.match(css,/\.page-entry>:not\(\.print-container\)/);
});

test('desktop navigation has a shared sliding highlight, animated icon and seven positions',async()=>{
  const jsx=await read('./main.jsx');
  const css=await read('./style.css');
  assert.match(jsx,/className="desktop-nav" aria-label="التنقل الرئيسي" data-active=\{tab\}/);
  assert.match(jsx,/className="desktop-nav-icon" aria-hidden="true"/);
  assert.match(jsx,/className="desktop-nav-label"/);
  assert.match(css,/AE-FINANCE-DESKTOP-NAV-MOTION/);
  assert.match(css,/\.sidebar \.desktop-nav::before/);
  assert.match(css,/\.sidebar \.desktop-nav::after/);
  assert.match(css,/aeDesktopNavIconPop/);
  assert.match(css,/--desktop-nav-row:54px/);
  assert.match(css,/--desktop-nav-gap:8px/);
  for(let i=0;i<7;i++)assert.ok(css.includes(`data-active="${i}"]{--desktop-nav-index:${i}`));
});
test('desktop motion respects reduced motion and does not change mobile navigation',async()=>{
  const css=await read('./style.css');
  assert.match(css,/@media\(min-width:780px\)\{\s*\.sidebar \.desktop-nav/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\s*\.sidebar \.desktop-nav::before/);
  assert.match(css,/\.sidebar \.desktop-nav \.nav-item\.active \.desktop-nav-icon\{animation:none!important/);
  assert.match(css,/\.bottom-nav\[data-active="5"\]::before/);
});


test('desktop sidebar remains fixed at 238px on every page including customers',async()=>{
  const css=await read('./style.css');
  assert.match(css,/AE-FINANCE-FIXED-DESKTOP-SIDEBAR/);
  assert.match(css,/--desktop-sidebar-width:238px/);
  assert.match(css,/\.shell>\.sidebar\{[\s\S]*?min-width:var\(--desktop-sidebar-width\)/);
  assert.match(css,/\.shell>\.sidebar\{[\s\S]*?max-width:var\(--desktop-sidebar-width\)/);
  assert.match(css,/\.shell>\.workarea\{[\s\S]*?margin-right:var\(--desktop-sidebar-width\)/);
  assert.match(css,/html\{scrollbar-gutter:stable\}/);
  assert.match(css,/\.shell>\.sidebar \.desktop-nav \.nav-item\{[\s\S]*?min-height:var\(--desktop-nav-row\)/);
  assert.match(css,/\.shell>\.sidebar \.desktop-nav \.desktop-nav-icon\{[\s\S]*?flex:0 0 37px/);
});
