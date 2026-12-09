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
  return json({businesses:edges.map((e:any)=>({name:e.node.name})),limit:10,accountMapping:false,writeEnabled:false});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
