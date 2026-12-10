"use client";
import {useState} from "react";
type Plan={calculationHash:string;pdocRequired:boolean;priorRecorded:number};
const fields=[["incomeTaxCents","Income tax / مالیات"],["cppCents","CPP"],["cpp2Cents","CPP2"],["eiCents","EI"],["employerCppCents","Employer CPP"],["employerCpp2Cents","Employer CPP2"],["employerEiCents","Employer EI"]] as const;
function cents(v:string){if(!/^\d{1,9}(\.\d{1,2})?$/.test(v.trim()))throw Error("invalid_money");const [a,b=""]=v.trim().split(".");return Number(a)*100+Number(b.padEnd(2,"0"))}
export default function AccountingPayrollPrepare({token,language,month,plan,payload,onPrepared}:{token:string;language:"en"|"fa";month:string;plan:Plan;payload:Record<string,unknown>;onPrepared?:()=>void}){
 const t=(en:string,fa:string)=>language==="fa"?fa:en;
 const [values,setValues]=useState<Record<string,string>>({}),[ref,setRef]=useState(""),[checked,setChecked]=useState(false),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const ready=confirmed&&(!plan.pdocRequired||(checked&&ref.trim().length>=3&&fields.every(([k])=>values[k]?.trim())));
 async function prepare(){if(!ready||busy)return;setBusy(true);setMessage("");
 try{const pdoc=plan.pdocRequired?{reviewed:checked,reference:ref,amounts:Object.fromEntries(fields.map(([k])=>[k,cents(values[k])]))}:null;
 const r=await fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({...payload,action:"automatic_prepare",confirmPrepare:true,calculationHash:plan.calculationHash,pdoc})});
 if(!r.ok){const b=await r.json();throw Error(b.error??"prepare_failed")}
 if(!r.headers.get("X-Linkoteq-Payroll-Event-Id")||!r.headers.get("X-Linkoteq-Journal-Draft-Id")||!r.headers.get("content-type")?.includes("application/pdf"))throw Error("prepare_unconfirmed");
 const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="linkoteq-payroll-draft-"+month+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 setConfirmed(false);setMessage(t("Draft saved. Issue and post the payroll journal in the next section, then record actual payment only after it occurs.","پیش‌نویس ذخیره شد؛ در بخش بعد سند حقوق را قطعی کنید و فقط پس از پرداخت واقعی آن را ثبت کنید."));onPrepared?.();
 }catch(e){setMessage(t("Preparation not confirmed: ","تهیه سند تأیید نشد: ")+(e instanceof Error?e.message:"unknown_error"))}finally{setBusy(false)}}
 const changed=()=>{setChecked(false);setConfirmed(false)};
 return <fieldset disabled={busy} style={{border:"1px solid #aaa",padding:10,minWidth:0}}>
 <legend>{t("Owner review — unpaid draft","بازبینی مالک — پیش‌نویس پرداخت‌نشده")}</legend>
 <p>{t("Recorded automatic payments this year: ","تعداد پرداخت‌های خودکار ثبت‌شده امسال: ")}{plan.priorRecorded}</p>
 {plan.pdocRequired&&<><p>{t("Run CRA PDOC separately for the same actual inputs. Enter all seven deduction values from that result; do not copy the preview.","PDOC را با همین ورودی‌های واقعی جداگانه اجرا کنید. هفت مبلغ کسورات را از همان نتیجه وارد کنید، نه از پیش‌نمایش.")} <a href="https://www.canada.ca/en/revenue-agency/services/e-services/digital-services-businesses/payroll-deductions-online-calculator.html" target="_blank" rel="noreferrer">CRA PDOC</a></p>
 {fields.map(([k,label])=><label key={k} style={{display:"block"}}>{label} (CAD)<input style={{display:"block",width:"100%"}} inputMode="decimal" value={values[k]??""} onChange={e=>{setValues(v=>({...v,[k]:e.target.value}));changed()}}/></label>)}
 <label>{t("Reference to actual PDOC result retained privately","مرجع نتیجه واقعی PDOC که خصوصی نگهداری می‌شود")}<input style={{display:"block",width:"100%"}} maxLength={200} value={ref} onChange={e=>{setRef(e.target.value);changed()}}/></label>
 <label><input type="checkbox" checked={checked} onChange={e=>{setChecked(e.target.checked);setConfirmed(false)}}/>{t("I independently ran PDOC and checked these exact amounts.","PDOC را مستقل اجرا و مبالغ را بررسی کردم.")}</label></>}
 <label style={{display:"block"}}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t("I approve this exact calculation for an unpaid draft only.","این محاسبه را فقط برای پیش‌نویس پرداخت‌نشده تأیید می‌کنم.")}</label>
 <button type="button" disabled={!ready||busy} onClick={()=>void prepare()}>{t("Prepare PDF + save journal draft","تهیه فیش PDF و ذخیره سند حقوق")}</button>
 {message&&<p role="status">{message}</p>}
 </fieldset>
}
