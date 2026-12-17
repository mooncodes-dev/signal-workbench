// Offline editorial audit. No DOM, URL fetches, evaluation, or HTML rendering.
// A lightweight tokenizer deliberately covers common publishing markup, not browser repair.
export const LIMITS = Object.freeze({ source: 300000, robots: 100000, llms: 100000, field: 4000 });
const BOTS = ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'GPTBot', 'ClaudeBot'];
const clean = s => String(s ?? '').replace(/\s+/gu, ' ').trim();
const count = s => s.length - (s.match(/[\ud800-\udbff][\udc00-\udfff]/g)?.length || 0);
const short = (s, n=100) => s.length > n && (s.length > 2*n || count(s) > n) ? [...s.slice(0,2*n)].slice(0,n-1).join('') + '…' : s;
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const mdText = s => esc(s).replace(/[\\[\]!*_`#~|]/g,'\\$&');
const htmlEntities = { amp:'&', gt:'>', lt:'<', quot:'"', apos:"'", nbsp:' ', ndash:'–', mdash:'—', hellip:'…', copy:'©', reg:'®', middot:'·', bull:'•', laquo:'«', raquo:'»', ldquo:'“', rdquo:'”', lsquo:'‘', rsquo:'’' };
function decode(s) {
  return s.replace(/&(#(?:x[\da-f]{1,8}|\d{1,9})|[a-z]{2,12});/gi, (match, name) => {
    if (name[0] !== '#') return Object.hasOwn(htmlEntities,name.toLowerCase()) ? htmlEntities[name.toLowerCase()] : match;
    const num = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2),16) : Number(name.slice(1));
    return num > 0 && num <= 0x10ffff && !(num >= 0xd800 && num <= 0xdfff) ? String.fromCodePoint(num) : '�';
  });
}
function urlObject(s) {
  if (!s || s.length>4096 || !/^https?:\/\/[^\s/?#]/i.test(s) || /[\s\\<>"\u0000-\u001f\u007f]|%(?:00|0a|0d)/i.test(s)) return null;
  try {
    const u = new URL(s);
    if ([...u.searchParams.keys()].some(k=>/^(?:access_token|auth|token|key|code|session|api[_-]?key|signature|sig|x-amz-.+|x-goog-.+)$/i.test(k))) return null;
    return u.username || u.password || !u.hostname ? null : u;
  } catch { return null; }
}
function limited(value,key,max,warnings) {
  if (typeof value !== 'string') return '';
  if (value.length <= max) return value;
  warnings.push(key + ': ' + max.toLocaleString('ko-KR') + '자 한도까지만 분석했습니다. 전체 문서를 나눠 입력하세요.');
  return value.slice(0,max).replace(/[\ud800-\udbff]$/,'');
}
const isQuestion = text => /[?？]\s*$|(?:할까요|인가요|나요|합니까|습니까|어떻게|무엇인가|이란|이란 무엇인가|어디서|왜|얼마인가|방법은)\s*$|^(?:what|why|how|when|where|who|can|does|is|are)\s|^Q[.:)\s]/iu.test(text);
const typesOf = o => [o?.['@type']].flat().filter(x => typeof x === 'string').map(t => t.replace(/^https?:\/\/schema\.org\//i,''));
const values = o => Array.isArray(o) ? o : o != null ? [o] : [];
function emptyDoc() {
  return {
    title:'',description:'',url:'',canonical:'',siteName:'',ogTitle:'',ogDescription:'',ogImage:'',ogUrl:'',ogType:'',image:'',
    text:'',summary:'',firstAnswer:'',paragraphs:[],headings:[],images:[],links:[],tables:[],steps:[],faq:[],schemas:[],entities:[],
    schemaTypes:[],entityStats:[],crawlerAccess:[],robotsMeta:'',numericClaims:0,sourcedClaims:0
  };
}
const keyMap = {
  'title':'title','description':'description','url':'url','canonical':'canonical','link':'canonical',
  'ogtitle':'ogTitle','ogdescription':'ogDescription','ogurl':'ogUrl','ogimage':'ogImage','ogsite_name':'siteName',
  'og:site_name':'siteName','site_name':'siteName','sitename':'siteName','image':'image','summary':'summary',
  'og:title':'ogTitle','og:description':'ogDescription','og:url':'ogUrl','og:image':'ogImage','robots':'robotsMeta',
  'og:type':'ogType','ogtype':'ogType',
  '제목':'title','설명':'description','대표주소':'canonical','페이지주소':'url','요약':'summary'
};
function collector(doc,warnings) {
  const seen = Object.create(null), raw = [], statements = [];
  let q = '', invalid = 0, blocks = 0, graphTruncated = false;
  function meta(name,value) {
    const k = clean(name).toLowerCase();
    if (!Object.hasOwn(keyMap,k) || typeof value !== 'string') return;
    const f = keyMap[k];
    seen[f] = (seen[f] || 0)+1;
    if (!doc[f]) doc[f] = clean(value);
    else if (f === 'robotsMeta') doc[f] += ',' + clean(value);
  }
  function metaLines(text) {
    if (text.trimStart().startsWith('{')) {
      try { for (const [k,v] of Object.entries(JSON.parse(text))) meta(k,v); }
      catch { warnings.push('메타 JSON을 읽지 못했습니다. 큰따옴표와 쉼표를 확인하세요.'); }
      return;
    }
    for (const line of text.split(/\r?\n/)) {
      const m = line.trim().match(/^((?:og:)?[\p{L}_-]+)\s*[:=]\s*(.+)$/iu);
      if (m) meta(m[1],m[2].replace(/^(["'])(.*)\1$/,'$2'));
    }
  }
  function schema(source) {
    blocks++;
    let obj;
    try { obj = JSON.parse(source.replace(/^\uFEFF/,'').trim()); }
    catch { invalid++; return; }
    const queue = values(obj).slice(0,1501);
    let typed = false;
    for (let i=0; i < queue.length && i < 1500; i++) {
      const o = queue[i];
      if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
      if (typesOf(o).length > 0) {
        typed = true;
        if (doc.schemas.length < 1500) doc.schemas.push(o);
        else graphTruncated = true;
      }
      for (const child of values(o['@graph'])) {
        if (queue.length >= 1500) { graphTruncated = true; break; }
        queue.push(child);
      }
    }
    if (!typed) invalid++;
    if (queue.length>1500) graphTruncated = true;
  }
  function add(kind,body,linked=false,level=0) {
    const text = clean(body);
    if (kind === 'heading') {
      doc.headings.push({level,text});
      q = isQuestion(text) ? text : '';
    } else if (kind === 'prompt') {
      q = text;
    } else if (text) {
      if (kind === 'paragraph' || kind === 'answer' || kind === 'plain') {
        if (kind !== 'answer') doc.paragraphs.push(text);
        if (q) {
          doc.faq.push({question:q, answer:text});
          q = '';
        }
      }
      if (kind === 'step' || kind === 'bullet') q='';
      if (kind === 'step') doc.steps.push(text);
      statements.push({text,linked});
    }
    if (text) raw.push(text);
  }
  function table(list) {
    q='';
    const rows = list.filter(r=>r.cells.some(s=>s));
    if (!rows.length) return;
    const withHead = rows[0].isHead;
    const fields = withHead ? rows[0].cells : [];
    doc.tables.push({headers:fields,rows:rows.slice(withHead?1:0).map(r=>r.cells)});
    for (const r of rows) {
      const line = r.cells.join(' · ');
      raw.push(line);
      if (!r.isHead) statements.push({text:line, linked:r.linked});
    }
  }
  return { meta,metaLines,schema,add,table,finish(){
    doc.firstAnswer ||= doc.paragraphs[0] || '';
    doc.text = raw.join('\n');
    doc.schemaTypes = [...new Set(doc.schemas.flatMap(typesOf))];
    if (graphTruncated) warnings.push('JSON-LD 자료가 많아 최대 1,500개 노드만 분석했습니다.');
    return {seen,invalid,blocks,statements};
  }};
}
// Bounded streaming tokenizer: quoted > is not the end of an opening tag.
function tagEnd(s,at) {
  let quote='';
  for (let i=at; i<s.length; i++) {
    const ch=s[i];
    if (quote) { if (ch===quote) quote=''; }
    else if (ch === '"' || ch === "'") quote=ch;
    else if (ch === '>') return i;
  }
  return -1;
}
function attributes(s) {
  const attrs = Object.create(null);
  const rx = /([^\s"'<>=\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/gu;
  for (const m of s.matchAll(rx)) {
    const key=m[1].toLowerCase();
    if (!Object.hasOwn(attrs,key)) attrs[key]=decode(m[2]??m[3]??m[4]??'');
  }
  return attrs;
}
function parseHTML(s,doc,c,warnings) {
  let at=0, buf='', kind='plain', level=0, activeLink=null, linked=false, row=null, table=null;
  let mainDepth=0, afterTitle=false, answerPriority=0;
  const list=[], hidden=[];
  const tagName=/^\s*(\/?)\s*([a-zA-Z][^\s/>]*)/;
  const voids=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  const rawTags=new Set(['script','style','title','textarea','iframe']);
  const ignore=new Set(['template','noscript','pre','code','svg','math','nav','footer','select','button']);
  const simpleBlock = /^(?:div|main|section|article|address|header|aside|figure|figcaption|form|blockquote|dl|details|hr|body)$/;
  function flush() {
    // Skip links and site banners frequently precede the actual first paragraph.
    if (kind==='heading' && level===1) afterTitle=true;
    if (kind==='paragraph') {
      const priority=1+(mainDepth>0?2:0)+(afterTitle?1:0);
      if (priority>answerPriority && clean(buf)) {
        doc.firstAnswer=clean(buf);
        answerPriority=priority;
      }
    }
    if (kind==='cell' && row) {
      row.cells.push(clean(buf));
      row.linked = row.linked || linked;
    } else c.add(kind,buf,linked,level);
    buf='';kind='plain';level=0;linked=false;
  }
  function finishRow() {
    if (row && table) table.push(row);
    row=null;
  }
  function finishTable() {
    finishRow();
    if (table) c.table(table);
    table=null;
  }
  function chars(t) {
    if (!hidden.length) {
      const body=decode(t);
      buf+=body;
      if (activeLink) activeLink.text+=body;
    }
  }
  while (at<s.length) {
    const p=s.indexOf('<',at);
    if (p===-1) { chars(s.slice(at));break; }
    chars(s.slice(at,p));
    if (s.startsWith('<!--',p)) {
      const end=s.indexOf('-->',p+4); at=end<0?s.length:end+3; continue;
    }
    if (!/[a-zA-Z/!?]/.test(s[p+1]??'')) { chars('<');at=p+1;continue; }
    const end=tagEnd(s,p+1);
    if (end<0) { chars(s.slice(p)); break; }
    const tok=s.slice(p+1,end);
    at=end+1;
    const m=tok.match(tagName);
    if (!m) continue;
    const closed=!!m[1], name=m[2].toLowerCase();
    const a=closed ? {} : attributes(tok.slice(m[0].length));
    if (!closed && rawTags.has(name)) {
      const close=new RegExp('</'+name+'\\s*>','ig');
      close.lastIndex=at;
      const match=close.exec(s);
      const payload=s.slice(at,match?.index??s.length);
      at=match?close.lastIndex:s.length;
      if (!hidden.length && name==='title') c.meta('title',decode(payload));
      if (!hidden.length && name==='script' && /^application\/ld\+json(?:\s*;|$)/i.test(a.type?.trim()||'')) c.schema(payload);
      continue;
    }
    if (hidden.length) {
      if (closed && name===hidden[hidden.length-1]) hidden.pop();
      else if (!closed && !voids.has(name) && name===hidden[hidden.length-1] && !tok.endsWith('/')) hidden.push(name);
      continue;
    }
    if (!closed && (ignore.has(name) || Object.hasOwn(a,'hidden') || a['aria-hidden']==='true')) {
      if (!voids.has(name) && !tok.endsWith('/')) hidden.push(name);
      continue;
    }
    if (name==='meta' && !closed) {
      const key = (a.name || a.property || '').trim().toLowerCase();
      if (['description','robots','og:title','og:description','og:url','og:image','og:site_name','og:type'].includes(key)) c.meta(key,a.content??'');
    } else if (name==='link' && !closed && /(?:^|\s)canonical(?:$|\s)/i.test(a.rel||'')) c.meta('canonical',a.href??'');
    else if (name==='img' && !closed) doc.images.push({src:a.src||'',alt:a.alt??null});
    else if (name==='a') {
      if (closed) {
        if (activeLink?.url) doc.links.push({url:activeLink.url,text:clean(activeLink.text)});
        activeLink=null;
      } else {
        activeLink={url:a.href||'',text:''};
        if (urlObject(activeLink.url)) linked=true;
      }
    } else if (name==='br') chars(' ');
    else if (/^h[1-6]$/.test(name)) {
      flush();
      if (!closed) { kind='heading';level=Number(name[1]); }
    } else if (name==='p' || name==='dd' || name==='summary' || name==='dt') {
      if (kind==='cell' || kind==='step' || kind==='bullet' || (kind==='answer' && name==='p')) { chars(' ');continue; }
      flush();
      if (!closed) kind=name==='p'?'paragraph':name==='dd'?'answer':'prompt';
    } else if (name==='ol' || name==='ul') {
      flush();
      if (closed) list.pop(); else list.push(name);
    } else if (name==='li') {
      flush();
      if (!closed) kind=list.at(-1)==='ol'?'step':'bullet';
    } else if (name==='table') {
      flush();finishTable();if (!closed) table=[];
    } else if (name==='tr') {
      flush();finishRow();
      if (!closed) row={cells:[],isHead:false,linked:false};
    } else if (name==='th' || name==='td') {
      flush();
      if (!closed) {
        row ??= {cells:[],isHead:false,linked:false};
        if (name==='th' && !table?.length) row.isHead=true;
        kind='cell';
      }
    } else if (simpleBlock.test(name)) {
      if (['step','bullet','cell','heading','prompt'].includes(kind)) chars(' ');
      else flush();
      if (name==='main' || name==='article') mainDepth=Math.max(0,mainDepth+(closed?-1:1));
    }
  }
  flush();finishTable();
  if (hidden.length) warnings.push('일부 닫히지 않은 숨김·코드 영역은 본문 분석에서 제외했습니다.');
}

function parseMarkdown(s,doc,c) {
  const lines=s.split(/\r\n?|\n/);
  let start=0, fence='', buffer=[], comment=false, script=null;
  if (lines[0]?.trim()==='---') {
    const end=lines.findIndex((l,i)=>i>0 && l.trim()==='---');
    if (end>0) { c.metaLines(lines.slice(1,end).join('\n')); start=end+1; }
  }
  function inline(text) {
    let linked=false;
    const raw=text.replace(/`[^`\n]{0,2048}`/g,' ')
      .replace(/(!?)\[([^\]\n]{0,2048})\]\(([^\s)\n]{1,2048})(?:[ \t]+["'][^"']{0,512}["'])?\)/g,(_,image,label,href)=>{
        const url=decode(href.replace(/^<|>$/g,''));
        if (image) { doc.images.push({src:url,alt:decode(label)}); return ''; }
        doc.links.push({url,text:decode(label)});
        linked ||= !!urlObject(url);
        return label;
      })
      .replace(/<img\b([^>]{0,4096})>/gi,(_,attrs)=>{
        const a=attributes(attrs);doc.images.push({src:a.src||'',alt:a.alt??null});return '';
      })
      .replace(/<a\s([^>]{0,4096})>/gi,(_,attrs)=>{
        const url=attributes(attrs).href;
        if (url) { doc.links.push({url,text:''}); linked ||= !!urlObject(url); }
        return '';
      })
      .replace(/<(https?:\/\/[^<>\s]+)>/gi,'$1')
      .replace(/<\/?[a-z][\w-]*(?:\s[^>]{0,4096})?>/gi,'')
      .replace(/\*\*|__|~~/g,'').replace(/\\([|_*])/g,'$1');
    for (const match of raw.matchAll(/https?:\/\/[^\s<>]+/gi)) {
      const url=match[0].replace(/[.,;!?)]{1,5}$/,'');
      if (urlObject(url)) { doc.links.push({url,text:url}); linked=true; }
    }
    return {text:clean(decode(raw)),linked};
  }
  function add(kind,text,level) {
    const item=inline(text);
    c.add(kind,item.text,item.linked,level);
  }
  function flush() { if (buffer.length) { add('paragraph',buffer.join(' '));buffer=[]; } }
  const splitRow=l=>l.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/);
  function readRow(line,isHead) {
    const values=splitRow(line).map(inline);
    return {cells:values.map(v=>v.text), linked:values.some(v=>v.linked),isHead};
  }
  for (let i=start;i<lines.length;i++) {
    let line=lines[i].trim();
    if (fence) {
      if (line.startsWith(fence) && (/^`+$/.test(line)||/^~+$/.test(line))) fence='';
      continue;
    }
    if (!script && !comment && /^(`{3,}|~{3,})/.test(line)) {flush();fence=line.match(/^(?:`+|~+)/)[0];continue;}
    if (comment) {
      if (!line.includes('-->')) continue;
      comment=false;line=line.slice(line.indexOf('-->')+3);
    }
    if (line.includes('<!--')) {
      const parts=[];
      let from=0;
      for (;;) {
        const open=line.indexOf('<!--',from);
        if (open<0) {parts.push(line.slice(from));break;}
        parts.push(line.slice(from,open));
        const close=line.indexOf('-->',open+4);
        if (close<0) {comment=true;break;}
        from=close+3;
      }
      line=parts.join('').trim();
    }
    const m=line.match(/^<script\b([^>]*)>/i);
    if (script || m) {
      if (!script) {
        flush();script={ld:/^application\/ld\+json/i.test(attributes(m[1]).type??''),lines:[]};
        line=line.slice(m[0].length);
      }
      const end=line.search(/<\/script\s*>/i);
      script.lines.push(end<0?line:line.slice(0,end));
      if (end>=0) { if (script.ld) c.schema(script.lines.join('\n'));script=null; }
      continue;
    }
    if (!line) {flush();continue;}
    const heading=line.match(/^(#{1,6})\s+(.+)/);
    if (heading) {flush();add('heading',heading[2].replace(/\s{1,32}#+$/,''),heading[1].length); continue;}
    const next=lines[i+1]?.trim()||'';
    if (line.includes('|') && next.includes('|') && splitRow(next).every(v=>/^:?-{3,}:?$/.test(v.trim()))) {
      flush();const rows=[readRow(line,true)];
      i++;
      while (lines[i+1]?.includes('|') && lines[i+1]?.trim() && !/^#{1,6}\s/.test(lines[i+1])) rows.push(readRow(lines[++i],false));
      c.table(rows);continue;
    }
    if (/^(?:=+|-{2,})$/.test(next)) {
      flush();add('heading',line,next[0]==='='?1:2);i++;continue;
    }
    if (/^[-*+][ \t]/.test(line)) {flush();add('bullet',line.slice(2));continue;}
    const numbered=line.match(/^\d{1,9}[.)]\s+(.*)/);
    if (numbered) { flush();add('step',numbered[1]);continue; }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {flush();continue;}
    buffer.push(line.replace(/^>\s?/, ''));
  }
  flush();
}

// RFC 9309-inspired local inference. Exact crawler product tokens take precedence
// over '*'. Wildcards use string operations, never a RegExp supplied by a page.
function normalizedPath(path) {
  return path.replace(/[^\x21-\x7e]+/gu,s=>encodeURIComponent(s.replace(/[\ud800-\udfff]/gu,'�')))
    .replace(/%[a-f0-9]{2}/gi,m=>{
      const ch=String.fromCharCode(parseInt(m.slice(1),16));
      return /[a-z0-9_.~-]/i.test(ch)?ch:m.toUpperCase();
    });
}
function pathMatch(path,pattern) {
  const exact=pattern.endsWith('$');
  const plain=exact?pattern.slice(0,-1):pattern;
  if (!plain.includes('*')) return exact?path===plain:path.startsWith(plain);
  const segments=plain.split('*');
  const prefix=segments.shift(), suffix=segments.pop();
  if (!path.startsWith(prefix)) return false;
  let pos=prefix.length;
  for (const section of segments) {
    if (!section) continue;
    const found=path.indexOf(section,pos);
    if (found<0) return false;
    pos=found+section.length;
  }
  return exact ? (pos+suffix.length<=path.length && path.endsWith(suffix)) : path.indexOf(suffix,pos)>=0;
}
function robotsCheck(source,target) {
  const groups=[];
  let current=null, skipped=0;
  for (const raw of source.split(/\r\n?|\n/)) {
    const line=raw.split('#',1)[0].trim();
    if (!line) continue;
    const colon=line.indexOf(':');
    if (colon===-1) { skipped++;continue; }
    const field=line.slice(0,colon).trim().toLowerCase();
    const val=line.slice(colon+1).trim();
    if (field==='user-agent') {
      if (!/^(?:\*|[a-z_-]+)$/i.test(val)) { skipped++;continue; }
      if (!current || current.started) {
        current={bots:new Set(),rules:[],started:false};
        groups.push(current);
      }
      current.bots.add(val.toLowerCase());
    } else if (['allow','disallow'].includes(field)) {
      if (!current) {skipped++;continue;}
      current.started=true;
      if (!val) continue;
      if (!val.startsWith('/')) {skipped++;continue;}
      const pattern=normalizedPath(val);
      if (pathMatch(target,pattern)) current.rules.push({pattern,allow:field==='allow',size:pattern.replace(/%[\da-f]{2}/gi,'_').length});
    }
  }
  const access=BOTS.map((bot,index)=>{
    const direct=groups.filter(g=>g.bots.has(bot.toLowerCase()));
    const relevant=direct.length ? direct : groups.filter(g=>g.bots.has('*'));
    let best=null;
    for (const group of relevant) for (const r of group.rules) {
      if (!best || r.size>best.size || (r.size===best.size && r.allow)) best=r;
    }
    return {bot,scope:index<3?'search':'training',allowed:groups.length ? (best?.allow??true):null,
      rule:best?((best.allow?'Allow: ':'Disallow: ')+best.pattern):'', explicit:direct.length>0};
  });
  return {access,skipped};
}
function allPresent(fields) { return fields.every(s=>typeof s==='string' && s.trim()); }
function entityStats(doc,raw,warnings) {
  const names=raw.split(/[,;\n、，]/u).map(clean).filter(Boolean);
  if (!names.length) {
    const org=doc.schemas.find(x=>typesOf(x).some(t=>['Organization','Product','Person','Brand','LocalBusiness','SoftwareApplication'].includes(t)) && typeof x.name==='string');
    if (org) names.push(clean(org.name));
    if (doc.siteName) names.push(doc.siteName);
  }
  const unique=[...new Set(names)].filter(Boolean);
  if (unique.length>24) warnings.push('엔티티는 중복을 제외한 앞 24개 명칭만 측정했습니다.');
  const terms=unique.slice(0,24);
  const body=doc.text.toLocaleLowerCase('ko-KR');
  const total=count(body);
  doc.entities=terms;
  doc.entityStats=terms.map(term=>{
    const label=term.toLocaleLowerCase('ko-KR');
    let hits=0, offset=0;
    while ((offset=body.indexOf(label,offset))>=0) {hits++;offset+=label.length;}
    return {term,hits,percent:total?Math.round(1000*hits*count(label)/total)/10:0};
  });
}
function assess(doc,stat,format,llms,robots,rawTerms,warnings) {
  const checks=[];
  function check(area,id,label,status,detail,patch='') {
    checks.push({id,area,label,status,detail,patch});
  }
  const seo=(...args)=>check('seo',...args);
  const aeo=(...args)=>check('aeo',...args);
  const geo=(...args)=>check('geo',...args);
  const {seen,invalid,blocks,statements}=stat;
  const page=urlObject(doc.url);
  const h1s=doc.headings.filter(h=>h.level===1);
  const title=doc.title || h1s[0]?.text || doc.headings[0]?.text || '[페이지 핵심 주제]';
  const summary=doc.summary || doc.description || '[본문의 핵심 답변을 입력하세요]';
  const metaOnly=format==='meta' && !doc.text;
  const rawCanon=urlObject(doc.canonical);
  const alternate=page && rawCanon && page.href.split('#')[0]!==rawCanon.href.split('#')[0];
  const canonical=rawCanon?.href.split('#')[0] || page?.href.split('#')[0] || '[페이지의 절대 URL]';
  if (/(?:^|[,\s])(?:noindex|none)(?:[,\s]|$)/i.test(doc.robotsMeta)) warnings.push('메타 robots에 noindex 또는 none이 있습니다. 공개 색인을 원하면 의도한 정책인지 확인하세요.');
  const titleCount=count(doc.title);
  seo('title','페이지 제목',!doc.title?'fail':seen.title>1 || titleCount>70?'warn':'pass',
    !doc.title?'title이 비어 있습니다.':titleCount+'자'+(seen.title>1?' · 제목이 여러 개입니다.':titleCount>70?' · 핵심어가 뒤로 밀릴 수 있습니다.':' · 문서 제목 확인'),
    '대표 제목 하나만 남기세요. 편집 예시:\n<title>'+esc(short(title,70))+'</title>');
  const descCount=count(doc.description);
  seo('description','메타 설명',!doc.description?'fail':seen.description>1 || descCount>170?'warn':'pass',
    !doc.description?'description이 없습니다.':descCount+'자'+(seen.description>1?' · 설명이 중복됩니다.':descCount>170?' · 요지를 앞에 배치하세요.':' · 메타 설명 확인'),
    '본문에 맞게 다듬은 설명 한 개를 head에 두세요.\n<meta name="description" content="'+esc(short(doc.description || summary,170))+'">');
  const og={title:doc.ogTitle,description:doc.ogDescription,url:urlObject(doc.ogUrl)?.href,image:urlObject(doc.ogImage)?.href};
  const missing=Object.keys(og).filter(k=>!og[k]);
  const suggested={title:short(title,70),description:short(doc.description||summary,170),url:canonical,image:urlObject(doc.image)?.href || '[대표 이미지의 공개 절대 URL]'};
  seo('og','공유 미리보기 · OG',missing.length===4?'fail':missing.length?'warn':'pass',
    missing.length?'누락 또는 값 확인: '+missing.map(k=>'og:'+k).join(', '):'제목·설명·URL·이미지 4가지 확인',
    (missing.length?missing:Object.keys(og)).map(k=>'<meta property="og:'+k+'" content="'+esc(og[k]||suggested[k])+'">').join('\n'));
  seo('canonical','대표 URL',!rawCanon?'fail':rawCanon.hash || seen.canonical>1 || alternate?'warn':'pass',
    !doc.canonical?'대표 링크가 없습니다.':!rawCanon?'인증 정보가 없는 공개 절대 HTTP(S) URL인지 확인하세요.':seen.canonical>1?'대표 링크가 중복됩니다.':rawCanon.hash?'페이지 조각(#)을 제외하세요.':alternate?'입력한 페이지와 대표 주소가 다릅니다. 의도한 중복 페이지인지 확인하세요.':short(doc.canonical),
    '대표 주소를 확인해 한 번만 삽입하세요.\n<link rel="canonical" href="'+esc(canonical)+'">');
  const jumpIndex=doc.headings.findIndex((h,i)=>h.level > (doc.headings[i-1]?.level??0)+1);
  const jump=doc.headings[jumpIndex], targetLevel=(doc.headings[jumpIndex-1]?.level??0)+1;
  const empty=doc.headings.some(h=>!h.text);
  seo('headings','제목 계층',metaOnly?'na':!h1s.length?'fail':h1s.length!==1 || jump || empty?'warn':'pass',
    metaOnly?'메타만 입력되어 제목 계층은 제외합니다.':'H1 '+h1s.length+'개 · 전체 '+doc.headings.length+'개'+(jump?' · 건너뛴 H'+jump.level+' '+short(jump.text,40):empty?' · 빈 제목이 있습니다.':''),
    '문서 주제는 H1 하나, 섹션은 H2, 세부 절은 H3로 순서대로 배치하세요.\n'+
    (jump?'H'+jump.level+' → <h'+targetLevel+'>'+esc(short(jump.text,80))+'</h'+targetLevel+'>':'<h1>'+esc(short(title,70))+'</h1>'));
  const missingAlt=doc.images.filter(im=>im.alt===null), decorative=doc.images.filter(im=>im.alt!==null && !clean(im.alt));
  seo('alt','이미지 대체 텍스트',!doc.images.length?'na':missingAlt.length?'fail':'pass',
    !doc.images.length?'분석할 본문 이미지가 없습니다.':doc.images.length+'개 중 alt 누락 '+missingAlt.length+'개 · 빈 alt '+decorative.length+'개(장식 여부 확인)',
    (missingAlt[0]?'대상: '+short(missingAlt[0].src||'첫 누락 이미지')+'\n':'')+'정보성 이미지에는 alt="[이미지의 핵심 정보]"를, 순수 장식에는 alt=""를 지정하세요.');
  const chars=count(doc.summary);
  const opening=summary.split(/(?<=[.!?。！？])\s+/u,1)[0];
  const answerPatch=count(summary)<=60?summary:count(opening)>=40 && count(opening)<=60?opening:'[원문의 대상·조건·결론을 한 문장으로 정리하세요]';
  aeo('answer','첫 답변 · 40~60자',metaOnly && !chars?'na':!chars?'fail':chars>=40 && chars<=60?'pass':'warn',
    chars?'공백 포함 '+chars+'자 · '+(doc.summary!==doc.firstAnswer?'입력한 요약 기준, 본문 반영 확인 필요':'첫 문단 기준'):'첫 문단 또는 요약이 없습니다.',
    (chars>60?'핵심 조건을 빼지 않고 40~60자로 다듬으세요.':chars?'대상·조건·결과 중 빠진 사실을 보완해 40~60자로 쓰세요.':'제목 아래 40~60자의 직접 답변을 넣으세요.')+'\n<p>'+esc(answerPatch)+'</p>');
  const questionCount=doc.headings.filter(h=>isQuestion(h.text)).length;
  aeo('questions','질문형 제목',metaOnly?'na':questionCount?'pass':'fail',
    metaOnly?'본문 제목이 제공되지 않았습니다.':'질문형 제목 '+questionCount+'개',
    '<h2>'+esc(short(title,50))+'에 관해 무엇을 먼저 확인해야 하나요?</h2>\n<p>[질문에 바로 답하는 근거 있는 문장]</p>');
  const faqSchemas=doc.schemas.filter(o=>typesOf(o).includes('FAQPage'));
  const howSchemas=doc.schemas.filter(o=>typesOf(o).includes('HowTo'));
  const pairs=new Map(doc.faq.map(({question,answer})=>[question,answer]));
  const questions=faqSchemas.flatMap(o=>values(o.mainEntity));
  const okFAQ=questions.length>0 && questions.every(q=>typesOf(q).includes('Question') && typeof q?.name==='string' && values(q.acceptedAnswer).some(a=>
    typesOf(a).includes('Answer') && typeof a?.text==='string' && clean(a.text) && pairs.get(clean(q.name))===clean(a.text)));
  aeo('faq','FAQPage 대조',!faqSchemas.length && !doc.faq.length?'na':okFAQ?'pass':faqSchemas.length?'warn':'fail',
    '본문 문답 '+doc.faq.length+'쌍 · FAQPage '+faqSchemas.length+'개'+(okFAQ?' · 등록된 문답 일치':faqSchemas.length?' · 문답 구조 또는 본문 대조 필요':''),
    doc.faq.length?'생성기 → schema.jsonld에서 FAQPage의 mainEntity와 화면에 표시된 문답을 대조하세요. 첫 질문: '+short(doc.faq[0].question):'실제 문답이 있을 때만 같은 내용으로 질문·답변과 FAQPage를 함께 표시하세요.');
  const steps=howSchemas.flatMap(o=>values(o.step));
  let visibleIndex=0;
  const okSteps=steps.length>0 && steps.every(s=>{
    const text=typeof s==='string'?s:s?.text;
    if (typeof text!=='string' || !clean(text)) return false;
    const index=doc.steps.indexOf(clean(text),visibleIndex);
    visibleIndex=index+1;
    return index>=0;
  });
  aeo('howto','HowTo 대조',!doc.steps.length && !howSchemas.length?'na':okSteps?'pass':howSchemas.length?'warn':'fail',
    '본문 순서 항목 '+doc.steps.length+'개 · HowTo '+howSchemas.length+'개'+(okSteps?' · 등록 단계 확인':howSchemas.length?' · 단계 대조 필요':''),
    doc.steps.length?'실제 절차일 때만 생성기의 HowTo.step과 화면 순서를 맞추세요. 첫 단계: '+short(doc.steps[0]):'절차가 있는 페이지라면 실제 수행 단계를 <ol><li>…</li></ol>과 HowTo.step에 동일하게 담으세요.');
  const name=doc.siteName || short(title,70);
  const llmsHeader=/^#[ \t]+\S/m.test(llms), llmsLink=/\[[^\]\n]{1,1024}\]\(https?:\/\/[^\s)]+\)/i.test(llms);
  const manifestSummary=doc.summary!==doc.firstAnswer?doc.summary:doc.description || '[공개할 설명]';
  const destination=canonical.replace(/\(/g,'%28').replace(/\)/g,'%29');
  geo('llms','llms.txt 구성',!llms.trim()?'fail':llmsHeader && llmsLink?'pass':'warn',
    !llms.trim()?'파일이 입력되지 않았습니다. 실제 배포 여부는 모릅니다.':(llmsHeader?'H1 확인':'H1 누락')+' · '+(llmsLink?'문서 링크 확인':'문서 링크 누락')+' · 선택 규격',
    '# '+mdText(short(name,70))+'\n\n> '+mdText(short(manifestSummary,120))+'\n\n## 문서\n- ['+mdText(short(title,70))+']('+destination+')');
  const target=page?normalizedPath(page.pathname+page.search):'/';
  const {access,skipped}=robotsCheck(robots,target);
  doc.crawlerAccess=access;
  const disallowed=access.filter(r=>r.scope==='search' && r.allowed===false);
  const diagnosed=access[0].allowed!==null;
  const robotDetail=access.map(item=>item.bot+' '+(item.allowed===null?'미확인':item.allowed?'허용':'차단')).join(', ');
  geo('robots','AI 크롤러 접근',!robots.trim() || disallowed.length===3?'fail':!diagnosed || skipped || disallowed.length?'warn':'pass',
    !robots.trim()?'robots.txt 미입력 · 차단 여부는 알 수 없습니다.':short(target,70)+' 기준 · '+robotDetail+(skipped?' · 해석 불가 '+skipped+'줄':'')+' · 학습 봇은 점수 제외',
    '생성기에서 검색·학습 봇 허용 여부를 따로 정하고 기존 비공개 경로 규칙을 유지하세요.'+
      (disallowed.length?'\n차단된 검색 봇: '+disallowed.map(r=>r.bot+' ('+short(r.rule,70)+')').join(', '):'')+
      '\n호스트 루트 /robots.txt에서 확인하세요.');
  if (!page && robots.trim()) warnings.push('유효한 페이지 URL이 없어 robots.txt는 루트 경로 / 기준으로 추정합니다.');
  entityStats(doc,rawTerms,warnings);
  const found=doc.entityStats.filter(t=>t.hits>0);
  geo('entities','엔티티 언급 밀도',metaOnly?'na':!found.length?'fail':found.length===doc.entities.length?'pass':'warn',
    doc.entities.length?doc.entityStats.slice(0,5).map(t=>short(t.term,36)+' '+t.hits+'회 ('+t.percent+'%)').join(', ')+(doc.entities.length>5?' 외 '+(doc.entities.length-5)+'개':'')+' · 본문 글자 기준':'브랜드·제품·기관명을 넣어 실제 본문에서 측정하세요.',
    '첫 문단에 문서 주체의 정확한 이름과 역할을 자연스럽게 적으세요. 반복 횟수 목표는 없습니다.'+
      (doc.entities.length?'\n확인할 명칭: '+short(doc.entities.join(', '),120):''));
  const evidence=statements.filter(({text})=>/(?:[₩$€£]\s?\d|\d(?:[.,]\d{1,12})?\s{0,4}(?:%|％|명|건|회|원|개|배|초|분|시간|만원|억원|달러|항목|개월|kg|km|ms|GB|MB|USD|KRW|users?\b|days?\b|percent\b))/iu.test(text));
  const withSource=evidence.filter(({linked,text})=>linked || /https?:\/\/[^\s<>]+/i.test(text));
  doc.numericClaims=evidence.length; doc.sourcedClaims=withSource.length;
  geo('numbers','정량 근거와 출처',metaOnly?'na':!evidence.length?'fail':withSource.length?'pass':'warn',
    '단위 있는 수치 '+evidence.length+'개 문단·행 중 URL이 함께 있는 항목 '+withSource.length+'개 · 신뢰도는 별도 검증',
    (evidence[0]?'예: '+short(evidence[0].text)+'\n':'')+'검증된 수치에 단위·기준일·범위를 붙이고 같은 문단이나 표의 행에 출처 링크를 두세요.');
  const validTable=doc.tables.some(t=>t.headers.length>=2 && allPresent(t.headers) && t.rows.length>0 && t.rows.every(r=>r.length===t.headers.length && r[0] && r.slice(1).some(Boolean)));
  geo('table','구조화된 비교표',metaOnly?'na':validTable?'pass':doc.tables.length?'warn':'fail',
    validTable?'열 제목과 열 수가 맞는 비교표가 있습니다.':doc.tables.length?'표 머리글과 각 행의 열 수를 확인하세요.':'열 제목과 데이터가 있는 비교표를 찾지 못했습니다.',
    '비교할 근거가 있을 때만 생성기 → comparison.html을 사용하세요.\n<thead><tr><th scope="col">항목</th><th scope="col">[대상]</th></tr></thead>');
  geo('schema','JSON-LD 구문·유형',!doc.schemas.length?'fail':invalid?'warn':'pass',
    blocks?'대상 블록 '+blocks+'개 · 파싱 오류 또는 유형 누락 '+invalid+'개'+(doc.schemaTypes.length?' · '+short(doc.schemaTypes.join(', '),120):''):'application/ld+json 블록이 없습니다.',
    (invalid?'큰따옴표, 후행 쉼표, @type 값을 점검하세요. ':'')+'생성기에서 본문과 일치하는 schema.jsonld만 선택해 <script type="application/ld+json"> 안에 넣으세요.');
  const scores={};
  for (const area of ['seo','aeo','geo']) {
    const relevant=checks.filter(k=>k.area===area && k.status!=='na');
    scores[area]=relevant.length?Math.round(100*relevant.reduce((a,k)=>a+(k.status==='pass'?1:k.status==='warn'?0.5:0),0)/relevant.length):0;
  }
  return {scores,checks,doc,warnings};
}

export function analyze(input = {}) {
  if (typeof input!=='object' || !input) input={};
  const doc=emptyDoc(),warnings=[];
  const value=k=>limited(input[k],k,LIMITS[k]??LIMITS.field,warnings);
  const format=input.format==='md'?'markdown':input.format || 'html';
  const source=value('source').replace(/^\uFEFF/,'');
  const c=collector(doc,warnings);
  if (format==='markdown') parseMarkdown(source,doc,c);
  else if (format==='meta' && !source.trimStart().startsWith('<')) c.metaLines(source);
  else parseHTML(source,doc,c,warnings);
  const stat=c.finish();
  for (const key of ['title','description','canonical','url','siteName','ogTitle','ogDescription','ogUrl','ogImage','ogType','image','summary']) {
    const override=clean(value(key));
    if (override) doc[key]=override;
  }
  if (clean(input.image) && !clean(input.ogImage)) doc.ogImage=doc.image;
  doc.ogImage ||= doc.image;
  doc.image ||= doc.ogImage;
  doc.summary ||= doc.firstAnswer;
  doc.url ||= doc.canonical || doc.ogUrl;
  return assess(doc,stat,format,value('llms'),value('robots'),value('entities'),warnings);
}
