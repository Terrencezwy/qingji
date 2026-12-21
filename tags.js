// Exact, explicit aliases only. Category names and import metadata never create tags.
export const BUILTIN_TAG_ALIASES=Object.freeze([Object.freeze({from:'交通',to:'交通出行'})]);
export const MAX_TAG_ALIASES=200;
const fail=message=>{throw new Error(message);};
const order=(a,b)=>a<b?-1:a>b?1:0;
function tagName(value){
  if(typeof value!=='string')fail('标签限 1–16 字，可用文字、数字、下划线或短横线。');
  const name=value.trim();
  if(!/^[\p{L}\p{N}_-]{1,16}$/u.test(name))fail('标签限 1–16 字，可用文字、数字、下划线或短横线。');
  return name;
}
function compile(aliases){
  if(!Array.isArray(aliases)||aliases.length>MAX_TAG_ALIASES)fail('标签别名规则最多 200 条。');
  const builtins=new Map(BUILTIN_TAG_ALIASES.map(({from,to})=>[from,to])),graph=new Map(builtins),custom=new Set();
  for(const rule of aliases){
    if(!rule||typeof rule!=='object'||Array.isArray(rule))fail('标签别名规则无效。');
    const from=tagName(rule.from),to=tagName(rule.to);
    if(from===to)fail('标签别名不能指向自身。');
    if(builtins.has(from)&&builtins.get(from)!==to)fail('不能覆盖内置标签别名。');
    if(graph.has(from)&&graph.get(from)!==to)fail('同一标签存在冲突的别名规则。');
    graph.set(from,to);if(!builtins.has(from))custom.add(from);
  }
  const resolved=new Map();
  function resolve(name,seen=new Set()){
    if(resolved.has(name))return resolved.get(name);
    if(seen.has(name))fail('标签别名存在循环，请重新选择目标标签。');
    if(!graph.has(name))return name;
    seen.add(name);const result=resolve(graph.get(name),seen);resolved.set(name,result);return result;
  }
  for(const name of graph.keys())resolve(name);
  return {resolve,graph,aliases:[...custom].sort(order).map(from=>({from,to:resolve(from)}))};
}
export function normalizeTagAliases(aliases=[]){return compile(aliases).aliases;}
export function canonicalTag(name,aliases=[]){return compile(aliases).resolve(tagName(name));}
function list(input,resolve){
  const values=typeof input==='string'?input.split(/[\s,，]+/).filter(Boolean):input;
  if(!Array.isArray(values)||values.length>100)fail('每笔最多 5 个标签，以空格或逗号分隔。');
  const tags=[...new Set(values.map(value=>resolve(tagName(value))))];
  if(tags.length>5)fail('每笔最多 5 个标签，以空格或逗号分隔。');
  return tags;
}
export function normalizeTagList(input,aliases=[]){return list(input,compile(aliases).resolve);}
export function categoryTagSuggestions(state,{type,categoryId,query='',limit=12}={}){
  if(!Number.isInteger(limit)||limit<0||limit>100)fail('标签建议数量须为 0–100。');
  if(typeof query!=='string')fail('标签搜索内容无效。');
  if(!['income','expense','transfer'].includes(type)||!Array.isArray(state?.transactions))return [];
  const rules=compile(state.tagAliases||[]),rows=new Map(),search=query.trim();
  for(const transaction of state.transactions){
    if(transaction.type!==type||transaction.categoryId!==categoryId)continue;
    for(const name of list(transaction.tags||[],rules.resolve)){
      const row=rows.get(name)||{name,count:0,lastDate:''};row.count++;
      if(transaction.date>row.lastDate)row.lastDate=transaction.date;
      rows.set(name,row);
    }
  }
  const matchingAliases=new Set([...rules.graph.keys()].filter(name=>name.includes(search)).map(name=>rules.resolve(name)));
  return [...rows.values()].filter(row=>!search||row.name.includes(search)||matchingAliases.has(row.name))
    .sort((a,b)=>b.count-a.count||order(b.lastDate,a.lastDate)||a.name.localeCompare(b.name,'zh-CN'))
    .slice(0,limit);
}
