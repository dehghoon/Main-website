// DataForSEO Labs: bounded, opt-in organic search snapshots; no automatic retries.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const targets=JSON.parse(fs.readFileSync(new URL('./competitors.json',import.meta.url),'utf8'));
const markets=[{country:'CA',location_code:2124},{country:'US',location_code:2840}];
const endpoint='https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live';
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export function parseRankedKeywords(body){
 const task=body?.tasks?.[0];
 if(body?.status_code!==20000||task?.status_code!==20000||!Array.isArray(task.result))throw Error('provider_error');
 const result=task.result[0];
 if(!result)return {organicKeywords:null,organicTraffic:null,keywords:[],cost:number(task.cost)};
 const organic=result.metrics?.organic;
 const keywords=(Array.isArray(result.items)?result.items:[]).flatMap(i=>{
  const item=i?.ranked_serp_element?.serp_item,k=i?.keyword_data;
  if(item?.type!=='organic'||typeof k?.keyword!=='string')return [];
  return [{keyword:k.keyword.slice(0,240),position:number(item.rank_group),volume:number(k.keyword_info?.search_volume)}];
 }).slice(0,100);
 return {organicKeywords:number(organic?.count),organicTraffic:number(organic?.etv),keywords,cost:number(task.cost)};
}
export async function collectMarketData({targets,enabled,login,password,fetcher=fetch}){
 const rows=[];const snapshot={source:'DataForSEO Labs',generated_at:new Date().toISOString(),status:'disabled',rows};
 if(enabled!=='true')return snapshot;
 if(!login||!password)return {...snapshot,status:'credentials_missing'};
 if(!Array.isArray(targets)||targets.length>11)return {...snapshot,status:'invalid_targets'};
 const auth='Basic '+Buffer.from(login+':'+password).toString('base64');
 snapshot.status='completed';
 let stop=false;
 for(const target of targets){
  const url=new URL(target.url),domain=url.hostname.replace(/^www\./,'');
  for(const market of markets){
   const row={url:target.url,domain,country:market.country};
   // Product-specific paths cannot be represented by a parent domain estimate.
   if(url.pathname!=='/'){rows.push({...row,status:'domain_scope_mismatch'});continue;}
   if(stop){rows.push({...row,status:'not_requested'});continue;}
   try{
    const res=await fetcher(endpoint,{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify([{target:domain,location_code:market.location_code,language_code:'en',limit:100,filters:[['ranked_serp_element.serp_item.type','=','organic']]}]),signal:AbortSignal.timeout(25000),redirect:'error'});
    if(!res.ok)throw Error('provider_http_error');
    const body=await res.json();
    rows.push({...row,status:'ready',...parseRankedKeywords(body)});
   }catch{rows.push({...row,status:'provider_error'});stop=true;snapshot.status='partial';}
  }
 }
 return snapshot;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.env.DATAFORSEO_ENABLED!=='true'||!process.env.DATAFORSEO_LOGIN||!process.env.DATAFORSEO_PASSWORD||!process.env.DATAFORSEO_REPORT_SECRET){console.log('Market data disabled or not configured');process.exit(0);}
 const sink='https://www.linkoteq.com/api/admin/access-manager/competitor-market';
 const headers={'Authorization':'Bearer '+process.env.DATAFORSEO_REPORT_SECRET,'Content-Type':'application/json'};
 const probe=await fetch(sink,{method:'HEAD',headers,redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!probe.ok)throw Error('Private report storage not available; no paid requests sent');
 const snapshot=await collectMarketData({targets,enabled:'true',login:process.env.DATAFORSEO_LOGIN,password:process.env.DATAFORSEO_PASSWORD});
 const response=await fetch(sink,{method:'POST',headers,body:JSON.stringify(snapshot),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Private report storage failed');
}
