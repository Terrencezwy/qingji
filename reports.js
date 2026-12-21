import {CATEGORIES, periodRange, shiftMonth, validMonth} from './core.js';

const DAY = 86400000;
const FIRST_DATE = '1900-01-01';
const LAST_END = '2200-01-01';
const compareText = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const byDate = (a,b) => compareText(b.date,a.date) || b.createdAt-a.createdAt || compareText(a.id,b.id);
const iso = date => date.toISOString().slice(0,10);
const atUTC = date => new Date(`${date}T12:00:00Z`);
function addDays(date,days){return iso(new Date(+atUTC(date)+days*DAY));}
function isCalendarDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=atUTC(value);
  return Number.isFinite(+date)&&iso(date)===value;
}
function assert(ok,message){if(!ok)throw new Error(message);}
function hasSupportedDates(range){return range.start<LAST_END&&range.end>FIRST_DATE;}

function baseRange(state,mode,key){
  assert(typeof key==='string','请选择有效的统计日期。');
  if(mode==='week'){
    assert(isCalendarDate(key),'请选择有效的统计日期。');
    const weekday=atUTC(key).getUTCDay();
    const start=addDays(key,-((weekday+6)%7));
    const end=addDays(start,7);
    return {mode,key:start,start,end,days:7,title:`${start} 至 ${addDays(end,-1)}`};
  }
  if(mode==='month'){
    assert(validMonth(key),'请选择有效的统计月份。');
    const cycle=state.settings?.cycleStartDay??1;
    assert(Number.isInteger(cycle)&&cycle>=1&&cycle<=28,'月度起始日须为 1–28 日。');
    const range=periodRange(state,key);
    return {mode,key,...range,title:`${key.slice(0,4)} 年 ${Number(key.slice(5))} 月${cycle===1?'':'账期'}`};
  }
  assert(mode==='year','统计周期须为周、月或年。');
  assert(/^(19|20|21)\d{2}$/.test(key),'请选择 1900–2199 年的统计年份。');
  const start=`${key}-01-01`,end=`${Number(key)+1}-01-01`;
  return {mode,key,start,end,days:Math.round((atUTC(end)-atUTC(start))/DAY),title:`${key} 年`};
}

function adjacentKey(state,range,direction){
  const key=range.mode==='week'?addDays(range.key,direction*7):range.mode==='month'?shiftMonth(range.key,direction):String(Number(range.key)+direction);
  try{return hasSupportedDates(baseRange(state,range.mode,key))?key:null;}catch{return null;}
}

/** End dates are exclusive. Weeks and years use the calendar; months use the ledger's cycle. */
export function reportRange(state,mode,key){
  const range=baseRange(state,mode,key);
  assert(hasSupportedDates(range),'统计周期须覆盖 1900–2199 年内的日期。');
  return {...range,previousKey:adjacentKey(state,range,-1),nextKey:adjacentKey(state,range,1)};
}

function totals(rows){
  let income=0,expense=0;
  for(const row of rows){if(row.type==='income')income+=row.amountCents;else expense+=row.amountCents;}
  return {income,expense,net:income-expense,count:rows.length};
}
function inRange(row,range){return row.date>=range.start&&row.date<range.end;}
function makeSeries(range,rows){
  const count=range.mode==='year'?12:range.days;
  return Array.from({length:count},(_,index)=>{
    const key=range.mode==='year'?`${range.key}-${String(index+1).padStart(2,'0')}`:addDays(range.start,index);
    const start=range.mode==='year'?`${key}-01`:key;
    const end=range.mode==='year'?`${shiftMonth(key,1)}-01`:addDays(start,1);
    const bucketRows=rows.filter(row=>row.date>=start&&row.date<end);
    const {income,expense,count}=totals(bucketRows);
    const label=range.mode==='year'?`${index+1}月`:`${Number(key.slice(5,7))}/${Number(key.slice(8,10))}`;
    return {key,start,end,label,income,expense,count,rows:bucketRows};
  });
}

/** Pure, integer-cent analysis. Every output, including the previous period, shares the same filters. */
export function reportData(state,{mode,key,account='all',category='all',tag='all'}={}){
  assert(Array.isArray(state.transactions),'账本流水无效。');
  assert([account,category,tag].every(value=>typeof value==='string'&&value.length>0),'统计筛选条件无效。');
  const range=reportRange(state,mode,key);
  const filtered=state.transactions.filter(row=>
    (row.type==='income'||row.type==='expense')&&
    (account==='all'||row.accountId===account)&&
    (category==='all'||row.categoryId===category)&&
    (tag==='all'||(row.tags||[]).includes(tag))
  );
  const rows=filtered.filter(row=>inRange(row,range)).sort(byDate);
  const summary=totals(rows);
  const previousRange=range.previousKey===null?null:reportRange(state,mode,range.previousKey);
  const previous=totals(previousRange?filtered.filter(row=>inRange(row,previousRange)):[]);
  const grouped=new Map();
  for(const row of rows.filter(row=>row.type==='expense')){
    const existing=grouped.get(row.categoryId);
    if(existing){existing.amount+=row.amountCents;existing.count++;}
    else{
      const category=CATEGORIES.find(item=>item.id===row.categoryId);
      grouped.set(row.categoryId,{id:row.categoryId,name:category?.name||'未分类',color:category?.color||'#94a2bb',icon:category?.icon||'more',amount:row.amountCents,count:1});
    }
  }
  const categoryRanking=[...grouped.values()].map(category=>({...category,share:summary.expense?category.amount/summary.expense:0})).sort((a,b)=>b.amount-a.amount||compareText(a.id,b.id));
  const expenseRanking=rows.filter(row=>row.type==='expense').sort((a,b)=>b.amountCents-a.amountCents||byDate(a,b));
  return {range,series:makeSeries(range,rows),rows,...summary,averageExpense:Math.round(summary.expense/range.days),previous,categoryRanking,expenseRanking};
}
