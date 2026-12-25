/* ===== 45-rank : 🏆 TOP 20 랭킹 (v1.0.17 후보 · 웹 전용) =====
   @챗지피티 #299 `js/45-rank.js` 기반 + 피클 통합 보완본.
   · API: Cloudflare Worker + D1 — `GET /rank?uid=<cg:uid>` · `POST /rank { uid, nick, maxStage, maxRebirth }`
       GET  → { ok:true, board:[{rank,nick,maxStage,maxRebirth}], me:{rank,nick,maxStage,maxRebirth}|null }
       POST → { ok:true, saved|unchanged|dropped, rank, entry }
   · localStorage: `cg:uid`(24자 hex · 54b-ustat 과 공유) · `cg:rank-nick` · `cg:rank-last:<uid>`(60초 쿨다운) · `cg:rank-best`(통산 최고 층)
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

  var API = 'https://crimson-arena-sync.bret1104.workers.dev/rank';
  var DEBOUNCE_MS = 1800;        /* 기록 변경 → 전송 대기 (연속 격파 묶음) */
  var COOLDOWN_MS = 60000;       /* 서버 쿨다운과 같은 60초 (같은 uid 하루 쓰기 절약) */
  var CACHE_TTL_MS = 300000;     /* 5분 조회 캐시 */
  var TIMEOUT_MS = 8000;
  var UID_KEY = 'cg:uid', NICK_KEY = 'cg:rank-nick', LAST_PREFIX = 'cg:rank-last:', BEST_KEY = 'cg:rank-best';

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
  var LAST_KEY = LAST_PREFIX + uid;

  function nickLen(s){ try { return Array.from(String(s == null ? '' : s)).length; } catch (e) { return String(s == null ? '' : s).length; } }
  function validNick(v){ var n = nickLen(v); return n >= 1 && n <= 12; }
  var nick = String(lsGet(NICK_KEY) || '').trim();
  if (!validNick(nick)) nick = '용사-' + uid.slice(0, 4);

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
      if (!r || !r.ok) throw new Error('rank_http_' + (r ? r.status : 0));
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
        body.appendChild(msgRow('랭킹을 불러올 수 없습니다. 잠시 후 다시 열어 주세요.'));
      } else {
        body.appendChild(msgRow('아직 기록이 없습니다. 첫 번째 전설에 도전해 보세요!'));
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
    return req(API + '?uid=' + encodeURIComponent(uid), { method: 'GET', cache: 'no-store' })
      .then(function(d){
        if (!d || d.ok !== true) throw new Error('rank_bad');
        cache = d; cacheAt = Date.now();
        /* 로컬에 닉네임을 저장한 적이 없다면 서버 닉네임을 이어받아 입력칸에 반영 (재설치·기기 변경 대비) */
        try {
          if (!lsGet(NICK_KEY) && d.me && validNick(d.me.nick)){
            nick = String(d.me.nick); lsSet(NICK_KEY, nick);
            var inp = $('#rank-nick-input'); if (inp && !nickPending) inp.value = nick;
          }
        } catch (e) {}
        draw(d);
        return d;
      })
      .catch(function(){
        if (!cache) draw(null, 'error');
        return null;
      })
      .then(function(r){ loading = false; return r; });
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
  function flush(){
    if (busy || !dirty || !state) return;
    if (!online()) return;                              /* 오프라인 — online 이벤트에서 queue() 재시도 */
    if (!postAllowed()){
      /* 로컬 · 자동화 환경: 운영 D1 로 보내지 않는다 (닉네임 등 로컬 저장만 유지) */
      dirty = false;
      if (nickPending){ nickPending = false; setNickMsg('로컬 · 테스트 환경이라 서버 전송을 건너뛰었습니다', 'warn'); }
      return;
    }
    var wait = COOLDOWN_MS - (Date.now() - Number(lsGet(LAST_KEY) || 0));
    if (wait > 0){
      if (nickPending) setNickMsg('잠시 후 순위에 반영됩니다…', 'warn');   /* 60초 쿨다운 뒤 자동 재전송 */
      try { clearTimeout(timer); } catch (e) {}
      timer = setTimeout(flush, wait + 50);
      return;
    }
    var payload = payloadFrom(state);
    dirty = false; busy = true;
    lsSet(LAST_KEY, String(Date.now()));
    req(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function(d){
        if (!d || d.ok !== true) throw new Error('rank_post_bad');
        cache = null; cacheAt = 0;                      /* 기록이 바뀌었을 수 있으니 조회 캐시 무효화 */
        if (d.dropped === 'cooldown'){ dirty = true; }
        else if (!d.saved && !d.unchanged && !d.dropped){ dirty = true; }
        if (nickPending){
          if (d.saved || d.unchanged){ nickPending = false; setNickMsg('닉네임이 저장되었습니다 ✓', 'ok'); }
          else if (d.dropped === 'cooldown'){ setNickMsg('잠시 후 순위에 반영됩니다…', 'warn'); }   /* 쿨다운 뒤 자동 재전송 */
          else if (d.dropped === 'cap'){ nickPending = false; setNickMsg('오늘 저장 한도를 넘었습니다 — 내일 다시 시도해 주세요', 'warn'); }
          else { nickPending = false; setNickMsg('저장하지 못했습니다 — 잠시 후 다시 시도해 주세요', 'warn'); }
        }
        if (modalOpen) load(true);
      })
      .catch(function(){
        dirty = true;
        if (nickPending){ nickPending = false; setNickMsg('저장 실패 — 연결을 확인하고 다시 시도해 주세요', 'err'); }
      })
      .then(function(){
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
      setNickMsg('닉네임은 공백 없이 1~12자로 입력해 주세요', 'err');
      try { if (inp) inp.focus(); } catch (e) {}
      return false;
    }
    nick = v;
    lsSet(NICK_KEY, nick);
    nickPending = true;
    setNickMsg('저장 중…', '');
    if (!queue(state || stateFromGame())){
      nickPending = false;
      if (!postAllowed()) setNickMsg('닉네임 저장됨 (로컬 환경 — 서버 전송 생략)', 'warn');
      else setNickMsg('게임을 불러오는 중입니다 — 잠시 후 다시 시도해 주세요', 'warn');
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
    allowed: postAllowed,
    state: function(){
      return { uid: uid, nick: nick, last: Number(lsGet(LAST_KEY) || 0), best: Number(lsGet(BEST_KEY) || 0),
               dirty: dirty, busy: busy, modalOpen: modalOpen, cacheAt: cacheAt, hasCache: !!cache, postAllowed: postAllowed() };
    },
    config: { API: API, DEBOUNCE_MS: DEBOUNCE_MS, COOLDOWN_MS: COOLDOWN_MS, CACHE_TTL_MS: CACHE_TTL_MS, TIMEOUT_MS: TIMEOUT_MS }
  };
})();
