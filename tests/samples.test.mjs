import test from 'node:test';
import assert from 'node:assert/strict';
import {samples} from '../src/samples.mjs';
import {analyze} from '../src/analyze.mjs';
import {generate} from '../src/generate.mjs';
import {makeZip} from '../src/zip.mjs';
import {verifyZip} from './read-zip.mjs';

for(const format of ['html','markdown','meta']){
  test('shipped sample: '+format+' → analysis → drafts → all files read back from ZIP',()=>{
    const input={format,source:samples[format]};
    assert.ok(input.source?.trim());
    const a=analyze(input),files=generate(input,a);
    assert.ok(a.doc.title&&a.doc.summary);
    assert.match(a.doc.url,/^https:\/\//);
    assert.ok(a.checks.some(c=>c.status==='warn'||c.status==='fail'));
    const schema=JSON.parse(files.find(f=>f.name==='schema.jsonld').content)['@graph'];
    const faq=schema.find(s=>s['@type']==='FAQPage');
    const steps=schema.find(s=>s['@type']==='HowTo');
    if(format==='meta'){
      assert.equal(faq,undefined);assert.equal(steps,undefined);
      for(const name of ['faq.html','comparison.html'])assert.ok(files.find(f=>f.name===name).warnings.length);
    } else {
      assert.equal(faq.mainEntity.length,a.doc.faq.length);assert.ok(faq.mainEntity.length>0);
      assert.equal(steps.step.length,a.doc.steps.length);assert.ok(steps.step.length>1);
      assert.ok(a.doc.tables[0].rows.length);
      assert.ok(files.find(f=>f.name==='comparison.html').content.includes(a.doc.tables[0].rows[0][0]));
    }
    assert.equal(files.length,7);verifyZip(makeZip(files),files);
  });
}
