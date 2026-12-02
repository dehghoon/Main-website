// Run only on demand inside the deployment environment. Never print credentials.

const token=process.env.LINKOTEQ_ORG_GITHUB_TOKEN || process.env.GPT7_GITHUB_TOKEN;
const output={check:'linkoteq-org-token',tokenConfigured:!!token,tokenKind:token?.startsWith('github_pat_')?'fine-grained':token?.startsWith('ghp_')?'classic':'other',results:[]};
if(token){for(const name of ['linkoteq-drawing-reconstruction','linkoteq-structural-detection']){
const repo='Linko-teq/'+name,base='https://api.github.com/repos/'+repo;
const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
const req=(path,method='GET',body)=>fetch(base+path,{method,headers,signal:AbortSignal.timeout(12000),...(body?{body:JSON.stringify(body)}:{})});
const r={repo};output.results.push(r);
try{
const meta=await req('');r.metadataStatus=meta.status;
const scopes=meta.headers.get('x-oauth-scopes');r.privateRepoScope=scopes===null?null:scopes.split(',').map(x=>x.trim()).includes('repo');
if(!meta.ok)continue;
const info=await meta.json();r.private=info.private;
const ref=await req('/git/ref/heads/'+encodeURIComponent(info.default_branch));r.refStatus=ref.status;if(!ref.ok)continue;
const head=(await ref.json()).object.sha;
const branch='diagnostics/org-access-'+Date.now();
const create=await req('/git/refs','POST',{ref:'refs/heads/'+branch,sha:head});r.writeStatus=create.status;
if(create.ok){
const verify=await req('/git/ref/heads/'+encodeURIComponent(branch));
if(verify.ok&&(await verify.json()).object.sha===head){
const del=await req('/git/refs/heads/'+encodeURIComponent(branch),'DELETE');r.cleanupStatus=del.status;if(!del.ok)r.remainingBranch=branch;
}else{r.cleanupStatus='revision_changed';r.remainingBranch=branch;}
}
}catch(e){r.error=e.name==='TimeoutError'?'timeout':'request_failed';}
}}
console.log('LINKOTEQ_ORG_ACCESS_REPORT '+JSON.stringify(output));