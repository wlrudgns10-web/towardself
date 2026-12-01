// 가장 최근 날짜의 공유 페이지(d/날짜.html)에 있는 미리보기 정보(og 태그)를
// 첫 화면(index.html)에 그대로 옮겨요. 1myeon.kr 주소만 공유해도 그날 카드가 뜨게 하려고요.
import fs from 'node:fs';

const days = fs.readdirSync('d').filter(f => /^\d{4}-\d{2}-\d{2}\.html$/.test(f)).sort();
if (!days.length) { console.log('공유 페이지 없음'); process.exit(0); }
const latest = days[days.length - 1];
const src = fs.readFileSync('d/' + latest, 'utf8');
let html = fs.readFileSync('index.html', 'utf8');
const before = html;

const get = prop => { const m = src.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`)); return m ? m[1] : null; };
const set = (prop, val) => {
  if (val == null) return;
  html = html.replace(new RegExp(`(<meta property="${prop}" content=")[^"]*(">)`), (_, a, b) => a + val + b);
};
const title = get('og:title');
set('og:title', title);
set('og:description', get('og:description'));
set('og:image', get('og:image'));
set('og:image:alt', title);

if (html === before) { console.log(latest, '이미 최신'); process.exit(0); }
fs.writeFileSync('index.html', html);
console.log(latest, '→ 첫 화면 미리보기 바꿈:', title);
