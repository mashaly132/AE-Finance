import React, { useEffect, useState } from 'react';

import { LayoutDashboard, Users, Wallet, ChartNoAxesCombined, Settings, LockKeyhole, UserRound, ArrowLeft, ArrowDownLeft, ArrowUpRight, Check, ChevronLeft, RefreshCw, Plus, Pencil, LogOut, X, Layers, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { dateAr, formatMoney, isoToday, configured } from './data';
import { groupExpenses, groupDeposits, reportMetrics } from './export';
import { OFFICE_LOGO_EVENT, cachedOfficeLogo, loadOfficeLogo } from './brand';
import { projectProgressPlan, projectProgressSummary, validateProjectProgressPlan, isProgressCategoryEligible, projectEstimatedAmounts } from './progress';
import './style.css';
import { PwaInstallControl } from './pwa-ui';

const methods = { cash:'نقدي', instapay:'InstaPay', vodafone_cash:'Vodafone Cash' };
const kinds = { materials:'خامات', labor:'مصنعية' };
const tabs = [
  { label:'الرئيسية', Icon:LayoutDashboard }, { label:'العملاء', Icon:Users },
  { label:'الخزينة', Icon:Wallet }, { label:'التقارير', Icon:ChartNoAxesCombined },
  { label:'الإعدادات', Icon:Settings }
];

function Logo({ className='', size='large' }) {
  const [src,setSrc] = useState(cachedOfficeLogo);
  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      loadOfficeLogo({force:true}).then(image => {
        if (mounted) setSrc(image);
      }).catch(() => {
        if (mounted) setSrc(cachedOfficeLogo());
      });
    };
    refresh();
    const onStorage = event => {
      if (event.key === 'ae-finance-office-logo-v4') refresh();
    };
    window.addEventListener(OFFICE_LOGO_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      mounted = false;
      window.removeEventListener(OFFICE_LOGO_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return <span className={`brand-frame brand-${size} ${className}`}>
    <img className="brand-logo" src={src} alt="شعار مكتب أحمد السيرة للتصميم" decoding="async" />
  </span>;
}
function Button({ children, variant='primary', onClick, type='button', disabled, className='', title }) {
  return <button type={type} title={title} className={`btn btn-${variant} ${className}`} disabled={disabled} onClick={onClick}>{children}</button>;
}
function IconButton({ children, title, onClick, danger=false, disabled=false }) {
  return <button type="button" className={`icon-button ${danger?'danger':''}`} aria-label={title} title={title} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Field({ label, value, onChange, type='text', required=false, placeholder='', autoComplete, inputMode, maxLength, children }) {
  return <label className="form-field"><span>{label}</span>{children || <input value={value ?? ''} onChange={e=>onChange(e.target.value)} type={type} required={required} placeholder={placeholder} autoComplete={autoComplete} inputMode={inputMode} maxLength={maxLength}/>}</label>;
}
function Select({ label, value, onChange, items, blank='اختر', required=false }) {
  return <Field label={label}><select value={value??''} required={required} onChange={e=>onChange(e.target.value)}>{blank!==null&&<option value="">{blank}</option>}{items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>;
}
function Modal({ title, onClose, children, subtitle='' }) {
  useEffect(() => {const handler=e=>e.key==='Escape'&&onClose();document.addEventListener('keydown',handler);return()=>document.removeEventListener('keydown',handler);},[onClose]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal-panel" role="dialog" aria-modal="true" aria-label={title}><header className="modal-header"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><IconButton title="إغلاق" onClick={onClose}><X size={20}/></IconButton></header>{children}</section></div>;
}
function MoneyCard({ label, cents, kind='navy', Icon=Wallet, note }) {
  return <div className={`money-card money-${kind}`}><div className="money-top"><span>{label}</span><span className="money-icon"><Icon size={19}/></span></div><strong dir="ltr">{formatMoney(cents)}</strong>{note&&<small>{note}</small>}</div>;
}
function Empty({ message, Icon=Layers }) {return <div className="empty-state"><Icon size={26}/><p>{message}</p></div>}
function ChartRows({ rows, empty='لا توجد بيانات خلال الفترة المحددة' }) {
  const max=Math.max(1,...rows.map(r=>r.amount));
  return rows.length?<div className="bar-list">{rows.map((r,i)=><div className="bar-row" key={r.name}><div className="bar-label"><span>{r.name}</span><b>{formatMoney(Math.round(r.amount*100))}</b></div><div className="bar-track"><div className="bar-fill" style={{width:`${Math.max(2,(r.amount/max)*100)}%`,opacity:Math.max(.45,1-i*.075)}}/></div></div>)}</div>:<Empty message={empty}/>;
}
function ExpenseBreakdown({ groups }) {
  if (!groups.length) return <Empty message="مفيش مصروفات في الفترة المحددة"/>;
  const totals = groups.reduce((sum, group) => ({
    materials: sum.materials + Math.round(group.materials * 100),
    labor: sum.labor + Math.round(group.labor * 100)
  }), { materials: 0, labor: 0 });
  const total = totals.materials + totals.labor;
  return <div className="expense-breakdown">
    <div className="expense-breakdown-totals">
      <div><span>إجمالي الخامات</span><strong dir="ltr">{formatMoney(totals.materials)}</strong></div>
      <div><span>إجمالي المصنعية</span><strong dir="ltr">{formatMoney(totals.labor)}</strong></div>
      <div><span>إجمالي المصروفات</span><strong dir="ltr">{formatMoney(total)}</strong></div>
    </div>
    <div className="expense-breakdown-list">
      {groups.map((group, i) => <article className="expense-category-card" key={group.name + i}>
        <div className="expense-category-title"><strong>{group.name}</strong>
          <div><span>إجمالي البند</span><b dir="ltr">{formatMoney(Math.round(group.amount * 100))}</b></div>
        </div>
        <div className="expense-category-splits">
          <div className="expense-split-materials"><span>خامات</span><b dir="ltr">{formatMoney(Math.round(group.materials * 100))}</b></div>
          <div className="expense-split-labor"><span>مصنعية</span><b dir="ltr">{formatMoney(Math.round(group.labor * 100))}</b></div>
        </div>
      </article>)}
    </div>
  </div>;
}
function AuthLogin({ onLogin, onClientLogin, busy }) {
  const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[show,setShow]=useState(false),[error,setError]=useState('');
  return <div className="auth-shell"><div className="auth-art"><div className="auth-art-inner"><span className="eyebrow light">AE FINANCE / STUDIO MANAGEMENT</span><h1>إدارة مالية<br/>أبسط. أذكى.<br/>أوضح.</h1><p>كل حركة مالية للمكتب في مكان واحد، وبنفس الهوية اللي تعرفها.</p><div className="art-graphic"><span></span><span></span><span></span><span></span></div></div></div>
    <main className="auth-main"><div className="auth-panel"><Logo size="auth"/><span className="eyebrow">مساحة عمل خاصة بالمكتب</span><h1>أهلًا بيك من جديد</h1><p className="muted">سجّل دخولك باسم المستخدم وكلمة المرور</p>
      <form onSubmit={async e=>{e.preventDefault();setError('');try{await onLogin(username.trim(),password)}catch(err){setError(err.message||'تعذر تسجيل الدخول');}}}>
        <Field label="اسم المستخدم" placeholder="AE-Designs" value={username} onChange={setUsername} autoComplete="username" required/>
        <Field label="كلمة المرور"><div className="password-wrap"><input type={show?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required/><IconButton title={show?'إخفاء كلمة المرور':'إظهار كلمة المرور'} onClick={()=>setShow(v=>!v)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</IconButton></div></Field>
        {error&&<div className="inline-error" role="alert"><AlertCircle size={16}/>{error}</div>}
        <Button type="submit" disabled={busy} className="auth-submit">{busy?<RefreshCw className="spin" size={18}/>:<ArrowLeft size={18}/>} {busy?'جاري الدخول...':'دخول المكتب'}</Button>
      </form>
      {onClientLogin&&<div className="portal-login-access"><span>عندك كود متابعة مشروعك؟</span><Button variant="outline" onClick={onClientLogin}><UserRound size={18}/> تسجيل دخول عميل</Button></div>}
      <PwaInstallControl compact/>
      <p className="login-footer"><LockKeyhole size={14}/> الحساب مخصص للمكتب فقط</p>
    </div></main></div>;
}
function PinGate({ engineers, statuses, onVerify, onSetup, onLogout, busy }) {
  const [selected,setSelected]=useState(''),[pin,setPin]=useState(''),[confirmPin,setConfirmPin]=useState(''),[error,setError]=useState('');
  const current=engineers.find(e=>e.id===selected);
  const hasPin=statuses.find(e=>e.engineer_id===selected)?.configured;
  const submit=async e=>{e.preventDefault();setError('');if(!/^\d{4}$/.test(pin)){setError('الـPIN لازم يكون 4 أرقام');return;}
    if(!hasPin&&pin!==confirmPin){setError('الرقمان مش متطابقين');return;}
    try{if(!hasPin){await onSetup(selected,pin);setPin('');setConfirmPin('');setError('اتحفظ الـPIN. اكتب الرقم مرة تانية للدخول.');}else{await onVerify(selected,pin);setPin('');}}
    catch(err){setError(err.message||'تعذر التحقق من الرقم');}};
  return <div className="gate-shell"><div className="gate-card"><Logo size="small"/><h1>مين المهندس اللي داخل؟</h1><p className="muted">اختار اسمك ثم أدخل رقم الـ PIN الخاص بيك</p>
    <div className="engineer-choices">{engineers.filter(x=>x.active).map(e=><button type="button" key={e.id} className={`engineer-option ${selected===e.id?'selected':''}`} onClick={()=>{setSelected(e.id);setPin('');setConfirmPin('');setError('')}}><span className="engineer-avatar"><UserRound size={20}/></span><span>{e.display_name}</span>{selected===e.id?<Check size={17}/>:<ChevronLeft size={16}/>}</button>)}</div>
    {!engineers.length&&<Empty message="بنحمّل قائمة المهندسين، اتأكد من اتصال الإنترنت" Icon={RefreshCw}/>}
    {current&&<form className="pin-form" onSubmit={submit}><h3>{hasPin?'أدخل PIN المهندس':'إعداد PIN لأول مرة'}</h3>{!hasPin&&<p className="helper">حدد رقم جديد مكوّن من 4 أرقام، مش هيتعرض تاني.</p>}
      <input className="pin-input" value={pin} type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} placeholder="• • • •" aria-label="PIN من 4 أرقام" onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,4))} required/>
      {!hasPin&&<input className="pin-input pin-confirm" value={confirmPin} type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} placeholder="تأكيد PIN" aria-label="تأكيد PIN" onChange={e=>setConfirmPin(e.target.value.replace(/\D/g,'').slice(0,4))} required/>}
      {error&&<p className={error.startsWith('اتحفظ')?'inline-ok':'inline-error'} role="status">{error}</p>}
      <Button type="submit" disabled={busy||pin.length!==4}>{busy?<RefreshCw size={17} className="spin"/>:<LockKeyhole size={17}/>} {hasPin?'فتح حساب المهندس':'حفظ الرقم'}</Button>
    </form>}
    <button className="text-link" onClick={onLogout}><LogOut size={15}/> تسجيل خروج المكتب</button>
  </div></div>;
}
function TransactionForm({ client, type, item, categories, engineers, onClose, onSave, saving }) {
  const editing=!!item;
  const [categoryId,setCategoryId]=useState(item?.expense_category_id||'');
  const [kind,setKind]=useState(item?.expense_kind||'');
  const [method,setMethod]=useState(item?.payment_method||'');
  const [recipientId,setRecipientId]=useState(item?.received_by_engineer_id||'');
  const [description,setDescription]=useState(item?.description||'');
  const [amount,setAmount]=useState(item?.amount!=null?String(item.amount):'');
  const [date,setDate]=useState(item?.transaction_date||isoToday());
  const [notes,setNotes]=useState(item?.notes||'');
  const title=editing?'تعديل المعاملة':type==='deposit'?'إضافة إيداع':type==='supervision'?'خصم نسبة إشراف':'إضافة مصروف';
  return <Modal title={title} subtitle={client?.name||''} onClose={onClose}><form className="form-stack" onSubmit={e=>{e.preventDefault();onSave({type,categoryId,kind,method,recipientId,description: type==='supervision'?'نسبة إشراف':description,amount,date,notes:type==='supervision'?'':notes},item?.id);}}>
    <span className={`type-caption ${type}`}>{type==='deposit'?<ArrowDownLeft size={17}/>:<ArrowUpRight size={17}/>} {type==='deposit'?'إيداع مالي':type==='supervision'?'نسبة إشراف':'مصروف مالي'}</span>
    {type==='expense'?<div className="form-grid"><Select label="بند المصروف *" value={categoryId} onChange={setCategoryId} required items={categories.map(c=>({id:c.id,label:c.name}))}/><Select label="نوع الصرف *" value={kind} onChange={setKind} required items={Object.entries(kinds).map(([id,label])=>({id,label}))}/></div>:type==='deposit'?<div className="form-grid"><Select label="طريقة الإيداع *" value={method} onChange={setMethod} required items={Object.entries(methods).map(([id,label])=>({id,label}))}/><Select label="المهندس المستلم *" value={recipientId} onChange={setRecipientId} required items={engineers.map(e=>({id:e.id,label:e.display_name}))}/></div>:<p className="supervision-note">ده تحصيل يدوي لنسبة الإشراف. المستحق بيتحسب على مصروفات العميل فقط، ومش بيتحصّل تلقائيًا. المبلغ اللي تسجّله هنا بس هو اللي هيُخصم من رصيد العميل.</p>}
    {type!=='supervision'&&<Field label={type==='deposit'?'بيان الإيداع':'وصف المصروف *'} value={description} onChange={setDescription} required={type==='expense'} placeholder="تفاصيل العملية"/>}
    <div className="form-grid"><Field label="المبلغ (ج.م) *" value={amount} onChange={setAmount} required inputMode="decimal" placeholder="0.00"/><Field label="التاريخ" value={date} type="date" onChange={setDate} required/></div>
    {type!=='supervision'&&<Field label="ملاحظات (اختياري)" value={notes} onChange={setNotes} placeholder="أضف ملاحظة..."/>}
    <div className="modal-actions"><Button variant="ghost" onClick={onClose}>إلغاء</Button><Button type="submit" disabled={saving}>{saving?'جاري الحفظ...':editing?'حفظ التعديل':'حفظ المعاملة'}</Button></div>
  </form></Modal>;
}
function ProjectProgressBar({ summary, onManage }) {
  const pct = Math.max(0,Math.min(100,Number(summary?.percent)||0));
  return <div className="project-progress-bar">
    <div className="project-progress-heading">
      <span>نسبة إنجاز المشروع</span>
      <strong dir="ltr">{pct.toLocaleString('en-US',{maximumFractionDigits:1})}%</strong>
      {onManage&&<button className="progress-manage-btn" type="button" onClick={onManage}><Pencil size={14}/> إدارة البنود</button>}
    </div>
    <div className="project-progress-track" role="progressbar"
      aria-label="نسبة إنجاز المشروع" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={pct}>
      <div className="project-progress-fill" style={{width:`${pct}%`}}/>
    </div>
    <small>{summary?.included
      ? `${summary.completed} بند مكتمل من ${summary.included} بنود محتسبة`
      : 'لا توجد بنود داخلة في حساب نسبة الإنجاز'}
      {summary?.excluded ? ` • ${summary.excluded} مستبعد` : ''}
    </small>
  </div>;
}

function ProjectProgressEditor({ client, categories, onClose, onSave, saving=false }) {
  const [plan,setPlan]=useState(()=>projectProgressPlan(categories,client?.progress_items));
  const [budget,setBudget]=useState(client?.estimated_project_budget==null?'':String(client.estimated_project_budget));
  const [addCategory,setAddCategory]=useState('');
  const [error,setError]=useState('');
  const summary=projectProgressSummary(plan);
  let estimates=null;
  try { estimates=projectEstimatedAmounts(plan,budget); } catch { estimates=null; }
  const byId=new Map(categories.filter(isProgressCategoryEligible).map(cat=>[cat.id,cat]));
  const includedRows=Object.keys(plan).filter(id=>byId.has(id))
    .sort((a,b)=>(plan[a].status==='excluded')-(plan[b].status==='excluded') ||
      ((byId.get(a).sort_order||0)-(byId.get(b).sort_order||0)));
  const available=categories.filter(cat=>cat.active&&isProgressCategoryEligible(cat)&&!Object.prototype.hasOwnProperty.call(plan,cat.id));
  const updateItem=(id,change)=>setPlan(current=>({...current,[id]:{...current[id],...change}}));
  const save=async e=>{
    e.preventDefault();
    setError('');
    try{
      const validated=validateProjectProgressPlan(plan,categories);
      await onSave({items:validated,budget});
    }catch(err){setError(err?.message||'تعذر حفظ خطة الإنجاز');}
  };
  return <Modal title="إدارة نسبة إنجاز المشروع" subtitle={client?.name||''} onClose={onClose}>
    <form className="form-stack project-progress-editor" onSubmit={save}>
      <ProjectProgressBar summary={summary}/>
      <Field label="قيمة المشروع التقديرية (جنيه) — اختياري" type="number" value={budget}
        onChange={setBudget} inputMode="decimal" placeholder="مثال: 1000000"/>
      <p className="progress-form-hint">القيمة دي للتخطيط فقط، مش رصيد العميل أو المصروفات الفعلية. لو كتبتها هتظهر القيمة التقديرية لكل بند تلقائيًا حسب وزنه.</p>
      <div className="progress-presets-line">
        <span>الأوزان المبدئية مستندة إلى تقديرات تشطيبات مصر 2026، وبتتوزع حسب حجم كل بند مش بالتساوي.</span>
        <Button variant="outline" onClick={()=>{
          if(window.confirm('تطبيق التوزيع التقديري الجديد هيرجع أوزان البنود ويخلّيها قيد التنفيذ. هل تريد المتابعة؟')){
            setPlan(projectProgressPlan(categories,{}));
          }
        }}>تطبيق الأوزان التقديرية</Button>
      </div>
      <p className="supervision-note">حدّد الوزن النسبي لكل بند، وبعد إنجازه اختار «مكتمل». لو البند مش داخل في المشروع اختار «استبعاد»؛ ساعتها هيتشال من حساب النسبة ويتوزع الإجمالي على البنود المتبقية، من غير اعتباره مكتمل. المصروفات والمعاملات المالية مش هتتغير.</p>
      <div className="progress-items-list">
        {includedRows.map(id=>{
          const cat=byId.get(id),entry=plan[id];
          return <div key={id} className={`progress-item ${entry.status==='excluded'?'is-excluded':entry.status==='completed'?'is-completed':''}`}>
            <div className="progress-item-header"><strong>{cat.name}</strong>
              {entry.status==='completed'?<span className="progress-item-state done">مكتمل</span>:entry.status==='excluded'?<span className="progress-item-state muted">مستبعد من الحساب</span>:<span className="progress-item-state">قيد التنفيذ</span>}
            </div>
            <div className="progress-item-budget">
              <span>{entry.status==='excluded'?'البند مستبعد من حساب المشروع':`حصته الحالية من المشروع: ${summary.totalWeight ? (Number(entry.weight)/summary.totalWeight*100).toLocaleString('en-US',{maximumFractionDigits:1}) : 0}%`}</span>
              {entry.status!=='excluded'&&estimates&&<strong dir="ltr">القيمة التقديرية: {formatMoney(estimates[id]||0)}</strong>}
            </div>
            <div className="progress-item-controls">
              <label className="progress-weight-field"><span>وزن البند (%)</span>
                <input type="number" inputMode="decimal" min="0.01" max="100" step="0.01" required
                  value={entry.weight} disabled={entry.status==='excluded'}
                  onChange={e=>updateItem(id,{weight:e.target.value})}/>
              </label>
              <div className="progress-status-actions" role="group" aria-label={`حالة بند ${cat.name}`}>
                <button type="button" className={entry.status==='pending'?'selected':''}
                  aria-pressed={entry.status==='pending'} onClick={()=>updateItem(id,{status:'pending'})}>قيد التنفيذ</button>
                <button type="button" className={entry.status==='completed'?'selected done':''}
                  aria-pressed={entry.status==='completed'} onClick={()=>updateItem(id,{status:'completed'})}>مكتمل</button>
                <button type="button" className={entry.status==='excluded'?'selected excluded':''}
                  aria-pressed={entry.status==='excluded'} onClick={()=>updateItem(id,{status:'excluded'})}>استبعاد</button>
              </div>
            </div>
          </div>;
        })}
      </div>
      {available.length>0&&<div className="progress-add-item">
        <Select label="إضافة بند إلى خطة المشروع" value={addCategory} onChange={setAddCategory}
          items={available.map(cat=>({id:cat.id,label:cat.name}))} blank="اختار بند"/>
        <Button variant="outline" disabled={!addCategory} onClick={()=>{
          if(!addCategory)return;
          updateItem(addCategory,{weight:1,status:'pending'});
          setAddCategory('');
        }}><Plus size={16}/> إضافة بند</Button>
      </div>}
      <small className="progress-form-hint">القيم والنسب هنا استرشادية قابلة للتعديل حسب المقايسة. النظام بيقسم الأوزان على مجموع البنود غير المستبعدة، ولا يغيّر المصروفات المسجلة.</small>
      {error&&<p className="inline-error" role="alert">{error}</p>}
      <div className="modal-actions"><Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button>
        <Button type="submit" disabled={saving}>{saving?'جاري الحفظ...':'حفظ خطة الإنجاز'}</Button></div>
    </form>
  </Modal>;
}
function ClientForm({ client=null, onClose, onSave, saving=false }) {
  const editing = Boolean(client?.id);
  const [name,setName]=useState(client?.name||'');
  const [project,setProject]=useState(client?.project_name||'');
  const [phone,setPhone]=useState(client?.phone||'');
  const [address,setAddress]=useState(client?.address||'');
  const [notes,setNotes]=useState(client?.notes||'');
  const [supervisionPercent,setSupervisionPercent]=useState(String(client?.supervision_percent??0));
  const [validation,setValidation]=useState('');
  const handleSubmit=async e=>{
    e.preventDefault();
    setValidation('');
    if(!name.trim()){setValidation('اسم العميل مطلوب');return;}
    const percentage=Number(supervisionPercent);
    if(!Number.isFinite(percentage)||percentage<0||percentage>100||
       Math.abs(percentage*100-Math.round(percentage*100))>0.000001){
      setValidation('نسبة الإشراف لازم تكون من 0 إلى 100 وبحد أقصى رقمين بعد العلامة');
      return;
    }
    try{await onSave({name,project,phone,address,notes,supervisionPercent});}
    catch(err){setValidation(err?.message||'تعذر حفظ بيانات العميل');}
  };
  return <Modal title={editing?'تعديل بيانات العميل':'إضافة عميل جديد'} subtitle={editing?client.name:''} onClose={onClose}>
    <form className="form-stack" onSubmit={handleSubmit}>
      <Field label="اسم العميل *" value={name} onChange={setName} required maxLength={180}/>
      <Field label="اسم المشروع" value={project} onChange={setProject}/>
      <Field label="رقم الهاتف" value={phone} onChange={setPhone} inputMode="tel"/>
      <Field label="العنوان" value={address} onChange={setAddress}/>
      <Field label="ملاحظات العميل" value={notes} onChange={setNotes}/>
      <Field label="نسبة الإشراف للعميل (%)" type="number" value={supervisionPercent}
        onChange={setSupervisionPercent} inputMode="decimal" placeholder="10"/>
      <p className="supervision-note">نسبة الإشراف بتحسب المستحق على المصروفات فقط. التحصيل يدوي، وتعديل بيانات العميل مش هيغيّر أي معاملة مالية أو مبلغ اتحصّل بالفعل.</p>
      {validation&&<p className="inline-error" role="alert">{validation}</p>}
      <div className="modal-actions">
        <Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button>
        <Button type="submit" disabled={saving}>{saving?'جاري الحفظ...':editing?'حفظ التعديلات':'إضافة عميل'}</Button>
      </div>
    </form>
  </Modal>;
}
function SupervisionPercentForm({client,onClose,onSave,saving}) {
  const [value,setValue]=useState(String(client?.supervision_percent??0));
  const [error,setError]=useState('');
  return <Modal title="تعديل نسبة الإشراف" subtitle={client?.name||''} onClose={onClose}>
    <form className="form-stack" onSubmit={async e=>{
      e.preventDefault();setError('');
      const n=Number(value);
      if(!Number.isFinite(n)||n<0||n>100){setError('اكتب نسبة بين 0 و100');return;}
      try{await onSave(value);}catch(err){setError(err?.message||'تعذر الحفظ');}
    }}>
      <Field label="نسبة الإشراف (%)" type="number" value={value} onChange={setValue} inputMode="decimal" required/>
      <p className="supervision-note">تغيير النسبة هيغيّر إجمالي الإشراف المستحق على المصروفات الحالية، لكنه مش هينشئ معاملات جديدة ولا هيغيّر المبالغ اللي حصّلتها يدويًا.</p>
      {error&&<p className="inline-error" role="alert">{error}</p>}
      <div className="modal-actions"><Button variant="ghost" onClick={onClose}>إلغاء</Button><Button type="submit" disabled={saving}>{saving?'جاري الحفظ...':'حفظ النسبة'}</Button></div>
    </form>
  </Modal>;
}
function ManageList({ title, rows, isEngineer, onClose, onAdd, onToggle, loading }) {
  const [name,setName]=useState('');
  return <Modal title={title} onClose={onClose}><form className="inline-add" onSubmit={e=>{e.preventDefault();onAdd(name).then(()=>setName(''));}}><input placeholder={isEngineer?'اسم المهندس':'اسم البند'} value={name} onChange={e=>setName(e.target.value)} required/><Button type="submit" disabled={loading}><Plus size={17}/> إضافة</Button></form><div className="manage-list">{rows.map(r=><label className="manage-item" key={r.id}><span><b>{isEngineer?r.display_name:r.name}</b><small>{r.active?'مفعّل':'موقوف'}</small></span><input type="checkbox" checked={r.active} onChange={e=>onToggle(r.id,e.target.checked)}/></label>)}</div></Modal>;
}
function ReportTransactionCells({ row, side, emptyMessage='' }) {
  const firstCell=side==='deposit'?'doc-split-divider':'';
  if(!row)return <td colSpan="3" className={firstCell+' doc-split-empty'}>{emptyMessage}</td>;
  return <>
    <td className={firstCell}><b>{row.clientName||'—'}</b><span className="doc-split-date" dir="ltr">{dateAr(row.transaction_date)}</span></td>
    <td>{row.description}{row.categoryName?<span className="doc-split-category">{row.categoryName}</span>:null}</td>
    <td className="doc-split-money">{formatMoney(row.cents)}</td>
  </>;
}

function ReportDocument({ rows, clients=[], clientLabel, from, to, progressSummary=null }) {
  const m=reportMetrics(rows),expenses=groupExpenses(rows),deposits=groupDeposits(rows);
  const expenseRows=rows.filter(t=>t.transaction_type==='expense');
  const depositRows=rows.filter(t=>t.transaction_type==='deposit');
  const supervisionRows=rows.filter(t=>t.transaction_type==='supervision');
  const due=clients.reduce((total,c)=>{
    const spent=rows.filter(t=>t.client_id===c.id && t.transaction_type==='expense').reduce((s,t)=>s+t.cents,0);
    return total+Math.round(spent*(Number(c.supervision_percent)||0)/100);
  },0);
  const outstanding=Math.max(0,due-m.sup);
  return <div className="report-document financial-report-document" dir="rtl"><div className="doc-head"><div className="doc-brand"><Logo size="report"/><div><strong>AE FINANCE</strong><span>تقرير حسابات المكتب</span></div></div><div className="doc-date">{dateAr(isoToday())}</div></div><div className="doc-meta">{clientLabel} {from?` | من ${dateAr(from)}`:''} {to?` | حتى ${dateAr(to)}`:''}</div>
    {progressSummary&&<section className="portal-pdf-progress">
      <h3>نسبة إنجاز المشروع: {Number(progressSummary.percent).toLocaleString('en-US')}%</h3>
      <div className="portal-pdf-track"><div style={{width:`${progressSummary.percent}%`}}/></div>
    </section>}
    <div className="doc-kpis"><div><span>الإيداعات</span><b>{formatMoney(m.dep)}</b></div><div><span>المصروفات</span><b>{formatMoney(m.exp)}</b></div><div><span>الإشراف المستحق</span><b>{formatMoney(due)}</b></div><div><span>الإشراف المحصّل يدويًا</span><b>{formatMoney(m.sup)}</b></div><div><span>الإشراف المتبقي</span><b>{formatMoney(outstanding)}</b></div><div><span>الرصيد بعد التحصيل</span><b>{formatMoney(m.dep-m.exp-m.sup)}</b></div></div>
    <h3>بنود المصروفات — خامات ومصنعية</h3>
    <table className="expense-report-table">
      <thead><tr><th>البند</th><th>خامات</th><th>مصنعية</th><th>الإجمالي</th></tr></thead>
      <tbody>
        {expenses.map((r,i)=><tr key={r.name+i}><td>{r.name}</td><td>{formatMoney(Math.round(r.materials*100))}</td><td>{formatMoney(Math.round(r.labor*100))}</td><td>{formatMoney(Math.round(r.amount*100))}</td></tr>)}
        {!expenses.length&&<tr><td colSpan="4">لا توجد مصروفات</td></tr>}
        {expenses.length>0&&<tr className="doc-total-row"><td>الإجمالي</td><td>{formatMoney(expenses.reduce((total,r)=>total+Math.round(r.materials*100),0))}</td><td>{formatMoney(expenses.reduce((total,r)=>total+Math.round(r.labor*100),0))}</td><td>{formatMoney(m.exp)}</td></tr>}
      </tbody>
    </table>
    <h3>طرق الإيداع</h3><table><thead><tr><th>الطريقة</th><th>الإجمالي</th></tr></thead><tbody>{deposits.map(r=><tr key={r.name}><td>{r.name}</td><td>{formatMoney(Math.round(r.amount*100))}</td></tr>)}{!deposits.length&&<tr><td colSpan="2">لا يوجد</td></tr>}</tbody></table>
    <h3>تحصيل نسبة الإشراف (يدوي فقط)</h3><table><thead><tr><th>العميل</th><th>المبلغ المحصّل</th></tr></thead><tbody>{rows.filter(t=>t.transaction_type==='supervision').map(t=><tr key={t.id}><td>{t.clientName}</td><td>{formatMoney(t.cents)}</td></tr>)}{!rows.some(t=>t.transaction_type==='supervision')&&<tr><td colSpan="2">لا توجد</td></tr>}</tbody></table>
    <h3>تفاصيل معاملات الصرف والإيداع ({expenseRows.length+depositRows.length})</h3>
    <table className="details-table doc-split-transactions" aria-label="تفاصيل المصروفات والإيداعات">
      <colgroup><col style={{width:'15%'}}/><col style={{width:'22%'}}/><col style={{width:'13%'}}/><col style={{width:'15%'}}/><col style={{width:'22%'}}/><col style={{width:'13%'}}/></colgroup>
      <thead>
        <tr>
          <th colSpan="3" scope="colgroup" className="doc-split-heading doc-split-expense">المصروفات ({expenseRows.length})<span>{formatMoney(m.exp)}</span></th>
          <th colSpan="3" scope="colgroup" className="doc-split-heading doc-split-deposit doc-split-divider">الإيداعات ({depositRows.length})<span>{formatMoney(m.dep)}</span></th>
        </tr>
        <tr><th>العميل / التاريخ</th><th>البيان / البند</th><th>المبلغ</th><th className="doc-split-divider">العميل / التاريخ</th><th>البيان / البند</th><th>المبلغ</th></tr>
      </thead>
      <tbody>
        {Array.from({length:Math.max(1,expenseRows.length,depositRows.length)},(_,i)=><tr key={i}>
          <ReportTransactionCells row={expenseRows[i]} side="expense" emptyMessage={i===0?'لا توجد مصروفات':''}/>
          <ReportTransactionCells row={depositRows[i]} side="deposit" emptyMessage={i===0?'لا توجد إيداعات':''}/>
        </tr>)}
      </tbody>
    </table>
    {supervisionRows.length>0&&<>
      <h3>تفاصيل معاملات نسبة الإشراف ({supervisionRows.length})</h3>
      <table className="details-table"><thead><tr><th>التاريخ</th><th>العميل</th><th>البيان / البند</th><th>المبلغ</th></tr></thead>
        <tbody>{supervisionRows.map(t=><tr key={t.id}><td>{dateAr(t.transaction_date)}</td><td>{t.clientName}</td><td>{t.description}{t.categoryName?` - ${t.categoryName}`:''}</td><td>{formatMoney(t.cents)}</td></tr>)}</tbody>
      </table>
    </>}
    <footer>AE Finance • تقرير مُنشأ من نظام إدارة حسابات المكتب</footer>
  </div>;
}

export { Logo, Button, IconButton, Field, Select, Modal, MoneyCard, Empty, ChartRows, ExpenseBreakdown, AuthLogin, PinGate, TransactionForm, ClientForm, ProjectProgressBar, ProjectProgressEditor, SupervisionPercentForm, ManageList, ReportDocument };