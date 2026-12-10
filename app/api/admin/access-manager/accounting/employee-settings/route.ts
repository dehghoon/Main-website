import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money=(n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=100000000000;
export async function GET(req:NextRequest){
 try{const {db}=await requireAccountingOwner(req.headers.get("authorization"));
 const [p,w,s,l]=await Promise.all([db.from("profiles").select("id,full_name,email,role").order("full_name"),db.from("payroll_workers").select("id,profile_id,employment_kind,start_date,active,payroll_compensation_versions(*)"),db.from("employee_payroll_settings").select("*"),db.from("employee_lifecycle").select("profile_id,state")]);
 if(p.error||w.error||s.error||l.error)throw Error("employee_settings_unavailable");
 const defaultManager=p.data.find(x=>x.email?.toLowerCase()==="dehghani.pmp@gmail.com"&&["manager","admin"].includes(x.role));
 if(!defaultManager)throw Error("default_manager_missing");
 return json({profiles:p.data,workers:w.data,settings:s.data,defaultManagerId:defaultManager.id,lifecycle:l.data});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
export async function POST(req:NextRequest){
 try{const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));
 const raw=await req.text();if(raw.length>10000)return json({error:"invalid_settings"},400);let b:any;try{b=JSON.parse(raw)}catch{return json({error:"invalid_settings"},400)}
 if(!uuid.test(b.profileId??"")||!uuid.test(b.managerId??"")||b.schedule!=="monthly_first"||b.confirm!==true)return json({error:"invalid_settings"},400);
 const blocked=await db.from("employee_lifecycle").select("profile_id").in("profile_id",[b.profileId,b.managerId]);if(blocked.error||blocked.data.length)return json({error:"employee_inactive"},409);
 const [p,m]=await Promise.all([db.from("profiles").select("id").eq("id",b.profileId).maybeSingle(),db.from("profiles").select("id,role").eq("id",b.managerId).maybeSingle()]);
 if(p.error||m.error||!p.data||!m.data||!["manager","admin"].includes(m.data.role))return json({error:"invalid_manager_or_employee"},400);
 const au=await db.auth.admin.getUserById(b.managerId);if(au.error||!au.data.user?.email_confirmed_at)return json({error:"manager_not_verified"},400);
 let tax=null;let cpp=null,ei=null,exemption=null;
 if(b.tax!=null){
 const t=b.tax;
 if(![2026,2027].includes(t.year)||t.reviewed!==true||t.ordinaryOption1Only!==true||!["basic","explicit"].includes(t.federalMode)||!["basic","explicit"].includes(t.ontarioMode)||!money(t.federalClaimCents)||!money(t.ontarioClaimCents)||!money(t.additionalTaxCents)||t.federalMode==="basic"&&t.federalClaimCents!==0||t.ontarioMode==="basic"&&t.ontarioClaimCents!==0||![t.disabledDependants,t.dependantsUnder19].every(n=>Number.isInteger(n)&&n>=0&&n<=30)||typeof t.reference!=="string"||t.reference.trim().length<3||t.reference.length>200||!["subject","exempt"].includes(b.cpp)||!["subject","exempt"].includes(b.ei))return json({error:"invalid_tax_profile"},400);
 if((b.cpp==="exempt"||b.ei==="exempt")&&(typeof b.exemption!=="string"||b.exemption.trim().length<3||b.exemption.length>200))return json({error:"exemption_evidence_required"},400);
 tax={year:t.year,reviewed:true,ordinaryOption1Only:true,reference:t.reference.trim(),federalMode:t.federalMode,federalClaimCents:t.federalClaimCents,ontarioMode:t.ontarioMode,ontarioClaimCents:t.ontarioClaimCents,disabledDependants:t.disabledDependants,dependantsUnder19:t.dependantsUnder19,additionalTaxCents:t.additionalTaxCents};cpp=b.cpp;ei=b.ei;exemption=b.exemption??null;
 }
 const values={profile_id:b.profileId,manager_id:b.managerId,pay_schedule:b.schedule,updated_by:user.id,updated_at:new Date().toISOString(),...(tax?{tax_profile:tax,cpp_status:cpp,ei_status:ei,exemption_reference:exemption}:{})};
 const saved=await db.from("employee_payroll_settings").upsert(values,{onConflict:"profile_id"}).select("profile_id").single();
 if(saved.error||saved.data?.profile_id!==b.profileId)throw Error("settings_save_unconfirmed");
 return json({status:"saved"});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
