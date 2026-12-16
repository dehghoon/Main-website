import "server-only";
import {LINKOTEQ_WAVE_BUSINESS_ID} from "./wave";
const endpoint="https://gql.waveapps.com/graphql/public";
export const sandboxName="Linkoteq API Sandbox";
export type SandboxConfig={id:string;token:string};
export function sandboxConfig(env:Record<string,string|undefined>=process.env):SandboxConfig|null{
 const id=env.WAVE_SANDBOX_BUSINESS_ID?.trim(),token=env.WAVE_SANDBOX_ACCESS_TOKEN?.trim();
 if(!id||!token)return null;
 if(id===LINKOTEQ_WAVE_BUSINESS_ID||token===env.WAVE_ACCESS_TOKEN?.trim())throw Error("sandbox_must_be_separate");
 return {id,token};
}
type Requester=(query:string,variables?:Record<string,unknown>)=>Promise<any>;
export function sandboxRequester(config:SandboxConfig):Requester{
 if(!config.id||config.id===LINKOTEQ_WAVE_BUSINESS_ID||!config.token)throw Error("sandbox_must_be_separate");
 return async(query,variables={})=>{
 const r=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},body:JSON.stringify({query,variables}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("sandbox_http_unverified");const b=await r.json();if(b?.errors?.length||!b?.data)throw Error("sandbox_response_unverified");return b.data;
 };
}
export async function inspectSandbox(config:SandboxConfig,request:Requester=sandboxRequester(config)){
 if(config.id===LINKOTEQ_WAVE_BUSINESS_ID)throw Error("sandbox_must_be_separate");
 const v=await request("query IsolatedBusiness($id:ID!){business(id:$id){id name isClassicAccounting accounts(page:1,pageSize:100){edges{node{id name}} pageInfo{currentPage totalPages}}} __type(name:\"MoneyTransactionCreateOutput\"){fields{name type{kind name ofType{kind name ofType{kind name}}}}}}",{id:config.id});
 const b=v?.business;
 if(b?.id!==config.id||b.name!==sandboxName)throw Error("sandbox_business_mismatch");
 if(b.isClassicAccounting!==false)throw Error("sandbox_accounting_mode_unverified");
 const rows=b.accounts?.edges;
 if(b.accounts?.pageInfo?.currentPage!==1||b.accounts?.pageInfo?.totalPages!==1||!Array.isArray(rows)||!rows.every((e:any)=>typeof e?.node?.id==="string"&&typeof e.node.name==="string"))throw Error("sandbox_accounts_unverified");
 const fields=v.__type?.fields;
 const success=Array.isArray(fields)&&fields.some((f:any)=>f.name==="didSucceed"&&(f.type?.name==="Boolean"||f.type?.ofType?.name==="Boolean"));
 if(!success)throw Error("sandbox_output_schema_unverified");
 return {businessName:sandboxName,businessId:config.id,accounts:rows.map((e:any)=>({id:e.node.id,name:e.node.name})) as {id:string;name:string}[],isClassicAccounting:false};
}
export function sandboxPayload(config:SandboxConfig,accounts:{id:string;name:string}[],anchor:string,expense:string,date:string,externalId:string){
 if(config.id===LINKOTEQ_WAVE_BUSINESS_ID||anchor===expense||!accounts.some(a=>a.id===anchor)||!accounts.some(a=>a.id===expense)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!externalId)throw Error("invalid_sandbox_test");
 return {businessId:config.id,externalId,date,description:"SANDBOX ONLY - payroll liability anchor experiment",notes:"Synthetic CAD 1.00, no actual employee or payment. Inspect ledger before drawing conclusions.",anchor:{accountId:anchor,amount:"1.00",direction:"DEPOSIT"},lineItems:[{accountId:expense,amount:"1.00",balance:"DEBIT",description:"Synthetic wage expense",taxes:[]}]};
}
export async function submitSandbox(config:SandboxConfig,input:ReturnType<typeof sandboxPayload>,request:Requester=sandboxRequester(config)){
 if(config.id===LINKOTEQ_WAVE_BUSINESS_ID||input.businessId!==config.id||input.anchor.amount!=="1.00"||input.anchor.direction!=="DEPOSIT"||input.lineItems.length!==1||input.lineItems[0].amount!=="1.00"||input.lineItems[0].balance!=="DEBIT")throw Error("invalid_sandbox_test");
 const b=await request("mutation IsolatedPayrollTest($input:MoneyTransactionCreateInput!){moneyTransactionCreate(input:$input){didSucceed}}",{input});
 if(b?.moneyTransactionCreate?.didSucceed===true)return "accepted_unreconciled" as const;
 if(b?.moneyTransactionCreate?.didSucceed===false)return "rejected_unreconciled" as const;
 throw Error("sandbox_write_unconfirmed");
}
