import {CATEGORIES,uid,localDate,monthNow,validMonth,parseMoney,money as formatMoney,applyAction,accountBalance,summary,categoryTotals,budgetRows,createBackup,parseBackup,toCSV,demoState,normalizeTags,periodRange,inPeriod,periodForDate,shiftMonth,dailyTotals,tagTotals,dueOccurrences} from './core.js';
import {storageKey,readState,mutate,replaceState,getRecovery,undoRestore,getImportRecovery,undoImport,getTagMergeRecovery,undoTagMerge} from './db.js';
import {reportData,reportRange} from './reports.js';
import {renderReports} from './report-view.js';
import {openCSVImport,downloadCSVTemplate} from './csv-view.js';
import {createUpdateManager} from './updates.js';
import {canonicalTag,categoryTagSuggestions} from './tags.js';

const $=s=>document.querySelector(s);
const appURL=new URL('./',location.href).href;
const hosted=location.hostname.endsWith('.github.io');
const prefsKey=storageKey('qingji-ui');
const app=$('#app'),modal=$('#modal');
const paths={overview:'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',wallet:'M3 7V5a2 2 0 0 1 2-2h14v4M3 7h18v14H5a2 2 0 0 1-2-2V7Zm13 5h5v5h-5z',chart:'M4 20V10M10 20V4M16 20v-7M22 20H2',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',plus:'M12 5v14M5 12h14',chevron:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',down:'M12 4v16m-6-6 6 6 6-6',up:'M12 20V4m-6 6 6-6 6 6',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Zm-4 9 3 3 5-6',food:'M5 3v7m4-7v7M3 3v5a4 4 0 0 0 8 0V3M7 12v9M19 3c-3 3-4 8-1 10h2M20 3v18',transport:'M5 16V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9M5 12h14M7 16h.01M17 16h.01M5 18h14M7 18v3M17 18v3',bag:'M4 7h16l1 14H3L4 7ZM8 8V6a4 4 0 0 1 8 0v2',home:'M3 10 12 3l9 7M5 9v12h14V9M9 21v-7h6v7',coffee:'M4 7h12v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V7Zm12 1h2a3 3 0 0 1 0 6h-2M7 2v2M12 2v2',health:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z',book:'M12 5c-3-2-6-2-10-1v16c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v16',gift:'M3 8h18v5H3zM5 13v8h14v-8M12 8v13M12 8C3 8 5 0 9 3l3 5Zm0 0c9 0 7-8 3-5l-3 5Z',more:'M5 12h.01M12 12h.01M19 12h.01',transfer:'M3 7h17l-4-4M21 17H4l4 4',bank:'m3 8 9-5 9 5H3Zm0 13h18M6 8v13M12 8v13M18 8v13',close:'m6 6 12 12M6 18 18 6',download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',phone:'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm4 16h2',edit:'m15 4 5 5M4 15 16 3l5 5L9 20l-6 1 1-6Z',check:'m5 12 4 4L19 6',cloud:'M7 18H6a4 4 0 0 1-1-8 7 7 0 0 1 13-2 5 5 0 0 1 0 10h-1M12 12v9m-3-3 3 3 3-3'};
paths.eye='M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6';
paths.repeat='M3 7h15l-4-4M21 17H6l4 4M3 7v6M21 17v-6';
paths.calendar='M4 5h16v16H4zM8 2v6M16 2v6M4 11h16';
const icon=(name,cls='')=>`<svg class="${cls}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.wallet}"/></svg>`;
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kindNames={cash:'现金钱包',bank:'银行卡',digital:'电子钱包',credit:'信用账户',other:'其他账户'};
const kindIcons={cash:'wallet',bank:'bank',digital:'phone',credit:'wallet',other:'wallet'};
const nav=[['overview','overview','总览'],['transactions','list','明细'],['reports','chart','统计'],['accounts','wallet','账户'],['budgets','chart','预算'],['recurring','repeat','周期'],['settings','settings','设置']];
let state,month=monthNow(),demo=new URLSearchParams(location.search).has('demo'),demoData,route='overview',filters={query:'',type:'all',account:'all',category:'all',tag:'all'},pageSize=50;
const reportKeys={week:localDate(),month:monthNow(),year:localDate().slice(0,4)};
let reportSelection={mode:'month',key:reportKeys.month,account:'all',category:'all',tag:'all',series:'both',point:null,limit:20};
let detailView='list',calendarMonth=monthNow(),selectedDate=localDate();
let uiPrefs={hideAmounts:false,reminderEnabled:false,reminderTime:'21:00'};
try{const p=JSON.parse(localStorage.getItem(prefsKey)||'{}');uiPrefs={hideAmounts:p.hideAmounts===true,reminderEnabled:p.reminderEnabled===true,reminderTime:/^([01]\d|2[0-3]):[0-5]\d$/.test(p.reminderTime)?p.reminderTime:'21:00'};}catch{}
function money(cents){return uiPrefs.hideAmounts?'••••':formatMoney(cents);}
function savePrefs(){try{localStorage.setItem(prefsKey,JSON.stringify(uiPrefs));}catch{toast('当前浏览器未保存界面偏好，本次仍可使用');}}
let storageError=false,offlineReady=false,persisted=false,recoveryAvailable=false,savePending=false;
let csvRecoveryAvailable=false,demoImportRecovery=null,tagMergeRecoveryAvailable=false,demoTagMergeRecovery=null;
let toastTimer,channel;
const updates=createUpdateManager({hosted,serviceWorker:navigator.serviceWorker,secure:isSecureContext,onChange(status){
  offlineReady=status.offlineReady;
  // Keep focus, scroll position and any open form intact during update progress.
  const button=$('[data-action="update"]'),message=$('#update-status'),reload=$('[data-action="apply-update"]');
  if(button){button.disabled=status.busy;button.textContent=status.busy?'正在检查…':'检查更新';}
  if(message)message.textContent=status.message;
  if(reload)reload.hidden=!status.ready;
}});
let lastUpdateCheck=0;
function checkUpdatesOnReturn(){
  if(document.visibilityState!=='visible'||modal.open||!navigator.onLine||Date.now()-lastUpdateCheck<60000)return;
  lastUpdateCheck=Date.now();void updates.check();
}
try{channel=new BroadcastChannel(storageKey('qingji-updates'));channel.onmessage=async()=>{if(!demo){try{state=await readState();if(!modal.open)render();}catch(e){toast(e.message);}}};}catch{}
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3400);}
function empty(title,description,button=''){return `<div class="empty"><div class="empty-icon">${icon('book')}</div><h3>${title}</h3><p>${description}</p>${button}</div>`;}
function category(id){return CATEGORIES.find(c=>c.id===id);}
function account(id){return state.accounts.find(a=>a.id===id);}
function monthText(){return `${Number(month.slice(0,4))} 年 ${Number(month.slice(5))} 月`;}
function setRoute(){route=location.hash.slice(1);if(!nav.some(n=>n[0]===route))route='overview';render();}
function render(){
  if(!state)return;
  const availableTags=new Set(state.transactions.flatMap(t=>t.tags||[]));
  for(const selection of [filters,reportSelection])if(selection.tag!=='all'){
    const name=canonicalTag(selection.tag,state.tagAliases);selection.tag=availableTags.has(name)?name:'all';
  }
  const titles={overview:'账本总览',transactions:'收支明细',accounts:'我的账户',budgets:'月度预算',settings:'账本设置',recurring:'周期记账',reports:'收支统计'};
  const subtitles={overview:'一笔一笔，心中有数',transactions:'每一笔，都有迹可循',accounts:'看清每个账户的余额',budgets:'给每一份花销留好位置',settings:'你的账本，由你保管',recurring:'房租、工资、订阅，到期再确认',reports:'看见变化，了解每一笔花销'};
  app.innerHTML=`<aside class="sidebar"><a class="brand" href="#overview" aria-label="轻记总览"><span class="brand-mark">记</span><span>轻记<small>我的本地账本</small></span></a><nav aria-label="主导航">${nav.slice(0,-1).map(([key,i,label])=>`<a class="nav-item ${route===key?'active':''}" ${route===key?'aria-current="page"':''} href="#${key}">${icon(i)}<span>${key==='transactions'?'收支明细':key==='accounts'?'我的账户':key==='budgets'?'月度预算':key==='recurring'?'周期记账':key==='reports'?'收支统计':'账本总览'}</span></a>`).join('')}</nav><div class="sidebar-bottom"><button class="nav-item" data-action="install">${icon('phone')}<span>安装到手机</span></button><a class="nav-item ${route==='settings'?'active':''}" href="#settings">${icon('settings')}<span>账本设置</span></a><p class="sidebar-note">账本，留在自己手里。<br><small>本地保存 · 离线可用</small></p></div></aside><main><header class="topbar"><div><p class="eyebrow">${subtitles[route]}</p><h1>${titles[route]}</h1></div><div class="header-actions"><button class="icon-button" data-action="privacy" aria-label="${uiPrefs.hideAmounts?'显示金额':'隐藏金额'}" aria-pressed="${uiPrefs.hideAmounts}">${icon('eye')}</button><button class="primary" data-action="${route==='accounts'?'account':route==='budgets'?'budget':route==='recurring'?'recurring-new':'add'}">${icon('plus')}${route==='accounts'?'添加账户':route==='budgets'?'设置预算':route==='recurring'?'新建规则':'记一笔'}</button></div></header>${reminderBanner()}${demo?'<div class="notice demo"><span>示例账本 · 仅供体验，修改不会存入你的账本</span><button class="text-button" data-action="exit-demo">退出示例</button></div>':''}${!isSecureContext?'<div class="notice warning">当前连接未启用离线使用能力。安装到 iPhone 请使用可信 HTTPS。<button class="text-button" data-action="install">查看安装方式</button></div>':''}${['overview','transactions','budgets'].includes(route)?`<div class="month-bar"><div class="month-control"><button class="icon-button" data-action="prev-month" aria-label="上个月">${icon('back')}</button><label><span class="visually-hidden">月份</span><input id="month" type="month" min="${detailView==='calendar'&&route==='transactions'?'1900-01':'1899-12'}" max="2199-12" value="${detailView==='calendar'&&route==='transactions'?calendarMonth:month}"></label><button class="icon-button" data-action="next-month" aria-label="下个月">${icon('chevron')}</button></div><span class="status-chip">${icon('shield')}${demo?'示例数据':offlineReady?(navigator.onLine?'本地保存 · 离线就绪':'离线记账中'):'本地保存'}</span></div>`:''}${['overview','transactions','budgets'].includes(route)?`<p class="period-note">${route==='transactions'&&detailView==='calendar'?'收支日历按自然月展示':periodCaption()}</p>`:''}${route==='overview'?overview():route==='transactions'?transactions():route==='accounts'?accounts():route==='budgets'?budgets():route==='recurring'?recurringView():route==='reports'?reportsView():settings()}<p class="footer-note">轻记 · 数据保存在当前设备 · 记得定期导出备份</p></main><nav class="mobile-nav" aria-label="底部导航">${nav.map(([key,i,label])=>`<a class="${route===key?'active':''}" href="#${key}" ${route===key?'aria-current="page"':''}>${icon(i)}${label}</a>`).join('')}</nav>`;
}
function row(t){const c=category(t.categoryId);const date=t.date.slice(5).replace('-','/');return `<button class="transaction" data-action="edit-transaction" data-id="${t.id}" aria-label="编辑${escape(t.note||c?.name||'账户转账')} ${money(t.amountCents)}"><span class="category-icon" style="--tone:${c?.color||'#668ee6'};--tone-bg:${c?.color||'#668ee6'}18">${icon(t.type==='transfer'?'transfer':c?.icon)}</span><span class="transaction-copy"><strong>${escape(t.note||c?.name||'账户转账')}</strong><small>${t.tags?.length?`${escape(t.tags.map(x=>'#'+x).join(' '))} · `:''}${escape(c?.name||'账户转账')} · ${escape(account(t.accountId)?.name)}${t.type==='transfer'?` → ${escape(account(t.toAccountId)?.name)}`:''}</small></span><span class="transaction-amount ${t.type}">${t.type==='income'?'+':t.type==='expense'?'−':''}${money(t.amountCents)}<small>${date}</small></span></button>`;}
function sorted(rows){return [...rows].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);}
function installHint(){
  if(!hosted||demo||state.transactions.length||navigator.standalone||matchMedia('(display-mode: standalone)').matches)return '';
  const message=/MicroMessenger/i.test(navigator.userAgent)?'请从右上角菜单选择在浏览器中打开。':'添加到主屏幕后，从图标开始记账。';
  return `<button class="install-hint" data-action="install">${icon('phone')}<span><strong>把轻记装到手机</strong><small>${message}</small></span>${icon('chevron')}</button>`;
}
function overview(){
  const s=summary(state,month),cats=categoryTotals(state,month),b=budgetRows(state,month),totalBudget=state.monthlyBudgets.find(b=>b.month===month),budgetTotal=totalBudget?.amountCents||b.reduce((a,b)=>a+b.amountCents,0),budgetSpent=totalBudget?s.expense:b.reduce((a,b)=>a+b.spent,0),latest=sorted(state.transactions.filter(t=>inPeriod(state,t.date,month))).slice(0,6);
  const [int,decimal]=money(s.net).split('.');const totalDays=periodRange(state,month).days;
  let stops=[],at=0;for(const c of cats){const end=at+c.amount/Math.max(s.expense,1)*100;stops.push(`${c.color} ${at}% ${end}%`);at=end;}
  return `${installHint()}<section class="balance-card"><div><p>本期结余</p><h2>${uiPrefs.hideAmounts?'••••':`${int}<span>.${decimal}</span>`}</h2><p class="caption">${monthText()} · 收入减支出，不含账户转账</p></div><div class="balance-detail"><div>↙ 本期收入<strong>${money(s.income)}</strong></div><div>↗ 本期支出<strong>${money(s.expense)}</strong></div></div></section><section class="summary-grid"><article class="stat-card"><p class="stat-label">${icon('wallet')}账户总余额</p><p class="stat-value">${money(s.assets)}</p><small>${state.accounts.length} 个账户 · 全部日期</small></article><article class="stat-card"><p class="stat-label">${icon('list')}本期已记录</p><p class="stat-value">${s.count}<span style="font-size:14px;font-weight:400"> 笔</span></p><small>含收支与账户转账</small></article><article class="stat-card"><p class="stat-label">${icon('chart')}本期日均支出</p><p class="stat-value">${money(Math.round(s.expense/totalDays))}</p><small>按本期 ${totalDays} 天计算</small></article></section><div class="content-grid"><section class="panel"><div class="panel-header"><div><h2>最近的账单</h2><p>生活的点滴，记在这里</p></div><a class="text-button" href="#transactions">查看全部</a></div>${dueBanner()}${latest.length?latest.map(row).join(''):empty('从第一笔开始','一杯咖啡，一次通勤，或这个月的收入。','<button class="primary" data-action="add">记下第一笔</button><br><button class="text-button" data-action="demo">先看看示例账本</button>')}${trend()}</section><div class="right-panels"><section class="panel"><div class="panel-header"><h2>钱花在哪里</h2><small>支出分类</small></div>${cats.length?`<div class="donut-wrap"><div class="donut" role="img" aria-label="${escape(cats.map(c=>`${c.name} ${money(c.amount)}`).join('，'))}" style="background:conic-gradient(${stops.join(',')})"></div><div class="donut-label">本期支出<strong>${money(s.expense)}</strong></div></div>${cats.slice(0,5).map(c=>`<div class="legend-row"><span class="color-dot" style="--tone:${c.color}"></span>${c.name}<small>${Math.round(c.amount/s.expense*100)}%</small><strong>${money(c.amount)}</strong></div>`).join('')}${cats.length>5?`<p class="helper">另有 ${cats.length-5} 个分类，完整分类请查看明细。</p>`:''}`:empty('还没有支出','记录后会自动生成分类统计。')}</section><section class="panel budget-preview"><div class="panel-header"><h2>预算小管家</h2><a href="#budgets" class="text-button">管理</a></div>${(b.length||totalBudget)?`<p class="stat-value ${budgetSpent>budgetTotal?'negative':''}">${money(budgetTotal-budgetSpent)}</p><small>${totalBudget?'本期总预算剩余额度':'已设预算分类的剩余额度'}</small><div class="progress-track"><div class="progress-fill ${budgetSpent>budgetTotal?'over':''}" style="width:${Math.min(100,budgetSpent/budgetTotal*100)}%"></div></div><div class="budget-caption"><span>已用 ${money(budgetSpent)}</span><span>${Math.round(budgetSpent/budgetTotal*100)}%</span></div><p class="helper">${totalBudget?'涵盖全部支出，分类预算不重复相加。':'未设预算分类的支出不包含在此额度中。'}</p>`:'<p class="section-intro">为日常花销设个小目标。</p><button class="secondary" data-action="budget">设置本期预算</button>'}</section></div></div>`;
}
function trend(){return `<a class="report-entry spaced" href="#reports" data-action="open-reports"><span>${icon('chart')}<strong>查看收支统计</strong><small>周 / 月 / 年曲线 · 支出排行榜</small></span>${icon('chevron')}</a>`;}

function filtered(){if(detailView==='calendar')return sorted(state.transactions.filter(t=>t.date===selectedDate));return sorted(state.transactions.filter(t=>inPeriod(state,t.date,month)&&(filters.type==='all'||t.type===filters.type)&&(filters.account==='all'||t.accountId===filters.account||t.toAccountId===filters.account)&&(filters.category==='all'||(filters.category==='transfer'?t.type==='transfer':t.categoryId===filters.category))&&(filters.tag==='all'||(t.tags||[]).includes(filters.tag))&&(!filters.query||`${t.note} ${t.importSource?.originalCategory||''} ${t.importSource?.originalAccount||''} ${(t.tags||[]).join(' ')} ${category(t.categoryId)?.name||'转账'} ${account(t.accountId)?.name} ${account(t.toAccountId)?.name||''}`.toLowerCase().includes(filters.query.toLowerCase()))));}
function transactions(){if(detailView==='calendar')return detailModeToggle()+calendarView();const rows=filtered();let lastDate='';const list=rows.slice(0,pageSize).map(t=>{const group=t.date!==lastDate?`<p class="group-date">${escape(t.date)} · ${['日','一','二','三','四','五','六'][new Date(`${t.date}T12:00:00`).getDay()]}</p>`:'';lastDate=t.date;return group+row(t);}).join('');return detailModeToggle()+`<div class="csv-list-entry"><span>迁入已有账单，保留每一笔历史</span><button class="text-button" data-action="import-csv">导入 CSV</button></div><div class="toolbar"><input type="search" id="search" aria-label="搜索备注、分类或账户" placeholder="搜索备注、分类或账户" value="${escape(filters.query)}"><select id="filter-type" aria-label="流水类型">${[['all','全部类型'],['expense','支出'],['income','收入'],['transfer','转账']].map(([v,l])=>`<option value="${v}" ${v===filters.type?'selected':''}>${l}</option>`).join('')}</select><select id="filter-account" aria-label="筛选账户"><option value="all">全部账户</option>${state.accounts.map(a=>`<option value="${a.id}" ${filters.account===a.id?'selected':''}>${escape(a.name)}</option>`).join('')}</select><select id="filter-category" aria-label="筛选分类"><option value="all">全部分类</option>${CATEGORIES.map(c=>`<option value="${c.id}" ${filters.category===c.id?'selected':''}>${c.type==='income'?'收入':'支出'} · ${c.name}</option>`).join('')}<option value="transfer" ${filters.category==='transfer'?'selected':''}>账户转账</option></select><select id="filter-tag" aria-label="筛选标签"><option value="all">全部标签</option>${allTags().map(t=>`<option value="${escape(t)}" ${filters.tag===t?'selected':''}>${escape(t)}</option>`).join('')}</select><button class="text-button" data-action="clear-list-filters">重置筛选</button></div>${filteredSummary(rows)}<section class="panel transaction-list">${rows.length?list:empty('没有找到相关账单',filters.query?'试试其他关键词或筛选条件。':'这个月还没有符合条件的记录。','<button class="primary" data-action="add">记一笔</button>')}<div class="list-footer"><span>共 ${rows.length} 笔 · 支出 ${money(rows.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amountCents,0))}</span><button class="text-button" data-action="export-csv">${icon('download')} 导出当前筛选 CSV</button>${rows.length>pageSize?'<button class="secondary" data-action="more">加载更多</button>':''}</div></section>${categorySummary(rows)}${tagsPanel()}`;}
function accounts(){return `<p class="section-intro">总余额 <strong>${money(summary(state,month).assets)}</strong> · 账户转账不会重复计入收入和支出</p><div class="account-grid">${state.accounts.map(a=>`<article class="panel account-card"><div class="panel-header"><span class="category-icon">${icon(kindIcons[a.kind])}</span><h3>${escape(a.name)}</h3><button class="icon-button" data-action="account" data-id="${a.id}" aria-label="编辑${escape(a.name)}">${icon('edit')}</button></div><small>当前余额</small><p class="stat-value ${accountBalance(state,a.id)<0?'negative':''}">${money(accountBalance(state,a.id))}</p><small>${kindNames[a.kind]} · 初始 ${money(a.initialCents)}</small><div class="spaced"><button class="text-button" data-action="account-transactions" data-id="${a.id}">查看本期流水</button></div></article>`).join('')}</div><div class="notice spaced">初始余额是开始使用轻记前的金额。信用账户可填负数表示欠款；转账只改变两个账户的余额。</div>`;}
function budgets(){const rows=budgetRows(state,month),total=state.monthlyBudgets.find(b=>b.month===month),spent=summary(state,month).expense;return `<section class="balance-card"><div><p>本期总预算 · ${total?'剩余额度':'尚未设置'}</p><h2>${total?money(total.amountCents-spent):'设一个总目标'}</h2><p class="caption">涵盖本期所有支出，分类预算单独检查</p></div><div class="balance-detail"><div>预算总额<strong>${total?money(total.amountCents):'—'}</strong></div><div>本期支出<strong>${money(spent)}</strong></div></div></section><div class="budget-tools"><button class="secondary" data-action="monthly-budget">${total?'调整':'设置'}总预算</button><button class="text-button" data-action="copy-budgets">沿用上期预算</button></div>${total&&spent>total.amountCents?`<div class="notice warning">本期总预算已超出 ${money(spent-total.amountCents)}。</div>`:''}<div class="panel-header"><h2>分类预算</h2><small>各分类额度不与总预算相加</small></div><div class="stack">${rows.length?rows.map(b=>`<section class="panel"><div class="panel-header"><h2>${icon(b.category.icon)} ${b.category.name}</h2><button class="text-button" data-action="budget" data-id="${b.categoryId}">调整预算</button></div><div class="budget-caption"><span>已花 ${money(b.spent)} / ${money(b.amountCents)}</span><strong class="${b.spent>b.amountCents?'negative':''}">${b.spent>b.amountCents?'超出':'剩余'} ${money(Math.abs(b.amountCents-b.spent))}</strong></div><div class="progress-track"><div class="progress-fill ${b.spent>b.amountCents?'over':''}" style="width:${Math.min(100,b.spent/b.amountCents*100)}%"></div></div></section>`).join(''):`<section class="panel">${empty('按分类安排花销','先从餐饮、购物或交通开始。','<button class="primary" data-action="budget">设置分类预算</button>')}</section>`}</div>`;}

function settings(){return `${preferencesPanel()}<div class="settings-grid"><section class="panel"><div class="panel-header"><h2>数据与备份</h2>${icon('shield')}</div><div class="notice">账本只保存在当前浏览器或主屏幕 App 中。设备之间不会自动同步；清除网站数据或删除 App 可能导致账本丢失。请定期导出 JSON 备份。</div><div class="setting-row"><div><h3>标签管理</h3><p>合并同义标签，统一已有账单与以后的输入。</p></div><button class="secondary" data-action="manage-tags">管理标签</button></div><div class="setting-row"><div><h3>完整备份</h3><p>${state.lastExportAt?`上次导出：${new Date(state.lastExportAt).toLocaleString('zh-CN')}`:'还没有导出过备份'}</p></div><button class="secondary" data-action="export-json">导出 JSON</button></div><div class="setting-row"><div><h3>从备份恢复</h3><p>先预览，再替换；自动保留一份替换前账本。</p></div><button class="secondary" data-action="import">导入备份</button></div><div class="setting-row csv-setting"><div><h3>CSV 导入与导出</h3><p>迁入鲨鱼等软件的账单，先核对列与重复项，再追加。Excel 文件请先另存为 CSV。</p></div><div class="csv-setting-actions"><button class="primary" data-action="import-csv">导入 CSV</button><button class="secondary" data-action="export-all-csv">导出 CSV</button><button class="text-button" data-action="csv-template">下载模板</button></div></div>${(demo?!!demoImportRecovery:csvRecoveryAvailable)?'<div class="setting-row"><div><h3>撤销最近一次 CSV 导入</h3><p>仅移除该批新增流水；导入后有新的写入（含备份时间更新）时不可撤销。</p></div><button class="text-button" data-action="undo-csv-import">撤销导入</button></div>':''}${recoveryAvailable&&!demo?'<div class="setting-row"><div><h3>恢复替换前的账本</h3><p>仅保留最近一次导入前快照，会替换当前账本。</p></div><button class="secondary" data-action="undo-restore">恢复旧账本</button></div>':''}</section><div class="stack"><section class="panel"><div class="panel-header"><h2>离线与安装</h2>${icon('phone')}</div><div class="setting-row"><div><h3>${isSecureContext?'安全连接已启用':'需要 HTTPS 连接'}</h3><p>${offlineReady?'离线资源已缓存，可以断网记账。':'离线资源尚未就绪，请联网重新打开。'}</p></div><button class="secondary" data-action="install">安装指引</button></div><div class="setting-row"><div><h3>持久存储</h3><p>${persisted?'浏览器已批准持久存储，仍建议保留备份。':'申请减少空间紧张时被清理的风险，是否批准由浏览器决定。'}</p></div><button class="secondary" data-action="persist">${persisted?'已申请':'申请保护'}</button></div><div class="setting-row"><div><h3>应用版本</h3><p>轻记 v1.5.1 · ${CATEGORIES.length} 个内置分类 · 本地独立账本</p></div><button class="text-button" data-action="update" ${updates.status.busy?'disabled':''}>${updates.status.busy?'正在检查…':'检查更新'}</button></div><p id="update-status" class="helper spaced" role="status" aria-live="polite">${escape(updates.status.message)}</p><button class="secondary spaced" data-action="apply-update" ${updates.status.ready?'':'hidden'}>重新载入新版</button><p class="helper spaced">当前地址：${escape(appURL)}</p></section><section class="panel"><h2>先熟悉一下</h2><p class="section-intro spaced">使用独立的示例数据体验记账和预算，不会改动你的真实账本。</p><button class="secondary" data-action="${demo?'exit-demo':'demo'}">${demo?'退出示例账本':'打开示例账本'}</button><p class="helper spaced">人民币 · 单人账本 · 无广告与第三方追踪<br>当前不支持云同步、银行直连或备份加密。</p></section></div></div>`;}
let dialogScrollLock=null;
function fitDialogToViewport(){
  const viewport=window.visualViewport;
  // Let pinch zoom behave normally; resize the shell for the software keyboard.
  if(viewport&&viewport.scale===1){
    modal.style.setProperty('--dialog-height',`${viewport.height}px`);
    modal.style.setProperty('--dialog-top',`${viewport.offsetTop}px`);
    modal.classList.toggle('dialog-compact',viewport.height<500);
    modal.classList.toggle('dialog-short',viewport.height<340);
  }
  scheduleTransactionLayout();
}
let transactionLayoutFrame=0;
function scheduleTransactionLayout(){
  cancelAnimationFrame(transactionLayoutFrame);
  transactionLayoutFrame=requestAnimationFrame(()=>{
    if(!modal.open||!modal.classList.contains('transaction-dialog'))return;
    const fields=modal.querySelector('.transaction-fields');
    // Scroll only when the actual fields cannot fit (keyboard, zoom, expanded details).
    modal.classList.toggle('transaction-overflow',fields.scrollHeight>fields.clientHeight+1);
  });
}
const transactionLayoutObserver=new ResizeObserver(scheduleTransactionLayout);
modal.addEventListener('toggle',scheduleTransactionLayout,true);
function lockDialogPage(){
  if(dialogScrollLock)return;
  const body=document.body,root=document.documentElement;
  const scrollbar=window.innerWidth-root.clientWidth;
  dialogScrollLock={x:window.scrollX,y:window.scrollY,bodyStyle:body.getAttribute('style'),rootStyle:root.getAttribute('style')};
  const padding=parseFloat(getComputedStyle(body).paddingRight)||0;
  Object.assign(body.style,{position:'fixed',top:`-${dialogScrollLock.y}px`,left:`-${dialogScrollLock.x}px`,width:'100%',overflow:'hidden',paddingRight:`${padding+scrollbar}px`});
  root.style.overflow='hidden';
  root.style.overscrollBehavior='none';
  fitDialogToViewport();
  window.visualViewport?.addEventListener('resize',fitDialogToViewport);
  window.visualViewport?.addEventListener('scroll',fitDialogToViewport);
}
modal.addEventListener('close',()=>{
  if(modal.open||!dialogScrollLock)return;
  const saved=dialogScrollLock;dialogScrollLock=null;
  window.visualViewport?.removeEventListener('resize',fitDialogToViewport);
  window.visualViewport?.removeEventListener('scroll',fitDialogToViewport);
  for(const [element,style] of [[document.body,saved.bodyStyle],[document.documentElement,saved.rootStyle]]){
    if(style===null)element.removeAttribute('style');else element.setAttribute('style',style);
  }
  modal.style.removeProperty('--dialog-height');
  modal.style.removeProperty('--dialog-top');
  modal.classList.remove('dialog-compact','dialog-short','transaction-overflow');
  transactionLayoutObserver.disconnect();
  cancelAnimationFrame(transactionLayoutFrame);
  window.scrollTo(saved.x,saved.y);
});
function openDialog(title,body,kind=''){
  transactionLayoutObserver.disconnect();
  modal.classList.remove('transaction-overflow');
  modal.context={generation:state.generation,transactions:structuredClone(state.transactions),accounts:structuredClone(state.accounts),budgets:structuredClone(state.budgets),monthlyBudgets:structuredClone(state.monthlyBudgets),recurring:structuredClone(state.recurring),tagAliases:structuredClone(state.tagAliases),settings:structuredClone(state.settings)};
  modal.classList.toggle('transaction-dialog',kind==='transaction');
  modal.setAttribute('aria-labelledby','dialog-title');
  modal.innerHTML=`<div class="dialog-header"><h2 id="dialog-title">${title}</h2><button class="icon-button" type="button" data-action="close" aria-label="关闭">${icon('close')}</button></div><div class="dialog-content">${body}</div>`;
  if(!modal.open){lockDialogPage();modal.showModal();}
  if(kind==='transaction'){
    for(const element of modal.querySelectorAll('.transaction-fields,.transaction-layout,.transaction-footer'))transactionLayoutObserver.observe(element);
    scheduleTransactionLayout();
  }
}
function options(items,value){return items.map(([id,name])=>`<option value="${id}" ${id===value?'selected':''}>${escape(name)}</option>`).join('');}
function transactionDialog(id,type='expense',draft){
  const old=state.transactions.find(t=>t.id===id);const t=draft||old||{};type=draft?.type||old?.type||type;
  const cats=CATEGORIES.filter(c=>c.type===type),accounts=state.accounts.map(a=>[a.id,a.name]);
  const noteControl=old?.importSource||/[\r\n]/.test(t.note||'')?`<textarea name="note" maxlength="200" rows="2" placeholder="记下这笔钱的小故事">${escape(t.note||'')}</textarea>`:`<input name="note" maxlength="200" list="note-suggestions" placeholder="记下这笔钱的小故事" value="${escape(t.note||'')}">`;
  openDialog(id?'编辑账单':'记一笔',`<div class="segmented" role="group" aria-label="记账类型">${[['expense','支出'],['income','收入'],['transfer','转账']].map(([v,n])=>`<button type="button" data-action="transaction-type" data-type="${v}" ${type===v?'aria-pressed="true"':'aria-pressed="false"'} class="${type===v?'selected':''}">${n}</button>`).join('')}</div><form id="transaction-form" data-id="${id||''}" data-type="${type}"><div class="transaction-fields"><div class="transaction-layout"><div class="form-grid"><label class="field">金额（元）<input name="amount" class="amount-input" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${escape(t.amount??(t.amountCents? (t.amountCents/100).toFixed(2):''))}" required autofocus></label><label class="field">日期<input name="date" type="date" min="1900-01-01" max="2199-12-31" value="${escape(t.date||localDate())}" required></label><label class="field">${type==='transfer'?'转出账户':'账户'}<select name="accountId">${options(accounts,t.accountId||accounts[0][0])}</select></label>${type==='transfer'?`<label class="field">转入账户<select name="toAccountId">${options(accounts,t.toAccountId||accounts[1]?.[0])}</select></label>`:`<label class="field">分类<select name="categoryId">${options(cats.map(c=>[c.id,c.name]),cats.some(c=>c.id===t.categoryId)?t.categoryId:cats[0].id)}</select></label>`}<label class="field">备注（选填）${noteControl}<datalist id="note-suggestions">${noteSuggestions(type).map(n=>`<option value="${escape(n)}"></option>`).join('')}</datalist></label>${tagField(t.tags)}</div>${tagPickerPanel()}${type!=='transfer'||old?`<details class="transaction-options"><summary>${type==='transfer'?'更多操作':'常用分类'}${old&&type!=='transfer'?'与更多操作':''}</summary><div class="transaction-extra">${type!=='transfer'?`<div class="quick-categories" aria-label="常用分类">${cats.slice(0,5).map(c=>`<button type="button" data-action="pick-category" data-id="${c.id}">${icon(c.icon)}${c.name}</button>`).join('')}</div>`:''}${old?.importSource?importSourceDetails(old.importSource):''}${old?`<button type="button" class="text-button" data-action="duplicate" data-id="${old.id}">复制为今天的一笔</button>`:''}</div></details>`:''}${type==='transfer'?'<p class="helper">转账不计入收支，转入、转出金额相同。</p>':''}</div></div><div class="transaction-footer"><p class="form-error" role="alert"></p><div class="form-actions">${old?`<button type="button" class="danger" data-action="delete-transaction" data-id="${old.id}">删除</button>`:'<button type="button" class="secondary" data-action="close">取消</button>'}<button type="submit" class="primary">保存${type==='transfer'?'转账':'账单'}</button></div></div></form>`,'transaction');
}
function importSourceDetails(source){return `<details class="csv-advanced"><summary>查看导入来源</summary><p class="helper">文件：${escape(source.fileName)}<br>原分类：${escape(source.originalCategory||'未提供')}<br>原账户：${escape(source.originalAccount||'未提供')}<br>原日期：${escape(source.originalDate)}${source.sourceId?'<br>来源记录 ID：'+escape(source.sourceId):''}</p></details>`;}
function accountDialog(id){const a=state.accounts.find(a=>a.id===id);openDialog(a?'编辑账户':'添加账户',`<form id="account-form" data-id="${a?.id||''}"><div class="form-grid"><label class="field full">账户名称<input name="name" maxlength="30" placeholder="例如：工资卡" value="${escape(a?.name||'')}" required></label><label class="field full">账户类型<select name="kind">${options(Object.entries(kindNames),a?.kind||'bank')}</select></label><label class="field full">初始余额（元）<input name="initial" type="text" inputmode="text" value="${((a?.initialCents||0)/100).toFixed(2)}" required></label></div><p class="helper">${a?'更改初始余额会重新计算当前余额，已有流水保持不变。':'填入开始记账前的余额，欠款可使用负数，例如 -1200.00。'}</p><p class="form-error" role="alert"></p><div class="form-actions">${a?`<button type="button" class="danger" data-action="delete-account" data-id="${a.id}">删除账户</button>`:'<button type="button" class="secondary" data-action="close">取消</button>'}<button type="submit" class="primary">保存账户</button></div></form>`);}
function budgetDialog(categoryId){const b=state.budgets.find(b=>b.month===month&&b.categoryId===categoryId);openDialog(`${monthText()}预算`,`<form id="budget-form"><div class="form-grid"><label class="field full">支出分类<select name="categoryId">${options(CATEGORIES.filter(c=>c.type==='expense').map(c=>[c.id,c.name]),categoryId||'food')}</select></label><label class="field full">预算金额（元）<input name="amount" type="text" inputmode="decimal" placeholder="例如：2000.00" value="${b?(b.amountCents/100).toFixed(2):''}" required></label></div><p class="helper">已有同月同分类预算时，将替换该额度。预算仅对当前月份生效。</p><p class="form-error" role="alert"></p><div class="form-actions">${b?`<button type="button" class="danger" data-action="delete-budget" data-id="${b.categoryId}">移除预算</button>`:'<button type="button" class="secondary" data-action="close">取消</button>'}<button type="submit" class="primary">保存预算</button></div></form>`);}
function confirmDialog(title,description,onConfirm,label='确认删除'){openDialog(title,`<p class="section-intro">${escape(description)}</p><p class="form-error" role="alert"></p><div class="form-actions"><button class="secondary" data-action="close">取消</button><button class="danger" id="confirm-action">${label}</button></div>`);$('#confirm-action').onclick=async()=>{if(savePending)return;savePending=true;$('#confirm-action').disabled=true;try{await onConfirm();modal.close();}catch(e){modal.querySelector('.form-error').textContent=e.message;}finally{savePending=false;if($('#confirm-action'))$('#confirm-action').disabled=false;}};}
async function save(action){if(demo){demoData=applyAction(state,action);state=demoData;}else{state=await mutate(action);channel?.postMessage('changed');}render();}
function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function exportJSON(){if(!demo)state=await readState();const snapshot=structuredClone(state);const content=JSON.stringify(createBackup(snapshot),null,2);openDialog('保存完整备份',`<p class="section-intro">已准备 ${snapshot.transactions.length} 笔流水、${snapshot.accounts.length} 个账户的完整备份。请将文件保存到安全的位置。</p><div class="form-actions"><button class="primary" id="download-backup">保存 JSON 文件</button></div>`);$('#download-backup').onclick=async()=>{download(content,`轻记${demo?'-示例':''}-备份-${localDate()}.json`,'application/json');modal.close();try{await save({type:'exported',expectedState:snapshot});toast('已发起备份下载，请确认文件已保存');}catch(e){toast(e.message);}};}
function installDialog(){
  if(hosted){
    const android=/Android/i.test(navigator.userAgent);
    const step=(n,title,body)=>`<div class="install-step"><span class="step-num">${n}</span><div><strong>${title}</strong><p>${body}</p></div></div>`;
    openDialog('安装轻记',`
      <div class="notice">免费使用，无需注册。账本仅保存在当前设备，请定期导出 JSON 备份。</div>
      ${step(1,android?'用 Chrome 打开链接':'在 iPhone 上用 Safari 打开','微信内请点右上角「…」，选择在浏览器中打开。')}
      ${step(2,'添加到主屏幕',android?'在 Chrome 菜单中选择「安装应用」或「添加到主屏幕」。':'在 Safari 点「分享」→「添加到主屏幕」。如有「作为网页 App 打开」，请保持开启。')}
      ${step(3,'从主屏幕图标开始记账','首次打开请保持联网，看到「离线就绪」后即可断网使用。浏览器和主屏幕 App 的账本可能分开保存。')}
      <p class="helper">${android?'iPhone 用户可在 Safari 的分享菜单中添加到主屏幕。':'安卓用户可从 Chrome 菜单安装应用。'} 分享链接只会发送安装地址。</p>
      <p class="install-url">${escape(appURL)}</p>
      <div class="form-actions"><button class="secondary" type="button" data-action="copy-install">复制链接</button><button class="primary" type="button" data-action="close">知道了</button></div>
      <p class="helper" id="copy-result" role="status"></p>`);
    return;
  }
  openDialog('在 iPhone 上使用',`<div class="notice ${isSecureContext?'':'warning'}">${isSecureContext?'当前为安全连接。':'当前地址不是安全连接，需先完成本地 HTTPS 配置。'}${offlineReady?' 离线资源已就绪。':' 请等待离线资源缓存完成后再断网。'}</div><div class="install-step"><span class="step-num">1</span><div><strong>用 Safari 打开 HTTPS 地址</strong><p>手机和电脑连接同一 Wi-Fi。电脑运行本项目的 HTTPS 服务，并按安装文档为手机信任本地证书。</p></div></div><div class="install-step"><span class="step-num">2</span><div><strong>共享 → 添加到主屏幕</strong><p>如果出现“作为网页 App 打开”，保持开启，再点“添加”。</p></div></div><div class="install-step"><span class="step-num">3</span><div><strong>从主屏幕打开，记一笔试试</strong><p>看到“离线就绪”后可断网使用。真实账本请从主屏幕 App 开始记录，Safari 与主屏幕存储可能不同。</p></div></div><p class="helper">每台设备独立保存，请使用 JSON 备份迁移。电脑关机后，已经缓存的主屏幕 App 仍可记账。新安装、更新需重新连接电脑。</p><div class="form-actions"><button class="primary" data-action="close">知道了</button></div>`);}
async function csvImportDialog(){
  await openCSVImport({modal,openDialog,readSnapshot:async()=>{if(!demo)state=await readState();return structuredClone(state);},commit:async action=>{const before=structuredClone(state);await save(action);if(demo)demoImportRecovery={before,after:structuredClone(state),ids:action.values.map(t=>t.id)};else csvRecoveryAvailable=true;},onImported:async values=>{const date=values.map(t=>t.date).sort().at(-1);month=periodForDate(state,date);calendarMonth=date.slice(0,7);selectedDate=date;detailView='list';filters={query:'',type:'all',account:'all',category:'all',tag:'all'};pageSize=50;render();},download,escape,isDemo:demo});
}
function importDialog(){openDialog('从备份恢复',`<p class="section-intro">请选择轻记导出的 JSON 文件。下一步会显示账本摘要，确认后才会替换。</p><label class="field">备份文件<input id="backup-file" type="file" accept=".json,application/json"></label><p class="form-error" role="alert"></p><p class="helper">JSON 单文件上限 64 MiB。追加 CSV 流水请使用“导入 CSV”；CSV 不包含预算、周期规则和账户初始余额。</p>`);}
document.addEventListener('change',async e=>{
  if(e.target.id==='month'){if(!e.target.validity.valid)return;if(validMonth(e.target.value)){if(route==='transactions'&&detailView==='calendar'){calendarMonth=e.target.value;selectedDate=calendarMonth+'-01';}else month=e.target.value;pageSize=50;render();}return;}
  if(e.target.id==='filter-type'){filters.type=e.target.value;if(filters.category!=='all'&&((filters.category==='transfer'?'transfer':category(filters.category)?.type)!==filters.type)&&filters.type!=='all')filters.category='all';pageSize=50;render();}
  if(e.target.id==='filter-tag'){filters.tag=e.target.value;pageSize=50;render();}
  if(e.target.id==='filter-category'){filters.category=e.target.value;filters.type=filters.category==='all'?'all':filters.category==='transfer'?'transfer':category(filters.category).type;pageSize=50;render();}
  if(e.target.id==='filter-account'){filters.account=e.target.value;pageSize=50;render();}
  if(e.target.id==='backup-file'){
    try{const file=e.target.files[0];if(!file)return;if(file.size>64*1024*1024)throw new Error('JSON 备份不能超过 64 MiB。');const next=parseBackup(await file.text(),state.tagAliases);const total=summary(next,month).assets;const before=structuredClone(state);
      confirmDialog('确认恢复这份账本',`备份包含 ${next.accounts.length} 个账户、${next.transactions.length} 笔流水、${next.budgets.length} 项预算，账户总余额 ${money(total)}。将替换当前账本${demo?'（仅示例数据）':'，并保留替换前快照；当前账本中备份之后新增的流水不会合并'}。`,async()=>{if(demo){state=demoData=next;}else{state=await replaceState(next,before);recoveryAvailable=true;channel?.postMessage('changed');}render();toast('账本已恢复');},'确认替换账本');
    }catch(error){modal.querySelector('.form-error').textContent=error.message;}
  }
});
document.addEventListener('input',e=>{if(e.target.id==='search'){const pos=e.target.selectionStart;filters.query=e.target.value;pageSize=50;render();$('#search').focus();if(pos!==null)$('#search').setSelectionRange(pos,pos);}});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action,id=b.dataset.id;
  try{
    switch(action){
      case 'close':modal.close();break;
      case 'add':transactionDialog();break;
      case 'edit-transaction':transactionDialog(id);break;
      case 'transaction-type':{const form=$('#transaction-form');const context=modal.context;const draft=Object.fromEntries(new FormData(form));draft.type=b.dataset.type;transactionDialog(form.dataset.id,b.dataset.type,draft);modal.context=context;break;}
      case 'account':accountDialog(id);break;
      case 'budget':budgetDialog(id);break;
      case 'prev-month':case 'next-month':{const activeMonth=route==='transactions'&&detailView==='calendar'?calendarMonth:month;const d=new Date(`${activeMonth}-15T12:00:00`);d.setMonth(d.getMonth()+(action==='prev-month'?-1:1));const next=localDate(d).slice(0,7);if(validMonth(next)&&(!(route==='transactions'&&detailView==='calendar')||next>='1900-01')){if(route==='transactions'&&detailView==='calendar'){calendarMonth=next;selectedDate=next+'-01';}else month=next;pageSize=50;render();}break;}
      case 'delete-transaction':{const context=modal.context;confirmDialog('删除这笔账单？','删除后将重新计算账户余额和月度统计。',async()=>{await save({type:'deleteTransaction',expectedGeneration:context.generation,expected:context.transactions.find(x=>x.id===id)||null,id});toast('账单已删除');});break;}
      case 'delete-account':{const context=modal.context;confirmDialog('删除这个账户？','只有没有关联流水的账户可以删除，且至少保留一个账户。',async()=>{await save({type:'deleteAccount',expectedGeneration:context.generation,expected:context.accounts.find(x=>x.id===id)||null,id});toast('账户已删除');});break;}
      case 'delete-budget':{const context=modal.context;confirmDialog('移除这项预算？','流水将保留，此分类不再显示预算额度。',async()=>{await save({type:'deleteBudget',expectedGeneration:context.generation,expected:context.budgets.find(b=>b.month===month&&b.categoryId===id)||null,categoryId:id,month});toast('预算已移除');});break;}
      case 'account-transactions':filters.account=id;filters.type='all';filters.query='';filters.tag='all';filters.category='all';detailView='list';location.hash='transactions';break;
      case 'more':pageSize+=50;render();break;
      case 'export-json':await exportJSON();break;
      case 'export-csv':case 'export-all-csv':download(toCSV(state,action==='export-csv'?filtered():state.transactions),`轻记${demo?'-示例':''}-流水-${action==='export-csv'?month:localDate()}.csv`,'text/csv;charset=utf-8');toast('已发起 CSV 下载');break;
      case 'import':importDialog();break;
      case 'import-csv':await csvImportDialog();break;
      case 'csv-template':downloadCSVTemplate(download);break;
      case 'undo-csv-import':{if(!demo)state=await readState();const before=structuredClone(state);confirmDialog('撤销最近一次 CSV 导入？','仅移除该批新增的流水。导入后如果已编辑、删除、记入新账或更新备份时间，会拒绝撤销，避免丢失新修改。',async()=>{if(demo){if(!demoImportRecovery||JSON.stringify(state)!==JSON.stringify(demoImportRecovery.after))throw new Error('示例账本已有新修改，不能撤销此批导入。');const next=structuredClone(state);next.transactions=next.transactions.filter(t=>!demoImportRecovery.ids.includes(t.id));next.generation=uid();state=demoData=next;demoImportRecovery=null;}else{state=await undoImport(before);csvRecoveryAvailable=false;channel?.postMessage('changed');}render();toast('已撤销最近一次 CSV 导入');},'确认撤销这批流水');break;}
      case 'undo-restore':{const before=structuredClone(state);confirmDialog('恢复替换前的账本？','这会替换当前账本。导入后的新修改将不保留，建议先导出当前账本。',async()=>{state=await undoRestore(before);recoveryAvailable=false;channel?.postMessage('changed');render();toast('已恢复导入前的账本');},'恢复旧账本');break;}
      case 'demo':demoImportRecovery=null;demo=true;demoData=demoState(month);state=demoData;history.replaceState(null,'',`${location.pathname}?demo=1${location.hash}`);render();toast('已进入独立示例账本');break;
      case 'exit-demo':demoImportRecovery=null;state=await readState();csvRecoveryAvailable=!!(await getImportRecovery());tagMergeRecoveryAvailable=!!(await getTagMergeRecovery());demo=false;demoData=null;history.replaceState(null,'',`${location.pathname}${location.hash}`);render();toast('已回到你的真实账本');break;
      case 'install':installDialog();break;
      case 'copy-install':{
        const result=$('#copy-result');
        try{await navigator.clipboard.writeText(appURL);result.textContent='已复制轻记安装链接。';}
        catch{result.textContent='请长按上方网址，复制安装链接。';}
        break;
      }
      case 'persist':if(navigator.storage?.persist){persisted=await navigator.storage.persist();render();toast(persisted?'持久存储已获批准，仍请定期备份':'浏览器暂未批准，请安装到主屏幕并定期备份');}else toast('当前浏览器不支持此申请，请定期导出备份');break;
      case 'update':lastUpdateCheck=Date.now();await updates.check();break;
      case 'apply-update':if(!modal.open&&!savePending&&updates.status.ready)location.reload();break;
      case 'reload':location.reload();break;
    }
  }catch(error){toast(error.message);}
});
document.addEventListener('submit',async e=>{
  if(!['transaction-form','account-form','budget-form'].includes(e.target.id))return;e.preventDefault();if(savePending)return;
  const form=e.target,data=Object.fromEntries(new FormData(form));const context=modal.context;const submit=form.querySelector('[type=submit]');savePending=true;submit.disabled=true;form.querySelector('.form-error').textContent='';
  try{
    if(form.id==='transaction-form'){const old=state.transactions.find(t=>t.id===form.dataset.id);await save({type:'saveTransaction',expectedGeneration:context.generation,expected:context.transactions.find(t=>t.id===form.dataset.id)||null,edit:!!form.dataset.id,value:{id:form.dataset.id||uid(),type:form.dataset.type,amountCents:parseMoney(data.amount),date:data.date,accountId:data.accountId,toAccountId:data.toAccountId||null,categoryId:data.categoryId||null,note:old?.importSource?(data.note===old.note.replace(/\r\n?/g,'\n')?old.note:data.note):data.note.trim(),tags:normalizeTags(data.tags||'',state.tagAliases),createdAt:old?.createdAt||Date.now()}});month=periodForDate(state,data.date);calendarMonth=data.date.slice(0,7);selectedDate=data.date;render();}
    if(form.id==='account-form')await save({type:'saveAccount',expectedGeneration:context.generation,expected:context.accounts.find(a=>a.id===form.dataset.id)||null,edit:!!form.dataset.id,value:{id:form.dataset.id||uid(),name:data.name.trim(),kind:data.kind,initialCents:parseMoney(data.initial,{signed:true,zero:true})}});
    if(form.id==='budget-form')await save({type:'saveBudget',expectedGeneration:context.generation,expected:context.budgets.find(b=>b.month===month&&b.categoryId===data.categoryId)||null,value:{month,categoryId:data.categoryId,amountCents:parseMoney(data.amount)}});
    modal.close();toast(demo?'已更新示例数据':'已保存到本地账本');
  }catch(error){form.querySelector('.form-error').textContent=error.message;}
  finally{savePending=false;submit.disabled=false;}
});
modal.addEventListener('click',e=>{if(modal.dataset.csvCommitting==='true')return;if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
window.addEventListener('hashchange',setRoute);
document.addEventListener('visibilitychange',checkUpdatesOnReturn);
window.addEventListener('online',checkUpdatesOnReturn);
window.addEventListener('online',()=>{if(!modal.open)render();});window.addEventListener('offline',()=>{if(!modal.open)render();});
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'&&!demo&&!storageError){try{state=await readState();recoveryAvailable=!!(await getRecovery());csvRecoveryAvailable=!!(await getImportRecovery());tagMergeRecoveryAvailable=!!(await getTagMergeRecovery());if(!modal.open)render();}catch(e){toast(e.message);}}});
async function init(){
  try{state=demo?(demoData=demoState()):await readState();recoveryAvailable=!!(await getRecovery());csvRecoveryAvailable=!!(await getImportRecovery());tagMergeRecoveryAvailable=!!(await getTagMergeRecovery());persisted=await navigator.storage?.persisted?.()||false;month=periodForDate(state);reportKeys.month=month;reportSelection.key=month;setRoute();}
  catch(e){storageError=true;app.innerHTML=`<main style="margin:0;max-width:700px"><section class="panel"><h1>账本暂时无法打开</h1><p class="section-intro spaced">${escape(e.message)}</p><p class="helper">没有重置或覆盖已有数据。请勿清除浏览器数据，先检查存储权限和剩余空间。</p><button class="primary spaced" data-action="reload">重试</button></section></main>`;return;}
  lastUpdateCheck=Date.now();void updates.start().then(()=>{if(!modal.open)render();});
  const context=document.modelContext;if(context?.registerTool){try{await context.registerTool({name:'qingji_open_transaction_form',title:'打开轻记记账窗口',description:'打开记账表单，由用户填写并保存；此操作不创建流水。',inputSchema:{type:'object',properties:{type:{type:'string',enum:['income','expense','transfer']}},required:['type'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){if(!input||!['income','expense','transfer'].includes(input.type)||Object.keys(input).some(k=>k!=='type'))throw new Error('记账类型无效');transactionDialog(undefined,input.type);return {opened:true,type:input.type};}});}catch{console.info('当前浏览器未启用记账辅助工具。');}}
}
// Feature views and handlers are declared below; init runs at the end.
function periodCaption(){const p=periodRange(state,month);const last=new Date(p.end+'T12:00:00Z');last.setUTCDate(last.getUTCDate()-1);return `${p.start} 至 ${last.toISOString().slice(0,10)} · 每月 ${state.settings.cycleStartDay} 日开始` ;}
function allTags(){return [...new Set(state.transactions.flatMap(t=>t.tags||[]))].sort((a,b)=>a.localeCompare(b));}
function noteSuggestions(type){return [...new Set([...state.transactions].sort((a,b)=>b.createdAt-a.createdAt).filter(t=>t.type===type&&t.note).map(t=>t.note))].slice(0,12);}
function detailModeToggle(){return `<div class="view-switch" role="group" aria-label="明细视图"><button data-action="detail-view" data-view="list" aria-pressed="${detailView==='list'}">${icon('list')} 流水</button><button data-action="detail-view" data-view="calendar" aria-pressed="${detailView==='calendar'}">${icon('calendar')} 收支日历</button></div>`;}
function calendarMoney(cents){if(uiPrefs.hideAmounts)return '••';const yuan=cents/100;return yuan>=1e8?`${(yuan/1e8).toFixed(1)}亿`:yuan>=1e4?`${(yuan/1e4).toFixed(1)}万`:yuan>=1e3?`${(yuan/1e3).toFixed(1)}千`:yuan>=100?String(Math.round(yuan)):String(Number(yuan.toFixed(2)));}
function calendarView(){
  const days=dailyTotals(state,calendarMonth),offset=(new Date(calendarMonth+'-01T12:00:00').getDay()+6)%7,rows=sorted(state.transactions.filter(t=>t.date===selectedDate)),day=days.find(d=>d.date===selectedDate);
  return `<section class="panel calendar-panel"><div class="calendar-week">${['一','二','三','四','五','六','日'].map(d=>`<span>${d}</span>`).join('')}</div><div class="calendar-grid">${'<span class="calendar-blank"></span>'.repeat(offset)}${days.map(d=>`<button class="calendar-day ${d.date===selectedDate?'selected':''} ${d.date===localDate()?'today':''}" data-action="calendar-day" data-date="${d.date}" aria-pressed="${d.date===selectedDate}" aria-label="${d.date}，收入${money(d.income)}，支出${money(d.expense)}，${d.count}笔"><strong>${Number(d.date.slice(8))}</strong>${d.income?`<small class="positive">+${calendarMoney(d.income)}</small>`:''}${d.expense?`<small class="negative">−${calendarMoney(d.expense)}</small>`:''}${d.count&&!d.income&&!d.expense?'<small>转账</small>':''}</button>`).join('')}</div><p class="helper">绿色为收入，红色为支出；转账不计入收支。格内满百金额显示近似值，点击日期查看精确金额或补记。</p></section><section class="panel spaced"><div class="panel-header"><div><h2>${selectedDate}</h2><p>收入 ${money(day?.income||0)} · 支出 ${money(day?.expense||0)}</p></div><button class="secondary" data-action="add-on-date">${icon('plus')} 补记</button></div>${rows.length?rows.map(row).join(''):empty('这一天还没有记录','可以补记过去的花销，也可以安排一笔未来记录。')}<div class="list-footer"><span>${rows.length} 笔记录</span><button class="text-button" data-action="export-csv">导出所选日 CSV</button></div></section>`;
}
function tagsPanel(){const totals=tagTotals({...state,transactions:filtered()},month);if(!totals.length)return '';return `<section class="panel spaced"><div class="panel-header"><h2>当前筛选 · 标签汇总</h2><small>点标签筛选流水</small></div><div class="tag-summary">${totals.map(t=>`<button data-action="select-tag" data-tag="${escape(t.name)}"><strong>#${escape(t.name)}</strong><small>${t.count} 笔 · 收 ${money(t.income)} · 支 ${money(t.expense)}</small></button>`).join('')}</div><p class="helper">一笔可属于多个标签，因此不同标签的金额不能相加当作总收支。</p></section>`;}
function dueBanner(){const due=dueOccurrences(state);return due.length?`<div class="notice due-notice"><span>${due.length}${due.length===60?'+':''} 笔周期账单到期，等待确认</span><a class="text-button" href="#recurring">查看</a></div>`:'';}
function reminderBanner(){if(!state||demo||!uiPrefs.reminderEnabled||route!=='overview'||state.transactions.some(t=>t.date===localDate()))return '';const now=new Date(),time=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;return time>=uiPrefs.reminderTime?'<div class="notice due-notice"><span>今天还没有记账，花一分钟记录一下吧。</span><button class="text-button" data-action="add">记一笔</button></div>':'';}
function preferencesPanel(){return `<section class="panel spaced-bottom"><div class="panel-header"><h2>记账习惯</h2><small>为你的日常安排</small></div><div class="preference-grid"><div class="setting-row"><div><h3>月度起始日</h3><p>每月 ${state.settings.cycleStartDay} 日开始；统计、筛选和预算使用同一周期。</p></div><button class="secondary" data-action="cycle-settings">调整</button></div><div class="setting-row"><div><h3>隐藏展示金额</h3><p>总览、明细与报表一键遮挡；编辑和导出仍使用真实金额。不是密码锁。</p></div><button class="secondary" data-action="privacy">${uiPrefs.hideAmounts?'显示金额':'隐藏金额'}</button></div><div class="setting-row"><div><h3>每日记账提醒</h3><p>${uiPrefs.reminderEnabled?`每天 ${uiPrefs.reminderTime} 后，打开总览且未记账时提示。`:'当前关闭，仅在应用打开时显示提示。'}</p></div><button class="secondary" data-action="reminder-settings">设置</button></div><div class="setting-row"><div><h3>周期账单</h3><p>${state.recurring.length} 条规则 · ${dueOccurrences(state).length} 笔待确认。确认前不影响余额。</p></div><a class="secondary" href="#recurring">管理</a></div></div></section>`;}
function monthlyBudgetDialog(){const b=state.monthlyBudgets.find(b=>b.month===month);openDialog('设置本期总预算',`<form id="monthly-budget-form"><p class="section-intro">${periodCaption()}</p><label class="field">总额度（元）<input name="amount" inputmode="decimal" required value="${b?(b.amountCents/100).toFixed(2):''}" placeholder="例如：6000"></label><p class="helper">总预算统计所有支出，分类预算不会重复累加到总额。</p><p class="form-error" role="alert"></p><div class="form-actions">${b?'<button type="button" class="danger" data-action="remove-monthly-budget">移除</button>':'<button type="button" class="secondary" data-action="close">取消</button>'}<button class="primary" type="submit">保存总预算</button></div></form>`);}
function cycleDialog(){openDialog('月度从哪一天开始',`<form id="cycle-form"><label class="field">每月起始日<select name="day">${options(Array.from({length:28},(_,i)=>[String(i+1),`${i+1} 日${i===0?'（自然月）':''}`]),String(state.settings.cycleStartDay))}</select></label><p class="helper">例如选择 25 日，10 月周期为 10 月 25 日至 11 月 24 日。更改后会重算历史月度统计与预算使用情况，流水原日期和金额不变；日历仍按自然月显示。</p><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" class="secondary" data-action="close">取消</button><button class="primary" type="submit">保存起始日</button></div></form>`);}
function reminderDialog(){openDialog('每日记账提醒',`<form id="reminder-form"><label class="check-line"><input name="enabled" type="checkbox" ${uiPrefs.reminderEnabled?'checked':''}>启用应用内提醒</label><label class="field spaced">每天提醒时间<input name="time" type="time" value="${uiPrefs.reminderTime}" required></label><p class="helper">按设备本地时间。在这个时间之后打开总览，如果当天没有记录，会显示提醒。关闭 PWA 后不会准点推送通知。</p><div class="form-error" role="alert"></div><div class="form-actions"><button type="button" class="secondary" data-action="close">取消</button><button class="primary" type="submit">保存提醒</button></div></form>`);}
function recurringView(){
  const due=dueOccurrences(state),frequencies={daily:'每天',weekly:'每周',monthly:'每月'},first=new Set();
  return `<div class="notice">重新打开或回到应用时会检查到期项目。确认入账才会影响余额；关闭应用后不会在后台准点入账。每次最多处理 60 笔。</div><section class="panel"><div class="panel-header"><div><h2>到期待确认 <span class="count-pill">${due.length}${due.length===60?'+':''}</span></h2><p>核对金额后再记入账本</p></div>${due.length?'<button class="secondary" data-action="post-all-recurring">确认这批入账</button>':''}</div><div class="due-list">${due.length?due.map(item=>{const enabled=!first.has(item.ruleId);first.add(item.ruleId);return `<div class="due-row"><span class="category-icon">${icon(category(item.rule.categoryId)?.icon)}</span><div class="due-copy"><strong>${escape(item.rule.name)}</strong><small>${item.date} · ${escape(account(item.rule.accountId)?.name)}</small><span class="${item.rule.type==='income'?'positive':''}">${item.rule.type==='income'?'+':'−'}${money(item.rule.amountCents)}</span></div><div class="due-actions"><button class="text-button" data-action="post-one-recurring" data-id="${item.ruleId}" data-date="${item.date}" ${enabled?'':'disabled'}>入账</button><button class="text-button muted" data-action="skip-recurring" data-id="${item.ruleId}" data-date="${item.date}" ${enabled?'':'disabled'}>跳过</button></div></div>`;}).join(''):empty('没有待处理账单','添加房租、工资或订阅规则，到期后会出现在这里。')}</div></section><div class="panel-header spaced"><h2>我的周期规则</h2><small>暂停或删除不影响已入账记录</small></div><div class="recurring-grid">${state.recurring.map(r=>`<section class="panel"><div class="panel-header"><h3>${escape(r.name)}</h3><span class="rule-status ${r.active?'':'paused'}">${r.active?'启用中':'已暂停'}</span></div><p class="stat-value">${r.type==='income'?'+':'−'}${money(r.amountCents)}</p><p class="helper">${frequencies[r.frequency]}${r.frequency==='monthly'?` ${r.anchorDay} 日（短月取月末）`:''} · ${escape(account(r.accountId)?.name)}<br>下次日期：${r.nextDate}</p><button class="text-button spaced" data-action="edit-recurring" data-id="${r.id}">编辑 / 暂停</button></section>`).join('')}</div>`;
}
function recurringDialog(id){const r=state.recurring.find(r=>r.id===id),type=r?.type||'expense';openDialog(r?'编辑周期规则':'新建周期规则',`<form id="recurring-form" data-id="${id||''}"><div class="form-grid"><label class="field full">规则名称<input name="name" maxlength="40" value="${escape(r?.name||'')}" placeholder="例如：房租、工资、视频会员" required></label><label class="field">类型<select name="type" id="recurring-type">${options([['expense','支出'],['income','收入']],type)}</select></label><label class="field">金额（元）<input name="amount" inputmode="decimal" value="${r?(r.amountCents/100).toFixed(2):''}" required></label><label class="field">账户<select name="accountId">${options(state.accounts.map(a=>[a.id,a.name]),r?.accountId)}</select></label><label class="field">分类<select name="categoryId" id="recurring-category">${options(CATEGORIES.filter(c=>c.type===type).map(c=>[c.id,c.name]),r?.categoryId)}</select></label><label class="field">重复频率<select name="frequency">${options([['monthly','每月'],['weekly','每周'],['daily','每天']],r?.frequency||'monthly')}</select></label><label class="field">首次 / 下次日期<input name="nextDate" type="date" value="${r?.nextDate||localDate()}" min="1900-01-01" max="2199-12-31" required></label><label class="field full">每月目标日（仅每月规则使用）<select name="anchorDay">${options(Array.from({length:31},(_,i)=>[String(i+1),`${i+1} 日`]),String(r?.anchorDay||Number(localDate().slice(8))))}</select></label><label class="field full">备注（选填）<input name="note" maxlength="200" value="${escape(r?.note||'')}"></label>${tagField(r?.tags,true)}${tagPickerPanel()}</div><label class="check-line spaced"><input type="checkbox" name="active" ${r?.active===false?'':'checked'}>启用此规则</label><p class="helper">首次日期可以单独选择；之后按频率推进。每月目标为 31 日时，2 月取月末、3 月回到 31 日。不会自动扣款。</p><p class="form-error" role="alert"></p><div class="form-actions">${r?`<button class="danger" type="button" data-action="delete-recurring" data-id="${r.id}">删除规则</button>`:'<button class="secondary" type="button" data-action="close">取消</button>'}<button class="primary" type="submit">保存规则</button></div></form>`);}
function processRecurring(items,skip=false){
  if(!items.length)return;const rules=[...new Map(items.map(i=>[i.ruleId,state.recurring.find(r=>r.id===i.ruleId)])).values()],generation=state.generation;
  const income=items.filter(i=>state.recurring.find(r=>r.id===i.ruleId)?.type==='income').reduce((n,i)=>n+state.recurring.find(r=>r.id===i.ruleId).amountCents,0),expense=items.filter(i=>state.recurring.find(r=>r.id===i.ruleId)?.type==='expense').reduce((n,i)=>n+state.recurring.find(r=>r.id===i.ruleId).amountCents,0);
  confirmDialog(skip?'跳过这一期？':'确认周期账单入账',skip?'本期不会生成流水，下次日期会继续向后推进。':`${items.length} 笔：收入 ${money(income)}，支出 ${money(expense)}。将按每笔的到期日期记入账本。`,async()=>{await save({type:skip?'skipOccurrence':'postRecurring',items:items.map(i=>({ruleId:i.ruleId,date:i.date})),today:localDate(),expectedRules:rules,expectedGeneration:generation});toast(skip?'已跳过本期':'周期账单已入账');},skip?'确认跳过':'确认入账');
}
document.addEventListener('change',e=>{if(e.target.id==='recurring-type'){$('#recurring-category').innerHTML=options(CATEGORIES.filter(c=>c.type===e.target.value).map(c=>[c.id,c.name]));refreshTagPicker();}});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;const {action,id}=b.dataset;
  try{switch(action){
    case 'privacy':uiPrefs.hideAmounts=!uiPrefs.hideAmounts;savePrefs();render();break;
    case 'detail-view':detailView=b.dataset.view;render();break;
    case 'calendar-day':selectedDate=b.dataset.date;render();break;
    case 'add-on-date':transactionDialog(undefined,'expense',{date:selectedDate});break;
    case 'select-tag':filters.tag=b.dataset.tag;filters.query='';detailView='list';render();break;
    case 'pick-category':$('#transaction-form [name="categoryId"]').value=id;b.closest('.quick-categories').querySelectorAll('button').forEach(x=>x.classList.toggle('chosen',x===b));refreshTagPicker();break;
    case 'duplicate':{const t=modal.context.transactions.find(t=>t.id===id);if(t)transactionDialog(undefined,t.type,{...t,date:localDate()});break;}
    case 'monthly-budget':monthlyBudgetDialog();break;
    case 'remove-monthly-budget':{const context=modal.context;confirmDialog('移除本期总预算？','分类预算和账单都会保留。',async()=>{await save({type:'deleteMonthlyBudget',month,expectedGeneration:context.generation,expected:context.monthlyBudgets.find(b=>b.month===month)});toast('总预算已移除');});break;}
    case 'copy-budgets':{const previous=shiftMonth(month,-1);if(!state.budgets.some(b=>b.month===previous)&&!state.monthlyBudgets.some(b=>b.month===previous))throw new Error('上期没有可沿用的预算。');await save({type:'copyBudgets',month,expectedGeneration:state.generation});toast('已补齐上期预算，本期已有额度保持不变');break;}
    case 'cycle-settings':cycleDialog();break;
    case 'reminder-settings':reminderDialog();break;
    case 'recurring-new':recurringDialog();break;
    case 'edit-recurring':recurringDialog(id);break;
    case 'delete-recurring':{const context=modal.context;confirmDialog('删除周期规则？','已入账的记录保留，之后不再生成待确认项目。',async()=>{await save({type:'deleteRecurring',id,expectedGeneration:context.generation,expected:context.recurring.find(r=>r.id===id)});toast('规则已删除');});break;}
    case 'post-all-recurring':processRecurring(dueOccurrences(state));break;
    case 'post-one-recurring':processRecurring([{ruleId:id,date:b.dataset.date}]);break;
    case 'skip-recurring':processRecurring([{ruleId:id,date:b.dataset.date}],true);break;
  }}catch(error){toast(error.message);}
});
document.addEventListener('submit',async e=>{
  const form=e.target;if(!['monthly-budget-form','cycle-form','reminder-form','recurring-form'].includes(form.id))return;e.preventDefault();if(savePending)return;
  const data=Object.fromEntries(new FormData(form)),context=modal.context,button=form.querySelector('[type="submit"]');savePending=true;button.disabled=true;
  try{
    if(form.id==='monthly-budget-form')await save({type:'saveMonthlyBudget',value:{month,amountCents:parseMoney(data.amount)},expected:context.monthlyBudgets.find(b=>b.month===month)||null,expectedGeneration:context.generation});
    if(form.id==='cycle-form'){await save({type:'saveSettings',value:{cycleStartDay:Number(data.day)},expected:context.settings,expectedGeneration:context.generation});month=periodForDate(state);render();}
    if(form.id==='reminder-form'){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time))throw new Error('请选择有效时间。');uiPrefs.reminderEnabled=data.enabled==='on';uiPrefs.reminderTime=data.time;savePrefs();render();}
    if(form.id==='recurring-form')await save({type:'saveRecurring',edit:!!form.dataset.id,expected:context.recurring.find(r=>r.id===form.dataset.id)||null,expectedGeneration:context.generation,value:{id:form.dataset.id||uid(),name:data.name.trim(),type:data.type,amountCents:parseMoney(data.amount),accountId:data.accountId,categoryId:data.categoryId,note:data.note.trim(),tags:normalizeTags(data.tags,state.tagAliases),frequency:data.frequency,nextDate:data.nextDate,anchorDay:Number(data.anchorDay),active:data.active==='on'}});
    modal.close();toast('设置已保存');
  }catch(error){form.querySelector('.form-error').textContent=error.message;}finally{savePending=false;button.disabled=false;}
});
let lastReminder='';setInterval(()=>{if(state&&document.visibilityState==='visible'&&!modal.open&&route==='overview'){const banner=reminderBanner();if(banner!==lastReminder){lastReminder=banner;render();}}},60000);
function filteredSummary(rows){const income=rows.filter(t=>t.type==='income').reduce((n,t)=>n+t.amountCents,0),expense=rows.filter(t=>t.type==='expense').reduce((n,t)=>n+t.amountCents,0);return `<section class="summary-filtered"><span>当前筛选 · ${rows.length} 笔</span><span>收入 <strong class="positive">${money(income)}</strong></span><span>支出 <strong>${money(expense)}</strong></span><span>结余 <strong>${money(income-expense)}</strong></span></section>`;}
function categorySummary(rows){const categories=CATEGORIES.map(c=>{const items=rows.filter(t=>t.categoryId===c.id&&t.type===c.type);return {...c,count:items.length,amount:items.reduce((n,t)=>n+t.amountCents,0)};}).filter(c=>c.count).sort((a,b)=>b.amount-a.amount);if(!categories.length)return '';return `<section class="panel spaced"><div class="panel-header"><h2>当前筛选 · 分类汇总</h2><a class="text-button" href="#reports">周/月/年统计</a></div><div class="tag-summary">${categories.map(c=>`<button data-action="select-category-summary" data-id="${c.id}"><strong>${c.type==='income'?'收入':'支出'} · ${c.name}</strong><small>${c.count} 笔 · ${money(c.amount)}</small></button>`).join('')}</div><p class="helper">以上统计与列表筛选一致；转账不计入分类收支。</p></section>`;}
function reportsView(){return renderReports(state,reportSelection,{money,escape,icon,row,hideAmounts:uiPrefs.hideAmounts});}
function changeReport(patch){reportSelection={...reportSelection,...patch,point:null,limit:20};render();}
function currentReportKey(mode){return mode==='week'?localDate():mode==='month'?periodForDate(state):localDate().slice(0,4);}
document.addEventListener('change',e=>{
  try{
    if(e.target.id==='report-period'){if(!e.target.validity.valid||!e.target.value)return;const key=e.target.value;reportRange(state,reportSelection.mode,key);reportKeys[reportSelection.mode]=key;changeReport({key});}
    if(['report-account','report-category','report-tag'].includes(e.target.id))changeReport({[e.target.id.replace('report-','')]:e.target.value});
    if(e.target.id==='report-bucket'){reportSelection.point=e.target.value==='all'?null:e.target.value;reportSelection.limit=20;render();}
  }catch(error){toast(error.message);render();}
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  try{switch(b.dataset.action){
    case 'open-reports':reportKeys.month=month;changeReport({mode:'month',key:month,account:'all',category:'all',tag:'all'});break;
    case 'report-mode':{const mode=b.dataset.mode;changeReport({mode,key:reportKeys[mode]});break;}
    case 'report-prev':case 'report-next':{const range=reportRange(state,reportSelection.mode,reportSelection.key),key=b.dataset.action==='report-prev'?range.previousKey:range.nextKey;if(key!==null){reportKeys[reportSelection.mode]=key;changeReport({key});}break;}
    case 'report-this':{const key=currentReportKey(reportSelection.mode);reportKeys[reportSelection.mode]=key;changeReport({key});break;}
    case 'report-clear-filters':changeReport({account:'all',category:'all',tag:'all'});break;
    case 'report-series':reportSelection.series=b.dataset.series;render();break;
    case 'report-point':reportSelection.point=b.dataset.key;reportSelection.limit=20;render();break;
    case 'report-clear-point':reportSelection.point=null;reportSelection.limit=20;render();break;
    case 'report-more':reportSelection.limit+=20;render();break;
    case 'report-rank-category':changeReport({category:b.dataset.id});break;
    case 'export-report':{const data=reportData(state,reportSelection),selected=data.series.find(s=>s.key===reportSelection.point);download(toCSV(state,selected?.rows||data.rows),`轻记${demo?'-示例':''}-统计-${reportSelection.mode}-${selected?.key||reportSelection.key}.csv`,'text/csv;charset=utf-8');toast('已发起当前统计范围 CSV 下载');break;}
    case 'clear-list-filters':filters={query:'',type:'all',account:'all',category:'all',tag:'all'};pageSize=50;render();break;
    case 'select-category-summary':filters.category=b.dataset.id;filters.type=category(b.dataset.id).type;pageSize=50;render();break;
  }}catch(error){toast(error.message);}
});

function tagField(value,full=false){
  const tags=normalizeTags(value||[],state.tagAliases);
  return `<div class="field ${full?'full':''}"><span>标签（选填）</span><input type="hidden" name="tags" value="${escape(tags.join(' '))}"><button class="tag-picker-trigger" type="button" data-action="toggle-tag-picker" aria-label="选择标签（选填）" aria-expanded="false" aria-controls="tag-picker">${escape(tags.length?tags.map(t=>'#'+t).join(' '):'选择或输入标签')}</button></div>`;
}
function tagPickerPanel(){return `<section id="tag-picker" class="tag-picker full" aria-label="选择标签" hidden><div class="tag-picker-heading"><strong id="tag-picker-title">常用标签</strong><button type="button" class="text-button" data-action="close-tag-picker">收起</button></div><div id="selected-tags" class="tag-chips" aria-label="已选标签"></div><div id="suggested-tags" class="tag-chips" aria-label="当前分类常用标签"></div><label class="field">搜索或新建标签<input id="tag-query" type="text" maxlength="16" autocomplete="off" placeholder="先找已有标签，或输入新名称"></label><p id="tag-alias-hint" class="helper"></p><button type="button" class="secondary" data-action="add-tag">添加标签</button><p class="tag-error" role="alert"></p><p class="helper">按本分类全部历史的使用次数排序，最多选 5 个。没有常用标签时可输入新名称。</p></section>`;}
function tagForm(){return modal.querySelector('#transaction-form,#recurring-form');}
function refreshTagPicker(){
  const form=tagForm(),panel=$('#tag-picker');if(!form||!panel)return;
  const tags=normalizeTags(form.elements.tags.value,state.tagAliases),type=form.dataset.type||form.elements.type?.value;
  const categoryId=form.elements.categoryId?.value||null,query=$('#tag-query').value.trim();
  const title=type==='transfer'?'转账':category(categoryId)?.name||'本分类';
  $('#tag-picker-title').textContent=`${title} · 常用标签`;
  form.querySelector('[data-action="toggle-tag-picker"]').textContent=tags.length?tags.map(t=>'#'+t).join(' '):'选择或输入标签';
  $('#selected-tags').innerHTML=tags.length?tags.map(name=>`<button type="button" data-action="remove-tag" data-tag="${escape(name)}" aria-label="移除标签 ${escape(name)}" class="chosen">#${escape(name)} ×</button>`).join(''):'<span class="helper">尚未选择标签</span>';
  const suggestions=categoryTagSuggestions(state,{type,categoryId,query,limit:12});
  $('#suggested-tags').innerHTML=suggestions.length?suggestions.map(({name,count})=>`<button type="button" data-action="pick-tag" data-tag="${escape(name)}" aria-pressed="${tags.includes(name)}" ${tags.length>=5&&!tags.includes(name)?'disabled':''}>${escape(name)} <small>${count} 笔</small></button>`).join(''):`<p class="helper">${query?'本分类没有匹配的历史标签。':'本分类还没有使用过标签。'}</p>`;
  let canonical='';try{canonical=query?canonicalTag(query,state.tagAliases):'';}catch{}
  $('#tag-alias-hint').textContent=canonical&&canonical!==query?`“${query}”将统一为“${canonical}”。`:'';
  panel.querySelector('[data-action="add-tag"]').disabled=!query||tags.length>=5&&!tags.includes(canonical);
  scheduleTransactionLayout();
}
function setPickedTags(tags){const form=tagForm();form.elements.tags.value=normalizeTags(tags,state.tagAliases).join(' ');$('#tag-picker .tag-error').textContent='';refreshTagPicker();}
function showTagPicker(open){const panel=$('#tag-picker');if(!panel)return;panel.hidden=!open;tagForm().querySelector('[data-action="toggle-tag-picker"]').setAttribute('aria-expanded',String(open));if(open)refreshTagPicker();scheduleTransactionLayout();}
function knownTagNames(){return [...new Set([...state.transactions,...state.recurring].flatMap(t=>t.tags||[]))].sort((a,b)=>a.localeCompare(b,'zh-CN'));}
async function manageTags(){
  if(!demo){state=await readState();tagMergeRecoveryAvailable=!!(await getTagMergeRecovery());}
  const names=knownTagNames(),canUndo=demo?!!demoTagMergeRecovery:tagMergeRecoveryAvailable;
  openDialog('管理标签',`<p class="section-intro">把两个名称统一为一个标签，历史账单、周期规则和后续输入一起使用新名称。</p><p class="helper spaced">已内置：交通 → 交通出行。原始导入分类仅作来源留存，不是第二份标签。</p>${names.length?`<form id="merge-tags-form"><div class="form-grid spaced"><label class="field">要合并的标签<select name="from">${options(names.map(n=>[n,n]),names[0])}</select></label><label class="field">统一后的标签<input name="to" maxlength="16" list="merge-tag-targets" autocomplete="off" placeholder="选择已有名称或填写新名称" required><datalist id="merge-tag-targets">${names.map(n=>`<option value="${escape(n)}"></option>`).join('')}</datalist></label></div><p id="merge-tags-preview" class="notice spaced" role="status">选择合并前后的名称，查看影响范围。</p><p class="form-error" role="alert"></p><div class="form-actions"><button class="secondary" type="button" data-action="close">取消</button><button class="primary" type="submit">合并并统一历史记录</button></div></form>`:'<p class="notice spaced">当前还没有标签。记账时打开“标签”，可添加并在下一次直接选用。</p>'}${state.tagAliases.length?`<details class="spaced"><summary>已保存的合并规则（${state.tagAliases.length} 条）</summary><ul>${state.tagAliases.map(r=>`<li>${escape(r.from)} → ${escape(r.to)}</li>`).join('')}</ul></details>`:''}${canUndo?'<div class="spaced"><button class="text-button" data-action="undo-tag-merge">撤销最近一次标签合并</button><p class="helper">合并后未再编辑、记账、导入或导出备份时可撤销，避免覆盖后续记录。</p></div>':''}`);
}
function mergeTagPreview(){
  const form=$('#merge-tags-form');if(!form)return;
  const from=form.elements.from.value,to=form.elements.to.value.trim();
  try{
    if(!to){$('#merge-tags-preview').textContent='选择合并前后的名称，查看影响范围。';return;}
    const target=normalizeTags([to],state.tagAliases)[0];
    const count=modal.context.transactions.filter(t=>t.tags.includes(from)).length,rules=modal.context.recurring.filter(t=>t.tags.includes(from)).length;
    $('#merge-tags-preview').textContent=from===target?'两个名称已是同一个标签，无需合并。':`“${from}” → “${target}”：将统一 ${count} 笔历史账单、${rules} 条周期规则。同一笔已有两个标签时只保留一个；以后输入旧名称也会使用“${target}”。`;
  }catch(e){$('#merge-tags-preview').textContent=e.message;}
}
document.addEventListener('input',e=>{if(e.target.id==='tag-query')refreshTagPicker();if(e.target.closest('#merge-tags-form'))mergeTagPreview();});
document.addEventListener('change',e=>{if(e.target.name==='categoryId'&&tagForm())refreshTagPicker();if(e.target.closest('#merge-tags-form'))mergeTagPreview();});
document.addEventListener('keydown',e=>{if(e.target.id==='tag-query'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#tag-picker [data-action="add-tag"]').click();}});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  try{switch(b.dataset.action){
    case 'toggle-tag-picker':showTagPicker($('#tag-picker').hidden);break;
    case 'close-tag-picker':showTagPicker(false);break;
    case 'pick-tag':{const tags=normalizeTags(tagForm().elements.tags.value,state.tagAliases);setPickedTags(tags.includes(b.dataset.tag)?tags.filter(t=>t!==b.dataset.tag):[...tags,b.dataset.tag]);break;}
    case 'remove-tag':setPickedTags(normalizeTags(tagForm().elements.tags.value,state.tagAliases).filter(t=>t!==b.dataset.tag));break;
    case 'add-tag':{const value=$('#tag-query').value.trim();if(!value)break;setPickedTags([...normalizeTags(tagForm().elements.tags.value,state.tagAliases),value]);$('#tag-query').value='';refreshTagPicker();break;}
    case 'manage-tags':await manageTags();break;
    case 'undo-tag-merge':{const before=structuredClone(state);confirmDialog('撤销最近一次标签合并？','恢复合并前的标签与规则；如账本已有后续修改，会保留修改并拒绝撤销。',async()=>{if(demo){if(!demoTagMergeRecovery||JSON.stringify(state)!==JSON.stringify(demoTagMergeRecovery.after))throw new Error('合并后账本已有变化，不能撤销。');state=demoData={...structuredClone(demoTagMergeRecovery.data),generation:uid()};demoTagMergeRecovery=null;}else{state=await undoTagMerge(before);tagMergeRecoveryAvailable=false;channel?.postMessage('changed');}render();toast('已撤销标签合并');},'撤销合并');break;}
  }}catch(error){const target=$('#tag-picker:not([hidden]) .tag-error');if(target)target.textContent=error.message;else toast(error.message);}
});
document.addEventListener('submit',async e=>{
  if(e.target.id!=='merge-tags-form')return;e.preventDefault();if(savePending)return;
  const form=e.target,context=modal.context,before=structuredClone(state);savePending=true;form.querySelector('[type="submit"]').disabled=true;
  try{
    const action={type:'mergeTags',from:form.elements.from.value,to:form.elements.to.value.trim(),expectedGeneration:context.generation,expectedTransactions:context.transactions,expectedRecurring:context.recurring,expectedTagAliases:context.tagAliases};
    await save(action);if(state.generation!==before.generation){if(demo)demoTagMergeRecovery={data:before,after:structuredClone(state)};else tagMergeRecoveryAvailable=true;}
    modal.close();toast(state.generation===before.generation?'这两个名称已统一，无需再次合并':'标签已合并，历史记录和后续输入已统一');
  }catch(error){form.querySelector('.form-error').textContent=error.message;}finally{savePending=false;form.querySelector('[type="submit"]').disabled=false;}
});

init();
