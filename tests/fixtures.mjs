// Synthetic page: all example data are local fixtures, not product claims.
export const url='https://demo.example/ko/guide/';
export const title='계약 검토 절차와 요금 비교 | 종이정원';
export const description='종이정원의 계약 검토 절차와 검토팀별 비용을 정리했습니다. 담당자 지정부터 승인, 보관까지 필요한 단계와 검토일 기준 월간 요금을 표로 비교합니다.';
export const image='https://demo.example/assets/og.png';
export const answer='종이정원은 계약 문서를 검토하고 담당자를 지정한 뒤 최종 승인 일정을 공유하는 도구입니다.';
export const question='종이정원은 어떤 도구인가요?';
export const steps=['검토할 계약서를 선택합니다.','검토 담당자를 지정합니다.','검토가 끝나면 승인합니다.'];
export const headers=['구분','월 이용료','검토 인원'];
export const rows=[['시작','9,000원','2명'],['표준','17,000원','6명']];
export const faq=[{question,answer},{question:'월 이용료는 얼마인가요?',answer:'시작은 월 9,000원이며 표준은 월 17,000원입니다.'}];
export const og={ title,description,url,image,type:'article','site_name':'종이정원' };
export const graph={'@context':'https://schema.org','@graph':[
  {'@type':'Organization',name:'종이정원',url},
  {'@type':'FAQPage',mainEntity:faq.map(({question,answer})=>({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}}))},
  {'@type':'HowTo',name:'계약서를 어떻게 검토하나요?',step:steps.map(text=>({'@type':'HowToStep',text}))},
]};
export const head=`<title>${title}</title>
<meta content="${description}" name="description">
<link href="${url}" rel="canonical">
${Object.entries(og).map(([name,content])=>`<meta property="og:${name}" content="${content}">`).join('\n')}
<script type="application/ld+json">${JSON.stringify(graph)}</script>`;
export const body=`<main><h1>종이정원 사용 안내</h1>
<p>${answer}</p>
<img alt="검토 단계와 인원" src="review.png">
<h2>자주 묻는 질문</h2>
${faq.map(({question,answer})=>`<h3>${question}</h3><p>${answer}</p>`).join('\n')}
<h2>계약서를 어떻게 검토하나요?</h2>
<ol>${steps.map(x=>`<li>${x}</li>`).join('')}</ol>
<h2>요금제 비교</h2>
<p>6명이 사용하는 표준은 월 17,000원입니다. <a href="https://demo.example/price/">요금 출처</a></p>
<table><thead><tr>${headers.map(x=>`<th>${x}</th>`).join('')}</tr></thead>
<tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
</main>`;
export const html=`<!doctype html><html lang="ko"><head>${head}</head><body>${body}</body></html>`;
export const llms='# 종이정원\n\n> '+answer+'\n\n## 안내\n\n- [계약 검토 절차]('+url+'): 승인 방법\n';
export const robots='User-agent: *\nAllow: /\n';
export const rich={format:'html',source:html,url,entities:'종이정원, 계약',robots,llms};
export const md=`# 종이정원 사용 안내

${answer}

![계약 검토 단계](review.png)

## 자주 묻는 질문

${faq.map(({question,answer})=>`### ${question}\n\n${answer}`).join('\n\n')}

## 계약서를 어떻게 검토하나요?

${steps.map((x,i)=>(i+1)+'. '+x).join('\n')}

## 요금 비교

| ${headers.join(' | ')} |
| --- | ---: | ---: |
${rows.map(row=>'| '+row.join(' | ')+' |').join('\n')}

[요금 출처](https://demo.example/price/)
`;
