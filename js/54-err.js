/* ===== 54-err : 익명 오류·튕김 로그 (POST /err + 200B 브레드크럼 cg:bc) =====
   · 모든 접속 유저의 브라우저에서 익명으로 동작한다. 개인정보(이메일·세이브 코드·토큰)는 보내지 않는다.
   · localStorage 'cg:bc' 에 짧은 한 줄(약 200B)을 10초마다 덮어쓴다 — 누적되지 않는다.
   · pagehide 에서 clean:true 로 표시하고, 다음 부팅 때 직전 cg:bc 가 clean!==true 이고 up>=20초이면
     비정상 종료(crash_restart, iOS WKWebView 강제 리로드 등)로 판정해 직전 상태를 딱 1회 전송한다.
   · window error / unhandledrejection 도 같은 /err 로 전송한다 (세션당 최대 5회 · 같은 오류 5분 중복 드롭).
   · v1.0.11 — env 필드: 본 서버(crimson-arena-rpg)는 env:"prod", 데브 서버(crimson-arena-dev)는 env:"dev" 로 태그해
     Worker 가 본/데브 로그를 분리 저장한다. localhost · file: · navigator.webdriver === true · 미리보기 호스트는 전송하지 않는다. */
(function(){
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var CFG = {
    WORKER: 'https://crimson-arena-sync.bret1104.workers.dev',
    BC_KEY: 'cg:bc',
    WRITE_MS: 10000,          /* 10초 스로틀 — 자동 저장 시점과 별개로 덮어쓰기만 */
    MAX_SENDS: 5,             /* 세션당 최대 5회 전송 */
    CRASH_MIN_UP: 20,         /* 직전 세션 20초 이상 살아 있었을 때만 튕김 판정 */
    DEDUPE_MS: 300000         /* 같은 오류 5분 중복 드롭 */
  };
  var _bootAt = Date.now();
  var _lastWriteAt = 0;
  var _sends = 0;
  var _lastSig = {};
  var _actions = [];
  var _clean = false;
  var _started = false;
  var _sk = [];            /* 최근 발동 스킬 3개 (이름 · 궁:id) */
  var _lastEventWriteAt = 0;
  var _bg = (typeof document !== 'undefined' && document.hidden === true) ? 1 : 0;   /* v1.0.9 — 백그라운드(화면 숨김) 상태 1 · 플레이 중 0 */

  /* ---- v1.0.11 — 환경 태그: 데브 서버(crimson-arena-dev*)는 dev, 그 외 본 서버는 prod ---- */
  function envName(){
    try {
      if (window.__CA_ENV === 'dev' || window.__CA_ENV === 'prod') return window.__CA_ENV;
      var h = String((typeof location !== 'undefined' && location && location.hostname) || '').toLowerCase();
      if (h.indexOf('crimson-arena-dev') === 0) return 'dev';
    } catch (e) {}
    return 'prod';
  }
  var _env = envName();

  /* ---- 전송 가드: 로컬 · 자동화 브라우저 · 미리보기 호스트에서는 절대 보내지 않는다 (데브 서버는 env:dev 로 전송) ---- */
  function allowed(){
    try {
      if (window.__CA_ERR_DISABLED === true) return false;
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

  function standaloneFlag(){
    try {
      if (typeof navigator !== 'undefined' && navigator && navigator.standalone === true) return 1;
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return 1;
    } catch (e) {}
    return 0;
  }

  function uaSummary(){
    try {
      var ua = (navigator && navigator.userAgent) || '';
      var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
      var os = ios ? 'iOS' : (/Android/.test(ua) ? 'Android' : (/Windows/.test(ua) ? 'Windows' : (/Macintosh/.test(ua) ? 'Mac' : 'Other')));
      if (ios){
        var m = ua.match(/OS (\d+)[_.](\d+)/);
        if (m) os = 'iOS ' + m[1] + '.' + m[2];
      }
      var br = /CriOS/.test(ua) ? 'Chrome' : (/FxiOS/.test(ua) ? 'Firefox' : (/EdgiOS|Edg\//.test(ua) ? 'Edge' :
        (/Safari/.test(ua) && !/Chrome|Chromium/.test(ua) ? 'Safari' : (/Chrome/.test(ua) ? 'Chrome' : (/Firefox/.test(ua) ? 'Firefox' : 'Web')))));
      if (ios && standaloneFlag()) br += ' PWA';
      return (os + ' ' + br).slice(0, 40);
    } catch (e) { return 'Unknown'; }
  }

  function viewportStr(){
    try { return (window.innerWidth || 0) + 'x' + (window.innerHeight || 0); } catch (e) { return ''; }
  }

  function upSec(){
    return Math.max(0, Math.round((Date.now() - _bootAt) / 1000));
  }

  function stateInfo(){
    var st = 0, rb = 0, md = '';
    try {
      if (typeof S !== 'undefined' && S){
        st = Math.max(0, Math.floor(Number(S.stage) || 0));
        rb = Math.max(0, Math.floor(Number(S.rebirths) || 0));
      }
    } catch (e) {}
    try { md = (typeof _modalKind !== 'undefined' && _modalKind) ? String(_modalKind) : ''; } catch (e) {}
    return { st: st, rb: rb, md: md.slice(0, 24) };
  }

  /* ---- 튕김 원인 특정용 경량 진단 필드: 이펙트 ON · BGM ON · 클라우드 동기화 횟수 · 최근 스킬 3개 ---- */
  function extraInfo(){
    var fx = null, bgm = null, sync = 0;
    try {
      if (typeof S !== 'undefined' && S){
        fx = (S.fx === false) ? 0 : 1;
        bgm = (S.bgm === false) ? 0 : 1;
      }
    } catch (e) {}
    try { sync = Math.max(0, Math.floor(Number(window.__caSyncN) || 0)); } catch (e) {}
    return { fx: fx, bgm: bgm, sync: sync, sk: _sk.slice(-3) };
  }

  function noteSkill(name){
    try {
      name = String(name || '').slice(0, 16);
      if (!name) return;
      if (_sk.length && _sk[_sk.length - 1] === name) return;
      _sk.push(name);
      if (_sk.length > 3) _sk.shift();
      writeBcEvent();
    } catch (e) {}
  }

  /* ---- ~250B 브레드크럼: 고정 키 cg:bc 에 한 줄만 덮어쓴다 ---- */
  function buildBc(clean){
    var si = stateInfo(), ex = extraInfo();
    return { t: Date.now(), up: upSec(), st: si.st, rb: si.rb, md: si.md,
             act: _actions.slice(-5), sa: standaloneFlag(), vp: viewportStr(), clean: clean ? 1 : 0,
             fx: ex.fx, bgm: ex.bgm, sync: ex.sync, sk: ex.sk, bg: _bg };
  }

  function writeBc(force){
    if (!allowed()) return;
    var now = Date.now();
    if (!force && _lastWriteAt && (now - _lastWriteAt) < CFG.WRITE_MS) return;
    _lastWriteAt = now;
    try { localStorage.setItem(CFG.BC_KEY, JSON.stringify(buildBc(_clean))); } catch (e) {}
  }

  /* 행동·스킬·모달 전환은 바로 반영 — 튕김 직전 상태를 놓치지 않도록
     v1.0.15 — 1.5초 스로틀을 120ms + 예약 플러시로 낮췄다. 탭을 연달아 눌러도(예: 원정→강화→모집)
     마지막 탭 클릭까지 cg:bc 에 남아, 다음 튕김 로그의 '직전 행동'이 실제 마지막 행동과 일치한다. */
  var _bcEventT = 0;
  function writeBcEvent(){
    var now = Date.now();
    var wait = 120 - (now - _lastEventWriteAt);
    if (wait <= 0){
      _lastEventWriteAt = now;
      writeBc(true);
      return;
    }
    if (!_bcEventT && typeof setTimeout === 'function'){
      _bcEventT = setTimeout(function(){
        _bcEventT = 0;
        _lastEventWriteAt = Date.now();
        writeBc(true);
      }, wait);
    }
  }

  function noteAction(a){
    try {
      a = String(a || '').slice(0, 16);
      if (!a) return;
      if (_actions.length && _actions[_actions.length - 1] === a) return;
      _actions.push(a);
      if (_actions.length > 5) _actions.shift();
      writeBcEvent();
    } catch (e) {}
  }

  function send(obj){
    if (!allowed()) return;
    if (!obj || !obj.kind) return;
    if (_sends >= CFG.MAX_SENDS) return;
    var msg = String(obj.msg == null ? '' : obj.msg).replace(/\s+/g, ' ').trim().slice(0, 160);
    var src = String(obj.src == null ? '' : obj.src).replace(/\s+/g, ' ').trim().slice(0, 80);
    var sg = obj.kind + '|' + msg + '|' + src + '|' + (Number(obj.line) || 0);
    var now = Date.now();
    if (_lastSig[sg] && (now - _lastSig[sg]) < CFG.DEDUPE_MS) return;
    _lastSig[sg] = now;
    _sends++;
    var si = stateInfo();
    var ex = extraInfo();
    var body = {
      kind: obj.kind,
      env: _env,
      msg: msg,
      src: src,
      line: Math.max(0, Math.floor(Number(obj.line) || 0)),
      ua: uaSummary(),
      standalone: standaloneFlag() === 1,
      viewport: viewportStr(),
      stage: Number(obj.stage) || si.st || 0,
      rebirth: Number(obj.rebirth) || si.rb || 0,
      modal: String(obj.modal != null ? obj.modal : si.md).slice(0, 24),
      uptimeSec: (obj.uptimeSec != null) ? Math.max(0, Math.floor(Number(obj.uptimeSec) || 0)) : upSec(),
      actions: (Array.isArray(obj.actions) ? obj.actions : _actions).slice(-5),
      fx: (obj.fx != null) ? obj.fx : ex.fx,
      bgm: (obj.bgm != null) ? obj.bgm : ex.bgm,
      sync: (obj.sync != null) ? Math.max(0, Math.floor(Number(obj.sync) || 0)) : ex.sync,
      sk: Array.isArray(obj.sk) ? obj.sk.slice(-3) : ex.sk,
      bg: (obj.bg !== undefined) ? obj.bg : _bg,   /* v1.0.9 — 1=백그라운드 종료 · 0=플레이 중 튕김 · null=과거 로그 */
      at: now
    };
    try {
      if (typeof fetch !== 'function') return;
      fetch(CFG.WORKER + '/err', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).catch(function(){});
    } catch (e) {}
  }

  /* ---- 부팅: 직전 cg:bc 가 clean!==true && up>=20초 → 비정상 종료(튕김)로 판정 ---- */
  function checkCrashRestart(){
    if (!allowed()) return;
    var prev = null;
    try {
      var raw = localStorage.getItem(CFG.BC_KEY);
      if (raw) prev = JSON.parse(raw);
    } catch (e) { prev = null; }
    if (prev && prev.clean !== true && prev.clean !== 1 && (Number(prev.up) || 0) >= CFG.CRASH_MIN_UP){
      send({ kind: 'crash_restart', msg: '', src: '', line: 0,
             stage: Number(prev.st) || 0, rebirth: Number(prev.rb) || 0,
             modal: String(prev.md || ''), uptimeSec: Number(prev.up) || 0,
             actions: Array.isArray(prev.act) ? prev.act : [],
             fx: (prev.fx != null ? prev.fx : null), bgm: (prev.bgm != null ? prev.bgm : null),
             sync: (prev.sync != null ? Number(prev.sync) || 0 : 0),
             sk: Array.isArray(prev.sk) ? prev.sk : [],
             bg: (prev.bg != null ? (Number(prev.bg) ? 1 : 0) : null) });
    }
    /* 다음 부팅에서 중복 판정되지 않도록 clean:true 로 덮어쓴 뒤, 이번 세션 추적을 시작한다 */
    _clean = true;  writeBc(true);
    _clean = false; writeBc(true);
  }

  /* ---- 행동 기록 (최근 5개: data-act 클릭 · 모달 전환) ---- */
  /* 최근 발동 스킬 추적 — 영웅 고유 스킬(skillHit 의 sk.name) · 궁극기(castUlt id) */
  function hookSkillTrace(){
    try {
      if (typeof window.skillHit === 'function' && !window.skillHit.__caErrWrapped){
        var _sh = window.skillHit;
        window.skillHit = function(amount, sk, col, opts){
          try { if (sk && sk.name) noteSkill(sk.name); } catch (e) {}
          return _sh.apply(this, arguments);
        };
        window.skillHit.__caErrWrapped = true;
      }
      if (typeof window.castUlt === 'function' && !window.castUlt.__caErrWrapped){
        var _cu = window.castUlt;
        window.castUlt = function(id, auto){
          try { noteSkill('궁:' + id); } catch (e) {}
          return _cu.apply(this, arguments);
        };
        window.castUlt.__caErrWrapped = true;
      }
    } catch (e) {}
  }

  function hookActions(){
    try {
      document.addEventListener('click', function(e){
        try {
          var t = e && e.target;
          var el = t && t.closest ? t.closest('[data-act]') : null;
          if (!el) return;
          var act = el.getAttribute('data-act') || '';
          if (!act) return;
          var extra = el.getAttribute('data-kind') || el.getAttribute('data-tab') || el.getAttribute('data-id') || '';
          noteAction('u:' + act + (extra ? ':' + extra : ''));
        } catch (e2) {}
      }, true);
      /* 모달이 열리고 닫히는 순간도 행동으로 남긴다 */
      if (typeof window.openModal === 'function' && !window.openModal.__caErrWrapped){
        var _origOpen = window.openModal;
        window.openModal = function(html, kind){
          try { noteAction('m:' + String(kind || 'modal').slice(0, 12)); } catch (e) {}
          return _origOpen.apply(this, arguments);
        };
        window.openModal.__caErrWrapped = true;
      }
    } catch (e) {}
  }

  function hookErrors(){
    try {
      window.addEventListener('error', function(ev){
        try {
          if (!ev) return;
          if (!ev.message && !ev.filename) return;          /* 리소스 로드 실패 이벤트는 제외 */
          send({ kind: 'js_error', msg: ev.message || 'Script error', src: ev.filename || '', line: ev.lineno || 0 });
        } catch (e) {}
      });
      window.addEventListener('unhandledrejection', function(ev){
        try {
          var r = ev && ev.reason;
          var msg = (r && typeof r === 'object' && r.message) ? r.message : String(r == null ? 'unhandledrejection' : r);
          send({ kind: 'rejection', msg: msg, src: '', line: 0 });
        } catch (e) {}
      });
    } catch (e) {}
  }

  function hookLifecycle(){
    try {
      window.addEventListener('pagehide', function(){
        _clean = true;
        writeBc(true);
      });
      window.addEventListener('load', function(){ writeBc(true); });
      /* v1.0.9 — 화면이 숨겨지면 즉시 bg:1, 돌아오면 즉시 bg:0 을 브레드크럼에 기록 (백그라운드 종료 vs 플레이 중 튕김 구분) */
      document.addEventListener('visibilitychange', function(){
        try {
          _bg = (document.hidden === true) ? 1 : 0;
          writeBc(true);
        } catch (e) {}
      });
      if (typeof setInterval === 'function'){
        setInterval(function(){
          try { if (!document.hidden) writeBc(false); } catch (e) {}
        }, CFG.WRITE_MS);
      }
    } catch (e) {}
  }

  function start(){
    if (_started) return;
    _started = true;
    checkCrashRestart();
    hookErrors();
    hookActions();
    hookSkillTrace();
    hookLifecycle();
    writeBc(true);
  }

  start();                       /* 스크립트 로드 즉시 — 직전 cg:bc 를 덮어쓰기 전에 튕김 판정부터 한다 */
  /* 부팅(boot) 후 S 가 준비되면 스테이지·윤회 수를 반영해 한 번 더 기록 */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ writeBc(true); });
  window.addEventListener('load', function(){ writeBc(true); });

  window.CA_ERR = {
    allowed: allowed,
    env: function(){ return _env; },
    breadcrumb: function(){ try { return JSON.parse(localStorage.getItem(CFG.BC_KEY) || 'null'); } catch (e) { return null; } },
    sendTest: function(){ send({ kind: 'js_error', msg: 'manual-test', src: 'ca-err-test', line: 0 }); },
    actions: function(){ return _actions.slice(); }
  };
})();
