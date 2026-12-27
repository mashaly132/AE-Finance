import test from 'node:test';
import assert from 'node:assert/strict';
import {importSources,analyzeQueue} from './takeoff-sources.js';

test('imports more than 24 sources from multiple files and pages', async()=>{
 const sources=[];
 const read=async function*(file,kind){for(let page=1;page<=file.pages;page++)yield {id:file.name+page,name:file.name,kind,page};};
 const result=await importSources([{name:'plan',pages:30},{name:'render',pages:41}],'plan',{read,onSource:s=>sources.push(s)});
 assert.equal(result.added,71);assert.equal(sources.length,71);assert.equal(result.errors.length,0);
});
test('bad file does not discard successful files and previous pages',async()=>{
 const sources=[];
 const read=async function*(file){yield {id:file.name};if(file.bad)throw Error('corrupt page');};
 const result=await importSources([{name:'one'},{name:'bad',bad:true},{name:'three'}],'plan',{read,onSource:s=>sources.push(s)});
 assert.deepEqual(sources.map(s=>s.id),['one','bad','three']);assert.equal(result.errors.length,1);
});
test('sequential analysis processes all 42 sources and stops on quota without removing success',async()=>{
 const sources=Array.from({length:42},(_,i)=>({id:i})),seen=[];let running=0;
 const full=await analyzeQueue(sources,{analyze:async s=>{assert.equal(running++,0);await Promise.resolve();running--;return s;},onSuccess:s=>seen.push(s.id)});
 assert.equal(full.done,42);assert.equal(new Set(seen).size,42);
 seen.length=0;
 const partial=await analyzeQueue(sources,{analyze:async s=>{if(s.id===5)throw Object.assign(Error('quota'),{status:429});return s;},onSuccess:s=>seen.push(s.id)});
 assert.deepEqual(seen,[0,1,2,3,4]);assert.deepEqual(partial,{done:5,failed:1,attempted:6,remaining:36,halted:true});
});
