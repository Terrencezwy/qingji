import {SCHEMA_VERSION,emptyState,validateState,applyAction,uid} from './core.js';
let database;
// Keep the original root install's keys. Separate copies under different
// paths avoid accidental collisions, but paths are not a security boundary.
export function storageKey(key, moduleUrl=import.meta.url){
  const base=new URL('./',moduleUrl);
  return base.protocol==='file:'||base.pathname==='/'?key:key+'@'+base.pathname;
}
export async function openDB(){
  if(database)return database;
  database=await new Promise((resolve,reject)=>{
    const request=indexedDB.open(storageKey('qingji-ledger'),1);
    request.onupgradeneeded=()=>request.result.createObjectStore('state');
    request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();database=null;};resolve(db);};
    request.onerror=()=>reject(new Error('无法打开本地账本，请检查浏览器存储设置，避免使用无痕模式。'));
    request.onblocked=()=>reject(new Error('请关闭其他轻记页面后重新打开。'));
  });return database;
}
async function transact(mode,fn){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('state',mode);const store=tx.objectStore('state');let value;let failure;
    tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(failure||new Error('保存失败，设备空间可能不足。你的输入仍保留在窗口中。'));tx.onerror=()=>{};
    try{fn(store,v=>{value=v},e=>{failure=e;tx.abort();});}catch(e){failure=e;tx.abort();}
  });
}
function storedState(store,raw){
  const state=raw===undefined?emptyState():validateState(raw);
  if(raw===undefined)store.put(state,'main');
  else if(raw.schemaVersion<SCHEMA_VERSION){
    const key=`migration-v${raw.schemaVersion}`,snapshot=store.get(key);
    snapshot.onsuccess=()=>{if(snapshot.result===undefined)store.put({data:raw,savedAt:Date.now()},key);};
    state.generation=uid();store.put(state,'main');
  }
  return state;
}
export function readState(){return transact('readwrite',(store,done,fail)=>{const r=store.get('main');r.onsuccess=()=>{try{done(storedState(store,r.result));}catch(e){fail(new Error(`已有账本无法读取：${e.message}。未覆盖原数据。`));}};});}
export function mutate(action){return transact('readwrite',(store,done,fail)=>{const r=store.get('main');r.onsuccess=()=>{try{const before=storedState(store,r.result),s=applyAction(before,action);if(action.type==='importTransactions')store.put({data:before,after:s,transactionIds:action.values.map(t=>t.id),savedAt:Date.now()},'csv-import-recovery');if(action.type==='mergeTags'&&s.generation!==before.generation)store.put({data:before,after:s,savedAt:Date.now()},'tag-merge-recovery');store.put(s,'main');done(s);}catch(e){fail(e);}};});}
export function replaceState(next,expected){const clean=validateState(next);clean.generation=uid();return transact('readwrite',(store,done,fail)=>{const r=store.get('main');r.onsuccess=()=>{try{const old=storedState(store,r.result);if(expected&&JSON.stringify(old)!==JSON.stringify(expected))throw new Error('账本刚在其他页面更新，请重新预览备份后再确认。');store.put({data:old,savedAt:Date.now()},'recovery');store.put(clean,'main');done(clean);}catch(e){fail(e);}};});}
export function getRecovery(){return transact('readonly',(store,done)=>{const r=store.get('recovery');r.onsuccess=()=>done(r.result);});}
export function undoRestore(expected){return transact('readwrite',(store,done,fail)=>{const current=store.get('main');current.onsuccess=()=>{if(expected&&JSON.stringify(validateState(current.result))!==JSON.stringify(expected)){fail(new Error('账本刚在其他页面更新，请重新确认。'));return;}const r=store.get('recovery');r.onsuccess=()=>{try{if(!r.result)throw new Error('没有可恢复的旧账本。');const s=validateState(r.result.data);s.generation=uid();store.put(s,'main');store.delete('recovery');done(s);}catch(e){fail(e);}};};});}
export function getImportRecovery(){return transact('readonly',(store,done)=>{const r=store.get('csv-import-recovery');r.onsuccess=()=>done(r.result);});}
export function getTagMergeRecovery(){return transact('readonly',(store,done)=>{const r=store.get('tag-merge-recovery');r.onsuccess=()=>done(r.result);});}
export function undoTagMerge(expected){return transact('readwrite',(store,done,fail)=>{
  const request=store.get('main');request.onsuccess=()=>{try{
    const current=validateState(request.result);
    if(!expected||JSON.stringify(current)!==JSON.stringify(expected))throw new Error('账本刚在其他页面更新，请重新确认撤销。');
    const recovery=store.get('tag-merge-recovery');recovery.onsuccess=()=>{try{
      const snapshot=recovery.result;
      if(!snapshot)throw new Error('没有可撤销的标签合并。');
      if(JSON.stringify(current)!==JSON.stringify(snapshot.after))throw new Error('标签合并后账本已有变化，不能撤销；后续修改已保留。');
      const clean=validateState(snapshot.data);clean.generation=uid();
      store.put(clean,'main');store.delete('tag-merge-recovery');done(clean);
    }catch(error){fail(error);}};
  }catch(error){fail(error);}};
});}
export function undoImport(expected){return transact('readwrite',(store,done,fail)=>{
  const request=store.get('main');request.onsuccess=()=>{try{
    const current=validateState(request.result);
    if(!expected||JSON.stringify(current)!==JSON.stringify(expected))throw new Error('账本刚在其他页面更新，请重新确认撤销。');
    const recovery=store.get('csv-import-recovery');recovery.onsuccess=()=>{try{
      const snapshot=recovery.result;
      if(!snapshot)throw new Error('没有可撤销的 CSV 导入。');
      if(JSON.stringify(current)!==JSON.stringify(snapshot.after))throw new Error('导入后账本已有变化，不能撤销本次导入；后续修改已保留。');
      if(!Array.isArray(snapshot.transactionIds)||!snapshot.transactionIds.length||new Set(snapshot.transactionIds).size!==snapshot.transactionIds.length)throw new Error('导入恢复快照无效，未修改账本。');
      const ids=new Set(snapshot.transactionIds),next={...current,transactions:current.transactions.filter(t=>!ids.has(t.id))};
      if(current.transactions.length-next.transactions.length!==ids.size||JSON.stringify(next)!==JSON.stringify(validateState(snapshot.data)))throw new Error('导入恢复快照与账本不一致，未修改账本。');
      next.generation=uid();const clean=validateState(next);store.put(clean,'main');store.delete('csv-import-recovery');done(clean);
    }catch(error){fail(error);}};
  }catch(error){fail(error);}};
});}
