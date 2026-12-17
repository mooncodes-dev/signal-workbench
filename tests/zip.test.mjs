import test from 'node:test';
import assert from 'node:assert/strict';
import {makeZip} from '../src/zip.mjs';
import {verifyZip} from './read-zip.mjs';
test('ZIP: independent reader checks both headers, directory offsets, zlib CRC and exact UTF-8 text',()=>{
  const files=[{name:'검토 안내.txt',content:'서울\n東京 ☕\n'.repeat(4000)},{name:'빈 문서.md',content:''}];
  const zip=makeZip(files);verifyZip(zip,files);
  assert.deepEqual(makeZip(files),zip);
});
test('ZIP: rejects duplicate names, paths, Windows reserved names, non-text entries, invalid count',()=>{
  const file={name:'doc.txt',content:'a'};
  for (const input of [[],[file,file],[file,{...file,name:'DOC.txt'}],[{name:'file.txt',content:123}],[{...file,name:'folder/file'}],[{...file,name:'NUL.txt'}],Array(1025).fill(file)])assert.throws(()=>makeZip(input));
});
