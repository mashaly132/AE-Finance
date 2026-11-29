import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Copy, Download, Eye, EyeOff, KeyRound, LockKeyhole, LogOut, RefreshCw, ShieldCheck, UserRound, Wallet, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Logo, Button, Modal, ProjectProgressBar, ReportDocument, ExpenseBreakdown } from './components';
import { supabase, url, key, dateAr, formatMoney, isoToday, hydrateTransactions } from './data';
import { exportPdf, groupExpenses, reportMetrics } from './export';
import { projectProgressPlan, projectProgressSummary } from './progress';

// The code is shown to office staff only once, at creation or rotation.
// All other office lookups expose activation status, NEVER the plaintext code.
export async function createClientAccessCode(clientId,engineerId) {
  if(!supabase)throw new Error('اتصال المكتب غير متاح');
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  const code='AF-'+Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
  const buffer=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
  const code_hash=Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('');
  const {error}=await supabase.from('client_portal_access').upsert({
    client_id:clientId,code_hash,enabled:true,modified_by_engineer_id:engineerId,updated_at:new Date().toISOString()
  },{onConflict:'client_id'});
  if(error)throw error;
  return code;
}

export function ClientPortalAccess({ client, engineerId, onClose }) {
  const [state,setState]=useState(null),[created,setCreated]=useState(''),[loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
  useEffect(()=>{
    let active=true;
    (async()=>{
      const r=await supabase.from('client_portal_access').select('enabled,updated_at')
        .eq('client_id',client.id).maybeSingle();
      if(active){setLoading(false); if(r.error)setError(r.error.message); else setState(r.data);}
    })().catch(e=>{if(active){setError(e?.message||'تعذر جلب حالة الكود');setLoading(false);}});
    return()=>{active=false;};
  },[client.id]);
  const create=async()=>{
    setError('');setBusy(true);setCopied(false);
    try{
      const code=await createClientAccessCode(client.id,engineerId);
      setCreated(code);
      setState({enabled:true,updated_at:new Date().toISOString()});
    }catch(e){setError(e?.message||'تعذر إنشاء الكود');}finally{setBusy(false);}
  };
  const toggle=async()=>{
    setError('');setBusy(true);
    try{
      const next=!state.enabled;
      const {error}=await supabase.from('client_portal_access')
        .update({enabled:next,updated_at:new Date().toISOString(),modified_by_engineer_id:engineerId})
        .eq('client_id',client.id);
      if(error)throw error;
      setState({...state,enabled:next});
      setCreated('');
    }catch(e){setError(e?.message||'تعذر تحديث الحالة');}finally{setBusy(false);}
  };
  const copy=async()=>{try{await navigator.clipboard.writeText(created);setCopied(true);}
    catch{setError('المتصفح رفض النسخ. انسخ الكود الظاهر يدويًا.');}};
  return <Modal title="كود دخول العميل" subtitle={client.name} onClose={onClose}>
    <div className="portal-admin-box">
      <div className="portal-admin-status">
        <ShieldCheck size={22}/>
        <div><strong>{loading?'جارٍ فحص الكود...':state?.enabled?'دخول العميل مفعّل':state?'دخول العميل موقوف':'لم يتم إنشاء كود للعميل'}</strong>
          <small>العميل يشوف حسابه وإنجاز مشروعه ويحمّل PDF فقط، من غير تعديل.</small>
        </div>
      </div>
      <p className="portal-security-notice">الكود سري، بيتعرض لك مرة واحدة عند إنشائه. لو نسيته اعمل كود جديد؛ القديم بيتلغى فورًا.</p>
      {created&&<div className="portal-new-code">
        <span>الكود الجديد — انسخه وابعته للعميل بشكل خاص</span>
        <code dir="ltr">{created}</code>
        <Button variant="outline" onClick={copy}><Copy size={16}/> {copied?'تم النسخ':'نسخ الكود'}</Button>
      </div>}
      {error&&<p className="inline-error" role="alert">{error}</p>}
      <Button disabled={loading||busy} onClick={create}><KeyRound size={17}/> {busy?'جارٍ الحفظ...':state?'تغيير كود العميل':'إنشاء كود للعميل'}</Button>
      {state&&<Button variant="outline" disabled={busy||loading} onClick={toggle}>
        {state.enabled?'إيقاف دخول العميل':'تفعيل دخول العميل'}
      </Button>}
      <div className="portal-client-link"><span>رابط تسجيل دخول العميل:</span>
        <a href="https://ae-finance-react.vercel.app/#/client" target="_blank" rel="noreferrer">ae-finance-react.vercel.app/#/client</a>
      </div>
    </div>
  </Modal>;
}

// Creates initial codes for clients who do not have one, without invalidating
// already distributed codes. Results are displayed only for this one session.
export function BulkClientPortalCodes({clients,engineerId,onClose}) {
  const [existing,setExisting]=useState([]);
  const [generated,setGenerated]=useState([]);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    let mounted=true;
    (async()=>{
      const {data,error}=await supabase.from('client_portal_access').select('client_id');
      if(error)throw error;
      if(mounted){setExisting((data||[]).map(r=>r.client_id));setLoading(false);}
    })().catch(e=>{if(mounted){setError(e?.message||'تعذر تحميل الأكواد');setLoading(false);}});
    return()=>{mounted=false;};
  },[]);
  const missing=clients.filter(c=>c.active&&!existing.includes(c.id));
  const createAll=async()=>{
    setError('');setBusy(true);
    try{
      for(const client of missing){
        const code=await createClientAccessCode(client.id,engineerId);
        setGenerated(current=>[...current,{id:client.id,name:client.name,code}]);
        setExisting(current=>[...current,client.id]);
      }
    }catch(e){setError('اتعمل جزء من الأكواد، لكن حصلت مشكلة: '+(e?.message||'حاول تاني'));}
    finally{setBusy(false);}
  };
  const copyAll=async()=>{
    const output=generated.map(c=>`${c.name}: ${c.code}`).join('\n');
    try{await navigator.clipboard.writeText(output);}catch{setError('انسخ الأكواد الظاهرة يدويًا.');}
  };
  return <Modal title="أكواد متابعة العملاء" subtitle="إنشاء كود آمن لكل عميل جديد" onClose={onClose}>
    <div className="portal-admin-box">
      <p className="portal-security-notice">هتعمل كود منفصل لكل عميل لسه ما عندوش كود. الأكواد الحالية مش هتتغير. احتفظ بالأكواد الجديدة دلوقتي لأنها مش هتظهر تاني بعد إغلاق النافذة.</p>
      <p className="portal-summary-count">{loading?'جارٍ التحميل...':`${existing.length} عميل عنده كود • ${missing.length} عميل بدون كود`}</p>
      {error&&<p className="inline-error" role="alert">{error}</p>}
      {missing.length>0&&<Button disabled={loading||busy} onClick={createAll}><KeyRound size={17}/>{busy?'بننشئ الأكواد...':`إنشاء أكواد ${missing.length} عميل`}</Button>}
      {generated.length>0&&<div className="portal-bulk-created"><strong>الأكواد الجديدة</strong>
        {generated.map(r=><div key={r.id}><span>{r.name}</span><code dir="ltr">{r.code}</code></div>)}
        <Button variant="outline" onClick={copyAll}><Copy size={16}/> نسخ جميع الأكواد</Button>
      </div>}
      {!loading&&!missing.length&&!generated.length&&<p className="portal-all-created">كل العملاء النشطين عندهم كود بالفعل. لو عايز تغيّر كود عميل، افتح صفحته واضغط «كود دخول العميل».</p>}
      <p className="portal-client-link">صفحة دخول العميل: ae-finance-react.vercel.app/#/client</p>
    </div>
  </Modal>;
}
export function ClientPortal({ onBack }) {
  const [code,setCode]=useState(''),[show,setShow]=useState(false),[details,setDetails]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [filter,setFilter]=useState('all'),[downloading,setDownloading]=useState(false);
  const enter=async event=>{
    event.preventDefault();setError('');setBusy(true);
    try{
      if(!navigator.onLine)throw new Error('دخول العميل يحتاج اتصال بالإنترنت');
      const response=await fetch(`${url}/functions/v1/client-portal`,{
        method:'POST',
        headers:{'content-type':'application/json',...(key?{apikey:key}:{})},
        body:JSON.stringify({code:code.trim().toUpperCase()}),
        cache:'no-store',
        credentials:'omit'
      });
      const answer=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(answer.error||'تعذر تسجيل دخول العميل');
      if(!answer.client||!Array.isArray(answer.transactions)||!Array.isArray(answer.categories))
        throw new Error('استجابة غير صالحة من بوابة العميل');
      setDetails(answer);setCode('');setFilter('all');
    }catch(e){setError(e?.message||'كود غير صحيح');}finally{setBusy(false);}
  };
  const client=details?.client;
  const categories=details?.categories||[];
  const plan=useMemo(()=>projectProgressPlan(categories,client?.progress_items),[categories,client?.progress_items]);
  const summary=useMemo(()=>projectProgressSummary(plan),[plan]);
  const rows=useMemo(()=>details?hydrateTransactions(details.transactions,[details.client],[],categories):[],[details]);
  const financial=useMemo(()=>reportMetrics(rows),[rows]);
  const due=Math.round(financial.exp*(Number(client?.supervision_percent)||0)/100);
  const visible=useMemo(()=>rows.filter(r=>filter==='all'||r.transaction_type===filter||filter.startsWith('category:')&&r.transaction_type==='expense'&&r.expense_category_id===filter.slice(9)),[rows,filter]);
  const pdf=async()=>{
    setDownloading(true);setError('');
    try{await exportPdf(document.getElementById('client-portal-print'),`AE-Finance-${isoToday()}-Client.pdf`);}
    catch(e){setError('تعذر تحميل PDF: '+(e?.message||'حاول مجددًا'));}
    finally{setDownloading(false);}
  };
  if(!details)return <div className="portal-login-screen">
    <div className="portal-login-panel"><Logo size="auth"/>
      <span className="eyebrow">AE FINANCE / CLIENT PORTAL</span>
      <h1>متابعة مشروعك</h1>
      <p className="muted">ادخل كود العميل الخاص بيك لمتابعة المصروفات ونسبة الإنجاز وتحميل التقرير PDF.</p>
      <form className="form-stack" onSubmit={enter}>
        <label className="form-field"><span>كود دخول العميل</span>
          <div className="password-wrap">
            <input dir="ltr" autoComplete="off" spellCheck="false" type={show?'text':'password'}
              placeholder="AF-..." value={code} onChange={e=>setCode(e.target.value)}
              maxLength={35} required/>
            <button type="button" className="portal-eye" onClick={()=>setShow(!show)} aria-label={show?'إخفاء الكود':'إظهار الكود'}>
              {show?<EyeOff size={19}/>:<Eye size={19}/>}
            </button>
          </div></label>
        {error&&<p className="inline-error" role="alert">{error}</p>}
        <Button type="submit" disabled={busy||!code.trim()}>{busy?<RefreshCw size={17} className="spin"/>:<LockKeyhole size={17}/>} {busy?'جاري التحقق...':'دخول حساب العميل'}</Button>
      </form>
      <button className="portal-back-link" type="button" onClick={onBack}><ArrowRight size={16}/> العودة لدخول المكتب</button>
      <p className="portal-login-hint"><ShieldCheck size={15}/> الحساب للمتابعة فقط. لا يمكن تعديل أي بيانات.</p>
    </div>
  </div>;
  return <div className="portal-shell" dir="rtl">
    <header className="portal-header"><div className="portal-header-brand"><Logo size="header"/>
      <div><small>بوابة متابعة العميل</small><h1>{client.name}</h1></div></div>
      <Button variant="outline" onClick={()=>{setDetails(null);setCode('');setError('');}}><LogOut size={16}/> خروج العميل</Button>
    </header>
    <main className="portal-main">
      <div className="portal-intro"><div><span>متابعة المشروع • عرض فقط</span><h2>{client.project_name||client.name}</h2></div>
        <div className="portal-actions"><Button onClick={pdf} disabled={downloading}>
          <Download size={17}/> {downloading?'جارٍ تجهيز PDF...':'تحميل التقرير PDF'}</Button></div>
      </div>
      {error&&<p className="inline-error" role="alert">{error}</p>}
      <div className="portal-progress"><ProjectProgressBar summary={summary}/></div>
      <section className="portal-financial-cards">
        <div><span>إجمالي الإيداعات</span><strong dir="ltr">{formatMoney(financial.dep)}</strong></div>
        <div><span>إجمالي المصروفات</span><strong dir="ltr">{formatMoney(financial.exp)}</strong></div>
        <div><span>الإشراف المحصل</span><strong dir="ltr">{formatMoney(financial.sup)}</strong></div>
        <div><span>الرصيد الحالي</span><strong dir="ltr">{formatMoney(financial.dep-financial.exp-financial.sup)}</strong></div>
      </section>
      <section className="panel"><div className="panel-head"><h3>بنود المصروفات — خامات ومصنعية</h3></div>
        <ExpenseBreakdown groups={groupExpenses(rows)}/>
      </section>
      <section className="panel"><div className="panel-head"><h3>حركة الحساب</h3><span>{visible.length} معاملة</span></div>
        <label className="portal-filter"><span>عرض</span><select value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">كل المعاملات</option>
          <option value="expense">المصروفات</option><option value="deposit">الإيداعات</option>
          <option value="supervision">نسبة الإشراف</option>
          {categories.filter(cat=>rows.some(r=>r.transaction_type==='expense'&&r.expense_category_id===cat.id))
            .map(cat=><option key={cat.id} value={`category:${cat.id}`}>{cat.name}</option>)}
        </select></label>
        <div className="portal-ledger">{visible.length?visible.map(row=><div key={row.id} className="portal-ledger-row">
          <div><strong>{row.description||'معاملة'}</strong><small>{dateAr(row.transaction_date)} • {row.categoryName||'بدون بند'} {row.expense_kind==='materials'?'• خامات':row.expense_kind==='labor'?'• مصنعية':''}</small></div>
          <b className={row.transaction_type==='deposit'?'positive':'negative'} dir="ltr">{row.transaction_type==='deposit'?'+':'-'}{formatMoney(row.cents)}</b>
        </div>):<p className="muted">مفيش معاملات في الاختيار ده</p>}</div>
      </section>
      <p className="portal-footer-note">هذه الصفحة للعرض فقط. جميع التعديلات تتم من خلال حساب المكتب، ولا يمكن للعميل تغيير بياناته أو معاملاته.</p>
    </main>
    <div className="print-container" id="client-portal-print">
      <ReportDocument rows={rows} clients={[client]} clientLabel={client.name}
        progressSummary={summary} progressPlan={plan} progressCategories={categories}/>
    </div>
  </div>;
}
