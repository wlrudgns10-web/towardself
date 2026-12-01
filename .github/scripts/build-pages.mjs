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
function storyHtml(story) {
  const ps = story.papers || [], dl = ps.filter(p => DAILY.has(p)), el = ps.filter(p => ECON.has(p));
  const qa = (story.explain || []).filter(x => (x.a || '').trim());
  const ls = links(story);
  return `<h1 class="hl">${esc(story.title)}</h1><div class="cols"><div class="lead">
      ${story.summary ? `<p class="sum">${esc(story.summary)}</p>` : ''}
      <div class="cntbox">
        <div class="cnt"><span class="big"><b>${ps.length}</b>/18곳</span><span class="cl">신문 1면에<br>실렸어요</span><div class="bar"><i class="d" style="width:${dl.length / 18 * 100}%"></i><i class="e" style="width:${el.length / 18 * 100}%"></i></div></div>
        ${[['d', '종합일간지', PAPERS.daily, dl.length], ['e', '경제지', PAPERS.econ, el.length]].map(([k, n, list, c]) => `<div class="grp ${k}"><div class="gh">${n} <b>${c}</b>/9</div><div class="tiles">${list.map(p => { if (!ps.includes(p)) return `<span class="tile">${esc(p)}</span>`; const u = paperUrl(story, p); return u ? `<a class="tile on" href="${esc(u)}" target="_blank" rel="noopener" title="${esc(p)} 기사 보기">✓ ${esc(p)}</a>` : `<span class="tile on">✓ ${esc(p)}</span>`; }).join('')}</div></div>`).join('')}
        ${ps.some(p => paperUrl(story, p)) ? '<p class="tilenote">↗ 표시가 있는 신문은 누르면 그 기사로 가요</p>' : ''}
      </div>
      </div>
      ${ls.length ? `<section class="side rel"><h2 class="sec">📰 관련 기사</h2><p class="relnote">제목은 아침 신문 기준이에요. 그 뒤 새 소식은 여기에 담아요.</p><div class="cards">${ls.slice(0, 4).map(u => {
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
  <div class="date">${f.year} ${f.long}<span class="sep">·</span><span class="no">제 ${noOf(d)}호</span></div>
  ${next ? `<a href="/d/${next}" rel="next" aria-label="다음 날">▶</a>` : '<span class="off">▶</span>'}
</nav>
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

// ---- 쓰기 (바뀐 파일만) ----
let changed = 0;
function write(f, text) { if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') === text) return; fs.writeFileSync(f, text); changed++; console.log('  바뀜', f); }

fs.mkdirSync('d', { recursive: true });
for (const d of days) write(`d/${d}.html`, dayPage(d));
write('d/index.html', archivePage());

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
