import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
const fixed=['https://www.linkoteq.com/','https://www.linkoteq.com/tools','https://www.linkoteq.com/blog'];
const rotating=['https://www.linkoteq.com/tools/snow-load','https://www.linkoteq.com/tools/w-section','https://www.linkoteq.com/tools/3d-model','https://www.linkoteq.com/tools/wind-load','https://www.linkoteq.com/tools/seismic','https://www.linkoteq.com/tools/2d-analysis','https://www.linkoteq.com/tools/wood-design','https://www.linkoteq.com/tools/concrete-beam','https://www.linkoteq.com/knowledge/ai-structural-engineering','https://www.linkoteq.com/learning/workbooks'];
const week=Math.floor(Date.now()/604800000);
const urls=[...fixed,rotating[week%rotating.length],rotating[(week+5)%rotating.length]];
const dir='.seo-audit';fs.mkdirSync(dir,{recursive:true});const pages=[];
for(const [i,url] of urls.entries())for(const strategy of ['mobile','desktop']){
 const output=`${dir}/${i}-${strategy}.json`;
 try{
  execFileSync('npm',['exec','--yes','--package=lighthouse@13.6.0','--','lighthouse',url,'--output=json',`--output-path=${output}`,'--only-categories=performance,accessibility,best-practices,seo','--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage','--quiet',...(strategy==='desktop'?['--preset=desktop']:[])],{timeout:180000,stdio:'inherit'});
  const r=JSON.parse(fs.readFileSync(output,'utf8'));if(r.runtimeError)throw Error('lighthouse_runtime_error');
  pages.push({url,strategy,scores:Object.fromEntries(Object.entries(r.categories).map(([k,v])=>[k,v.score===null?null:Math.round(v.score*100)])),issues:Object.values(r.audits).filter(a=>a.score!==null&&a.score<1&&a.scoreDisplayMode!=='manual').slice(0,15).map(a=>({id:a.id,title:a.title,description:a.description.slice(0,1000),savingsMs:a.details?.overallSavingsMs||0}))});
 }catch{pages.push({url,strategy,error:'lighthouse_audit_failed'});}
}
fs.writeFileSync(`${dir}/summary.json`,JSON.stringify({schema:1,generated_at:new Date().toISOString(),engine:'Lighthouse 13.6.0',pages}));
if(pages.every(p=>p.error))process.exitCode=1;
