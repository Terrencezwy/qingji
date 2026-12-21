import {CATEGORIES, money} from './core.js';
import {parseCSV, guessColumns, prepareImport} from './csv.js';

const fieldNames={date:'日期 / 时间',time:'单独的时间（选填）',type:'收支类型',amount:'金额',income:'收入金额（分列时）',expense:'支出金额（分列时）',category:'原分类',account:'原账户',toAccount:'转入账户（转账时）',note:'备注',tags:'标签',sourceId:'来源交易单号（选填）',currency:'币种（选填）',status:'交易状态（选填）'};
const labels={ready:'可导入',possible:'疑似重复',duplicate:'重复，跳过',error:'需处理'};
const maxBytes=20*1024*1024;
const option=(value,label,chosen,escape)=>`<option value="${escape(value)}" ${String(value)===String(chosen)?'selected':''}>${escape(label)}</option>`;

export function downloadCSVTemplate(download){
  // A plain import template is intentionally separate from the identified Qingji export format.
  download('\uFEFF日期,收支类型,类别,账户,金额,备注\r\n2026-09-01,支出,餐饮,,28.50,示例午餐（使用前请替换或删除）\r\n2026-09-02,收入,工资,,8000.00,示例工资（使用前请替换或删除）\r\n','轻记-CSV导入模板.csv','text/csv;charset=utf-8');
}

export async function openCSVImport({modal,openDialog,readSnapshot,commit,onImported,download,escape,isDemo}){
  let snapshot=await readSnapshot(),stage=1,buffer=null,fileName='',table=null,columns={},preview=null;
  let source='shark',encoding='auto',delimiter='auto',headerRow='auto',defaultAccountId=snapshot.accounts[0].id;
  let categoryMap=Object.create(null),accountMap=Object.create(null),selected=new Set(),page=0,statusFilter='all',busy=false,revision=0;
  const opt=(value,label,chosen)=>option(value,label,chosen,escape);
  const busyError=message=>{const el=modal.querySelector('.csv-error');if(el)el.textContent=message;};
  const frame=body=>{
    openDialog('导入 CSV 账单',`<div class="csv-wizard"><ol class="csv-steps" aria-label="导入步骤">${['选择文件','核对列','预览与确认'].map((label,i)=>`<li ${stage===i+1?'aria-current="step"':''}><span>${i+1}</span>${label}</li>`).join('')}</ol>${body}</div>`);
    modal.classList.add('csv-dialog');
  };
  modal.addEventListener('close',()=>{revision++;modal.classList.remove('csv-dialog');},{once:true});
  const button=(id,label,kind='secondary')=>`<button type="button" class="${kind}" id="${id}">${label}</button>`;
  const errorBox='<p class="form-error csv-error" role="alert"></p>';
  const freezeControls=()=>{const controls=[...modal.querySelectorAll('button,input,select')].map(el=>[el,el.disabled]);for(const [el] of controls)el.disabled=true;return ()=>{for(const [el,disabled] of controls)el.disabled=disabled;};};

  function chooseFile(){
    stage=1;
    frame(`<p class="section-intro">迁入鲨鱼记账等软件的历史流水。文件只在本机处理，确认后追加到账本。</p>${isDemo?'<div class="notice warning spaced">当前为示例账本，导入结果不会保存到你的真实账本。</div>':''}<div class="csv-instructions"><strong>鲨鱼导出的是 Excel 文件？</strong><p>先用 Excel 或 Numbers 打开，选账单明细表并导出为 CSV（推荐 UTF-8），保留日期、收支类型、类别、金额及备注。请勿只改扩展名。</p></div><label class="field spaced">CSV 文件<input id="csv-file" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/tab-separated-values"></label><div class="form-grid spaced"><label class="field">来源<select id="csv-source">${opt('shark','鲨鱼记账（CSV / Excel 另存 CSV）',source)}${opt('csv','其他 CSV / 通用模板',source)}${opt('qingji','轻记导出的 CSV',source)}</select></label><label class="field">没有账户列时存入<select id="csv-default-account">${snapshot.accounts.map(a=>opt(a.id,a.name,defaultAccountId)).join('')}</select></label></div><details class="csv-advanced"><summary>编码、分隔符与表头设置</summary><div class="form-grid spaced"><label class="field">文字编码<select id="csv-encoding">${[['auto','自动（UTF-8 / UTF-16 / GB18030）'],['utf-8','UTF-8'],['gb18030','GBK / GB18030'],['utf-16le','UTF-16 LE'],['utf-16be','UTF-16 BE']].map(([v,l])=>opt(v,l,encoding)).join('')}</select></label><label class="field">列分隔符<select id="csv-delimiter">${[['auto','自动识别'],[',','逗号'],['\t','制表符'],[';','分号']].map(([v,l])=>opt(v,l,delimiter)).join('')}</select></label><label class="field">表头所在行（留空自动）<input id="csv-header-row" type="number" min="1" max="50" inputmode="numeric" value="${headerRow==='auto'?'':headerRow}" placeholder="例如 3"></label></div></details><p class="helper spaced">文件上限 20 MiB，账本最多 10,000 笔。账户和分类会在预览中对应到轻记现有项目；原始名称会保留。导入不会设置账户初始余额。</p>${errorBox}<div class="form-actions">${button('csv-template','下载通用模板')}${button('csv-read','读取并核对列','primary')}</div>`);
    $('#csv-template').onclick=()=>downloadCSVTemplate(download);
    $('#csv-read').onclick=async()=>{
      if(busy)return;
      const file=$('#csv-file').files[0];
      if(!file&&!buffer){busyError('请先选择 CSV 文件。');return;}
      const token=revision;busy=true;const restoreControls=freezeControls();busyError('');
      try{
        source=$('#csv-source').value;defaultAccountId=$('#csv-default-account').value;
        encoding=$('#csv-encoding').value;delimiter=$('#csv-delimiter').value;headerRow=$('#csv-header-row').value?Number($('#csv-header-row').value):'auto';
        if(file){
          if(file.size>maxBytes)throw new Error('CSV 文件不能超过 20 MiB，请在表格软件中按年份拆分。');
          if(/\.xlsx?$/i.test(file.name))throw new Error('这是 Excel 文件。请先用 Excel 或 Numbers 导出为 CSV，再选择转换后的文件。');
          buffer=await file.arrayBuffer();fileName=file.name;
        }
        const bytes=new Uint8Array(buffer);
        if((bytes[0]===0x50&&bytes[1]===0x4b)||(bytes[0]===0xd0&&bytes[1]===0xcf))throw new Error('文件内容仍是 Excel 格式，不能通过改后缀变成 CSV。请在表格软件中导出为 CSV。');
        let text;
        if(encoding==='auto'){
          if(bytes[0]===0xff&&bytes[1]===0xfe)text=new TextDecoder('utf-16le',{fatal:true}).decode(bytes);
          else if(bytes[0]===0xfe&&bytes[1]===0xff)text=new TextDecoder('utf-16be',{fatal:true}).decode(bytes);
          else{try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('gb18030',{fatal:true}).decode(bytes);}}
        }else text=new TextDecoder(encoding,{fatal:true}).decode(bytes);
        if(text.includes('\u0000'))throw new Error('文件含无法识别的字符，请检查文字编码，或重新导出为 UTF-8 CSV。');
        table=parseCSV(text,{delimiter,headerRow});columns=guessColumns(table.headers);
        if(table.headers.includes('CSV格式版本'))source='qingji';
        if(source!=='qingji')for(const field of ['id','formatVersion','importSource','importKey','originalCategory','originalAccount','originalDate'])columns[field]=-1;
        categoryMap=Object.create(null);accountMap=Object.create(null);
        if(token===revision&&modal.open)mapColumns();
      }catch(error){if(token===revision)busyError(error.message||'文件无法读取，请检查 CSV 编码。');}
      finally{busy=false;restoreControls();}
    };
  }
  function $(selector){return modal.querySelector(selector);}
  function fileCaption(){return `<p class="csv-file-caption">${escape(fileName)} · 表头第 ${table.headerLine} 行 · ${table.rows.length} 条记录</p>`;}
  function mapColumns(){
    stage=2;
    const first=table.rows[0]?.cells||[];
    frame(`${fileCaption()}<p class="section-intro">核对每一列的含义。收支可使用“类型＋金额”，也可使用独立的收入、支出金额列。没有识别到的列可以手动选择。</p><div class="csv-column-grid">${Object.entries(fieldNames).map(([key,label])=>`<label class="field">${label}<select data-csv-column="${key}">${opt(-1,'未提供',columns[key]??-1)}${table.headers.map((name,index)=>opt(index,`${index+1}. ${name||'（空表头）'}${first[index]?' · '+first[index].slice(0,22):''}`,columns[key]??-1)).join('')}</select></label>`).join('')}</div><details class="csv-advanced"><summary>查看文件原始前 3 行</summary><div class="csv-raw">${table.rows.slice(0,3).map(r=>`<p><strong>第 ${r.lineNumber} 行</strong> ${escape(r.cells.join(' ｜ '))}</p>`).join('')}</div></details><p class="helper spaced">不要把序号映射为交易单号。日期需使用完整年月日；退款、负数金额与无法确定的类型会要求处理，不会自动取绝对值。</p>${errorBox}<div class="form-actions">${button('csv-back-file','重新选文件')}${button('csv-preview','生成导入预览','primary')}</div>`);
    $('#csv-back-file').onclick=()=>{buffer=null;chooseFile();};
    $('#csv-preview').onclick=async()=>{
      if(busy)return;
      for(const el of modal.querySelectorAll('[data-csv-column]'))columns[el.dataset.csvColumn]=Number(el.value);
      busy=true;const restoreControls=freezeControls();busyError('正在检查日期、金额与重复记录…');
      const token=revision;
      try{
        snapshot=await readSnapshot();
        let result=await buildPreview();
        for(const c of result.categoryCandidates||[])if(c.suggestedId&&!Object.hasOwn(categoryMap,c.key))categoryMap[c.key]=c.suggestedId;
        result=await buildPreview();
        if(token!==revision||!modal.open)return;
        preview=result;selected=new Set(result.rows.filter(r=>r.status==='ready').map(r=>r.index));page=0;statusFilter='all';showPreview();
      }catch(error){if(token===revision)busyError(error.message);}
      finally{busy=false;restoreControls();}
    };
  }
  function buildPreview(){return prepareImport(snapshot,table,{columns,source,defaultAccountId,categoryMap,accountMap,fileName});}
  function selectedRows(){return preview.rows.filter(r=>selected.has(r.index)&&['ready','possible'].includes(r.status));}
  function chosenTotals(){const rows=selectedRows();return {count:rows.length,income:rows.filter(r=>r.transaction.type==='income').reduce((n,r)=>n+r.transaction.amountCents,0),expense:rows.filter(r=>r.transaction.type==='expense').reduce((n,r)=>n+r.transaction.amountCents,0),transfer:rows.filter(r=>r.transaction.type==='transfer').reduce((n,r)=>n+r.transaction.amountCents,0)};}
  function showPreview(){
    stage=3;
    const counts=Object.fromEntries(Object.keys(labels).map(s=>[s,preview.rows.filter(r=>r.status===s).length]));
    frame(`${fileCaption()}<div class="csv-status-counts">${Object.entries(labels).map(([key,label])=>`<span class="csv-status ${key}">${label} <strong>${counts[key]}</strong></span>`).join('')}</div><details class="csv-mappings" ${counts.error?'open':''}><summary>核对分类与账户对应（建议可修改）</summary><p class="helper spaced">沿用轻记现有分类；原始分类、账户及日期会随流水保留。需要新的账户时，先退出导入，在“账户”中添加，再重新导入。</p><div class="csv-mapping-grid">${(preview.categoryCandidates||[]).map((c,i)=>`<label class="field">${c.type==='income'?'收入':'支出'} · ${escape(c.label||'（原分类为空）')}<select data-csv-category="${i}">${opt('','请选择对应分类',categoryMap[c.key]||'')}${CATEGORIES.filter(x=>x.type===c.type).map(x=>opt(x.id,x.name,categoryMap[c.key]||c.suggestedId||'')).join('')}</select></label>`).join('')}${(preview.accountCandidates||[]).map((c,i)=>`<label class="field">原账户 · ${escape(c.label)}<select data-csv-account="${i}">${opt('','请选择对应账户',accountMap[c.label]||snapshot.accounts.find(a=>a.name===c.label)?.id||'')}${snapshot.accounts.map(a=>opt(a.id,a.name,accountMap[c.label]||snapshot.accounts.find(x=>x.name===c.label)?.id||'')).join('')}</select></label>`).join('')}</div><div class="form-actions">${button('csv-remap','应用对应并重新预览')}</div></details><div class="csv-preview-tools"><label class="field">显示记录<select id="csv-status-filter">${opt('all','全部记录',statusFilter)}${Object.entries(labels).map(([v,l])=>opt(v,l,statusFilter)).join('')}</select></label>${button('csv-select-ready','选择全部可导入')}${button('csv-select-none','取消全部选择')}${button('csv-export-errors','导出问题清单')}</div><p class="helper">确定重复的记录会跳过；疑似重复默认不选，你可逐笔核对后勾选。同日同金额不一定是重复。</p><div id="csv-preview-list"></div><div id="csv-selected-summary" class="csv-selected-summary" aria-live="polite"></div><p class="helper">历史流水会影响所选账户余额。账户初始余额应是这些历史流水开始之前的余额，不是今天的余额。</p><label class="check-line spaced"><input type="checkbox" id="csv-ack">已核对选中记录的金额、分类与账户，确认追加</label>${errorBox}<div class="form-actions">${button('csv-back-columns','返回修改列')}${button('csv-commit','确认导入','primary')}</div>`);
    $('#csv-back-columns').onclick=mapColumns;
    $('#csv-remap').onclick=async()=>{
      if(busy)return;
      for(const el of modal.querySelectorAll('[data-csv-category]'))categoryMap[preview.categoryCandidates[Number(el.dataset.csvCategory)].key]=el.value;
      for(const el of modal.querySelectorAll('[data-csv-account]'))accountMap[preview.accountCandidates[Number(el.dataset.csvAccount)].label]=el.value;
      busy=true;const restoreControls=freezeControls();busyError('正在重新检查…');const token=revision;
      try{snapshot=await readSnapshot();const result=await buildPreview();if(token!==revision||!modal.open)return;preview=result;selected=new Set(preview.rows.filter(r=>r.status==='ready').map(r=>r.index));page=0;showPreview();}
      catch(error){if(token===revision)busyError(error.message);}
      finally{busy=false;restoreControls();}
    };
    for(const el of modal.querySelectorAll('[data-csv-category],[data-csv-account]'))el.onchange=()=>{
      $('#csv-ack').checked=false;$('#csv-ack').disabled=true;$('#csv-commit').disabled=true;
      busyError('对应关系已改变，请先点击“应用对应并重新预览”。');
    };
    $('#csv-status-filter').onchange=e=>{statusFilter=e.target.value;page=0;renderRows();};
    $('#csv-select-ready').onclick=()=>{selected=new Set(preview.rows.filter(r=>r.status==='ready').map(r=>r.index));$('#csv-ack').checked=false;renderRows();updateTotals();};
    $('#csv-select-none').onclick=()=>{selected.clear();$('#csv-ack').checked=false;renderRows();updateTotals();};
    $('#csv-export-errors').onclick=()=>{
      const rows=[['原文件行号','状态','说明',...table.headers],...preview.rows.filter(r=>r.status!=='ready').map(r=>[r.lineNumber,labels[r.status],r.message,...(table.rows[r.index]?.cells||[])])];
      const cell=v=>`"${String(v??'').replace(/^\s*[=+\-@]|^[\t\r\n]/,"'$&").replaceAll('"','""')}"`;
      download('\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'轻记-CSV问题清单.csv','text/csv;charset=utf-8');
    };
    $('#csv-ack').onchange=updateTotals;
    $('#csv-commit').onclick=commitSelected;
    renderRows();updateTotals();
  }
  function renderRows(){
    const visible=preview.rows.filter(r=>statusFilter==='all'||r.status===statusFilter),pages=Math.max(1,Math.ceil(visible.length/40));page=Math.min(page,pages-1);
    $('#csv-preview-list').innerHTML=`<div class="csv-records">${visible.slice(page*40,page*40+40).map(r=>{
      const t=r.transaction,canSelect=['ready','possible'].includes(r.status),raw=table.rows[r.index]?.cells||[];
      const category=CATEGORIES.find(c=>c.id===t?.categoryId)?.name||'账户转账';
      return `<label class="csv-record ${r.status}"><input type="checkbox" data-csv-row="${r.index}" ${selected.has(r.index)?'checked':''} ${canSelect?'':'disabled'} aria-label="选择第 ${r.lineNumber} 行"><span class="csv-record-copy"><span class="csv-record-title"><strong>第 ${r.lineNumber} 行${t?' · '+escape(t.date):''}</strong><span class="csv-status ${r.status}">${labels[r.status]}</span></span>${t?`<span>${t.type==='income'?'收入':t.type==='expense'?'支出':'转账'} <strong>${money(t.amountCents)}</strong> · ${escape(category)}</span><small>${escape(snapshot.accounts.find(a=>a.id===t.accountId)?.name||'')}${t.toAccountId?' → '+escape(snapshot.accounts.find(a=>a.id===t.toAccountId)?.name||''):''}${t.note?' · '+escape(t.note):''}</small>${r.originalCategory?`<small>原分类：${escape(r.originalCategory)}</small>`:''}<small>标签：${t.tags.length?t.tags.map(escape).join('、'):'无'}</small>`:`<small>${escape(raw.join(' ｜ '))}</small>`}${r.message?`<span class="csv-row-message">${escape(r.message)}</span>`:''}</span></label>`;
    }).join('')||'<p class="helper spaced">没有符合条件的记录。</p>'}</div><div class="csv-pagination">${button('csv-prev','上一页')}<span>${page+1} / ${pages} · ${visible.length} 条</span>${button('csv-next','下一页')}</div>`;
    $('#csv-prev').disabled=page===0;$('#csv-next').disabled=page+1>=pages;
    $('#csv-prev').onclick=()=>{page--;renderRows();};$('#csv-next').onclick=()=>{page++;renderRows();};
    for(const el of modal.querySelectorAll('[data-csv-row]'))el.onchange=()=>{const index=Number(el.dataset.csvRow);if(el.checked)selected.add(index);else selected.delete(index);$('#csv-ack').checked=false;updateTotals();};
  }
  function updateTotals(){
    const t=chosenTotals(),remaining=preview.rows.length-t.count;
    $('#csv-selected-summary').innerHTML=`<strong>选中 ${t.count} 笔</strong><span>收入 ${money(t.income)}</span><span>支出 ${money(t.expense)}</span><span>转账 ${money(t.transfer)}</span><small>其余 ${remaining} 条不会导入；预算、账户初始余额和现有流水不被替换。</small>`;
    $('#csv-commit').textContent=`确认导入 ${t.count} 笔`;
    $('#csv-commit').disabled=busy||!t.count||!$('#csv-ack').checked||$('#csv-ack').disabled;
  }
  async function commitSelected(){
    if(busy||!$('#csv-ack').checked||$('#csv-ack').disabled)return;
    const values=selectedRows().map(r=>r.transaction);if(!values.length)return;
    const totals=chosenTotals();busy=true;updateTotals();busyError('');modal.dataset.csvCommitting='true';
    // Keep the confirmation visible while the atomic local write completes.
    const closeButtons=modal.querySelectorAll('button');for(const b of closeButtons)b.disabled=true;
    const preventCancel=e=>e.preventDefault();modal.addEventListener('cancel',preventCancel);
    try{
      await commit({type:'importTransactions',values,expectedGeneration:snapshot.generation,expectedTransactions:snapshot.transactions,expectedAccounts:snapshot.accounts});
      await onImported(values);
      frame(`<div class="csv-success"><span>✓</span><h3>${isDemo?'示例中已导入':'已导入'} ${values.length} 笔流水</h3><p>收入 ${money(totals.income)} · 支出 ${money(totals.expense)}</p><p class="helper">原始分类、账户及日期已保留。${isDemo?'示例结果在刷新后重置。':'数据保存在当前设备，可导出 JSON 完整备份。'}</p></div><div class="form-actions"><button class="secondary" type="button" data-action="undo-csv-import">撤销这次导入</button>${button('csv-done','查看导入月份','primary')}</div>`);
      $('#csv-done').onclick=()=>{modal.close();location.hash='transactions';};
    }catch(error){busy=false;showPreview();busyError(error.message+' 请返回修改列或重新应用对应，核对最新预览后再提交。');}
    finally{busy=false;delete modal.dataset.csvCommitting;modal.removeEventListener('cancel',preventCancel);}
  }
  chooseFile();
}
