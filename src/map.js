/* Leaflet 지도 어댑터 (Leaflet 1.9.4, BSD-2-Clause, 빌드 시 파일에 함께 포함)
   앱이 쓰는 인터페이스: render/fit/setZoom/panTo/zoom/center/destroy, draw(api), onTap
   - 타일: OpenStreetMap 등 래스터 타일(opt.tiles). 3장 이상 실패하고 하나도 못 불러오면 개략 지도(opt.base)로 전환
   - 범위: opt.bounds(서울) 밖으로 나가지 않음 */
window.LeafletMap = function (el, opt) {
  const probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe);
  const color = v => { if (!v || !String(v).startsWith('var(')) return v || '#1f2747'; probe.style.color = v; return getComputedStyle(probe).color; };
  el.classList.add('lf');
  const map = L.map(el, {
    center: opt.center, zoom: opt.zoom || 15, minZoom: opt.minZoom || 11, maxZoom: opt.maxZoom || 18, zoomSnap: 1,
    maxBounds: opt.bounds ? L.latLngBounds(opt.bounds).pad(0.05) : undefined, maxBoundsViscosity: 1.0,
    attributionControl: true, zoomControl: true, tapTolerance: 12
  });
  map.attributionControl.setPrefix(false);
  el._lf = map; // 테스트·디버깅용 참조
  map.zoomControl.setPosition('topright');
  map.zoomControl.getContainer().querySelector('.leaflet-control-zoom-in').setAttribute('aria-label', '확대');
  map.zoomControl.getContainer().querySelector('.leaflet-control-zoom-out').setAttribute('aria-label', '축소');
  el.setAttribute('aria-label', opt.label || '지도');
  let tilesOk = !!opt.tiles, loads = 0, errors = 0, tileLayer = null;
  const FALLBACK_ATTR = '개략 지도 · 위치는 대략적이에요';
  function toFallback() {
    if (tileLayer) { map.removeLayer(tileLayer); tileLayer = null; }
    tilesOk = false; el.classList.add('gm-fallback');
    map.attributionControl.addAttribution(FALLBACK_ATTR);
    render();
  }
  if (opt.tiles) {
    tileLayer = L.tileLayer(opt.tiles, { attribution: opt.attribution, maxZoom: 19, crossOrigin: false });
    tileLayer.on('tileload', () => { loads++; });
    tileLayer.on('tileerror', () => { errors++; if (!loads && errors >= 3 && tilesOk) toFallback(); });
    tileLayer.addTo(map);
  } else { tilesOk = false; el.classList.add('gm-fallback'); map.attributionControl.addAttribution(FALLBACK_ATTR); }
  const group = L.layerGroup().addTo(map);
  const icon = (html, cls) => L.divIcon({ html, className: 'lf-icon ' + (cls || ''), iconSize: null });
  function render() {
    group.clearLayers();
    const api = {
      z: map.getZoom(), fallback: !tilesOk,
      line(pts, a = {}) { L.polyline(pts, { color: color(a.color), weight: a.width || 4, opacity: a.opacity ?? 1, dashArray: a.dash, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(group); },
      text(p, t, a = {}) { L.marker(p, { icon: icon(`<span class="lf-text" style="color:${a.color || 'var(--sub)'}">${t}</span>`), interactive: false, keyboard: false }).addTo(group); },
      dot(p, label, a = {}) { L.marker(p, { icon: icon(`<span class="num-dot" style="background:${color(a.color)}">${label ?? ''}</span>`), interactive: false, keyboard: false }).addTo(group); },
      mark(p, html, a = {}) { L.marker(p, { icon: icon(`<div class="gm-mark ${a.cls || ''}">${html}</div>`), interactive: true, keyboard: false, bubblingMouseEvents: false }).addTo(group); }
    };
    if (!tilesOk && opt.base) opt.base(api);
    if (opt.draw) opt.draw(api);
  }
  if (opt.onTap) {
    map.on('click', e => opt.onTap([e.latlng.lat, e.latlng.lng]));
    el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); const c = map.getCenter(); opt.onTap([c.lat, c.lng]); } });
  }
  map.on('moveend', render);
  const ro = new ResizeObserver(() => map.invalidateSize()); ro.observe(el);
  render();
  return {
    render,
    fit(points, pad = 40) { if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [pad, pad], maxZoom: 17, animate: false }); },
    setZoom(nz) { map.setZoom(Math.round(nz), { animate: false }); },
    panTo(lat, lng) { map.setView([lat, lng], map.getZoom(), { animate: false }); },
    get zoom() { return map.getZoom(); },
    get center() { const c = map.getCenter(); return [c.lat, c.lng]; },
    get tilesOk() { return tilesOk; }, provider: 'leaflet',
    destroy() { ro.disconnect(); map.remove(); probe.remove(); }
  };
};
window.GeoMap = window.LeafletMap;

/* 구글 지도 어댑터 — GeoMap 과 같은 인터페이스(render/fit/setZoom/panTo/zoom/center/destroy, draw(api), onTap)
   Maps JavaScript API 키가 설정된 정식 배포에서만 쓴다. 키는 브라우저에 노출되는 값이므로
   Google Cloud 콘솔에서 반드시 'HTTP 리퍼러(배포 도메인)'로 제한한다. */
window.GoogleMapAdapter = function (el, opt) {
  const g = google.maps;
  const probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe);
  const color = v => { if (!v || !v.startsWith('var(')) return v || '#1f2747'; probe.style.color = v; return getComputedStyle(probe).color; };
  const b = opt.bounds;
  const map = new g.Map(el, {
    center: { lat: opt.center[0], lng: opt.center[1] }, zoom: opt.zoom || 15, minZoom: opt.minZoom || 11, maxZoom: opt.maxZoom || 18,
    restriction: b ? { latLngBounds: { south: b[0][0], west: b[0][1], north: b[1][0], east: b[1][1] }, strictBounds: false } : undefined,
    disableDefaultUI: true, zoomControl: true, gestureHandling: 'greedy', clickableIcons: false
  });
  el.setAttribute('aria-label', opt.label || '지도');
  class Html extends g.OverlayView {
    constructor(pos, html) { super(); this.pos = pos; this.html = html; }
    onAdd() {
      this.div = document.createElement('div'); this.div.className = 'gm-mark'; this.div.style.position = 'absolute'; this.div.innerHTML = this.html;
      if (g.OverlayView.preventMapHitsFrom) g.OverlayView.preventMapHitsFrom(this.div);
      this.getPanes().overlayMouseTarget.appendChild(this.div);
    }
    draw() { const p = this.getProjection().fromLatLngToDivPixel(new g.LatLng(this.pos[0], this.pos[1])); if (p) this.div.style.transform = `translate(${p.x}px,${p.y}px)`; }
    onRemove() { if (this.div) this.div.remove(); }
  }
  let items = [];
  function render() {
    items.forEach(o => o.setMap(null)); items = [];
    const api = {
      z: map.getZoom(), fallback: false,
      line(pts, a = {}) {
        const c = color(a.color), path = pts.map(p => ({ lat: p[0], lng: p[1] }));
        const o = a.dash
          ? new g.Polyline({ path, strokeOpacity: 0, icons: [{ icon: { path: g.SymbolPath.CIRCLE, scale: (a.width || 4) / 2, fillColor: c, fillOpacity: a.opacity ?? 1, strokeOpacity: 0 }, offset: '0', repeat: '12px' }], clickable: false })
          : new g.Polyline({ path, strokeColor: c, strokeOpacity: a.opacity ?? 1, strokeWeight: a.width || 4, clickable: false });
        o.setMap(map); items.push(o);
      },
      text() {},
      dot(p, label, a = {}) { const o = new Html(p, `<span class="num-dot" style="background:${color(a.color)}">${label ?? ''}</span>`); o.setMap(map); items.push(o); },
      mark(p, html) { const o = new Html(p, html); o.setMap(map); items.push(o); }
    };
    if (opt.draw) opt.draw(api);
  }
  const ls = [];
  if (opt.onTap) ls.push(map.addListener('click', e => opt.onTap([e.latLng.lat(), e.latLng.lng()])));
  ls.push(map.addListener('idle', () => render()));
  return {
    render,
    fit(points, pad = 40) { const bb = new g.LatLngBounds(); points.forEach(p => bb.extend({ lat: p[0], lng: p[1] })); map.fitBounds(bb, pad); },
    setZoom(nz) { map.setZoom(Math.round(nz)); },
    panTo(lat, lng) { map.setCenter({ lat, lng }); },
    get zoom() { return map.getZoom(); },
    get center() { const c = map.getCenter(); return c ? [c.lat(), c.lng()] : opt.center; },
    tilesOk: true, provider: 'google',
    destroy() { items.forEach(o => o.setMap(null)); ls.forEach(l => l.remove()); probe.remove(); }
  };
};

/* 지도 선택: 구글 키가 있으면 구글 지도, 불러오기 실패·인증 실패·시간 초과면 OpenStreetMap(GeoMap)으로 */
window.MapFactory = (() => {
  let loading = null;
  function loadGoogle(cfg) {
    if (window.google && google.maps && google.maps.Map) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('timeout')), 8000);
      window.__gmInit = () => { clearTimeout(t); res(); };
      const sc = document.createElement('script');
      sc.async = true;
      sc.src = (cfg.googleScript || 'https://maps.googleapis.com/maps/api/js') + '?key=' + encodeURIComponent(cfg.googleMapsKey) + '&callback=__gmInit&language=ko&region=KR&loading=async&v=weekly';
      sc.onerror = () => { clearTimeout(t); rej(new Error('load')); };
      document.head.appendChild(sc);
    });
    return loading;
  }
  let authFailed = false;
  window.gm_authFailure = () => { authFailed = true; window.dispatchEvent(new Event('geotgo-gm-auth-failure')); };
  return function MapFactory(el, opt) {
    const cfg = window.__CFG__ || {};
    if (!cfg.googleMapsKey || authFailed) return GeoMap(el, opt);
    // 구글이 준비될 때까지의 호출은 모아 두었다가 다시 적용
    let inner = null, dead = false; const queue = [];
    const call = (fn, ...a) => { if (inner) return inner[fn](...a); queue.push([fn, a]); };
    const useOsm = () => { if (dead) return; if (inner && inner.destroy) inner.destroy(); el.innerHTML = ''; el.className = el.className.replace(/\bgmap-google\b/, ''); inner = GeoMap(el, opt); queue.forEach(([f, a]) => inner[f](...a)); queue.length = 0; };
    el.classList.add('gm-loading'); el.textContent = '지도를 불러오는 중…';
    loadGoogle(cfg).then(() => {
      if (dead) return; el.classList.remove('gm-loading'); el.textContent = '';
      try { inner = GoogleMapAdapter(el, opt); el.classList.add('gmap-google'); queue.forEach(([f, a]) => inner[f](...a)); queue.length = 0; }
      catch (e) { useOsm(); }
    }).catch(() => { el.classList.remove('gm-loading'); useOsm(); });
    const onAuth = () => useOsm();
    window.addEventListener('geotgo-gm-auth-failure', onAuth);
    return {
      render: () => call('render'), fit: (...a) => call('fit', ...a), setZoom: (...a) => call('setZoom', ...a), panTo: (...a) => call('panTo', ...a),
      get zoom() { return inner ? inner.zoom : opt.zoom; }, get center() { return inner ? inner.center : opt.center; },
      get provider() { return inner ? (inner.provider || 'osm') : 'loading'; },
      destroy() { dead = true; window.removeEventListener('geotgo-gm-auth-failure', onAuth); if (inner) inner.destroy(); }
    };
  };
})();
