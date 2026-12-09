"use client";
import {useState,useEffect,useRef} from "react";
type Row={id:string;name:string};
type Test={state:string;invoice_id?:string|null;invoice_status?:string|null;created_at?:string};
const base="/api/admin/access-manager/accounting/";
export default function AccountingWaveWriteTest({token,language}:{token:string;language:"en"|"fa"}){
 const fa=language==="fa";
 const [business,setBusiness]=useState<Row|null>(null),[test,setTest]=useState<Test|null>(null),[checked,setChecked]=useState(false);
 const [customers,setCustomers]=useState<Row[]>([]),[products,setProducts]=useState<Row[]>([]),[customer,setCustomer]=useState(""),[product,setProduct]=useState("");
 const [cp,setCP]=useState(1),[pp,setPP]=useState(1),[cmore,setCMore]=useState(false),[pmore,setPMore]=useState(false);
 const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>{setBusiness(null);setTest(null);setChecked(false);setCustomers([]);setProducts([]);setCustomer("");setProduct("");setConfirm(false);setBusy(false);setMessage("");return()=>{active.current?.abort();active.current=null}},[token]);
 async function get(path:string,signal:AbortSignal){const r=await fetch(base+path,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});const b=await r.json();if(!r.ok)throw Error(b.error??"unavailable");return b}
 async function run(work:(signal:AbortSignal)=>Promise<void>){
  if(!token||active.current)return;
  const c=new AbortController();active.current=c;setBusy(true);setMessage("");
  try{await work(c.signal)}catch(e){if(!c.signal.aborted)setMessage(e instanceof Error?e.message:"unavailable")}finally{if(active.current===c){active.current=null;setBusy(false)}}
 }
 async function load(){
  await run(async signal=>{setChecked(false);setBusiness(null);setCustomers([]);setProducts([]);setCustomer("");setProduct("");setConfirm(false);
   const b=await get("wave-draft-test",signal);if(signal.aborted)return;setBusiness(b.business);setTest(b.test);setChecked(true);
   if(!b.test){
    const [c,p]=await Promise.all([get("wave-integration?action=customers&page=1",signal),get("wave-integration?action=products&page=1",signal)]);
    if(signal.aborted)return;
    if(c.business.id!==b.business.id||p.business.id!==b.business.id)throw Error("business_changed");
    setCustomers(c.records);setProducts(p.records);setCP(1);setPP(1);setCMore(c.mayHaveMore);setPMore(p.mayHaveMore);
   }
  })
 }
 async function page(kind:"customers"|"products",number:number){
  await run(async signal=>{setConfirm(false);if(kind==="customers"){setCustomer("");setCustomers([])}else{setProduct("");setProducts([])}
   const b=await get("wave-integration?action="+kind+"&page="+number,signal);if(signal.aborted)return;
   if(b.business.id!==business?.id)throw Error("business_changed");
   if(kind==="customers"){setCustomers(b.records);setCP(number);setCMore(b.mayHaveMore)}else{setProducts(b.records);setPP(number);setPMore(b.mayHaveMore)}
  })
 }
 async function create(){
  if(!checked||!business||test||!customer||!product||!confirm)return;
  await run(async signal=>{
   setConfirm(false);
   const r=await fetch(base+"wave-draft-test",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({businessId:business.id,customerId:customer,productId:product,customerPage:cp,productPage:pp,confirmation:"CREATE ONE DRAFT TEST"}),signal});
   const b=await r.json();if(signal.aborted)return;
   if(b.state){setTest({state:b.state,invoice_id:b.invoiceId,invoice_status:b.invoiceStatus});setMessage(b.state==="draft_verified"?"Live Wave draft creation verified. No invoice sent.":"Test outcome: "+b.state+". Do not retry.")}
   else{setChecked(false);setMessage((b.mutationAttempted===false?"No write attempted: ":"Result not confirmed; reload status: ")+(b.error??"unknown"))}
  })
 }
 return <section><h4>{fa?"تست واقعی نوشتن Wave":"Live Wave write test"}</h4>
 <p>{fa?"فقط یک پیش‌نویس آزمایشی با قیمت پایه ۰٫۰۱ دلار در Business لینکوتک. هیچ ارسال، تأیید نهایی یا پرداخت انجام نمی‌شود. مشتری و محصول آزمایشی موجود را انتخاب کنید.":"Create at most one clearly marked test draft, base price 0.01, in the existing Linkoteq business. No send, approval or payment. Select an existing test customer and product."}</p>
 <button type="button" disabled={busy} onClick={()=>void load()}>{fa?"بررسی وضعیت و بارگیری گزینه‌های تست":"Check test status and load selections"}</button>
 {checked&&business&&<p>Business: {business.name}</p>}
 {test?<><p role="status">Test status: {test.state}</p>{test.invoice_id&&<p>Invoice ID: {test.invoice_id} · {test.invoice_status}</p>}<p>Only draft_verified confirms actual write access. No repeat is allowed.</p></>:checked&&business&&<fieldset disabled={busy} style={{minWidth:0}}><legend>Test draft selection</legend>
 <label>Existing test customer<select value={customer} onChange={e=>{setCustomer(e.target.value);setConfirm(false)}}><option value="">Choose customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <button type="button" disabled={cp<=1} onClick={()=>void page("customers",cp-1)}>Previous customers</button> <button type="button" disabled={!cmore||cp>=100} onClick={()=>void page("customers",cp+1)}>Next customers</button>
 <label>Existing test product<select value={product} onChange={e=>{setProduct(e.target.value);setConfirm(false)}}><option value="">Choose product</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <button type="button" disabled={pp<=1} onClick={()=>void page("products",pp-1)}>Previous products</button> <button type="button" disabled={!pmore||pp>=100} onClick={()=>void page("products",pp+1)}>Next products</button>
 <label><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> I authorize one live draft test for these selections, not a sent invoice or payment.</label>
 <button type="button" disabled={!customer||!product||!confirm||busy} onClick={()=>void create()}>Create one draft test in Wave</button>
 </fieldset>}
 {busy&&<p role="status">Checking…</p>}{message&&<p role="status">{message}</p>}
 <p>Live schema must establish draft creation before any mutation. If unavailable, no write will be attempted. This test does not enable general ledger posting.</p></section>;
}
