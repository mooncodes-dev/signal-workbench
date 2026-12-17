# 03 · 생성기와 ZIP 내보내기

**요약:** HTML·마크다운·메타 입력에서 파일 7개를 만듭니다. 회의록 샘플의 질문 2개, 작성 단계 3개, 비교표 1개를 원문대로 추출했습니다. 본문이 없는 메타 샘플에서는 질문·절차를 지어내지 않았습니다. 생성기와 ZIP 전용 테스트 11건을 통과했습니다.

## 초안 사용법

| 파일 | 생성 기준과 적용 방법 |
| --- | --- |
| `head.html` | 제목·설명·대표 URL·OG·공유 카드 조각입니다. 기존 head에 같은 태그가 있으면 중복 추가하지 말고 교체하세요. 절대 HTTP(S) 주소를 확인할 수 없으면 대표 주소를 생략합니다. |
| `llms.txt` | 사이트 또는 문서 이름, 명시한 요약·설명, 대표 링크를 Markdown 색인으로 만듭니다. 외부 링크들을 자동 수집하지 않습니다. |
| `llms-full.txt` | 기본값은 본문을 뺀 초안입니다. 본문 포함을 켜면 파서가 추출한 일반 텍스트를 추가합니다. 원본 마크업 복제본은 아닙니다. |
| `robots.txt` | 검색 수집기 3개와 학습용 수집기 2개를 분리한 정책 초안입니다. 기본값은 검색 허용, 학습 차단입니다. |
| `schema.jsonld` | 확인한 질문·답변이 있으면 FAQPage, 없으면 WebPage입니다. 제목과 순서 목록이 2단계 이상 있으면 HowTo 후보를 추가합니다. 실제 절차가 아니면 제외하세요. 원래 스키마에 명시된 SoftwareApplication·Organization은 이름과 일부 필드만 옮깁니다. 페이지에 보이는 정보와 대조한 뒤 JSON 전체를 페이지의 `<script type="application/ld+json">`과 `</script>` 사이에 넣으세요. |
| `faq.html` | 직접 입력한 요약이 우선입니다. 없으면 첫 문단과 설명에서 40~60자인 문장 또는 연속된 앞 문장을 찾습니다. 적합한 문장이 없으면 짧은 원문 문장을 남기고 길이를 안내하거나 편집할 위치를 표시합니다. |
| `comparison.html` | 머리글과 열 수가 맞는 표를 캡션, 열 머리글, 행 머리글과 함께 옮깁니다. 자료가 없으면 편집용 틀임을 표시합니다. |

**배포 전 확인:** 전체 본문 포함을 끄더라도 제목, 요약, 메타, FAQ, 표 같은 입력 내용은 다른 파일에 남습니다. 링크의 개인 식별값, 초안의 개인정보, 인용 권한과 사실관계를 직접 확인하세요. 파일을 만들거나 ZIP을 받는 동작은 외부에 게시하지 않습니다.

## 크롤러 정책의 범위

- 검색: [OpenAI의 OAI-SearchBot](https://developers.openai.com/api/docs/bots), [Anthropic의 Claude-SearchBot](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler), [PerplexityBot](https://docs.perplexity.ai/docs/resources/perplexity-crawlers). 학습용 GPTBot·ClaudeBot 허용은 별도입니다. 사용자의 개별 요청에 따른 페이지 열람 정책과는 구분합니다.
- [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html)에 따라 `https://owner.github.io/project/robots.txt`가 아닌 `https://owner.github.io/robots.txt`가 해당 호스트의 정책 위치입니다. 이름이 일치하는 그룹에는 공통 `*` 제한이 자동 상속되지 않습니다. 기존 제한을 각 그룹에 반영하고, 같이 쓰는 다른 프로젝트에 미칠 영향도 확인하세요. 기존 정책은 자동 덮어쓰기나 병합을 하지 않습니다. 비공개 문서는 인증과 권한으로 보호하세요.
- [llms.txt](https://llmstxt.org/)는 문서 접근을 돕는 제안 형식이며, 전체 텍스트 파일은 선택 사항입니다. 파일 생성이나 [FAQPage](https://schema.org/FAQPage)·[HowTo](https://schema.org/HowTo) 마크업은 검색 순위, 인용, 리치 결과를 보장하지 않습니다.

## 개발 및 검증 기록

입력 필드와 옵션은 [CONTRACT.md](../CONTRACT.md)의 Generator contract를 참고하세요. 브라우저 및 Node에서 별도 패키지 없이 같은 코드로 동작합니다.

```js
import {analyze} from './src/analyze.mjs';
import {generate} from './src/generate.mjs';
import {makeZip} from './src/zip.mjs';

const input = {
  format: 'markdown', source: '# 문서 제목\n\n첫 문단입니다.',
  url: 'https://docs.example.org/guide/', includeFullText: false,
  allowSearch: true, allowTraining: false
};
const files = generate(input, analyze(input)); // name, label, content, mime, warnings
const bytes = makeZip(files); // Uint8Array
```

- `node --test tests/generate.test.mjs tests/zip.test.mjs`: 11건 통과. 구조화 데이터와 표시용 FAQ의 일치, 링크와 특수문자, 정책 옵션, 본문 선택, UTF-8·CRC-32·중앙 디렉터리 등을 확인했습니다.
- 세 가지 앱 샘플로 각각 ZIP을 만들고 Python 표준 라이브러리의 `zipfile.testzip()`과 UTF-8 읽기로 7개씩 총 21개 파일을 별도 확인했습니다. HTML·마크다운에서 각각 49자 요약과 FAQPage·HowTo, 메타에서 49자 요약과 WebPage를 확인했습니다.
- ZIP은 재현 가능한 무압축 ZIP32입니다. 한글 파일명을 지원하고 경로와 중복 이름은 거부합니다. 내부 한도는 1,024파일, ZIP 전체 64 MiB입니다.
