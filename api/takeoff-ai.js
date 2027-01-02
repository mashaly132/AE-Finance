// Office-only AI adapter. Provider credentials stay on the server.
import {analyzeWithFallback,configuredProviders,models} from '../lib/takeoff-ai-providers.js';
const send=(res,status,body)=>res.status(status).json(body);
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return send(res,405,{error:'Method not allowed'});
 const auth=req.headers.authorization||'';
 if(!/^Bearer [\w.-]+$/.test(auth))return send(res,401,{error:'سجل الدخول أولاً'});
 const base=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(!base||!key)return send(res,503,{error:'إعداد اتصال المكتب غير متاح'});
 try{
  const headers={apikey:key,Authorization:auth};
  const u=await fetch(base+'/auth/v1/user',{headers,signal:AbortSignal.timeout(10000)});
  if(!u.ok)return send(res,401,{error:'انتهت جلسة الدخول'});
  const user=await u.json();
  const membership=await fetch(base+'/rest/v1/office_members?select=user_id&user_id=eq.'+encodeURIComponent(user.id)+'&active=eq.true',{headers,signal:AbortSignal.timeout(10000)});
  if(!membership.ok||!(await membership.json()).length)return send(res,403,{error:'غير مصرح لك باستخدام الأداة'});
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};}catch{return send(res,400,{error:'طلب غير صالح'});}
  if(body.action==='status'){
   const providers=configuredProviders();
   return send(res,200,{configured:providers.gemini||providers.cloudflare,providers,models});
  }
  if(!['plan','render'].includes(body.kind)||typeof body.image!=='string'||body.image.length>3600000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(body.image))return send(res,400,{error:'الصورة غير صالحة أو كبيرة'});
  if(['mep','shop-mep'].includes(body.purpose)&&(body.kind!=='plan'||!['EL','PL'].includes(body.mepGroup)))return send(res,400,{error:'اختر تخصص الكهرباء أو السباكة على بلان'});
  if(['front','project-render','lighting'].includes(body.purpose)&&body.kind!=='render')return send(res,400,{error:'واجهة التصميم تتطلب صورة ثري دي'});
  const result=await analyzeWithFallback(body);
  return send(res,result.status,result.body);
 }catch{
  return send(res,503,{error:'تعذر إكمال الاتصال. أعد المحاولة أو أدخل الأبعاد يدوياً.'});
 }
}
