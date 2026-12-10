"use client";
import {useEffect,useState} from "react";
import AccountingPayrollOpening from "./AccountingPayrollOpening";
import AccountingPayrollPrepare from "./AccountingPayrollPrepare";
import AccountingPayrollOperation from "./AccountingPayrollOperation";
import EmployeePayables from "./EmployeePayables";
type Row={personId:string;name:string;month:string;payDate:string;approvedAt:string;kind:string|null;ready:boolean;schedule:string|null};
type Result={grossCents:number;incomeTaxCents:number;cppCents:number;cpp2Cents:number;eiCents:number;netPayCents:number;employerCppCents:number;employerCpp2Cents:number;employerEiCents:number;craRemittanceCents:number;operational:{calculationHash:string;pdocRequired:boolean;priorRecorded:number}|null};
const cad=(n:number)=>new Intl.NumberFormat("en-CA",{style:"currency",currency:"CAD"}).format(n/100);
export default function AccountingPayrollQueue({token,language,initialPerson="",initialMonth=""}:{token:string;language:"en"|"fa";initialPerson?:string;initialMonth?:string}){
 const [rows,setRows]=useState<Row[]|null>(null),[chosen,setChosen]=useState(initialPerson+":"+initialMonth),[message,setMessage]=useState(""),[refresh,setRefresh]=useState(0);
 useEffect(()=>{const c=new AbortController();setRows(null);setMessage("");void(async()=>{try{const r=await fetch("/api/admin/access-manager/accounting/payroll-queue",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.rows))throw Error(b.error||"queue_unavailable");if(!c.signal.aborted)setRows(b.rows)}catch(e){if(!c.signal.aborted)setMessage(e instanceof Error?e.message:"queue_unavailable")}})();return()=>c.abort()},[token,refresh]);
 const row=rows?.find(r=>r.personId+":"+r.month===chosen);
 return <section><h3>Payroll — approved periods only</h3><p>Contract, pay schedule and annual tax profile are maintained in Employees. Approve complete periods in Team Timesheet.</p><button type="button" onClick={()=>setRefresh(v=>v+1)}>Refresh approved periods</button>{message&&<p role="alert">{message}</p>}{rows&&<>{!rows.length?<p>No manager-approved timesheets. Nothing is payable yet.</p>:<label>Approved employee / period<select style={{width:"100%",display:"block"}} value={row?chosen:""} onChange={e=>setChosen(e.target.value)}><option value="">Select approved period</option>{rows.map(r=><option key={r.personId+":"+r.month} value={r.personId+":"+r.month}>{r.name} · {r.month}{r.ready?"":" — setup required"}</option>)}</select></label>}</>}{row&&<Period key={chosen} token={token} language={language} row={row}/>}<details style={{marginBlock:12}}><summary>Employee Payables</summary><EmployeePayables token={token} language={language}/></details></section>
}
function Period({token,language,row}:{token:string;language:"en"|"fa";row:Row}){
 const [confirm,setConfirm]=useState(false),[first,setFirst]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<Result|null>(null),[payload,setPayload]=useState<Record<string,unknown>|null>(null),[revision,setRevision]=useState(0);
 async function calculate(){if(!confirm||busy||!row.ready)return;setBusy(true);setError("");setResult(null);setPayload(null);
 try{const zero={year:Number(row.payDate.slice(0,4)),payCount:0,lastPayDate:null,grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0};
 const body={action:"shadow_calculate",useSavedProfile:true,profileId:row.personId,month:row.month,payDate:row.payDate,kind:row.kind,shadow:{historyMode:first?"manual":"database",historyReference:first?"Owner-attested first payment; preview only":undefined,ytd:first?zero:undefined,historyReviewed:true,regularCashOnly:true,fullYearEligibility:true,standardEmployerEi:true}};
 const r=await fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const b=await r.json();if(!r.ok||b.status!=="shadow_only"||b.canFinalize!==false||!Number.isSafeInteger(b.netPayCents))throw Error(b.error||"calculation_unavailable");setResult(b);setPayload(body)
 }catch(e){setError(e instanceof Error?e.message:"calculation_failed")}finally{setBusy(false)}}
 return <section style={{marginBlock:12,border:"1px solid #ccd8d5",padding:12,borderRadius:12}}><h4>{row.name} · {row.month}</h4><p>Manager approved · {row.approvedAt.slice(0,10)} · Scheduled payday {row.payDate}</p>
 {!row.ready?<p role="alert">{row.schedule==="semimonthly_first_16"?"Twice-monthly payroll is not enabled yet.":"Complete the employee agreement and reviewed tax settings for the pay-date year in Employees."}</p>:<>
 <AccountingPayrollOpening token={token} language={language} person={row.personId} payDate={row.payDate} onRecorded={()=>{setFirst(false);setConfirm(false);setResult(null);setError("");setRevision(v=>v+1)}}/>
 <label><input type="checkbox" checked={first} onChange={e=>{setFirst(e.target.checked);setConfirm(false);setResult(null)}}/> First payment of year — zero prior YTD preview only (if true)</label>
 <label style={{display:"block"}}><input type="checkbox" checked={confirm} onChange={e=>{setConfirm(e.target.checked);setResult(null)}}/> Confirm actual YTD history, ordinary cash pay and unchanged reviewed employee eligibility. No special earnings or adjustments.</label>
 <button type="button" disabled={!confirm||busy} onClick={()=>void calculate()}>{busy?"Calculating…":"Calculate payroll"}</button>
 {error&&<p role="alert">{error==="payroll_opening_required"?"Import documented opening YTD above, or choose first-payment preview only if there were no prior payments.":error}</p>}
 {result&&<><div style={{background:"#f4f8f7",color:"#15372e",padding:12,marginBlock:12,borderRadius:8}}><strong>Net salary {cad(result.netPayCents)}</strong><dl>{([["Gross",result.grossCents],["Income tax",result.incomeTaxCents],["CPP",result.cppCents],["CPP2",result.cpp2Cents],["EI",result.eiCents],["Employer CPP",result.employerCppCents],["Employer CPP2",result.employerCpp2Cents],["Employer EI",result.employerEiCents],["CRA liability",result.craRemittanceCents]] as const).map(([k,v])=><div key={k} style={{display:"flex",justifyContent:"space-between",gap:8}}><dt>{k}</dt><dd>{cad(v)}</dd></div>)}</dl></div>
 {result.operational&&payload?<AccountingPayrollPrepare key={result.operational.calculationHash} token={token} language={language} month={row.month} plan={result.operational} payload={payload} onPrepared={()=>setRevision(v=>v+1)}/>:<p>Preview only; no payroll or accounting document is saved.</p>}</>}
 </>}
 <AccountingPayrollOperation token={token} language={language} person={row.personId} month={row.month} revision={revision}/>
 </section>
}
