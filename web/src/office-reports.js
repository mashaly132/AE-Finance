/**
 * Office collection reports are based ONLY on manually collected supervision.
 * Expense accrual, deposits, and legacy auto-generated supervision are excluded.
 * The transaction's collection date determines its calendar month.
 * All financial sums use integer piasters to avoid floating point drift.
 */
export const isCollectedSupervision = row =>
  Boolean(row && !row.deleted_at && row.transaction_type === 'supervision' &&
    !row.supervision_source_deposit_id);

export function groupMonthlySupervisionCollections(rows = []) {
  const months=new Map();
  for(const row of rows){
    if(!isCollectedSupervision(row))continue;
    const date=String(row.transaction_date||'');
    if(!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date))continue;
    const cents=row.cents!=null ? Number(row.cents) : Math.round(Number(row.amount||0)*100);
    if(!Number.isSafeInteger(cents))continue;
    const key=date.slice(0,7);
    let month=months.get(key);
    if(!month){
      month={key,year:key.slice(0,4),monthNumber:Number(key.slice(5,7)),
        total:0,count:0,clients:new Map(),transactions:[]};
      months.set(key,month);
    }
    month.total+=cents;
    month.count+=1;
    month.transactions.push(row);
    const clientKey=row.client_id||row.clientName||'unknown';
    let client=month.clients.get(clientKey);
    if(!client){
      client={id:clientKey,name:row.clientName||'عميل غير معروف',total:0,count:0};
      month.clients.set(clientKey,client);
    }
    client.total+=cents;
    client.count+=1;
  }
  return Array.from(months.values()).map(m=>({
    key:m.key,year:m.year,monthNumber:m.monthNumber,total:m.total,count:m.count,
    clients:Array.from(m.clients.values()).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'ar')),
    transactions:m.transactions.sort((a,b)=>(b.transaction_date||'').localeCompare(a.transaction_date||'')||
      (b.created_at||'').localeCompare(a.created_at||''))
  })).sort((a,b)=>b.key.localeCompare(a.key));
}
