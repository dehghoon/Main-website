import type { Metadata } from "next";
import ArticleClient, { type Article } from "./article-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props={params:Promise<{slug:string}>};
type MetaArticle={title:string;excerpt:string|null;seo_title:string|null;seo_description:string|null;cover_image_url:string|null;cover_image_alt:string|null};

async function getArticle(slug:string):Promise<MetaArticle|null>{
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!base||!anon)return null;
 const query=new URLSearchParams({slug:`eq.${slug}`,status:"eq.published",select:"title,excerpt,seo_title,seo_description,cover_image_url,cover_image_alt",limit:"1"});
 try{
  const r=await fetch(`${base}/rest/v1/blog_posts?${query.toString()}`,{
   headers:{apikey:anon,Authorization:`Bearer ${anon}`},
   cache:"no-store"
  });
  if(!r.ok)return null;
  const rows=await r.json();
  return rows?.[0]||null;
 }catch{return null;}
}

export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {slug}=await params;
 const article=await getArticle(slug);
 const canonical=`https://www.linkoteq.com/blog/${slug}`;
 if(!article){
  return {
   robots:{index:false,follow:false},
   metadataBase:new URL("https://www.linkoteq.com"),
   title:"Linkoteq Blog",
   description:"Engineering insight from Linkoteq.",
   alternates:{canonical},
   openGraph:{type:"article",url:canonical,siteName:"Linkoteq",title:"Linkoteq Blog",description:"Engineering insight from Linkoteq."},
   twitter:{card:"summary",title:"Linkoteq Blog",description:"Engineering insight from Linkoteq."}
  };
 }
 const title=(article.seo_title||article.title).replace(/\s*\|\s*Linkoteq$/i,"");
 const description=article.seo_description||article.excerpt||"Engineering insight from Linkoteq.";
 const image=article.cover_image_url?.trim()||undefined;
 const alt=article.cover_image_alt||article.title;
 return {
  metadataBase:new URL("https://www.linkoteq.com"),
  title:`${title} | Linkoteq`,
  description,
  alternates:{canonical},
  openGraph:{
   type:"article",
   url:canonical,
   siteName:"Linkoteq",
   title,
   description,
   images:image?[{url:image,width:1200,height:630,alt,type:"image/jpeg"}]:undefined
  },
  twitter:{card:image?"summary_large_image":"summary",title,description,images:image?[image]:undefined},
  other:image?{"telegram:image":image}:undefined
 };
}


const ARTICLE_COLUMNS="title,excerpt,body,author_name,show_author_name,published_at,created_at,cover_image_url,video_url,cover_image_alt,cover_image_title,cover_image_caption,cover_image_meta,cover_image_position,cover_image_size,video_title,video_caption,video_thumbnail_url,video_meta,tags,calculator_name,calculator_url,seo_title,seo_description,linkedin_copy";
async function getFullArticle(slug:string):Promise<Article|null>{
 if(!/^[a-z0-9-]+$/.test(slug))return null;
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!base||!anon)return null;
 const query=new URLSearchParams({slug:`eq.${slug}`,status:"eq.published",select:ARTICLE_COLUMNS,limit:"1"});
 try{
  const response=await fetch(`${base}/rest/v1/blog_posts?${query.toString()}`,{headers:{apikey:anon,Authorization:`Bearer ${anon}`},cache:"no-store"});
  if(!response.ok)return null;
  const rows=await response.json();
  return rows?.[0]||null;
 }catch{return null;}
}

const relatedTopics: Record<string, [string,string]> = {
  "why-ai-needs-a-closer-look-at-structural-drawings-from-pdf-tiles-to-reviewable-labels": [
    "AI structural drawing recognition",
    "PDF drawing recognition is a developing step toward reviewable structural model reconstruction."
  ],
  "from-loads-to-bending-moments-a-practical-2d-structural-analysis-workflow": [
    "structural analysis automation",
    "Beam analysis is one component of a connected engineering calculation workflow."
  ],
  "from-project-location-to-roof-snow-load-connecting-climate-data-and-structural-models": [
    "structural load workflow automation",
    "Climate inputs and model geometry illustrate how engineering calculations can connect to structural models."
  ],
  "the-small-firm-automation-gap-in-structural-engineering": [
    "AI for structural engineering",
    "Connected drawing, model and calculation workflows address the handoff challenges discussed here."
  ],
  "choosing-canadian-wood-grades-in-a-beam-workflow-what-linkoteq-is-building": [
    "structural member design workflows",
    "Material selection and review are essential steps in connecting models with member checks."
  ],
  "from-reference-to-review-linkoteq-adds-structural-calculation-workbooks-to-learning": [
    "engineering calculation automation",
    "Calculation workbooks complement the developing connected engineering workflow."
  ],
  "safer-beta-access-for-linkoteq-s-3d-structural-editor": [
    "online structural modeling",
    "Controlled Beta access supports review of editable structural models."
  ],
  "from-import-to-edit-linkoteq-s-3d-editor-update": [
    "online structural model editing",
    "Model import and editing are central to the developing drawing-to-model workflow."
  ],
  "a-more-reliable-foundation-for-structural-models-linkoteq-core-v0-6": [
    "structural model interoperability",
    "A shared model schema supports the roadmap for connected structural engineering."
  ],
  "from-grid-beams-to-joist-bays-a-new-area-assignment-workflow-in-linkoteq": [
    "structural modeling automation",
    "Grid and member layout workflows are part of the broader model editing roadmap."
  ],
  "seven-checks-before-trusting-a-converted-structural-model": [
    "structural model conversion and BIM interoperability",
    "Model validation remains essential in AI-assisted engineering workflows."
  ],
  "csa-s16-w-section-verification": [
    "structural steel member design",
    "Steel member checks complement the broader structural engineering workflow."
  ]
};

export default async function ArticlePage({params}:Props){
 const {slug}=await params;
 const article=await getFullArticle(slug);
 if(!article)return <ArticleClient initialArticle={null}/>;
 const canonical=`https://www.linkoteq.com/blog/${slug}`;
 const structuredData={
  "@context":"https://schema.org",
  "@type":"BlogPosting",
  headline:article.title,
  description:article.seo_description||article.excerpt||undefined,
  mainEntityOfPage:{"@type":"WebPage","@id":canonical},
  url:canonical,
  author:{"@type":"Organization",name:"Linkoteq",url:"https://www.linkoteq.com"},
  publisher:{"@type":"Organization",name:"Linkoteq",url:"https://www.linkoteq.com"},
  ...(article.cover_image_url?{image:[article.cover_image_url]}:{}),
  ...(article.published_at?{datePublished:article.published_at}:{}),
 };
 return <>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,"\\u003c")}} />
  <ArticleClient initialArticle={article}/>
  {relatedTopics[slug] && <aside aria-label="Related engineering workflow" style={{maxWidth:960,margin:"24px auto",padding:"24px 5vw"}}><h2>Related engineering workflow</h2><p>{relatedTopics[slug][1]} Explore Linkoteq’s <a href="/knowledge/ai-structural-engineering">{relatedTopics[slug][0]}</a> in the context of its AI structural engineering roadmap.</p></aside>}
 </>;
}
