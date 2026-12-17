// Fictitious, deliberately incomplete inputs. No external data is requested.
const heading = '회의록 작성법과 양식 비교';
const answer = '기록실에서는 회의에서 결정한 일과 담당자, 완료 기한을 한 줄로 묶어 회의록에 남깁니다.';
const description = '기록실의 회의록 작성 예시입니다. 결정한 일과 보류한 일을 구분하고, 담당자와 기한을 정한 뒤 팀에 공유하는 순서를 설명합니다.';
const url = 'https://docs.example.org/meetings/';
const question = '회의록에는 무엇을 적나요?';
const response = '누가 어떤 일을 언제까지 할지 적습니다. 보류한 안건에는 다음 검토일을 적습니다.';
const second = '회의가 끝나면 언제 공유하나요?';
const secondAnswer = '기록실 예시 팀은 회의가 끝난 뒤 30분 안에 참석자에게 링크를 보냅니다.';
export const samples = Object.freeze({
  html: `<!doctype html>
<html lang="ko">
<head>
  <title>${heading} | 기록실</title>
  <meta name="description"
    content="${description}">
  <link rel="canonical"
    href="${url}">
  <meta property="og:site_name" content="기록실">
</head>
<body>
  <h1>${heading}</h1>
  <p>${answer}</p>
  <img src="./worksheet.png">
  <h2>${question}</h2>
  <p>${response}</p>
  <h2>${second}</h2>
  <p>${secondAnswer}</p>
  <h2>회의록 작성 순서</h2>
  <ol>
    <li>결정한 안건과 보류한 안건을 나눕니다.</li>
    <li>결정한 안건에 담당자와 기한을 적습니다.</li>
    <li>회의록 링크를 참석자에게 보냅니다.</li>
  </ol>
  <h2>양식 비교</h2>
  <table>
    <tr><th>항목</th><th>결정 안건</th><th>보류 안건</th></tr>
    <tr><td>기준일</td><td>완료 기한</td><td>다음 검토일</td></tr>
    <tr><td>다음 행동</td><td>담당자 지정</td><td>자료 보완</td></tr>
  </table>
</body>
</html>`,
  markdown: `---
title: ${heading} | 기록실
description: ${description}
url: ${url}
siteName: 기록실
---

# ${heading}

${answer}

## ${question}

${response}

## ${second}

${secondAnswer}

## 회의록 작성 순서

1. 결정한 안건과 보류한 안건을 나눕니다.
2. 담당자와 기한을 적습니다.
3. 회의록 링크를 보냅니다.

## 양식 비교

| 항목 | 결정 안건 | 보류 안건 |
| --- | --- | --- |
| 기준일 | 완료 기한 | 다음 검토일 |
| 다음 행동 | 담당자 지정 | 자료 보완 |`,
  meta: `title: ${heading} | 기록실
description: ${description}
url: ${url}
siteName: 기록실
og:title: ${heading}
og:image: https://docs.example.org/cover.png
summary: ${answer}`
});
