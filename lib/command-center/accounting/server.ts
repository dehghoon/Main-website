import "server-only";
import {createClient} from "@supabase/supabase-js";
import {requireCommandCenterOwner} from "@/lib/command-center/server";
export const accountingHeaders={"Cache-Control":"private, no-store",Vary:"Authorization"};
export async function requireAccountingOwner(authorization:string|null){
 const {user,supabase}=await requireCommandCenterOwner(authorization);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(url?.replace(/\/$/,"")!=="https://xssiwlwlsyxrwdbninqe.supabase.co"||!key)throw Error("accounting_backend_unavailable");
 const grant=await supabase.from("accounting_role_grants").select("role").eq("user_id",user.id).eq("role","owner").maybeSingle();
 if(grant.error)throw Error("accounting_grant_unavailable");
 if(!grant.data)throw Error("forbidden");
 const db=createClient(url!,key,{auth:{persistSession:false,autoRefreshToken:false}});
 return {user,db};
}
