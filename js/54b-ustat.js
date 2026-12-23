/* ===== 54b-ustat : 익명 플레이 요약 통계 (POST /ustat · localStorage cg:uid · cg:ustat) =====
   · v1.0.15p — 게임 개선을 위한 최소한의 지표. 개인정보(이메일·IP·토큰·세이브 내용)는 보내지 않는다.
     기기마다 무작위로 만든 짧은 익명 ID(localStorage 'cg:uid')만 사용한다.
   · 보내는 필드(약 200B): uid · firstDay · lastDay · playMin · bestStage · rebirth · pulls · env · did[] · ver
     (데브 서버는 srv:'dev' 를 덧붙여 Worker 가 ud:{uid} 로 분리 저장 — 본서버 통계와 섞이지 않는다)
   · 전송 시점: 화면을 나가거나 백그라운드로 갈 때(pagehide / visibilitychange hidden) navigator.sendBeacon 1회
     (fallback fetch keepalive:true) · localStorage 날짜 기록으로 하루 최대 1회 전송,
     예외적으로 30분 이상 플레이한 날은 당일 1회 추가(하루 최대 2회).
   · 로컬(localhost·127.0.0.1·file:) · 자동화 브라우저(navigator.webdriver)에서는 전송하지 않는다. */
(function(){
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var CFG = {
    WORKER: 'https://crimson-arena-sync.bret1104.workers.dev',
    UID_KEY: 'cg:uid',
    STATE_KEY: 'cg:ustat',
    EXTRA_MIN_SEC: 30 * 60,     /* 30분 이상 플레이 시 당일 1회 추가 전송 */
    TICK_MS: 15000              /* 플레이 시간 누적·저장 주기 (화면이 보이는 동안만) */
  };
  var DID_KEYS = ['lvup', 'mail', 'pull', 'dungeon', 'rebirth'];

  var _memory = null;           /* localStorage 사용 불가 시 메모리 상태 */
  var _visibleSince = 0;        /* 현재 화면이 보이기 시작한 시각(ms) */
  var _started = false;
  var _pullDepth = 0;           /* 끌어오기 중첩 호출(pullWithTicket → pullMixed10) 중복 집계 방지 */

  function nowMs(){ return Date.now(); }
  function clampInt(v, a, b){ v = Math.floor(Number(v) || 0); return v < a ? a : (v > b ? b : v); }
  function kstDay(ms){
    try { return new Date((ms || Date.now()) + 9 * 3600 * 1000).toISOString().slice(0, 10); }
    catch (e) { return ''; }
  }

  /* ---- 서버 구분: 데브 서버는 srv:'dev' 로 분리 저장 (54-err 의 envName 과 같은 규칙) ---- */
  function srvName(){
    try {
      if (window.__CA_ENV === 'dev' || window.__CA_ENV === 'prod') return window.__CA_ENV;
      var h = String((typeof location !== 'undefined' && location && location.hostname) || '').toLowerCase();
      if (h.indexOf('crimson-arena-dev') === 0) return 'dev';
    } catch (e) {}
    return 'prod';
  }
  var _srv = srvName();

  /* ---- 전송 가드: 로컬 · 자동화 브라우저 · 미리보기 호스트에서는 절대 보내지 않는다 ---- */
  function allowed(){
    try {
      if (window.__CA_USTAT_DISABLED === true) return false;
      if (typeof navigator !== 'undefined' && navigator && navigator.webdriver === true) return false;
      if (typeof location !== 'undefined' && location){
        if (location.protocol === 'file:') return false;
        var h = String(location.hostname || '').toLowerCase();
        if (!h) return false;
        if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '[::1]') return false;
        if (h.indexOf('preview') >= 0 && h.indexOf('crimson-arena') >= 0) return false;
      }
    } catch (e) {}
    return true;
  }

  function isStandalone(){
    try {
      if (typeof navigator !== 'undefined' && navigator && navigator.standalone === true) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return false;
  }

  /* ---- 유입 환경 1개: ios-safari / ios-insta / ios-kakao / ios-pwa / android / pc ---- */
  function envLabel(){
    try {
      var ua = (navigator && navigator.userAgent) || '';
      var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
      if (ios){
        if (isStandalone()) return 'ios-pwa';
        if (/Instagram|InstaGram/i.test(ua)) return 'ios-insta';
        if (/KAKAOTALK|KakaoTalk/i.test(ua)) return 'ios-kakao';
        return 'ios-safari';
      }
      if (/Android/i.test(ua)) return 'android';
    } catch (e) {}
    return 'pc';
  }

  /* ---- 기기당 랜덤 익명 ID (cg:uid) — 개인정보 아님 · 24자 hex ---- */
  function randId(){
    var hex = '';
    try {
      var arr = new Uint8Array(12);
      if (typeof crypto !== 'undefined' && crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
      else for (var i = 0; i < 12; i++) arr[i] = Math.floor(Math.random() * 256);
      for (var j = 0; j < 12; j++) hex += (arr[j] < 16 ? '0' : '') + arr[j].toString(16);
    } catch (e) {
      hex = (String(Date.now()).slice(-8) + String(Math.random()).slice(2, 10) + '0000000000000000').slice(0, 24);
    }
    return 'u-' + hex.slice(0, 24);
  }
  function uid(){
    var id = '';
    try { id = localStorage.getItem(CFG.UID_KEY) || ''; } catch (e) {}
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)){
      id = randId();
      try { localStorage.setItem(CFG.UID_KEY, id); } catch (e2) {}
    }
    return id;
  }

  /* ---- 로컬 상태 cg:ustat ----
     firstDay(최초 플레이 날 KST) · day(오늘) · dayPlaySec(오늘 플레이 초) · daySends(오늘 전송 횟수 0~2)
     playSec(누적 플레이 초) · pulls(누적 뽑기 수) · did(행동 비트 5종) · lastSendAt · nSends */
  function freshState(){
    return { v: 1, firstDay: '', day: '', dayPlaySec: 0, daySends: 0, playSec: 0, pulls: 0,
             did: { lvup: 0, mail: 0, pull: 0, dungeon: 0, rebirth: 0 }, lastSendAt: 0, nSends: 0 };
  }
  function normalizeState(st){
    var out = freshState();
    if (st && typeof st === 'object'){
      out.firstDay = /^\d{4}-\d{2}-\d{2}$/.test(String(st.firstDay || '')) ? String(st.firstDay) : '';
      out.day = /^\d{4}-\d{2}-\d{2}$/.test(String(st.day || '')) ? String(st.day) : '';
      out.dayPlaySec = Math.max(0, Math.floor(Number(st.dayPlaySec) || 0));
      out.daySends = clampInt(st.daySends, 0, 2);
      out.playSec = Math.max(0, Math.floor(Number(st.playSec) || 0));
      out.pulls = Math.max(0, Math.floor(Number(st.pulls) || 0));
      out.lastSendAt = Math.max(0, Math.floor(Number(st.lastSendAt) || 0));
      out.nSends = Math.max(0, Math.floor(Number(st.nSends) || 0));
      if (st.did && typeof st.did === 'object'){
        for (var i = 0; i < DID_KEYS.length; i++) out.did[DID_KEYS[i]] = st.did[DID_KEYS[i]] ? 1 : 0;
      }
    }
    return out;
  }
  function readState(){
    if (_memory) return _memory;
    var raw = null;
    try { raw = localStorage.getItem(CFG.STATE_KEY); } catch (e) {}
    if (!raw) return freshState();
    try { return normalizeState(JSON.parse(raw)); } catch (e) { return freshState(); }
  }
  function writeState(st){
    try { localStorage.setItem(CFG.STATE_KEY, JSON.stringify(st)); _memory = null; }
    catch (e) { _memory = st; }
  }

  /* 날짜가 바뀌면 오늘 플레이 초·오늘 전송 횟수 초기화 */
  function rollDay(st, today){
    if (!st.firstDay) st.firstDay = today;
    if (st.day !== today){ st.day = today; st.dayPlaySec = 0; st.daySends = 0; }
    return st;
  }

  /* 화면이 보였던 시간을 누적한다 (visible=false 면 지금까지의 시간을 반영하고 멈춘다) */
  function accumulate(st, visibleNow){
    var now = nowMs();
    if (_visibleSince && visibleNow){
      var d = (now - _visibleSince) / 1000;
      if (d > 0 && d < 6 * 3600){ st.playSec += d; st.dayPlaySec += d; }
    }
    _visibleSince = visibleNow ? now : 0;
    return st;
  }

  /* ---- 전송 가드: 하루 최대 1회 + 30분 이상 플레이한 날은 당일 1회 추가(최대 2회) ---- */
  function decideSend(st){
    var sends = Number(st.daySends) || 0;
    if (sends < 1) return { send: true, extra: false, reason: 'first' };
    if (sends === 1 && (Number(st.dayPlaySec) || 0) >= CFG.EXTRA_MIN_SEC) return { send: true, extra: true, reason: 'extra' };
    return { send: false, extra: false, reason: 'done' };
  }

  function markDid(key){
    try {
      var st = readState(); rollDay(st, kstDay());
      if (key && st.did[key] !== 1){ st.did[key] = 1; writeState(st); }
    } catch (e) {}
  }
  function addPulls(n){
    try {
      n = Math.max(0, Math.floor(Number(n) || 0));
      var st = readState(); rollDay(st, kstDay());
      if (n > 0){ st.pulls += n; st.did.pull = 1; }
      else if (st.pulls > 0) st.did.pull = 1;
      writeState(st);
    } catch (e) {}
  }

  function verStr(){
    try { if (typeof PATCH_NOTE_VER === 'string' && PATCH_NOTE_VER) return PATCH_NOTE_VER; } catch (e) {}
    return 'v1.0.15p';
  }

  /* ---- 전송 페이로드 (약 200B · 개인정보 없음) ---- */
  function buildPayload(now){
    now = now || nowMs();
    var st = readState();
    var today = kstDay(now);
    rollDay(st, today);
    var stage = 0, rb = 0, mailSeen = false;
    try {
      if (typeof S !== 'undefined' && S){
        stage = Math.max(0, Math.floor(Math.max(Number(S.stage) || 0, Number(S.maxStage) || 0)));
        rb = Math.max(0, Math.floor(Number(S.rebirths) || 0));
        mailSeen = !!(S.claimedMail && typeof S.claimedMail === 'object' && Object.keys(S.claimedMail).length > 0);
      }
    } catch (e) {}
    var did = [];
    for (var i = 0; i < DID_KEYS.length; i++){
      var k = DID_KEYS[i];
      var on = st.did[k] ? 1 : 0;
      if (k === 'mail' && mailSeen) on = 1;
      if (k === 'rebirth' && rb > 0) on = 1;
      if (k === 'pull' && st.pulls > 0) on = 1;
      if (on) did.push(k);
    }
    var p = {
      uid: uid(),
      firstDay: st.firstDay || today,
      lastDay: today,
      playMin: Math.floor(st.playSec / 60),
      bestStage: stage,
      rebirth: rb,
      pulls: st.pulls,
      env: envLabel(),
      did: did,
      ver: verStr()
    };
    if (_srv === 'dev') p.srv = 'dev';
    return p;
  }

  /* ---- 전송: navigator.sendBeacon 우선, 실패/미지원 시 fetch keepalive ---- */
  function sendPayload(p){
    var body = JSON.stringify(p);
    try {
      if (typeof navigator !== 'undefined' && navigator && typeof navigator.sendBeacon === 'function'){
        /* text/plain 이면 CORS preflight 없이 전송된다 (Worker 는 본문 텍스트를 JSON.parse 해 읽는다) */
        var blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(CFG.WORKER + '/ustat', blob)) return true;
      }
    } catch (e) {}
    try {
      if (typeof fetch === 'function'){
        fetch(CFG.WORKER + '/ustat', {
          method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: body
        }).catch(function(){});
        return true;
      }
    } catch (e2) {}
    return false;
  }

  /* ---- 화면을 나가거나 백그라운드로 갈 때 호출 ---- */
  function handleLeave(){
    if (!allowed()) return false;
    try {
      var now = nowMs();
      var st = readState();
      accumulate(st, false);
      var today = kstDay(now);
      rollDay(st, today);
      var d = decideSend(st);
      if (!d.send){ writeState(st); return false; }
      writeState(st);                                  /* 최신 playSec 를 반영한 뒤 페이로드 생성 */
      var payload = buildPayload(now);
      var ok = sendPayload(payload);
      if (ok){
        st = readState(); rollDay(st, today);
        st.daySends = Math.min(2, (Number(st.daySends) || 0) + 1);
        st.nSends = (Number(st.nSends) || 0) + 1;
        st.lastSendAt = nowMs();
        writeState(st);
      }
      return ok;
    } catch (e) { return false; }
  }

  function visibleNow(){
    try { return !(document.hidden === true || document.visibilityState === 'hidden'); }
    catch (e) { return true; }
  }

  /* 15초마다: 보이는 동안의 플레이 시간 누적 + 날짜 넘어가면 오늘 카운터 초기화 후 저장 */
  function tick(){
    try {
      if (!visibleNow()){ _visibleSince = 0; return; }
      var st = readState();
      accumulate(st, true);
      rollDay(st, kstDay());
      writeState(st);
    } catch (e) {}
  }

  /* ---- 게임 훅: 레벨업 · 뽑기 · 던전 · 윤회 (10-core.js 는 이 스크립트보다 먼저 로드된다) ---- */
  function hookLv(){
    try {
      if (typeof window.setHeroSlotLv !== 'function' || window.setHeroSlotLv.__caUstat) return;
      var orig = window.setHeroSlotLv;
      var wrapped = function(role, lv){
        var before = 0;
        try { if (typeof S !== 'undefined' && S && S.slotLv) before = Number(S.slotLv[role]) || 0; } catch (e) {}
        var res = orig.apply(this, arguments);
        try { if ((Number(res) || 0) > before) markDid('lvup'); } catch (e2) {}
        return res;
      };
      wrapped.__caUstat = true;
      window.setHeroSlotLv = wrapped;
    } catch (e) {}
  }
  function hookResultFn(name, didKey){
    try {
      if (typeof window[name] !== 'function' || window[name].__caUstat) return;
      var orig = window[name];
      var wrapped = function(){
        var res = orig.apply(this, arguments);
        try { if (res && res.ok) markDid(didKey); } catch (e) {}
        return res;
      };
      wrapped.__caUstat = true;
      window[name] = wrapped;
    } catch (e) {}
  }
  function hookPullFn(name){
    try {
      if (typeof window[name] !== 'function' || window[name].__caUstat) return;
      var orig = window[name];
      var wrapped = function(){
        var top = (_pullDepth === 0);
        _pullDepth++;
        try {
          var res = orig.apply(this, arguments);
          if (top && res && res.ok && res.results && res.results.length > 0) addPulls(res.results.length);
          return res;
        } finally { _pullDepth--; }
      };
      wrapped.__caUstat = true;
      window[name] = wrapped;
    } catch (e) {}
  }
  function hookFunctions(){
    hookLv();
    hookResultFn('doRebirth', 'rebirth');
    hookResultFn('startDungeon', 'dungeon');
    hookPullFn('pullHeroes');
    hookPullFn('pullWithTicket');
    hookPullFn('pullMixed10');
    hookPullFn('doFreePull');
  }

  function start(){
    if (_started) return;
    _started = true;
    hookFunctions();
    try {
      var st = readState();
      rollDay(st, kstDay());
      writeState(st);
      _visibleSince = visibleNow() ? nowMs() : 0;
    } catch (e) {}
    try {
      document.addEventListener('visibilitychange', function(){
        try {
          if (document.hidden === true || document.visibilityState === 'hidden') handleLeave();
          else if (visibleNow()) _visibleSince = nowMs();
        } catch (e) {}
      });
      window.addEventListener('pagehide', function(){ handleLeave(); });
      window.addEventListener('pageshow', function(){ try { if (visibleNow() && !_visibleSince) _visibleSince = nowMs(); } catch (e) {} });
      if (typeof setInterval === 'function') setInterval(tick, CFG.TICK_MS);
    } catch (e) {}
  }

  start();

  window.CA_USTAT = {
    allowed: allowed,
    srv: function(){ return _srv; },
    envLabel: envLabel,
    uid: uid,
    state: readState,
    payload: function(now){ return buildPayload(now); },
    decideSend: function(st){ return decideSend(normalizeState(st)); },
    rollDay: function(st, today){ return rollDay(normalizeState(st), today || kstDay()); },
    flush: handleLeave,
    reset: function(){
      try { localStorage.removeItem(CFG.STATE_KEY); } catch (e) {}
      _memory = null;
    },
    EXTRA_MIN_SEC: CFG.EXTRA_MIN_SEC,
    UID_KEY: CFG.UID_KEY,
    STATE_KEY: CFG.STATE_KEY
  };
})();
