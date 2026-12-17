// Public, read-only client portal endpoint.
// No office JWT is accepted for granting client access: only a high-entropy
// one-time-shared code whose SHA-256 fingerprint is stored behind office RLS.
// Secret/service-role key stays exclusively in the Supabase Edge runtime.
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const projectUrl = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  || JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
if (!projectUrl || !serviceKey) throw new Error("Portal server not configured");
const db = createClient(projectUrl, serviceKey, {
  auth: { persistSession:false, autoRefreshToken:false }
});
const origins = (Deno.env.get("APP_ORIGINS") || "").split(",").map(s => s.trim()).filter(Boolean);
const mainOrigin = origins[0] || "null";
const allowedOrigin = (origin: string | null) => !origin || origins.includes(origin);

const response = (origin: string | null, data: unknown, status=200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type":"application/json; charset=utf-8",
      "Cache-Control":"no-store, private",
      "Vary":"Origin",
      "X-Content-Type-Options":"nosniff",
      ...(origin?{"Access-Control-Allow-Origin":origin}:{})
    }
  });

async function fingerprint(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte=>byte.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async (req:Request) => {
  const origin=req.headers.get("origin");
  if (!allowedOrigin(origin)) return response(null,{error:"Forbidden origin"},403);
  if(req.method==="OPTIONS")return new Response(null,{
    status:204,
    headers:{
      "Access-Control-Allow-Origin":origin||mainOrigin,
      "Access-Control-Allow-Headers":"content-type,apikey",
      "Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Max-Age":"600",
      "Vary":"Origin"
    }
  });
  if(req.method!=="POST")return response(origin,{error:"Method not allowed"},405);
  if(Number(req.headers.get("content-length")||0)>1024)
    return response(origin,{error:"طلب غير صالح"},413);
  try {
    // Throttle requests even if the supplied code is malformed.
    const ip = (req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ||
      "unknown").slice(0,128);
    const ipHash=await fingerprint(ip);
    const since=new Date(Date.now()-10*60*1000).toISOString();
    const attemptCount=await db.from("client_portal_login_attempts")
      .select("id",{head:true,count:"exact"})
      .eq("origin_hash",ipHash).gte("created_at",since);
    if(attemptCount.error)throw attemptCount.error; // Fail closed.
    if((attemptCount.count||0)>=25)
      return response(origin,{error:"محاولات كثيرة، حاول بعد 10 دقائق"},429);
    const log=await db.from("client_portal_login_attempts").insert({origin_hash:ipHash});
    if(log.error)throw log.error;

    const input=await req.json().catch(()=>({}));
    const code=String(input?.code||"").trim().toUpperCase();
    if(!/^AF-[A-F0-9]{32}$/.test(code))
      return response(origin,{error:"كود الدخول غير صحيح أو تم إيقافه"},401);
    const codeHash=await fingerprint(code);
    const entry=await db.from("client_portal_access").select("client_id,enabled")
      .eq("code_hash",codeHash).maybeSingle();
    if(entry.error)throw entry.error;
    if(!entry.data?.enabled)
      return response(origin,{error:"كود الدخول غير صحيح أو تم إيقافه"},401);

    const c=await db.from("clients")
      .select("id,name,project_name,active,progress_items,estimated_project_budget,supervision_percent")
      .eq("id",entry.data.client_id).maybeSingle();
    if(c.error)throw c.error;
    if(!c.data?.active)
      return response(origin,{error:"كود الدخول غير صحيح أو تم إيقافه"},401);

    const categories=await db.from("expense_categories")
      .select("id,name,active,sort_order,counts_toward_progress")
      .order("sort_order");
    if(categories.error)throw categories.error;
    const transactions=[];
    for(let start=0; start<20000; start+=1000){
      const page=await db.from("transactions")
        .select("id,transaction_type,amount,transaction_date,description,notes,expense_category_id,expense_kind,payment_method,supervision_source_deposit_id")
        .eq("client_id",c.data.id)
        .is("deleted_at",null)
        .order("transaction_date",{ascending:false})
        .order("id",{ascending:false})
        .range(start,start+999);
      if(page.error)throw page.error;
      for(const t of page.data||[]){
        if(t.transaction_type==="supervision"&&t.supervision_source_deposit_id)continue;
        // Whitelist only columns appropriate for client viewing.
        transactions.push({
          id:t.id,
          client_id:c.data.id,
          transaction_type:t.transaction_type,
          amount:t.amount,
          transaction_date:t.transaction_date,
          description:t.description,
          notes:t.notes,
          expense_category_id:t.expense_category_id,
          expense_kind:t.expense_kind,
          payment_method:t.payment_method
        });
      }
      if((page.data||[]).length<1000)break;
    }
    const {id,name,project_name,progress_items,estimated_project_budget,supervision_percent}=c.data;
    return response(origin,{
      client:{id,name,project_name,progress_items,estimated_project_budget,supervision_percent},
      categories:categories.data||[],
      transactions
    });
  }catch(_error){
    // Never send internal table/secret details or client identifiers to guests.
    return response(origin,{error:"تعذر تحميل بيانات العميل. حاول مجددًا."},503);
  }
});
