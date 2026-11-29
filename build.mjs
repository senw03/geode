// 빌드: node build.mjs [--share-base=URL] [--artifact-url=URL]
// dist/site     : 정식 웹 배포용(경로 라우팅, 코스별 링크 미리보기 메타, server/server.mjs 와 함께 사용)
// dist/artifact : Claude 아티팩트 호스팅용 단일 파일(해시 라우팅, 잇플 임시 링크 모드 고정)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || null;
const SITE_URL = (arg('share-base') || process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '') || null; // Render 는 RENDER_EXTERNAL_URL 을 빌드 때도 제공
const ARTIFACT_URL = arg('artifact-url') || process.env.ARTIFACT_URL || null;

const data = JSON.parse(readFileSync(join(root, 'data/courses.json'), 'utf8'));
validate(data);
// Leaflet(BSD-2-Clause)은 npm 으로 받은 파일을 그대로 페이지에 넣는다(외부 CDN 불필요)
const LEAFLET_DIR = join(root, 'node_modules/leaflet/dist');
const leafletCss = readFileSync(join(LEAFLET_DIR, 'leaflet.css'), 'utf8').replace(/url\(images\/[^)]+\)/g, 'none');
const leafletJs = readFileSync(join(LEAFLET_DIR, 'leaflet.js'), 'utf8');
const css = leafletCss + '\n' + readFileSync(join(root, 'src/styles.css'), 'utf8');
const js = readFileSync(join(root, 'src/map.js'), 'utf8') + '\n' + readFileSync(join(root, 'src/app.js'), 'utf8');
// 지도 타일: 기본 OpenStreetMap 표준 타일. 운영 트래픽이면 자체/상용 타일 서버로 바꾼다 (TILE_URL).
const TILE_URL = arg('tile-url') || process.env.TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
// 구글 지도(선택): Maps JavaScript API 키. 브라우저에 노출되는 공개 키이므로 반드시 배포 도메인 리퍼러로 제한할 것.
const GOOGLE_KEY = arg('google-maps-key') || process.env.GOOGLE_MAPS_API_KEY || null;
const GOOGLE_SCRIPT = arg('google-script') || process.env.GOOGLE_MAPS_SCRIPT_URL || null; // 테스트용 대체 주소
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
const SITE = '걷고 뭐 먹지?';

function page({ title, desc, url, cfg }) {
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
${url ? `<meta property="og:url" content="${esc(url)}"><link rel="canonical" href="${esc(url)}">` : ''}
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<meta name="theme-color" content="#ffffff">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body><main id="app"><noscript><p style="padding:20px">이 서비스는 자바스크립트가 필요해요.</p></noscript></main>
<script>window.__CFG__=${json(cfg)};window.__COURSES__=${json(data)};</script>
<script>/* Leaflet 1.9.4 — BSD-2-Clause, (c) Volodymyr Agafonkin, CloudMade */${leafletJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${js}</script>
</body></html>`;
}

function validate(d) {
  const slugs = new Set();
  for (const c of d.courses) {
    for (const k of ['slug', 'title', 'area', 'duration', 'tags', 'intro', 'meet', 'waypoints', 'end', 'dining', 'eatplQuery', 'review'])
      if (!(k in c)) throw new Error(`${c.slug || '?'}: '${k}' 누락`);
    if (!/^[a-z0-9-]+$/.test(c.slug)) throw new Error(`slug 형식 오류: ${c.slug}`);
    if (slugs.has(c.slug)) throw new Error(`slug 중복: ${c.slug}`);
    slugs.add(c.slug);
    if (c.waypoints.length < 2 || c.waypoints.length > 3) throw new Error(`${c.slug}: 경유지는 2~3개`);
    if (c.verifiedEatplUrl && !c.verifiedEatplUrl.startsWith('https://web.paybooc.ai/')) throw new Error(`${c.slug}: 잇플 URL 형식 오류`);
    if (!['unreviewed', 'verified'].includes(c.review.status)) throw new Error(`${c.slug}: 검수 상태 오류`);
  }
  for (const s of d.featured) if (!slugs.has(s)) throw new Error(`featured 에 없는 slug: ${s}`);
  const missing = d.areas.flatMap(a => d.durations.map(t => [a.id, t.id])).filter(([a, t]) => !d.courses.some(c => c.area === a && c.duration === t));
  if (missing.length) console.warn('⚠ 코스가 없는 조합:', missing.map(x => x.join('/')).join(', '));
}

// --- 정식 웹 배포용 ---
const out = join(root, 'dist/site');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'course'), { recursive: true });
const siteCfg = { router: 'path', shareBase: SITE_URL, eatpl: 'auto', events: 'beacon', tiles: TILE_URL, googleMapsKey: GOOGLE_KEY, googleScript: GOOGLE_SCRIPT };
const homeTitle = `${SITE} — 산책하고 먹을 곳까지 한 번에`, homeDesc = '만날 동네와 걷는 시간을 고르면, 산책 끝나고 먹을 곳까지 한 번에.';
// 서버가 CSP를 만들 때 쓰는 런타임 정보(비밀값 아님)
writeFileSync(join(out, 'runtime.json'), JSON.stringify({ tileOrigin: new URL(TILE_URL.replace(/\{[xyz]\}/g, '0')).origin, google: !!GOOGLE_KEY, googleScriptOrigin: GOOGLE_SCRIPT ? new URL(GOOGLE_SCRIPT).origin : null }));
writeFileSync(join(out, 'index.html'), page({ title: homeTitle, desc: homeDesc, url: SITE_URL ? SITE_URL + '/' : null, cfg: siteCfg }));
writeFileSync(join(out, '404.html'), page({ title: `코스를 찾을 수 없어요 | ${SITE}`, desc: homeDesc, url: null, cfg: siteCfg }));
for (const c of data.courses) {
  mkdirSync(join(out, 'course', c.slug), { recursive: true });
  writeFileSync(join(out, 'course', c.slug, 'index.html'),
    page({ title: `${c.title} | ${SITE}`, desc: c.intro, url: SITE_URL ? `${SITE_URL}/course/${c.slug}` : null, cfg: siteCfg }));
}

// --- 아티팩트 호스팅용 ---
const art = join(root, 'dist/artifact');
rmSync(art, { recursive: true, force: true });
mkdirSync(art, { recursive: true });
writeFileSync(join(art, 'index.html'), page({ title: SITE, desc: homeDesc, url: null,
  cfg: { router: 'hash', shareBase: ARTIFACT_URL, eatpl: 'link', events: 'local', tiles: null } })); // 아티팩트는 외부 이미지가 차단돼 개략 지도로 표시
console.log(`빌드 완료: 코스 ${data.courses.length}개 · 지도 ${GOOGLE_KEY ? '구글(실패 시 OSM)' : 'OpenStreetMap'} · site / artifact (share-base=${SITE_URL || '현재 주소'}, artifact-url=${ARTIFACT_URL || '현재 주소'})`);
