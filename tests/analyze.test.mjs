import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/analyze.mjs';
import {answer,body,description,graph,headers,html,image,md,rich,rows,steps,title,url} from './fixtures.mjs';

const fixture=analyze(rich);
const rule=(a,id)=>{const hit=a.checks.find(c=>c.id===id);assert.ok(hit,'missing: '+id);return hit};
const check=(a,id,status)=>assert.equal(rule(a,id).status,status,JSON.stringify(rule(a,id)));
const raw=(source,extra={})=>analyze({format:'html',source,...extra});
const groups={seo:'title description og canonical headings alt',aeo:'answer faq howto questions',geo:'llms robots entities numbers table schema'};
test('analysis: stable input, explicit SEO/AEO/GEO check identifiers and concrete diagnostics',()=>{
  assert.deepEqual(analyze(Object.freeze({...rich})),fixture);
  const ids=fixture.checks.map(c=>c.id);
  assert.equal(ids.length,new Set(ids).size);
  for(const [area,list] of Object.entries(groups))for(const id of list.split(' '))assert.equal(rule(fixture,id).area,area);
  for(const a of [fixture,raw('<h3>소개</h3><img src="p.png"><p>내용</p>'),raw('')]) {
    for(const c of a.checks) {
      assert.ok(['pass','warn','fail','na'].includes(c.status));
      assert.ok(c.label.trim()&&c.detail.trim(),c.id);
      if(['fail','warn'].includes(c.status))assert.ok(c.patch?.trim(),c.id);
    }
  }
});
test('analysis: scores reproducible across input formats, excluding inapplicable rules',()=>{
  for(const a of [fixture,raw(''),raw('<p>한 문장.</p>'),analyze({format:'markdown',source:md}),analyze({format:'meta',source:'title: 테스트'})]){
    for(const area of Object.keys(groups)){
      const actual=a.scores[area];
      assert.ok(Number.isInteger(actual)&&actual>=0&&actual<=100);
      const relevant=a.checks.filter(c=>c.area===area&&c.status!=='na');
      if(relevant.length)assert.equal(actual,Math.round(100*relevant.reduce((v,c)=>v+({pass:1,warn:0.5,fail:0})[c.status],0)/relevant.length),area);
    }
  }
  const thin=raw('<h3>소개</h3><p>어떻게?</p><img src="p.png">');
  for(const area of Object.keys(groups))assert.ok(fixture.scores[area]>thin.scores[area],area);
});
test('HTML: reordered attributes and semantic table',()=>{
  const {doc}=fixture;
  for (const [field,value] of Object.entries({title,description,canonical:url,ogTitle:title,ogDescription:description,ogImage:image}))assert.equal(doc[field],value,field);
  assert.deepEqual(doc.tables[0].headers,headers);assert.deepEqual(doc.tables[0].rows,rows);
  assert.equal(doc.headings[0].level,1);assert.equal(doc.headings[0].text,'종이정원 사용 안내');
  assert.equal(doc.images[0].alt,'검토 단계와 인원');
  assert.ok(doc.links.some(x=>x.url==='https://demo.example/price/'));
  assert.equal(doc.firstAnswer,answer);
  for(const id of ['canonical','og','headings','alt','questions','answer','table','numbers'])check(fixture,id,'pass');
});
test('HTML: one H1, skipped heading level, missing alt, relative canonical and missing OG image cause specific non-pass results',()=>{
  const sample=raw(html.replace('<h2>','<h4>').replace('</h2>','</h4>').replace('alt="검토 단계와 인원"','').replace(url,'/guide').replace('property="og:image"','property="og:locale"'));
  for(const id of ['headings','alt','canonical','og'])assert.notEqual(rule(sample,id).status,'pass',id);
  assert.equal(sample.doc.images[0].alt,null);
  assert.notEqual(rule(raw('<h1>프로젝트</h1><h1>소개</h1>'),'headings').status,'pass');
});
test('HTML: text extraction excludes comments, script, style; decodes entity references',()=>{
  const a=raw('<title>연구 &amp; 실험</title><style>body {font-size:12px}</style><script type="application/json">{"text":"데이터 100%"}</script><!-- <h1>비공개</h1> --><h1>소식</h1><p>여름 &amp; 겨울</p>');
  assert.equal(a.doc.title,'연구 & 실험');assert.equal(a.doc.headings.length,1);
  assert.doesNotMatch(a.doc.text,/font-size|100%|비공개/);
  assert.match(a.doc.text,/여름 & 겨울/);
});
test('AEO: a real @graph contains three distinct types; malformed JSON is not a valid schema',()=>{
  const types=fixture.doc.schemas.flatMap(s=>s['@type']);
  for(const s of graph['@graph']) assert.ok(types.includes(s['@type']),s['@type']);
  for(const id of ['schema','faq','howto'])check(fixture,id,'pass');
  const a=raw(html.replace(JSON.stringify(graph),'{"@context":'));
  assert.notEqual(rule(a,'schema').status,'pass');assert.equal(a.doc.schemas.length,0);
});
test('AEO: visible steps and FAQ without markup must not score a schema pass',()=>{
  const a=raw(body);
  assert.equal(a.doc.faq.length>=2,true);assert.deepEqual(a.doc.steps.slice(0,3),steps);
  assert.notEqual(rule(a,'faq').status,'pass');assert.notEqual(rule(a,'howto').status,'pass');
  assert.notEqual(rule(a,'schema').status,'pass');
});
for(const n of [39,40,60,61]){
  test('AEO: answer boundary '+n+' Korean characters',()=>{
    const a=raw('<h1>안내</h1><p>'+'한'.repeat(n-4)+'입니다.</p>');
    assert.equal(Array.from(a.doc.firstAnswer).length,n);
    assert.equal(rule(a,'answer').status==='pass',n>=40&&n<=60);
  });
}
test('GEO: metadata year and heading numbers alone are not evidence of a statistic',()=>{
  const a=raw('<title>2026년 안내</title><h1>소개</h1><h2>1. 안내</h2><p>검토 방법입니다.</p>');
  assert.notEqual(rule(a,'numbers').status,'pass');
});
test('GEO: explicit entities and public robot allowance; blocked names should not pass',()=>{
  check(fixture,'entities','pass');check(fixture,'llms','pass');check(fixture,'robots','pass');
  const a=raw(html,{entities:'서로다른이름',robots:'User-agent: *\nDisallow: /\n',llms:''});
  for (const id of ['entities','robots','llms'])assert.notEqual(rule(a,id).status,'pass',id);
});
test('Markdown: structures, image text, numbered steps, FAQ and raw links retained',()=>{
  const a=analyze({format:'markdown',source:md,title,description,url});
  assert.equal(a.doc.firstAnswer,answer);
  assert.ok(a.doc.headings.some(x=>x.level===3));assert.equal(a.doc.images[0].alt,'계약 검토 단계');
  assert.deepEqual(a.doc.tables[0].rows,rows);
  assert.ok(a.doc.links.some(x=>x.url==='https://demo.example/price/'));
  assert.deepEqual(a.doc.steps.slice(0,3),steps);assert.ok(a.doc.faq.length>=2);
  check(a,'table','pass');
});
test('Markdown: examples inside code fences do not create real headings or tables',()=>{
  const a=analyze({format:'markdown',source:'# 안내\n\n~~~md\n# 견적\n| A | B |\n| --- | --- |\n| 1 | 2 |\n~~~\n\n문서 본문입니다.'});
  assert.equal(a.doc.headings.length,1);assert.equal(a.doc.tables.length,0);
});
test('Meta input: line-oriented, JSON and actual head fragments',()=>{
  for(const source of ['title: '+title+'\ndescription: '+description+'\nog:image: '+image, JSON.stringify({title,description,ogImage:image}), html.slice(0,html.indexOf('</head>')+7)]){
    const {doc}=analyze({format:'meta',source});
    assert.equal(doc.title,title);assert.equal(doc.description,description);assert.equal(doc.ogImage,image);
  }
});
test('Explicit overrides take precedence over extracted page data; blank override keeps source',()=>{
  const a=raw(html,{title:'내용 검토 안내',description:'',summary:'검토는 한 번에 할 수 있습니다.'});
  assert.equal(a.doc.title,'내용 검토 안내');assert.equal(a.doc.description,description);assert.equal(a.doc.summary,'검토는 한 번에 할 수 있습니다.');
});
test('Overlength source produces explicit warning instead of silent success',()=>{
  const a=raw('가'.repeat(300010));assert.ok(a.warnings.length);assert.ok(a.doc.text.length<=300000);
});
test('GEO: search policy honors named crawler groups and longer path-specific allowance',()=>{
  const blocked='User-agent: *\nDisallow: /ko/\n';
  check(raw(html,{url,robots:blocked+'Allow: /ko/guide/\n'}),'robots','pass');
  const searchGroups=['OAI-SearchBot','Claude-SearchBot','PerplexityBot'].map(x=>'User-agent: '+x).join('\n');
  check(raw(html,{url,robots:blocked+'\n'+searchGroups+'\nAllow: /\n'}),'robots','pass');
  const exceptOne='User-agent: *\nAllow: /\n\nUser-agent: OAI-SearchBot\nDisallow: /ko/guide/\n';
  assert.notEqual(rule(raw(html,{url,robots:exceptOne}),'robots').status,'pass');
});
test('HTML: decorative empty alt is not a missing alt',()=>{
  const a=raw('<img src="leaf.png" alt="">');
  assert.equal(a.doc.images[0].alt,'');
  assert.notEqual(rule(a,'alt').status,'fail');
});
test('Markdown: front matter fields and nested metadata names, not page URL spoofing canonical',()=>{
  const source='---\ntitle: "'+title+'"\ndescription: '+description+'\nog:image: '+image+'\n---\n# 안내\n\n'+answer;
  const {doc}=analyze({format:'markdown',source,url});
  assert.equal(doc.title,title);assert.equal(doc.description,description);assert.equal(doc.ogImage,image);
  assert.equal(doc.canonical,'');assert.equal(doc.firstAnswer,answer);
});
test('GEO: changing only a citation from a second paragraph to the claim improves the assessment',()=>{
  const cite='<a href="https://demo.example/price/">요금 출처</a>';
  const unlinked=raw('<p>사용료는 월 10,000원입니다.</p><p>'+cite+'</p>');
  const linked=raw('<p>사용료는 월 10,000원입니다. '+cite+'</p>');
  assert.notEqual(rule(unlinked,'numbers').status,'pass');check(linked,'numbers','pass');
});
test('AEO: top-level schema array and mixed valid/invalid markup are differentiated',()=>{
  const a=raw(html.replace(JSON.stringify(graph),JSON.stringify(graph['@graph'])));
  assert.equal(a.doc.schemas.length,3);
  const b=raw(html+'<script type="application/ld+json">{</script>');
  assert.notEqual(rule(b,'schema').status,'pass');assert.equal(b.doc.schemas.length,3);
});
test('HTML: skip link and site banner are not the first answer in main content',()=>{
  const a=raw('<a href="#guide">본문으로 이동</a><header><div>프로젝트 안내</div></header><main id="guide"><h1>검토 방법</h1><p>'+answer+'</p></main>');
  assert.equal(a.doc.firstAnswer,answer);
  assert.equal(a.doc.summary,answer);
  check(a,'answer','pass');
});
