import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {getWorkbook} from './catalog';
import {publicSocialUrl} from '@/lib/seo/workflows';
export async function publishedTutorials(workbookId?:string){
 const root=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!root||!key)return [];
 const db=createClient(root,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const q=db.from('workbook_tutorial_drafts').select('id,title,workbook_id,workbook_tutorial_dispatches(platform,external_post_url,status)').eq('status','approved');
 const {data,error}=await (workbookId?q.eq('workbook_id',workbookId):q).order('week_start',{ascending:false});
 if(error||!data)return [];
 return data.flatMap(t=>{
  if(!getWorkbook(t.workbook_id))return [];
  const links=(t.workbook_tutorial_dispatches||[]).flatMap(d=>{
   const url=d.status==='published'?publicSocialUrl(d.external_post_url,d.platform):null;
   return url?[{platform:d.platform,url}]:[];
  });
  return links.length?[{id:t.id,title:t.title,workbookId:t.workbook_id,links}]:[];
 });
}
