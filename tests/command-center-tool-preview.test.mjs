import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const catalog={exports:{}};vm.runInNewContext(compile('lib/tool-access/catalog.ts'),catalog);
function render(internal,props){
 const ctx={exports:{},require:name=>name==='react'?{useRef:()=>({current:false}),useEffect:()=>{}}:name==='react/jsx-runtime'?require(name):name.includes('header-auth-bridge')?{useInternalToolsAccess:()=>internal}:name.includes('tool-discovery')?{toolRequestPath:key=>'/customer-login?tool='+key}:name.includes('tool-access/catalog')?catalog.exports:name.includes('analytics')?{trackToolFunnel(){}}:{default:{}}};
 vm.runInNewContext(compile('app/tools/tool-preview-analytics.tsx'),ctx);return renderToStaticMarkup(ctx.exports.default(props));
}
test('internal Snow and W-Section access opens the tool even without a custom launch label',()=>{
 for(const [toolKey,name,url] of [['snow_load','Snow Load','https://snow.linkoteq.com/'],['w_section','W-Section','https://wsection.linkoteq.com/']]){
  const html=render(true,{toolKey,trialDays:30,url});assert(html.includes(`href="${url}"`));assert(html.includes(`Open ${name}`));assert(!html.includes('/customer-login'));assert(!html.includes('Request a 30-day Trial'));
 }
});
test('visitors and customers keep the Trial/Beta request path, including when a custom internal label exists',()=>{
 for(const toolKey of ['snow_load','w_section','3d_model']){
 const html=render(false,{toolKey,trialDays:toolKey==='3d_model'?null:30,url:'https://example.com/',internalLabel:'Internal tool'});assert(html.includes('/customer-login?tool='+toolKey));assert(!html.includes('href="https://example.com/"'));assert(html.includes(toolKey==='3d_model'?'Request Beta access':'Request a 30-day Trial'));
 }
});
test('existing 3D and custom calculator launch labels remain intact',()=>{
 assert(render(true,{toolKey:'3d_model',trialDays:null,url:'https://3dmodel.linkoteq.com/'}).includes('Open 3D Model'));
 assert(render(true,{toolKey:'wind_load',trialDays:null,url:'https://wind.linkoteq.com/',internalLabel:'Open Wind Load Calculator'}).includes('Open Wind Load Calculator'));
});
