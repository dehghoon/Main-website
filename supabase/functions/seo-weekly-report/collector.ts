export type Result={status:'ready'|'needs_connection'|'unavailable';data?:Record<string,any>;error?:string};
export type Recommendation={priority:'high'|'medium'|'low';source:string;title:string;action:string;evidence:string};
export const auditUrls=['https://www.linkoteq.com/','https://www.linkoteq.com/tools','https://www.linkoteq.com/blog','https://www.linkoteq.com/tools/snow-load','https://www.linkoteq.com/tools/w-section'];
export function periods(now=new Date()){
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const part=(n:string)=>local.find(p=>p.type===n)!.value;
 const d=new Date(`${part('year')}-${part('month')}-${part('day')}T12:00:00Z`);
 const day=(offset:number)=>new Date(d.getTime()+offset*86400000).toISOString().slice(0,10);
 // Common seven-day window ends three days ago to reduce Search Console freshness differences.
 return {start:day(-9),end:day(-3),previousStart:day(-16),previousEnd:day(-10)};
}
export function change(current:number,previous:number){return previous===0?null:(current-previous)/previous*100;}
export function configuration(get:(key:string)=>string|undefined){
 return {serviceAccount:get('SEO_GOOGLE_SERVICE_ACCOUNT_JSON')||'',clientId:get('SEO_GOOGLE_CLIENT_ID')||'',clientSecret:get('SEO_GOOGLE_CLIENT_SECRET')||'',refreshToken:get('SEO_GOOGLE_REFRESH_TOKEN')||'',businessRefreshToken:get('SEO_BUSINESS_REFRESH_TOKEN')||'',businessLocation:get('SEO_BUSINESS_LOCATION')||'',property:get('SEO_GA4_PROPERTY_ID')||'561630872',site:'sc-domain:linkoteq.com'};
}
export type Config=ReturnType<typeof configuration>;
export function connectionStatus(c:Config){const google=!!c.serviceAccount||!!(c.clientId&&c.clientSecret&&c.refreshToken);return {ga4:{configured:google,resource:c.property},searchConsole:{configured:google,resource:c.site},business:{configured:!!(c.clientId&&c.clientSecret&&c.businessRefreshToken&&/^locations\/\d+$/.test(c.businessLocation)),resource:c.businessLocation||null}};}
export class Collector {
 constructor(private c:Config,private request:typeof fetch=fetch){}
 private async json(url:string,token:string,body?:unknown){
  const r=await this.request(url,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(25000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok||data?.error)throw Error(r.status===401?'google_reconnect_required':r.status===403?'google_permission_or_api_disabled':r.status===429?'google_quota_exceeded':'google_request_failed');
  return data;
 }
 private async token(business=false){
  const refresh=business?this.c.businessRefreshToken:this.c.refreshToken;
  let body:URLSearchParams;
  if(!business&&this.c.serviceAccount){
   const sa=JSON.parse(this.c.serviceAccount);
   if(sa.type!=='service_account'||typeof sa.client_email!=='string'||typeof sa.private_key!=='string')throw Error('google_credentials_invalid');
   const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
   const enc=(v:unknown)=>b64(new TextEncoder().encode(JSON.stringify(v)));
   const now=Math.floor(Date.now()/1000),unsigned=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:sa.client_email,scope:'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
   const pem=sa.private_key.replace(/-----[^-]+-----|\s/g,'');
   const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),v=>v.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
   const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(unsigned));
   body=new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+b64(new Uint8Array(signature))});
  }else{
   if(!this.c.clientId||!this.c.clientSecret||!refresh)throw Error('needs_connection');
   body=new URLSearchParams({grant_type:'refresh_token',client_id:this.c.clientId,client_secret:this.c.clientSecret,refresh_token:refresh});
  }
  const r=await this.request('https://oauth2.googleapis.com/token',{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(15000)});
  const data=await r.json().catch(()=>null);if(!r.ok||typeof data?.access_token!=='string')throw Error('google_reconnect_required');return data.access_token as string;
 }
 async google(now=new Date()):Promise<Record<string,Result>>{
  const w=periods(now),status=connectionStatus(this.c);let token:string|undefined,tokenError:string|undefined;
  if(status.ga4.configured)try{token=await this.token();}catch(e){tokenError=e instanceof Error?e.message:'google_request_failed';}
  const run=async(configured:boolean,fn:()=>Promise<Record<string,any>>):Promise<Result>=>{if(!configured)return {status:'needs_connection'};try{return {status:'ready',data:await fn()};}catch(e){return {status:'unavailable',error:e instanceof Error&&/^(google_[a-z_]+|needs_connection)$/.test(e.message)?e.message:'google_request_failed'};}};
  const needToken=()=>{if(!token)throw Error(tokenError||'google_reconnect_required');return token;};
  const ga4=run(status.ga4.configured,async()=>{
   if(!/^\d+$/.test(this.c.property))throw Error('google_resource_invalid');
   const report=async(startDate:string,endDate:string,dimensions:string[]=[])=>this.json('https://analyticsdata.googleapis.com/v1beta/properties/'+this.c.property+':runReport',needToken(),{dateRanges:[{startDate,endDate}],metrics:['sessions','activeUsers','engagedSessions','keyEvents'].map(name=>({name})),...(dimensions.length?{dimensions:dimensions.map(name=>({name})),limit:20,orderBys:[{metric:{metricName:'sessions'},desc:true}]}:{})});
   const [current,previous,channels,pages]=await Promise.all([report(w.start,w.end),report(w.previousStart,w.previousEnd),report(w.start,w.end,['sessionDefaultChannelGroup']),report(w.start,w.end,['pagePath'])]);
   const values=(r:any)=>Object.fromEntries((r.metricHeaders||[]).map((h:any,i:number)=>[h.name,r.rows?.[0]?.metricValues?.[i]?.value===undefined?null:Number(r.rows[0].metricValues[i].value)]));
   const rows=(r:any)=>(r.rows||[]).map((v:any)=>({label:v.dimensionValues?.[0]?.value,...Object.fromEntries(r.metricHeaders.map((h:any,i:number)=>[h.name,Number(v.metricValues?.[i]?.value||0)]))}));
   return {property:this.c.property,current:values(current),previous:values(previous),channels:rows(channels),pages:rows(pages),dataQuality:current.metadata||{}};
  });
  const searchConsole=run(status.searchConsole.configured,async()=>{
   const report=(startDate:string,endDate:string,dimensions:string[]=[])=>this.json('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(this.c.site)+'/searchAnalytics/query',needToken(),{startDate,endDate,dimensions,rowLimit:dimensions.includes('page')?1000:50,dataState:'final',type:'web'});
   const [current,previous,queries,pages,pageQueries,pages28,pages90,countryQueries]=await Promise.all([report(w.start,w.end),report(w.previousStart,w.previousEnd),report(w.start,w.end,['query']),report(w.start,w.end,['page']),report(w.start,w.end,['page','query']).catch(()=>null),report(new Date(Date.parse(w.end)-27*86400000).toISOString().slice(0,10),w.end,['page']).catch(()=>null),report(new Date(Date.parse(w.end)-89*86400000).toISOString().slice(0,10),w.end,['page']).catch(()=>null),report(new Date(Date.parse(w.end)-27*86400000).toISOString().slice(0,10),w.end,['page','query','country']).catch(()=>null)]);
   return {site:this.c.site,current:current.rows?.[0]||{clicks:null,impressions:null,ctr:null,position:null},previous:previous.rows?.[0]||{clicks:null,impressions:null,ctr:null,position:null},queries:queries.rows||[],pages:pages.rows||[],pageQueries:pageQueries?.rows??null,pages28:pages28?.rows??null,pages90:pages90?.rows??null,countryQueries28:countryQueries?.rows?.filter((r:any)=>['can','usa'].includes(r.keys?.[2]))??null,limits:{pageRows:1000,queryRows:50,partialWhenLimitReached:true},note:'Top query/page rows can omit anonymized and long-tail traffic; averages are provider values, never summed.'};
  });
  const business=run(status.business.configured,async()=>{
   const token=await this.token(true),metrics=['BUSINESS_IMPRESSIONS_DESKTOP_MAPS','BUSINESS_IMPRESSIONS_DESKTOP_SEARCH','BUSINESS_IMPRESSIONS_MOBILE_MAPS','BUSINESS_IMPRESSIONS_MOBILE_SEARCH','WEBSITE_CLICKS','CALL_CLICKS','BUSINESS_DIRECTION_REQUESTS'];
   const report=async(start:string,end:string)=>{
    const u=new URL('https://businessprofileperformance.googleapis.com/v1/'+this.c.businessLocation+':fetchMultiDailyMetricsTimeSeries');for(const metric of metrics)u.searchParams.append('dailyMetrics',metric);
    for(const [name,date] of [['startDate',start],['endDate',end]]){const [year,month,day]=date.split('-');for(const [k,v] of Object.entries({year,month,day}))u.searchParams.set('dailyRange.'+name+'.'+k,String(Number(v)));}
    const data=await this.json(u.href,token);const totals:Record<string,number>={};for(const multi of data.multiDailyMetricTimeSeries||[])for(const series of multi.dailyMetricTimeSeries||[]){totals[series.dailyMetric]=(series.timeSeries?.datedValues||[]).reduce((sum:number,v:any)=>sum+Number(v.value||0),0);}return totals;
   };return {location:this.c.businessLocation,current:await report(w.start,w.end),previous:await report(w.previousStart,w.previousEnd)};
  });
  const result=await Promise.all([ga4,searchConsole,business]);return {ga4:result[0],searchConsole:result[1],business:result[2]};
 }
 async technical():Promise<Result>{
  const urls=new Set(auditUrls);
  let discovery='baseline_only';
  try {
   const sitemap=await this.request('https://www.linkoteq.com/sitemap.xml',{redirect:'error',signal:AbortSignal.timeout(12000)});
   if(sitemap.ok){const xml=(await sitemap.text()).slice(0,2000000);for(const m of xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)){try{const u=new URL(m[1].trim());if(u.origin==='https://www.linkoteq.com'&&!u.search&&!u.hash&&/^\/(?:tools|learning|knowledge|blog|news)(?:\/|$)/.test(u.pathname))urls.add(u.href);}catch{continue;}}discovery='sitemap';}
  }catch{}
  const rotating=[...urls].filter(url=>!auditUrls.includes(url));
  const rotationWeek=Math.floor(Date.now()/604800000);
  const offset=rotating.length?(rotationWeek*24)%rotating.length:0;
  const selected=[...auditUrls,...Array.from({length:Math.min(24,rotating.length)},(_,i)=>rotating[(offset+i)%rotating.length])];
  const pages: any[]=[];
  const check=async (url:string)=>{try{
   const r=await this.request(url,{redirect:'error',signal:AbortSignal.timeout(18000)});const html=(await r.text()).slice(0,2000000);
   const title=/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim()||'';
   const meta=/<meta\b[^>]*\bname=["']description["'][^>]*>/i.exec(html)?.[0]||'';
   const description=/\bcontent=["']([^"']*)["']/i.exec(meta)?.[1]||'';
   const canonical=/<link\b[^>]*\brel=["']canonical["'][^>]*>/i.exec(html)?.[0]||'';
   const issues:string[]=[];if(!r.ok)issues.push('http_'+r.status);if(!title)issues.push('missing_title');if(!description)issues.push('missing_description');if(!canonical)issues.push('missing_canonical');if(!/<h1\b/i.test(html))issues.push('missing_h1');
   const tags=html.match(/<img\b[^>]*>/gi)||[];
   const missingAlt=tags.filter(t=>! /\balt\s*=\s*["']/i.test(t)).length;
   if(missingAlt)issues.push('missing_image_alt:'+missingAlt);
   if(!/<meta\b[^>]*property=["']og:title["']/i.test(html))issues.push('missing_og_title');
   if(!/<meta\b[^>]*property=["']og:image["']/i.test(html))issues.push('missing_og_image');
   return {url,status:r.status,title,description,issues};
  }catch{return {url,status:null,title:'',description:'',issues:['page_unavailable']};}};
  for(let i=0;i<selected.length;i+=12)pages.push(...await Promise.all(selected.slice(i,i+12).map(check)));
  return {status:'ready',data:{pages,discovery,discovered:urls.size,checked:pages.length,rotationWeek,remainingThisRun:Math.max(0,urls.size-pages.length),method:'Server HTML checks; not a Lighthouse score or a ranking forecast.'}};
 }
}
export function recommendations(sources:Record<string,Result>):Recommendation[]{
 const items:Recommendation[]=[];
 for(const [source,r] of Object.entries(sources)){if(r.status!=='ready')items.push({priority:'high',source,title:'تکمیل اتصال منبع',action:'مجوز و تنظیمات اتصال این منبع را بررسی کنید.',evidence:r.error||r.status});}
 const g=sources.searchConsole?.data;
 if(g){for(const q of (g.queries||[]).filter((q:any)=>q.impressions>=50&&q.position>=4&&q.position<=20&&q.ctr<0.03).slice(0,5))items.push({priority:'medium',source:'searchConsole',title:'فرصت بهبود عنوان و توضیح نتیجهٔ جستجو',action:'عنوان و توضیح صفحهٔ مرتبط با این عبارت را با نیاز مخاطب تطبیق دهید؛ سپس CTR را دوباره مقایسه کنید.',evidence:String(q.keys?.[0])+' · impressions='+q.impressions+' · CTR='+q.ctr+' · position='+q.position});
 if(typeof g.current.clicks==='number'&&g.previous.clicks>0&&g.current.clicks<g.previous.clicks*.8)items.push({priority:'high',source:'searchConsole',title:'افت کلیک جستجو نسبت به هفتهٔ قبل',action:'صفحات و عبارت‌های افت‌کرده را بررسی کنید؛ این افت به‌تنهایی علت را مشخص نمی‌کند.',evidence:g.previous.clicks+' → '+g.current.clicks});}
 for(const p of sources.technical?.data?.pages||[])if(p.issues.length)items.push({priority:'high',source:'technical',title:'بررسی فنی صفحه',action:'خطاهای ثبت‌شدهٔ صفحه را اصلاح و دوباره آزمایش کنید.',evidence:p.url+' · '+p.issues.join(', ')});
 return items;
}
