// 테스트 전용: Google Maps JavaScript API 의 극히 일부를 흉내 내는 스텁.
// 실제 구글 지도 동작을 검증하지 않는다. 우리 어댑터의 연결(생성·탭·핀·경로·실패 대체)만 확인한다.
(() => {
  const W = 0.00002; // 1px 당 위경도(대략)
  const listeners = new WeakMap();
  const on = (obj, ev, fn) => { const m = listeners.get(obj) || {}; (m[ev] = m[ev] || []).push(fn); listeners.set(obj, m); return { remove() { m[ev] = m[ev].filter(f => f !== fn); } }; };
  const fire = (obj, ev, arg) => ((listeners.get(obj) || {})[ev] || []).forEach(f => f(arg));
  class LatLng { constructor(a, b) { if (typeof a === 'object') { this._a = a.lat; this._b = a.lng; } else { this._a = a; this._b = b; } } lat() { return this._a; } lng() { return this._b; } }
  class LatLngBounds { constructor() { this.s = 90; this.w = 180; this.n = -90; this.e = -180; } extend(p) { const q = p instanceof LatLng ? { lat: p.lat(), lng: p.lng() } : p; this.s = Math.min(this.s, q.lat); this.n = Math.max(this.n, q.lat); this.w = Math.min(this.w, q.lng); this.e = Math.max(this.e, q.lng); } }
  class Map {
    constructor(el, o) {
      this.el = el; this.c = o.center; this.z = o.zoom; this.o = o; el.style.position = 'relative'; el.style.overflow = 'hidden';
      el.innerHTML = '<div class="stub-map" style="position:absolute;inset:0;background:#e5e3df"></div><div class="stub-pane" style="position:absolute;inset:0"></div>';
      this.pane = el.querySelector('.stub-pane'); window.__stubMaps = (window.__stubMaps || []).concat(this); this.polylines = [];
      el.querySelector('.stub-map').addEventListener('click', e => { const r = el.getBoundingClientRect(); fire(this, 'click', { latLng: this.px2ll(e.clientX - r.left, e.clientY - r.top) }); });
      setTimeout(() => fire(this, 'idle'), 30);
      if (localStorage.getItem('gmFail') === '1') setTimeout(() => window.gm_authFailure && window.gm_authFailure(), 60);
    }
    px2ll(x, y) { const r = this.el.getBoundingClientRect(); return new LatLng(this.c.lat - (y - r.height / 2) * W, this.c.lng + (x - r.width / 2) * W); }
    ll2px(lat, lng) { const r = this.el.getBoundingClientRect(); return { x: (lng - this.c.lng) / W + r.width / 2, y: -(lat - this.c.lat) / W + r.height / 2 }; }
    addListener(ev, fn) { return on(this, ev, fn); }
    getZoom() { return this.z; } setZoom(z) { this.z = z; fire(this, 'idle'); }
    getCenter() { return new LatLng(this.c.lat, this.c.lng); } setCenter(c) { this.c = c; fire(this, 'idle'); }
    fitBounds(b) { this.c = { lat: (b.s + b.n) / 2, lng: (b.w + b.e) / 2 }; fire(this, 'idle'); }
  }
  class Polyline { constructor(o) { this.o = o; } setMap(m) { if (m) { m.polylines.push(this); this.m = m; } else if (this.m) { this.m.polylines = this.m.polylines.filter(p => p !== this); } } }
  class OverlayView {
    setMap(m) { if (m) { this.map = m; this.onAdd(); this.draw(); } else if (this.map) { this.onRemove(); this.map = null; } }
    getPanes() { return { overlayMouseTarget: this.map.pane }; }
    getProjection() { const m = this.map; return { fromLatLngToDivPixel: ll => m.ll2px(ll.lat(), ll.lng()) }; }
  }
  OverlayView.preventMapHitsFrom = () => {};
  window.google = { maps: { Map, LatLng, LatLngBounds, Polyline, OverlayView, SymbolPath: { CIRCLE: 0 }, event: {} } };
  const cb = new URL(document.currentScript.src).searchParams.get('callback');
  setTimeout(() => window[cb] && window[cb](), 10);
})();
