// Pure, local draft builders. Text is never interpreted as HTML or Markdown markup.
// User text sent to a particular format is escaped at the last possible boundary.
const HTML = 'text/html;charset=utf-8';
const TXT = 'text/plain;charset=utf-8';
const LD = 'application/ld+json;charset=utf-8';
const list = x => Array.isArray(x) ? x : [];
const clean = x => typeof x === 'string'
  ? x.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()
  : typeof x === 'number' && Number.isFinite(x) ? String(x) : '';
const pick = (...values) => values.map(clean).find(Boolean) || '';
const html = x => clean(x).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
// Avoid active Markdown (including images) and raw HTML when pasted into a renderer.
const md = x => clean(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/[\\[\]!*_#\x60~|]/g, '\\$&').replace(/^([+\-]) /, '\\$1 ').replace(/^(\d+)([.)]) /, '$1\\$2 ');
const linkDest = s => s.replace(/[()[\]\\<>]/g, c => encodeURIComponent(c)
  .replace(/\(/g,'%28').replace(/\)/g,'%29'));
const serialise = item => JSON.stringify(item, null, 2)
  .replace(/[<>&\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const file = (name, label, mime, lines, warnings = []) => ({
  name, label, mime,
  content: (typeof lines === 'string' ? lines : lines.join('\n')).trimEnd() + '\n',
  warnings: [...new Set(warnings.filter(Boolean))]
});

function safeURL(value, base = '') {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || raw.length > 4096 || /[\s\\<>"\u0000-\u001f\u007f]/.test(raw) ||
      /%(?:00|0a|0d)/i.test(raw) || (!base && !/^https?:\/\//i.test(raw))) return '';
  try {
    const u = base ? new URL(raw, base) : new URL(raw);
    if (!['https:', 'http:'].includes(u.protocol) || !u.hostname || u.username || u.password) return '';
    // Links with embedded credentials or common signed query strings must not leak.
    if ([...u.searchParams.keys()].some(k => /^(?:access_token|auth|token|key|code|session|api[_-]?key|signature|sig|x-amz-.+|x-goog-.+)$/i.test(k))) return '';
    u.hash = '';
    return u.href;
  } catch {
    return '';
  }
}

const chars = s => Array.from(s).length;
const fits = s => chars(s) >= 40 && chars(s) <= 60;
// The parser also fills summary from the first paragraph. Only a distinct source
// field, or an explicit override, can count as publishable metadata by default.
const specifiedSummary = (input, doc) => pick(input.summary,
  doc.summary !== doc.firstAnswer ? doc.summary : '');
// Only complete sentences; never invent details or chop off a qualification to hit a target.
function chooseAnswer(input, doc) {
  const explicit = specifiedSummary(input, doc);
  if (explicit) return explicit;
  const first = pick(doc.firstAnswer, list(doc.paragraphs)[0], doc.summary);
  const desc = pick(input.description, doc.description);
  for (const source of [first, desc]) {
    if (!source) continue;
    if (fits(source)) return source;
    const sentences = source.split(/(?<=[.!?。！？])\s+/u, 4);
    let prefix = '';
    for (const sentence of sentences) {
      prefix = prefix ? prefix + ' ' + sentence : sentence;
      if (fits(prefix)) return prefix;
      if (chars(prefix) > 60) break;
    }
  }
  // A long first sentence is not an acceptable automatic head description.
  return [first, desc].map(s => s.split(/(?<=[.!?。！？])\s+/u, 1)[0])
    .find(s => s && chars(s) <= 180) || '';
}

function meta(input, doc) {
  const url = safeURL(pick(input.canonical, doc.canonical, input.url, doc.url, doc.ogUrl));
  const pageUrl = safeURL(pick(input.url, doc.url));
  const pageDiffers = Boolean(url && pageUrl && url !== pageUrl);
  const requestedOg = clean(input.ogUrl);
  const explicitOg = safeURL(requestedOg);
  const ogUrl = explicitOg || url;
  const originalOg = safeURL(doc.ogUrl);
  const ogNotice = requestedOg && !explicitOg
    ? 'OG 페이지 URL을 확인할 수 없습니다. 대표 주소가 있으면 대신 사용합니다.'
    : explicitOg && url && explicitOg !== url
    ? '직접 지정한 og:url이 canonical과 다릅니다. 같은 문서의 대표 주소인지 확인하세요.'
    : originalOg && url && originalOg !== url
    ? '원문의 og:url이 달라 대표 주소에 맞췄습니다. 필요하면 OG 페이지 URL을 지정하세요.' : '';
  const title = pick(input.title, doc.title, list(doc.headings).find(h => h?.level === 1)?.text,
    input.ogTitle, doc.ogTitle, input.siteName, doc.siteName);
  const site = pick(input.siteName, doc.siteName);
  const imageBase = pageUrl || url;
  const image = safeURL(pick(input.ogImage, input.image, doc.ogImage, doc.image), imageBase);
  const answer = chooseAnswer(input, doc);
  const description = pick(input.description, doc.description, input.ogDescription,
    doc.ogDescription, answer);
  const ogTitle = pick(input.ogTitle, input.title, doc.ogTitle, title);
  const type = pick(input.ogType, doc.ogType);
  const ogType = /^[a-z][a-z0-9._:-]{0,79}$/i.test(type) ? type : 'website';
  const ogDescription = pick(input.ogDescription, input.description, doc.ogDescription, description);
  const imageAlt = image && clean(list(doc.images).find(img => safeURL(img?.src, imageBase) === image)?.alt);
  return { url, title, site, image, imageAlt, description, answer, ogTitle, ogDescription, ogType, ogUrl, pageDiffers, ogNotice };
}

function head(m) {
  const warnings = [
    !m.title && '문서 제목이 없어 title을 생략했습니다. 제목을 먼저 입력하세요.',
    !m.url && '인증 정보가 없는 절대 HTTP(S) URL을 입력해야 canonical을 만들 수 있어요.',
    m.pageDiffers && '페이지 주소와 canonical이 다릅니다. 어느 주소를 대표로 삼을지 확인하세요.',
    m.ogNotice,
    !m.description && '공개 가능한 설명을 넣어 description을 완성하세요.',
    !m.image && '대표 이미지가 없거나 주소를 확인할 수 없어 이미지 메타를 생략했습니다.',
    (m.url.includes('?') || m.ogUrl.includes('?')) && '추적값과 개인 식별용 매개변수를 지우고 대표 주소를 확인하세요.',
    m.image.includes('?') && '이미지 주소의 서명이나 만료 매개변수가 공개 가능한지 확인하세요.'
  ];
  const lines = ['<!-- head 내부에서 같은 항목을 교체하세요. 중복 추가하지 마세요. -->'];
  if (m.title) lines.push('<title>' + html(m.title) + '</title>');
  if (m.description) lines.push('<meta name="description" content="' + html(m.description) + '">');
  if (m.url) lines.push('<link rel="canonical" href="' + html(m.url) + '">');
  for (const [field, value] of [
    ['type', m.ogType], ['title', m.ogTitle], ['description', m.ogDescription],
    ['site_name', m.site], ['url', m.ogUrl], ['image', m.image], ['image:alt', m.imageAlt]
  ]) if (value) lines.push('<meta property="og:' + field + '" content="' + html(value) + '">');
  if (m.title) lines.push('<meta name="twitter:card" content="' + (m.image ? 'summary_large_image' : 'summary') + '">');
  return file('head.html', '수정한 head', HTML, lines, warnings);
}

function manifests(input, doc, m) {
  const title = m.site || m.title;
  // No automatic body excerpt in either manifest unless requested.
  const summary = pick(specifiedSummary(input, doc), input.description, doc.description, input.ogDescription, doc.ogDescription);
  const warnings = [
    !title && '사이트 이름 또는 문서 제목을 입력하세요. 현재 제목은 임시 표기입니다.',
    !summary && '공개 요약을 직접 쓰거나 설명 메타를 채워 주세요.',
    !m.url && '대표 주소가 없어 문서 링크를 만들지 않았습니다.',
    m.url.includes('?') && '쿼리 문자열을 포함하는 대표 주소가 공개 가능한지 확인하세요.'
  ];
  const lines = ['# ' + md(title || '[사이트 이름 입력]')];
  if (summary) lines.push('', '> ' + md(summary));
  if (m.url) lines.push('', '## 문서', '', '- [' + md(m.title || '원문') + '](' + linkDest(m.url) + ')');
  // Don't include arbitrary links collected from private or untrusted articles.
  const index = file('llms.txt', '문서 색인', TXT, lines, warnings);
  const full = [...lines], fullWarnings = [...warnings];
  if (input.includeFullText === true) {
    const text = typeof doc.text === 'string' ? doc.text : '';
    const sections = (text.trim() ? text.split(/\r?\n/) : list(doc.paragraphs)).map(md).filter(Boolean);
    if (sections.length) {
      full.push('', '## ' + md(m.title || '본문'), '', sections.join('\n\n'));
      fullWarnings.push('추출한 본문을 포함했습니다. 공개 전에 개인 정보와 내부 자료를 확인하세요.');
    } else fullWarnings.push('추출할 수 있는 본문이 없습니다. 공개 문서의 본문을 입력하세요.');
  } else {
    full.push('', '<!-- 초안: 원문 미포함. 공개할 본문만 확인 후 추가하세요. -->');
    fullWarnings.push('본문 포함을 선택하지 않아 색인과 메타 정보만 담았습니다.');
  }
  return [index, file('llms-full.txt', '전체 문서 초안', TXT, full, fullWarnings)];
}

const agents = [
  ['OAI-SearchBot','search'], ['Claude-SearchBot','search'], ['PerplexityBot','search'],
  ['GPTBot','training'], ['ClaudeBot','training']
];
function robots(input) {
  const warnings = [
    '호스트 루트 /robots.txt의 정책 초안입니다. 다른 경로·기존 차단 규칙과 대조하고 병합하세요. 접근 권한을 대신하지 않습니다.',
    clean(input.robots) && '입력한 기존 규칙은 자동 병합하지 않았습니다. 개별 봇 규칙은 * 그룹의 제한보다 우선할 수 있어요.'
  ];
  const lines = [
    '# REVIEW: host-wide draft for /robots.txt, not a complete policy.',
    '# Merge existing restrictions into each named group before deploying.',
    '# Crawler rules do not protect private or authenticated pages.'
  ];
  let group = '';
  for (const [name,purpose] of agents) {
    if (group !== purpose) {
      group = purpose;
      lines.push('', purpose === 'search' ? '# Search crawlers' : '# Model development / training crawlers');
    }
    const explicit = input.bots?.[name];
    const allowed = typeof explicit === 'boolean' ? explicit :
      purpose === 'training' ? input.allowTraining === true : input.allowSearch !== false;
    lines.push('User-agent: ' + name, allowed ? 'Allow: /' : 'Disallow: /', '');
  }
  return file('robots.txt', 'AI 크롤러 정책', TXT, lines, warnings);
}

function pairs(input, doc) {
  const rows = Array.isArray(input.faq) ? input.faq : list(doc.faq);
  return rows.map(item => ({ question: clean(item?.question), answer: clean(item?.answer) }))
    .filter(({ question, answer }) => question && answer);
}

function renderFAQ(m, faq) {
  const lines = ['<section>', '  <h2>자주 묻는 질문</h2>'], warnings = [];
  if (m.answer) {
    const n = chars(m.answer);
    lines.push('  <p>' + html(m.answer) + '</p>');
    if (!fits(m.answer)) warnings.push('요약은 ' + n + '자입니다. 뜻을 유지하며 40~60자로 다듬으세요. 자동으로 자르지 않았습니다.');
  } else {
    warnings.push('40~60자로 직접 쓴 핵심 답변을 입력하세요. 확인할 수 없는 사실을 만들지 않았습니다.');
    lines.push('  <!-- 첫 문단에 핵심 답변을 40~60자로 작성하세요. -->');
  }
  if (faq.length) {
    for (const {question, answer} of faq)
      lines.push('  <h3>' + html(question) + '</h3>', '  <p>' + html(answer) + '</p>');
  } else {
    warnings.push('질문·답변 쌍이 없어 편집용 예시만 제공합니다. 실제 질문과 답변을 넣고 다시 생성하세요.');
    lines.push('  <!-- 아래는 작성 틀입니다. 원고에서 확인한 질문과 답변으로 교체하세요. -->',
      '  <h3>[독자가 궁금한 질문은 무엇인가요?]</h3>',
      '  <p>[공개 자료로 확인한 답변]</p>');
  }
  lines.push('</section>');
  return file('faq.html', '답변 우선 FAQ', HTML, lines, warnings);
}

function comparison(input, doc) {
  const source = Array.isArray(input.comparison) ? [{
    headers: list(input.comparisonHeaders).length === 3 ? input.comparisonHeaders : ['비교 기준','대상 A','대상 B'],
    rows: input.comparison.map(row => [row?.item, row?.left, row?.right])
  }] : list(doc.tables);
  const warnings = [], lines = [];
  let count = 0;
  for (const table of source) {
    const headers = list(table?.headers).map(clean);
    const rows = list(table?.rows).filter(Array.isArray).map(row => row.map(clean));
    if (headers.length < 2 || headers.some(h => !h) || !rows.length ||
        rows.some(row => row.length !== headers.length || !row[0])) {
      warnings.push('열 수나 머리글을 확인할 수 없는 표는 제외했습니다.');
      continue;
    }
    count++;
    const caption = '비교표 ' + count + ' · ' + headers.slice(0, 3).join(' / ');
    lines.push('<table>', '  <caption>' + html(caption) + '</caption>', '  <thead>',
      '    <tr>' + headers.map(h => '<th scope="col">' + html(h) + '</th>').join('') + '</tr>',
      '  </thead>', '  <tbody>');
    for (const [item,...cells] of rows) {
      lines.push('    <tr><th scope="row">' + html(item) + '</th>' +
        cells.map(value => '<td>' + html(value) + '</td>').join('') + '</tr>');
    }
    lines.push('  </tbody>', '</table>', '');
  }
  if (count === 0) {
    warnings.push('비교 데이터가 없어 편집용 틀을 제공합니다. 대상·기준·단위·출처를 직접 채우세요.');
    lines.push('<!-- 편집용 틀 · 대괄호 부분을 실제 자료로 바꾸고 기준일과 근거를 명시하세요. -->',
      '<table>', '  <caption>[비교 주제 · 기준일 · 출처]</caption>',
      '  <thead><tr><th scope="col">기준</th><th scope="col">[대상 A]</th><th scope="col">[대상 B]</th></tr></thead>',
      '  <tbody><tr><th scope="row">[항목·단위]</th><td>[확인한 값]</td><td>[확인한 값]</td></tr></tbody>',
      '</table>');
  }
  return file('comparison.html', '비교표', HTML, lines, warnings);
}

function schema(input, doc, m, faq) {
  const warnings = [
    '페이지에 실제로 보이는 내용만 게시하세요. 기존 구조화 데이터와 중복되는 항목은 교체하세요.',
    !m.url && '대표 주소가 없어 URL과 식별자를 생략했습니다.',
    !m.title && '문서 제목이 없어 name을 생략했습니다.'
  ];
  const page = { '@type': faq.length ? 'FAQPage' : 'WebPage' };
  if (m.url) { page['@id'] = m.url + '#page'; page.url = m.url; }
  if (m.title) page.name = m.title;
  if (m.description) page.description = m.description;
  if (m.image) page.image = m.image;
  if (faq.length) page.mainEntity = faq.map(({question,answer}) => ({
    '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer }
  }));
  const graph = [page];
  const steps = (Array.isArray(input.steps) ? input.steps : list(doc.steps)).map(clean).filter(Boolean);
  if (steps.length >= 2 && m.title) {
    const how = { '@type':'HowTo', name:m.title,
      step:steps.map((text, i) => ({ '@type':'HowToStep', position:i + 1, text })) };
    if (m.url) { how['@id'] = m.url + '#howto'; how.mainEntityOfPage = { '@id':page['@id'] }; }
    graph.push(how);
    warnings.push('순서 목록을 HowTo로 추출했습니다. 실제 방법을 설명한 단계가 아니면 해당 항목을 빼세요.');
  }
  // Carry over only a few descriptive properties that were already explicitly typed.
  // Never assert a publisher, a commercial offer, ratings or authorship from text inference.
  const used = new Set();
  for (const raw of list(doc.schemas)) {
    for (const obj of [raw, ...list(raw?.['@graph'])]) {
      const types = Array.isArray(obj?.['@type']) ? obj['@type'] : [obj?.['@type']];
      const kind = ['SoftwareApplication', 'Organization'].find(type => types.includes(type));
      const name = clean(obj?.name);
      if (!kind || !name || used.has(kind + ':' + name)) continue;
      used.add(kind + ':' + name);
      const item = { '@type':kind, name };
      const url = safeURL(obj.url);
      if (url) item.url = url;
      if (kind === 'SoftwareApplication') {
        for (const field of ['operatingSystem', 'applicationCategory']) {
          if (clean(obj[field])) item[field] = clean(obj[field]);
        }
      }
      graph.push(item);
    }
  }
  return file('schema.jsonld','JSON-LD 스키마',LD,serialise({
    '@context':'https://schema.org', '@graph':graph
  }), warnings);
}

export function generate(input = {}, analysis = {}) {
  const doc = analysis?.doc || {};
  const m = meta(input, doc);
  const faq = pairs(input, doc);
  return [head(m), ...manifests(input, doc, m), robots(input), schema(input, doc, m, faq),
    renderFAQ(m, faq), comparison(input, doc)];
}
