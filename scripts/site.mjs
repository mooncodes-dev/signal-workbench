// A single source of truth for visible copy, machine-readable metadata and plain text.
const name = 'Signal Workbench';
const title = 'SEO·AEO·GEO 진단 및 수정 파일 생성기 | Signal Workbench';
const description = 'HTML·마크다운과 메타 정보를 브라우저에서 진단하세요. 제목·대표 URL·첫 답변·AI 크롤러 규칙을 점검하고 메타 태그, FAQ, JSON-LD, robots.txt 등 수정 파일 7개를 받으세요.';
const summary = 'HTML·마크다운과 메타 정보를 분석해 검색·답변·인용 신호를 진단하고 수정 파일을 생성합니다.';

const steps = [
  'HTML, 마크다운, 메타 중 원문 형식을 선택하고 샘플을 불러오거나 공개할 문서를 붙여넣으세요.',
  '페이지 URL과 핵심 엔티티를 입력하세요. 현재 사이트의 robots.txt와 llms.txt가 있다면 해당 내용을 추가하세요.',
  '진단 결과에서 수정할 항목을 펼쳐 근거와 제안을 읽으세요. 원문 또는 메타 정보를 고치면 점수가 다시 계산됩니다.',
  '생성 파일에서 검색과 모델 학습 정책을 따로 정하세요. 내용과 경고를 검토하고 파일을 개별 저장하거나 전체 ZIP으로 내려받으세요.'
];

const rows = [
  ['SEO', '검색 결과가 다른 주소를 가리킬 때', '제목, 설명, OG, 대표 URL, 제목 순서, 이미지 대체 텍스트'],
  ['AEO', '첫 문단에 답이 없을 때', '40~60자 첫 답변, 질문형 제목, FAQPage, HowTo'],
  ['GEO', '수치의 근거와 주체가 불분명할 때', '엔티티 밀도, 수치·표, JSON-LD, AI 크롤러 규칙, llms.txt']
];

const questions = [
  ['점수는 무엇을 뜻하나요?', '입력한 문서에서 점검 기준을 충족한 비율입니다. 통과는 1점, 개선은 0.5점, 수정은 0점으로 계산하고 제외 항목을 뺀 뒤 100점으로 환산합니다. 검색 순위나 AI 인용 확률이 아닙니다.'],
  ['URL만 넣어도 사이트를 검사하나요?', '아니요. 입력한 문서와 설정만 검사합니다. URL은 대표 주소 비교와 파일 생성에 쓰며 사이트에 접속하지 않습니다.'],
  ['첫 답변은 왜 40~60자를 권장하나요?', '핵심 결론을 첫 문단에 넣도록 돕는 편집 기준입니다. 검색 엔진의 필수 조건은 아니며, 필요한 조건이나 예외를 글자 수에 맞춰 지우지 마세요.'],
  ['AI 검색을 허용하면 모델 학습도 허용되나요?', '아니요. 생성기의 검색용 정책과 학습용 정책은 별개입니다. OAI-SearchBot과 GPTBot의 규칙을 따로 정할 수 있습니다. 접근 제한이 필요한 자료는 로그인 등으로 보호하세요.'],
  ['입력한 자료는 어디에 저장되나요?', '분석은 브라우저 안에서 처리하며 입력 내용을 서버로 전송하지 않습니다. 새로고침 전에 필요한 결과를 저장하세요. 내려받은 파일에는 원문의 일부가 들어갈 수 있습니다.'],
  ['생성한 파일을 그대로 배포해도 되나요?', '먼저 기존 파일과 비교하세요. 대표 주소, 공개 가능한 정보, 실제 본문과 구조화 데이터의 일치 여부를 확인하세요. robots.txt는 해당 호스트의 루트에서 관리해야 합니다.']
];
const refs = [
  ['Google 검색과 AI 기능', 'https://developers.google.com/search/docs/appearance/ai-features'],
  ['robots.txt 적용 범위', 'https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt'],
  ['OpenAI', 'https://developers.openai.com/api/docs/bots/'],
  ['Anthropic', 'https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler'],
  ['Perplexity', 'https://docs.perplexity.ai/docs/resources/perplexity-crawlers'],
  ['llms.txt 제안서', 'https://llmstxt.org/']
];

const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function schema(base) {
  const id = part => ({'@id': (base || '') + '#' + part});
  const address = base ? {url:base} : {};
  const graph = [
    {'@type':'Organization', ...id('publisher'), name, ...address, ...(base ? {logo:base+'icon.svg'} : {})},
    {'@type':'SoftwareApplication', ...id('software'), ...address, name, applicationCategory:'DeveloperApplication',
      operatingSystem:'Web', inLanguage:'ko', description, publisher:id('publisher'),
      offers:{'@type':'Offer',price:'0',priceCurrency:'KRW'}, isAccessibleForFree:true,
      featureList:rows.map(([area, , signals])=>area+': '+signals)},
    {'@type':'FAQPage', ...id('faq'), inLanguage:'ko', about:id('software'),
      mainEntity:questions.map(([q,a])=>({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer',text:a}}))},
    {'@type':'HowTo', ...id('guide'), name:'문서를 진단하고 수정 파일을 받는 방법', inLanguage:'ko',
      step:steps.map((text,i)=>({'@type':'HowToStep',position:i+1,text}))}
  ];
  return JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c');
}

function head(base) {
  const link = base || './';
  return `<title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="${base ? 'index,follow,max-image-preview:large' : 'noindex,nofollow'}">
  <meta name="theme-color" content="#006d62">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:site_name" content="${name}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(link)}share.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Signal Workbench: SEO·AEO·GEO 문서 진단과 수정 파일">
  <meta name="twitter:card" content="summary_large_image">
  ${base ? '<link rel="canonical" href="'+esc(base)+'">\n  <meta property="og:url" content="'+esc(base)+'">' : ''}
  <link rel="icon" type="image/svg+xml" href="./icon.svg">
  <link rel="describedby" href="./llms.txt">
  <link rel="alternate" type="text/markdown" href="./llms-full.txt">
  <link rel="stylesheet" href="./guide.css">
  <script type="application/ld+json">${schema(base)}</script>`;
}

function guide(base) {
  return `<div class="sw-guide">
  <div class="sw-guide-grid">
    <section aria-labelledby="guide"><h2 id="guide">문서를 진단하고 수정 파일을 받는 방법</h2>
      <p>Signal Workbench는 가입 없이 쓸 수 있는 무료 도구입니다. <a href="${esc(base || './')}llms-full.txt" target="_blank" rel="noopener noreferrer">수정 파일 7개 목록과 진단 기준</a>을 새 탭에서 확인할 수 있습니다.</p>
      <ol>${steps.map(s=>'<li>'+esc(s)+'</li>').join('')}</ol>
      <h2 id="areas">SEO, AEO, GEO는 어떻게 다른가요?</h2>
      <p>SEO는 검색에 필요한 정보, AEO는 직접적인 답변, GEO는 인용 근거와 크롤러 설정을 살펴봅니다.</p>
      <table><caption>영역별로 먼저 확인할 문제와 진단 기준</caption>
        <colgroup><col><col><col></colgroup>
        <thead><tr><th scope="col">영역</th><th scope="col">문제 예시</th><th scope="col">진단 기준</th></tr></thead>
        <tbody>${rows.map(([a,b,c])=>'<tr><th scope="row">'+esc(a)+'</th><td>'+esc(b)+'</td><td>'+esc(c)+'</td></tr>').join('')}</tbody>
      </table>
    </section>
    <section aria-labelledby="faq"><h2 id="faq">자주 묻는 질문</h2>
      ${questions.map(([q,a])=>'<div class="sw-guide-answer"><h3>'+esc(q)+'</h3><p>'+esc(a)+'</p></div>').join('\n      ')}
    </section>
  </div>
  <nav class="sw-guide-links" aria-label="참고 문서"><strong>공식 안내</strong>
    ${refs.map(([title,href])=>'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(title)+'</a>').join('\n    ')}
  </nav>
</div>`;
}

export function publicFiles(template,base) {
  const url = base || './';
  const index = template.replace('<!--SIGNAL_HEAD-->', ()=>head(base)).replace('<!--SIGNAL_GUIDE-->', ()=>guide(base));
  const llms = '# '+name+'\n\n> '+summary+'\n\n## 사용 방법\n\n- [진단 도구 안내와 FAQ]('+url+'llms-full.txt): 진단 기준, 입력 형식, 결과와 한계\n- [웹앱]('+url+'): 브라우저에서 문서 검사\n';
  const full = '# '+name+'\n\n> '+summary+'\n\n'+(base ? '[원문: Signal Workbench]('+base+')\n\n' : '')+
    '무료 브라우저 도구입니다. 문서만 분석하며 순위나 인용을 보장하지 않습니다.\n\n## 사용 방법\n\n'+
    steps.map((s,i)=>(i+1)+'. '+s).join('\n')+'\n\n## 진단 항목\n\n'+rows.map(([a,b,c])=>'- '+a+' ('+b+'): '+c).join('\n')+
    '\n\n## 결과 7종\n\nhead.html, llms.txt, llms-full.txt, robots.txt, schema.jsonld, faq.html, comparison.html\n\n## FAQ\n\n'+
    questions.map(([q,a])=>'### '+q+'\n\n'+a).join('\n\n')+'\n\n## 참고 문서\n\n'+refs.map(([n,u])=>'- ['+n+']('+u+')').join('\n')+'\n';
  const bots = ['*','OAI-SearchBot','Claude-SearchBot','PerplexityBot','GPTBot','ClaudeBot'];
  const robots = base ? bots.map(bot=>'User-agent: '+bot+'\nAllow: '+new URL(base).pathname+'\n').join('\n')+
    '\nSitemap: '+base+'sitemap.xml\n' : '# Local preview only\nUser-agent: *\nDisallow: /\n';
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    (base ? '\n  <url><loc>'+esc(base)+'</loc></url>' : '')+'\n</urlset>\n';
  return {'index.html':index,'llms.txt':llms,'llms-full.txt':full,'robots.txt':robots,'sitemap.xml':sitemap,'.nojekyll':''};
}
