import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 try{
 const {db}=await requireAccountingOwner(req.headers.get("authorization"));
 const [r,p,w,s]=await Promise.all([
 db.from("timesheet_manager_review_events").select("profile_id,period_start,approval_id,created_at").eq("action","approve").order("period_start",{ascending:false}).limit(1000),
 db.from("profiles").select("id,full_name"),
 db.from("payroll_workers").select("profile_id,employment_kind,active,classification_reviewed,province_of_employment,start_date,end_date,payroll_compensation_versions(effective_from,effective_to,basis)"),
 db.from("employee_payroll_settings").select("profile_id,pay_schedule,tax_profile,cpp_status,ei_status")
 ]);
 if(r.error||p.error||w.error||s.error||r.data.length>=1000)throw Error("payroll_queue_unavailable");
 const rows=r.data.flatMap(x=>{const person=p.data.find(y=>y.id===x.profile_id),worker=w.data.find(y=>y.profile_id===x.profile_id),settings=s.data.find(y=>y.profile_id===x.profile_id);if(!person)return [];
 const month=x.period_start.slice(0,7),payDate=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10);
 const missing:string[]=[];
 const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 const agreements=worker?.payroll_compensation_versions?.filter((c:{effective_from:string;effective_to:string|null;basis:string})=>c.effective_from<=x.period_start&&(!c.effective_to||c.effective_to>=end)&&["annual_salary","hourly"].includes(c.basis))??[];
 if(!worker||!worker.active||!worker.classification_reviewed||worker.province_of_employment!=="ON"||!["full_time","part_time"].includes(worker.employment_kind)||worker.start_date>x.period_start||(worker.end_date&&worker.end_date<end)||agreements.length!==1)missing.push("Valid employee agreement for the full work month");
 if(settings?.pay_schedule!=="monthly_first")missing.push("Monthly pay schedule");
 if(settings?.tax_profile?.year!==Number(payDate.slice(0,4))||settings?.tax_profile?.reviewed!==true)missing.push("Reviewed TD1 and TD1ON for "+payDate.slice(0,4));
 if(!settings?.cpp_status)missing.push("CPP pensionability");
 if(!settings?.ei_status)missing.push("EI insurability");
 return [{personId:person.id,name:person.full_name,month,payDate,approvedAt:x.created_at,kind:worker?.employment_kind??null,ready:missing.length===0,missing,schedule:settings?.pay_schedule??null}];});
 return NextResponse.json({rows},{headers});
 }catch(e){const r=commandCenterError(e);return NextResponse.json({error:r.error},{status:r.status,headers})}
}
