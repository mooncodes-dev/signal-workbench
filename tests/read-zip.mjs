// Small *test reader* for the workbench's exact ZIP32 UTF-8/Store profile.
// Verify the central directory against local headers, raw UTF-8 bytes and
// Node zlib's native CRC. Not intended for general ZIP or untrusted input.
import assert from 'node:assert/strict';
import {crc32} from 'node:zlib';

export function verifyZip(zip, expected){
  assert.ok(zip instanceof Uint8Array);
  const b=Buffer.from(zip);
  const n=p=>b.readUInt16LE(p);
  const u=p=>b.readUInt32LE(p);
  const end=b.length-22;
  assert.equal(u(end),0x06054b50);
  assert.equal(n(end+8),expected.length);
  assert.equal(n(end+10),expected.length);
  assert.equal(n(end+20),0);
  const central=u(end+16);
  assert.equal(central+u(end+12),end);
  let c=central,p=0;
  for(const {name,content} of expected){
    assert.equal(u(c),0x02014b50);assert.equal(u(p),0x04034b50);
    assert.equal(u(c+42),p);
    assert.equal(n(c+8),0x800);assert.equal(n(c+10),0);
    assert.deepEqual(b.subarray(c+6,c+32),b.subarray(p+4,p+30));
    const length=n(c+28);const nat=Buffer.from(name.normalize('NFC'));
    assert.deepEqual(b.subarray(c+46,c+46+length),nat);assert.deepEqual(b.subarray(p+30,p+30+length),nat);
    const start=p+30+length+n(p+28),size=u(c+20);assert.equal(size,u(c+24));
    const data=b.subarray(start,start+size);
    assert.equal(crc32(data),u(c+16));assert.deepEqual(data,Buffer.from(content));
    c+=46+length+n(c+30)+n(c+32);p=start+size;
  }
  assert.equal(c,end);assert.equal(p,central);
}
