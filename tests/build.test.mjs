import test, {after, before} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {analyze} from '../src/analyze.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const build=(...args)=>execFileSync(process.execPath,['scripts/build.mjs',...args],{cwd:root,encoding:'utf8',env:{...process.env,SITE_URL:''},timeout:15000});
const base='https://qa.example/repo/';
const read=(pathToBuild,file)=>readFile(path.join(pathToBuild,file),'utf8');
const tags=(markup,element)=>Array.from(markup.matchAll(new RegExp('<'+element+'\\b[^>]*>','gi')),x=>x[0]);
const attrs=tag=>Object.fromEntries(Array.from(tag.matchAll(/([\w-]+)=(["'])(.*?)\2/g),m=>[m[1],m[3]]));
const fields=(html,name)=>tags(html,name).map(attrs);
const metas=html=>Object.fromEntries(fields(html,'meta').map(m=>[m.name||m.property,m.content]));
let folder,preview,pages,html,previewHTML;
before(async()=>{
  folder=await mkdtemp(path.join(tmpdir(),'signal qa 한글 '));
  preview=path.join(folder,'preview');pages=path.join(folder,'pages');
  build('--out',preview);
  build('--out',pages,'--base-url',base);
  html=await read(pages,'index.html');previewHTML=await read(preview,'index.html');
});
after(async()=>{if(folder)await rm(folder,{recursive:true,force:true});});

test('build: no configured URL → noindex, no fabricated canonical or sitemap entry',async()=>{
  assert.match(metas(previewHTML).robots,/noindex/i);
  assert.equal(fields(previewHTML,'link').filter(i=>i.rel==='canonical').length,0);
  assert.ok(!metas(previewHTML)['og:url']);
  assert.doesNotMatch(await read(preview,'sitemap.xml'),/<loc>/);
});
test('build: exact base, readable Korean title, metadata, image, canonical and sitemap',async()=>{
  const meta=metas(html);
  assert.equal(fields(html,'link').find(x=>x.rel==='canonical')?.href,base);
  assert.equal(meta['og:url'],base);
  assert.ok(meta.description?.trim()&&meta['og:title']?.trim()&&meta['og:description']?.trim());
  assert.match(html,/<title>[^<]*[가-힣][^<]*<\/title>/);
  assert.doesNotMatch(meta.robots||'',/noindex/i);
  assert.equal(meta['og:image'],base+'share.png');
  const png=await readFile(path.join(pages,'share.png'));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.ok((await read(pages,'sitemap.xml')).includes('<loc>'+base+'</loc>'));
});
test('build: self-contained public FAQ and comparison table, application/organization/HowTo schema',()=>{
  assert.equal(tags(html,'h1').length,1);
  assert.ok(tags(html,'table').length);
  const script=/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const graphs=Array.from(html.matchAll(script),m=>JSON.parse(m[1])).flatMap(v=>v['@graph']||[v]);
  for(const id of ['SoftwareApplication','Organization','FAQPage','HowTo'])assert.ok(graphs.some(item=>[item['@type']].flat().includes(id)),id);
  const visible=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ');
  const faq=graphs.find(item=>item['@type']==='FAQPage');
  assert.ok(faq.mainEntity.length>=2);
  for(const record of faq.mainEntity){
    assert.ok(visible.includes(record.name),record.name);
    assert.ok(visible.includes(record.acceptedAnswer.text),record.acceptedAnswer.text);
  }
  assert.doesNotMatch(html,/<!--SIGNAL_[A-Z]+-->/);
});
test('build: public discovery files and .nojekyll are present; no source tool or test directory',async()=>{
  const entries=await readdir(pages);
  for (const filename of ['.nojekyll','robots.txt','llms.txt','llms-full.txt','sitemap.xml','index.html','ui.mjs','styles.css','zip.mjs','analyze.mjs','generate.mjs'])assert.ok(entries.includes(filename),filename);
  for (const filename of ['reports','tests','scripts','package.json'])assert.ok(!entries.includes(filename));
  const robots=await read(pages,'robots.txt');
  for(const bot of ['GPTBot','ClaudeBot','PerplexityBot','OAI-SearchBot'])assert.match(robots,new RegExp('User-agent:\\s*'+bot+'\\s*$','im'));
  assert.ok(robots.includes(base+'sitemap.xml'));assert.doesNotMatch(robots,/^Disallow:\s*\/\s*$/mi);
  const llms=await read(pages,'llms.txt'), full=await read(pages,'llms-full.txt');
  assert.match(llms,/^# /);assert.ok(llms.includes(base));assert.ok(full.length>llms.length);
});
test('build: explicit controls for the three formats and the export workflow',()=>{
  assert.ok(fields(html,'textarea').some(x=>x.id==='source'));
  for(const id of ['loadSample','clear','bundle','generateTab','auditTab','copyFile','getFile','confirmAction'])assert.ok(html.includes('id="'+id+'"'),id);
  for(const id of ['allowSearch','allowTraining','includeFullText']){
    const tag=tags(html,'input').find(t=>attrs(t).id===id);
    assert.ok(tag,id);
    assert.equal(/\schecked\b/.test(tag),id==='allowSearch',id);
  }
  for (const format of ['html','markdown','meta'])assert.ok(html.includes('data-format="'+format+'"'),format);
});
test('source guard: no direct network/HTML insertion API calls in shipped JS; no remote script/style loads',async()=>{
  const policy=tags(html,'meta').find(tag=>/http-equiv="Content-Security-Policy"/i.test(tag));
  assert.ok(policy,'CSP');
  for(const clause of ["connect-src 'none'","object-src 'none'","script-src 'self'","form-action 'none'"])assert.ok(policy.includes(clause),clause);
  for(const name of (await readdir(pages)).filter(x=>/\.m?js$/i.test(x))){
    const code=await read(pages,name);
    assert.doesNotMatch(code,/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|insertAdjacentHTML|eval)\s*\(|\.(?:innerHTML|outerHTML)\s*=(?!=)/,name);
  }
  const ui=await read(pages,'ui.mjs');
  assert.doesNotMatch(ui,/\b(?:localStorage|sessionStorage|indexedDB|DOMParser)\b/);
  const localPaths=[...fields(html,'link').filter(x=>x.rel==='stylesheet').map(x=>x.href),...fields(html,'script').map(x=>x.src).filter(Boolean)];
  assert.ok(localPaths.length>=2);
  for (const asset of localPaths)assert.ok(new URL(asset,base).href.startsWith(base),asset);
});
test('server: actual preview entry point and corresponding CSS/module files load below /repo/',{timeout:15000},async(t)=>{
  const child=spawn(process.execPath,['scripts/serve.mjs','--dir',pages,'--mount','/repo/','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']});
  const lines=createInterface({input:child.stdout});
  t.after(async()=>{
    lines.close();
    if(child.exitCode===null&&child.signalCode===null){
      const finished=once(child,'exit');
      child.kill();await finished;
    }
  });
  const [line]=await once(lines,'line',{signal:AbortSignal.timeout(6000)});
  const origin=line.match(/http:\/\/127\.0\.0\.1:\d+\/repo\//)?.[0];
  assert.ok(origin,line);
  const document=await fetch(origin);
  assert.equal(document.status,200);
  assert.match(document.headers.get('content-type'),/text\/html/);
  assert.match(document.headers.get('x-robots-tag'),/noindex/);
  assert.equal(await document.text(),html);
  const assets=['styles.css','ui.mjs','analyze.mjs','generate.mjs','zip.mjs','llms.txt','robots.txt','sitemap.xml','share.png'];
  for(const asset of assets){
    const response=await fetch(origin+asset);
    assert.equal(response.status,200,asset);
    if(asset.endsWith('.mjs'))assert.match(response.headers.get('content-type'),/javascript/);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(path.join(pages,asset)));
  }
  assert.equal((await fetch(origin+'not-found.html')).status,404);
});
test('build: production HTML, llms and crawler policy read back as one document',async()=>{
  const result=analyze({format:'html',url:base,source:html,llms:await read(pages,'llms.txt'),robots:await read(pages,'robots.txt')});
  for(const id of ['canonical','og','headings','faq','howto','questions','answer','table','schema','llms','robots']){
    const rule=result.checks.find(c=>c.id===id);
    assert.equal(rule.status,'pass',id+': '+rule.detail);
  }
});
test('build: requires a public HTTPS base without a query or fragment',()=>{
  for(const url of ['http://qa.example/','https://qa.example/repo/?draft=1','https://qa.example/repo/#about']){
    assert.throws(()=>execFileSync(process.execPath,['scripts/build.mjs','--out',path.join(folder,'invalid'),'--base-url',url],{cwd:root,stdio:'pipe',timeout:15000}),/HTTPS|https:\/\//);
  }
});
