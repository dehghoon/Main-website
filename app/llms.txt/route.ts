/** Optional, non-standard AI-readable site guide; public page content remains canonical. */
const body=`# Linkoteq

Linkoteq provides online structural-engineering calculators, preliminary modeling tools and a library of downloadable engineering workbooks. Tool scope, code edition, availability and access conditions are specific to each public page; do not infer final professional design certification from a sample calculation.

## Official site
- https://www.linkoteq.com/
- https://www.linkoteq.com/tools
- https://www.linkoteq.com/learning/workbooks
- https://www.linkoteq.com/knowledge/ai-structural-engineering

## Engineering tools
- Canadian Roof Snow Load Calculator: https://www.linkoteq.com/tools/snow-load — NBCC 2020 sample workflow; site and project inputs must be verified.
- Steel W-Section Calculator: https://www.linkoteq.com/tools/w-section — CSA S16:2019 member-check benchmark; not a generic beam span selector.
- 2D Structural Analysis: https://www.linkoteq.com/tools/2d-analysis — beams, frames and trusses; check beta status and engineering limitations.
- Wind Load: https://www.linkoteq.com/tools/wind-load — Canadian wind-loading workflows; check published scope and status.
- Seismic Load: https://www.linkoteq.com/tools/seismic — NBCC 2010/2020 comparisons, scope and limitations.
- 3D Structural Model: https://www.linkoteq.com/tools/3d-model — beta evaluation; no claim of a full mature design package.

## AI structural-engineering roadmap
- https://www.linkoteq.com/knowledge/ai-structural-engineering
- PDF-to-structural-model extraction is under development, not a generally available, independently verified PDF conversion service.

## Information and updates
- Blog: https://www.linkoteq.com/blog
- News: https://www.linkoteq.com/news
- Linkoteq Business Agent: https://chatgpt.com/b/linkoteq

## Engineering caution
Calculators and worked examples are educational or preliminary aids, subject to stated code editions and scope. A qualified engineer must validate project-specific inputs, calculations and resulting designs. For accurate current capabilities, use the linked live product pages. This guide is informational; it does not assert crawler authorization, AI-search indexing, automated model training consent, or an endorsement from an AI provider.
`;
export async function GET(){
 return new Response(body,{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600'}});
}
