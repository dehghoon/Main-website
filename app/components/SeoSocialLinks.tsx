import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {publicSocialUrl,seoPath} from '@/lib/seo/workflows';

const names:Record<string,string>={linkedin:'LinkedIn',facebook:'Facebook',instagram:'Instagram',youtube:'YouTube',reddit:'Reddit',x:'X'};
type SocialPost={platform:string;url:string};
export async function verifiedSocialPosts(path:string):Promise<SocialPost[]> {
 const canonical=seoPath(path),root=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!canonical||!root||!key)return [];
 try {
  const db=createClient(root,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.from('seo_social_links').select('platform,social_url').eq('website_path',canonical).eq('verification_status','verified').limit(12);
  if(error||!data)return [];
  const used=new Set<string>();
  return data.flatMap(row=>{
   const url=publicSocialUrl(row.social_url,row.platform);
   if(!url||used.has(url))return [];
   used.add(url);return [{platform:row.platform,url}];
  });
 }catch{return [];}
}
export default async function SeoSocialLinks({path}:{path:string}){
 const posts=await verifiedSocialPosts(path);
 if(!posts.length)return null;
 return <aside aria-label="Related verified Linkoteq social posts" style={{maxWidth:960,margin:'24px auto',padding:'16px 5vw'}}>
  <h2>Related Linkoteq posts and videos</h2>
  <p>Explore relevant published material on Linkoteq social channels.</p>
  <ul>{posts.map(post=><li key={post.url}><a href={post.url} target="_blank" rel="noopener noreferrer">{names[post.platform]||'Published post'} — Linkoteq related content</a></li>)}</ul>
 </aside>;
}
