{
/* 걷고 뭐 먹지? — 클라이언트 앱
   설정(window.__CFG__)은 빌드에서 주입된다.
   router: 'path'(/course/slug, ?from=share) | 'hash'(#course-slug, #shared-slug)
   shareBase: 공유 링크의 기준 주소(없으면 현재 주소)
   eatpl: 'link'(임시 링크 모드 고정) | 'auto'(서버 /api/eatpl/status로 판단)
   events: 'beacon'(서버 /api/events) | 'local'(브라우저 안에서만) */
const CFG = window.__CFG__ || { router: 'path', shareBase: null, eatpl: 'auto', events: 'beacon' };
const DATA = window.__COURSES__;
const SITE = '걷고 뭐 먹지?';
const EATPL_HOME = 'https://web.paybooc.ai/place/eatpl-home/search';
const EATPL_SOURCE = 'eat.pl 잇플 · BC카드 결제 데이터 기반';
const MINUTES = { short: 30, long: 60 };
const app = document.getElementById('app');
const bySlug = Object.fromEntries(DATA.courses.map(c => [c.slug, c]));
const areaOf = id => DATA.areas.find(a => a.id === id) || {};
const dur = id => DATA.durations.find(d => d.id === id) || {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };
const isDev = () => ss.get('geotgo_dev') === '1';
let eatplMode = CFG.eatpl === 'link' ? 'link' : 'unknown';

/* ---------- 측정: 4개 이벤트, 코스 ID·버튼 종류·유입 출처만 ---------- */
const EVENTS = ['course_view', 'share_completed', 'shared_course_view', 'eatpl_click'];
const memLog = [];
function track(event, courseId, extra) {
  if (!EVENTS.includes(event) || !bySlug[courseId]) return;
  const payload = { event, courseId, ...(extra || {}) };
  memLog.push({ ...payload, t: new Date().toISOString().slice(0, 19) });
  try { console.info('[geotgo]', JSON.stringify(payload)); } catch (e) {}
  if (CFG.events === 'beacon') {
    try {
      const body = JSON.stringify(payload);
      if (navigator.sendBeacon) navigator.sendBeacon('/api/events', new Blob([body], { type: 'application/json' }));
      else fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    } catch (e) {}
  }
  if (isDev()) renderDevLog();
}
window.__geotgoEvents = memLog;

/* ---------- 라우팅 ---------- */
function route() {
  if (CFG.router === 'hash') {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return { view: 'home' };
    if (h === 'dev') return { view: 'dev' };
    const m = h.match(/^(course|shared)-([a-z0-9-]+)$/);
    if (m) return { view: 'course', slug: m[2], shared: m[1] === 'shared' };
    return { view: 'notfound' };
  }
  const p = location.pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return { view: 'home' };
  if (p === '/dev') return { view: 'dev' };
  const m = p.match(/^\/course\/([^/]+)$/);
  if (m) return { view: 'course', slug: decodeURIComponent(m[1]), shared: new URLSearchParams(location.search).get('from') === 'share' };
  return { view: 'notfound' };
}
const coursePath = slug => CFG.router === 'hash' ? '#course-' + slug : '/course/' + slug;
const homePath = () => CFG.router === 'hash' ? '#' : '/';
function shareUrl(slug) {
  if (CFG.router === 'hash') return (CFG.shareBase || location.href.split('#')[0]) + '#shared-' + slug;
  return (CFG.shareBase || location.origin) + '/course/' + slug + '?from=share';
}
function go(href) {
  if (CFG.router === 'hash') { if (href === '#') { history.pushState(null, '', location.href.split('#')[0]); render(); window.scrollTo(0, 0); } else location.hash = href.replace(/^#/, ''); return; }
  history.pushState(null, '', href); render(); window.scrollTo(0, 0);
}
function canonicalize(slug) { // 공유 표식은 한 번 집계한 뒤 주소에서 떼어 새로고침 중복 집계를 막는다
  const href = coursePath(slug);
  if (CFG.router === 'hash') history.replaceState(null, '', location.href.split('#')[0] + href);
  else history.replaceState(null, '', href);
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-nav]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault(); go(a.getAttribute('href'));
});
window.addEventListener('popstate', () => { render(); });
if (CFG.router === 'hash') window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

/* ---------- 아이콘 ---------- */
const I = {
  logo: '<svg viewBox="0 0 28 28" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset=".55" stop-color="#e8467c"/><stop offset="1" stop-color="#ff9a5a"/></linearGradient></defs><path d="M14 2c1.6 5.2 4.8 8.4 10 10-5.2 1.6-8.4 4.8-10 10-1.6-5.2-4.8-8.4-10-10 5.2-1.6 8.4-4.8 10-10z" fill="url(#lg)"/><path d="M11 13.5l2.2 2.2 4-4.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></g></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></g></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" fill="currentColor" opacity=".9"/><circle cx="12" cy="10" r="2.6" fill="#fff"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="currentColor"/><path d="M12 7v5.5l3.5 2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  walk: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.5" r="1.8" fill="currentColor"/><path d="M10 21l2.5-6.5L15 17v4M9 12l2.5-4 3 1.5 2 3M11.5 8L9 13"/></g></svg>',
  leaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 6-14 15-14-1 9-6 15-14 15" fill="#34b36b"/><path d="M5 19l8-8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};

/* ---------- 공통 조각 ---------- */
const brand = () => `<a class="brand" href="${homePath()}" data-nav>${I.logo}<span>${SITE}</span></a>`;
const chips = c => `<ul class="chips" aria-label="분위기">${c.tags.map(t => `<li>${I.leaf}${esc(t)}</li>`).join('')}</ul>`;
const reviewBadge = c => isDev() ? (c.review.status === 'verified' ? '<span class="badge ok">검수 완료</span>' : '<span class="badge warn">미검수</span>') : '';
const durHint = c => `산책 ${dur(c.duration).hint} · 식사 시간 별도`;
const foot = () => `<footer class="foot wrap">식당 정보는 잇플(eat.pl)에서 확인해요. 지도는 대략적인 위치이고, 걷는 시간은 대략적인 구간이에요. 정확한 길·출구·거리는 지도 앱으로 확인해 주세요.</footer>`;
function setMeta(title, desc) {
  document.title = title;
  const d = document.querySelector('meta[name="description"]'); if (d && desc) d.setAttribute('content', desc);
}

/* ---------- 지도 (OpenStreetMap 타일, 실패 시 개략 지도) ---------- */
const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 기여자';
const ROADS = [
  { n: '세종대로', p: [[37.5755, 126.9769], [37.5690, 126.9773], [37.5657, 126.9772], [37.5600, 126.9752], [37.5555, 126.9735]] },
  { n: '종로', p: [[37.5705, 126.9770], [37.5703, 127.003]] },
  { n: '을지로', p: [[37.5662, 126.9790], [37.5662, 127.003]] },
  { n: '퇴계로', p: [[37.5585, 126.9790], [37.5608, 126.9900], [37.5612, 127.003]] },
  { n: '새문안로', p: [[37.5703, 126.9630], [37.5705, 126.9770]] }
];
const STREAM = [[37.5693, 126.9784], [37.5689, 126.9839], [37.5687, 126.9890], [37.5690, 126.9950], [37.5693, 127.003]];
function fallbackBase(api) { // 타일을 못 불러올 때만 그리는 개략 배경
  ROADS.forEach(r => api.line(r.p, { color: 'var(--road)', width: 10 }));
  api.line(STREAM, { color: 'var(--water)', width: 7 });
  ROADS.forEach(r => api.text(r.p[r.p.length > 2 ? 1 : 0], r.n, { size: 11 }));
  api.text(STREAM[2], '청계천', { size: 11, color: 'var(--blue)' });
}
const stopsOf = c => [c.meet, ...c.waypoints, c.end].map(s => ({ name: s.name, at: DATA.places[s.name] })).filter(s => s.at);
const hav = (a, b) => { const R = 6371000, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r; const h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const distTo = (c, pt) => Math.min(...stopsOf(c).map(s => hav(pt, s.at)));
const NEAR_M = 1500; // 이보다 멀면 '근처 코스 없음' 안내 (거리 숫자는 화면에 쓰지 않음)
function mountRouteMap(el, c) {
  const st = stopsOf(c); if (st.length < 2) { el.remove(); return; }
  const m = MapFactory(el, { bounds: DATA.region.bounds, center: st[0].at, zoom: 16, tiles: CFG.tiles, attribution: OSM_ATTR, base: fallbackBase, label: `${st.map(s => s.name).join(', ')} 순서의 동선 지도`,
    draw(api) { api.line(st.map(s => s.at), { color: 'var(--navy)', width: 5, dash: '2 10' }); st.forEach((s, i) => api.dot(s.at, i + 1, { color: i === st.length - 1 ? 'var(--pin)' : 'var(--navy)' })); } });
  m.fit(st.map(s => s.at), 40);
}
/* ---------- 검색 ---------- */
const norm = s => String(s || '').toLowerCase().replace(/[\s·・.,/()-]/g, '');
const GLOBAL = ['서울', '중구', '서울중구', '도심'];
const isOutside = q => { const n = norm(q); return !!n && (DATA.region.outside || []).some(o => n.includes(norm(o))) && !search(q).areas.length; };
function search(q) {
  const n = norm(q);
  if (!n || GLOBAL.some(g => norm(g) === n || n === norm('서울 중구'))) return { areas: DATA.areas.map(a => a.id), all: true };
  const hit = a => [a.label, ...a.keywords].some(k => { const kk = norm(k); return kk.includes(n) || (n.length >= 2 && n.includes(kk)); });
  const areas = DATA.areas.filter(hit).map(a => a.id);
  const byText = DATA.courses.filter(c => norm([c.title, ...c.tags, c.meet.name, ...c.waypoints.map(w => w.name), c.end.name].join('')).includes(n)).map(c => c.area);
  return { areas: [...new Set([...areas, ...byText])], all: false };
}
function suggestions(q) {
  const n = norm(q); if (!n) return [];
  const out = [];
  for (const a of DATA.areas) for (const k of [a.label, ...a.keywords]) if (norm(k).includes(n) && !out.some(o => o.k === k)) out.push({ k, area: a.label });
  return out.slice(0, 6);
}
function results(state) {
  const order = id => DATA.areas.findIndex(a => a.id === id);
  const t = c => Math.abs(MINUTES[c.duration] - state.mins);
  if (state.point) { // 지도에서 고른 위치: 가까운 동네 순, 같은 동네 안에서는 시간 가까운 순
    const areaD = {}; for (const c of DATA.courses) areaD[c.area] = Math.min(areaD[c.area] ?? 1e9, distTo(c, state.point));
    return DATA.courses.slice().sort((a, b) => areaD[a.area] - areaD[b.area] || t(a) - t(b) || distTo(a, state.point) - distTo(b, state.point));
  }
  const s = search(state.q);
  return DATA.courses.filter(c => s.areas.includes(c.area)).sort((a, b) => t(a) - t(b) || order(a.area) - order(b.area));
}
const clampMin = v => Math.min(180, Math.max(10, Math.round((Number(v) || 0) / 5) * 5 || 30));
const nearestDur = m => Math.abs(m - MINUTES.short) <= Math.abs(m - MINUTES.long) ? 'short' : 'long';

/* ---------- 홈 ---------- */
function loadState() { const d = { q: '', mins: 30, view: 'list', point: null, mapC: null, mapZ: 15 }; try { return { ...d, ...JSON.parse(ss.get('geotgo_home') || '{}') }; } catch (e) { return d; } }
let homeMapInst = null;
const saveState = st => ss.set('geotgo_home', JSON.stringify(st));
function itemHtml(c) {
  const a = areaOf(c.area), d = dur(c.duration);
  return `<li><a class="item" href="${coursePath(c.slug)}" data-nav>
    <div class="ihead"><h3>${esc(c.title)}</h3><span class="badge">${I.walk}${esc(d.label)} ${esc(d.hint.replace(' 안팎', ''))}</span></div>
    <p class="gray">${esc(c.tags[0])} · ${esc(a.district)} ${esc(a.label)}</p>
    <p class="clock">${I.clock}${esc(durHint(c))}</p>
    ${chips(c)}
    <p class="route"><span><b>출발</b> ${esc(c.meet.name)}</span><i></i><span><b>종점</b> ${esc(c.end.name)}</span></p>
    ${isDev() ? `<p class="gray">${reviewBadge(c)}</p>` : ''}</a></li>`;
}
function renderHome() {
  setMeta(SITE + ' — 산책하고 먹을 곳까지 한 번에', '만날 동네와 걷는 시간을 고르면, 산책 끝나고 먹을 곳까지 한 번에.');
  document.body.classList.remove('has-bar');
  const st = loadState();
  app.innerHTML = `<div class="wrap">
  <header class="top">${brand()}</header>
  <div class="intro"><div><span class="region">${I.pin}${esc(DATA.region.name)} 산책 코스</span><h1>오늘, 어디서 걷고 뭐 먹지?</h1><p>만날 동네와 걷는 시간을 고르면, 산책 끝나고 먹을 곳까지 한 번에.</p></div></div>
  <form id="pick" novalidate role="search">
    <div class="search">
      <div class="sbox">${I.search}
        <label class="sr" for="q">서울 안의 동네나 장소 검색</label>
        <input id="q" name="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="서울 동네·장소 검색" value="${esc(st.q)}" aria-controls="sug" aria-autocomplete="list">
        <button class="icon-btn clear" type="button" id="clearQ" aria-label="검색어 지우기" ${st.q ? '' : 'hidden'}>${I.x}</button>
        <span class="div" aria-hidden="true"></span>
        <button class="loc" type="button" id="mapToggle" aria-pressed="${st.view === 'map'}">${I.pin}지도</button>
      </div>
      <ul class="suggest" id="sug" role="listbox" hidden></ul>
    </div>
    <ul class="quick" aria-label="추천 동네">${DATA.areas.map(a => `<li><button class="pill" type="button" data-q="${esc(a.label)}" aria-pressed="${norm(st.q) === norm(a.label)}">${esc(a.label)}</button></li>`).join('')}</ul>
    <div class="time">
      <label class="t" for="mins">얼마나 걸을까요?</label>
      <p class="hint">식사 시간을 뺀 산책 시간을 적어 주세요.</p>
      <div class="stepper">
        <button class="icon-btn" type="button" id="minus" aria-label="5분 줄이기">−</button>
        <div class="num"><input id="mins" name="mins" type="number" inputmode="numeric" min="10" max="180" step="5" value="${st.mins}" aria-describedby="matchMsg"><span>분</span></div>
        <button class="icon-btn" type="button" id="plus" aria-label="5분 늘리기">+</button>
      </div>
      <ul class="quick" aria-label="자주 쓰는 시간">${[30, 45, 60, 90].map(m => `<li><button class="pill" type="button" data-m="${m}">${m}분</button></li>`).join('')}</ul>
      <p class="match" id="matchMsg" role="status" aria-live="polite"></p>
    </div>
    <button class="btn btn-primary go" id="goBtn" type="submit">이 조건으로 코스 보기</button>
  </form>
  <div class="rhead" id="rhead"><p id="count" role="status" aria-live="polite"></p>
    <div class="seg" role="tablist" aria-label="보기 방식"><button type="button" role="tab" id="tabList" aria-selected="${st.view !== 'map'}">목록</button><button type="button" role="tab" id="tabMap" aria-selected="${st.view === 'map'}">지도</button></div></div>
  <div id="mapWrap" class="mapcard" hidden><div class="mapbox"><div id="gmap" class="home-map"></div><span class="maphint" id="mapHint">지도를 눌러 근처 코스 찾기</span></div>
    <p class="cap">지도를 끌어 옮기고, 원하는 곳을 누르면 가까운 코스를 찾아줘요. 핀과 경로는 대략적인 위치예요.</p></div>
  <div id="picked"></div>
  <ul class="list" id="list"></ul>
  </div>${foot()}`;

  const $ = id => document.getElementById(id);
  const q = $('q'), mins = $('mins'), sug = $('sug');
  let sugIdx = -1;
  const update = () => {
    st.mins = clampMin(mins.value === '' ? st.mins : mins.value);
    const list = results(st), s = search(st.q);
    $('clearQ').hidden = !st.q;
    document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', String(norm(b.dataset.q) === norm(st.q))));
    document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.m) === st.mins)));
    const nd = dur(nearestDur(st.mins));
    $('matchMsg').textContent = `${st.mins}분에 가까운 ‘${nd.label}(${nd.hint})’ 코스를 먼저 보여드려요`;
    $('count').textContent = !list.length ? '검색 결과가 없어요' : st.point ? `${list.length}개의 코스 · 고른 위치 가까운 순` : `${list.length}개의 코스 · 시간 가까운 순`;
    $('goBtn').disabled = !list.length;
    $('mapToggle').setAttribute('aria-pressed', String(st.view === 'map'));
    $('tabList').setAttribute('aria-selected', String(st.view !== 'map'));
    $('tabMap').setAttribute('aria-selected', String(st.view === 'map'));
    $('mapWrap').hidden = st.view !== 'map';
    if (st.view === 'map') { if (!homeMapInst) mountHomeMap(); else homeMapInst.render(); }
    else if (homeMapInst) { homeMapInst.destroy(); homeMapInst = null; document.getElementById('gmap').innerHTML = ''; }
    const far = st.point && list.length && distTo(list[0], st.point) > NEAR_M;
    $('picked').innerHTML = st.point ? `<p class="picked"><span><b>●</b> ${far ? '고른 위치 근처엔 아직 코스가 없어요. 가까운 동네부터 보여드려요.' : '지도에서 고른 위치 근처 코스예요.'}</span><button type="button" id="clearPt">위치 지우기</button></p>` : '';
    if (st.point) $('clearPt').onclick = () => { st.point = null; update(); };
    $('list').className = 'list' + (st.view === 'map' ? ' maplist' : '');
    $('list').innerHTML = list.length ? list.map(itemHtml).join('')
      : `<li class="none"><p>${isOutside(st.q) ? `지금은 ${esc(DATA.region.name)} 코스만 있어요. ${esc(DATA.region.name)} 안의 동네로 찾아 주세요.` : `‘${esc(st.q)}’ 근처 코스는 아직 없어요. 이 동네들은 어때요?`}</p><ul class="quick" style="justify-content:center">${DATA.areas.map(a => `<li><button class="pill" type="button" data-q="${esc(a.label)}">${esc(a.label)}</button></li>`).join('')}</ul></li>`;
    saveState(st);
  };
  const showSug = () => {
    const list = document.activeElement === q ? suggestions(st.q) : [];
    sugIdx = -1;
    sug.hidden = !list.length;
    q.setAttribute('aria-expanded', String(!!list.length));
    sug.innerHTML = list.map((o, i) => `<li role="option" id="sug${i}"><button type="button" data-q="${esc(o.k)}" tabindex="-1"><span>${esc(o.k)}</span><small>${esc(o.area)} 코스</small></button></li>`).join('');
  };
  const setQ = v => { st.q = v; q.value = v; sug.hidden = true; if (v) st.point = null; update(); };
  q.addEventListener('input', () => { st.q = q.value; if (st.q) st.point = null; update(); showSug(); });
  function mountHomeMap() {
    const el = document.getElementById('gmap');
    homeMapInst = MapFactory(el, { bounds: DATA.region.bounds, center: st.mapC || [37.5655, 126.9850], zoom: st.mapZ || 15, minZoom: 11, tiles: CFG.tiles, attribution: OSM_ATTR, base: fallbackBase,
      label: '서울 지도. 원하는 곳을 누르면 근처 코스를 찾아요. 화살표 키로 이동, 엔터로 가운데 위치 선택.',
      onTap(pt) { st.point = pt; st.q = ''; q.value = ''; const h = document.getElementById('mapHint'); if (h) h.hidden = true; update(); },
      draw(api) {
        const list = results(st), top = list[0];
        const shown = new Set(list.map(c => c.slug));
        for (const c of DATA.courses) if (shown.has(c.slug) && c !== top) api.line(stopsOf(c).map(x => x.at), { color: 'var(--navy)', width: 3, opacity: .28 });
        if (top && (st.point || st.q)) api.line(stopsOf(top).map(x => x.at), { color: 'var(--navy)', width: 5, dash: '2 9' });
        const starts = {};
        for (const c of DATA.courses) { const k = c.meet.name; (starts[k] = starts[k] || { at: DATA.places[k], n: 0 }).n++; }
        for (const [name, v] of Object.entries(starts)) if (v.at) api.mark(v.at, `<button class="pin" type="button" data-tap="${v.at.join(',')}" aria-label="${esc(name)} 근처 코스 보기"><b>${esc(name)}<small>${v.n}</small></b><i></i></button>`);
        if (st.point) api.mark(st.point, `<span class="pin pick"><b>여기</b><i></i></span>`);
        if (homeMapInst) { st.mapC = homeMapInst.center; st.mapZ = api.z; saveState(st); }
      } });
    if (!st.mapC) { // 처음엔 코스들이 모인 곳을 가운데로, 핀이 겹치지 않는 배율(14)로
      const all = DATA.courses.flatMap(c => stopsOf(c).map(x => x.at)), la = all.map(p => p[0]), ln = all.map(p => p[1]);
      homeMapInst.fit(all, 20); if (homeMapInst.zoom < 14) homeMapInst.setZoom(14);
      homeMapInst.panTo((Math.min(...la) + Math.max(...la)) / 2, (Math.min(...ln) + Math.max(...ln)) / 2);
    }
  }
  q.addEventListener('focus', showSug);
  q.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 150));
  q.addEventListener('keydown', e => {
    const opts = [...sug.querySelectorAll('button')];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!opts.length) return; e.preventDefault();
      sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
      opts.forEach((b, i) => b.classList.toggle('on', i === sugIdx)); q.setAttribute('aria-activedescendant', 'sug' + sugIdx);
    } else if (e.key === 'Enter' && sugIdx >= 0 && opts[sugIdx]) { e.preventDefault(); setQ(opts[sugIdx].dataset.q); }
    else if (e.key === 'Escape') sug.hidden = true;
  });
  app.addEventListener('mousedown', e => { if (e.target.closest('#sug button')) e.preventDefault(); });
  app.onclick = e => {
    const qb = e.target.closest('[data-q]'); if (qb) { setQ(qb.dataset.q); return; }
    const mb = e.target.closest('[data-m]'); if (mb) { mins.value = mb.dataset.m; update(); return; }
    const tp = e.target.closest('[data-tap]'); if (tp) { st.point = tp.dataset.tap.split(',').map(Number); st.q = ''; q.value = ''; update(); }
  };
  $('clearQ').addEventListener('click', () => { setQ(''); q.focus(); });
  $('minus').addEventListener('click', () => { mins.value = clampMin(st.mins - 5); update(); });
  $('plus').addEventListener('click', () => { mins.value = clampMin(st.mins + 5); update(); });
  mins.addEventListener('input', update);
  mins.addEventListener('blur', () => { mins.value = st.mins; });
  const setView = v => { st.view = v; update(); if (v === 'map') document.getElementById('rhead').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  $('mapToggle').addEventListener('click', () => setView(st.view === 'map' ? 'list' : 'map'));
  $('tabList').addEventListener('click', () => setView('list'));
  $('tabMap').addEventListener('click', () => setView('map'));
  $('pick').addEventListener('submit', e => { e.preventDefault(); mins.value = clampMin(mins.value); update(); const c = results(st)[0]; if (c) go(coursePath(c.slug)); });
  homeMapInst = null;
  update();
}

/* ---------- 코스 상세 ---------- */
function eatplFallbackUrl(c) {
  if (c.verifiedEatplUrl && /^https:\/\/web\.paybooc\.ai\//.test(c.verifiedEatplUrl)) return { url: c.verifiedEatplUrl, label: '잇플에서 직접 검색', verified: true };
  const q = new URLSearchParams({ location: c.eatplQuery.location, keyword: c.eatplQuery.keyword });
  return { url: EATPL_HOME + '?' + q.toString(), label: '잇플에서 동네로 검색하기', verified: false };
}
/* ---------- 코스 사진 / 일러스트 ---------- */
// 사진은 직접 찍었거나 이용 허락이 확인된 것만 data/courses.json 의 photos 에 넣는다. 없으면 일러스트.
function photoSrc(src) {
  if (!src || typeof src !== 'string') return null;
  if (/^https:\/\//.test(src)) return src;
  if (/^\/?photos\/[\w.\-]+$/.test(src)) return CFG.router === 'hash' ? src.replace(/^\//, '') : '/' + src.replace(/^\//, '');
  return null;
}
function hero(c) {
  const ph = (c.photos || []).filter(p => photoSrc(p.src));
  if (ph.length) return `<div class="hero-photos" role="region" aria-label="코스 사진">${ph.map(p => `<figure><img src="${esc(photoSrc(p.src))}" alt="${esc(p.alt || c.title)}"${ph.length > 1 ? ' loading="lazy"' : ''}><figcaption>${esc([p.credit, p.license].filter(Boolean).join(' · '))}</figcaption></figure>`).join('')}</div>`;
  return `<figure class="hero-art">${coverArt(c.cover)}<figcaption>일러스트</figcaption></figure>`;
}
function coverArt(t) {
  const W = 640, H = 300;
  const sky = { stonewall: ['#ffd9b0', '#f6e9d8'], palace: ['#bfe0f5', '#eef6fb'], stream: ['#1d2b55', '#3d4f86'], alley: ['#ff9f7a', '#ffd6a8'], hanok: ['#d9ecd6', '#f4f8ef'] }[t] || ['#e8eefc', '#fff'];
  const g = `<defs><linearGradient id="sky-${t}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky-${t})"/>`;
  const roof = (x, y, w, c) => `<path d="M${x} ${y} Q${x + w * .5} ${y - w * .16} ${x + w} ${y} L${x + w * .9} ${y + 14} Q${x + w * .5} ${y + 2} ${x + w * .1} ${y + 14}Z" fill="${c}"/>`;
  const tree = (x, y, r, c = '#5c9a62') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x + r * .7}" cy="${y + r * .2}" r="${r * .75}" fill="${c}" opacity=".85"/><rect x="${x - 3}" y="${y + r * .6}" width="6" height="${r}" fill="#6b4f3a"/>`;
  let a = '';
  if (t === 'stonewall' || t === 'palace') {
    a += roof(150, 120, 300, '#4a4f5c') + `<rect x="180" y="132" width="240" height="40" fill="#b8573f"/>`;
    a += [0, 1, 2, 3, 4, 5, 6].map(i => `<rect x="${200 + i * 32}" y="134" width="8" height="38" fill="#7c2e22"/>`).join('');
    if (t === 'stonewall') {
      a += `<rect x="0" y="168" width="${W}" height="70" fill="#d8cdb8"/><path d="M-10 172 L650 172 L640 156 L0 156Z" fill="#555b66"/>` + Array.from({ length: 33 }, (_, i) => `<path d="M${i * 20} 156 q10 -6 20 0" fill="none" stroke="#6b7280" stroke-width="3"/>`).join('');
      for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) a += `<rect x="${i * 48 - (r % 2) * 24}" y="${186 + r * 17}" width="44" height="14" rx="5" fill="#c4b89f"/>`;
      a += tree(70, 120, 46, '#e0913c') + tree(560, 110, 52, '#d9792f') + `<path d="M0 300 L640 300 L640 250 Q320 236 0 250Z" fill="#efe4d2"/>`;
    } else {
      a += `<rect x="0" y="172" width="${W}" height="128" fill="#e9e2d2"/>` + tree(70, 130, 42) + tree(575, 125, 48) + `<rect x="270" y="210" width="100" height="90" fill="#d9cfbb"/>`;
    }
  } else if (t === 'stream') {
    a += [60, 150, 240, 330, 420, 510, 600].map(x => `<rect x="${x - 26}" y="${70 + (x % 90)}" width="52" height="${130 - (x % 90)}" fill="#2a3a6b"/>${[0, 1, 2].map(k => `<rect x="${x - 16}" y="${82 + (x % 90) + k * 22}" width="10" height="8" fill="#ffd77a" opacity=".8"/>`).join('')}`).join('');
    a += `<rect x="0" y="196" width="${W}" height="28" fill="#6b7280"/><rect x="0" y="224" width="${W}" height="76" fill="#244a86"/>`;
    a += [80, 200, 320, 440, 560].map(x => `<line x1="${x}" y1="196" x2="${x}" y2="168" stroke="#cfd6e4" stroke-width="3"/><circle cx="${x}" cy="166" r="6" fill="#ffe29a"/><path d="M${x - 10} 236 h20 M${x - 6} 250 h12 M${x - 3} 262 h6" stroke="#ffe29a" stroke-width="3" opacity=".55"/>`).join('');
    a += `<path d="M0 270 Q160 258 320 270 T640 268" stroke="#5f8fd0" stroke-width="3" fill="none" opacity=".6"/>`;
  } else if (t === 'alley') {
    const cols = ['#7a4e3a', '#4f5d6e', '#8a6a3c', '#5d4b6b', '#6e5640'];
    a += [0, 1, 2, 3, 4].map(i => `<rect x="${i * 128}" y="${90 + (i % 2) * 24}" width="124" height="${210 - (i % 2) * 24}" fill="${cols[i]}"/><rect x="${i * 128 + 16}" y="${110 + (i % 2) * 24}" width="92" height="22" rx="4" fill="#fff3d6"/><rect x="${i * 128 + 24}" y="${160 + (i % 2) * 24}" width="34" height="30" fill="#ffd27f" opacity=".85"/><rect x="${i * 128 + 68}" y="${160 + (i % 2) * 24}" width="34" height="30" fill="#ffd27f" opacity=".6"/>`).join('');
    a += `<path d="M0 70 Q320 120 640 70" stroke="#3b2f2a" stroke-width="2" fill="none"/>` + Array.from({ length: 15 }, (_, i) => { const x = 20 + i * 43, y = 70 + Math.sin(i / 14 * Math.PI) * 25; return `<circle cx="${x}" cy="${y + 6}" r="5" fill="#fff1a8"/>`; }).join('');
    a += `<path d="M0 300 L640 300 L640 262 L0 262Z" fill="#cbb9a2"/>`;
  } else {
    a += tree(560, 120, 56, '#78b26a') + tree(80, 150, 40, '#8cc07a');
    a += `<rect x="0" y="200" width="${W}" height="100" fill="#e7dfcf"/>` + roof(120, 132, 260, '#3f454f') + `<rect x="150" y="146" width="200" height="60" fill="#efe6d4"/>` + [0, 1, 2, 3].map(i => `<rect x="${166 + i * 46}" y="156" width="30" height="40" fill="#b98a5e"/><path d="M${166 + i * 46} 176h30M${181 + i * 46} 156v40" stroke="#8b6340" stroke-width="2"/>`).join('');
    a += roof(330, 160, 220, '#4b525d') + `<rect x="356" y="174" width="168" height="42" fill="#f3ebdc"/>` + `<rect x="0" y="236" width="${W}" height="14" fill="#cfc3ab"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="코스 분위기 일러스트" preserveAspectRatio="xMidYMid slice">${g}${a}</svg>`;
}
function renderCourse(r) {
  const c = bySlug[r.slug];
  if (!c) return renderNotFound();
  setMeta(`${c.title} | ${SITE}`, c.intro);
  document.body.classList.add('has-bar');
  const fb = eatplFallbackUrl(c), a = areaOf(c.area);
  const stops = [{ cls: 'start', k: '출발', name: c.meet.name }, ...c.waypoints.map(w => ({ cls: '', k: '경유', ...w })), { cls: 'end', k: '종점', ...c.end }]; // 각 지점에 photo 가 있으면 함께 표시
  const kakao = 'https://map.kakao.com/link/search/' + encodeURIComponent(c.meet.name);
  app.innerHTML = `<div class="wrap">
  <header class="top"><div style="display:flex;align-items:center;gap:2px"><a class="icon-btn" href="${homePath()}" data-nav aria-label="코스 검색으로">${I.back}</a>${brand()}</div>
    <button class="icon-btn" type="button" id="shareTop" aria-label="이 코스 공유하기">${I.share}</button></header>
  <article>
    ${hero(c)}
    <section class="sec">
      ${isDev() ? `<p class="gray">${reviewBadge(c)} 검수 메모: ${esc(c.review.note)} · 잇플: <b id="modeLabel">${eatplMode === 'live' ? '정식 연동 모드' : '임시 링크 모드'}</b></p>` : ''}
      <h1 class="c-title">${esc(c.title)}</h1>
      <p class="gray">${esc(a.district)} ${esc(a.label)} · ${esc(dur(c.duration).label)} 코스</p>
      <p class="clock">${I.clock}${esc(durHint(c))}</p>
      ${chips(c)}
    </section>
    <section class="sec" aria-labelledby="h-about"><h2 id="h-about">어떤 코스예요?</h2>
      <p class="about">${esc(c.about || c.intro)}</p></section>
    <section class="sec" aria-labelledby="h-meet"><h2 id="h-meet">여기서 만나요</h2>
      <div class="meet"><div><b>${esc(c.meet.name)}</b><span>${esc(c.meet.note)}</span></div>
      <a class="ext" href="${esc(kakao)}" target="_blank" rel="noopener">카카오맵${I.ext}<span class="sr">(새 창)</span></a></div></section>
    <section class="sec" aria-labelledby="h-walk"><h2 id="h-walk">이렇게 걸어요</h2>
      <div class="mapcard"><div id="rmap" class="route-map"></div><p class="cap">번호는 아래 순서와 같아요. 경로선은 순서를 이은 것이며 실제 걷는 길은 아니에요.</p></div>
      <ol class="tl">${stops.map((s, i) => `<li class="${s.cls}"><span class="n" aria-hidden="true">${i + 1}</span><span class="k">${s.k}</span><b>${esc(s.name)}</b>${s.note ? `<p>${esc(s.note)}</p>` : ''}${s.photo && photoSrc(s.photo.src) ? `<figure class="stop-photo"><img src="${esc(photoSrc(s.photo.src))}" alt="${esc(s.photo.alt || s.name)}" loading="lazy"><figcaption>${esc(s.photo.credit || '')}</figcaption></figure>` : ''}</li>`).join('')}</ol>
      <p class="note">순서는 안내용이에요. 실제 길과 이동 시간은 지도 앱으로 확인해 주세요.</p></section>
    <section class="sec" id="dine" aria-labelledby="h-dine"><h2 id="h-dine">산책 끝나고 뭐 먹을까요?</h2>
      <p class="dine-end">${I.pin}종점 · ${esc(c.end.name)}</p>
      <p class="gray" style="margin-top:2px">${esc(c.dining.label)}</p>
      <div id="eatplArea"><p class="status" id="eatplMsg">${eatplMode === 'live' ? '아래 버튼을 누르면 종점 주변 잇플 검색 결과를 불러와요.' : '잇플 검색 화면에서 종점 주변 식당을 직접 골라요.'}</p></div>
      <div class="others"><a href="${homePath()}" data-nav>다른 코스 고르기</a></div>
      <div id="copyArea"></div></section>
  </article></div>${foot()}
  <div class="bar"><div class="wrap" id="barInner"></div></div>
  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>`;
  renderBar(c, fb);
  mountRouteMap(document.getElementById('rmap'), c);
  document.getElementById('shareTop').addEventListener('click', () => share(c));
  const key = 'v_' + c.slug + (r.shared ? '_s' : '');
  if (!ss.get(key)) { ss.set(key, '1'); track('course_view', c.slug, { source: r.shared ? 'shared' : 'direct' }); if (r.shared) track('shared_course_view', c.slug, { source: 'shared' }); }
  if (r.shared) canonicalize(c.slug);
}
function eatplLink(url, label, kind, cls) {
  return `<a class="btn ${cls}" href="${esc(url)}" target="_blank" rel="noopener" data-eatpl="${kind}">${esc(label)}${I.ext}<span class="sr">(새 창)</span></a>`;
}
function renderBar(c, fb) {
  const bar = document.getElementById('barInner');
  const primary = eatplMode === 'live'
    ? `<button class="btn btn-primary" type="button" id="eatplBtn">${esc(c.dining.cta)}</button>`
    : eatplLink(fb.url, fb.label, fb.verified ? 'verified_search' : 'area_search', 'btn-primary');
  bar.innerHTML = primary + `<button class="btn btn-secondary" type="button" id="shareBtn">${I.share}<span>이 코스 공유하기</span></button>`;
  document.getElementById('shareBtn').addEventListener('click', () => share(c));
  const eb = document.getElementById('eatplBtn'); if (eb) eb.addEventListener('click', () => loadCandidates(c, fb));
  fitBar();
}
// 하단 고정 바가 본문을 가리지 않도록 실제 높이만큼 여백을 둔다(버튼 문구가 줄바꿈돼도 안전)
function fitBar() { const bar = document.querySelector('.bar'); document.body.style.paddingBottom = bar ? (bar.offsetHeight + 16) + 'px' : ''; }
window.addEventListener('resize', fitBar);
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-eatpl]'); if (!a) return;
  const r = route(); if (r.view === 'course' && bySlug[r.slug]) track('eatpl_click', r.slug, { button: a.dataset.eatpl });
});

/* ---------- 잇플 정식 연동(서버 경유) ---------- */
async function loadCandidates(c, fb) {
  const area = document.getElementById('eatplArea'), btn = document.getElementById('eatplBtn');
  area.innerHTML = '<p class="status" role="status">종점 주변 잇플 검색 결과를 불러오는 중…</p>';
  document.getElementById('dine').scrollIntoView({ behavior: 'smooth', block: 'start' });
  btn.disabled = true;
  let data = null;
  try {
    const res = await fetch('/api/eatpl/search?course=' + encodeURIComponent(c.slug), { headers: { Accept: 'application/json' } });
    data = await res.json();
  } catch (e) { data = { ok: false, reason: 'network' }; }
  btn.disabled = false;
  const list = data && data.ok && Array.isArray(data.results) ? data.results.filter(x => /^https:\/\/web\.paybooc\.ai\//.test(x.merUrl || '')).slice(0, 3) : [];
  if (!list.length) {
    area.innerHTML = `<p class="status" role="status">${data && data.ok ? '종점 주변 검색 결과가 없어요.' : '지금은 잇플 검색 결과를 불러오지 못했어요.'} 잇플에서 직접 찾아보세요.</p>` + eatplLink(fb.url, fb.label, fb.verified ? 'verified_search' : 'area_search', 'btn-secondary');
    return;
  }
  area.innerHTML = `<p class="status" role="status">종점 주변 검색 결과 ${list.length}곳 · 거리 미확인</p>
  <ul class="results">${list.map(x => `<li class="res"><div class="nm">${esc(x.name)}</div>
    ${x.category || x.address ? `<div class="row">${[x.category, x.address].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
    ${x.hours ? `<div class="row">추정 영업시간 ${esc(x.hours)} (결제 시간 기반, 공식 영업시간 아님)</div>` : ''}
    <div class="row rank">${x.regionalRank != null ? '지역 매출 상위 ' + esc(x.regionalRank) + '%' : '지역 매출 순위 미확인'} · 카카오 평점 미확인</div>
    <a class="detail" href="${esc(x.merUrl)}" target="_blank" rel="noopener" data-eatpl="candidate_detail">eat.pl 상세 ›</a></li>`).join('')}</ul>
  <p class="src">출처: ${EATPL_SOURCE}. 실시간 영업 여부는 잇플 상세에서 확인하세요.</p>`;
}

/* ---------- 공유 ---------- */
let toastT;
function toast(t) { const el = document.getElementById('toast'); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600); }
async function share(c) {
  const url = shareUrl(c.slug), title = `${c.title} | ${SITE}`;
  if (navigator.share && (!navigator.canShare || navigator.canShare({ url }))) {
    try { await navigator.share({ title, text: c.intro, url }); track('share_completed', c.slug, { button: 'native_share' }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; /* 사용자가 닫음: 집계 안 함 */ }
  }
  await copyLink(c, url);
}
async function copyLink(c, url) {
  let ok = false;
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(url); ok = true; } } catch (e) {}
  if (!ok) {
    try { const ta = document.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-100px;opacity:0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e) {}
  }
  const area = document.getElementById('copyArea');
  if (ok) { toast('코스 링크를 복사했어요. 원하는 곳에 붙여 넣어 보내세요.'); track('share_completed', c.slug, { button: 'copy_link' }); area.innerHTML = ''; return; }
  area.innerHTML = `<div class="copybox"><label for="copyInput">자동 복사가 안 되는 환경이에요. 아래 링크를 길게 눌러 복사해 주세요.</label><input id="copyInput" readonly value="${esc(url)}"></div>`;
  const inp = document.getElementById('copyInput'); inp.focus(); inp.select();
}

/* ---------- 없는 주소 ---------- */
function renderNotFound() {
  setMeta('코스를 찾을 수 없어요 | ' + SITE);
  document.body.classList.remove('has-bar');
  app.innerHTML = `<div class="wrap"><header class="top">${brand()}</header><div class="empty"><h1>코스를 찾을 수 없어요</h1><p>주소가 바뀌었거나 없는 코스예요.</p>
  <a class="btn btn-primary" href="${homePath()}" data-nav>홈으로 가서 코스 고르기</a></div></div>`;
}

/* ---------- 개발 미리보기 ---------- */
function renderDev() {
  ss.set('geotgo_dev', '1');
  setMeta('개발 미리보기 | ' + SITE);
  document.body.classList.remove('has-bar');
  const combos = DATA.areas.flatMap(a => DATA.durations.map(d => ({ a, d, c: DATA.courses.find(c => c.area === a.id && c.duration === d.id) })));
  app.innerHTML = `<div class="wrap dev"><header class="top">${brand()}</header><h1>개발 미리보기</h1>
  <p>이 탭에서는 코스 화면에 검수 상태가 표시돼요. 잇플 모드: <b>${eatplMode === 'live' ? '정식 연동 모드' : '임시 링크 모드 (정식 연동 아님)'}</b></p>
  <table><thead><tr><th>조합</th><th>코스</th><th>검수</th></tr></thead><tbody>
  ${combos.map(x => `<tr><td>${esc(x.a.label)} · ${esc(x.d.label)}</td><td>${x.c ? `<a href="${coursePath(x.c.slug)}" data-nav>${esc(x.c.title)}</a><br><small>${esc(x.c.review.note)}</small>` : '<b>코스 없음</b>'}</td><td>${x.c ? (x.c.review.status === 'verified' ? '<span class="badge ok">완료</span>' : '<span class="badge warn">미검수</span>') : '-'}</td></tr>`).join('')}
  </tbody></table><p class="note">${esc(DATA.placesNote || '')}</p><h2 style="margin-top:24px">이 탭의 이벤트 기록</h2><pre id="devLog"></pre></div>`;
  renderDevLog();
}
function renderDevLog() { const el = document.getElementById('devLog'); if (el) el.textContent = memLog.length ? memLog.map(x => JSON.stringify(x)).join('\n') : '(아직 없음)'; }

/* ---------- 시작 ---------- */
function render() {
  if (homeMapInst) { homeMapInst.destroy(); homeMapInst = null; }
  app.onclick = null; app.onkeydown = null; document.body.style.paddingBottom = '';
  const r = route();
  if (r.view === 'home') renderHome();
  else if (r.view === 'course') renderCourse(r);
  else if (r.view === 'dev') renderDev();
  else renderNotFound();
}
render();
if (CFG.eatpl !== 'link') {
  fetch('/api/eatpl/status').then(r => r.json()).then(s => {
    const next = s && s.mode === 'live' ? 'live' : 'link';
    if (next !== eatplMode) { eatplMode = next; const r = route(); if (r.view === 'course' && bySlug[r.slug]) { renderBar(bySlug[r.slug], eatplFallbackUrl(bySlug[r.slug])); const m = document.getElementById('eatplMsg'); if (m && next === 'live') m.textContent = '아래 버튼을 누르면 종점 주변 잇플 검색 결과를 불러와요.'; const ml = document.getElementById('modeLabel'); if (ml) ml.textContent = next === 'live' ? '정식 연동 모드' : '임시 링크 모드'; } }
  }).catch(() => { eatplMode = 'link'; });
}
}
