import {validateCopy} from './policy';
import type {MediaKind} from './policy';
export const newsDestinations=['instagram','facebook','linkedin'] as const;
export type NewsDestination=typeof newsDestinations[number];
export type BatchCopy={description:string;hashtags:string};
export type BatchResult={platform:NewsDestination;status:string;error?:string};
export async function publishNewsBatch(input:{kind:MediaKind;approved:boolean;copies:Partial<Record<NewsDestination,BatchCopy>>},handlers:{
 state:(platform:NewsDestination)=>Promise<string|null>;
 prepare:(platform:NewsDestination,copy:BatchCopy)=>Promise<string|null>;
 publish:(id:string)=>Promise<{status:string;error?:string}>;
}):Promise<BatchResult[]>{
 if(input.approved!==true)throw Error('publish_approval_required');
 if(!['image','video'].includes(input.kind))throw Error('invalid_destination');
 const states=await Promise.all(newsDestinations.map(async platform=>({platform,status:await handlers.state(platform)})));
 // Validate every eligible destination before initiating any provider request.
 for(const {platform,status} of states){if(status&&status!=='draft')continue;const copy=input.copies?.[platform];if(!copy||typeof copy.description!=='string'||typeof copy.hashtags!=='string')throw Error('invalid_batch_copy');validateCopy(platform,copy.description,copy.hashtags);}
 const prepared=await Promise.all(states.map(async({platform,status})=>{
 if(status&&status!=='draft')return {platform,status,id:null};
 try{const id=await handlers.prepare(platform,input.copies[platform]!);return {platform,status:id?'prepared':'changed_refresh_required',id};}
 catch{return {platform,status:'draft_save_failed',id:null};}
 }));
 return Promise.all(prepared.map(async item=>{
 if(!item.id)return {platform:item.platform,status:item.status||'changed_refresh_required'};
 try{return {platform:item.platform,...await handlers.publish(item.id)};}
 catch{return {platform:item.platform,status:'unknown',error:'publish_result_unavailable_refresh'};}
 }));
}
