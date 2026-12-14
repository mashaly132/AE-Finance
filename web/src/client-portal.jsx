import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Copy, Download, Eye, EyeOff, KeyRound, LockKeyhole, LogOut, RefreshCw, ShieldCheck, UserRound, Wallet, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Logo, Button, Modal, ProjectProgressBar, ReportDocument, ExpenseBreakdown } from './components';
import { supabase, url, key, dateAr, formatMoney, isoToday, hydrateTransactions } from './data';
import { exportPdf, groupExpenses, reportMetrics } from './export';
import { projectProgressPlan, projectProgressSummary } from './progress';
import { PwaInstallControl } from './pwa-ui';

// Staff-only endpoint encrypts codes on the server and returns them to authorized
// office accounts. The browser never gets the encryption key or service role.
async function officePortalRequest(action, details={}) {
  if(!supabase) throw new Error('اتصال المكتب غير متاح');
  const {data,error}=await supabase.functions.invoke('client-portal-admin',{
    body:{action,...details}
  });
  if(error){
    let message=error.message||'تعذر تحميل كود العميل';
    try{
      if(error.context && typeof error.context.json==='function'){
        const body=await error.context.json();
        if(body?.error)message=body.error;
      }
    }catch{}
    throw new Error(message);
  }
  return data;
}
export async function createClientAccessCode(clientId,engineerId,rotate=false) {
  const result=await officePortalRequest(rotate?'rotate':'create',{
    client_id:clientId,engineer_id:engineerId
  });
  if(!result?.access?.code)throw new Error('تعذر إنشاء كود العميل');
  return result.access.code;
}

export function ClientPortalAccess({ client, engineerId, onClose }) {
  const [access,setAccess]=useState(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[copied,setCopied]=useState(false);
  const [legacyValue,setLegacyValue]=useState('');
  useEffect(()=>{
    let active=true;
    officePortalRequest('get',{client_id:client.id}).then(result=>{
      if(active){setAccess(result.access);setLoading(false);}
    }).catch(e=>{if(active){setError(e?.message||'تعذر تحميل الكود');setLoading(false);}});
    return()=>{active=false;};
  },[client.id]);
  const exists=Boolean(access?.exists);
  const displayed=access?.code||'';
  const change=async()=>{
    if(exists && !window.confirm('تغيير الكود هيلغي الكود القديم فورًا، والعميل هيحتاج الكود الجديد للدخول. متأكد؟'))return;
    setBusy(true);setError('');setCopied(false);
    try{
      const result=await officePortalRequest(exists?'rotate':'create',{
        client_id:client.id,engineer_id:engineerId
      });
      setAccess(result.access);
      setLegacyValue('');
    }catch(e){setError(e?.message||'تعذر حفظ الكود');}
    finally{setBusy(false);}
  };
  const toggle=async()=>{
    if(!exists)return;
    setBusy(true);setError('');
    try{
      const result=await officePortalRequest('toggle',{
        client_id:client.id,enabled:!access.enabled,engineer_id:engineerId
      });
      setAccess(result.access);
    }catch(e){setError(e?.message||'تعذر تغيير حالة الكود');}
    finally{setBusy(false);}
  };
  const adopt=async e=>{
    e.preventDefault();
    setBusy(true);setError('');
    try{
      const result=await officePortalRequest('adopt',{
        client_id:client.id,code:legacyValue.trim()
      });
      setAccess(result.access);
      setLegacyValue('');
    }catch(e){setError(e?.message||'الكود المدخل غير مطابق');}
    finally{setBusy(false);}
  };
  const copy=async()=>{
    try{await navigator.clipboard.writeText(displayed);setCopied(true);}
    catch{setError('المتصفح رفض النسخ، تقدر تحدد الكود وتنسخه يدويًا.');}
  };
  return <Modal title="كود دخول العميل" subtitle={client.name} onClose={onClose}>
    <div className="portal-admin-box">
      <div className="portal-admin-status">
        <ShieldCheck size={22}/>
        <div><strong>{loading?'جارٍ تحميل الكود...':access?.enabled?'دخول العميل مفعّل':exists?'دخول العميل موقوف':'لسه مفيش كود للعميل'}</strong>
          <small>الكود ظاهر للمهندس في أي وقت. العميل يقدر يتابع المشروع ويحمّل PDF فقط.</small>
        </div>
      </div>
      {displayed&&<div className="portal-new-code">
        <span>كود دخول العميل الحالي — متاح للعرض والنسخ دائمًا من حساب المكتب</span>
        <code dir="ltr">{displayed}</code>
        <Button variant="outline" onClick={copy}><Copy size={16}/> {copied?'تم النسخ':'نسخ الكود'}</Button>
      </div>}
      {exists && !displayed && !loading && <div className="portal-legacy-warning">
        <strong>الكود القديم شغال، لكن مش ممكن استرجاعه تلقائيًا.</strong>
        <p>الكود ده اتعمل قبل تفعيل حفظ الأكواد المشفّر. لو معاك الكود الحالي، اكتبه هنا عشان يظهر للمهندسين بعد كده من غير ما يتغير على العميل.</p>
        <form className="portal-legacy-form" onSubmit={adopt}>
          <input aria-label="الكود القديم الحالي" type="text" dir="ltr" value={legacyValue}
            placeholder="AF-..." autoComplete="off" spellCheck="false"
            maxLength={35} onChange={e=>setLegacyValue(e.target.value)} required/>
          <Button type="submit" disabled={busy||legacyValue.trim().length!==35}>حفظ الكود الحالي وعرضه</Button>
        </form>
        <p>ولو الكود مش معاك، اضغط «تغيير كود العميل» واستخدم الجديد. ده هيلغي الكود القديم.</p>
      </div>}
      {error&&<p className="inline-error" role="alert">{error}</p>}
      <Button disabled={loading||busy} onClick={change}>
        <KeyRound size={17}/> {busy?'جارٍ الحفظ...':exists?'تغيير كود العميل':'إنشاء كود للعميل'}
      </Button>
      {exists&&<Button variant="outline" disabled={busy||loading} onClick={toggle}>
        {access.enabled?'إيقاف دخول العميل':'تفعيل دخول العميل'}
      </Button>}
      <div className="portal-client-link"><span>رابط تسجيل دخول العميل:</span>
        <a href="https://ae-finance-react.vercel.app/#/client" target="_blank" rel="noreferrer">ae-finance-react.vercel.app/#/client</a>
      </div>
    </div>
  </Modal>;
}

export function BulkClientPortalCodes({clients,engineerId,onClose}) {
  const [accesses,setAccesses]=useState([]);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    officePortalRequest('list').then(result=>{
      if(active){setAccesses(result.codes||[]);setLoading(false);}
    }).catch(e=>{if(active){setError(e?.message||'تعذر تحميل أكواد العملاء');setLoading(false);}});
    return()=>{active=false;};
  },[]);
  const activeClients=clients.filter(c=>c.active);
  const byId=new Map(accesses.map(item=>[item.client_id,item]));
  const missing=activeClients.filter(c=>!byId.get(c.id)?.exists);
  const legacy=activeClients.filter(c=>byId.get(c.id)?.exists&&!byId.get(c.id)?.code);
  const createAll=async()=>{
    setBusy(true);setError('');
    try{
      for(const client of missing){
        const response=await officePortalRequest('create',{
          client_id:client.id,engineer_id:engineerId
        });
        if(response?.access)setAccesses(current=>[...current,response.access]);
      }
    }catch(e){setError('بعض الأكواد اتعملت، لكن فيه مشكلة: '+(e?.message||'حاول مرة تانية'));}
    finally{setBusy(false);}
  };
  const copyAll=async()=>{
    const lines=activeClients.map(c=>{
      const found=byId.get(c.id);
      return found?.code?`${c.name}: ${found.code}`:null;
    }).filter(Boolean);
    try{await navigator.clipboard.writeText(lines.join('\n'));}
    catch{setError('المتصفح منع النسخ. انسخ الأكواد الظاهرة يدويًا.');}
  };
  return <Modal title="أكواد متابعة العملاء" subtitle="عرض ونسخ أكواد العملاء" onClose={onClose}>
    <div className="portal-admin-box">
      <p className="portal-security-notice">أكواد العملاء المتاحة بتظهر هنا بشكل دائم للمهندسين المسجلين في المكتب. كل كود خاص بعميل واحد، ولازم يتبعت له بشكل خاص.</p>
      <p className="portal-summary-count">{loading?'جارٍ تحميل الأكواد...':`${activeClients.length} عميل نشط • ${missing.length} بدون كود • ${legacy.length} كود قديم محتاج تأكيد`}</p>
      {error&&<p className="inline-error" role="alert">{error}</p>}
      {missing.length>0&&<Button disabled={loading||busy} onClick={createAll}><KeyRound size={17}/>
        {busy?'جارٍ إنشاء الأكواد...':`إنشاء أكواد ${missing.length} عميل`}</Button>}
      <div className="portal-bulk-created">
        {activeClients.map(c=>{
          const entry=byId.get(c.id);
          return <div className="portal-code-row" key={c.id}>
            <span>{c.name}</span>
            {entry?.code?<code dir="ltr">{entry.code}</code>:
              <small>{entry?.exists?'كود قديم — افتح صفحة العميل لحفظه أو تغييره':'لم يتم إنشاء كود'}</small>}
            {entry?.exists && !entry.enabled&&<small>الكود موقوف</small>}
          </div>;
        })}
        {accesses.some(c=>c.code)&&<Button variant="outline" onClick={copyAll}><Copy size={16}/> نسخ كل الأكواد المتاحة</Button>}
      </div>
      <div className="portal-client-link"><span>صفحة دخول العميل:</span>
        <a href="https://ae-finance-react.vercel.app/#/client" target="_blank" rel="noreferrer">ae-finance-react.vercel.app/#/client</a>
      </div>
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
      <PwaInstallControl compact/>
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
