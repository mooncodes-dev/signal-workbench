// Dependency-free ZIP32, method 0 (store), UTF-8 names, fixed DOS epoch.
// Same inputs → same bytes. No directory entries, symlinks or external reads.
const utf8 = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let v = i;
  for (let bit = 0; bit < 8; bit++) v = (v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0);
  return v >>> 0;
});
export function crc32(data) {
  let value = 0xffffffff;
  for (const byte of data) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

export function makeZip(files) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 1024)
    throw new RangeError('묶을 파일은 1~1,024개여야 합니다.');
  const seen = new Set();
  const maxBytes = 64 * 1024 * 1024;
  let localSize = 0, centralSize = 0;
  const entries = files.map(file => {
    if (!file || typeof file.name !== 'string' || typeof file.content !== 'string')
      throw new TypeError('파일명과 내용은 문자열이어야 합니다.');
    const name = file.name.normalize('NFC');
    if (!name || name.length > 255 || name.trim() !== name ||
        /[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(name) ||
        /[.]$/.test(name) || /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name))
      throw new Error('경로가 없는 안전한 파일명만 사용할 수 있습니다.');
    const key = name.toLowerCase();
    if (seen.has(key)) throw new Error('중복된 파일명입니다.');
    seen.add(key);
    const label = utf8.encode(name);
    if (label.length > 255) throw new RangeError('파일명이 너무 깁니다.');
    if (localSize + file.content.length > maxBytes) throw new RangeError('ZIP 한도는 64 MiB입니다.');
    const data = utf8.encode(file.content), offset = localSize;
    localSize += 30 + label.length + data.length;
    centralSize += 46 + label.length;
    if (localSize + centralSize + 22 > maxBytes) throw new RangeError('ZIP 한도는 64 MiB입니다.');
    return { label, data, offset, crc: crc32(data) };
  });

  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let pos = 0;
  const u16 = n => { view.setUint16(pos, n, true); pos += 2; };
  const u32 = n => { view.setUint32(pos, n, true); pos += 4; };
  const put = a => { out.set(a, pos); pos += a.length; };
  function shared({label, data, crc}) {
    u16(20); u16(0x0800); u16(0); u16(0); u16(33); // 1980-01-01
    u32(crc); u32(data.length); u32(data.length); u16(label.length); u16(0);
  }
  for (const e of entries) {
    u32(0x04034b50); shared(e); put(e.label); put(e.data);
  }
  for (const e of entries) {
    u32(0x02014b50); u16(20); shared(e);
    u16(0); u16(0); u16(0); u32(0); u32(e.offset); put(e.label);
  }
  u32(0x06054b50); u16(0); u16(0); u16(entries.length); u16(entries.length);
  u32(centralSize); u32(localSize); u16(0);
  if (pos !== out.length) throw new Error('ZIP의 크기를 확인할 수 없습니다.');
  return out;
}
