import React, { useMemo, useState } from 'react';
import { CalendarDays, Download, FileText, Receipt, Wallet, Users } from 'lucide-react';
import { Logo, Button } from './components';
import { dateAr, formatMoney, isoToday } from './data';
import { exportPdf } from './export';
import { groupMonthlySupervisionCollections } from './office-reports';

const monthNames=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو',
  'أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const monthLabel=month=>`${monthNames[month.monthNumber-1]} ${month.year}`;

function OfficeSupervisionPdf({ months, sum, title }) {
  return <div className="print-container" id="office-supervision-report-print">
    <div className="report-document office-supervision-document" dir="rtl">
      <div className="doc-head">
        <div className="doc-brand"><Logo size="report"/><div><strong>AE FINANCE</strong><span>تقارير المكتب — تحصيل نسبة الإشراف</span></div></div>
        <div className="doc-date">{dateAr(isoToday())}</div>
      </div>
      <div className="doc-meta">{title} • معاملات التحصيل الفعلية فقط</div>
      <div className="doc-kpis"><div><span>إجمالي نسبة الإشراف المحصّلة</span><b>{formatMoney(sum)}</b></div>
        <div><span>عدد الأشهر المسجّلة</span><b>{months.length}</b></div>
      </div>
      {months.map(month=><section className="office-pdf-month" key={month.key}>
        <h3>{monthLabel(month)} — {formatMoney(month.total)}</h3>
        <table>
          <thead><tr><th>العميل</th><th>عدد التحصيلات</th><th>الإشراف المحصّل</th></tr></thead>
          <tbody>{month.clients.map(client=><tr key={client.id}><td>{client.name}</td><td>{client.count}</td><td>{formatMoney(client.total)}</td></tr>)}
            <tr className="doc-total-row"><td>إجمالي {monthLabel(month)}</td><td>{month.count}</td><td>{formatMoney(month.total)}</td></tr>
          </tbody>
        </table>
      </section>)}
      <footer>AE Finance • الأرقام تخص نسبة الإشراف المحصلة فقط بتاريخ كل معاملة تحصيل؛ وليست نسبة الإشراف المستحقة.</footer>
    </div>
  </div>;
}

export function OfficeReports({ rows=[] }) {
  const allMonths=useMemo(()=>groupMonthlySupervisionCollections(rows),[rows]);
  const years=useMemo(()=>Array.from(new Set(allMonths.map(m=>m.year))),[allMonths]);
  const [year,setYear]=useState('all');
  const [exporting,setExporting]=useState(false);
  const [error,setError]=useState('');
  const months=useMemo(()=>year==='all'?allMonths:allMonths.filter(m=>m.year===year),[allMonths,year]);
  const total=months.reduce((s,month)=>s+month.total,0);
  const count=months.reduce((s,month)=>s+month.count,0);
  const title=year==='all'?'جميع السنوات':`سنة ${year}`;
  const download=async()=>{
    setExporting(true);setError('');
    try{
      await exportPdf(document.getElementById('office-supervision-report-print'),
        `AE-Finance-Office-Supervision-${year==='all'?'All':year}-${isoToday()}.pdf`);
    }catch(e){setError('تعذر تجهيز تقرير PDF: '+(e?.message||'يرجى إعادة المحاولة'));}
    finally{setExporting(false);}
  };
  return <>
    <div className="section-heading office-reports-header">
      <div><h2>تقارير المكتب</h2><p>نسبة الإشراف المحصّلة فعليًا، شهر بشهر، لجميع العملاء.</p></div>
      <span className="subdued-pill"><Wallet size={16}/> تحصيل الإشراف فقط</span>
    </div>
    <div className="panel office-reports-filter">
      <label className="form-field"><span>السنة</span>
        <select value={year} onChange={e=>setYear(e.target.value)}>
          <option value="all">جميع السنوات</option>
          {years.map(y=><option key={y} value={y}>{y}</option>)}
        </select>
      </label>
      <Button variant="outline" onClick={download} disabled={!months.length||exporting}>
        <Download size={17}/>{exporting?'جارٍ تجهيز التقرير...':'تحميل تقرير المكتب PDF'}
      </Button>
    </div>
    {error&&<p className="inline-error" role="alert">{error}</p>}
    <div className="office-summary-grid">
      <div className="office-summary-primary"><span>إجمالي نسبة الإشراف المحصّلة — {title}</span>
        <strong dir="ltr">{formatMoney(total)}</strong><small>مبالغ مُحصّلة بالفعل، وليست مستحقة فقط</small></div>
      <div><CalendarDays size={19}/><span>أشهر تم فيها التحصيل</span><strong>{months.length}</strong></div>
      <div><Receipt size={19}/><span>عمليات تحصيل الإشراف</span><strong>{count}</strong></div>
    </div>
    {months.length?<div className="office-month-list">
      {months.map(month=><section className="panel office-month-panel" key={month.key}>
        <div className="office-month-header">
          <div className="office-month-name"><span className="office-month-calendar"><CalendarDays size={20}/></span>
            <div><h3>{monthLabel(month)}</h3><small>{month.count} معاملة تحصيل • {month.clients.length} عميل</small></div>
          </div>
          <div className="office-month-amount"><small>الإشراف المحصّل خلال الشهر</small>
            <strong dir="ltr">{formatMoney(month.total)}</strong></div>
        </div>
        <div className="office-month-clients">
          <div className="office-month-subtitle"><Users size={16}/><h4>التحصيل حسب العميل</h4></div>
          {month.clients.map(client=><div className="office-month-client" key={client.id}>
            <span>{client.name}<small>{client.count} معاملة تحصيل</small></span>
            <strong dir="ltr">{formatMoney(client.total)}</strong>
          </div>)}
        </div>
        <details className="office-month-details">
          <summary>تفاصيل معاملات التحصيل ({month.count})</summary>
          <div className="office-month-detail-list">
            {month.transactions.map(t=><div key={t.id} className="office-month-transaction">
              <div><b>{t.clientName||'عميل غير معروف'}</b>
                <small>{dateAr(t.transaction_date)}{t.description?` • ${t.description}`:''}</small></div>
              <strong dir="ltr">{formatMoney(t.cents!=null?t.cents:Math.round(Number(t.amount||0)*100))}</strong>
            </div>)}
          </div>
        </details>
      </section>)}
    </div>:<div className="panel office-reports-empty">
      <Wallet size={30}/>
      <h3>لا توجد معاملات تحصيل إشراف {year==='all'?'مسجّلة':'في السنة المحددة'}</h3>
      <p>التقرير بيظهر فقط لما تتسجل معاملة «نسبة إشراف» كمبلغ تم تحصيله فعليًا.</p>
    </div>}
    <OfficeSupervisionPdf months={months} sum={total} title={title}/>
  </>;
}
