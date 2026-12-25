/* ===== 55-mail : 🎁 전체 우편 보상함 (v1.0.15f · 웹 전용) =====
   · 서버 재배포 없이 추후 보상 추가 가능: Cloudflare Worker `GET /mail` → { ok:true, items:[{ id, title, body, tickets, gems, gold, expires }] }
     (Worker KV `mail:items` 에 JSON 배열을 넣으면 코드 배포 없이 목록이 바뀐다. 없으면 Worker 내장 기본 목록.)
   · Worker 장애 / 오프라인 / 배포 전이라도 DEFAULT_MAIL 폴백으로 게임은 정상 동작한다(오류 0 · 콘솔 에러 0).
   · 수령 기록은 S.claimedMail ({ 보상 id: 수령 시각 ms }) — defaultState / stateGroups / loadGame 저장·호환,
     클라우드 저장(CA1: stats)에도 자동 동기화되며 doRebirth() 윤회에도 영구 유지된다.
   · 헤더 🎁 버튼(#mailBtn) — 미수령 보상이 있으면 빨간 알림 점(.has-dot) 표시. updateHud() 를 래핑해 갱신.
   · 액션(data-act): openMail · claimMail(data-id) · claimAllMail → handleAct(60-events.js, build_web.py 패치로 추가)에서 호출. */
(function(){
  var CFG = {
    WORKER: 'https://crimson-arena-sync.bret1104.workers.dev',
    CACHE_KEY: 'cg:mail_cache',
    CACHE_TTL_MS: 5 * 60 * 1000
  };
  /* Worker 배포 전·오프라인 폴백 — 오픈 기념 모집권 50장 */
  var DEFAULT_MAIL = [
    { id: 'open_beta_50', title: '🎉 오픈 베타 기념 선물',
      body: '플레이해 주셔서 감사합니다! 오픈 기념으로 영웅 모집권 50장을 드립니다.',
      tickets: 50, gems: 0, gold: 0, expires: '2027-01-31' }
  ];
  var _mailItems = null;     /* 마지막으로 받아온 우편 목록 */
  var _mailAt = 0;           /* 마지막 fetch 시각 (ms) */
  var _mailLoading = false;
  var _mailFail = 0;

  function _now(){ return (typeof nowMs === 'function') ? nowMs() : (new Date()).getTime(); }
  function _num(v){ v = Number(v); if (!isFinite(v) || v < 0) return 0; return Math.floor(v); }
  function _esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function _cleanItem(it){
    if (!it || typeof it !== 'object') return null;
    var id = String(it.id == null ? '' : it.id).trim().slice(0, 64);
    if (!id) return null;
    return {
      id: id,
      title: String(it.title == null ? '' : it.title).slice(0, 120),
      body: String(it.body == null ? '' : it.body).slice(0, 600),
      tickets: _num(it.tickets), gems: _num(it.gems), gold: _num(it.gold),
      expires: (typeof it.expires === 'string') ? it.expires.slice(0, 16) : ''
    };
  }
  function _cleanList(arr){
    var out = [];
    if (!arr || typeof arr.length !== 'number') return out;
    for (var i = 0; i < arr.length && out.length < 50; i++){
      var c = _cleanItem(arr[i]);
      if (c && !_byId(out, c.id)) out.push(c);
    }
    return out;
  }
  function _byId(list, id){
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function _readCache(){
    try {
      var raw = localStorage.getItem(CFG.CACHE_KEY);
      if (!raw) return null;
      var p = JSON.parse(raw);
      if (p && p.items) return _cleanList(p.items);
    } catch (e) {}
    return null;
  }
  function _writeCache(items){
    try { localStorage.setItem(CFG.CACHE_KEY, JSON.stringify({ at: _now(), items: items })); } catch (e) {}
  }
  /* 현재 우편 목록 — fetch 성공 목록 → 캐시 → DEFAULT_MAIL 순 폴백 */
  function caMailItems(){
    if (_mailItems) return _mailItems;
    var c = _readCache();
    if (c && c.length) return c;
    return DEFAULT_MAIL;
  }
  function _fetchMail(force){
    if (_mailLoading) return false;
    if (!force && _mailItems && (_now() - _mailAt) < CFG.CACHE_TTL_MS) return false;
    var f = null;
    try { f = (typeof window !== 'undefined' && typeof window.fetch === 'function') ? window.fetch : (typeof fetch === 'function' ? fetch : null); } catch (e) { f = null; }
    if (!f) return false;
    _mailLoading = true;
    try {
      var p = f(CFG.WORKER + '/mail', { method: 'GET', cache: 'no-store' });
      if (!p || typeof p.then !== 'function'){ _mailLoading = false; return false; }
      p.then(function(res){
        if (!res || res.ok === false) throw new Error('mail_http');
        return res.json();
      }).then(function(data){
        var items = null;
        if (Array.isArray(data)) items = data;
        else if (data && Array.isArray(data.items)) items = data.items;
        if (!items) throw new Error('mail_bad');
        _mailItems = _cleanList(items);
        _mailAt = _now();
        _mailLoading = false;
        _writeCache(_mailItems);
        caMailSyncDot();
        _rerenderIfOpen();
      }).catch(function () {
        /* v1.1.0b — 성공 콜백 안에서 던진 mail_bad 등도 여기서 받아 Uncaught (in promise) 를 남기지 않는다 */
        _mailLoading = false;
        _mailFail++;
      });
    } catch (e) { _mailLoading = false; _mailFail++; }
    return true;
  }
  function _expired(m){
    if (!m || !m.expires) return false;
    var e = String(m.expires);
    var t = Date.parse(e.length <= 10 ? (e + 'T23:59:59') : e);
    if (!isFinite(t)) return false;
    return Date.now() > t;
  }
  function _claimed(m){
    return !!(typeof S !== 'undefined' && S && S.claimedMail && typeof S.claimedMail === 'object' && S.claimedMail[m.id]);
  }
  function _pendingList(){
    var items = caMailItems(), out = [];
    for (var i = 0; i < items.length; i++){
      if (!_claimed(items[i]) && !_expired(items[i])) out.push(items[i]);
    }
    return out;
  }
  function _fmtExact(n){ return (typeof fmtExact === 'function') ? fmtExact(n) : String(n); }
  function _fmt(n){ return (typeof fmt === 'function') ? fmt(n) : String(n); }
  function _rewardsText(m){
    var p = [];
    if (m.tickets > 0) p.push('모집권 +' + _fmtExact(m.tickets) + '장');
    if (m.gems > 0) p.push('보석 +' + _fmtExact(m.gems));
    if (m.gold > 0) p.push('골드 +' + _fmt(m.gold));
    return p.join(' · ');
  }
  function _rewardsHtml(m){
    var h = '';
    if (m.tickets > 0) h += '<span class="mc-rw"><img src="assets/gui/ic_ticket_s.webp" alt="">모집권 +' + _fmtExact(m.tickets) + '장</span>';
    if (m.gems > 0) h += '<span class="mc-rw"><img src="assets/gui/ic_gem_s.webp" alt="">보석 +' + _fmtExact(m.gems) + '</span>';
    if (m.gold > 0) h += '<span class="mc-rw"><img src="assets/gui/ic_coin_s.webp" alt="">골드 +' + _fmt(m.gold) + '</span>';
    return h;
  }
  function mailModalHtml(){
    var items = caMailItems();
    var pend = _pendingList().length;
    var h = '<div class="mail-modal">';
    h += '<h2>🎁 우편함</h2>';
    h += '<div class="m-sub">도착한 우편 보상을 받아 가십시오. 받은 우편은 다시 지급되지 않으며, 윤회를 해도 수령 기록은 그대로 유지됩니다.</div>';
    if (!items.length){
      h += '<div class="mail-empty">도착한 우편이 없습니다.</div>';
    } else {
      h += '<div class="mail-list">';
      for (var i = 0; i < items.length; i++){
        var m = items[i];
        var claimed = _claimed(m);
        var expired = !claimed && _expired(m);
        h += '<div class="mail-card' + (claimed ? ' done' : '') + '" data-mail-id="' + _esc(m.id) + '">';
        h += '<div class="mc-top"><span class="mc-title">' + _esc(m.title) + '</span>'
          + (m.expires ? '<span class="mc-date">' + (expired ? '기간 만료' : ('~ ' + _esc(m.expires) + '까지')) + '</span>' : '') + '</div>';
        h += '<div class="mc-body">' + _esc(m.body) + '</div>';
        h += '<div class="mc-rewards">' + _rewardsHtml(m) + '</div>';
        h += '<div class="mc-foot">';
        if (claimed) h += '<span class="mc-state">✓ 수령 완료</span>';
        else if (expired) h += '<span class="mc-state exp">기간 만료</span>';
        else h += '<button class="btn gold mc-claim" type="button" data-act="claimMail" data-id="' + _esc(m.id) + '">수령</button>';
        h += '</div></div>';
      }
      h += '</div>';
    }
    h += '<div class="mail-actions">';
    if (pend > 0) h += '<button class="btn gold" type="button" data-act="claimAllMail">🎁 모두 받기' + (pend > 1 ? ' (' + pend + ')' : '') + '</button>';
    h += '<button class="btn" type="button" data-act="closeModal">닫기</button>';
    h += '</div>';
    h += '<div class="mail-note">우편은 표시된 기간 내에만 받을 수 있습니다.</div>';
    h += '</div>';
    return h;
  }
  function _rerenderIfOpen(){
    try {
      if (typeof modalOpen === 'function' && modalOpen() && typeof _modalKind !== 'undefined' && _modalKind === 'mail'){
        if (typeof openModal === 'function') openModal(mailModalHtml(), 'mail');
      }
    } catch (e) {}
  }
  function caMailSyncDot(){
    try {
      var btn = document.getElementById('mailBtn');
      if (!btn) return false;
      var has = _pendingList().length > 0;
      if (btn.classList) btn.classList.toggle('has-dot', has);
      var aria = has ? '우편함 — 받을 보상 있음' : '우편함';
      if (btn.setAttribute && (!btn.getAttribute || btn.getAttribute('aria-label') !== aria)) btn.setAttribute('aria-label', aria);
      return has;
    } catch (e) { return false; }
  }
  function caMailPendingCount(){ return _pendingList().length; }
  function caMailHasPending(){ return _pendingList().length > 0; }
  function claimOne(id){
    var m = _byId(caMailItems(), id);
    if (!m) return { ok: false, msg: '없는 우편입니다' };
    if (_claimed(m)) return { ok: false, msg: '이미 받은 우편입니다' };
    if (_expired(m)) return { ok: false, msg: '기간이 만료된 우편입니다' };
    if (typeof S === 'undefined' || !S) return { ok: false, msg: '게임 데이터가 없습니다' };
    if (!S.claimedMail || typeof S.claimedMail !== 'object') S.claimedMail = {};
    if (m.tickets > 0) S.tickets = (S.tickets || 0) + m.tickets;
    if (m.gems > 0) S.gems = (S.gems || 0) + m.gems;
    if (m.gold > 0) S.gold = (S.gold || 0) + m.gold;
    S.claimedMail[m.id] = _now();
    return { ok: true, item: m, text: _rewardsText(m) };
  }
  function _afterClaim(){
    try { if (typeof saveGame === 'function') saveGame('mail'); } catch (e) {}
    try { if (typeof markPanelDirty === 'function') markPanelDirty(); } catch (e) {}
    try { if (typeof updateHud === 'function') updateHud(); } catch (e) {}
    caMailSyncDot();
  }
  function _cleanTitle(t){ return String(t == null ? '' : t).replace(/^[^0-9A-Za-z가-힣]+\s*/, '').trim() || String(t || ''); }
  function _toastClaim(r){
    var clean = _cleanTitle(r.item && r.item.title);
    if (typeof toastHtml === 'function'){
      toastHtml('🎁 <b>' + _esc(clean) + '</b> 수령! <b style="color:#ffe9a8">' + _esc(r.text) + '</b>');
    } else if (typeof toast === 'function') toast('🎁 ' + clean + ' 수령! ' + r.text);
  }
  /* [수령] */
  function caMailClaimClick(id){
    var r = claimOne(String(id || ''));
    if (!r.ok){
      if (r.msg && typeof toast === 'function') toast(r.msg);
      return r;
    }
    _afterClaim();
    try { if (typeof sfxPlay === 'function') sfxPlay('upgrade'); } catch (e) {}
    _toastClaim(r);
    _rerenderIfOpen();
    return r;
  }
  /* [모두 받기] */
  function caMailClaimAllClick(){
    var items = caMailItems();
    var got = [], totalTxt = { tickets: 0, gems: 0, gold: 0 };
    for (var i = 0; i < items.length; i++){
      var r = claimOne(items[i].id);
      if (r.ok){
        got.push(r);
        totalTxt.tickets += (r.item.tickets || 0);
        totalTxt.gems += (r.item.gems || 0);
        totalTxt.gold += (r.item.gold || 0);
      }
    }
    if (!got.length){
      if (typeof toast === 'function') toast('받을 우편이 없습니다');
      return { ok: false };
    }
    _afterClaim();
    try { if (typeof sfxPlay === 'function') sfxPlay('upgrade'); } catch (e) {}
    var sum = _rewardsText(totalTxt);
    if (typeof toastHtml === 'function') toastHtml('🎁 <b>우편 보상 ' + got.length + '건 수령!</b> <b style="color:#ffe9a8">' + _esc(sum) + '</b>');
    else if (typeof toast === 'function') toast('🎁 우편 보상 ' + got.length + '건 수령! ' + sum);
    _rerenderIfOpen();
    return { ok: true, count: got.length, tickets: totalTxt.tickets, gems: totalTxt.gems, gold: totalTxt.gold };
  }
  function caMailOpenClick(){
    try { if (typeof openModal === 'function') openModal(mailModalHtml(), 'mail'); } catch (e) {}
    try { _fetchMail(false); } catch (e) {}
    caMailSyncDot();
    return true;
  }

  /* v1.0.15j — 미수령 우편함 자동 오픈 (하루 1회 · 게임 진입 시 출석체크보다 먼저)
     · 오늘 날짜 키 cg:mailAutoDate === todayStr() 이면 이미 자동 오픈한 날 — 건너뛴다.
     · 미수령 우편이 없으면 날짜를 기록하지 않고 건너뛴다 (다음에 우편이 와도 그날 열립니다). */
  var MAIL_AUTO_DATE_KEY = 'cg:mailAutoDate';
  var _mailAutoChained = false;   /* 자동 오픈된 우편함 모달을 닫으면 출석체크로 이어서 연결 */
  function _mailAutoToday(){ try { return (typeof todayStr === 'function') ? todayStr() : ''; } catch (e) { return ''; } }
  function caMailAutoOpenIfPending(){
    try {
      if (typeof S === 'undefined' || !S) return false;
      if (typeof modalOpen === 'function' && modalOpen()) return false;
      if (typeof titleOpen === 'function' && titleOpen()) return false;
      if (typeof introOpen === 'function' && introOpen()) return false;
      if (typeof chapterOpen === 'function' && chapterOpen()) return false;
      if (typeof cycleOpen === 'function' && cycleOpen()) return false;
      var today = _mailAutoToday();
      if (!today) return false;
      var prev = null;
      try { prev = localStorage.getItem(MAIL_AUTO_DATE_KEY); } catch (e) {}
      if (prev === today) return false;
      if (_pendingList().length <= 0) return false;
      try {
        if (typeof writeRawStorage === 'function') writeRawStorage(MAIL_AUTO_DATE_KEY, today);
        else localStorage.setItem(MAIL_AUTO_DATE_KEY, today);
      } catch (e) {}
      _mailAutoChained = true;
      caMailOpenClick();
      return true;
    } catch (e) { return false; }
  }
  function caMailAutoChainPending(){
    if (!_mailAutoChained) return false;
    _mailAutoChained = false;
    return true;
  }

  /* updateHud() 래핑 — HUD 갱신 때마다 🎁 우편함 빨간 점(.has-dot) 동기화 */
  try {
    if (typeof updateHud === 'function' && !updateHud.__caMailWrapped){
      var _uh = updateHud;
      var wrappedUpdateHud = function(){ var r = _uh.apply(this, arguments); try { caMailSyncDot(); } catch (e) {} return r; };
      wrappedUpdateHud.__caMailWrapped = true;
      updateHud = wrappedUpdateHud;
    }
  } catch (e) {}

  /* 외부 공개(진단 · 검증용) */
  try {
    if (typeof window !== 'undefined'){
      /* handleAct(60-events.js, build_web.py 패치)가 부르는 전역 진입점 */
      window.caMailOpenClick = caMailOpenClick;
      window.caMailClaimClick = caMailClaimClick;
      window.caMailClaimAllClick = caMailClaimAllClick;
      window.caMailAutoOpenIfPending = caMailAutoOpenIfPending;
      window.caMailAutoChainPending = caMailAutoChainPending;
      window.caMail = {
        items: caMailItems, refresh: function(){ return _fetchMail(true); },
        pendingCount: caMailPendingCount, hasPending: caMailHasPending,
        open: caMailOpenClick, claim: caMailClaimClick, claimAll: caMailClaimAllClick,
        html: mailModalHtml, syncDot: caMailSyncDot,
        defaultMail: DEFAULT_MAIL, config: CFG
      };
    }
  } catch (e) {}

  /* 첫 fetch(비동기 · 실패해도 조용히 DEFAULT_MAIL 폴백) + 점 표시 */
  try { caMailSyncDot(); } catch (e) {}
  try { _fetchMail(false); } catch (e) {}
})();
