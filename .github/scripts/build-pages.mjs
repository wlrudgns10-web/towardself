// 날짜별 1면을 검색엔진이 바로 읽을 수 있는 정식 페이지로 만들어요.
//  - d/날짜.html : 그날 1면 전체 내용 (제목·요약·실은 신문·쉽게 풀기·관련 기사·지난 1면)
//  - d/index.html : 지난 1면 모아보기
//  - sitemap.xml : 날짜별 페이지 주소 추가
//  - index.html : 가장 최근 1면을 미리 채워 두고, 카톡 미리보기(og 태그)도 그날 것으로
// 디자인은 index.html의 <style>을 그대로 가져다 써요.
import fs from 'node:fs';
import crypto from 'node:crypto';

const SITE = 'https://1myeon.kr';
const home = fs.readFileSync('index.html', 'utf8');

// ---- index.html에서 디자인과 신문사 정보 가져오기 ----
const STYLE = (home.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
const HOSTS = new Function('return ' + (home.match(/const HOSTS=(\{[\s\S]*?\});/) || [, '{}'])[1])();
const win = {}; new Function('window', fs.readFileSync('news/papers.js', 'utf8'))(win);
const PAPERS = win.PAPERS;
const DAILY = new Set(PAPERS.daily), ECON = new Set(PAPERS.econ);

const WD = ['일', '월', '화', '수', '목', '금', '토'];
function fmt(d) { const [y, m, dd] = d.split('-').map(Number); const w = WD[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]; return { long: `${m}월 ${dd}일 ${w}요일`, year: `${y}년`, short: `${m}월 ${dd}일`, dot: `${m}.${dd}`, wd: w }; }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function links(s) { return (s.links || (s.link ? [s.link] : [])).map(u => String(u || '').trim()).filter(u => /^https?:\/\//.test(u)); }
function host(u) { try { const h = new URL(u).hostname.replace(/^(www|m|n|news|biz|v)\./, ''); const k = Object.keys(HOSTS).find(k => h === k || h.endsWith('.' + k)); return k ? HOSTS[k] : h; } catch { return '원문'; } }
function paperUrl(story, p) { const a = (story.paperLinks || {})[p]; return links(story).find(u => host(u) === p) || (/^https?:\/\//.test(a || '') ? a : ''); }
function pick(j) { return j.story || (j.stories && j.stories[0]) || null; }

// ---- 데이터 읽기 ----
const idx = JSON.parse(fs.readFileSync('news/data/index.json', 'utf8'));
const dates = [...new Set(idx.dates || [])].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(`news/data/${d}.json`)).sort(); // 오래된 것부터
const stories = {};
for (const d of dates) { try { const s = pick(JSON.parse(fs.readFileSync(`news/data/${d}.json`, 'utf8'))); if (s && s.title) stories[d] = s; } catch (e) { console.log('읽기 실패', d, e.message); } }
const days = dates.filter(d => stories[d]);
if (!days.length) { console.log('1면 데이터 없음'); process.exit(0); }
const latest = days[days.length - 1];
const noOf = d => days.indexOf(d) + 1;

function ogImage(d) {
  const f = `d/${d}.png`;
  if (!fs.existsSync(f)) return `${SITE}/img/og-news.jpg?v=1`;
  const v = crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
  return `${SITE}/d/${d}.png?v=${v}`;
}
const descOf = s => `18곳 중 ${(s.papers || []).length}곳 1면` + (s.summary ? ` · ${s.summary}` : '');
const titleOf = (d, s) => `${fmt(d).short} 신문 1면: ${s.title}`;

// ---- 그날 1면 본문 (index.html의 render()와 같은 모양) ----
// 실은 신문 수 → 색 (6곳 이하 파랑 220 … 18곳 빨강 360)
const heat = n => Math.round(220 + 140 * Math.min(1, Math.max(0, (n - 6) / 12)));
function storyHtml(story) {
  const ps = story.papers || [], dl = ps.filter(p => DAILY.has(p)), el = ps.filter(p => ECON.has(p));
  const qa = (story.explain || []).filter(x => (x.a || '').trim());
  const ls = links(story);
  return `<h1 class="hl">${esc(story.title)}</h1><div class="cols"><div class="lead">
      ${story.summary ? `<p class="sum">${esc(story.summary)}</p>` : ''}
      <div class="cntbox">
        <div class="cnt${ps.length >= 18 ? ' full' : ''}" style="--h:${heat(ps.length)}"><span class="big"><b>${ps.length}</b>/18곳</span><span class="cl">신문 1면에 실렸어요</span>${ps.length >= 18 ? '<span class="allin">🔥 18곳 모두 1면!</span>' : ''}<div class="bar"><i style="width:${ps.length / 18 * 100}%"></i></div></div>
        ${[['d', '종합일간지', PAPERS.daily, dl.length], ['e', '경제지', PAPERS.econ, el.length]].map(([k, n, list, c]) => `<div class="grp ${k}"><div class="gh">${n} <b>${c}</b>/${list.length}</div><div class="tiles">${list.map(p => { if (!ps.includes(p)) return `<span class="tile">${esc(p)}</span>`; const u = paperUrl(story, p); return u ? `<a class="tile on" href="${esc(u)}" target="_blank" rel="noopener" title="${esc(p)} 기사 보기">✓ ${esc(p)}</a>` : `<span class="tile on">✓ ${esc(p)}</span>`; }).join('')}</div></div>`).join('')}
        ${ps.some(p => paperUrl(story, p)) ? '<p class="tilenote">↗ 표시가 있는 신문은 누르면 그 기사로 가요</p>' : ''}
      </div>
      </div>
      ${ls.length ? `<section class="side rel"><h2 class="sec">📰 관련 기사</h2><div class="cards">${ls.slice(0, 6).map(u => {
        const c = (story.cards || []).find(c => c.url === u) || {}; const src = host(u);
        return `<a class="card" href="${esc(u)}" target="_blank" rel="noopener nofollow">${c.image && /^https:\/\//.test(c.image) ? `<img src="${esc(c.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '<span class="noimg">📰</span>'}<span class="ct">${esc(c.title || src + ' 기사 보기')}</span><span class="cs">${esc(src)} →</span></a>`;
      }).join('')}</div></section>` : ''}
      </div>
      ${qa.length ? `<section class="qas">${qa.map(x => `<div class="qa">${x.q ? `<h3>${esc(x.q)}</h3>` : ''}<p>${esc(x.a)}</p></div>`).join('')}</section>` : ''}`;
}
function archHtml(cur, n, more) {
  return [...days].reverse().slice(0, n).map((d, i) => `<li${more && i >= 2 ? ' class="more"' : ''}><a href="/d/${d}" data-d="${d}" class="${d === cur ? 'on' : ''}"><span>${fmt(d).dot} ${fmt(d).wd}</span>${esc(stories[d].title)}</a></li>`).join('');
}

// ---- 페이지 공통 틀 ----
const HEAD_COMMON = `<link rel="icon" href="/news/icon.svg" type="image/svg+xml"><link rel="icon" href="/news/icon-48.png" sizes="48x48" type="image/png"><link rel="apple-touch-icon" href="/news/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@400;700&family=Noto+Sans+KR:wght@500;700;900&display=swap" rel="stylesheet">
<meta name="theme-color" content="#FFFFFF">
<meta name="google-adsense-account" content="ca-pub-9743896158161620">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9743896158161620" crossorigin="anonymous"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-NL1EPS71XC"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-NL1EPS71XC');</script>
<style>${STYLE}
.datebar a{display:grid;place-items:center;width:32px;height:30px;font-size:.8rem;text-decoration:none;color:var(--ink)}
.datebar span.off{display:block;width:32px;opacity:.3;text-align:center;font-size:.8rem}
.gohome{display:block;text-align:center;margin:26px 0 0;padding:13px;border-radius:12px;background:var(--ink);color:var(--bg);font-family:var(--gothic);font-weight:700;font-size:.95rem;text-decoration:none}
.allarch{display:block;margin-top:10px;font-family:var(--gothic);font-size:.85rem;color:var(--muted)}
</style>`;
const HEADER = `<header class="top">
  <a class="mast" href="/"><img class="logo" src="/news/logo2.png" alt="오늘의 1면" width="800" height="160"></a>
  <div class="tag">신문 1면에 가장 많이 실린 뉴스, 한눈에 보기</div>
</header>`;
const FOOTER = (home.match(/<footer>[\s\S]*?<\/footer>/) || [''])[0];

function dayPage(d) {
  const s = stories[d], f = fmt(d), i = days.indexOf(d), prev = days[i - 1], next = days[i + 1];
  const t = titleOf(d, s), desc = descOf(s), url = `${SITE}/d/${d}`;
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: s.title.slice(0, 110), description: s.summary || desc, datePublished: d + 'T07:00:00+09:00', dateModified: d + 'T07:00:00+09:00', image: [ogImage(d)], mainEntityOfPage: url, author: { '@type': 'Organization', name: '오늘의 1면', url: SITE + '/' }, publisher: { '@type': 'Organization', name: '오늘의 1면', logo: { '@type': 'ImageObject', url: SITE + '/news/logo.png' } } };
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(t)} · 오늘의 1면</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="오늘의 1면"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(t)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ogImage(d)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(t)}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
${HEAD_COMMON}
</head>
<body>
<div class="wrap">
${HEADER}
<nav class="datebar" aria-label="날짜 이동">
  ${prev ? `<a href="/d/${prev}" rel="prev" aria-label="이전 날">◀</a>` : '<span class="off">◀</span>'}
  <div class="date" id="date" role="button" tabindex="0" title="날짜 고르기">${f.year} ${f.long}<span class="sep">·</span><span class="no">제 ${noOf(d)}호</span></div>
  ${next ? `<a href="/d/${next}" rel="next" aria-label="다음 날">▶</a>` : '<span class="off">▶</span>'}
  <input type="date" id="pick" class="pick" tabindex="-1" aria-label="날짜 고르기" min="${days[0]}" max="${days[days.length - 1]}" value="${d}">
</nav>
<script>(()=>{const D=${JSON.stringify(days)},p=document.getElementById('pick'),t=document.getElementById('date');const o=()=>{p.value='${d}';try{p.showPicker()}catch(e){p.focus();p.click()}};t.onclick=o;t.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();o()}};p.onchange=()=>{const v=p.value;if(!v)return;const x=D.includes(v)?v:([...D].reverse().find(y=>y<v)||D[0]);if(x!=='${d}')location.href='/d/'+x}})();</script>
<main id="main" class="has">
${storyHtml(s)}
<a class="gohome" href="/">오늘의 1면 보러 가기 →</a>
</main>
<div class="tail">
  <div class="archbox">
    <h2 class="sec">지난 1면</h2>
    <ul class="arch">${archHtml(d, 10, false)}</ul>
    <a class="allarch" href="/d/">지난 1면 전체 보기 →</a>
  </div>
</div>
${FOOTER}
</div>
</body>
</html>
`;
}

function archivePage() {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>지난 1면 모아보기 · 오늘의 1면</title>
<meta name="description" content="날짜별로 신문 18곳 1면에 가장 많이 실린 뉴스를 모아 봤어요. 지금까지 ${days.length}일치.">
<link rel="canonical" href="${SITE}/d/">
<meta property="og:type" content="website"><meta property="og:site_name" content="오늘의 1면">
<meta property="og:title" content="지난 1면 모아보기 · 오늘의 1면">
<meta property="og:url" content="${SITE}/d/">
<meta property="og:image" content="${SITE}/img/og-news.jpg?v=1">
${HEAD_COMMON}
</head>
<body>
<div class="wrap">
${HEADER}
<main>
<h1 class="hl">지난 1면 모아보기</h1>
<ul class="arch" style="margin-top:12px">${archHtml(null, days.length, false)}</ul>
<a class="gohome" href="/">오늘의 1면 보러 가기 →</a>
</main>
${FOOTER}
</div>
</body>
</html>
`;
}

// ---- 소개·문의·개인정보처리방침 ----
function infoPage(slug, title, desc, body) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} · 오늘의 1면</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}/${slug}">
<meta property="og:type" content="website"><meta property="og:site_name" content="오늘의 1면">
<meta property="og:title" content="${esc(title)} · 오늘의 1면">
<meta property="og:url" content="${SITE}/${slug}">
<meta property="og:image" content="${SITE}/img/og-news.jpg?v=1">
${HEAD_COMMON}
<style>
.doc{font-size:.97rem;line-height:1.85;word-break:keep-all;padding-bottom:10px}
.doc h1{font-family:var(--gothic);font-size:1.7rem;font-weight:900;margin:28px 0 16px;letter-spacing:-.02em}
.doc h2{font-family:var(--gothic);font-size:1.08rem;font-weight:900;margin:26px 0 8px}
.doc p,.doc li{margin:0 0 10px}
.doc ul{padding-left:20px;margin:0 0 10px}
.doc table{width:100%;border-collapse:collapse;font-size:.86rem;margin:6px 0 12px}
.doc th,.doc td{border:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top}
.doc th{background:var(--soft);font-family:var(--gothic)}
.doc .mail{font-family:var(--gothic);font-weight:700;font-size:1.1rem}
.doc small{color:var(--muted)}
</style>
</head>
<body>
<div class="wrap">
${HEADER}
<main class="doc">
${body}
<a class="gohome" href="/">오늘의 1면 보러 가기 →</a>
</main>
${FOOTER}
</div>
</body>
</html>
`;
}
const MAIL = 'wlrudgns10@naver.com';
const ABOUT = `<h1>오늘의 1면 소개</h1>
<p><b>오늘의 1면</b>은 매일 아침 주요 신문 18곳의 1면을 비교해, <b>가장 많은 신문이 1면에 올린 뉴스 하나</b>를 골라 쉽게 정리해 드리는 곳이에요.</p>
<h2>왜 1면인가요</h2>
<p>신문 1면은 그날 편집국이 "가장 중요하다"고 판단한 뉴스예요. 성향이 다른 여러 신문이 같은 뉴스를 동시에 1면에 올렸다면, 그건 오늘 꼭 알아야 할 뉴스일 가능성이 커요. 바쁜 아침, 이 하나만 챙겨도 대화에서 뒤처지지 않도록 돕는 게 목표예요.</p>
<h2>어떤 신문을 보나요</h2>
<ul>
<li><b>종합일간지 9곳</b>: ${PAPERS.daily.join(', ')}</li>
<li><b>경제지 ${PAPERS.econ.length}곳</b>: ${PAPERS.econ.join(', ')}</li>
</ul>
<p>기준은 스크랩마스터의 중앙일간지·중앙경제지 분류를 따랐어요.</p>
<h2>어떻게 만드나요</h2>
<ul>
<li>매일 아침 18곳의 1면을 직접 보고, 가장 많은 곳에 실린 뉴스를 골라요.</li>
<li>어느 신문이 그 뉴스를 1면에 실었는지 한눈에 보여 드리고, 관련 기사 원문으로 바로 갈 수 있게 연결해요.</li>
<li>요약은 운영자가 직접 써요. '쉽게 풀기' 해설은 AI 도구의 도움을 받아 초안을 만들고 운영자가 확인해서 올려요.</li>
<li>지난 1면은 <a href="/d/">날짜별 모아보기</a>에서 볼 수 있어요.</li>
</ul>
<h2>저작권</h2>
<p>기사 원문과 사진의 저작권은 각 언론사에 있어요. 오늘의 1면은 원문을 옮기지 않고, 짧은 요약과 해설만 쓰며 원문 링크로 안내해요.</p>
<h2>문의</h2>
<p>의견이나 오류 제보는 <a href="/contact.html">문의 페이지</a>로 보내 주세요.</p>`;
const CONTACT = `<h1>문의하기</h1>
<p>요약이나 해설의 오류 제보, 사이트에 대한 의견, 제휴 문의는 아래 이메일로 보내 주세요. 확인하는 대로 답장 드릴게요.</p>
<p class="mail"><a href="mailto:${MAIL}">${MAIL}</a></p>
<p><small>보내 주신 이메일 주소와 내용은 답변에만 사용하고, 답변 후 1년 동안 보관한 뒤 삭제해요. 자세한 내용은 <a href="/privacy.html">개인정보처리방침</a>을 참고해 주세요.</small></p>`;
const PRIVACY = `<h1>개인정보처리방침</h1>
<p>오늘의 1면(이하 '사이트')은 이용자의 개인정보를 소중히 여기며, 「개인정보 보호법」 등 관련 법령을 지킵니다.</p>
<h2>1. 수집하는 정보와 이용 목적</h2>
<table><tr><th>구분</th><th>수집 항목</th><th>이용 목적</th><th>보유 기간</th></tr>
<tr><td>이메일 문의</td><td>보낸 사람의 이메일 주소, 이름(적은 경우), 문의 내용</td><td>문의 확인 및 답변</td><td>답변 완료 후 1년</td></tr>
<tr><td>자동 수집</td><td>접속 IP, 브라우저 정보, 접속 시간 등 서버 접속 기록</td><td>서비스 운영, 보안, 오류 확인</td><td>호스팅 업체의 보관 정책에 따름</td></tr>
<tr><td>방문 통계</td><td>방문한 페이지, 유입 경로, 기기·브라우저 종류, 대략적인 지역 등 (Google Analytics, 이름 등 개인을 알아볼 수 있는 정보는 수집하지 않음)</td><td>방문자 수 파악, 사이트 개선</td><td>최대 14개월</td></tr></table>
<p>사이트는 회원가입을 받지 않으며, 위 항목 외의 개인정보를 수집하지 않습니다.</p>
<h2>2. 처리 위탁</h2>
<ul><li>GitHub, Inc. (미국): 웹사이트 호스팅 (GitHub Pages)</li>
<li>Google LLC (미국): 웹 글꼴 제공(Google Fonts), 방문 통계(Google Analytics), 광고 제공(Google AdSense)</li></ul>
<p>위 업체들은 해외에 서버를 두고 있어, 이용 과정에서 정보가 국외로 이전될 수 있습니다.</p>
<h2>3. 쿠키와 광고</h2>
<p>사이트는 방문 통계를 위해 Google Analytics를, 광고를 보여 주기 위해 Google AdSense를 사용하며, 이 과정에서 Google의 쿠키가 저장될 수 있습니다. 이에 따라 Google을 포함한 제3자 광고 업체가 쿠키를 사용해 이용자의 이전 방문 기록을 바탕으로 광고를 보여 줄 수 있습니다.</p>
<ul><li>Google의 광고 쿠키 사용 방식: <a href="https://policies.google.com/technologies/ads" rel="noopener" target="_blank">policies.google.com/technologies/ads</a></li>
<li>맞춤 광고는 <a href="https://adssettings.google.com" rel="noopener" target="_blank">Google 광고 설정</a>에서 끌 수 있습니다.</li>
<li>방문 통계 수집은 <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener" target="_blank">Google 애널리틱스 차단 브라우저 부가기능</a>으로 거부할 수 있습니다.</li>
<li>브라우저 설정에서 쿠키 저장을 거부할 수 있습니다. 쿠키를 거부해도 사이트 이용에는 문제가 없습니다.</li></ul>
<h2>4. 이용자의 권리</h2>
<p>이용자는 이메일로 보낸 자신의 개인정보를 열람하거나, 고치거나, 삭제해 달라고 요청할 수 있습니다. <a href="/contact.html">문의 페이지</a>로 요청해 주시면 지체 없이 처리하겠습니다.</p>
<h2>5. 아동의 개인정보</h2>
<p>사이트는 만 14세 미만 아동의 개인정보를 알면서 수집하지 않습니다.</p>
<h2>6. 개인정보 보호 책임자</h2>
<p>개인정보 관련 문의는 <a href="mailto:${MAIL}">${MAIL}</a>로 보내 주세요.</p>
<h2>7. 변경 안내</h2>
<p>이 방침이 바뀌는 경우 이 페이지를 통해 알려 드립니다.</p>
<p>시행일: 2026년 12월 1일</p>`;

// ---- 쓰기 (바뀐 파일만) ----
let changed = 0;
function write(f, text) { if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') === text) return; fs.writeFileSync(f, text); changed++; console.log('  바뀜', f); }

fs.mkdirSync('d', { recursive: true });
for (const d of days) write(`d/${d}.html`, dayPage(d));
write('d/index.html', archivePage());
write('about.html', infoPage('about.html', '소개', '오늘의 1면은 매일 아침 신문 18곳 1면을 비교해 가장 많이 실린 뉴스 하나를 쉽게 정리해 드려요.', ABOUT));
write('contact.html', infoPage('contact.html', '문의', '오늘의 1면에 의견이나 오류 제보를 보내 주세요.', CONTACT));
write('privacy.html', infoPage('privacy.html', '개인정보처리방침', '오늘의 1면 개인정보처리방침', PRIVACY));

// sitemap.xml: 날짜별 페이지 넣기
let sm = fs.readFileSync('sitemap.xml', 'utf8');
sm = sm.replace(/\s*<url><loc>https:\/\/1myeon\.kr\/d\/[^<]*<\/loc>[^\n]*<\/url>/g, '');
sm = sm.replace(/(<url><loc>https:\/\/1myeon\.kr\/<\/loc><lastmod>)[^<]*/, `$1${latest}`);
const dayUrls = [`  <url><loc>${SITE}/d/</loc><lastmod>${latest}</lastmod></url>`, ...[...days].reverse().map(d => `  <url><loc>${SITE}/d/${d}</loc><lastmod>${d}</lastmod></url>`)].join('\n');
sm = sm.replace(/(<url><loc>https:\/\/1myeon\.kr\/<\/loc>[^\n]*<\/url>)/, `$1\n${dayUrls}`);
write('sitemap.xml', sm);

// index.html: 최신 1면을 미리 채우고, 카톡 미리보기 정보 맞추기
let h = home;
const ls = stories[latest], lt = titleOf(latest, ls);
const setMeta = (prop, val) => { h = h.replace(new RegExp(`(<meta property="${prop}" content=")[^"]*(">)`), (_, a, b) => a + esc(val) + b); };
setMeta('og:title', lt); setMeta('og:description', descOf(ls)); setMeta('og:image', ogImage(latest)); setMeta('og:image:alt', lt);
const fl = fmt(latest);
h = h.replace(/<div class="date" id="date">[\s\S]*?<\/div>/, `<div class="date" id="date">${fl.year} ${fl.long}<span class="sep">·</span><span class="no">제 ${noOf(latest)}호</span></div>`);
h = h.replace(/<main id="main"[^>]*>[\s\S]*?<\/main>/, () => `<main id="main" class="has">${storyHtml(ls)}</main>`);
h = h.replace(/<ul class="arch" id="arch">[\s\S]*?<\/ul>/, () => `<ul class="arch" id="arch">${archHtml(latest, 30, true)}</ul>`);
write('index.html', h);

console.log(changed ? `${changed}개 파일 바뀜` : '바뀐 것 없음');
