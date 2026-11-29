// Encrypted and retrievable client portal codes for authenticated office staff.
// The browser NEVER receives the service key or AES key.
// Legacy hash-only codes remain usable until an engineer confirms their
// original value ("adopt") or explicitly rotates the code.
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const url=Deno.env.get("SUPABASE_URL");
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  ||JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
if(!url||!serviceKey)throw new Error("Portal admin not configured");

const admin=createClient(url,serviceKey,{
  auth:{persistSession:false,autoRefreshToken:false}
});
const encoder=new TextEncoder();
const dec=new TextDecoder();
const encryptionSeed=await crypto.subtle.digest("SHA-256",
  encoder.encode("AE-Finance|client-portal-code|AES-GCM|v1|"+serviceKey));
const encryptionKey=await crypto.subtle.importKey("raw",encryptionSeed,
  {name:"AES-GCM"},false,["encrypt","decrypt"]);
const uuidRe=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const codeRe=/^AF-[A-F0-9]{32}$/;
const originAllowed=(o:string|null)=>!o||
  o==="https://ae-finance-react.vercel.app"||
  /^https:\/\/ae-finance-react-[a-z0-9-]+-mashaly2\.vercel\.app$/.test(o);

function headers(origin:string|null){
  return {"Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store, private",
    "Pragma":"no-cache",
    "Referrer-Policy":"no-referrer",
    "Vary":"Origin",
    "X-Content-Type-Options":"nosniff",
    ...(origin?{"Access-Control-Allow-Origin":origin}:{})};
}
function send(origin:string|null,payload:unknown,status=200){
  return new Response(JSON.stringify(payload),{status,headers:headers(origin)});
}
function to64(bytes:Uint8Array){
  return btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(""));
}
function from64(s:string){
  return Uint8Array.from(atob(s),c=>c.charCodeAt(0));
}
async function hashCode(code:string){
  const digest=await crypto.subtle.digest("SHA-256",encoder.encode(code));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
async function encrypt(code:string){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=new Uint8Array(await crypto.subtle.encrypt(
    {name:"AES-GCM",iv},encryptionKey,encoder.encode(code)));
  return to64(iv)+"."+to64(encrypted);
}
async function decrypt(value:string){
  const parts=value.split(".");
  if(parts.length!==2)throw new Error("Unknown encrypted code format");
  const raw=await crypto.subtle.decrypt(
    {name:"AES-GCM",iv:from64(parts[0])},encryptionKey,from64(parts[1]));
  const code=dec.decode(raw);
  if(!codeRe.test(code))throw new Error("Invalid decrypted code");
  return code;
}
async function exposed(row:any){
  if(!row)return {exists:false};
  let code:string|null=null,legacy=!row.encrypted_code;
  if(row.encrypted_code){
    try{
      const restored=await decrypt(row.encrypted_code);
      if((await hashCode(restored))===row.code_hash)code=restored;
      else legacy=true;
    }catch{legacy=true;}
  }
  return {
    client_id:row.client_id,exists:true,enabled:row.enabled,
    updated_at:row.updated_at,code,legacy
  };
}
async function findAccess(id:string){
  const r=await admin.from("client_portal_access")
    .select("client_id,code_hash,encrypted_code,enabled,updated_at")
    .eq("client_id",id).maybeSingle();
  if(r.error)throw r.error;
  return r.data;
}

Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("Origin");
  if(!originAllowed(origin))return send(null,{error:"Origin not allowed"},403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{
    "Access-Control-Allow-Origin":origin||"https://ae-finance-react.vercel.app",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age":"600","Vary":"Origin"
  }});
  if(req.method!=="POST")return send(origin,{error:"Method not allowed"},405);
  const bearer=req.headers.get("Authorization")||"";
  if(!bearer.startsWith("Bearer "))return send(origin,{error:"غير مصرح لك بالدخول"},401);
  try{
    const token=bearer.slice(7);
    const {data:identity,error:identityError}=await admin.auth.getUser(token);
    if(identityError||!identity.user)return send(origin,{error:"انتهت جلسة المكتب. سجّل الدخول مرة أخرى."},401);
    const {data:member,error:memberError}=await admin.from("office_members")
      .select("active").eq("user_id",identity.user.id).maybeSingle();
    if(memberError)throw memberError;
    if(!member?.active)return send(origin,{error:"حساب مكتب غير مصرح"},403);
    const input=await req.json().catch(()=>({}));
    const action=String(input.action||"");
    if(action==="list"){
      const rows=[];
      for(let start=0;start<20000;start+=1000){
        const page=await admin.from("client_portal_access")
          .select("client_id,code_hash,encrypted_code,enabled,updated_at")
          .order("client_id").range(start,start+999);
        if(page.error)throw page.error;
        for(const row of page.data||[])rows.push(await exposed(row));
        if((page.data||[]).length<1000)break;
      }
      return send(origin,{codes:rows});
    }
    const id=String(input.client_id||"");
    if(!uuidRe.test(id))return send(origin,{error:"اختار عميل صحيح"},400);
    if(action==="get"){
      return send(origin,{access:await exposed(await findAccess(id))});
    }
    if(action==="create"||action==="rotate"){
      const client=await admin.from("clients").select("id,active").eq("id",id).maybeSingle();
      if(client.error)throw client.error;
      if(!client.data?.active)return send(origin,{error:"العميل غير موجود أو موقوف"},404);
      const previous=await findAccess(id);
      if(action==="create"&&previous)return send(origin,{error:"العميل عنده كود بالفعل. استخدم تغيير الكود."},409);
      if(action==="rotate"&&!previous)return send(origin,{error:"العميل ليس لديه كود حتى الآن"},404);
      const bytes=crypto.getRandomValues(new Uint8Array(16));
      const code="AF-"+Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("").toUpperCase();
      const hash=await hashCode(code),ciphertext=await encrypt(code);
      const engineerId=String(input.engineer_id||"");
      const payload:any={client_id:id,code_hash:hash,encrypted_code:ciphertext,
        enabled:true,updated_at:new Date().toISOString()};
      if(uuidRe.test(engineerId)){
        const engineer=await admin.from("engineers")
          .select("id").eq("id",engineerId).eq("active",true).maybeSingle();
        if(engineer.error)throw engineer.error;
        if(engineer.data)payload.modified_by_engineer_id=engineerId;
      }
      const saved=await admin.from("client_portal_access")
        .upsert(payload,{onConflict:"client_id"})
        .select("client_id,code_hash,encrypted_code,enabled,updated_at").single();
      if(saved.error)throw saved.error;
      return send(origin,{access:await exposed(saved.data)});
    }
    if(action==="adopt"){
      const previous=await findAccess(id);
      if(!previous)return send(origin,{error:"مافيش كود قديم للعميل"},404);
      const code=String(input.code||"").trim().toUpperCase();
      if(!codeRe.test(code)||await hashCode(code)!==previous.code_hash)
        return send(origin,{error:"الكود المدخل غير مطابق للكود الحالي"},400);
      const saved=await admin.from("client_portal_access")
        .update({encrypted_code:await encrypt(code),updated_at:new Date().toISOString()})
        .eq("client_id",id).eq("code_hash",previous.code_hash)
        .select("client_id,code_hash,encrypted_code,enabled,updated_at").maybeSingle();
      if(saved.error)throw saved.error;
      if(!saved.data)return send(origin,{error:"الكود اتغير قبل الحفظ. أعد المحاولة"},409);
      return send(origin,{access:await exposed(saved.data)});
    }
    if(action==="toggle"){
      const previous=await findAccess(id);
      if(!previous)return send(origin,{error:"مافيش كود للعميل"},404);
      const state=input.enabled===true;
      const saved=await admin.from("client_portal_access")
        .update({enabled:state,updated_at:new Date().toISOString()})
        .eq("client_id",id)
        .select("client_id,code_hash,encrypted_code,enabled,updated_at").single();
      if(saved.error)throw saved.error;
      return send(origin,{access:await exposed(saved.data)});
    }
    return send(origin,{error:"طلب غير معروف"},400);
  }catch{
    return send(origin,{error:"تعذر إدارة كود العميل، حاول تاني."},503);
  }
});
