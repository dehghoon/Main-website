import AiEngineeringTracking from "./ai-engineering-tracking";
import type { Metadata } from "next";
const canonical = "https://www.linkoteq.com/knowledge/ai-structural-engineering";
const media = "https://xssiwlwlsyxrwdbninqe.supabase.co/storage/v1/object/public/blog-media/featured/";
const hero = media + "1796978221712-9pg1o2gudz.jpg";
const description = "Explore AI structural engineering software: PDF drawing recognition, SAP2000, ETABS and STAAD model import, editable online 3D models, structural design and the BIM documentation roadmap.";
export async function generateMetadata({params}: KnowledgePageProps): Promise<Metadata> {
 const {slug}=await params;
 if(slug!=="ai-structural-engineering") return {};
 return {title:"AI Structural Engineering Software & Automation | Linkoteq",description,alternates:{canonical},openGraph:{title:"AI Structural Engineering | Linkoteq",description,url:canonical,images:[hero]},twitter:{card:"summary_large_image",images:[hero]}};
}
const stages = [
 {title:"From architectural PDF to structural recognition",status:"In development",image:"1796978221712-9pg1o2gudz.jpg",body:"Identify candidate columns, beams, walls, grids and levels using drawing tiles, OCR, computer vision and geometry. Architectural plans require engineering interpretation; detected elements are not approved structural designs.",link:"/blog/why-ai-needs-a-closer-look-at-structural-drawings-from-pdf-tiles-to-reviewable-labels",cta:"Explore drawing recognition"},
 {title:"Import engineering models",status:"Explore supported workflows",image:"3031a8fb-230b-4621-bf2f-97e511cdd3ed/linkoteq-structural-core-v06-model-compatibility.jpg",body:"SAP2000, ETABS and STAAD.Pro are target input workflows. Preserve geometry, units, sections and connectivity through Linkoteq Structural Core; review format-specific import limitations before relying on a converted model.",link:"/blog/seven-checks-before-trusting-a-converted-structural-model",cta:"Model conversion checks"},
 {title:"Editable online 3D structural modeling",status:"Beta access",image:"1794250794882-na6g51y3gd.jpg",body:"Explore browser-based structural model editing, member geometry and section changes. Access is subject to approval. Review imported data before using it for engineering decisions.",link:"/customer-login?tool=3d_model",cta:"Request 3D Model Beta"},
 {title:"Structural analysis and member design",status:"Tools and evolving integration",image:"1796978196400-8d9ll8yb27u.jpg",body:"Explore 2D structural analysis, snow, wind and seismic loading, steel W-section, wood and concrete beam design. Connecting member design directly to the 3D model is an evolving workflow, not a claim of completed automated design.",link:"/tools",cta:"Explore engineering tools"},
 {title:"BIM and Revit integration",status:"Roadmap",image:"1795449927432-0n1j4m3rhqm.png",body:"The planned BIM workflow connects reviewed structural geometry, sections, grids and levels to downstream Revit models. Native Revit export is not represented as a released feature.",link:"/knowledge/bim-ifc-guides",cta:"Explore BIM resources"},
 {title:"2D CAD drawings and calculation packages",status:"Roadmap",image:"1794843074484-0j6muiaiu3n.jpg",body:"The documentation roadmap connects reviewed models to framing plans, sections, dimensions, member labels and preliminary engineering calculation packages. Explore existing calculation workbooks while automated CAD deliverables are developed.",link:"/learning/workbooks",cta:"Explore calculation workbooks"}
];
function EngineeringLanding(){
 return <main data-ai-engineering style={{background:"#f5f8fb",color:"#10243b",minHeight:"100vh",padding:"72px 5vw"}}>
 <AiEngineeringTracking/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({"@context":"https://schema.org","@graph":[{"@type":"WebPage","@id":canonical+"#webpage",url:canonical,name:"AI Structural Engineering Software & Automation",description,publisher:{"@type":"Organization",name:"Linkoteq",url:"https://www.linkoteq.com/"}},{"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Home",item:"https://www.linkoteq.com/"},{"@type":"ListItem",position:2,name:"AI Structural Engineering",item:canonical}]}]})}}/><nav aria-label="Breadcrumb" style={{maxWidth:1240,margin:"0 auto 24px"}}><a href="/">Home</a> / AI Structural Engineering</nav>
 <section style={{maxWidth:1240,margin:"auto",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,360px),1fr))",gap:32,alignItems:"center"}}>
 <div><p style={{color:"#17658c",fontWeight:700,letterSpacing:2}}>LINKOTEQ • ENGINEERING INTELLIGENCE</p><h1 style={{fontSize:"clamp(2.2rem,5vw,4rem)",lineHeight:1.08}}>AI Structural Engineering: From Drawings to Intelligent 3D Models</h1><p style={{fontSize:20,lineHeight:1.6}}>Explore a connected structural engineering workflow — from architectural drawings and existing analysis files to editable models, member design and future BIM and CAD deliverables.</p><p><a style={{display:"inline-block",background:"#075985",color:"white",padding:"14px 20px",borderRadius:8}} href="/customer-login?tool=3d_model">Request Beta access</a> <a href="/tools">Explore tools →</a></p></div>
 <figure style={{margin:0}}><img src={hero} alt="Linkoteq editorial illustration of AI-assisted structural drawing review" width={1200} height={630} style={{width:"100%",height:"auto",borderRadius:16}}/><figcaption>Editorial illustration — drawing recognition workflow.</figcaption></figure></section>
 <section style={{maxWidth:1240,margin:"64px auto"}}><h2>One connected engineering workflow</h2><p>Drawings / engineering files → recognition → Structural Core → editable 3D model → analysis and design → BIM, CAD and calculations.</p><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:24}}>{stages.map((s,i)=><article key={s.title} style={{background:"white",border:"1px solid #dbe5ee",borderRadius:14,overflow:"hidden"}}><img loading="lazy" src={media+s.image} alt={"Linkoteq editorial illustration: "+s.title} width={1200} height={630} style={{width:"100%",height:"auto",aspectRatio:"1200/630",objectFit:"cover"}}/><div style={{padding:24}}><p style={{color:"#17658c",fontWeight:700}}>0{i+1} · {s.status}</p><h3>{s.title}</h3><p style={{lineHeight:1.65}}>{s.body}</p><a href={s.link}>{s.cta} →</a></div></article>)}</div></section>
 <section style={{maxWidth:1240,margin:"64px auto"}}><h2>Explore structural engineering tools</h2><p>Public tool previews describe capabilities and access requirements. Trial and Beta approval remain unchanged.</p><ul>{[["3D structural modeling","/tools/3d-model"],["2D structural analysis","/tools/2d-analysis"],["Roof snow load calculator","/tools/snow-load"],["Steel W-section design","/tools/w-section"],["Wind load calculator","/tools/wind-load"],["Seismic load calculator","/tools/seismic"],["Wood design","/tools/wood-design"],["Concrete beam design","/tools/concrete-beam"]].map(([label,href])=><li key={href}><a href={href}>{label}</a></li>)}</ul><h2>Industry references</h2><p>Independent resources for engineering software, BIM interoperability and design standards; these links do not imply partnership or certification.</p><ul>{[["CSI — SAP2000 and ETABS","https://www.csiamerica.com/"],["Bentley — STAAD.Pro","https://www.bentley.com/"],["Autodesk Revit","https://www.autodesk.com/products/revit/overview"],["buildingSMART — IFC","https://www.buildingsmart.org/"],["Autodesk AutoCAD","https://www.autodesk.com/products/autocad/overview"],["CSA Group","https://www.csagroup.org/"],["AISC","https://www.aisc.org/"]].map(([label,href])=><li key={href}><a href={href}>{label}</a></li>)}</ul></section>
 <section style={{maxWidth:1240,margin:"64px auto"}}><h2>Practical engineering example: from plan to model</h2><p>Start with a floor plan, review candidate structural elements and confirm dimensions, sections and connectivity before reconstructing a model. Edit the reviewed model online and use appropriate engineering tools to evaluate members. Revit, CAD and integrated calculation-package outputs are roadmap stages. This is an illustrative workflow, not a verified end-to-end project result.</p><a href="/blog/from-import-to-edit-linkoteq-s-3d-editor-update">Read the 3D editor update</a></section>
 <section style={{maxWidth:1240,margin:"64px auto",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:32,alignItems:"center"}}><figure style={{margin:0}}><img src="https://raw.githubusercontent.com/dehghoon/Main-website/main/public/marketing/Nov26/Linkoteq_Collage.jpg" alt="Linkoteq published PDF to structural model workflow concept" loading="lazy" width={1600} height={1200} style={{width:"100%",height:"auto",borderRadius:12}}/><figcaption>Linkoteq technology feature — workflow concept, not a validated project output.</figcaption></figure><div><h2>Watch: AI-powered PDF to structural model workflows</h2><p>Discover Linkoteq's approach to drawing recognition and structural model reconstruction in our published technology feature.</p><p><a href="https://youtu.be/d_z3voPK8eg" target="_blank" rel="noopener noreferrer">Watch the Linkoteq video on YouTube →</a></p><a href="/news#2026-11-26-linkoteq-pdf-to-model-ai-engineering">Read the technology feature</a></div></section>
 <section style={{maxWidth:1240,margin:"64px auto"}}><h2>Frequently asked questions</h2><h3>Can AI convert architectural drawings into structural models?</h3><p>AI can assist recognition and reconstruction, but missing dimensions, loads and structural assumptions require review. Linkoteq is developing this workflow.</p><h3>Can I edit a structural model online?</h3><p>Explore the Linkoteq 3D editor through approved Beta access.</p><h3>Does Linkoteq replace a structural engineer?</h3><p>No. Preliminary outputs require professional review and are not a substitute for engineering judgment or sealed construction documents.</p><h3>Can I export to Revit or CAD?</h3><p>These are development roadmap capabilities; availability and supported formats must be verified before use.</p></section>
 <section style={{maxWidth:1240,margin:"auto",padding:32,background:"#10243b",color:"white",borderRadius:16}}><h2>Help shape the next generation of structural engineering software</h2><p>Join the Beta and tell us where your engineering workflow needs less manual work.</p><a style={{color:"white",textDecoration:"underline"}} href="/customer-login?tool=3d_model">Request Beta access →</a></section>
 </main>
}
const labels: Record<string, string> = {
  "engineering-articles": "Engineering Articles",
  "ai-structural-engineering": "AI in Structural Engineering",
  "bim-ifc-guides": "BIM & IFC Guides",
  "free-downloads": "Free Downloads",
  documentation: "Documentation",
  "white-papers": "White Papers",
  tutorials: "Tutorials",
  faqs: "FAQs",
  "case-studies": "Case Studies",
  "customer-discovery-reports": "Customer Discovery Reports",
};

type KnowledgePageProps = {
  params: Promise<{ slug: string }>;
};

export default async function KnowledgePage({ params }: KnowledgePageProps) {
  const { slug } = await params;
  if (slug === "ai-structural-engineering") return <EngineeringLanding />;
  const title = labels[slug] || "Knowledge Center";

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "96px 6vw",
        background: "#f5f8fb",
        color: "#071525",
      }}
    >
      <h1>{title}</h1>
      <p>This Knowledge Center section is being prepared.</p>
      <p>
        <a href="/">Back to Home</a>
      </p>
    </main>
  );
}
