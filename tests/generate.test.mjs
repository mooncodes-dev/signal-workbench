import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/generate.mjs';
import {analyze} from '../src/analyze.mjs';
import {makeZip} from '../src/zip.mjs';
import {verifyZip} from './read-zip.mjs';
import {answer,description,html,image,question,rich,rows,steps,title,url} from './fixtures.mjs';

const drafts=(input=rich)=>generate(input,analyze(input));
const files=drafts();
const by=(name,set=files)=>{
  const file=set.find(x=>x.name===name);assert.ok(file,name);return file.content;
};
const structure=(set=files)=>JSON.parse(by('schema.jsonld',set))['@graph'];
const textRules=txt=>Object.fromEntries([...txt.matchAll(/^User-agent:\s*([^\s#]+)\s*\n(Allow|Disallow):\s*\/\s*$/gmi)].map(m=>[m[1],m[2].toLowerCase()]));
test('generator: exactly seven labelled drafts, LF ended, deterministic, and real exportable UTF-8 archive',()=>{
  assert.deepEqual(files.map(x=>x.name),['head.html','llms.txt','llms-full.txt','robots.txt','schema.jsonld','faq.html','comparison.html']);
  for (const f of files){
    assert.ok(f.content.trim()&&f.label.trim()&&f.mime.trim()&&Array.isArray(f.warnings),f.name);
    assert.ok(f.content.endsWith('\n'),f.name);
  }
  assert.deepEqual(drafts(),files);
  verifyZip(makeZip(files),files);
});
test('generator: head patch readback preserves real title, description, canonical, open graph image',()=>{
  const {doc}=analyze({format:'meta',source:by('head.html')});
  assert.equal(doc.title,title);assert.equal(doc.description,description);
  assert.equal(doc.canonical,url);assert.equal(doc.ogImage,image);assert.equal(doc.ogUrl,url);
  const page={...rich,url:'https://demo.example/week/',ogUrl:'https://demo.example/share/',source:html.replace('</head>','<meta property="og:type" content="article"></head>')};
  const selected=drafts(page).find(f=>f.name==='head.html');
  const updated=analyze({format:'meta',source:selected.content}).doc;
  assert.equal(updated.canonical,url);
  assert.equal(updated.ogType,'article');
  assert.equal(updated.ogUrl,page.ogUrl);
  assert.ok(selected.warnings.length);
  const safe=drafts({...page,ogUrl:page.ogUrl+'?signature=synthetic'});
  assert.equal(analyze({format:'meta',source:by('head.html',safe)}).doc.ogUrl,url);
});
test('generator: summary and site link form usable llms; full article text is opt-in',()=>{
  const marker='끝문단에만 있는 고유 문장입니다.';
  const input={...rich,source:html.replace('</main>','<p>'+marker+'</p></main>')};
  const hidden=drafts(input); const visible=drafts({...input,includeFullText:true});
  assert.match(by('llms.txt',hidden),/^# /);assert.ok(by('llms.txt',hidden).includes(url));
  assert.ok(!by('llms.txt',hidden).includes(marker));
  assert.ok(!by('llms-full.txt',hidden).includes(marker));
  assert.ok(by('llms-full.txt',visible).includes(marker));
});
test('generator: per-bot groups separate search from training and overrides win',()=>{
  const robots=inp=>textRules(by('robots.txt',drafts({...rich,...inp})));
  const defaults=robots({});
  for (const bot of ['OAI-SearchBot','Claude-SearchBot','PerplexityBot'])assert.equal(defaults[bot],'allow',bot);
  for (const bot of ['GPTBot','ClaudeBot'])assert.equal(defaults[bot],'disallow',bot);
  const override=robots({allowSearch:false,allowTraining:true,bots:{GPTBot:false,PerplexityBot:true}});
  assert.equal(override.GPTBot,'disallow');assert.equal(override.ClaudeBot,'allow');
  assert.equal(override.PerplexityBot,'allow');assert.equal(override['Claude-SearchBot'],'disallow');
});
test('generator: structured questions and how-to steps match actual content and visible FAQ version',()=>{
  const graph=structure();
  const faq=graph.find(x=>x['@type']==='FAQPage');assert.ok(faq);
  const entry=faq.mainEntity.find(x=>x.name===question);assert.equal(entry.acceptedAnswer.text,answer);
  const rendered=by('faq.html');assert.ok(rendered.includes(question)&&rendered.includes(answer));
  const how=graph.find(x=>x['@type']==='HowTo');assert.ok(how);
  assert.deepEqual(how.step.map(x=>x.text),steps);
});
test('generator: semantic comparison is derived from input values',()=>{
  const snippet=by('comparison.html');
  assert.match(snippet,/<table\b/);assert.match(snippet,/<th\b/);
  for(const cell of rows.flat())assert.ok(snippet.includes(cell),cell);
});
test('generator: ordinary special characters round-trip in JSON and are entity-encoded in HTML',()=>{
  const input={...rich,title:'A & B <시작> "안내"',faq:[{question:'A & B 조건은?',answer:'A < B, B > C입니다.'}],comparison:[{item:'플랜 A & B',left:'5 < 10',right:'10 > 5'}]};
  const out=drafts(input);
  assert.match(by('head.html',out),/A &amp; B &lt;시작&gt;/);
  assert.match(by('comparison.html',out),/5 &lt; 10/);
  assert.match(by('faq.html',out),/A &lt; B/);
  const faq=structure(out).find(x=>x['@type']==='FAQPage');
  assert.equal(faq.mainEntity[0].name,input.faq[0].question);
  assert.equal(faq.mainEntity[0].acceptedAnswer.text,input.faq[0].answer);
});
test('generator: partial metadata yields warnings and no invented FAQ, HowTo, ratings or canonical',()=>{
  const out=drafts({format:'meta',source:'title: 조각'});
  const graph=structure(out);
  assert.ok(out.some(x=>x.warnings.length));
  assert.ok(!graph.some(x=>['FAQPage','HowTo'].includes(x['@type'])||x.aggregateRating));
  assert.doesNotMatch(by('head.html',out),/<link\b[^>]*rel=["']canonical["']/i);
});
test('generator: local filepath and non-web protocol are not published as canonical or image URLs',()=>{
  const out=drafts({format:'meta',title:'내 자료',source:'',url:'file:///notes.html',image:'ftp://demo.example/images/cover.png'});
  for(const name of ['head.html','schema.jsonld','llms.txt'])assert.doesNotMatch(by(name,out),/file:\/\/|ftp:\/\//i);
});
