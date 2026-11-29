// 걷고 뭐 먹지? — 의존성 없는 Node 서버 (Node 18+)
//   PORT=8080 node server/server.mjs
// 정적 파일(dist/site) + /api/eatpl/* (연동 모듈 경유) + /api/events (측정 4종만)
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as eatpl from './eatpl.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist/site');
const data = JSON.parse(readFileSync(join(root, 'data/courses.json'), 'utf8'));
const bySlug = Object.fromEntries(data.courses.map(c => [c.slug, c]));
const EVENTS_FILE = process.env.EVENTS_FILE || join(root, 'var/events.ndjson');
const ALLOWED = {
  course_view: { source: ['direct', 'shared'] },
  shared_course_view: { source: ['shared'] },
  share_completed: { button: ['native_share', 'copy_link'] },
  eatpl_click: { button: ['area_search', 'verified_search', 'candidate_detail'] }
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function csp() {
  let rt = {};
  try { rt = JSON.parse(readFileSync(join(dist, 'runtime.json'), 'utf8')); } catch (e) {}
  const tile = rt.tileOrigin || 'https://tile.openstreetmap.org';
  const g = rt.google ? ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com', 'https://*.ggpht.com'] : [];
  const gs = rt.googleScriptOrigin ? [rt.googleScriptOrigin] : [];
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${[...g, ...gs].join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    `img-src 'self' data: blob: ${[tile, ...g, ...gs].join(' ')}`,
    `connect-src 'self' ${[...g, ...gs].join(' ')}`.trim(),
    ...(g.length ? ['worker-src blob:'] : [])
  ].join('; ');
}
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin', // 잇플로 이동할 때 우리 도메인(origin)만 전달
  get 'Content-Security-Policy'() { return csp(); }
};

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, ...SEC, ...extra });
  res.end(body);
}
const sendJson = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });
const file = p => readFileSync(p);

async function readBody(req, max = 2048) {
  let size = 0; const chunks = [];
  for await (const ch of req) { size += ch.length; if (size > max) throw new Error('too_large'); chunks.push(ch); }
  return Buffer.concat(chunks).toString('utf8');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const path = url.pathname;
  try {
    if (path === '/api/eatpl/status') return sendJson(res, 200, { mode: eatpl.config().enabled ? 'live' : 'link' });
    if (path === '/api/eatpl/search') {
      const c = bySlug[url.searchParams.get('course') || ''];
      if (!c) return sendJson(res, 400, { ok: false, reason: 'unknown_course' });
      return sendJson(res, 200, await eatpl.searchForCourse(c));
    }
    if (path === '/api/events') {
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false });
      const ev = JSON.parse(await readBody(req));
      const rule = ALLOWED[ev.event];
      if (!rule || !bySlug[ev.courseId]) return sendJson(res, 400, { ok: false });
      const rec = { day: new Date().toISOString().slice(0, 10), event: ev.event, courseId: ev.courseId };
      for (const [k, vals] of Object.entries(rule)) { if (!vals.includes(ev[k])) return sendJson(res, 400, { ok: false }); rec[k] = ev[k]; }
      // 이름·연락처·IP·위치·UA 는 저장하지 않는다.
      mkdirSync(dirname(EVENTS_FILE), { recursive: true });
      appendFileSync(EVENTS_FILE, JSON.stringify(rec) + '\n');
      return sendJson(res, 200, { ok: true });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method Not Allowed');

    if (path === '/' || path === '/index.html') return send(res, 200, file(join(dist, 'index.html')), TYPES['.html'], { 'Cache-Control': 'no-cache' });
    if (path === '/dev') return send(res, 200, file(join(dist, 'index.html')), TYPES['.html'], { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    const m = path.match(/^\/course\/([^/]+)\/?$/);
    if (m) {
      const slug = decodeURIComponent(m[1]);
      if (bySlug[slug]) return send(res, 200, file(join(dist, 'course', slug, 'index.html')), TYPES['.html'], { 'Cache-Control': 'no-cache' });
      return send(res, 404, file(join(dist, '404.html')), TYPES['.html']);
    }
    const p = normalize(join(dist, path));
    if (p.startsWith(dist) && existsSync(p) && statSync(p).isFile()) return send(res, 200, file(p), TYPES[extname(p)] || 'application/octet-stream');
    return send(res, 404, file(join(dist, '404.html')), TYPES['.html']);
  } catch (e) {
    return sendJson(res, 400, { ok: false });
  }
});

const PORT = Number(process.env.PORT) || 8080;
server.listen(PORT, () => console.log(`http://localhost:${PORT}  (잇플: ${eatpl.config().enabled ? '정식 연동 모드' : '임시 링크 모드'})`));
