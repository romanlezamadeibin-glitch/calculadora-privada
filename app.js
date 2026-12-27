const expressionEl=document.querySelector('#expression'),resultEl=document.querySelector('#result'),vaultEl=document.querySelector('#vault'),calcEl=document.querySelector('#calculator'),toastEl=document.querySelector('#toast');
let expression='',unlockKey=null,toastTimer;
const DB_NAME='private-calculator-vault',STORE='photos';
function showToast(message){toastEl.textContent=message;toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('show'),2200)}
function render(){expressionEl.textContent=expression||'0';try{resultEl.textContent=expression?format(evalExpression(expression)):''}catch{resultEl.textContent=''}}
function evalExpression(text){const safe=text.replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-');if(!/^[0-9.+*/() -]+$/.test(safe))throw Error();const n=Function(`"use strict";return (${safe})`)();if(!Number.isFinite(n))throw Error();return n}
function format(n){return Number.parseFloat(Number(n).toPrecision(10)).toString()}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'id',autoIncrement:true});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function deriveKey(code,salt){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function saveVaultCode(code){const salt=crypto.getRandomValues(new Uint8Array(16));const key=await deriveKey(code,salt);const marker=await crypto.subtle.encrypt({name:'AES-GCM',iv:crypto.getRandomValues(new Uint8Array(12))},key,new TextEncoder().encode('vault-ok'));localStorage.setItem('vaultMeta',JSON.stringify({salt:Array.from(salt),marker:Array.from(new Uint8Array(marker))}));unlockKey=key}
async function checkCode(code){const meta=JSON.parse(localStorage.getItem('vaultMeta')||'null');if(!meta)return false;try{const key=await deriveKey(code,new Uint8Array(meta.salt));const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(meta.marker.slice(0,12))},key,new Uint8Array(meta.marker.slice(12)));if(new TextDecoder().decode(bytes)!=='vault-ok')return false;unlockKey=key;return true}catch{return false}}
// Marker stores its random IV followed by the authenticated ciphertext.
async function createCode(code){const salt=crypto.getRandomValues(new Uint8Array(16));const key=await deriveKey(code,salt);const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode('vault-ok'));const marker=new Uint8Array(iv.length+encrypted.byteLength);marker.set(iv);marker.set(new Uint8Array(encrypted),iv.length);localStorage.setItem('vaultMeta',JSON.stringify({salt:Array.from(salt),marker:Array.from(marker)}));unlockKey=key}
async function enterVault(code){if(!localStorage.getItem('vaultMeta')){document.querySelector('#setupCode').value=code;document.querySelector('#setupDialog').showModal();return}if(await checkCode(code)){calcEl.classList.add('hidden');vaultEl.classList.remove('hidden');await renderGallery()}else showToast('Operación no válida')}
document.querySelector('#keys').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.action==='clear'){expression='';render();return}if(b.dataset.action==='sign'){if(expression)expression=expression.startsWith('−')?expression.slice(1):'−'+expression;render();return}if(b.dataset.action==='percent'){try{expression=String(evalExpression(expression)/100)}catch{}render();return}if(b.dataset.action==='equals'){if(!expression)return;const answer=format(evalExpression(expression));if(answer===expression||!Number.isFinite(Number(answer))){showToast('Operación no válida');return}await enterVault(answer);expression=answer;render();return}const value=b.dataset.value;if(value==='.'){const last=expression.split(/[+−×÷]/).at(-1);if(last.includes('.'))return;expression+=(last?'': '0')+'.'}else expression+=value;render()});
document.querySelector('#setupForm').addEventListener('submit',async e=>{if(e.submitter?.value!=='ok')return;e.preventDefault();const code=document.querySelector('#setupCode').value.trim();if(!/^\d{4,12}$/.test(code)){showToast('Usa de 4 a 12 dígitos');return}await createCode(code);document.querySelector('#setupDialog').close();calcEl.classList.add('hidden');vaultEl.classList.remove('hidden');await renderGallery()});
document.querySelector('#lock').addEventListener('click',()=>{unlockKey=null;vaultEl.classList.add('hidden');calcEl.classList.remove('hidden');expression='';render()});
document.querySelector('#photoInput').addEventListener('change',async e=>{if(!unlockKey)return;const db=await openDB();for(const file of e.target.files){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await file.arrayBuffer();const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},unlockKey,data);await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).add({iv:Array.from(iv),data:encrypted,type:file.type});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}db.close();e.target.value='';await renderGallery();showToast('Fotos guardadas cifradas')});
async function renderGallery(){const gallery=document.querySelector('#gallery');gallery.replaceChildren();const db=await openDB();const rows=await new Promise((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});db.close();document.querySelector('#photoCount').textContent=`${rows.length} ${rows.length===1?'foto':'fotos'}`;for(const row of rows){try{const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(row.iv)},unlockKey,row.data);const img=document.createElement('img');img.alt='Foto de la bóveda';img.src=URL.createObjectURL(new Blob([plain],{type:row.type}));gallery.append(img)}catch{}}}
document.querySelector('#deleteAll').addEventListener('click',async()=>{if(!confirm('¿Eliminar todas las fotos de la bóveda?'))return;const db=await openDB();await new Promise(resolve=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).clear();tx.oncomplete=resolve});db.close();await renderGallery()});
async function changeVaultCode(code){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const nextKey=await deriveKey(code,salt);
  const markerIv=crypto.getRandomValues(new Uint8Array(12));
  const markerData=await crypto.subtle.encrypt({name:'AES-GCM',iv:markerIv},nextKey,new TextEncoder().encode('vault-ok'));
  const marker=new Uint8Array(markerIv.length+markerData.byteLength);
  marker.set(markerIv);marker.set(new Uint8Array(markerData),markerIv.length);
  const nextMeta=JSON.stringify({salt:Array.from(salt),marker:Array.from(marker)});
  const db=await openDB();
  const rows=await new Promise((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  let migrated;
  try{
    migrated=await Promise.all(rows.map(async row=>{
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(row.iv)},unlockKey,row.data);
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},nextKey,plain);
      return {...row,iv:Array.from(iv),data};
    }));
  }catch(error){db.close();throw error}
  try{
    await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');const store=tx.objectStore(STORE);for(const row of migrated)store.put(row);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('No se pudo guardar'))});
  }catch(error){db.close();throw error}
  db.close();
  try{localStorage.setItem('vaultMeta',nextMeta)}catch(error){
    const rollback=await openDB();
    await new Promise((resolve,reject)=>{const tx=rollback.transaction(STORE,'readwrite');const store=tx.objectStore(STORE);for(const row of rows)store.put(row);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('No se pudo restaurar'))});
    rollback.close();throw error;
  }
  unlockKey=nextKey;
}
document.querySelector('#changeCode').addEventListener('click',()=>{document.querySelector('#changeCodeForm').reset();document.querySelector('#changeCodeDialog').showModal()});
document.querySelector('#changeCodeForm').addEventListener('submit',async e=>{
  if(e.submitter?.value!=='ok')return;
  e.preventDefault();
  const code=document.querySelector('#newCode').value.trim(),confirmation=document.querySelector('#confirmCode').value.trim();
  if(!/^\d{4,12}$/.test(code)){showToast('Usa de 4 a 12 dígitos');return}
  if(code!==confirmation){showToast('Los códigos no coinciden');return}
  try{await changeVaultCode(code);document.querySelector('#changeCodeDialog').close();await renderGallery();showToast('Código actualizado')}
  catch{showToast('No se pudo cambiar el código')}
});
render();if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
