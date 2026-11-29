// 잇플(eat.pl) 연동 모듈 — 스킬 호출과 응답 변환만 담당한다.
// 근거 문서: NomaDamas/k-skill bccard-eatpl-search/instruction.md
//   GET {KSKILL_PROXY_BASE_URL}/v1/bccard-eatpl/search?location=...&merTpbuzNm=...
//   응답 행의 merUrl 이 https://web.paybooc.ai/ 로 시작하지 않으면 버린다. URL 은 만들어내지 않는다.
// 비밀값(기관코드·중계 토큰)은 프록시/서버 쪽에만 있고 이 모듈·클라이언트로 내려오지 않는다.
//
// 환경 변수 (값은 저장소에 두지 않는다)
//   EATPL_ENABLED=true            연동 허용 범위·권한이 확인된 뒤에만 켠다 (기본: 꺼짐 → 임시 링크 모드)
//   KSKILL_PROXY_BASE_URL=...     스킬 프록시 주소 (기본값 없음: 운영팀이 승인한 주소만 지정)
//   EATPL_TIMEOUT_MS=8000         호출 제한 시간
//   EATPL_CACHE_SEC=300           같은 검색어 짧은 캐시(대량 사전 수집 아님, 요청 시에만 호출)

const DETAIL_PREFIX = 'https://web.paybooc.ai/';
export const SOURCE_LABEL = 'eat.pl 잇플 · BC카드 결제 데이터 기반';

export function config(env = process.env) {
  const enabled = env.EATPL_ENABLED === 'true' && !!env.KSKILL_PROXY_BASE_URL;
  return {
    enabled,
    base: (env.KSKILL_PROXY_BASE_URL || '').replace(/\/$/, ''),
    timeoutMs: Number(env.EATPL_TIMEOUT_MS) || 8000,
    cacheSec: Number(env.EATPL_CACHE_SEC ?? 300)
  };
}

const cache = new Map();

// 응답 스키마 전체가 문서에 없어 배열 위치를 방어적으로 찾는다.
function rowsOf(body) {
  if (Array.isArray(body)) return body;
  for (const k of ['results', 'items', 'data', 'list', 'merchants', 'rows']) {
    const v = body && body[k];
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') { const inner = rowsOf(v); if (inner.length) return inner; }
  }
  return [];
}
const num = v => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const hhmm = v => (/^\d{4}$/.test(String(v || '')) ? `${String(v).slice(0, 2)}:${String(v).slice(2)}` : null);

export function transform(body, limit = 3) {
  return rowsOf(body)
    .map(r => ({
      name: String(r.merNm ?? r.merchant_name ?? '').trim(),
      merUrl: String(r.merUrl ?? '').trim(),
      category: r.merTpbuzNm ? String(r.merTpbuzNm) : null,
      address: r.address ? String(r.address) : null,
      regionalRank: num(r.ccgSaleRnk),
      nationalRank: num(r.allSaleRnk),
      hours: hhmm(r.srtTime) && hhmm(r.endTime) ? `${hhmm(r.srtTime)}~${hhmm(r.endTime)}` : null
    }))
    .filter(r => r.name && r.merUrl.startsWith(DETAIL_PREFIX))
    // 지역 매출 순위는 낮을수록 상위. 순위가 없는 행은 뒤로.
    .sort((a, b) => (a.regionalRank ?? 1e9) - (b.regionalRank ?? 1e9))
    .slice(0, limit);
}

// 산책 '종점' 기준 검색어로 호출한다. course.eatplQuery 는 코스 데이터에서만 온다(클라이언트 입력 아님).
export async function searchForCourse(course, env = process.env, fetchImpl = fetch) {
  const cfg = config(env);
  if (!cfg.enabled) return { ok: false, reason: 'not_configured' };
  const q = course.eatplQuery || {};
  const params = new URLSearchParams();
  if (q.location) params.set('location', q.location);
  if (q.keyword) params.set('merTpbuzNm', q.keyword);
  if (![...params.keys()].length) return { ok: false, reason: 'no_query' };
  const key = params.toString();
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
  try {
    const res = await fetchImpl(`${cfg.base}/v1/bccard-eatpl/search?${key}`, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return { ok: false, reason: `upstream_${res.status}` };
    const results = transform(await res.json());
    const value = { ok: true, basis: 'end_point_area_search', results, source: SOURCE_LABEL, distanceVerified: false };
    if (cfg.cacheSec > 0) cache.set(key, { exp: Date.now() + cfg.cacheSec * 1000, value });
    return value; // 빈 결과도 ok:true, results:[] — 문서 지침대로 맹목적 재시도는 하지 않는다
  } catch (e) {
    return { ok: false, reason: e.name === 'AbortError' ? 'timeout' : 'network' };
  } finally { clearTimeout(timer); }
}
