import { analyze, LIMITS } from './analyze.mjs';
import { generate } from './generate.mjs';
import { makeZip } from './zip.mjs';
import { samples } from './samples.mjs';

// Every piece of source, evidence, code and generated content stays inert.
const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
function node(tag, text = '', cls = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(text, action, cls = '') {
  const el = node('button', text, cls);
  el.type = 'button';
  el.addEventListener('click', action);
  return el;
}
function list(el, messages) {
  el.replaceChildren(...messages.map(text => node('li', text)));
  el.hidden = !messages.length;
  return el;
}
const pressed = (el, state) => el.setAttribute('aria-pressed', String(state));
const number = n => n.toLocaleString('ko-KR');
let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3600);
}
const modal = $('modal');
modal.addEventListener('close', () => {
  if (modal.open) return;
  $('modalBody').replaceChildren();
  $('confirmAction').onclick = null;
});
modal.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  modal.close();
});
function showDialog(title, content, actionLabel, action) {
  if (modal.open) modal.close();
  $('modalTitle').textContent = title;
  $('modalBody').replaceChildren(...content);
  $('modalActions').hidden = !action;
  $('confirmAction').textContent = actionLabel || '';
  $('confirmAction').onclick = () => { modal.close(); action?.(); };
  modal.showModal();
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('클립보드에 복사했습니다.');
  } catch {
    const area = node('textarea', '', 'mono');
    area.readOnly = true;
    area.value = text;
    area.rows = 8;
    area.setAttribute('aria-label', '복사할 내용');
    showDialog('직접 복사', [node('p', '자동 복사가 차단되었습니다. 선택한 내용을 Ctrl+C, ⌘C 또는 기기 복사 메뉴로 복사하세요.'), area]);
    area.focus();
    area.select();
  }
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = node('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(name + ' 다운로드를 요청했습니다.');
}

// Independent, in-memory drafts. Switching editors never discards pasted text.
const source = $('source');
const fields = all('#inputs [name]');
const flags = all('#policy input');
const drafts = new Map();
const formats = {
  html: ['HTML', '페이지 HTML을 여기에 붙여넣으세요.'],
  markdown: ['마크다운', '# 제목\n\n첫 답변을 적으세요.'],
  meta: ['메타', 'title: 페이지 제목\ndescription: 페이지 설명\nurl: https://example.org/guide']
};
const areas = {seo:'검색 최적화', aeo:'답변 구조', geo:'인용 근거'};
const states = {fail:'수정', warn:'개선', pass:'통과', na:'제외'};
let format = 'html', sample = true, files = [], fileIndex = 0, report, timer;
let onlyIssues = true;
function read() {
  const data = {format};
  for (const field of fields) data[field.name] = field.value;
  for (const flag of flags) data[flag.id] = flag.checked;
  return data;
}
function displayDraft(data = {source:samples[format]}, example = true) {
  drafts.delete(format);
  sample = example;
  for (const field of fields) field.value = data[field.name] ?? '';
  for (const flag of flags) flag.checked = data[flag.id] ?? flag.defaultChecked;
  const [name, hint] = formats[format];
  source.placeholder = hint;
  source.setAttribute('aria-label', name + ' 원문');
  $('inputNote').textContent = (format === 'meta' ? '키: 값, 단일 단계 JSON 또는 head 태그를 입력하세요. ' : '') +
    '탭별 입력은 새로고침하면 사라집니다.';
  source.scrollTop = source.scrollLeft = 0;
  $('areaFilter').value = '';
  refresh(true);
}
function replaceDraft(withSample) {
  const run = () => {
    displayDraft(withSample ? undefined : {}, withSample);
    source.focus({preventScroll:true});
  };
  if (sample || !fields.some(el => el.value)) return run();
  showDialog(withSample ? '샘플로 바꿀까요?' : '입력을 비울까요?', [
    node('p', '현재 형식의 원문, 보완 정보, 파일과 옵션이 초기화됩니다. 다른 탭은 유지됩니다.')
  ], withSample ? '샘플 불러오기' : '비우기', run);
}
$('loadSample').onclick = $('sampleEmpty').onclick = () => replaceDraft(true);
$('clear').onclick = () => replaceDraft(false);

for (const tablist of all('[role="tablist"]')) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('keydown', event => {
      const index = {Home:0, End:tabs.length-1, ArrowRight:i+1, ArrowLeft:i-1}[event.key];
      if (typeof index !== 'number') return;
      event.preventDefault();
      const target = tabs[(index + tabs.length) % tabs.length];
      target.focus();
      target.click();
    });
    tab.addEventListener('click', () => {
      if (tab.getAttribute('aria-selected') === 'true') return;
      for (const other of tabs) {
        other.setAttribute('aria-selected', String(other === tab));
        other.tabIndex = other === tab ? 0 : -1;
      }
      if (tab.dataset.format) {
        drafts.set(format, {data:read(), sample});
        format = tab.dataset.format;
        $('sourcePanel').setAttribute('aria-labelledby', tab.id);
        const draft = drafts.get(format);
        displayDraft(draft?.data, draft?.sample);
      } else {
        $('auditPanel').hidden = tab.id !== 'auditTab';
        $('generatePanel').hidden = tab.id !== 'generateTab';
      }
    });
  });
}
function syncScroll() { $('gutter').scrollTop = source.scrollTop; }
source.addEventListener('scroll', syncScroll);
function wrap() {
  $('editor').classList.toggle('wrap', $('wrap').checked);
  source.wrap = $('wrap').checked ? 'soft' : 'off';
  syncScroll();
}
$('wrap').checked = matchMedia('(max-width: 870px)').matches;
$('wrap').onchange = wrap;
wrap();
let lastLines = 0;
function counters(data) {
  const lines = data.source.split('\n').length;
  const chars = Array.from(data.source).length;
  $('sourceStats').textContent = number(lines) + '줄 · ' + number(chars) + '자';
  if (lastLines !== lines) {
    lastLines = lines;
    $('editor').classList.toggle('long', lines > 9999);
    $('gutter').textContent = Array.from({length:lines}, (_, i) => i+1).join('\n');
    syncScroll();
  }
  const count = fields.filter(el => !['source','url','robots','llms'].includes(el.name) && el.value.trim()).length;
  $('metaCount').textContent = count ? count + '개 입력' : '선택';
  const site = [data.llms, data.robots].filter(s => s.trim()).length;
  $('siteCount').textContent = site ? site + ' / 2 입력' : 'robots.txt · llms.txt';
  $('summaryCount').textContent = Array.from(data.summary.trim().replace(/\s+/g,' ')).length + '자 · 권장 40~60자';
}

$('criteria').onclick = () => showDialog('점수는 어떻게 계산하나요?', [
  node('p', '영역별로 (통과 수 + 개선 수 × 0.5) ÷ 적용 항목 수 × 100을 반올림합니다. 수정은 0점, 제외는 분모에서 뺍니다. 평가할 수 없는 영역은 –로 표시합니다.'),
  node('p', 'SEO는 메타와 문서 구조, AEO는 첫 답변과 질문·절차, GEO는 크롤러 규칙과 인용 근거를 봅니다. 점수 행을 눌러 해당 영역만 볼 수 있습니다.'),
  node('p', '40~60자나 엔티티 빈도는 편집용 기준입니다. 반복을 늘리기보다 독자가 확인할 수 있는 근거를 제시하세요. 모델 학습을 허용해도 가점은 없습니다.')
]);
const metrics = new Map();
for (const [area, label] of Object.entries(areas)) {
  const metric = button('', () => {
    $('areaFilter').value = $('areaFilter').value === area ? '' : area;
    findings(true);
  }, 'metric');
  const bar = node('progress'), score = node('b');
  const description = node('span', label), coverage = node('small');
  description.append(coverage);
  bar.max = 100;
  bar.setAttribute('aria-hidden', 'true');
  metric.append(node('strong', area.toUpperCase()), description, bar, score);
  metrics.set(area, {metric, bar, score, coverage});
  $('metrics').append(metric);
}
const isIssue = c => ['fail','warn'].includes(c.status);
function checkRow(check, open) {
  const el = node('details'), head = node('summary', '', 'check-head');
  el.open = open;
  el.dataset.id = check.id;
  head.append(node('span', states[check.status], 'state ' + check.status),
    node('span', check.area.toUpperCase(), 'area'), node('span', check.label));
  const body = node('div', '', 'check-body');
  body.append(node('p', check.detail));
  if (isIssue(check) && check.patch) {
    const patch = node('div', '', 'patch-box');
    const top = node('div', '수정안', 'patch-top');
    const copyPatch = button('복사', () => { if (files.length) copy(check.patch); }, 'link-btn');
    copyPatch.setAttribute('aria-label', check.label + ' 수정안 복사');
    top.append(copyPatch);
    patch.append(top, node('pre', check.patch, 'patch-body'));
    body.append(patch);
  }
  el.append(head, body);
  return el;
}
function findings(reset = false) {
  if (!report) return;
  const area = $('areaFilter').value;
  for (const [key, {metric, bar, score, coverage}] of metrics) {
    const group = report.checks.filter(c => c.area === key);
    const valid = group.filter(c => c.status !== 'na').length;
    const scope = group.length + '개 중 ' + valid + '개 평가';
    coverage.textContent = valid < group.length ? scope : '';
    const value = report.scores[key];
    bar.value = valid ? value : 0;
    score.textContent = valid ? value : '–';
    metric.setAttribute('aria-label', key.toUpperCase() + ' ' + (valid ? value+'점' : '평가 불가') + ' · ' + scope + ' · 영역 필터');
    pressed(metric, area === key);
  }
  const checks = report.checks.filter(c => !area || c.area === area);
  const issues = checks.filter(isIssue);
  $('issueCount').textContent = issues.length;
  $('checkCount').textContent = checks.length;
  pressed($('issuesOnly'), onlyIssues);
  pressed($('allChecks'), !onlyIssues);
  const order = Object.keys(states);
  const visible = (onlyIssues ? issues : checks).sort((a,b) => order.indexOf(a.status) - order.indexOf(b.status));
  const target = $('findings');
  const previous = new Set(all('#findings details[open]').map(el => el.dataset.id));
  const rows = visible.map((check, i) => checkRow(check, reset ? i === 0 : previous.has(check.id)));
  if (!rows.length) rows.push(node('p', '이 범위에서 수정이 필요한 항목이 없습니다.', 'empty'));
  target.replaceChildren(...rows);
  if (reset) target.scrollTop = 0;
}
$('issuesOnly').onclick = () => { onlyIssues = true; findings(true); };
$('allChecks').onclick = () => { onlyIssues = false; findings(true); };
$('areaFilter').onchange = () => findings(true);

function showFile(index) {
  fileIndex = index;
  const file = files[index];
  if (!file) return;
  [...$('filePicker').children].forEach((el, i) => pressed(el, i === index));
  $('fileLabel').textContent = file.label;
  $('fileContent').setAttribute('aria-label', file.name + ' 내용');
  $('fileContent').value = file.content;
  $('fileContent').scrollTop = $('fileContent').scrollLeft = 0;
  list($('fileWarnings'), file.warnings);
}
$('copyFile').onclick = () => { if (files.length) copy(files[fileIndex].content); };
$('getFile').onclick = () => {
  const file = files[fileIndex];
  if (file) download(file.name, file.content, file.mime);
};
$('bundle').onclick = $('exportBottom').onclick = () => {
  if (!files.length) return;
  const snapshot = files;
  const notes = [...new Set(snapshot.flatMap(file => file.warnings))];
  const policy = read();
  showDialog('파일 ' + snapshot.length + '개 내보내기', [
    node('p', '내려받은 파일은 검토용입니다. 원문에서 추출한 정보 중 비공개 내용과 미완성 표시는 배포 전에 빼세요.'),
    node('p', '검색 크롤러 ' + (policy.allowSearch ? '허용' : '차단') + ' · 학습 크롤러 ' + (policy.allowTraining ? '허용' : '차단') +
      ' · llms-full.txt 본문 ' + (policy.includeFullText ? '포함' : '제외')),
    list(node('ul'), notes)
  ], 'ZIP 다운로드', () => {
    try { download('signal-files.zip', makeZip(snapshot), 'application/zip'); }
    catch { toast('ZIP 생성에 실패했습니다. 파일별 다운로드를 이용하세요.'); }
  });
};

function ready(active) {
  for (const id of ['bundle','exportBottom','copyFile','getFile']) $(id).disabled = !active;
}
function clearResults() {
  $('fileContent').value = '';
  $('output').hidden = true;
  for (const id of ['alerts', 'fileWarnings', 'findings']) $(id).replaceChildren();
}
function refresh(reset = false) {
  clearTimeout(timer);
  const data = read();
  const previous = Boolean(report);
  report = null;
  files = [];
  ready(false);
  $('sampleBadge').hidden = !sample;
  $('problem').hidden = $('notReady').hidden = true;
  $('liveState').classList.remove('busy');
  $('liveState').textContent = '대기';
  $('fileCount').textContent = '';
  $('url').placeholder = 'https://example.org/guide';
  const tooLong = fields.find(el => el.value.length > (LIMITS[el.name] ?? LIMITS.field));
  if (tooLong) {
    clearResults();
    $('problem').hidden = false;
    const name = ({source:'원문', url:'페이지 URL', robots:'robots.txt', llms:'llms.txt'})[tooLong.name] ||
      tooLong.labels?.[0]?.firstChild?.textContent || tooLong.name;
    $('problem').textContent = name + ' 입력이 너무 깁니다. ' + number(LIMITS[tooLong.name] ?? LIMITS.field) + ' UTF-16 단위 이하로 줄이세요. 입력은 잘리지 않았습니다.';
    $('sourceStats').textContent = number(data.source.length) + ' UTF-16 단위';
    if (tooLong === source) { $('gutter').textContent = ''; lastLines = 0; }
    return;
  }
  counters(data);
  if (!fields.some(el => el.value.trim())) {
    clearResults();
    $('notReady').hidden = false;
    $('srStatus').textContent = '검사할 원문이 없습니다.';
    return;
  }
  try {
    report = analyze(data);
    files = generate(data, report);
    if (!data.url && /^https?:\/\//i.test(report.doc.url)) $('url').placeholder = report.doc.url;
    list($('alerts'), report.warnings);
    findings(reset || !previous);
    if ($('filePicker').children.length !== files.length) {
      $('filePicker').replaceChildren(...files.map((file, i) => button(file.name, () => showFile(i))));
    }
    showFile(fileIndex);
    $('fileCount').textContent = files.length;
    $('output').hidden = false;
    $('liveState').textContent = '실시간';
    $('srStatus').textContent = '진단 완료. ' + report.checks.filter(isIssue).length + '개 항목 수정 필요.';
    ready(true);
  } catch {
    report = null;
    files = [];
    clearResults();
    $('problem').hidden = false;
    $('problem').textContent = '입력을 처리할 수 없습니다. 형식을 확인하거나 원문을 나눠 붙여넣으세요.';
  }
}
for (const el of fields) {
  el.autocomplete = 'off';
  el.spellcheck = false;
  el.addEventListener('input', () => {
    sample = false;
    $('sampleBadge').hidden = true;
    if (el === source) $('includeFullText').checked = false;
    clearTimeout(timer);
    ready(false);
    files = [];
    $('liveState').textContent = '분석 중';
    $('liveState').classList.add('busy');
    timer = setTimeout(refresh, 160);
  });
}
for (const flag of flags) flag.addEventListener('change', () => refresh());
displayDraft();
$('bench').hidden = false;
$('startup').hidden = true;
