/* ===== 45-rank : 🏆 TOP 20 랭킹 (v1.0.17 후보 · 웹 전용 · 2026-12-27 #1434 계정 통합) =====
   @챗지피티 #299 `js/45-rank.js` 기반 + 피클 통합 보완본.
   · API: Cloudflare Worker + D1 — 게스트 `GET /rank?uid=<cg:uid>` · `POST /rank { uid, nick, maxStage, maxRebirth }`
       2026-12-27(#1434) 로그인 상태(52-cloud.js CA_CLOUD)면 `Authorization: Bearer <Google ID 토큰 또는 30일 세션 토큰>` 을
       함께 보내 Worker 가 서버에서 검증한 계정 키로 조회·저장한다(계정 키는 서버가 정하고 응답에 uid 를 내려주지 않는다).
       기기 익명 uid(cg:uid)는 그대로 함께 보내 로그인 첫 제출 때만 이 기기의 익명 기록을 승계한다.
       GET  → { ok:true, board:[{rank,nick,maxStage,maxRebirth}], me:{rank,nick,maxStage,maxRebirth}|null }
       POST → { ok:true, saved|unchanged|dropped, rank, entry }
   · localStorage: `cg:uid`(24자 hex · 54b-ustat 과 공유) · `cg:rank-nick` · `cg:rank-last:<uid>`(60초 쿨다운) · `cg:rank-best`(통산 최고 층)
       계정 모드는 `cg:rank-nick@a<해시>` · `cg:rank-last@a<해시>` · `cg:rank-best@a<해시>` 로 분리(로그아웃·계정 전환 시 섞이지 않음)
   · 클라 정책: 1.8초 debounce · 60초 쿨다운 · 5분 조회 캐시 · textContent 만 사용(XSS 0) ·
     AbortSignal.timeout(8000) · 오프라인(onLine=false)에서는 보내지 않고 online 이벤트에 재시도
   · ⚠️ 기록(POST) 가드 — 로컬(localhost · 127.0.0.1 · 0.0.0.0 · ::1 · file:) · 자동화(navigator.webdriver) ·
     데브/프리뷰 호스트에서는 운영 D1 로 테스트 기록이 오염되지 않도록 POST 를 보내지 않는다 (ustat.js 와 같은 규칙).
     · GET 조회는 어느 환경에서도 동작한다 (읽기 전용).
     · Playwright mock 검증처럼 일부러 POST 를 확인해야 할 때만 `window.__CA_RANK_TEST = true` 로 허용.
   · 공개 진입점: window.openRankModal() · window.closeRankModal() · window.rankRecordChanged(S) · window.caRank
   · 호출 훅(소스): 30-battle.js 보스/일반 격파로 S.maxStage 가 실제로 올랐을 때 · 10-core.js doRebirth() 완료 직후 ·
     이 파일에서 window load(초기 세이브 로드 완료) 후 1회 · 닉네임 저장 클릭 시. */
(function(){
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var API_PROD = 'https://crimson-arena-sync.bret1104.workers.dev/rank';
  var API_DEV = 'https://crimson-arena-sync-dev.bret1104.workers.dev/rank';   /* DEV(호스트 crimson-arena-dev) 전용 격리 Worker·DEV D1 */
  /* 2026-12-27 — DEV 서버는 운영 D1 과 분리된 DEV Worker 로 보낸다(운영 랭킹 데이터 무접촉). */
  function apiEndpoint(){
    try {
      var h = String((typeof location !== 'undefined' && location && location.hostname) || '').toLowerCase();
      if (h.indexOf('crimson-arena-dev') === 0) return API_DEV;
    } catch (e) {}
    return API_PROD;
  }
  var API = apiEndpoint();
  var DEBOUNCE_MS = 1800;        /* 기록 변경 → 전송 대기 (연속 격파 묶음) */
  var COOLDOWN_MS = 60000;       /* 서버 쿨다운과 같은 60초 (같은 uid 하루 쓰기 절약) */
  var CACHE_TTL_MS = 300000;     /* 5분 조회 캐시 */
  var TIMEOUT_MS = 8000;
  var UID_KEY = 'cg:uid', LAST_PREFIX = 'cg:rank-last:';

  var L = null;
  try { L = window.localStorage; } catch (e) { L = null; }
  function lsGet(k){ try { return L ? L.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v){ try { if (L) L.setItem(k, String(v)); } catch (e) {} }
  function lsDel(k){ try { if (L) L.removeItem(k); } catch (e) {} }

  /* ---- 익명 uid (cg:uid 24자 hex 생성/재사용 — 54b-ustat 의 'u-'+hex 도 그대로 인정) ---- */
  function randHex24(){
    var hex = '';
    try {
      var arr = new Uint8Array(12);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
      else for (var i = 0; i < 12; i++) arr[i] = Math.floor(Math.random() * 256);
      for (var j = 0; j < 12; j++) hex += (arr[j] < 16 ? '0' : '') + arr[j].toString(16);
    } catch (e) {
      hex = (String(Date.now()).slice(-8) + String(Math.random()).slice(2, 10) + '0000000000000000').slice(0, 24);
    }
    return hex.slice(0, 24);
  }
  var uid = lsGet(UID_KEY) || '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(uid)){ uid = randHex24(); lsSet(UID_KEY, uid); }

  function nickLen(s){ try { return Array.from(String(s == null ? '' : s)).length; } catch (e) { return String(s == null ? '' : s).length; } }
  function validNick(v){ var n = nickLen(v); return n >= 1 && n <= 12; }

  /* ---- 2026-12-27(#1434) 계정(로그인) 랭킹 정체성 ----
     · 52-cloud.js(CA_CLOUD) 가 로그인 상태면 기기 익명 cg:uid 대신 서버가 검증한 계정 키로 읽고 쓴다(토큰은 Authorization Bearer).
       기기 uid(cg:uid)는 그대로 두고 로그인 첫 제출에 함께 보내 이 기기의 익명 기록 승계 후보로만 쓴다.
     · 비로그인(게스트)은 지금까지처럼 cg:uid 로 저장한다.
     · 로그인 세션이 만료돼 토큰이 없으면(pending) 게스트로 저장하지 않고 보류한다.
     · 로그아웃 · 다른 계정 전환 시 캐시 · 닉네임 · 쿨다운 · 예약 제출 · 대기 중인 게임 상태를 모두 분리한다. */
  var ident = { mode: 'guest', sub: '', acct: '' };
  var identSeq = 0;                 /* 늦게 도착한 이전 계정 응답을 무시하기 위한 세대 번호 */
  var nickHeld = false;             /* 계정 닉네임을 기기에 저장한 적이 없어 서버 me.nick 확인이 필요한 상태 */
  var nickCheck = 0;                /* 0=필요 · 1=확인중 · 2=확인됨 */
  var nick = '';
  var NICK_KEY = 'cg:rank-nick', LAST_KEY = LAST_PREFIX + uid, BEST_KEY = 'cg:rank-best';

  function cloudStat(){
    try { return (window.CA_CLOUD && typeof window.CA_CLOUD.state === 'function') ? window.CA_CLOUD.state() : null; } catch (e) { return null; }
  }
  function cloudToken(){
    try { return (typeof caCloudAuthToken === 'function') ? String(caCloudAuthToken() || '') : ''; } catch (e) { return ''; }
  }
  function hashKey(s){
    var h = 5381, str = String(s || '');
    for (var i = 0; i < str.length; i++) h = (((h << 5) + h) ^ str.charCodeAt(i)) >>> 0;
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function readIdentity(){
    var cs = cloudStat();
    if (cs && cs.linked && cs.sub){
      var sub = String(cs.sub);
      if (cs.valid) return { mode: 'account', sub: sub, acct: hashKey(sub) };
      return { mode: 'pending', sub: sub, acct: hashKey(sub) };
    }
    return { mode: 'guest', sub: '', acct: '' };
  }
  function applyIdentity(){
    var next = readIdentity();
    var changed = (next.mode !== ident.mode || next.acct !== ident.acct);
    ident = next;
    if (ident.mode === 'guest'){
      NICK_KEY = 'cg:rank-nick'; LAST_KEY = LAST_PREFIX + uid; BEST_KEY = 'cg:rank-best';
      var gn = String(lsGet(NICK_KEY) || '').trim();
      nick = validNick(gn) ? gn : ('용사-' + uid.slice(0, 4));
      nickHeld = false;
    } else {
      NICK_KEY = 'cg:rank-nick@a' + ident.acct; LAST_KEY = 'cg:rank-last@a' + ident.acct; BEST_KEY = 'cg:rank-best@a' + ident.acct;
      var an = String(lsGet(NICK_KEY) || '').trim();
      var gnick = String(lsGet('cg:rank-nick') || '').trim();
      if (validNick(an)){ nick = an; nickHeld = false; }
      else { nick = validNick(gnick) ? gnick : ('용사-' + ident.acct.slice(-4)); nickHeld = true; }
    }
    if (changed) nickCheck = 0;
  }
  function authHeaders(extra){
    var h = extra || {};
    if (ident.mode === 'account'){
      var t = cloudToken();
      if (t) h['Authorization'] = 'Bearer ' + t;
    }
    return h;
  }
  function storeSession(d){
    if (!d || (!d.sessionToken && !d.sessionExp)) return;
    try { if (typeof caCloudStoreSession === 'function') caCloudStoreSession(d); } catch (e) {}
  }
  function cloudBusy(){
    var cs = cloudStat();
    if (!cs || !cs.linked) return false;
    return !!(cs.checkPending || cs.pending || cs.busy || cs.hold);
  }
  function notifyAuthExpired(){
    try { if (typeof caCloudAuthExpiredReset === 'function'){ caCloudAuthExpiredReset(); return; } } catch (e) {}
    identityChanged();
  }
  function identityChanged(){
    identSeq++;
    try { clearTimeout(timer); } catch (e) {}
    timer = 0; busy = false; dirty = false; loading = false; nickPending = false; nickCheck = 0;
    cache = null; cacheAt = 0; state = null;
    applyIdentity();
    if (modalOpen){ draw(null, 'loading'); load(true); }
    var s = stateFromGame();
    if (s) queue(s);
  }
  applyIdentity();   /* 초기: 52-cloud.js 로드 전이면 게스트, 로그인 상태면 52-cloud.js 가 identityChanged() 로 전환 */

  /* ---- 상태 ---- */
  var state = null;                 /* 마지막 rankRecordChanged(S) 로 받은 세이브 상태 */
  var timer = 0, busy = false, dirty = false;
  var cache = null, cacheAt = 0;    /* 마지막 GET 결과 · 시각 (5분 캐시) */
  var loading = false;
  var nickPending = false;          /* 닉네임 저장 요청의 인라인 피드백 대기 */
  var modalOpen = false;

  /* ---- 운영 D1 오염 방지: POST 허용 판정 (ustat.js allowed() 와 같은 로컬/자동화 가드) ---- */
  function postAllowed(){
    try {
      if (window.__CA_RANK_TEST === true) return true;        /* Playwright mock 검증 전용 */
      if (window.__CA_RANK_OFF === true) return false;
      if (typeof navigator !== 'undefined' && navigator && navigator.webdriver === true) return false;
      if (typeof location !== 'undefined' && location){
        if (location.protocol === 'file:') return false;
        var h = String(location.hostname || '').toLowerCase();
        if (!h) return false;
        if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '[::1]') return false;
        if (h.indexOf('crimson-arena-dev') === 0) return false;
        if (h.indexOf('preview') >= 0 && h.indexOf('crimson-arena') >= 0) return false;
      }
    } catch (e) { return false; }
    return true;
  }
  function online(){
    try { return !(typeof navigator !== 'undefined' && navigator && navigator.onLine === false); } catch (e) { return true; }
  }

  /* ---- fetch 헬퍼 (AbortSignal.timeout(8000)) ---- */
  function req(url, opts){
    opts = opts || {};
    if (typeof window.fetch !== 'function') return Promise.reject(new Error('no_fetch'));
    try {
      if (opts.signal === undefined && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'){
        opts.signal = AbortSignal.timeout(TIMEOUT_MS);
      }
    } catch (e) {}
    return window.fetch(url, opts).then(function(r){
      if (!r || !r.ok){ var err = new Error('rank_http_' + (r ? r.status : 0)); err.status = r ? r.status : 0; throw err; }
      return r.json();
    });
  }

  function $(sel){ return document.querySelector(sel); }
  function numTxt(v){ v = Number(v); return isFinite(v) ? String(Math.floor(v)) : '-'; }

  /* ---- 표 그리기 (전부 textContent — 닉네임 XSS 0) ----
     td 는 table-cell 그대로 두고, 순위 배지는 td 안쪽 span.rank-badge 로 넣는다 (1~3위 금/은/동). */
  function buildRow(x, opts){
    x = x || {}; opts = opts || {};
    var rank = Math.max(1, Math.floor(Number(x.rank) || (opts.index != null ? opts.index + 1 : 1)));
    var tr = document.createElement('tr');
    tr.className = 'rank-row' + (opts.me ? ' me' : '');

    var tdRank = document.createElement('td');
    tdRank.className = 'rank-pos';
    var badge = document.createElement('span');
    badge.className = 'rank-badge' + (rank === 1 ? ' gold' : (rank === 2 ? ' silver' : (rank === 3 ? ' bronze' : '')));
    badge.textContent = String(rank);
    tdRank.appendChild(badge);
    tr.appendChild(tdRank);

    var tdNick = document.createElement('td');
    tdNick.className = 'rank-nick';
    tdNick.textContent = (x.nick == null || x.nick === '') ? '-' : String(x.nick);
    tr.appendChild(tdNick);

    var tdStage = document.createElement('td');
    tdStage.className = 'rank-stage';
    tdStage.textContent = (x.maxStage == null) ? '-' : (numTxt(x.maxStage) + '층');
    tr.appendChild(tdStage);

    var tdReb = document.createElement('td');
    tdReb.className = 'rank-reb';
    tdReb.textContent = (x.maxRebirth == null) ? '-' : (numTxt(x.maxRebirth) + '회');
    tr.appendChild(tdReb);

    return tr;
  }
  function msgRow(text){
    var tr = document.createElement('tr');
    var td = document.createElement('td');
    td.className = 'loading-text';
    td.colSpan = 4;
    td.textContent = String(text);
    tr.appendChild(td);
    return tr;
  }
  function draw(d, mode){
    var body = $('#rank-table-body');
    if (body){
      while (body.firstChild) body.removeChild(body.firstChild);
      var list = (d && d.board && d.board.length) ? d.board.slice(0, 20) : [];
      if (list.length){
        var meRank = (d && d.me) ? Number(d.me.rank) : 0;
        for (var i = 0; i < list.length; i++){
          var x = list[i] || {};
          var rk = Number(x.rank) || (i + 1);
          body.appendChild(buildRow({ rank: rk, nick: x.nick, maxStage: x.maxStage, maxRebirth: x.maxRebirth },
                                    { index: i, me: meRank > 0 && rk === meRank }));
        }
      } else if (mode === 'loading'){
        body.appendChild(msgRow('랭킹 불러오는 중...'));
      } else if (mode === 'error' || !d){
        body.appendChild(msgRow('랭킹을 불러올 수 없습니다. 잠시 후 다시 열어 주십시오.'));
      } else {
        body.appendChild(msgRow('아직 기록이 없습니다. 첫 번째 전설에 도전해 보십시오!'));
      }
    }
    var info = $('#my-rank-card .my-rank-info');
    if (info){
      if (mode === 'loading' && !d) info.textContent = '내 순위 불러오는 중...';
      else if (d && d.me) info.textContent = '내 순위 ' + numTxt(d.me.rank) + '위 · 최고 ' + numTxt(d.me.maxStage) + '층 · 윤회 ' + numTxt(d.me.maxRebirth) + '회';
      else if (d) info.textContent = '아직 내 기록이 없습니다 — 보스를 격파하면 순위가 등록됩니다';
      else info.textContent = '내 순위를 불러올 수 없습니다';
    }
  }

  function setNickMsg(text, kind){
    var el = $('#rank-nick-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'rank-nick-msg' + (kind ? ' ' + kind : '');
  }

  /* ---- 조회 (GET · 5분 캐시) ---- */
  function load(force){
    if (!force && cache && (Date.now() - cacheAt) < CACHE_TTL_MS){ draw(cache); return Promise.resolve(cache); }
    if (loading) return Promise.resolve(cache);
    loading = true;
    if (!cache) draw(null, 'loading');
    var seq = identSeq;
    /* 게스트만 ?uid= 를 붙인다. 로그인(account)은 Authorization 토큰으로 서버가 계정 키를 정하고, pending 은 공개 보드만 읽는다. */
    var qs = (ident.mode === 'guest') ? ('?uid=' + encodeURIComponent(uid)) : '';
    return req(API + qs, { method: 'GET', cache: 'no-store', headers: authHeaders() })
      .then(function(d){
        if (seq !== identSeq) return null;
        if (!d || d.ok !== true) throw new Error('rank_bad');
        storeSession(d);
        cache = d; cacheAt = Date.now();
        /* 로컬에 닉네임을 저장한 적이 없다면 서버 닉네임을 이어받아 입력칸에 반영 (재설치·기기 변경 대비) */
        try {
          if (!lsGet(NICK_KEY) && d.me && validNick(d.me.nick)){
            nick = String(d.me.nick); lsSet(NICK_KEY, nick);
            if (ident.mode === 'account') nickHeld = false;
            var inp = $('#rank-nick-input'); if (inp && !nickPending) inp.value = nick;
          }
        } catch (e) {}
        draw(d);
        return d;
      })
      .catch(function(err){
        if (seq !== identSeq) return null;
        /* 계정 토큰이 서버에서 거부(401)되면 게스트로 위장하지 않는다 — 인증 해제(pending)로 바꾸고 공개 보드만 다시 읽는다 */
        if (ident.mode === 'account' && err && err.status === 401){
          notifyAuthExpired();
          if (seq === identSeq){ applyIdentity(); if (modalOpen) return load(true); }
          return null;
        }
        if (!cache) draw(null, 'error');
        return null;
      })
      .then(function(r){ if (seq === identSeq) loading = false; return r; });
  }

  /* ---- 기록 제출 (POST · 1.8초 debounce · 60초 쿨다운) ---- */
  function noteBest(s){
    try {
      /* S.stage 는 '다음에 도전할 층'(격파 직후 cleared+1) 일 수 있어 통산 최고 층에는 쓰지 않는다 —
         실제로 격파한 누적 최고(S.maxStage · S.mile · S.lifetimeMaxStage)만 통산 최고(cg:rank-best)로 기록한다. */
      var mx = Math.max(Number(s && s.maxStage) || 0, Number(s && s.mile) || 0, Number(s && s.lifetimeMaxStage) || 0);
      var best = Number(lsGet(BEST_KEY) || 0);
      if (mx > best) lsSet(BEST_KEY, Math.floor(mx));
    } catch (e) {}
  }
  function payloadFrom(s){
    s = s || state || {};
    noteBest(s);
    /* 윤회하면 S.maxStage 가 시작 층으로 초기화되므로, 통산 최고 층(lifetimeMaxStage · cg:rank-best · S.mile)을 함께 최댓값으로 보낸다.
       → 서버의 "같은 최고 층 + 윤회 증가" 개선 판정이 윤회 후에도 정상 동작한다. */
    var mx = Math.max(Number(s.stage) || 0, Number(s.maxStage) || 0, Number(s.mile) || 0, Number(s.lifetimeMaxStage) || 0, Number(lsGet(BEST_KEY) || 0), 1);
    return {
      uid: uid,
      nick: nick,
      maxStage: Math.floor(mx),
      maxRebirth: Math.max(0, Math.floor(Number(s.rebirths) || 0))
    };
  }
  function queue(s){
    if (s) state = s;
    if (!state){
      try { if (window.GAME && typeof window.GAME.state === 'function') state = window.GAME.state(); } catch (e) {}
    }
    if (!state) return false;
    noteBest(state);
    dirty = true;
    try { clearTimeout(timer); } catch (e) {}
    timer = setTimeout(flush, DEBOUNCE_MS);
    return true;
  }
  /* ---- 계정 닉네임 확인 (로컬에 계정 닉네임이 없을 때만 1회 GET) — 서버 계정 기록이 있으면 그 닉네임을 이어받는다 ---- */
  function ensureAccountNick(){
    if (nickCheck === 1) return;
    nickCheck = 1;
    var seq = identSeq;
    req(API, { method: 'GET', cache: 'no-store', headers: authHeaders() })
      .then(function(d){
        if (seq !== identSeq) return;
        nickCheck = 2;
        if (d && d.ok === true){ storeSession(d); cache = d; cacheAt = Date.now(); }
        if (d && d.me && validNick(d.me.nick) && !lsGet(NICK_KEY)){
          nick = String(d.me.nick); lsSet(NICK_KEY, nick);
          var inp = $('#rank-nick-input'); if (inp && !nickPending) inp.value = nick;
        }
        nickHeld = false;   /* 서버 계정 기록이 없으면 이 기기의 게스트 닉네임 후보로 첫 저장 */
        flush();
      })
      .catch(function(err){
        if (seq !== identSeq) return;
        nickCheck = 0;
        if (err && err.status === 401 && ident.mode === 'account'){ notifyAuthExpired(); return; }
        try { clearTimeout(timer); } catch (e) {}
        timer = setTimeout(flush, 2000);
      });
  }

  function flush(){
    if (busy || !dirty || !state) return;
    if (!online()) return;                              /* 오프라인 — online 이벤트에서 queue() 재시도 */
    if (!postAllowed()){
      /* 로컬 · 자동화 환경: 운영 D1 로 보내지 않는다 (닉네임 등 로컬 저장만 유지) */
      dirty = false;
      if (nickPending){ nickPending = false; setNickMsg('로컬 · 테스트 환경이라 서버 전송을 건너뛰었습니다', 'warn'); }
      return;
    }
    /* 로그인 세션 만료(pending) · 클라우드 세이브 확인/적용 중에는 제출을 보류한다 (게스트 저장으로 바꾸지 않는다) */
    if (ident.mode === 'pending' || (ident.mode === 'account' && cloudBusy())){
      if (nickPending) setNickMsg('잠시 후 순위에 반영됩니다…', 'warn');
      try { clearTimeout(timer); } catch (e) {}
      timer = setTimeout(flush, 1500);
      return;
    }
    if (ident.mode === 'account' && nickHeld){ ensureAccountNick(); return; }
    var wait = COOLDOWN_MS - (Date.now() - Number(lsGet(LAST_KEY) || 0));
    if (wait > 0){
      if (nickPending) setNickMsg('잠시 후 순위에 반영됩니다…', 'warn');   /* 60초 쿨다운 뒤 자동 재전송 */
      try { clearTimeout(timer); } catch (e) {}
      timer = setTimeout(flush, wait + 50);
      return;
    }
    var payload = payloadFrom(state);
    var seq = identSeq;
    dirty = false; busy = true;
    lsSet(LAST_KEY, String(Date.now()));
    var body = payload;
    if (ident.mode === 'account' && typeof caCloudAuthBody === 'function'){
      try { body = caCloudAuthBody(payload); } catch (e) { body = payload; }
    }
    req(API, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) })
      .then(function(d){
        if (seq !== identSeq) return;
        if (!d || d.ok !== true) throw new Error('rank_post_bad');
        storeSession(d);
        cache = null; cacheAt = 0;                      /* 기록이 바뀌었을 수 있으니 조회 캐시 무효화 */
        if (d.dropped === 'cooldown'){ dirty = true; }
        else if (!d.saved && !d.unchanged && !d.dropped){ dirty = true; }
        if (nickPending){
          if (d.saved || d.unchanged){ nickPending = false; setNickMsg('닉네임이 저장되었습니다 ✓', 'ok'); }
          else if (d.dropped === 'cooldown'){ setNickMsg('잠시 후 순위에 반영됩니다…', 'warn'); }   /* 쿨다운 뒤 자동 재전송 */
          else if (d.dropped === 'cap'){ nickPending = false; setNickMsg('오늘 저장 한도를 넘었습니다 — 내일 다시 시도하십시오', 'warn'); }
          else { nickPending = false; setNickMsg('저장하지 못했습니다 — 잠시 후 다시 시도하십시오', 'warn'); }
        }
        if (modalOpen) load(true);
      })
      .catch(function(err){
        if (seq !== identSeq) return;
        dirty = true;
        if (err && err.status === 401 && ident.mode === 'account'){
          notifyAuthExpired();   /* 세션 만료 — 게스트로 저장하지 않고 인증 해제 후 보류 */
          if (nickPending){ nickPending = false; setNickMsg('저장 실패 — 연결을 확인하고 다시 시도하십시오', 'err'); }
          return;
        }
        if (nickPending){ nickPending = false; setNickMsg('저장 실패 — 연결을 확인하고 다시 시도하십시오', 'err'); }
      })
      .then(function(){
        if (seq !== identSeq) return;
        busy = false;
        if (dirty && online()){
          try { clearTimeout(timer); } catch (e) {}
          timer = setTimeout(flush, COOLDOWN_MS + 50);
        }
      });
  }

  /* ---- 닉네임 저장 (1~12자 · 인라인 피드백 #rank-nick-msg) ---- */
  function saveNick(){
    var inp = $('#rank-nick-input');
    var v = inp ? String(inp.value == null ? '' : inp.value).trim() : '';
    if (!validNick(v)){
      setNickMsg('닉네임은 공백 없이 1~12자로 입력하십시오', 'err');
      try { if (inp) inp.focus(); } catch (e) {}
      return false;
    }
    nick = v;
    lsSet(NICK_KEY, nick);
    nickHeld = false;   /* 사용자가 직접 지정한 닉네임 — 서버 닉으로 덮어쓰지 않는다 */
    nickPending = true;
    setNickMsg('저장 중…', '');
    if (!queue(state || stateFromGame())){
      nickPending = false;
      if (!postAllowed()) setNickMsg('닉네임 저장됨 (로컬 환경 — 서버 전송 생략)', 'warn');
      else setNickMsg('게임을 불러오는 중입니다 — 잠시 후 다시 시도하십시오', 'warn');
      return false;
    }
    return true;
  }
  function stateFromGame(){
    try { if (window.GAME && typeof window.GAME.state === 'function') return window.GAME.state(); } catch (e) {}
    return null;
  }

  /* ---- 모달 열기/닫기 ---- */
  function openRankModal(){
    var m = $('#rank-modal');
    if (!m) return false;
    modalOpen = true;
    m.hidden = false;
    var inp = $('#rank-nick-input');
    if (inp && !nickPending) inp.value = nick;
    if (!nickPending) setNickMsg('', '');
    if (cache && (Date.now() - cacheAt) < CACHE_TTL_MS) draw(cache);
    else { draw(null, 'loading'); load(true); }
    return true;
  }
  function closeRankModal(){
    var m = $('#rank-modal');
    if (!m) return false;
    modalOpen = false;
    m.hidden = true;
    return true;
  }
  function onKey(e){
    if (!modalOpen) return;
    var k = e && (e.key || '');
    if (k === 'Escape' || k === 'Esc' || (e && e.keyCode === 27)) closeRankModal();
  }

  /* ---- 이벤트 연결 ---- */
  function bind(){
    var btn = $('#rank-btn');
    if (btn) btn.addEventListener('click', function(e){ if (e && e.preventDefault) e.preventDefault(); openRankModal(); });
    var m = $('#rank-modal');
    if (m) m.addEventListener('click', function(e){ if (e.target === m) closeRankModal(); });   /* 오버레이 바깥 클릭 */
    var x = $('#rank-close');
    if (!x && m) x = m.querySelector('.close-btn');
    if (x) x.addEventListener('click', function(e){ if (e && e.preventDefault) e.preventDefault(); closeRankModal(); });
    var save = $('#rank-nick-save');
    if (save) save.addEventListener('click', function(e){ if (e && e.preventDefault) e.preventDefault(); saveNick(); });
    var inp = $('#rank-nick-input');
    if (inp){
      inp.addEventListener('keydown', function(e){ if (e && e.key === 'Enter'){ if (e.preventDefault) e.preventDefault(); saveNick(); } });
      inp.addEventListener('input', function(){ if (nickPending){ nickPending = false; } setNickMsg('', ''); });
    }
    document.addEventListener('keydown', onKey);
    window.addEventListener('online', function(){ if (dirty || nickPending) queue(); });
  }

  /* 초기 세이브 로드 완료 후 1회 rankRecordChanged(S) — window load 시점에는 90-boot.js 의 boot() 가 이미 loadGame() 을 마쳤다 */
  var syncedOnce = false;
  function initialSync(){
    if (syncedOnce) return;
    applyIdentity();   /* 52-cloud.js 로드 후 로그인 상태 반영 */
    var s = stateFromGame();
    if (!s) return;
    syncedOnce = true;
    queue(s);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
  if (document.readyState === 'complete') setTimeout(initialSync, 0);
  else window.addEventListener('load', function(){ setTimeout(initialSync, 0); });

  /* ---- 외부 공개 ---- */
  window.openRankModal = openRankModal;
  window.closeRankModal = closeRankModal;
  window.rankRecordChanged = queue;
  window.caRank = {
    open: openRankModal, close: closeRankModal, recordChanged: queue, flush: flush, saveNick: saveNick,
    refresh: function(){ return load(true); }, draw: draw, payload: function(){ return state ? payloadFrom(state) : null; },
    allowed: postAllowed, identityChanged: identityChanged,
    state: function(){
      return { uid: uid, nick: nick, last: Number(lsGet(LAST_KEY) || 0), best: Number(lsGet(BEST_KEY) || 0),
               dirty: dirty, busy: busy, modalOpen: modalOpen, cacheAt: cacheAt, hasCache: !!cache, postAllowed: postAllowed(),
               mode: ident.mode, acct: ident.acct, nickHeld: !!nickHeld, identSeq: identSeq };
    },
    config: { API: API, API_PROD: API_PROD, API_DEV: API_DEV, DEBOUNCE_MS: DEBOUNCE_MS, COOLDOWN_MS: COOLDOWN_MS, CACHE_TTL_MS: CACHE_TTL_MS, TIMEOUT_MS: TIMEOUT_MS }
  };
})();
