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

export type GeoAssessment={id:string;topic:string;market:GeoMarket;product_relevance:number|null;technical_readiness:number|null;commercial_value:number|null;independent_evidence:number|null;evidence_url:string;assessor_notes:string;assessed_at:string};
export const geoOpportunityWeights={citationGap:25,productRelevance:25,technicalReadiness:20,commercialValue:20,independentEvidence:10} as const;
type Factors={citationGap:number|null;productRelevance:number|null;technicalReadiness:number|null;commercialValue:number|null;independentEvidence:number|null};
export function geoOpportunityScore(factors:Factors){
 let lower=0,unknown=0;
 for(const k of Object.keys(geoOpportunityWeights) as (keyof Factors)[]){
  const n=factors[k],weight=geoOpportunityWeights[k];
  if(typeof n!=='number'||!Number.isFinite(n)||n<0||n>100)unknown+=weight;
  else lower+=weight*n/100;
 }
 const score=unknown===0?Math.round(lower):null;
 return {score,lower:Math.round(lower),upper:Math.round(lower+unknown),coverage:100-unknown,decision:score===null?'needs_evidence':score>=80?'high':score>=60?'consider':score>=40?'free_only':'defer',paidAuthorized:false};
}
export function geoOpportunitySnapshots(observations:GeoObservation[],assessments:GeoAssessment[],now=Date.now()){
 const visibility=geoVisibility(observations,now);
 return visibility.map(({topic,market,trend})=>{
  const window=trend.find(p=>p.days===28)!;
  const goodSample=window.score!==null;
  const assessment=assessments.find(x=>x.topic===topic&&x.market===market);
  const factors:Factors={
   citationGap:goodSample?100*(1-window.citations/window.samples):null,
   productRelevance:assessment?.product_relevance??null,
   technicalReadiness:assessment?.technical_readiness??null,
   commercialValue:assessment?.commercial_value??null,
   independentEvidence:assessment?.independent_evidence??null
  };
  return {topic,market,window28:window,factors,assessment:assessment?{evidenceUrl:assessment.evidence_url,notes:assessment.assessor_notes,assessedAt:assessment.assessed_at}:null,...geoOpportunityScore(factors)};
 });
}
