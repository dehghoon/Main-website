import "server-only";
export const LINKOTEQ_WAVE_BUSINESS_ID="QnVzaW5lc3M6OTZkMzliYjYtNTQ1OC00YTA2LWIyNWYtNWFmOTdiYzAxM2M5";
const endpoint="https://gql.waveapps.com/graphql/public";
export async function waveRequest(query:string,variables:Record<string,unknown>={}){
 const token=process.env.WAVE_ACCESS_TOKEN?.trim();
 if(!token)throw Error("wave_not_configured");
 const response=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({query,variables}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error("wave_http_error");
 const body=await response.json();
 if(body?.error||body?.errors?.length||!body?.data)throw Error("wave_response_unverified");
 return body.data;
}
export async function readLinkoteqWave(){
 const data=await waveRequest("query LinkoteqOwnerRead($id:ID!){business(id:$id){id name accounts(page:1,pageSize:100){edges{node{id name}} pageInfo{currentPage totalPages}} customers{edges{node{id name}}} products{edges{node{id name isSold isBought}}} invoices{edges{node{id invoiceNumber status title}}}}",{id:LINKOTEQ_WAVE_BUSINESS_ID});
 const b=data.business;
 if(b?.id!==LINKOTEQ_WAVE_BUSINESS_ID||b?.name!=="Linkoteq")throw Error("wave_business_mismatch");
 function rows(connection:any){if(!Array.isArray(connection?.edges)||!connection.edges.every((e:any)=>typeof e?.node?.id==="string"))throw Error("wave_response_unverified");return connection.edges.map((e:any)=>e.node)}
 const accounts=rows(b.accounts);
 if(b.accounts.pageInfo?.currentPage!==1||b.accounts.pageInfo?.totalPages!==1)throw Error("wave_account_pagination_required");
 if(!accounts.every((a:any)=>typeof a.name==="string"))throw Error("wave_response_unverified");
 const customers=rows(b.customers),products=rows(b.products),invoices=rows(b.invoices);
 return {businessName:b.name,accounts,customers,products:products.filter((p:any)=>p.isSold===true),invoices};
}
export function validateInvoiceDraft(b:any){
 const date=(s:any)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 if(!b||!date(b.invoiceDate)||!date(b.dueDate)||b.dueDate<b.invoiceDate||typeof b.customerId!=="string"||!b.customerId||b.customerId.length>256||typeof b.productId!=="string"||!b.productId||b.productId.length>256||typeof b.description!=="string"||!b.description.trim()||b.description.length>500||!Number.isSafeInteger(b.amountCents)||b.amountCents<1||b.amountCents>100000000)return null;
 return {customerId:b.customerId,productId:b.productId,invoiceDate:b.invoiceDate,dueDate:b.dueDate,description:b.description.trim(),amountCents:b.amountCents};
}
export function invoiceInput(d:NonNullable<ReturnType<typeof validateInvoiceDraft>>,number:string){
 return {businessId:LINKOTEQ_WAVE_BUSINESS_ID,customerId:d.customerId,status:"DRAFT",currency:"CAD",invoiceNumber:number,invoiceDate:d.invoiceDate,dueDate:d.dueDate,memo:d.description,items:[{productId:d.productId,description:d.description,quantity:"1",unitPrice:(d.amountCents/100).toFixed(2),taxes:[]}]};
}
