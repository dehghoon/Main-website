import {NextRequest,NextResponse} from "next/server";
import {requireCommandCenterOwner,commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Authorization"};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(request:NextRequest){
 try{
  await requireCommandCenterOwner(request.headers.get("authorization"));
  const token=process.env.WAVE_ACCESS_TOKEN?.trim();
  if(!token)return json({error:"not_configured"},503);
  const response=await fetch("https://gql.waveapps.com/graphql/public",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({query:"query LinkoteqReadBusinesses { businesses(page: 1, pageSize: 10) { edges { node { id name } } } }"}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!response.ok)return json({error:"wave_http_error",upstreamStatus:response.status},502);
  const body=await response.json(),edges=body?.data?.businesses?.edges;
  if(body?.errors?.length||!Array.isArray(edges)||!edges.every((e:any)=>typeof e?.node?.id==="string"&&typeof e?.node?.name==="string"))return json({error:"wave_response_unavailable"},502);
  const selected=request.nextUrl.searchParams.get("business");
  if(selected===null)return json({businesses:edges.map((e:any)=>({name:e.node.name})),limit:10,accountMapping:false,writeEnabled:false});
  if(!/^[0-9]$/.test(selected)||!edges[Number(selected)])return json({error:"invalid_business"},400);
  const chosen=edges[Number(selected)].node;
  if(request.nextUrl.searchParams.get("name")!==chosen.name)return json({error:"business_list_changed"},409);
  const accounts=await fetch("https://gql.waveapps.com/graphql/public",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({query:"query LinkoteqReadAccounts($id: ID!) { business(id: $id) { id name accounts(page: 1, pageSize: 100) { edges { node { id name } } pageInfo { currentPage totalPages } } } }",variables:{id:chosen.id}}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!accounts.ok)return json({error:"wave_accounts_http_error",upstreamStatus:accounts.status},502);
  const result=await accounts.json(),business=result?.data?.business,rows=business?.accounts?.edges;
  if(result?.errors?.length||business?.id!==chosen.id||!Array.isArray(rows)||!rows.every((e:any)=>typeof e?.node?.id==="string"&&typeof e?.node?.name==="string"))return json({error:"wave_accounts_query_unverified"},502);
  return json({businessName:chosen.name,accounts:rows.map((e:any)=>({name:e.node.name})),pageInfo:business.accounts.pageInfo,writeEnabled:false,accountMapping:false});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
