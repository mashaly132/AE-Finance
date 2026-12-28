import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeWithFallback,configuredProviders,models} from '../lib/takeoff-ai-providers.js';
const env={GEMINI_API_KEY:'fake-gemini',CLOUDFLARE_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',CLOUDFLARE_AI_TOKEN:'fake-cloudflare'};
const body={kind:'plan',height:3,construction:'طوب أحمر',image:'data:image/jpeg;base64,AAAA'};
const result={rooms:[{name:'غرفة',length:4,width:3,shape:'rectangle',source:'4 m × 3 m'}],observations:[{room:'غرفة',trade:'أرضيات',description:'تشطيب مرئي',evidence:'صورة'}],missing:[]};
const response=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers});
const gemini=()=>response({candidates:[{finishReason:'STOP',content:{parts:[{text:'not final',thought:true},{text:JSON.stringify(result)}]}}]});
const cf=()=>response({success:true,result:{choices:[{message:{content:JSON.stringify(result)}}]}});
test('configured status never includes secrets; Gemini can work without Cloudflare',()=>{
 assert.deepEqual(configuredProviders(env),{gemini:true,cloudflare:true});
 assert.deepEqual(configuredProviders({GEMINI_API_KEY:'x'}),{gemini:true,cloudflare:false});
});
test('primary Gemini gets image, secure header, plan context, JSON schema; CF not called',async()=>{
 let calls=0;
 const outcome=await analyzeWithFallback(body,{env,fetcher:async(url,opts)=>{
  calls++;
  assert.ok(url.endsWith('/'+models.gemini.plan+':generateContent'));assert.ok(!url.includes(env.GEMINI_API_KEY));
  assert.equal(opts.headers['x-goog-api-key'],env.GEMINI_API_KEY);
  const p=JSON.parse(opts.body);assert.equal(p.contents[0].parts[1].inlineData.data,'AAAA');assert.match(p.contents[0].parts[0].text,/3 m/);assert.match(p.contents[0].parts[0].text,/طوب أحمر/);
  assert.equal(p.generationConfig.responseMimeType,'application/json');assert.ok(p.generationConfig.responseJsonSchema);return gemini();
 }});
 assert.equal(calls,1);assert.equal(outcome.status,200);assert.equal(outcome.body.provider,'gemini');assert.equal(outcome.body.rooms[0].length,4);
});
test('Gemini 429 falls back once to CF, with cooldown for subsequent files',async()=>{
 let calls=[];
 const outcome=await analyzeWithFallback({...body,kind:'render'},{env,fetcher:async(url,opts)=>{
  calls.push(url);
  if(url.includes('googleapis')){assert.ok(url.includes(models.gemini.render));return response({error:{status:'RESOURCE_EXHAUSTED'}},429,{'Retry-After':'15'});}
  const p=JSON.parse(opts.body);assert.equal(p.messages[1].content[1].image_url.url,body.image);return cf();
 }});
 assert.equal(calls.length,2);assert.equal(outcome.status,200);assert.equal(outcome.body.provider,'cloudflare');assert.equal(outcome.body.cooldowns.gemini,30);assert.deepEqual(outcome.body.rooms,[]);
});
test('skip blocked engine within a batch',async()=>{
 let calls=0;
 const outcome=await analyzeWithFallback({...body,skipProviders:['gemini']},{env,fetcher:async url=>{calls++;assert.ok(url.includes('cloudflare'));return cf();}});
 assert.equal(calls,1);assert.equal(outcome.body.provider,'cloudflare');
});
test('both limited: Cloudflare 4006 classified correctly; stop with 429',async()=>{
 const outcome=await analyzeWithFallback(body,{env,fetcher:async url=>url.includes('googleapis')?response({error:{status:'RESOURCE_EXHAUSTED',details:[{violations:[{quotaId:'RequestsPerDay'}]}]}},429):response({success:false,errors:[{code:4006}]},429)});
 assert.equal(outcome.status,429);assert.match(outcome.body.error,/Cloudflare: الحصة اليومية/);assert.match(outcome.body.error,/Gemini: الحصة اليومية/);assert.equal(outcome.body.cooldowns.cloudflare,86400);
});
test('malformed Gemini result falls back, without treating invalid output as success',async()=>{
 const outcome=await analyzeWithFallback(body,{env,fetcher:async url=>url.includes('googleapis')?response({candidates:[{content:{parts:[{text:'{}'}]}}]}):cf()});
 assert.equal(outcome.body.provider,'cloudflare');
});
test('blocked results do not trigger a second provider',async()=>{
 let calls=0;const outcome=await analyzeWithFallback(body,{env,fetcher:async()=>{calls++;return response({promptFeedback:{blockReason:'SAFETY'}});}});
 assert.equal(calls,1);assert.equal(outcome.status,422);
});
test('Gemini-only setup returns structured results',async()=>{
 const outcome=await analyzeWithFallback(body,{env:{GEMINI_API_KEY:'fake'},fetcher:async()=>gemini()});
 assert.equal(outcome.status,200);assert.equal(outcome.body.provider,'gemini');
});
test('provider temporary network failure falls back; absent providers fail safely',async()=>{
 const outcome=await analyzeWithFallback(body,{env,fetcher:async url=>{if(url.includes('googleapis'))throw Error('network');return cf();}});
 assert.equal(outcome.body.provider,'cloudflare');
 assert.equal((await analyzeWithFallback(body,{env:{}})).status,503);
});
test('office route preserves required authentication and member access',async()=>{
 const {default:handler}=await import('../api/takeoff-ai.js');
 const original=globalThis.fetch;const origEnv={...process.env};
 process.env.VITE_SUPABASE_URL='https://example.invalid';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='mock';process.env.GEMINI_API_KEY='fake';
 let membership=false,providerCalls=0;
 globalThis.fetch=async url=>{
  if(url.includes('/auth/v1/user'))return response({id:'member'});
  if(url.includes('/office_members'))return response(membership?[{user_id:'member'}]:[]);
  providerCalls++;return gemini();
 };
 async function invoke(auth,requestBody){const r={};await handler({method:'POST',headers:{authorization:auth},body:requestBody},{setHeader(){},status(n){r.status=n;return this;},json(x){r.body=x;return this;}});return r;}
 try{
  assert.equal((await invoke('',body)).status,401);
  assert.equal((await invoke('Bearer mock-token',body)).status,403);
  membership=true;
  const status=await invoke('Bearer mock-token',{action:'status'});
  assert.equal(status.body.providers.gemini,true);assert.equal(providerCalls,0);
  assert.equal((await invoke('Bearer mock-token',{...body,image:'invalid'})).status,400);
  assert.equal((await invoke('Bearer mock-token',body)).status,200);
  assert.equal(providerCalls,1);
 }finally{globalThis.fetch=original;for(const k of ['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','GEMINI_API_KEY']){if(origEnv[k]===undefined)delete process.env[k];else process.env[k]=origEnv[k];}}
});

test('render uses available Gemini model after upstream 503, not after quota',async()=>{
 let calls=[];
 const out=await analyzeWithFallback({...body,kind:'render'},{env,fetcher:async(url)=>{
  calls.push(url);
  return url.includes(models.gemini.render)?response({error:{status:'UNAVAILABLE'}},503):gemini();
 }});
 assert.equal(out.status,200);assert.equal(out.body.provider,'gemini');assert.equal(out.body.model,models.gemini.plan);assert.equal(out.body.geminiAlternate,true);assert.equal(calls.length,2);
 calls=[];
 const next=await analyzeWithFallback({...body,kind:'render',preferGeminiAlternate:true},{env,fetcher:async(url)=>{calls.push(url);return gemini();}});
 assert.equal(next.status,200);assert.equal(calls.length,1);assert.ok(calls[0].includes(models.gemini.plan));
});

test('plan switches to alternate Gemini vision model on temporary failure, retains plan output',async()=>{
 const calls=[];
 const out=await analyzeWithFallback(body,{env,fetcher:async (url,options)=>{
  calls.push(url);
  if(url.includes(models.gemini.plan))return response({error:{status:'UNAVAILABLE'}},503);
  assert.ok(url.includes(models.gemini.render));const p=JSON.parse(options.body);assert.equal(p.generationConfig.mediaResolution,'MEDIA_RESOLUTION_HIGH');return gemini();
 }});
 assert.equal(out.status,200);assert.equal(out.body.model,models.gemini.render);assert.equal(out.body.rooms[0].width,3);assert.equal(calls.length,2);
});

test('Cloudflare render disables thinking, reserves output budget and accepts typed fenced final text',async()=>{
 const payload={observations:result.observations};
 const out=await analyzeWithFallback({...body,kind:'render'},{env:{...env,GEMINI_API_KEY:undefined},fetcher:async(url,opts)=>{
  const p=JSON.parse(opts.body);assert.equal(p.chat_template_kwargs.enable_thinking,false);assert.ok(p.max_completion_tokens>=2500);
  return response({success:true,result:{choices:[{finish_reason:'stop',message:{reasoning_content:'do not use',content:[{type:'reasoning',text:'ignore'},{type:'text',text:'Result:\n```json\n'+JSON.stringify(payload)+'\n```'}]}}]}});
 }});
 assert.equal(out.status,200);assert.deepEqual(out.body.rooms,[]);assert.equal(out.body.observations.length,1);
});
test('truncated and empty output never counts as analyzed',async()=>{
 for(const data of [
  {result:{choices:[{finish_reason:'length',message:{content:JSON.stringify(result)}}]}},
  {result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({rooms:[],observations:[],missing:[]})}}]}},
  {result:{choices:[{finish_reason:'stop',message:{reasoning_content:JSON.stringify(result),content:null}}]}}
 ]){
  const out=await analyzeWithFallback({...body,kind:'render'},{env:{...env,GEMINI_API_KEY:undefined},fetcher:async()=>response(data)});
  assert.equal(out.status,502);
 }
});
test('503 plus invalid CF output advertises one short delayed retry; quota does not',async()=>{
 const fetcher=async url=>url.includes('googleapis')?response({error:{status:'UNAVAILABLE'}},503):response({result:{response:'invalid'}});
 const out=await analyzeWithFallback({...body,kind:'render'},{env,fetcher});
 assert.equal(out.status,503);assert.equal(out.body.retryAfter,20);
 const limited=await analyzeWithFallback(body,{env,fetcher:async url=>url.includes('googleapis')?response({error:{status:'RESOURCE_EXHAUSTED'}},429):response({result:{response:'invalid'}})});
 assert.equal(limited.status,429);assert.equal(limited.body.retryAfter,null);
});
test('no retry advice when upstream asks for a long wait',async()=>{
 const out=await analyzeWithFallback(body,{env,fetcher:async url=>url.includes('googleapis')?response({error:{status:'UNAVAILABLE'}},503,{'Retry-After':'300'}):response({result:{response:'invalid'}})});
 assert.equal(out.body.retryAfter,null);
});
test('browser retry is bounded, honors cancellation and never repeats quota',async()=>{
 const {retryTransientAnalysis}=await import('../src/takeoff-sources.js');
 const transient=Object.assign(Error('overload'),{status:503,code:'unavailable',retryAfter:20});
 let calls=0,waited=0;
 const value=await retryTransientAnalysis(async()=>{if(++calls===1)throw transient;return 'ok';},{wait:async ms=>waited+=ms});
 assert.equal(value,'ok');assert.equal(calls,2);assert.equal(waited,20000);
 calls=0;await assert.rejects(()=>retryTransientAnalysis(async()=>{calls++;throw transient;},{wait:async()=>{}}));assert.equal(calls,2);
 calls=0;await assert.rejects(()=>retryTransientAnalysis(async()=>{calls++;throw Object.assign(Error('quota'),{status:429,code:'rate_limit',retryAfter:20});},{wait:async()=>{}}));assert.equal(calls,1);
 calls=0;let stop=false;await assert.rejects(()=>retryTransientAnalysis(async()=>{calls++;throw transient;},{shouldStop:()=>stop,wait:async()=>{stop=true;}}));assert.equal(calls,1);
});

test('optional plan layout produces review-only markers and filters out invalid coordinates',async()=>{
 const annotations=[{discipline:'EL',symbol:1,x:.25,y:.4,room:'Bedroom',note:'Proposed socket'},{discipline:'EL',symbol:99,x:.2,y:.4},{discipline:'PL',symbol:0,x:1.5,y:.4}];
 const out=await analyzeWithFallback({...body,purpose:'layout'},{env,fetcher:async(url,opts)=>{
  const p=JSON.parse(opts.body);assert.ok(p.generationConfig.responseJsonSchema.properties.annotations);
  return response({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({annotations,missing:[]})}]}}]});
 }});
 assert.equal(out.status,200);assert.equal(out.body.annotations.length,1);assert.deepEqual(out.body.rooms,[]);assert.deepEqual(out.body.observations,[]);
});
test('dedicated MEP mode sends room context and preserves valid per-room markers for both providers',async()=>{
 const fixture={zones:[{id:'bath',name:'حمام',bounds:{x:.1,y:.1,w:.4,h:.4},note:'موضع ظاهر'}],annotations:[{zoneId:'bath',discipline:'PL',symbol:7,x:.3,y:.3,note:'صرف الحوض',evidence:'حوض ظاهر'}],missing:['موقع عمود الصرف غير ظاهر']};
 const request={...body,purpose:'mep',mepGroup:'PL',context:{rooms:['حمام'],observations:[]}};
 for(const provider of ['gemini','cloudflare']){
  const outcome=await analyzeWithFallback(request,{env:provider==='gemini'?{GEMINI_API_KEY:'fake'}:{CLOUDFLARE_ACCOUNT_ID:env.CLOUDFLARE_ACCOUNT_ID,CLOUDFLARE_AI_TOKEN:'fake'},fetcher:async(url,opts)=>{
   const input=JSON.parse(opts.body),prompt=provider==='gemini'?input.contents[0].parts[0].text:input.messages[1].content[0].text;
   assert.match(prompt,/PLUMBING ONLY/);assert.match(prompt,/حمام/);
   if(provider==='gemini'){assert.ok(input.generationConfig.responseJsonSchema.properties.zones);return response({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(fixture)}]}}]});}
   return response({success:true,result:{choices:[{message:{content:JSON.stringify(fixture)}}]}});
  }});
  assert.equal(outcome.status,200);assert.equal(outcome.body.annotations[0].symbol,7);assert.equal(outcome.body.zones[0].name,'حمام');assert.equal(outcome.body.rooms.length,0);
 }
});
test('combined render request extracts finishes and clean wall fronts in one call',async()=>{
 const front={room:'غرفة',label:'حائط TV',axis:'length',note:'نسب تقديرية',elements:[{type:'clad',x:.1,y:.1,w:.5,h:.5,description:'خشب',evidence:'مرئي'}]};
 const payload={rooms:[],observations:result.observations,missing:[],fronts:[front],frontMissing:[]};
 const outcome=await analyzeWithFallback({...body,kind:'render',purpose:'project-render',context:{rooms:['غرفة']}},{env,fetcher:async(url,opts)=>{const p=JSON.parse(opts.body);assert.ok(p.generationConfig.responseJsonSchema.properties.fronts);return response({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(payload)}]}}]});}});
 assert.equal(outcome.status,200);assert.equal(outcome.body.fronts.length,1);assert.equal(outcome.body.observations.length,1);
});
