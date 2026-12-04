import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parsePublicHTML,allowedPublicURL} from '../scripts/seo/competitor-public-research.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('competitor audit is independent of Monday SEO and excludes credentials',()=>{
 const workflow=read('.github/workflows/competitor-weekly-audit.yml');
 assert.match(workflow,/0 11 \* \* 3/);
 assert.match(read('.github/workflows/seo-weekly-audit.yml'),/0 10 \* \* 1/);
 assert.match(workflow,/linkoteq-competitor-lighthouse/);
 assert.doesNotMatch(workflow,/SUPABASE|GOOGLE_CLIENT/);
 const secretRefs=[...workflow.matchAll(/secrets\.([A-Z_]+)/g)].map(x=>x[1]);assert.deepEqual(secretRefs.sort(),['DATAFORSEO_LOGIN','DATAFORSEO_PASSWORD','DATAFORSEO_REPORT_SECRET']);
 assert.match(workflow,/if: github.event_name == 'schedule'/);
 assert.doesNotMatch(read('scripts/seo/run-competitor-audit.mjs'),/marketData|DATAFORSEO|market\.json/);
 const targets=JSON.parse(read('scripts/seo/competitors.json'));
 assert.equal(targets.filter(t=>t.baseline).length,1);
 assert.equal(targets.length,11);
 assert.ok(targets.some(t=>t.name==='Jabacus'));
 assert.match(read('scripts/seo/run-competitor-audit.mjs'),/targets\.length>11/);
 assert.match(workflow,/timeout-minutes: 90/);
 assert.match(read('app/api/admin/access-manager/competitors/route.ts'),/r\.pages\.length>targets\.length\*2/);
 assert.equal(new Set(targets.map(t=>t.url)).size,targets.length);
 for(const t of targets)assert.equal(new URL(t.url).protocol,'https:');
});
test('competitor reports reuse existing owner authorization, not public access',()=>{
 const route=read('app/api/admin/access-manager/competitors/route.ts');
 assert.match(route,/await seoContext\(request\)/);
 assert.match(route,/privateHeaders/);
 assert.match(route,/seo_weekly_reports/);
 assert.match(route,/export async function POST\(request:Request\)\{try\{\s*await seoContext\(request\)/);
 assert.match(route,/body\?\.action!=='run-audit'/);
 assert.match(read('lib/seo/server.ts'),/competitorWorkflow\+'\/dispatches'/);
 assert.match(read('app/admin/access-manager/CompetitorWorkspace.tsx'),/Run Lighthouse Now/);
 assert.match(read('app/admin/access-manager/OperationsWorkspace.tsx'),/marketing === "competitors" && <CompetitorWorkspace/);
});

test('public competitor observations are bounded and source-linked',()=>{
 const url='https://example.com/';
 const page=parsePublicHTML('<title>Steel design</title><meta name="description" content="Structural analysis"><h1>Snow load calculator</h1><a href="/pricing">Pricing</a><a href="/tools">Tools</a><p>Pro CAD 49/month</p><script>Fake $999</script>',url);
 assert.equal(page.pricing,'https://example.com/pricing');
 assert.equal(page.products,'https://example.com/tools');
 assert.ok(page.topics.includes('snow load'));
 assert.ok(page.prices.some(x=>x.includes('CAD 49/month')));
 assert.ok(page.prices.every(x=>!x.includes('$999')));
 assert.equal(allowedPublicURL('https://other.example/pricing',url),null);
 assert.equal(allowedPublicURL('http://example.com/pricing',url),null);
 assert.equal(allowedPublicURL('/pricing?session=secret#x',url),'https://example.com/pricing');
 assert.deepEqual(parsePublicHTML('<h1>Welcome</h1>',url).prices,[]);
 const workflow=read('.github/workflows/competitor-weekly-audit.yml');
 assert.match(workflow,/workflow_dispatch:/);assert.match(workflow,/branches: \[main\]/);
});

test('competitor tables have scoped responsive layouts and explicit unavailable market data',()=>{const ui=read('app/admin/access-manager/CompetitorWorkspace.tsx');const css=read('app/admin/access-manager/seo.module.css');for(const cls of ['competitorRoot','technicalTable','intelligenceTable','trendTable','trafficTable','queryTable']){assert.ok(ui.includes('styles.'+cls));assert.ok(css.includes('.'+cls));}assert.match(css,/\.competitorRoot \.scroll\{[^}]*overflow-x:auto/);assert.match(ui,/Estimated monthly organic traffic/);assert.match(ui,/Ranked organic keywords/);assert.match(ui,/No private market report yet/);assert.match(ui,/Observed page phrases are content evidence only, not ranked keywords/);});
