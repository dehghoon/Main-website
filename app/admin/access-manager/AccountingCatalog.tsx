"use client";
import {useState} from "react";
type Account={id:string;code:string;name:string;account_class:string;account_group:string;normal_balance:string;is_active:boolean;is_postable:boolean};
type Template={id:string;code:string;label:string;debit_account_id:string;credit_account_id:string;tax_mode:string;is_active:boolean};
export default function AccountingCatalog({token,language,accounts,templates,catalogError,onRefresh}:{token:string;language:"en"|"fa";accounts:Account[];templates:Template[];catalogError:boolean;onRefresh:()=>void}){
 const fa=language==="fa";
 const [code,setCode]=useState(""),[name,setName]=useState(""),[kind,setKind]=useState("expense"),[group,setGroup]=useState("");
 const [typeCode,setTypeCode]=useState(""),[label,setLabel]=useState(""),[debitId,setDebit]=useState(""),[creditId,setCredit]=useState(""),[taxMode,setTax]=useState("none");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const field={display:"block",width:"100%"};
 async function mutate(action:string,data:Record<string,string>){
  if(busy)return;setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/access-manager/accounting/catalog",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action,data})});const b=await r.json();if(!r.ok||b.status!=="saved")throw Error(b.error??"save_failed");setMessage(fa?"ذخیره شد.":"Saved.");onRefresh()}catch(e){setMessage((fa?"ذخیره تأیید نشد: ":"Save not confirmed: ")+(e instanceof Error?e.message:"unavailable"))}finally{setBusy(false)}
 }
 const options=accounts.filter(a=>a.is_active&&a.is_postable);
 const accountLabel=(id:string)=>{const a=accounts.find(a=>a.id===id);return a?a.code+" — "+a.name:"Unavailable account"};
 return <section><h3>{fa?"مدیریت کدینگ و انواع تراکنش":"Manage accounts and transaction types"}</h3>
 <p>Archive removes an item from new transactions without deleting its history. Restore makes it available again.</p>
 <button type="button" disabled={busy} onClick={onRefresh}>Refresh catalog</button>
 {message&&<p role="status">{message}</p>}
 <fieldset disabled={busy} style={{minWidth:0}}><legend>{fa?"حساب جدید":"Add account"}</legend>
 <label>Account code<input style={field} inputMode="numeric" maxLength={12} value={code} onChange={e=>setCode(e.target.value)}/></label>
 <label>Account name<input style={field} maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>Account class<select style={field} value={kind} onChange={e=>setKind(e.target.value)}>{["asset","liability","equity","revenue","expense"].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Account group<input style={field} maxLength={120} value={group} onChange={e=>setGroup(e.target.value)}/></label>
 <button type="button" disabled={!/^\d{4,12}$/.test(code)||!name.trim()||!group.trim()} onClick={()=>void mutate("add_account",{code,name,accountClass:kind,group})}>Add account</button>
 </fieldset>
 <h4>Accounts ({accounts.length})</h4>{Array.from(new Set(accounts.map(a=>a.account_group))).map(g=><details key={g}><summary>{g}</summary>{accounts.filter(a=>a.account_group===g).map(a=><div key={a.id} style={{borderBottom:"1px solid #ddd",padding:"10px 0"}}><p>{a.code} — {a.name} · {a.is_active?"Active":"Archived"}</p><button type="button" disabled={busy} onClick={()=>void mutate(a.is_active?"archive_account":"restore_account",{id:a.id})}>{a.is_active?"Archive":"Restore"}</button></div>)}</details>)}
 <h4>{fa?"انواع تراکنش":"Transaction types"}</h4>{catalogError?<p role="alert">Transaction catalog unavailable. Refresh before editing.</p>:<><fieldset disabled={busy} style={{minWidth:0}}><legend>Add transaction type</legend>
 <label>Unique code (e.g. travel_expense)<input style={field} maxLength={50} value={typeCode} onChange={e=>setTypeCode(e.target.value)}/></label>
 <label>Name<input style={field} maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></label>
 <label>Debit account<select style={field} value={debitId} onChange={e=>setDebit(e.target.value)}><option value="">Choose debit</option>{options.map(a=><option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}</select></label>
 <label>Credit account<select style={field} value={creditId} onChange={e=>setCredit(e.target.value)}><option value="">Choose credit</option>{options.map(a=><option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}</select></label>
 <label>GST/HST treatment<select style={field} value={taxMode} onChange={e=>setTax(e.target.value)}><option value="none">No tax line</option><option value="collected">Collected tax</option><option value="recoverable">Recoverable tax</option></select></label>
 <button type="button" disabled={!/^[a-z][a-z0-9_]{1,49}$/.test(typeCode)||!label.trim()||!debitId||!creditId||debitId===creditId} onClick={()=>void mutate("add_template",{code:typeCode,label,debitId,creditId,taxMode})}>Add transaction type</button>
 </fieldset>{templates.map(t=><article key={t.id} style={{borderBottom:"1px solid #ddd",padding:"10px 0"}}><strong>{t.label}</strong><p>Debit: {accountLabel(t.debit_account_id)}<br/>Credit: {accountLabel(t.credit_account_id)}<br/>Tax: {t.tax_mode} · {t.is_active?"Active":"Archived"}</p><button type="button" disabled={busy} onClick={()=>void mutate(t.is_active?"archive_template":"restore_template",{id:t.id})}>{t.is_active?"Archive transaction type":"Restore transaction type"}</button></article>)}</>}
 </section>
}
