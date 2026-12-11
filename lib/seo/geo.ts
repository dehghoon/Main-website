export type GeoEngine='chatgpt'|'perplexity'|'google_ai'|'gemini'|'claude'|'other';
export type GeoMarket='CA'|'US';
export type GeoObservation={id:string;topic:string;query_text:string;engine:GeoEngine;market:GeoMarket;mention_found:boolean;citation_found:boolean;citation_url:string|null;evidence_url:string;observed_at:string;source:'manual_owner'};
const topics=['NBCC 2020 roof snow load','CSA S16 W-section verification','PDF to structural model'] as const;
export const geoTopics:readonly string[]=topics;
export const geoEngines:readonly GeoEngine[]=['chatgpt','perplexity','google_ai','gemini','claude','other'];
export const geoMarkets:readonly GeoMarket[]=['CA','US'];
const day=86400000;
/** Visibility of the manually audited sample, NOT population-level AI search share. */
export function geoVisibility(rows:GeoObservation[],now=Date.now()){
 const groups=new Set<string>([...topics,...rows.map(r=>r.topic)]);
 return [...groups].sort().flatMap(topic=>geoMarkets.map(market=>{
  const byTopic=rows.filter(r=>r.topic===topic&&r.market===market&&Number.isFinite(Date.parse(r.observed_at)));
  const trend=[7,28,90].map(days=>{
   const sample=byTopic.filter(r=>{const age=now-Date.parse(r.observed_at);return age>=0&&age<=days*day;});
   const n=sample.length,engines=new Set(sample.map(x=>x.engine)).size,queries=new Set(sample.map(x=>x.query_text.toLocaleLowerCase('en'))).size;
   const mentions=sample.filter(x=>x.mention_found).length,citations=sample.filter(x=>x.citation_found).length;
   // A minimum diverse sample is necessary before publishing a number. Selection bias remains.
   const sufficient=n>=3&&engines>=2&&queries>=2;
   return {days,samples:n,engines,queries,mentions,citations,score:sufficient?Math.round(100*(.6*mentions/n+.4*citations/n)):null};
  });
  return {topic,market,trend};
 }));
}
