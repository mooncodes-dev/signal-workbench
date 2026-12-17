import { readFile, writeFile, mkdir, readdir, lstat, realpath } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { publicFiles } from './site.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = await realpath(path.join(root,'src'));
const {values} = parseArgs({options: {'base-url': {type:'string'}, out: {type:'string'}, preview: {type:'boolean'}}});
if (values.preview && values['base-url'] !== undefined) throw Error('Choose preview or a public base address.');
function siteUrl(str) {
  if (typeof str!=='string' || !/^https:\/\//i.test(str) || /[\\\s?#<>"]/.test(str)) throw Error('Expected --base-url https://HOST/path/ with no query, spaces or fragment.');
  const parsed = new URL(str);
  if (parsed.username || parsed.password || !parsed.host || /[\u0000-\u001f\u007f]/.test(str)) throw Error('Expected a public HTTPS URL without credentials.');
  if (!parsed.pathname.endsWith('/')) parsed.pathname += '/';
  return parsed.href;
}
const base = values.preview ? '' : (values['base-url']!==undefined ? siteUrl(values['base-url']) : process.env.SITE_URL ? siteUrl(process.env.SITE_URL) : '');
const out = path.resolve(values.out || path.join(root,'dist'));
if (values.out==='') throw Error('Output directory cannot be empty');
if (out===src || out.startsWith(src+path.sep) || out===path.parse(out).root) throw Error('Choose an independent output directory.');

const files = new Map();
const requireAssets = ['analyze.mjs','generate.mjs','ui.mjs','zip.mjs','styles.css','index.html','guide.css','icon.svg','share.png'];
for (const item of await readdir(src,{withFileTypes:true})) {
  if (!item.isFile() || !/^[a-zA-Z\d][\w.-]*\.(?:mjs|svg|png|woff2|css|webp|html)$/.test(item.name)) throw Error('Unexpected source or symlink: '+item.name);
  const file = path.join(src,item.name);
  if (item.name.endsWith('.mjs')) {
    const check = spawnSync(process.execPath,['--check',file],{encoding:'utf-8'});
    if (check.status!==0) throw Error(check.stderr||'Invalid JS: '+file);
  }
  files.set(item.name,await readFile(file));
}
for (const name of requireAssets) if (!files.has(name)) throw Error('Missing required asset: '+name);
const template = files.get('index.html').toString();
for (const token of ['<!--SIGNAL_HEAD-->','<!--SIGNAL_GUIDE-->']) if (template.split(token).length!==2) throw Error('Template marker required: '+token);
const generated = publicFiles(template,base);
for (const [name,content] of Object.entries(generated)) files.set(name,content);
for (const tag of generated['index.html'].matchAll(/(?:src|href)="\.\/([^"]+)"/g)) if (!files.has(tag[1])) throw Error('Missing local asset: '+tag[1]);
for (const [name,content] of files) {
  if (!name.endsWith('.mjs')) continue;
  for (const dep of content.toString().matchAll(/(?:\bfrom\s*|\bimport\s*)['"]\.\/([^'"]+)['"]/g)) {
    if (!files.has(dep[1])) throw Error('Unresolved module: '+dep[1]);
  }
}

// Refuse arbitrary existing directories. Never recursively delete a supplied path.
await mkdir(out,{recursive:true});
const resolved = await realpath(out);
if (resolved===src || resolved.startsWith(src+path.sep) || (await lstat(out)).isSymbolicLink()) throw Error('Unsafe output directory');
const existing = await readdir(out,{withFileTypes:true});
if (existing.length && (!existing.some(f=>f.name==='.nojekyll') || !existing.some(f=>f.name==='index.html') ||
    existing.some(entry=>!files.has(entry.name)||!entry.isFile()) ||
    !(await readFile(path.join(out,'index.html'),'utf8')).includes('Signal Workbench'))) {
  throw Error('Use --out with an empty directory. Existing files were not changed.');
}
for (const entry of existing) if ((await lstat(path.join(out,entry.name))).nlink>1) throw Error('Unexpected linked file: '+entry.name);
for (const [name,content] of files) await writeFile(path.join(out,name),content);
console.log('Signal Workbench · '+files.size+' files · '+(base||'preview / noindex')+' → '+out);
if (base && new URL(base).pathname!=='/') console.warn('robots.txt only controls crawlers at the host root: '+new URL('/robots.txt',base).href);
