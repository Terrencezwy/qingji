import {CATEGORIES, MAX_CENTS, normalizeTags, parseMoney, uid, validDate} from './core.js';

export const MAX_CSV_BYTES = 20 * 1024 * 1024;
export const MAX_CSV_ROWS = 10000;
const MAX_COLUMNS = 64;
const MAX_CELL_LENGTH = 16384;
const FORMAT = 'qingji-csv-1';
const SOURCES = ['shark', 'csv', 'qingji'];
const validId = value => /^[A-Za-z0-9_-]{1,80}$/.test(value);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const normalizedHeader = value => String(value).trim().toLowerCase().replace(/[\s_（）()【】\[\]]/g, '');
const aliases = {
  date: ['日期','记账日期','交易日期','账单日期','发生日期','交易时间','记账时间','date','datetime','transactiondate'],
  time: ['时间','time'],
  type: ['类型','收支','收支类型','交易类型','账目类型','收入支出','收/支','type'],
  category: ['分类','类别','账目分类','一级分类','分类名称','category'],
  amount: ['金额','金额元','交易金额','交易金额元','金额人民币','amount'],
  income: ['收入','收入金额','收入元','收入金额元','income','inflow'],
  expense: ['支出','支出金额','支出元','支出金额元','expense','outflow'],
  account: ['账户','帐户','账户名称','支付账户','付款账户','转出账户','account'],
  toAccount: ['转入账户','收款账户','目标账户','toaccount'],
  note: ['备注','说明','描述','摘要','note','notes','description'],
  tags: ['标签','标记','tags'],
  sourceId: ['来源记录ID','来源ID','交易单号','订单号','交易订单号','账单ID','sourceid','transactionid'],
  currency: ['币种','货币','货币类型','currency'],
  status: ['交易状态','订单状态','支付状态','状态','status'],
  id: ['轻记流水ID','流水ID','id'],
  formatVersion: ['CSV格式版本','csvversion'],
  importSource: ['导入来源','importsource'],
  importKey: ['导入键','importkey'],
  originalCategory: ['原始分类','原分类','originalcategory'],
  originalAccount: ['原始账户','原账户','originalaccount'],
  originalDate: ['原始日期','原日期','originaldate']
};

export function guessColumns(headers) {
  const names = headers.map(normalizedHeader);
  const columns = Object.fromEntries(Object.entries(aliases).map(([key, list]) => {
    const accepted = list.map(normalizedHeader), matches = names.flatMap((name,index) => accepted.includes(name) ? [index] : []);
    return [key,matches.length === 1 ? matches[0] : -1];
  }));
  // “时间”有时包含整个日期，有时是“日期”旁的独立时间列。
  if (columns.date < 0 && columns.time >= 0) { columns.date = columns.time; columns.time = -1; }
  return columns;
}

function tokenize(text, delimiter) {
  const records = [];
  let cells = [], value = '', quoted = false, closed = false, line = 1, startLine = 1;
  const pushCell = () => {
    if (value.length > MAX_CELL_LENGTH) throw new Error(`第 ${startLine} 行字段过长。`);
    cells.push(value); value = ''; closed = false;
    if (cells.length > MAX_COLUMNS) throw new Error(`第 ${startLine} 行超过 ${MAX_COLUMNS} 列。`);
  };
  const pushRow = () => {
    pushCell();
    records.push({lineNumber:startLine, cells}); cells = [];
    if (records.length > MAX_CSV_ROWS + 50) throw new Error('CSV 超过 10,000 条数据及 50 行表头/摘要限制。');
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === '\r' || ch === '\n') {
        value += ch;
        if (ch === '\r' && text[i + 1] === '\n') { value += '\n'; i++; }
        line++;
      } else value += ch;
    } else if (ch === delimiter) {
      pushCell();
    } else if (ch === '\r' || ch === '\n') {
      pushRow();
      if (ch === '\r' && text[i + 1] === '\n') i++;
      line++; startLine = line;
    } else if (ch === '"') {
      if (value !== '' || closed) throw new Error(`第 ${line} 行引号位置无效；引号字段应以双引号开头。`);
      quoted = true;
    } else {
      if (closed) throw new Error(`第 ${line} 行闭合引号后存在多余字符。`);
      value += ch;
    }
    if (value.length > MAX_CELL_LENGTH) throw new Error(`第 ${startLine} 行字段过长。`);
  }
  if (quoted) throw new Error(`第 ${startLine} 行引号未闭合。`);
  if (value !== '' || cells.length || closed) pushRow();
  return records;
}

function headerScore(cells) {
  const c = guessColumns(cells);
  if (c.date < 0 || (c.amount < 0 && c.income < 0 && c.expense < 0)) return -1;
  return Object.values(c).filter(index => index >= 0).length + (c.type >= 0 ? 3 : 0);
}

/** headerRow is a 1-based physical line number; auto scans physical lines 1–50. */
export function parseCSV(text, {delimiter='auto', headerRow='auto'} = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('CSV 文件为空。');
  if (text.length > MAX_CSV_BYTES || new TextEncoder().encode(text).byteLength > MAX_CSV_BYTES) throw new Error('CSV 文件不能超过 20 MiB。');
  if (text.includes('\0')) throw new Error('文件包含空字节，请以 UTF-8 文本 CSV 重新导出。');
  text = text.replace(/^\uFEFF/, '');
  if (!['auto', ',', '\t', ';'].includes(delimiter)) throw new Error('仅支持逗号、Tab 或分号分隔。');
  if (headerRow !== 'auto' && (!Number.isInteger(headerRow) || headerRow < 1 || headerRow > 50)) throw new Error('表头行须为 1–50 行。');
  const choices = [];
  let lastError;
  for (const candidate of delimiter === 'auto' ? [',', '\t', ';'] : [delimiter]) {
    try {
      const records = tokenize(text, candidate);
      let index = -1, score = -1;
      if (headerRow === 'auto') {
        for (let i = 0; i < records.length && records[i].lineNumber <= 50; i++) {
          const current = headerScore(records[i].cells);
          if (current > score) { index = i; score = current; }
        }
      } else { index = records.findIndex(row => row.lineNumber === headerRow); score = index >= 0 ? records[index].cells.length : -1; }
      if (index < 0 || records[index].cells.length < 2) continue;
      choices.push({records, index, score, delimiter:candidate});
    } catch (error) { lastError = error; }
  }
  if (!choices.length) throw lastError || new Error('前 50 行未识别到含日期、金额的表头；请手动指定表头行及分隔符。');
  choices.sort((a, b) => b.score - a.score);
  const selected = choices[0];
  const headers = selected.records[selected.index].cells.map(value => value.trim());
  const rows = selected.records.slice(selected.index + 1).filter(row => row.cells.some(cell => cell.trim() !== ''));
  if (rows.length > MAX_CSV_ROWS) throw new Error('CSV 不能超过 10,000 条数据。');
  return {headers, rows, delimiter:selected.delimiter, headerLine:selected.records[selected.index].lineNumber};
}

const suggestions = {
  expense: {
    food:['餐饮','餐饮美食','餐饮食品','饮食','食品','吃喝','三餐','早餐','午餐','晚餐','夜宵','外卖'],
    transport:['交通','交通出行','公交','地铁','打车','出租车','车费'],
    shopping:['购物','购物消费'],
    home:['居家','居家生活','水电','水电煤','家居'],
    fun:['娱乐','休闲娱乐','电影','游戏'],
    health:['医疗','医疗健康','健康','药品','看病'],
    learning:['学习','学习成长','教育','培训'],
    social:['人情','人情往来'],
    daily:['日用品'],
    housing:['房租'],
    communication:['话费'],
    clothing:['衣服','鞋帽'],
    beauty:['化妆品'],
    travel:['旅游'],
    gifts:['送礼'],
    vegetables:['买菜'],
    books:['图书'],
    car:['油费','停车'],
    'other-expense':['其他','其它','其他支出']
  },
  income: {salary:['工资','工资薪酬','薪资','薪水'],bonus:['奖金','奖金收入','年终奖'],investment:['投资','投资收益','利息','分红'],secondhand:['闲鱼'],'aa-income':['aa'],'other-income':['其他','其它','其他收入']}
};
export function suggestCategory(type, label) {
  const value = String(label ?? '').trim();
  const exact = CATEGORIES.find(c => c.type === type && (c.name === value || c.id === value));
  if (exact) return exact.id;
  return Object.entries(suggestions[type] || {}).find(([, names]) => names.includes(value))?.[0] || null;
}

function importDate(dateValue, timeValue='') {
  let value = dateValue.trim();
  if (!value) throw new Error('缺少日期。');
  if (timeValue.trim()) value += ` ${timeValue.trim()}`;
  value = value.replace(/年|月/g, '-').replace(/日/g, ' ').replace(/(\d{1,2})时(\d{1,2})分(?:(\d{1,2})秒)?/g, (_,h,m,s) => `${h}:${m.padStart(2,'0')}${s === undefined ? '' : ':' + s.padStart(2,'0')}`).replace(/\//g, '-').trim().replace(/\s+/g, ' ');
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(value);
  if (!match || (match[4] !== undefined && (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] || 0) > 59))) throw new Error('日期无效，请使用年-月-日及可选时间。');
  if (match[7] && match[7] !== 'Z') {
    const offset = match[7].slice(1).replace(':', '');
    if (Number(offset.slice(0, 2)) > 23 || Number(offset.slice(2)) > 59) throw new Error('日期时区格式无效。');
  }
  const result = `${match[1]}-${match[2].padStart(2,'0')}-${match[3].padStart(2,'0')}`;
  if (!validDate(result)) throw new Error('日期不存在或不在 1900–2199 年范围内。');
  return result; // Keep the statement's calendar day; do not shift through UTC.
}

function amount(value, zero=false) {
  let raw = value.trim();
  if (!raw && zero) return 0;
  raw = raw.replace(/^[¥￥]\s*/, '').replace(/\s*元$/, '');
  if (/^-/.test(raw)) throw new Error('负数金额可能是退款或撤销，暂不能导入，请单独核对。');
  if (raw.includes(',')) {
    if (!/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(raw)) throw new Error('金额千位分隔或小数格式无效。');
    raw = raw.replaceAll(',', '');
  }
  return parseMoney(raw, {zero});
}

function typeAndAmount(fields) {
  const rawType = fields.type.trim().toLowerCase();
  if (/退款|退货|报销|撤销|冲正|未支付|已关闭|不计收支|refund|reversal/.test(rawType)) throw new Error('退款、报销、撤销或不计收支行暂不支持；请单独核对。');
  const type = ({'收入':'income','支出':'expense','转账':'transfer',income:'income',expense:'expense',transfer:'transfer'})[rawType];
  if (rawType && !type) throw new Error(`无法识别收支类型“${fields.type}”。`);
  const hasSeparate = fields.income.trim() !== '' || fields.expense.trim() !== '';
  if (hasSeparate) {
    const income = amount(fields.income, true), expense = amount(fields.expense, true);
    if ((income > 0) === (expense > 0)) throw new Error('收入、支出列必须恰有一列为正数。');
    const inferred = income > 0 ? 'income' : 'expense', cents = income || expense;
    if (type && type !== inferred) throw new Error('收支类型与收入、支出金额列冲突。');
    if (fields.amount.trim() && amount(fields.amount) !== cents) throw new Error('金额列与收入、支出金额列不一致。');
    return {type:inferred, amountCents:cents};
  }
  if (!type) throw new Error('缺少明确收支类型；请映射类型列或独立收入、支出列。');
  return {type, amountCents:amount(fields.amount)};
}

function decodeProtected(value) {
  if (value.startsWith("'")) {
    const inner = value.slice(1);
    if (inner.startsWith("'") || /^\s*[=+\-@]|^[\t\r\n]/.test(inner)) return inner;
  }
  return value;
}

function substance(t) {
  return JSON.stringify([t.date,t.type,t.amountCents,t.accountId,t.toAccountId || null,t.categoryId || null,t.note,[...(t.tags || [])].sort()]);
}

async function digest(value) {
  if (!globalThis.crypto?.subtle) throw new Error('安全哈希不可用，请通过 localhost 或可信 HTTPS 打开轻记。');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Does not mutate state. Suggested mappings are returned but never silently applied. */
export async function prepareImport(state, table, {columns=guessColumns(table.headers),source='csv',defaultAccountId,categoryMap={},accountMap={},fileName=''} = {}) {
  if (!SOURCES.includes(source)) throw new Error('请选择鲨鱼、通用 CSV 或轻记来源。');
  if (!Array.isArray(table?.headers) || !Array.isArray(table?.rows) || table.rows.length > MAX_CSV_ROWS) throw new Error('CSV 表格格式无效或超过 10,000 条数据。');
  if (typeof fileName !== 'string' || fileName.length > 120) throw new Error('文件名不能超过 120 字；请重命名后导入。');
  for (const [name, index] of Object.entries(columns)) {
    if (!(name in aliases)) continue;
    if (!Number.isInteger(index) || index < -1 || index >= table.headers.length) throw new Error(`列映射 ${name} 无效。`);
  }
  const mapped = Object.values(columns).filter(index => index >= 0);
  if (new Set(mapped).size !== mapped.length) throw new Error('同一列不能重复映射到多个字段。');
  const batchId = uid(), createdAt = Date.now(), occurrences = new Map(), batchKeys = new Map(), batchIds = new Map();
  const knownKeys = new Map(state.transactions.filter(t => t.importSource).map(t => [`${t.importSource.source}:${t.importSource.key}`,t]));
  const knownIds = new Set(state.transactions.map(t => t.id));
  const existingSubstance = new Set(state.transactions.map(substance));
  const categoryCandidates = new Map(), accountCandidates = new Map();
  const rows = [];
  for (const [index, row] of table.rows.entries()) {
    const fields = Object.fromEntries(Object.keys(aliases).map(name => [name, columns[name] >= 0 ? String(row.cells[columns[name]] ?? '') : '']));
    const confirmedQingji = fields.formatVersion === FORMAT && validId(fields.id);
    if (confirmedQingji) for (const name of Object.keys(fields)) fields[name] = decodeProtected(fields[name]);
    const preservedSource = confirmedQingji && (fields.importSource !== '' || fields.importKey !== '');
    const originalCategory = preservedSource && columns.originalCategory >= 0 ? fields.originalCategory : fields.category;
    const originalAccount = preservedSource && columns.originalAccount >= 0 ? fields.originalAccount : fields.account;
    const originalDate = preservedSource && columns.originalDate >= 0 ? fields.originalDate : [fields.date,fields.time].filter(Boolean).join(' ');
    const result = {index,lineNumber:row.lineNumber,status:'error',message:'',transaction:null,originalCategory,originalAccount};
    let parsedType;
    try { parsedType = typeAndAmount(fields); } catch { /* collect accounts even when another field is invalid */ }
    if (parsedType && parsedType.type !== 'transfer') {
      const label = fields.category.trim(), key = `${parsedType.type}:${label}`;
      if (!CATEGORIES.some(c => c.type === parsedType.type && (c.name === label || c.id === label))) categoryCandidates.set(key,{key,type:parsedType.type,label,suggestedId:suggestCategory(parsedType.type,label)});
    }
    for (const label of [fields.account.trim(), ...(parsedType?.type === 'transfer' ? [fields.toAccount.trim()] : [])]) {
      if (label && state.accounts.filter(a => a.name === label || a.id === label).length !== 1) accountCandidates.set(label,{label});
    }
    // Hash un-mapped source data so changing a preview mapping does not create a new source identity.
    const canonical = JSON.stringify([source,originalDate,fields.type.trim(),fields.amount.trim(),fields.income.trim(),fields.expense.trim(),originalCategory,originalAccount,fields.toAccount,fields.note,fields.tags,fields.currency.trim()]);
    const occurrence = (occurrences.get(canonical) || 0) + 1;
    occurrences.set(canonical, occurrence);
    try {
      if (row.cells.length !== table.headers.length) throw new Error(`列数不符：表头 ${table.headers.length} 列，本行 ${row.cells.length} 列。`);
      if (source === 'qingji' && !confirmedQingji) throw new Error('未确认轻记 CSV 格式版本和流水 ID；旧版导出请按通用 CSV 核对导入。');
      if (fields.formatVersion === FORMAT && !confirmedQingji) throw new Error('轻记 CSV 流水 ID 缺失或格式无效。');
      if (fields.formatVersion && fields.formatVersion !== FORMAT) throw new Error('CSV 格式版本不受支持。');
      if (/退款|退货|撤销|冲正|未支付|未付款|待支付|待付款|关闭|失败|取消|refund|revers|pending|failed|cancel/i.test(fields.status)) throw new Error('该行交易状态表示退款、撤销、失败或尚未支付，请单独核对。');
      if (fields.currency.trim() && !['CNY','RMB','人民币','元','¥','￥'].includes(fields.currency.trim().toUpperCase())) throw new Error('仅支持人民币 CNY；其他币种请单独处理。');
      for (const [value, max, label] of [[originalCategory,128,'原分类'],[originalAccount,128,'原账户'],[originalDate,64,'原始日期'],[fields.sourceId,128,'来源记录 ID'],[fields.note,200,'备注']]) if (value.length > max) throw new Error(`${label}超过 ${max} 字，未截断，请修改后重试。`);
      const {type,amountCents} = typeAndAmount(fields), date = importDate(fields.date,fields.time);
      if (!Number.isSafeInteger(amountCents) || amountCents > MAX_CENTS) throw new Error('金额超出范围。');
      const resolveAccount = (label, allowDefault) => {
        label = label.trim();
        const mappedId = own(accountMap,label) ? accountMap[label] : null;
        const matching = state.accounts.filter(a => a.name === label || a.id === label);
        if (!mappedId && label && matching.length > 1) throw new Error(`账户“${label}”对应多个账户，请明确映射。`);
        const account = mappedId ? state.accounts.find(a => a.id === mappedId) : label ? matching[0] : allowDefault ? state.accounts.find(a => a.id === defaultAccountId) : null;
        if (!account) throw new Error(label ? `账户“${label}”未匹配，请设置账户映射。` : '缺少账户，请选择默认账户或映射账户列。');
        return account.id;
      };
      const accountId = resolveAccount(fields.account,true), toAccountId = type === 'transfer' ? resolveAccount(fields.toAccount,false) : null;
      if (type === 'transfer' && accountId === toAccountId) throw new Error('转出与转入账户必须不同。');
      let categoryId = null;
      if (type !== 'transfer') {
        const label = fields.category.trim(), mapKey = `${type}:${label}`;
        const mappedId = own(categoryMap,mapKey) ? categoryMap[mapKey] : suggestCategory(type,label);
        const category = CATEGORIES.find(c => c.id === mappedId && c.type === type);
        if (!category) throw new Error(`分类“${label || '空白'}”未匹配，请设置分类映射。`);
        categoryId = category.id;
      }
      const tags = normalizeTags(fields.tags,state.tagAliases);
      let importSource = source, key;
      if (confirmedQingji && (fields.importSource || fields.importKey)) {
        if (!SOURCES.includes(fields.importSource) || !/^[a-f0-9]{64}$/.test(fields.importKey)) throw new Error('轻记导入来源或导入键格式无效。');
        importSource = fields.importSource; key = fields.importKey;
      } else if (confirmedQingji) {
        importSource = 'qingji'; key = await digest(JSON.stringify(['qingji',fields.id]));
      } else if (fields.sourceId.trim()) {
        key = await digest(JSON.stringify([source,originalAccount,fields.sourceId.trim()]));
      } else key = await digest(JSON.stringify([canonical,occurrence]));
      const transaction = {id:confirmedQingji ? fields.id : uid(),type,date,amountCents,accountId,toAccountId,categoryId,note:fields.note,tags,createdAt,
        importSource:{source:importSource,key,batchId,fileName,originalCategory,originalAccount,originalDate,sourceId:fields.sourceId.trim()}};
      result.transaction = transaction;
      const identity = `${importSource}:${key}`, prior = batchKeys.get(identity);
      const priorId = confirmedQingji ? batchIds.get(fields.id) : null;
      if ((prior && substance(prior) !== substance(transaction)) || (priorId && substance(priorId) !== substance(transaction))) throw new Error('同一来源记录 ID 或轻记 ID 对应不同内容，请核对冲突后再导入。');
      if (knownKeys.has(identity) || (confirmedQingji && knownIds.has(fields.id)) || prior || priorId) {
        result.status = 'duplicate'; result.message = prior ? '本文件已有相同来源记录，不能重复导入。' : '账本已有相同来源键或轻记 ID，不能重复导入。';
      } else if (existingSubstance.has(substance(transaction))) {
        result.status = 'possible'; result.message = '与账本现有交易内容相同，请核对；默认不选。';
      } else { result.status = 'ready'; result.message = '可导入'; }
      batchKeys.set(identity,transaction);
      if (confirmedQingji) batchIds.set(fields.id,transaction);
    } catch (error) { result.status = 'error'; result.message = error.message; result.transaction = null; }
    rows.push(result);
  }
  const totals = {total:rows.length,ready:0,duplicate:0,possible:0,error:0,income:0,expense:0,transfer:0};
  let magnitude = 0;
  for (const row of rows) {
    if (row.status === 'ready' || row.status === 'possible') {
      if (!Number.isSafeInteger(magnitude + row.transaction.amountCents)) { row.status = 'error'; row.message = '本批累计金额超过安全计算范围，请拆小批次核对。'; row.transaction = null; }
      else magnitude += row.transaction.amountCents;
    }
    totals[row.status]++;
    if (row.status === 'ready' || row.status === 'possible') totals[row.transaction.type] += row.transaction.amountCents;
  }
  return {rows,totals,batchId,categoryCandidates:[...categoryCandidates.values()],accountCandidates:[...accountCandidates.values()]};
}
