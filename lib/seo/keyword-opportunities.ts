export const weights={volume:30,position:25,relevance:20,conversion:15,difficulty:10} as const;
type Input={volume:number|null;position:number;relevance:number|null;conversion:number|null;difficulty:number|null};
const valid=(v:number|null)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
export function keywordScore(i:Input){
 const parts={volume:valid(i.volume)?Math.min(100,100*Math.log10(1+i.volume!)/Math.log10(2001)):null,
 position:valid(i.position)&&i.position>=1?(i.position<=10?45:i.position<=20?100:i.position<=30?75:i.position<=50?40:15):null,
 relevance:valid(i.relevance)&&i.relevance!<=100?i.relevance:null,
 conversion:valid(i.conversion)&&i.conversion!<=100?i.conversion:null,
 difficulty:valid(i.difficulty)&&i.difficulty!<=100?100-i.difficulty!:null};
 let lower=0,missing=0;
 for(const k of Object.keys(weights) as (keyof typeof weights)[]){const v=parts[k];if(v===null)missing+=weights[k];else lower+=v*weights[k]/100;}
 const score=missing?null:Math.round(lower);
 return {score,lower:Math.round(lower),upper:Math.round(lower+missing),coverage:100-missing,decision:score===null?'needs_evidence':score>=80?'high':score>=60?'consider':score>=40?'free_only':'defer',paidAuthorized:false};
}
export function keywordOpportunities(reports:any[],market:any[]){
 const report=reports.find(r=>Array.isArray(r.searchConsole?.data?.countryQueries28));
 const rows=report?.searchConsole?.data?.countryQueries28||[];
 const cache=market[0];
 const volumes=new Map<string,Set<number>>();
 for(const r of cache?.rows||[]){if(r.status!=='ready')continue;for(const k of r.keywords||[]){if(typeof k.keyword!=='string'||!valid(k.volume))continue;const key=r.country+'|'+k.keyword.trim().toLowerCase();const s=volumes.get(key)||new Set<number>();s.add(k.volume);volumes.set(key,s);}}
 return rows.flatMap((r:any)=>{const [page,query,country]=r.keys||[];if(typeof query!=='string'||!['can','usa'].includes(country)||!valid(r.position)||r.position<1||!valid(r.impressions)||r.impressions<1)return [];try{const u=new URL(page);if(u.origin!=='https://www.linkoteq.com'||u.search||u.hash)return [];}catch{return [];}
 const region=country==='can'?'CA':'US';const values=volumes.get(region+'|'+query.trim().toLowerCase());const volume=values?.size===1?[...values][0]:null;
 return [{page,query,country:region,position:r.position,impressions:r.impressions,clicks:r.clicks,volume,volumeDate:volume===null?null:cache?.generated_at,periodEnd:report.period_end,...keywordScore({volume,position:r.position,relevance:null,conversion:null,difficulty:null})}];
 }).sort((a:any,b:any)=>b.lower-a.lower||b.impressions-a.impressions).slice(0,100);
}
