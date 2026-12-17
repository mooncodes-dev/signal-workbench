# Signal Workbench

한국어 문서의 **SEO·AEO·GEO**를 나란히 점검하고, 수정 제안과 적용할 파일을 만드는 정적 웹앱입니다. HTML·마크다운·메타를 붙여넣는 방식입니다. URL을 수집하거나 회원가입·서버·모델 API를 요구하지 않습니다.

## 바로 실행

[Node.js](https://nodejs.org/) 22 이상을 준비합니다. 별도 패키지를 설치할 필요는 없습니다. 압축을 푼 뒤 **package.json이 있는 폴더**에서 터미널을 열고 실행하세요.

```sh
node scripts/serve.mjs
```

브라우저에서 **http://127.0.0.1:4173/** 로 접속합니다. 중지는 Ctrl+C, 포트가 사용 중이면 `node scripts/serve.mjs --port 4180`입니다. 웹 모듈을 사용하므로 `dist/index.html`을 파일 탐색기에서 직접 열지 마세요. 포함된 `dist/`는 바로 쓸 수 있는 **검색 차단 미리보기**입니다.

## 첫 문서 점검

1. **HTML**, **마크다운**, **메타** 중 하나를 고른 뒤 **샘플 불러오기**로 시작합니다. 각 탭에는 해당 형식의 원문을 붙여넣을 수 있습니다. 예시 데이터는 공개용 사실이 아닙니다.
2. 실제 원문을 입력할 때는 **페이지 URL**과 **메타 정보 보완**의 핵심 엔티티(사이트명·제품명 등)를 입력하세요. 대표 URL과 주소가 다를 때는 별도로 지정합니다. **현재 사이트 파일**에 기존 robots.txt와 llms.txt의 내용을 붙여넣습니다. 비어 있는 값은 사이트에 파일이 없음을 뜻하지 않습니다.
3. **진단 결과**에서 영역·상태를 고르고 개별 항목의 진단 근거와 수정 제안을 확인합니다. 왼쪽 입력을 바꾸면 결과가 다시 계산됩니다. 메타 보완은 원문을 바꾸는 것이 아니라 진단과 생성에 사용할 값만 바꿉니다.
4. **생성 파일**에서 검색·학습용 크롤러 정책을 따로 설정합니다. 파일별 경고와 내용을 확인한 뒤 **복사**, **다운로드** 또는 **전체 ZIP 내보내기**를 누릅니다. 수정 파일 ZIP은 이 앱 자체의 배포 ZIP과 다릅니다.
5. 원본은 직접 편집해야 합니다. 중복된 태그를 교체하고 수정한 문서를 다시 넣어 검사하세요. 새로고침 전에 필요한 결과를 저장해 두세요.

| 수정 파일 | 적용 위치와 주의점 |
| --- | --- |
| `head.html` | 기존 `<head>`의 같은 태그를 교체합니다. 대표 URL과 실제 공개 이미지 주소를 검증합니다. |
| `llms.txt`, `llms-full.txt` | 문서 색인과 전체 문서 초안입니다. 본문 포함은 기본 꺼짐입니다. 직접 선택해도 비밀·개인 정보·권리는 직접 확인해야 합니다. |
| `robots.txt` | 기존 호스트 루트의 정책에 병합할 초안입니다. 기존 차단 규칙을 자동으로 옮기지 않습니다. |
| `schema.jsonld` | 화면 내용과 일치하는 항목만 `<script type="application/ld+json">`과 `</script>` 사이에 넣습니다. |
| `faq.html`, `comparison.html` | 실제 본문에 넣을 FAQ·비교표 조각입니다. 출처와 수치를 확인하고 대괄호가 있는 작성 틀은 실제 값으로 교체하세요. |

### 해석과 한계

- SEO 6개, AEO 4개, GEO 6개 항목입니다. 영역별 점수는 **(통과 수 + 개선 수 × 0.5) ÷ 해당 항목 수 × 100**을 반올림합니다. 해당 없음은 분모에서 뺍니다. 평가 가능한 항목이 없으면 화면에 ‘–’가 표시됩니다.
- 40~60자 첫 답변은 이 도구의 편집 기준입니다. 수치가 링크와 같은 단락에 있다는 사실까지 찾으며, 링크의 신뢰성은 확인하지 않습니다. 엔티티는 문자열 기반입니다. 100점이어도 순위·AI 인용·리치 결과를 보장하지 않습니다. [Google 검색의 AI 기능 안내](https://developers.google.com/search/docs/appearance/ai-features), [llms.txt 제안서](https://llmstxt.org/)를 참고하세요.
- 브라우저에 그려진 최종 화면, 원격 리다이렉트, 응답 헤더·캐시, JS가 추가한 내용, 실제 봇 접속을 검사하지 않습니다. HTML과 마크다운은 일반적인 문서 구조를 대상으로 한 정적 분석입니다. 메타 입력은 `key: value` 줄, 단순 JSON 객체, HTML 메타 태그를 지원합니다. 메타에서 본문 전용 항목은 평가하지 않을 수 있습니다.
- 분석 한도는 원문 300,000, robots.txt와 llms.txt 각각 100,000, 다른 문자열은 필드당 4,000 UTF-16 코드 단위입니다. 한도를 넘으면 입력을 자르지 않고 분석을 멈춥니다. 내용을 나눠 넣으세요.
- 앱은 입력을 외부로 보내지 않습니다. 원문이 포함된 파일·클립보드·공유 링크 등은 사용자가 직접 관리해야 합니다. 입력에는 비밀번호, API 키, 환자 정보, 유료 원문 등을 넣지 마세요. 연결된 공식 안내 링크는 사용자가 누를 때 해당 사이트로 이동합니다.

## 빌드와 테스트

```sh
node scripts/build.mjs --preview
node --test
```

또는 `npm run check`로 기본 빌드와 전체 자동 테스트를 연속 실행합니다. Windows PowerShell에서 npm 스크립트가 차단되면 `npm.cmd run check` 또는 위의 node 명령을 사용하세요. 빌드는 출력 폴더의 알 수 없는 파일을 지우지 않습니다. 충돌 시 `--out 새폴더`를 지정하세요.

| 경로 | 역할 |
| --- | --- |
| `src/` | UI와 입력 분석·파일 생성·ZIP 모듈, 아이콘과 공유 이미지 |
| `scripts/site.mjs` | 앱 전체의 메타·FAQ·HowTo·비교표·JSON-LD·크롤러용 파일과 사이트맵 |
| `scripts/build.mjs`, `scripts/serve.mjs` | 정적 빌드, 로컬 HTTP 미리보기 |
| `tests/`, `CONTRACT.md` | 자동 검증과 모듈 입출력 사양 |
| `reports/` | 역할별 작업 및 검수 원문 |
| `dist/` | 배포 가능한 정적 파일 구조. 공개 전 반드시 실제 URL로 다시 빌드 |

## GitHub Pages로 공개하려면

업로드나 외부 배포는 수행되지 않았습니다. 무료 정적 도구 공개에 맞춘 구성입니다. 상업용 SaaS나 거래 서비스에는 [GitHub Pages 이용 제한](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)을 확인하고 별도 호스팅을 선택하세요.

1. 새 저장소에 **프로젝트 폴더 안의 내용**을 넣습니다. 루트에 `package.json`, `src/`, `scripts/`, `tests/`, **`.github/workflows/pages.yml`**이 있어야 합니다. 워크플로가 빌드하므로 `dist/` 자체는 커밋하지 않아도 됩니다. 공개 저장소라면 소스·문서도 공개됩니다. 개인 자료를 넣지 마세요.
2. 저장소의 **Settings → Pages → Build and deployment → Source → GitHub Actions**를 선택합니다. HTTPS와 맞춤 도메인을 사용할 경우 최종 주소를 먼저 설정합니다.
3. `main` 브랜치에 반영하거나 **Actions → Signal Workbench Pages → Run workflow**에서 `main`을 선택합니다. 이미 push했다면 설정 완료 후 다시 실행하세요. 테스트 통과 후 [Pages 설정의 실제 주소](https://raw.githubusercontent.com/actions/configure-pages/v5/action.yml)로 재빌드하며 `dist/` 내용만 사이트로 배포합니다. main에 반영할 때마다 자동 발행하므로 권한과 배포 보호 규칙을 확인하세요.
4. Actions에 표시되는 URL에서 사이트를 열고 아래 점검표를 확인합니다. 도메인이나 저장소 이름이 바뀌면 다시 빌드하세요. [공식 GitHub Pages 워크플로 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

### 수동 빌드 또는 다른 정적 호스트

아래의 예시 주소를 **실제 최종 HTTPS 주소**로 바꾸세요. `--base-url` 대신 환경변수 `SITE_URL`도 사용할 수 있습니다. 둘 다 없으면 미리보기이며 `--preview`는 환경변수도 무시합니다.

```sh
node scripts/build.mjs --base-url https://owner.github.io/repo/ --out public-site
node scripts/serve.mjs --dir public-site --mount /repo/ --port 4180
```

로컬에서는 http://127.0.0.1:4180/repo/ 로 확인합니다. 루트 배포라면 실제 주소를 `https://your-domain.tld/` 형식으로 바꾸고 `--mount`를 생략합니다. 생성된 **public-site 폴더 안의 파일**을 해당 경로에 올려야 합니다. 로컬 서버는 운영용이 아니며 어느 빌드를 띄워도 `X-Robots-Tag: noindex`를 보냅니다. 본 배포에서는 HTML과 서버 헤더 모두에 잘못된 색인 차단이 없는지 확인하세요.

### 공개 전 점검표

- [ ] 실제 사이트 주소와 canonical·og:url·og:image·사이트맵 URL이 맞습니다. 공유 이미지가 열리고 `.mjs`가 JavaScript MIME 유형으로 제공됩니다. 스크립트를 꺼도 첫 답변·사용법·비교표·FAQ가 읽힙니다.
- [ ] JSON-LD의 발행 주체·요금·정보가 앱의 실제 상태와 같습니다. 기본 이름은 Signal Workbench, 이용료는 무료입니다. 이름, 가격, 정책을 변경할 때는 화면과 `scripts/site.mjs`, 공유 카드도 함께 수정하세요.
- [ ] **robots.txt는 호스트 루트 전용**입니다. `/repo/robots.txt`는 `/robots.txt`로 적용되지 않습니다. 도메인 루트 배포를 쓰거나 호스트 관리자와 기존 루트 정책에 병합합니다. 특정 봇 그룹은 `*`의 제한을 상속하지 않을 수 있습니다. 다른 프로젝트와 차단한 경로까지 반드시 검토하세요. [Google 지침](https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt)
- [ ] 이 **공개 앱**의 운영 빌드는 검색·학습 봇 5종에 앱 경로 접근을 명시적으로 허용합니다. 반면 **사용자 문서를 위한 생성기**는 기본적으로 검색용 3종만 허용하고 학습용 2종은 차단합니다. 별도 정책이며 기존 접근 제어·로그인을 대체하지 않습니다. [OpenAI](https://developers.openai.com/api/docs/bots/), [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler), [Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers)
- [ ] 공개 주소의 `llms.txt`, `llms-full.txt`, `sitemap.xml`이 열립니다. 앱 경로의 문서 색인이 호스트 루트 색인을 대신하지는 않습니다. 루트 색인이 있다면 앱 문서 링크를 추가하는 방안을 검토하세요.
- [ ] 실제 브라우저에서 샘플 진단, 복사, 파일 다운로드, ZIP 열기를 확인했습니다. HTTPS를 사용하고, 운영 호스트가 지원한다면 응답 헤더로 프레임 삽입 방지 정책과 `X-Content-Type-Options: nosniff`를 추가하세요.
