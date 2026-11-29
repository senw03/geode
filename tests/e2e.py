"""수락 테스트: python3 tests/e2e.py
서버를 링크 모드(8081), 정식 연동 모드+가짜 프록시(8082 ok / 8083 fail / 8084 empty)로 띄워 확인한다.
아티팩트 빌드는 해시 라우팅으로 8090 정적 서버에서 확인한다."""
import json, os, subprocess, sys, time, urllib.request, urllib.parse, http.server, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = json.load(open(os.path.join(ROOT, "data/courses.json"), encoding="utf-8"))
COURSES = DATA["courses"]
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail and not cond else ""))

from PIL import Image, ImageDraw
import io
class Tiles(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        im = Image.new("RGB", (256, 256), (232, 238, 228)); d = ImageDraw.Draw(im); d.rectangle([0, 0, 255, 255], outline=(200, 205, 200)); d.text((8, 8), self.path, fill=(120, 120, 120))
        b = io.BytesIO(); im.save(b, "PNG"); self.send_response(200); self.send_header("Content-Type", "image/png"); self.end_headers(); self.wfile.write(b.getvalue())
    def log_message(self, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8091), Tiles).serve_forever, daemon=True).start()
TILE = "http://127.0.0.1:8091/{z}/{x}/{y}.png"
subprocess.run(["node", "build.mjs", f"--tile-url={TILE}"], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
os.environ["TILE_URL"] = TILE
procs = []
def spawn(env, args):
    p = subprocess.Popen(args, cwd=ROOT, env={**os.environ, **env}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    procs.append(p); return p
evfile = os.path.join(ROOT, "var/test-events.ndjson")
if os.path.exists(evfile): os.remove(evfile)
spawn({"PORT": "9099", "MODE": "ok"}, ["node", "tests/mock-upstream.mjs"])
spawn({"PORT": "9098", "MODE": "fail"}, ["node", "tests/mock-upstream.mjs"])
spawn({"PORT": "9097", "MODE": "empty"}, ["node", "tests/mock-upstream.mjs"])
spawn({"PORT": "8081", "EVENTS_FILE": evfile}, ["node", "server/server.mjs"])
for port, up in [(8082, 9099), (8083, 9098), (8084, 9097)]:
    spawn({"PORT": str(port), "EATPL_ENABLED": "true", "KSKILL_PROXY_BASE_URL": f"http://127.0.0.1:{up}", "EATPL_CACHE_SEC": "0", "EVENTS_FILE": evfile + ".live"}, ["node", "server/server.mjs"])
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, "dist/artifact"))
handler.log_message = lambda *a: None
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8090), handler).serve_forever, daemon=True).start()
time.sleep(1.2)

def status(url):
    try: return urllib.request.urlopen(url).status
    except urllib.error.HTTPError as e: return e.code

B = "http://127.0.0.1:8081"
first = COURSES[0]
bySlugTitle = {c["slug"]: c["title"] for c in COURSES}
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        def ctx(**kw):
            c = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True, locale="ko-KR", **kw)
            c.route("https://web.paybooc.ai/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>eatpl stub</title>stub"))
            c.route("https://fonts.**", lambda r: r.abort())
            return c
        def no_hscroll(page): return page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")

        # 1. 홈 → 시청·정동/짧게 → 코스
        c1 = ctx(); p = c1.new_page(); p.goto(B + "/")
        check("홈 헤드라인", p.locator("h1").inner_text().replace("\n", " ") == "오늘, 어디서 걷고 뭐 먹지?")
        check("홈 부제", "산책 끝나고 먹을 곳까지 한 번에" in p.inner_text(".intro p"))
        check("검색창이 있다", p.locator("#q").count() == 1)
        check("시간 직접 입력칸", p.locator("#mins").get_attribute("type") == "number")
        p.fill("#q", "정동"); time.sleep(0.1)
        check("검색 자동완성", p.locator("#sug button").count() >= 1 and not p.locator("#sug").is_hidden())
        p.locator("#sug button").first.click(); p.fill("#mins", "30")
        check("정동 검색 시 시청·정동 코스만", all("시청·정동" in t for t in p.locator(".item .gray").all_inner_texts()))
        p.click("#goBtn"); p.wait_for_url("**/course/jeongdong-short")
        check("시청·정동/짧게 → jeongdong-short", p.locator("h1").inner_text().startswith("정동 돌담길 걷고, 시청에서 저녁"))
        check("코스 문서 제목", p.title() == "정동 돌담길 걷고, 시청에서 저녁 | 걷고 뭐 먹지?", p.title())
        body = p.inner_text("main")
        for s in ["여기서 만나요", "이렇게 걸어요", "산책 끝나고 뭐 먹을까요?", "시청역 근처에서 저녁 고르기", "다른 코스 고르기", "돌담길", "퇴근 후 산책"]:
            check(f"상세에 '{s}'", s in body)
        tl = p.locator(".tl li b").all_inner_texts()
        check("타임라인 순서", tl == ["시청역", "덕수궁 돌담길", "정동길", "시청역 인근"], str(tl))
        check("코스 화면 가로 스크롤 없음(360px)", no_hscroll(p))
        check("공유 버튼 문구", p.inner_text("#shareBtn") == "이 코스 공유하기")
        check("카톡 공유 문구 없음", "카톡" not in p.content())
        # 하단 고정 바가 본문을 가리지 않음
        p.evaluate("window.scrollTo(0, document.body.scrollHeight)"); time.sleep(0.2)
        covered = p.evaluate("""(() => { const bar = document.querySelector('.bar').getBoundingClientRect().top;
          const els = [...document.querySelectorAll('main .foot, main .others a')]; return els.every(e => e.getBoundingClientRect().bottom <= bar + 0.5); })()""")
        check("하단 고정 바가 마지막 본문을 가리지 않음", covered)

        # 2. 링크 모드 잇플 버튼: 클릭 전 이동 없음, 새 창으로만, 돌아와도 코스 유지
        a = p.locator(".bar a[data-eatpl]")
        href = a.get_attribute("href")
        check("링크 모드 버튼 문구", a.inner_text().startswith("잇플에서 동네로 검색하기"), a.inner_text())
        check("잇플 링크가 web.paybooc.ai 검색", href.startswith("https://web.paybooc.ai/place/eatpl-home/search?"), href)
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
        check("검색어는 종점 기준 코스 데이터", qs.get("location") == [first["eatplQuery"]["location"]] and qs.get("keyword") == [first["eatplQuery"]["keyword"]], str(qs))
        check("공통 예시 URL(회식) 아님", qs.get("keyword") != ["회식"])
        check("자동 이동 없음", p.url.startswith(B))
        with c1.expect_page() as pop: a.click()
        newp = pop.value; newp.wait_for_load_state()
        check("잇플은 새 창에서 열림", newp.url.startswith("https://web.paybooc.ai/"), newp.url)
        check("원래 탭은 코스 유지", p.url.endswith("/course/jeongdong-short") and "정동 돌담길" in p.inner_text("h1"))
        newp.close()
        check("페이지에 가짜 식당 없음(링크 모드)", p.locator(".res").count() == 0)
        p.go_back() if False else None

        # 3. 공유: Web Share 미지원 → 복사
        c2 = ctx(permissions=["clipboard-read", "clipboard-write"]); q = c2.new_page(); q.goto(B + "/course/jeongdong-short")
        check("이 환경은 Web Share 미지원", q.evaluate("typeof navigator.share") == "undefined")
        q.click("#shareBtn"); time.sleep(0.3)
        clip = q.evaluate("navigator.clipboard.readText()")
        check("링크 복사 작동", clip == B + "/course/jeongdong-short?from=share", clip)
        check("복사 안내 토스트", "복사" in q.inner_text("#toast"))
        # 3b. 클립보드 API 거부 환경 → execCommand 또는 수동 복사 상자
        c3 = ctx(); r = c3.new_page()
        r.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('denied'))}}); document.execCommand=()=>false;")
        r.goto(B + "/course/jeongdong-short"); r.click("#shareBtn"); time.sleep(0.2)
        check("복사 불가 환경에선 링크 직접 복사 상자", r.locator("#copyInput").input_value() == B + "/course/jeongdong-short?from=share")
        # 3c. 기본 공유: 완료 시에만 share_completed
        c4 = ctx(); s = c4.new_page()
        s.add_init_script("window.__mode='abort'; navigator.share = (d) => window.__mode==='abort' ? Promise.reject(new DOMException('x','AbortError')) : Promise.resolve(); navigator.canShare=()=>true;")
        s.goto(B + "/course/jeongdong-short"); s.click("#shareBtn"); time.sleep(0.2)
        ev = s.evaluate("window.__geotgoEvents.map(e=>e.event)")
        check("공유창 닫으면 share_completed 없음", "share_completed" not in ev, str(ev))
        s.evaluate("window.__mode='ok'"); s.click("#shareBtn"); time.sleep(0.2)
        ev = s.evaluate("window.__geotgoEvents")
        check("공유 완료 시 share_completed(native_share)", any(e["event"] == "share_completed" and e["button"] == "native_share" for e in ev), str(ev))

        # 4. 다른 브라우저(새 프로필)에서 공유 링크 열기
        c5 = ctx(); t = c5.new_page(); t.goto(clip)
        check("공유 링크로 같은 코스", t.locator("h1").inner_text().startswith(first["title"]))
        ev = t.evaluate("window.__geotgoEvents")
        check("shared_course_view 기록", any(e["event"] == "shared_course_view" for e in ev), str(ev))
        check("course_view 출처 shared", any(e["event"] == "course_view" and e.get("source") == "shared" for e in ev))
        check("집계 후 주소 정리(?from 제거)", t.url == B + "/course/jeongdong-short", t.url)
        t.reload(); time.sleep(0.3)
        check("새로고침해도 같은 코스", t.locator("h1").inner_text().startswith(first["title"]))
        allkeys = set(k for e in ev for k in e)
        check("이벤트 필드 최소화", allkeys <= {"event", "courseId", "source", "button", "t"}, str(allkeys))
        t.click(".bar a[data-eatpl]") ; time.sleep(0.5)
        # 서버 저장 내용 확인
        time.sleep(0.5)
        saved = [json.loads(l) for l in open(evfile, encoding="utf-8")] if os.path.exists(evfile) else []
        names = {e["event"] for e in saved}
        check("서버에 4종 이벤트 저장", {"course_view", "shared_course_view", "share_completed", "eatpl_click"} <= names, str(names))
        check("서버 저장 필드에 개인정보 없음", all(set(e) <= {"day", "event", "courseId", "source", "button"} for e in saved))
        bad = urllib.request.Request(B + "/api/events", data=json.dumps({"event": "course_view", "courseId": "x", "name": "홍길동"}).encode(), method="POST", headers={"Content-Type": "application/json"})
        try: urllib.request.urlopen(bad); rejected = False
        except urllib.error.HTTPError as e: rejected = e.code == 400
        check("허용 외 이벤트 거부", rejected)

        # 5. 없는 코스 주소
        check("없는 코스 HTTP 404", status(B + "/course/nope") == 404)
        u = c5.new_page(); u.goto(B + "/course/nope")
        check("없는 코스 화면 문구", "코스를 찾을 수 없어요" in u.inner_text("main"))
        u.click("text=홈으로 가서 코스 고르기"); u.wait_for_url(B + "/")
        check("홈 버튼으로 홈 이동", "오늘, 어디서" in u.inner_text("h1"))
        u.goto(B + "/whatever/path")
        check("임의 경로도 홈 버튼", u.locator("text=홈으로 가서 코스 고르기").count() == 1 and no_hscroll(u))
        check("홈 가로 스크롤 없음(360px)", no_hscroll(u))

        # 6. 정식 연동 모드(가짜 프록시) — 화면 경로 검증용
        for port, label in [(8082, "ok"), (8083, "fail"), (8084, "empty")]:
            lc = ctx(); v = lc.new_page(); v.goto(f"http://127.0.0.1:{port}/course/jeongdong-short")
            v.wait_for_selector("#eatplBtn")
            check(f"[{label}] 연동 모드 버튼 문구", v.inner_text("#eatplBtn") == first["dining"]["cta"])
            check(f"[{label}] 버튼 누르기 전엔 호출·결과 없음", v.locator(".res").count() == 0)
            v.click("#eatplBtn"); v.wait_for_selector("#eatplArea .status[role=status]:not(:has-text('불러오는 중'))", timeout=5000)
            if label == "ok":
                names = v.locator(".res .nm").all_inner_texts()
                links = [x.get_attribute("href") for x in v.locator(".res a.detail").all()]
                check("[ok] 후보 최대 3개", len(names) == 3, str(names))
                check("[ok] 지역 매출 순 정렬·불량 링크 제외", names[0] == "테스트식당A" and "링크불량식당" not in names, str(names))
                check("[ok] 상세 링크는 응답의 merUrl", all(l.startswith("https://web.paybooc.ai/test/") for l in links), str(links))
                check("[ok] 응답 텍스트는 이스케이프", v.locator(".res img").count() == 0)
                check("[ok] 출처 표기", "eat.pl 잇플 · BC카드 결제 데이터 기반" in v.inner_text("#eatplArea"))
                check("[ok] 거리 단정 없음", "도보" not in v.inner_text("#eatplArea") and "거리 미확인" in v.inner_text("#eatplArea"))
                with lc.expect_page() as pop: v.locator(".res a.detail").first.click()
                pop.value.wait_for_load_state()
                check("[ok] 상세 링크 새 창, 코스 유지", pop.value.url == links[0] and v.url.endswith("/course/jeongdong-short"))
            else:
                check(f"[{label}] 가짜 식당 없음", v.locator(".res").count() == 0)
                fb = v.locator("#eatplArea a[data-eatpl]")
                check(f"[{label}] 대체 링크 제공", fb.count() == 1 and fb.get_attribute("href").startswith("https://web.paybooc.ai/place/eatpl-home/search?"))
                check(f"[{label}] 코스 화면 유지", "이렇게 걸어요" in v.inner_text("main"))
            lc.close()

        # 7. 아티팩트 빌드(해시 라우팅)
        A = "http://127.0.0.1:8090/index.html"
        ac = ctx(permissions=["clipboard-read", "clipboard-write"]); w = ac.new_page(); w.goto(A)
        w.fill("#q", "시청"); w.fill("#mins", "30"); w.click("#goBtn"); time.sleep(0.3)
        check("[아티팩트] 홈→코스 해시 이동", w.url.endswith("#course-jeongdong-short") and w.locator("h1").inner_text().startswith(first["title"]))
        w.click("#shareBtn"); time.sleep(0.3); clipA = w.evaluate("navigator.clipboard.readText()")
        check("[아티팩트] 공유 링크 #shared-", clipA.endswith("#shared-jeongdong-short"), clipA)
        w2 = ctx().new_page(); w2.goto(clipA if clipA.startswith("http") else A + "#shared-jeongdong-short"); time.sleep(0.3)
        check("[아티팩트] 공유 링크로 같은 코스", w2.locator("h1").inner_text().startswith(first["title"]))
        check("[아티팩트] 집계 후 #course- 로 정리", w2.url.endswith("#course-jeongdong-short"), w2.url)
        w2.goto(A + "#course-nope"); time.sleep(0.2)
        check("[아티팩트] 없는 코스 홈 버튼", w2.locator("text=홈으로 가서 코스 고르기").count() == 1)
        w2.goto(A + "#dev"); time.sleep(0.2)
        check("[아티팩트] 개발 미리보기 미검수 표시", w2.locator(".badge").count() >= 1 and "임시 링크 모드" in w2.inner_text("main"))
        w2.goto(A + "#course-jeongdong-short"); time.sleep(0.2)
        check("[아티팩트] 개발 탭에서 상세 미검수 배지", "미검수" in w2.inner_text("article"))

        # 8. 모든 코스 직접 열기 + 가로 스크롤
        for co in COURSES:
            z = c5.new_page(); z.goto(B + "/course/" + co["slug"])
            check(f"[{co['slug']}] 직접 열기", z.locator("h1").inner_text().startswith(co["title"]) and no_hscroll(z))
            html = urllib.request.urlopen(B + "/course/" + co["slug"]).read().decode()
            check(f"[{co['slug']}] 링크 미리보기 제목", f'<meta property="og:title" content="{co["title"]} | 걷고 뭐 먹지?">' in html)
            z.close()
        # 9. 모든 지역×시간 조합 결과 있음 (검색 + 시간 입력)
        h = c5.new_page()
        for ar in DATA["areas"]:
            for du, m in [("short", "30"), ("long", "60")]:
                h.goto(B + "/"); h.fill("#q", ar["label"]); h.fill("#mins", m); h.click("#goBtn"); time.sleep(0.25)
                exp = next(c["slug"] for c in COURSES if c["area"] == ar["id"] and c["duration"] == du)
                check(f"조합 {ar['label']}/{m}분 → {exp}", h.url.endswith("/course/" + exp), h.url)
        # 10. 장소 검색, 결과 없음, 지도
        h.goto(B + "/"); h.fill("#q", "명동"); time.sleep(0.1)
        check("장소(명동) 검색 → 충무로 코스", h.locator(".item").count() == 2 and all("충무로" in t for t in h.locator(".item .gray").all_inner_texts()))
        h.fill("#q", "강남"); time.sleep(0.1)
        check("없는 동네는 안내와 추천", h.locator(".none").count() == 1 and h.is_disabled("#goBtn"))
        h.click(".none [data-q='청계천·을지로']"); time.sleep(0.1)
        check("추천 동네 누르면 결과", h.locator(".item").count() == 2)
        # 지도: 실제 타일 경로(로컬 가짜 타일 서버), 끌기, 확대, 탭 → 근처 코스
        h.click("#q"); h.fill("#q", ""); h.click("#mapToggle"); time.sleep(0.8)
        check("지도 열림", h.locator("#gmap.leaflet-container").count() == 1 and no_hscroll(h))
        check("타일 이미지 로드", h.locator("#gmap img.leaflet-tile-loaded").count() >= 2, str(h.locator("#gmap img.leaflet-tile-loaded").count()))
        check("OSM 출처 표기", "OpenStreetMap" in h.inner_text("#gmap .leaflet-control-attribution"))
        check("출발지 핀 3개", h.locator("#gmap .pin[data-tap]").count() == 3)
        h.locator("#gmap").scroll_into_view_if_needed(); time.sleep(0.3)
        check("지도 버튼 누르면 지도가 화면에 보임", h.evaluate("(()=>{const r=document.querySelector('#gmap').getBoundingClientRect();return r.top>=0 && r.top<innerHeight})()"))
        box = h.locator("#gmap").bounding_box(); cx0, cy0 = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        h.evaluate("document.querySelector('#gmap')._lf.setView([37.5560, 126.9760], 16, {animate:false})"); time.sleep(0.3)  # 핀 없는 곳에서 끌기
        before = h.evaluate("JSON.parse(sessionStorage.geotgo_home).mapC")
        h.mouse.move(cx0, cy0); h.mouse.down(); h.mouse.move(cx0 - 80, cy0 - 30, steps=8); h.mouse.up(); time.sleep(0.5)
        after = h.evaluate("JSON.parse(sessionStorage.geotgo_home).mapC")
        check("끌어서 이동", before != after and h.locator(".picked").count() == 0, f"{before} {after}")
        z0 = h.evaluate("JSON.parse(sessionStorage.geotgo_home).mapZ"); h.click("#gmap .leaflet-control-zoom-in"); time.sleep(0.6)
        check("+ 확대", h.evaluate("JSON.parse(sessionStorage.geotgo_home).mapZ") == z0 + 1)
        h.click("#gmap .leaflet-control-zoom-out"); time.sleep(0.6)
        h.evaluate("document.querySelector('#gmap')._lf.setView([37.5650, 126.9850], 14, {animate:false})"); time.sleep(0.3)
        h.click("#gmap .pin[aria-label^='충무로역']"); time.sleep(0.2)
        check("출발지 핀 누르면 그 근처 코스", "chungmuro" in h.locator(".item").first.get_attribute("href") and h.locator(".picked").count() == 1)
        h.fill("#mins", "90"); time.sleep(0.1)
        check("90분 입력 시 여유롭게 먼저", h.locator(".item h3").first.inner_text() == bySlugTitle["chungmuro-long"])
        h.click("#plus"); check("+ 버튼 5분", h.input_value("#mins") == "95")
        h.fill("#mins", "30")
        # 시청역 부근을 화면 좌표로 직접 탭
        h.locator("#gmap").scroll_into_view_if_needed()
        h.evaluate("document.querySelector('#gmap')._lf.setView([37.5645, 126.9775], 16, {animate:false})"); time.sleep(0.3)  # 시청역 남쪽 근처를 가운데로
        box = h.locator("#gmap").bounding_box(); sp = [box["width"] / 2, box["height"] / 2]
        h.mouse.click(box["x"] + sp[0], box["y"] + sp[1]); time.sleep(0.4)
        check("지도 빈 곳 탭 → 근처 코스(시청·정동)", "jeongdong" in h.locator(".item").first.get_attribute("href") and h.locator("#gmap .pin.pick").count() == 1, h.locator(".item").first.get_attribute("href") + " pick=" + str(h.locator("#gmap .pin.pick").count()) + " pt=" + str(h.evaluate("JSON.parse(sessionStorage.geotgo_home).point")) + " sp=" + str(sp))
        check("탭 후 검색어 비움", h.input_value("#q") == "")
        h.click("#clearPt"); time.sleep(0.1)
        check("위치 지우기", h.locator(".picked").count() == 0 and h.locator("#gmap .pin.pick").count() == 0)
        h.goto(B + "/"); time.sleep(0.5)
        check("돌아와도 지도 상태 유지", h.locator("#gmap.leaflet-container").count() == 1)
        h.goto(B + "/course/jeongdong-long"); time.sleep(0.6)
        n_stops = 2 + len(next(c for c in COURSES if c["slug"] == "jeongdong-long")["waypoints"])
        check("상세 경로 지도(번호 점 = 경유지 수)", h.locator("#rmap .num-dot").count() == n_stops and h.locator("#rmap img.leaflet-tile-loaded").count() >= 1 and no_hscroll(h))
        check("카카오맵 링크", h.locator("a.ext").get_attribute("href").startswith("https://map.kakao.com/link/search/"))
        # 서울 한정, 코스 소개, 일러스트/사진
        h.goto(B + "/"); h.fill("#q", "부산"); time.sleep(0.1)
        check("서울 밖 검색 안내", "서울 코스만 있어요" in h.inner_text("#list"))
        check("서울 표시", "서울 산책 코스" in h.inner_text(".intro"))
        h.goto(B + "/course/cheonggye-short"); time.sleep(0.3)
        co = next(c for c in COURSES if c["slug"] == "cheonggye-short")
        check("코스 소개 문단", h.inner_text(".about") == co["about"])
        check("사진 없으면 일러스트(표기 포함)", h.locator(".hero-art svg").count() == 1 and "일러스트" in h.inner_text(".hero-art figcaption") and no_hscroll(h))
        pc = ctx(); pg = pc.new_page()
        def patch(route):
            r = route.fetch(); body = r.text().replace('"photos":[]', '"photos":[{"src":"/photos/t.jpg","alt":"테스트 사진","credit":"테스트 촬영","license":"테스트"}]', 1)
            route.fulfill(response=r, body=body)
        pg.route(B + "/course/jeongdong-short", patch)
        pg.route(B + "/photos/t.jpg", lambda r: r.fulfill(status=200, content_type="image/png", body=open(os.path.join(ROOT, "tests/t.png"), "rb").read()))
        pg.goto(B + "/course/jeongdong-short"); time.sleep(0.4)
        check("사진 있으면 사진+출처", pg.locator(".hero-photos img").count() == 1 and pg.evaluate("document.querySelector('.hero-photos img').naturalWidth") > 0 and "테스트 촬영" in pg.inner_text(".hero-photos figcaption"))
        pc.close()
        # 지도 범위: 서울 밖으로 못 나감
        h.goto(B + "/"); h.click("#tabMap"); time.sleep(0.5); h.locator("#gmap").scroll_into_view_if_needed()
        for _ in range(6): h.click("#gmap .leaflet-control-zoom-out"); time.sleep(0.15)
        bx = h.locator("#gmap").bounding_box()
        for _ in range(8):
            h.mouse.move(bx["x"] + 20, bx["y"] + 20); h.mouse.down(); h.mouse.move(bx["x"] + bx["width"] - 20, bx["y"] + bx["height"] - 20, steps=4); h.mouse.up()
        c_ = h.evaluate("JSON.parse(sessionStorage.geotgo_home).mapC")
        check("지도 중심은 서울 범위 안", 37.413 - 1e-6 <= c_[0] <= 37.715 + 1e-6 and 126.734 - 1e-6 <= c_[1] <= 127.270 + 1e-6, str(c_))
        # 아티팩트(외부 이미지 차단 가정 → 개략 지도)
        ah = ctx().new_page(); ah.goto("http://127.0.0.1:8090/index.html"); ah.click("#mapToggle"); time.sleep(0.4)
        check("[아티팩트] 개략 지도로 표시", "개략 지도" in ah.inner_text("#gmap .leaflet-control-attribution") and ah.locator("#gmap .leaflet-overlay-pane path").count() >= 5)
        ah.click("#gmap .pin[aria-label^='청계광장']"); time.sleep(0.2)
        check("[아티팩트] 핀 → 근처 코스", "cheonggye" in ah.locator(".item").first.get_attribute("href"))
        browser.close()
finally:
    for p in procs: p.terminate()
# ---- 구글 지도 어댑터(스텁) 단계: 실제 구글 API 검증 아님 ----
class GStub(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        b = open(os.path.join(ROOT, "tests/google-maps-stub.js"), "rb").read()
        self.send_response(200); self.send_header("Content-Type", "text/javascript"); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8092), GStub).serve_forever, daemon=True).start()
subprocess.run(["node", "build.mjs", f"--tile-url={TILE}", "--google-maps-key=TESTKEY", "--google-script=http://127.0.0.1:8092/maps/api/js"], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
gp = subprocess.Popen(["node", "server/server.mjs"], cwd=ROOT, env={**os.environ, "PORT": "8085"}, stdout=subprocess.DEVNULL); time.sleep(0.8)
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        gc = br.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        gc.route("https://fonts.**", lambda r: r.abort())
        G = "http://127.0.0.1:8085"
        x = gc.new_page(); errs = []; x.on("pageerror", lambda e: errs.append(str(e)))
        x.goto(G + "/"); x.click("#mapToggle"); time.sleep(0.6)
        check("[구글] 키 설정 시 구글 어댑터 사용", x.locator("#gmap.gmap-google").count() == 1 and x.locator("#gmap .stub-map").count() == 1, str(errs))
        check("[구글] 출발지 핀 3개", x.locator("#gmap .pin[data-tap]").count() == 3)
        check("[구글] 코스 경로선 그림", x.evaluate("window.__stubMaps[0].polylines.length") >= 5)
        x.locator("#gmap").scroll_into_view_if_needed(); x.click("#gmap .pin[aria-label^='충무로역']"); time.sleep(0.3)
        check("[구글] 핀 → 근처 코스", "chungmuro" in x.locator(".item").first.get_attribute("href") and x.locator(".picked").count() == 1)
        bx = x.locator("#gmap").bounding_box(); x.mouse.click(bx["x"] + 30, bx["y"] + bx["height"] - 30); time.sleep(0.3)
        check("[구글] 지도 탭 → 고른 위치 핀", x.locator("#gmap .pin.pick").count() == 1)
        x.goto(G + "/course/jeongdong-long"); time.sleep(0.6)
        n_st = 2 + len(next(c for c in COURSES if c["slug"] == "jeongdong-long")["waypoints"])
        check("[구글] 상세 경로: 번호 점·선", x.locator("#rmap .num-dot").count() == n_st and x.evaluate("window.__stubMaps.at(-1).polylines.length") == 1)
        check("[구글] CSP에 구글 허용", "maps.googleapis.com" in urllib.request.urlopen(G + "/").headers.get("Content-Security-Policy", "") or "*.googleapis.com" in urllib.request.urlopen(G + "/").headers.get("Content-Security-Policy", ""))
        y = gc.new_page(); y.goto(G + "/"); y.evaluate("localStorage.setItem('gmFail','1')"); y.reload(); y.click("#mapToggle"); time.sleep(0.8)
        check("[구글] 인증 실패 시 OSM 으로 대체", y.locator("#gmap.gmap-google").count() == 0 and y.locator("#gmap img.leaflet-tile-loaded").count() >= 1 and y.locator("#gmap .pin[data-tap]").count() == 3)
        br.close()
finally:
    gp.terminate()
subprocess.run(["node", "build.mjs"], cwd=ROOT, stdout=subprocess.DEVNULL)  # 기본 설정으로 되돌림
fails = [r for r in results if not r[1]]
print(f"\n{len(results) - len(fails)}/{len(results)} 통과")
sys.exit(1 if fails else 0)
