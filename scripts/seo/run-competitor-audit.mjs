import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {collectPublicResearch} from './competitor-public-research.mjs';
const targets=JSON.parse(fs.readFileSync(new URL('./competitors.json',import.meta.url),'utf8'));
if(!Array.isArray(targets)||targets.length>11||targets.filter(t=>t.baseline).length!==1)throw Error('Invalid reviewed target list');
const dir='.competitor-audit';fs.mkdirSync(dir,{recursive:true});const pages=[];
const metrics=['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift','speed-index'];
for(const [i,target] of targets.entries()){
 const url=new URL(target.url);
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||!url.hostname.includes('.'))throw Error('Invalid reviewed target URL');
 for(const strategy of ['mobile','desktop']){
 const output=dir+'/'+i+'-'+strategy+'.json';
 try{
  execFileSync('npm',['exec','--yes','--package=lighthouse@13.6.0','--','lighthouse',url.href,'--output=json','--output-path='+output,'--only-categories=performance,accessibility,best-practices,seo','--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage','--quiet',...(strategy==='desktop'?['--preset=desktop']:[])],{timeout:180000,stdio:'inherit'});
  const r=JSON.parse(fs.readFileSync(output,'utf8'));if(r.runtimeError)throw Error('runtime_error');
  pages.push({url:target.url,strategy,scores:Object.fromEntries(Object.entries(r.categories).map(([k,v])=>[k,v.score===null?null:Math.round(v.score*100)])),metrics:Object.fromEntries(metrics.map(k=>[k,Number.isFinite(r.audits[k]?.numericValue)?r.audits[k].numericValue:null])),issues:Object.values(r.audits).filter(a=>a.score!==null&&a.score<1&&a.scoreDisplayMode!=='manual').slice(0,30).map(a=>({id:a.id,title:a.title,description:a.description.slice(0,1000),savingsMs:a.details?.overallSavingsMs||0}))});
 }catch{pages.push({url:target.url,strategy,error:'lighthouse_audit_failed'});}
 }
}
const publicResearch=await collectPublicResearch(targets);
const marketData=fs.existsSync(dir+'/market.json')?JSON.parse(fs.readFileSync(dir+'/market.json','utf8')):undefined;
fs.writeFileSync(dir+'/summary.json',JSON.stringify({schema:1,engine:'Lighthouse 13.6.0',generated_at:new Date().toISOString(),pages,publicResearch,marketData}));
if(pages.every(p=>p.error))process.exitCode=1;
