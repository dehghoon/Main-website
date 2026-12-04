// Public, bounded HTML observations. No authenticated sessions or private analytics.
const MAX_BYTES=1000000;
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|quot|lt|gt|#39);/gi,m=>({'&nbsp;':' ','&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>','&#39;':"'"}[m.toLowerCase()]||' ')).replace(/\s+/g,' ').trim();
const host=u=>u.hostname.toLowerCase().replace(/^www\./,'');
export function allowedPublicURL(candidate,base){
 try{const u=new URL(candidate,base);if(u.protocol!=='https:'||u.username||u.password||u.port||host(u)!==host(new URL(base)))return null;u.hash='';u.search='';return u.href;}catch{return null;}
}
const unique=(a,n)=>[...new Set(a.filter(Boolean))].slice(0,n);
const attr=(s,k)=>s.match(new RegExp('(?:^|\\s)'+k+'\\s*=\\s*["\']([^"\']*)["\']','i'))?.[1]||'';
export function parsePublicHTML(html,url){
 const body=html.replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
 const title=clean(body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]).slice(0,220);
 const description=clean([...body.matchAll(/<meta\b([^>]+)>/gi)].map(m=>m[1]).find(m=>attr(m,'name').toLowerCase()==='description')?.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1]).slice(0,400);
 const headings=unique([...body.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map(m=>clean(m[1]).slice(0,180)),18);
 const links=[...body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(m=>({url:allowedPublicURL(attr(m[1],'href'),url),label:clean(m[2]).slice(0,120)})).filter(l=>l.url&&l.url!==url);
 const pricing=links.find(l=>/\b(pricing|plans|subscriptions|purchase|buy)\b/i.test(l.label+' '+new URL(l.url).pathname));
 const products=links.find(l=>/\b(calculators?|products?|features|software|tools|modules)\b/i.test(l.label+' '+new URL(l.url).pathname)&&l.url!==pricing?.url);
 const plain=clean(body);
 const prices=unique([...plain.matchAll(/(?:\b(?:USD|CAD|US\$|CA\$)\s*|\$\s*)\d[\d,.]*(?:\s*(?:\/|per)\s*(?:month|year|mo|yr|user|seat)|\s*(?:monthly|annually|yearly))?/gi)].map(m=>plain.slice(Math.max(0,m.index-45),m.index+m[0].length+55).trim()),8);
 const topics=unique([title,description,...headings].flatMap(s=>[...s.matchAll(/\b(?:snow load|wind load|seismic|wood design|timber design|steel design|concrete design|beam calculator|column design|foundation design|structural analysis|structural design|load combinations|finite element|AISC|CSA S16|NBCC|ASCE 7|NDS|ACI 318|ETABS|SAP2000|STAAD|2D analysis|3D analysis)\b/gi)].map(m=>m[0].toLowerCase())),20);
 return {url,title,description,headings,topics,prices,pricing:pricing?.url||null,products:products?.url||null};
}
async function getPage(start,base){
 let url=start;const signal=AbortSignal.timeout(12000);
 for(let redirects=0;redirects<4;redirects++){
  const safe=allowedPublicURL(url,base);if(!safe)throw Error('outside_reviewed_host');
  const response=await fetch(safe,{redirect:'manual',signal,headers:{'User-Agent':'Linkoteq-public-competitor-audit/1.0','Accept':'text/html'}});
  if([301,302,303,307,308].includes(response.status)){url=new URL(response.headers.get('location')||'',safe).href;await response.body?.cancel();continue;}
  if(!response.ok||!response.headers.get('content-type')?.includes('text/html')||!response.body)throw Error('public_page_unavailable');
  const reader=response.body.getReader();let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES)throw Error('page_too_large');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  return parsePublicHTML(Buffer.concat(chunks).toString('utf8'),safe);
 }
 throw Error('too_many_redirects');
}
export async function collectPublicResearch(targets){
 const result=[];
 for(const target of targets){
  const pages=[];try{const first=await getPage(target.url,target.url);pages.push(first);for(const url of unique([first.pricing,first.products],2)){if(pages.some(p=>p.url===url))continue;try{pages.push(await getPage(url,target.url));}catch{}}}catch{}
  result.push({url:target.url,pages,status:pages.length?'observed':'unavailable'});
 }
 return result;
}
