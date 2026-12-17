import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/generate.mjs';
import {answer,title,url} from './fixtures.mjs';
const file=(name,input,doc={})=>generate(input,{doc}).find(f=>f.name===name);
test('generator: opt-in does not truncate an answer or invent a qualifying sentence',()=>{
  const long='의미를 바꾸지 않도록 한 문장을 생략하지 않고 그대로 옮기며, 숫자와 예외 조항까지 모두 보존해야 하는 사례입니다. 예외도 있습니다.';
  const output=file('faq.html',{summary:long});
  assert.ok(output.content.includes(long));assert.ok(output.warnings.some(w=>w.includes('40')));
  const sentence=file('faq.html',{},{firstAnswer:answer+' 다음 문장에는 검토자의 성명이 있습니다.'});
  assert.ok(sentence.content.includes('<p>'+answer+'</p>'));
});
test('generator: confidential signed addresses omitted, relative representative image resolved with page origin',()=>{
  const signed=file('head.html',{title,url:url+'?signature=synthetic',image:''});
  assert.doesNotMatch(signed.content,/signature=synthetic|<link rel="canonical"/);
  const plain=file('head.html',{title,url:url+'#section',image:'/img/cover.png'});
  assert.ok(plain.content.includes('https://demo.example/img/cover.png'));
  assert.ok(plain.content.includes(url));assert.ok(!plain.content.includes('#section'));
});
test('generator: search control is independent from training permission',()=>{
  const training=file('robots.txt',{allowTraining:true,allowSearch:false,robots:'User-agent: *\nDisallow: /drafts/'});
  assert.match(training.content,/User-agent: GPTBot\nAllow: \//);
  assert.match(training.content,/User-agent: Claude-SearchBot\nDisallow: \//);
  assert.ok(training.warnings.length>=2);
});
test('generator: valid multilingual table preserved; ragged data returns a warning and editable template',()=>{
  const table={headers:['상품','종류','가격'],rows:[['오전','가',1],['오후','나',2]]};
  const good=file('comparison.html',{},{tables:[table]});assert.ok(good.content.includes('오후'));
  const invalid=file('comparison.html',{},{tables:[{...table,rows:[['부분','두 칸']]}]});
  assert.ok(invalid.warnings.length);assert.doesNotMatch(invalid.content,/두 칸/);assert.match(invalid.content,/scope="col"/);
});
test('generator: software and organization only when sourced; no unsupplied rating or offer',()=>{
  const doc={schemas:[{'@type':'SoftwareApplication',name:'견적선',operatingSystem:'Web'},{'@type':'Organization',name:'연구소'}]};
  const graph=JSON.parse(file('schema.jsonld',{url,title},doc).content)['@graph'];
  assert.equal(graph.find(x=>x['@type']==='SoftwareApplication').name,'견적선');
  assert.equal(graph.find(x=>x['@type']==='Organization').name,'연구소');
  assert.ok(graph.every(node=>!node.aggregateRating&&!node.offers));
});
