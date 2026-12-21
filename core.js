import {canonicalTag,normalizeTagList,normalizeTagAliases} from './tags.js';
export const SCHEMA_VERSION = 4;
export const MAX_CENTS = 999_999_999_999;
export const CATEGORIES = [
  {id:'food',name:'餐饮美食',type:'expense',icon:'food',color:'#f0a35a'},
  {id:'transport',name:'交通出行',type:'expense',icon:'transport',color:'#6a92ee'},
  {id:'shopping',name:'购物消费',type:'expense',icon:'bag',color:'#a08ad7'},
  {id:'home',name:'居家生活',type:'expense',icon:'home',color:'#60b8ad'},
  {id:'fun',name:'休闲娱乐',type:'expense',icon:'coffee',color:'#ea889e'},
  {id:'health',name:'医疗健康',type:'expense',icon:'health',color:'#e77373'},
  {id:'learning',name:'学习成长',type:'expense',icon:'book',color:'#8cace4'},
  {id:'social',name:'人情往来',type:'expense',icon:'gift',color:'#d5a556'},
  {id:'other-expense',name:'其他支出',type:'expense',icon:'more',color:'#94a2bb'},
  {id:'salary',name:'工资薪酬',type:'income',icon:'wallet',color:'#55ad96'},
  {id:'bonus',name:'奖金收入',type:'income',icon:'gift',color:'#69b4c8'},
  {id:'investment',name:'投资收益',type:'income',icon:'chart',color:'#85ad6a'},
  {id:'other-income',name:'其他收入',type:'income',icon:'plus',color:'#729fa8'},
  {id:'daily',name:'日用',type:'expense',icon:'bag',color:'#65aaa2'},
  {id:'pet',name:'宠物',type:'expense',icon:'home',color:'#c29b74'},
  {id:'fruit',name:'水果',type:'expense',icon:'food',color:'#de9b56'},
  {id:'tobacco-alcohol',name:'烟酒',type:'expense',icon:'coffee',color:'#ae8f74'},
  {id:'sports',name:'运动',type:'expense',icon:'health',color:'#70a781'},
  {id:'travel',name:'旅行',type:'expense',icon:'transport',color:'#6c9fc8'},
  {id:'relatives',name:'亲友',type:'expense',icon:'gift',color:'#c1976b'},
  {id:'finance-expense',name:'金融',type:'expense',icon:'bank',color:'#829bb7'},
  {id:'housing',name:'住房',type:'expense',icon:'home',color:'#60a89f'},
  {id:'communication',name:'通讯',type:'expense',icon:'phone',color:'#7da3ca'},
  {id:'gifts',name:'礼物',type:'expense',icon:'gift',color:'#c493af'},
  {id:'clothing',name:'服饰',type:'expense',icon:'bag',color:'#a58bc9'},
  {id:'snacks',name:'零食',type:'expense',icon:'food',color:'#e3a779'},
  {id:'beauty',name:'美容',type:'expense',icon:'bag',color:'#cc91b6'},
  {id:'office',name:'办公',type:'expense',icon:'book',color:'#82a0b6'},
  {id:'elders',name:'长辈',type:'expense',icon:'gift',color:'#baaa73'},
  {id:'donation',name:'捐赠',type:'expense',icon:'gift',color:'#d39393'},
  {id:'children',name:'孩子',type:'expense',icon:'home',color:'#c5a1ba'},
  {id:'digital',name:'数码',type:'expense',icon:'phone',color:'#8a9ac7'},
  {id:'socializing',name:'社交',type:'expense',icon:'coffee',color:'#ca967c'},
  {id:'gift-expense',name:'礼金',type:'expense',icon:'gift',color:'#d1a269'},
  {id:'delivery',name:'快递',type:'expense',icon:'bag',color:'#b69b78'},
  {id:'books',name:'书籍',type:'expense',icon:'book',color:'#8dabc3'},
  {id:'vegetables',name:'蔬菜',type:'expense',icon:'food',color:'#85b071'},
  {id:'business-trip',name:'出差',type:'expense',icon:'transport',color:'#7f9db7'},
  {id:'lottery',name:'彩票',type:'expense',icon:'more',color:'#b89d74'},
  {id:'car',name:'汽车',type:'expense',icon:'transport',color:'#7292b6'},
  {id:'wealth-management',name:'理财',type:'income',icon:'bank',color:'#66a590'},
  {id:'gift-income',name:'礼金',type:'income',icon:'gift',color:'#b4a067'},
  {id:'red-packet',name:'红包',type:'income',icon:'gift',color:'#c78e8e'},
  {id:'reimbursement',name:'报销',type:'income',icon:'wallet',color:'#6fa5aa'},
  {id:'secondhand',name:'咸鱼',type:'income',icon:'bag',color:'#91ab74'},
  {id:'aa-income',name:'AA',type:'income',icon:'wallet',color:'#80a9b6'},
  {id:'poker-income',name:'德扑',type:'income',icon:'more',color:'#a29bc1'},
  {id:'part-time',name:'兼职',type:'income',icon:'wallet',color:'#7fa783'}
];
export function uid(){return globalThis.crypto?.randomUUID?.() || `id_${Date.now()}_${Math.random().toString(36).slice(2)}`;}
export function localDate(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function monthNow(){return localDate().slice(0,7);}
export function validMonth(s){return typeof s==='string' && (s==='1899-12'||/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(s));}
export function validDate(s){if(typeof s!=='string'||s<'1900-01-01'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!validMonth(s.slice(0,7)))return false;const d=new Date(`${s}T12:00:00Z`);return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===s;}
export function parseMoney(raw,{signed=false,zero=false}={}){
  const s=String(raw).trim();
  if(!(signed?/^-?\d{1,10}(?:\.\d{1,2})?$/:/^\d{1,10}(?:\.\d{1,2})?$/).test(s))throw new Error('请输入有效金额，最多保留两位小数。');
  const negative=s.startsWith('-');const [whole,fraction='']=s.replace('-','').split('.');
  const cents=(Number(whole)*100+Number(fraction.padEnd(2,'0')))*(negative?-1:1);
  if(!Number.isSafeInteger(cents)||Math.abs(cents)>MAX_CENTS||(!zero&&cents===0)||(!signed&&cents<0))throw new Error('金额需大于 0 且不超过 9,999,999,999.99 元。');
  return cents;
}
export function money(cents){return new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);}
export function normalizeTags(input,aliases=[]){return normalizeTagList(input,aliases);}
export function shiftMonth(month,delta){const d=new Date(`${month}-15T12:00:00Z`);d.setUTCMonth(d.getUTCMonth()+delta);return d.toISOString().slice(0,7);}
export function periodRange(s,month){const day=String(s.settings?.cycleStartDay||1).padStart(2,'0');const start=`${month}-${day}`,end=`${shiftMonth(month,1)}-${day}`;return {start,end,days:Math.round((new Date(end+'T12:00:00Z')-new Date(start+'T12:00:00Z'))/86400000)};}
export function inPeriod(s,date,month){const {start,end}=periodRange(s,month);return date>=start&&date<end;}
export function periodForDate(s,date=localDate()){return Number(date.slice(8))<(s.settings?.cycleStartDay||1)?shiftMonth(date.slice(0,7),-1):date.slice(0,7);}
export function dailyTotals(s,month){const days=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();return Array.from({length:days},(_,i)=>{const date=`${month}-${String(i+1).padStart(2,'0')}`;const rows=s.transactions.filter(t=>t.date===date);return {date,count:rows.length,income:rows.filter(t=>t.type==='income').reduce((n,t)=>n+t.amountCents,0),expense:rows.filter(t=>t.type==='expense').reduce((n,t)=>n+t.amountCents,0)};});}
export function tagTotals(s,month){const tags=new Map();for(const t of s.transactions.filter(t=>inPeriod(s,t.date,month)))for(const name of t.tags||[]){const row=tags.get(name)||{name,income:0,expense:0,count:0};row.count++;if(t.type==='income')row.income+=t.amountCents;if(t.type==='expense')row.expense+=t.amountCents;tags.set(name,row);}return [...tags.values()].sort((a,b)=>b.expense-a.expense||a.name.localeCompare(b.name));}
export function nextOccurrence(r){
  const d=new Date(r.nextDate+'T12:00:00Z');
  if(r.frequency==='monthly'){const nextMonth=shiftMonth(r.nextDate.slice(0,7),1);const days=new Date(Date.UTC(Number(nextMonth.slice(0,4)),Number(nextMonth.slice(5)),0)).getUTCDate();const result=`${nextMonth}-${String(Math.min(r.anchorDay,days)).padStart(2,'0')}`;return validDate(result)?result:null;}
  d.setUTCDate(d.getUTCDate()+(r.frequency==='weekly'?7:1));const result=d.toISOString().slice(0,10);return validDate(result)?result:null;
}
export function dueOccurrences(s,today=localDate(),limit=60){
  assert(validDate(today),'日期无效。');const all=[];
  for(const rule of s.recurring.filter(r=>r.active)){let date=rule.nextDate;for(let i=0;date&&date<=today&&i<limit;i++){all.push({ruleId:rule.id,date,rule});date=nextOccurrence({...rule,nextDate:date});}}
  return all.sort((a,b)=>a.date.localeCompare(b.date)||a.ruleId.localeCompare(b.ruleId)).slice(0,limit);
}
export function emptyState(){return {schemaVersion:SCHEMA_VERSION,generation:uid(),accounts:[{id:'cash',name:'日常钱包',kind:'cash',initialCents:0}],transactions:[],budgets:[],monthlyBudgets:[],recurring:[],tagAliases:[],settings:{cycleStartDay:1},lastExportAt:null};}
function assert(ok,message){if(!ok)throw new Error(message);}
function plain(o){return o&&typeof o==='object'&&!Array.isArray(o);}
function id(s){return typeof s==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(s);}
function cents(n,positive=false){return Number.isSafeInteger(n)&&Math.abs(n)<=MAX_CENTS&&(!positive||n>0);}
function unique(items){return new Set(items.map(x=>x.id)).size===items.length;}
function importSource(raw){
  assert(plain(raw)&&['shark','csv','qingji'].includes(raw.source)&&typeof raw.key==='string'&&/^[a-f0-9]{64}$/.test(raw.key)&&id(raw.batchId),'导入来源信息无效。');
  for(const [field,max] of [['fileName',120],['originalCategory',128],['originalAccount',128],['originalDate',64],['sourceId',128]])assert(typeof raw[field]==='string'&&raw[field].length<=max,'导入来源信息无效。');
  return {source:raw.source,key:raw.key,batchId:raw.batchId,fileName:raw.fileName,originalCategory:raw.originalCategory,originalAccount:raw.originalAccount,originalDate:raw.originalDate,sourceId:raw.sourceId};
}
export function validateState(raw){
  assert(plain(raw)&&[1,2,3,SCHEMA_VERSION].includes(raw.schemaVersion),'账本版本不受支持，请使用轻记 schema 1、2、3 或 4 备份。');
  const legacy=raw.schemaVersion===1;
  assert(raw.schemaVersion<4||Array.isArray(raw.tagAliases),'标签别名规则格式无效。');
  const tagAliases=normalizeTagAliases(raw.schemaVersion<4?(raw.tagAliases??[]):raw.tagAliases);
  const settings=legacy?{cycleStartDay:1}:raw.settings;
  assert(plain(settings)&&Number.isInteger(settings.cycleStartDay)&&settings.cycleStartDay>=1&&settings.cycleStartDay<=28,'月度起始日须为 1–28 日。');
  assert(Array.isArray(raw.accounts)&&raw.accounts.length>0&&raw.accounts.length<=100,'账户数量须为 1–100 个。');
  assert(Array.isArray(raw.transactions)&&raw.transactions.length<=10000,'流水格式有误或超过 10,000 笔。请备份后按年份拆分账本。');
  assert(Array.isArray(raw.budgets)&&raw.budgets.length<=10000,'预算格式有误。');
  const accounts=raw.accounts.map(a=>{
    assert(plain(a)&&id(a.id)&&typeof a.name==='string'&&a.name.trim().length>0&&a.name.length<=30&&['cash','bank','digital','credit','other'].includes(a.kind)&&cents(a.initialCents),'账户数据无效。');
    return {id:a.id,name:a.name.trim(),kind:a.kind,initialCents:a.initialCents};
  });
  assert(unique(accounts),'账户 ID 重复。');
  const accountIds=new Set(accounts.map(a=>a.id));
  const transactions=raw.transactions.map(t=>{
    assert(plain(t)&&id(t.id)&&['income','expense','transfer'].includes(t.type)&&cents(t.amountCents,true)&&validDate(t.date)&&accountIds.has(t.accountId)&&typeof t.note==='string'&&t.note.length<=200&&Number.isSafeInteger(t.createdAt)&&t.createdAt>=0,'流水数据无效：检查金额、日期、账户和备注。');
    if(t.type==='transfer')assert(accountIds.has(t.toAccountId)&&t.toAccountId!==t.accountId,'转入、转出账户必须存在且不同。');
    else assert(CATEGORIES.some(c=>c.id===t.categoryId&&c.type===t.type),'流水分类与收支类型不符。');
    return {id:t.id,type:t.type,amountCents:t.amountCents,date:t.date,accountId:t.accountId,toAccountId:t.type==='transfer'?t.toAccountId:null,categoryId:t.type==='transfer'?null:t.categoryId,note:t.note,tags:normalizeTags(t.tags??[],tagAliases),createdAt:t.createdAt,...(Object.hasOwn(t,'importSource')?{importSource:importSource(t.importSource)}:{})};
  });
  assert(unique(transactions),'流水 ID 重复。');
  const imported=transactions.filter(t=>t.importSource);
  assert(new Set(imported.map(t=>`${t.importSource.source}:${t.importSource.key}`)).size===imported.length,'导入来源记录重复，请重新预览并处理重复项。');
  const budgets=raw.budgets.map(b=>{
    assert(plain(b)&&validMonth(b.month)&&CATEGORIES.some(c=>c.id===b.categoryId&&c.type==='expense')&&cents(b.amountCents,true),'预算数据无效。');
    return {month:b.month,categoryId:b.categoryId,amountCents:b.amountCents};
  });
  assert(new Set(budgets.map(b=>`${b.month}:${b.categoryId}`)).size===budgets.length,'同月同分类存在重复预算。');
  const rawMonthly=legacy?[]:raw.monthlyBudgets;
  assert(Array.isArray(rawMonthly)&&rawMonthly.length<=3600,'月度总预算格式无效。');
  const monthlyBudgets=rawMonthly.map(b=>{assert(plain(b)&&validMonth(b.month)&&cents(b.amountCents,true),'月度总预算无效。');return {month:b.month,amountCents:b.amountCents};});
  assert(new Set(monthlyBudgets.map(b=>b.month)).size===monthlyBudgets.length,'同月存在重复总预算。');
  const rawRecurring=legacy?[]:raw.recurring;
  assert(Array.isArray(rawRecurring)&&rawRecurring.length<=100,'周期账单最多 100 条规则。');
  const recurring=rawRecurring.map(r=>{
    assert(plain(r)&&id(r.id)&&r.id.length<=50&&typeof r.name==='string'&&r.name.trim().length>0&&r.name.length<=40&&['income','expense'].includes(r.type)&&cents(r.amountCents,true)&&accountIds.has(r.accountId)&&CATEGORIES.some(c=>c.id===r.categoryId&&c.type===r.type)&&typeof r.note==='string'&&r.note.length<=200&&['daily','weekly','monthly'].includes(r.frequency)&&validDate(r.nextDate)&&Number.isInteger(r.anchorDay)&&r.anchorDay>=1&&r.anchorDay<=31&&typeof r.active==='boolean','周期规则无效，请检查名称、账户、金额与日期。');
    return {id:r.id,name:r.name.trim(),type:r.type,amountCents:r.amountCents,accountId:r.accountId,categoryId:r.categoryId,note:r.note,tags:normalizeTags(r.tags??[],tagAliases),frequency:r.frequency,nextDate:r.nextDate,anchorDay:r.anchorDay,active:r.active};
  });
  assert(unique(recurring),'周期规则 ID 重复。');
  const totalMagnitude=accounts.reduce((s,a)=>s+Math.abs(a.initialCents),0)+transactions.reduce((s,t)=>s+t.amountCents,0)+budgets.reduce((s,b)=>s+b.amountCents,0)+monthlyBudgets.reduce((s,b)=>s+b.amountCents,0)+recurring.reduce((s,r)=>s+r.amountCents,0);
  assert(Number.isSafeInteger(totalMagnitude),'账本累计金额超过安全计算范围。');
  assert(raw.lastExportAt===null||(Number.isSafeInteger(raw.lastExportAt)&&raw.lastExportAt>=0),'备份时间无效。');
  assert(raw.generation===undefined||id(raw.generation),'账本标识无效。');
  return {schemaVersion:SCHEMA_VERSION,generation:raw.generation||'legacy',accounts,transactions,budgets,monthlyBudgets,recurring,tagAliases,settings:{cycleStartDay:settings.cycleStartDay},lastExportAt:raw.lastExportAt};
}
export function applyAction(raw,action){
  assert(plain(raw)&&[1,2,3,SCHEMA_VERSION].includes(raw.schemaVersion),'账本版本不受支持，未修改数据。');
  const s=structuredClone(raw);
  if(action.expectedGeneration!==undefined)assert(action.expectedGeneration===s.generation,'账本已在其他页面恢复过，请关闭窗口后重新打开；你的输入尚未保存。');
  if(Object.hasOwn(action,'expected')){
    const current=action.type==='saveSettings'?s.settings:action.type.includes('Recurring')?s.recurring.find(r=>r.id===(action.value?.id||action.id)):action.type.includes('MonthlyBudget')?s.monthlyBudgets.find(b=>b.month===(action.value?.month||action.month)):action.type.includes('Transaction')?s.transactions.find(t=>t.id===(action.value?.id||action.id)):action.type.includes('Account')?s.accounts.find(a=>a.id===(action.value?.id||action.id)):s.budgets.find(b=>b.month===(action.value?.month||action.month)&&b.categoryId===(action.value?.categoryId||action.categoryId));
    assert(JSON.stringify(current??null)===JSON.stringify(action.expected??null),'记录已在其他页面修改，请保留输入并重新打开最新记录。');
  }
  switch(action.type){
    case 'mergeTags': {
      assert(action.expectedGeneration!==undefined&&action.expectedGeneration===s.generation,'账本已变化，请重新预览标签合并。');
      for(const [expected,current] of [['expectedTransactions','transactions'],['expectedRecurring','recurring'],['expectedTagAliases','tagAliases']]){
        assert(Array.isArray(action[expected])&&JSON.stringify(action[expected])===JSON.stringify(s[current]),'标签或账单已在其他页面修改，请重新预览标签合并。');
      }
      const aliases=normalizeTagAliases(s.tagAliases),from=canonicalTag(action.from,aliases),to=canonicalTag(action.to,aliases);
      if(from===to)break;
      s.tagAliases=normalizeTagAliases([...aliases,{from,to}]);
      s.transactions=s.transactions.map(t=>({...t,tags:normalizeTags(t.tags??[],s.tagAliases)}));
      s.recurring=s.recurring.map(r=>({...r,tags:normalizeTags(r.tags??[],s.tagAliases)}));
      s.generation=uid();break;
    }
    case 'saveTransaction': {const i=s.transactions.findIndex(t=>t.id===action.value.id);if(action.edit&&i<0)throw new Error('这笔流水已被其他页面删除，请刷新。');const value=structuredClone(action.value);delete value.importSource;if(i<0)s.transactions.push(value);else s.transactions[i]={...value,...(s.transactions[i].importSource?{importSource:s.transactions[i].importSource}:{})};break;}
    case 'importTransactions': {
      assert(action.expectedGeneration!==undefined&&action.expectedGeneration===s.generation,'账本已变化，请重新生成 CSV 导入预览。');
      assert(Array.isArray(action.expectedTransactions)&&Array.isArray(action.expectedAccounts)&&JSON.stringify(action.expectedTransactions)===JSON.stringify(s.transactions)&&JSON.stringify(action.expectedAccounts)===JSON.stringify(s.accounts),'账本流水或账户已在其他页面修改，请重新生成 CSV 导入预览。');
      assert(Array.isArray(action.values)&&action.values.length>0,'请选择至少一笔有效流水导入。');
      assert(s.transactions.length+action.values.length<=10000,'导入后超过 10,000 笔上限，请减少本批记录；本批尚未导入。');
      const ids=new Set(s.transactions.map(t=>t.id));
      const sources=new Set(s.transactions.filter(t=>t.importSource).map(t=>`${t.importSource.source}:${t.importSource.key}`));
      for(const value of action.values){
        assert(plain(value)&&id(value.id),'导入流水 ID 无效。');
        assert(!ids.has(value.id),'导入流水 ID 重复，请重新预览；原记录未被覆盖。');ids.add(value.id);
        if(Object.hasOwn(value,'importSource')){const source=importSource(value.importSource),key=`${source.source}:${source.key}`;assert(!sources.has(key),'导入来源记录重复，请重新预览并处理重复项。');sources.add(key);}
      }
      s.transactions.push(...structuredClone(action.values));break;
    }
    case 'deleteTransaction': s.transactions=s.transactions.filter(t=>t.id!==action.id);break;
    case 'saveAccount': {const i=s.accounts.findIndex(a=>a.id===action.value.id);if(action.edit&&i<0)throw new Error('这个账户已被删除。');if(i<0)s.accounts.push(action.value);else s.accounts[i]=action.value;break;}
    case 'deleteAccount': assert(s.accounts.length>1,'至少保留一个账户。');assert(!s.transactions.some(t=>t.accountId===action.id||t.toAccountId===action.id)&&!s.recurring.some(r=>r.accountId===action.id),'账户有关联流水或周期规则，不能删除。');s.accounts=s.accounts.filter(a=>a.id!==action.id);break;
    case 'saveBudget': s.budgets=s.budgets.filter(b=>!(b.month===action.value.month&&b.categoryId===action.value.categoryId));s.budgets.push(action.value);break;
    case 'deleteBudget': s.budgets=s.budgets.filter(b=>!(b.month===action.month&&b.categoryId===action.categoryId));break;
    case 'saveMonthlyBudget': s.monthlyBudgets=s.monthlyBudgets.filter(b=>b.month!==action.value.month);s.monthlyBudgets.push(action.value);break;
    case 'deleteMonthlyBudget': s.monthlyBudgets=s.monthlyBudgets.filter(b=>b.month!==action.month);break;
    case 'saveSettings': s.settings=action.value;break;
    case 'copyBudgets': {
      assert(validMonth(action.month),'月份无效。');const previous=shiftMonth(action.month,-1);
      for(const b of s.budgets.filter(b=>b.month===previous))if(!s.budgets.some(x=>x.month===action.month&&x.categoryId===b.categoryId))s.budgets.push({...b,month:action.month});
      const total=s.monthlyBudgets.find(b=>b.month===previous);if(total&&!s.monthlyBudgets.some(b=>b.month===action.month))s.monthlyBudgets.push({...total,month:action.month});break;
    }
    case 'saveRecurring': {const i=s.recurring.findIndex(r=>r.id===action.value.id);if(action.edit&&i<0)throw new Error('该周期规则已删除。');if(i<0)s.recurring.push(action.value);else s.recurring[i]=action.value;break;}
    case 'deleteRecurring': s.recurring=s.recurring.filter(r=>r.id!==action.id);break;
    case 'postRecurring': case 'skipOccurrence': {
      assert(Array.isArray(action.items)&&action.items.length>0&&action.items.length<=60&&validDate(action.today),'待处理周期账单无效。');
      for(const expected of action.expectedRules||[])assert(JSON.stringify(s.recurring.find(r=>r.id===expected.id))===JSON.stringify(expected),'周期规则已在其他页面更新，请重新预览。');
      for(const item of [...action.items].sort((a,b)=>a.date.localeCompare(b.date))){
        assert(plain(item)&&validDate(item.date)&&item.date<=action.today,'不能提前处理未来的周期账单。');
        const r=s.recurring.find(r=>r.id===item.ruleId);assert(r&&r.active,'周期规则已暂停或删除，请刷新。');
        if(item.date<r.nextDate)continue;
        assert(item.date===r.nextDate,'请先处理该规则更早的到期账单。');
        const transactionId=`rec_${r.id}_${item.date}`;
        if(action.type==='postRecurring'&&!s.transactions.some(t=>t.id===transactionId))s.transactions.push({id:transactionId,type:r.type,amountCents:r.amountCents,date:item.date,accountId:r.accountId,toAccountId:null,categoryId:r.categoryId,note:r.note||r.name,tags:r.tags,createdAt:Date.now()});
        const next=nextOccurrence(r);if(next)r.nextDate=next;else r.active=false;
      }break;
    }
    case 'exported': if(action.expectedState)assert(JSON.stringify(raw)===JSON.stringify(action.expectedState),'备份已下载，但账本刚有新修改；请再导出一次以包含最新记录。');s.lastExportAt=Date.now();break;
    default: throw new Error('未知操作。');
  }
  return validateState(s);
}
export function accountBalance(s,accountId){return s.transactions.reduce((sum,t)=>sum+(t.toAccountId===accountId?t.amountCents:0)+(t.accountId===accountId?(t.type==='income'?t.amountCents:-t.amountCents):0),s.accounts.find(a=>a.id===accountId)?.initialCents||0);}
export function summary(s,month){const rows=s.transactions.filter(t=>inPeriod(s,t.date,month));const income=rows.filter(t=>t.type==='income').reduce((s,t)=>s+t.amountCents,0);const expense=rows.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amountCents,0);return {income,expense,net:income-expense,count:rows.length,assets:s.accounts.reduce((sum,a)=>sum+accountBalance(s,a.id),0)};}
export function categoryTotals(s,month){return CATEGORIES.filter(c=>c.type==='expense').map(c=>({...c,amount:s.transactions.filter(t=>t.type==='expense'&&inPeriod(s,t.date,month)&&t.categoryId===c.id).reduce((sum,t)=>sum+t.amountCents,0)})).filter(c=>c.amount>0).sort((a,b)=>b.amount-a.amount);}
export function budgetRows(s,month){return s.budgets.filter(b=>b.month===month).map(b=>({...b,category:CATEGORIES.find(c=>c.id===b.categoryId),spent:s.transactions.filter(t=>t.type==='expense'&&inPeriod(s,t.date,month)&&t.categoryId===b.categoryId).reduce((sum,t)=>sum+t.amountCents,0)}));}
export function createBackup(s){return {app:'qingji',schemaVersion:SCHEMA_VERSION,exportedAt:new Date().toISOString(),data:validateState(s)};}
export function parseBackup(text,legacyAliases=[]){let o;try{o=JSON.parse(text);}catch{throw new Error('文件不是有效的 JSON 备份。');}assert(plain(o)&&o.app==='qingji'&&[1,2,3,SCHEMA_VERSION].includes(o.schemaVersion)&&o.data?.schemaVersion===o.schemaVersion,'请选择轻记导出的 schema 1、2、3 或 4 JSON 备份。');return validateState(o.schemaVersion<4?{...o.data,tagAliases:normalizeTagAliases(legacyAliases)}:o.data);}
export function toCSV(s,rows=s.transactions){
  const cell=v=>`"${String(v).replace(/^'|^\s*[=+\-@]|^[\t\r\n]/,"'$&").replaceAll('"','""')}"`;
  const data=[['日期','类型','分类','账户','转入账户','金额（元）','备注','标签','轻记流水ID','原始分类','原始账户','原始日期','来源记录ID','导入来源','导入键','CSV格式版本'],...rows.map(t=>[t.date,{income:'收入',expense:'支出',transfer:'转账'}[t.type],CATEGORIES.find(c=>c.id===t.categoryId)?.name||'账户转账',s.accounts.find(a=>a.id===t.accountId)?.name||'',s.accounts.find(a=>a.id===t.toAccountId)?.name||'',(t.amountCents/100).toFixed(2),t.note,(t.tags||[]).join(' '),t.id,t.importSource?.originalCategory||'',t.importSource?.originalAccount||'',t.importSource?.originalDate||'',t.importSource?.sourceId||'',t.importSource?.source||'',t.importSource?.key||'','qingji-csv-1'])];
  return '\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n');
}
export function demoState(month=monthNow()){
  const s=emptyState();s.accounts=[{id:'demo-bank',name:'工资卡',kind:'bank',initialCents:2850000},{id:'demo-digital',name:'支付宝',kind:'digital',initialCents:245000},{id:'demo-cash',name:'现金',kind:'cash',initialCents:50000}];
  const entries=[['income','salary',1580000,'本月工资',1,'demo-bank'],['expense','home',320000,'房租',1,'demo-bank'],['expense','food',2860,'午餐 · 巷口小馆',2,'demo-digital'],['expense','transport',650,'地铁通勤',2,'demo-digital'],['expense','shopping',26900,'换季添一件衬衫',3,'demo-digital'],['expense','food',3800,'周末咖啡',4,'demo-digital'],['expense','learning',8900,'读一本好书',5,'demo-bank'],['expense','food',15600,'和朋友吃晚饭',6,'demo-digital'],['expense','fun',8800,'周末电影',7,'demo-digital'],['expense','home',12600,'日用品补充',8,'demo-bank'],['expense','food',2480,'一份热腾腾的早餐',9,'demo-digital']];
  s.transactions=entries.map(([type,categoryId,amountCents,note,day,accountId],i)=>({id:`demo-${i}`,type,categoryId,amountCents,note,tags:categoryId==='home'?['生活']:categoryId==='food'?['日常']:[],date:`${month}-${String(day).padStart(2,'0')}`,accountId,toAccountId:null,createdAt:Date.now()+i}));
  s.transactions.push({id:'demo-transfer',type:'transfer',categoryId:null,amountCents:100000,note:'补充日常零钱',date:`${month}-02`,accountId:'demo-bank',toAccountId:'demo-digital',createdAt:Date.now()+20});
  s.budgets=[['food',200000],['shopping',100000],['transport',50000],['home',400000]].map(([categoryId,amountCents])=>({month,categoryId,amountCents}));s.monthlyBudgets=[{month,amountCents:800000}];s.recurring=[{id:'demo-subscription',name:'视频会员',type:'expense',amountCents:2500,accountId:'demo-digital',categoryId:'fun',note:'月度订阅',tags:['固定支出'],frequency:'monthly',nextDate:`${month}-15`,anchorDay:15,active:true}];return validateState(s);
}
