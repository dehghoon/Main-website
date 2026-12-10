import {NextRequest,NextResponse} from "next/server";
import {requireCommandCenterOwner,commandCenterError} from "@/lib/command-center/server";
const headers={"Cache-Control":"private, no-store",Vary:"Authorization"};
export const dynamic="force-dynamic";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
export async function GET(req:NextRequest){
 try{const {supabase}=await requireCommandCenterOwner(req.headers.get("authorization"));
 const [p,t,a,b]=await Promise.all([supabase.from("profiles").select("id,full_name"),supabase.from("time_entries").select("id,user_id,work_date,start_time,end_time,duration_minutes,description",{count:"exact"}).order("work_date").order("id").limit(1000),supabase.rpc("timesheet_reviewable_profiles"),supabase.rpc("timesheet_my_reviews")]);
 if(p.error||t.error||a.error||b.error||!Array.isArray(t.data)||t.count!==t.data.length||!Array.isArray(a.data)||!Array.isArray(b.data))throw Error("review_unavailable");
 return json({people:p.data,entries:t.data,reviewable:a.data,events:b.data});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
export async function POST(req:NextRequest){
 try{const {supabase}=await requireCommandCenterOwner(req.headers.get("authorization"));
 const raw=await req.text();if(raw.length>400000)return json({error:"invalid_review"},400);
 let b:any;try{b=JSON.parse(raw)}catch{return json({error:"invalid_review"},400)}
 if(!/^[0-9a-f-]{36}$/i.test(b.profileId??"")||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month??"")||!["approve","comment","reject"].includes(b.action)||typeof b.comment!=="string"||b.comment.length>1200||!Array.isArray(b.snapshot)||b.confirm!==true)return json({error:"invalid_review"},400);
 const r=await supabase.rpc("timesheet_review_month",{p_profile:b.profileId,p_start:b.month+"-01",p_action:b.action,p_comment:b.comment,p_snapshot:b.snapshot});
 if(r.error)return json({error:r.error.message},409);
 return json(r.data);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
