/* ===== 52-cloud : ☁️ Google 클라우드 저장 (웹 전용 · Google Identity Services + Cloudflare Worker) =====
   · 외부 웹 배포(work/crimson-arena-web-build)에만 들어가는 웹 전용 조각.
     피클 정식 미니앱 빌드(work/mercenary-idle-game-build)에는 포함되지 않는다.
   · 비로그인 = 게스트(로컬 저장). 타이틀·게임 진입 시 로그인을 강제하지 않는다.
   · ⚙️ 설정 모달의 [☁️ Google 클라우드 저장] 섹션(52-cloud.js · cloud-save.css):
       게스트 상태  : "🎮 게스트 (이 기기만 저장)" 배지 + [☁️ Google로 로그인해 클라우드 저장]
       연동 상태    : "☁️ Google 연동됨 (email)" 배지 + 지금 저장 / 불러오기 / 로그아웃 / 클라우드 데이터 삭제
   · Google 로그인(GSI) 후 게스트 → Google 승계:
       Case A  클라우드 세이브 없음            → 현재 게스트(로컬) 데이터를 그대로 자동 업로드(승계)
       Case B  클라우드 있음 + 게스트가 초기     → 묻지 않고 클라우드 세이브 자동 불러오기
       Case C  클라우드 있음 + 게스트도 진행도 있음 → v1.0.9: 충돌 비교 창 없이 진행도가 높은 쪽을 자동 최신 유지
               (밀려난 쪽은 localStorage 'cg:prevSaveBackup' 에 1건만 백업 · 설정 → 데이터 [⏪ 직전 기록 복구])
   · 로그인 후 saveGame() 이 실제 저장할 때마다 디바운스(25초)로 조용히 백그라운드 동기화하고,
     화면을 숨기거나 페이지를 떠날 때(visibilitychange · pagehide) keepalive 로 밀어 올린다.
   · 장기 세션: Google ID 토큰(1시간)은 로그인 확인용이고, Worker 가 발급하는 30일 슬라이딩 sessionToken 을
     cg:cloudAuth 에 저장해 1시간이 지나도 자동 업로드·재접속 자동 최신 확인이 만료 없이 이어진다.
     (sessionToken 이 없는 기존 로그인 상태면 부팅 시 GSI 원탭/자동 재발급을 한 번 시도하고,
      안 되면 설정에 '재연결 필요' 안내를 띄운다)
   · Worker: https://crimson-arena-sync.bret1104.workers.dev (work/crimson-arena-web-build/cloudflare-worker/) */

var CA_CLOUD_CFG = {
  WORKER_URL: 'https://crimson-arena-sync.bret1104.workers.dev',
  CLIENT_ID: '530145895389-9cgmr74948nmgb198bhhsg5aduqi8ba0.apps.googleusercontent.com',
  AUTH_KEY: 'cg:cloudAuth',                 /* 슬롯과 무관한 전역 로그인 상태 (Google 토큰·이메일·마지막 동기화) */
  GSI_SRC: 'https://accounts.google.com/gsi/client',
  DEBOUNCE_MS: 25000,                       /* 게임 저장 후 자동 동기화까지 대기 (15~30초 범위) */
  CHECK_COOLDOWN_MS: 20000,                 /* 시작 · 포그라운드 복귀 시 원격 최신 확인 최소 간격 (15~30초) */
  FLUSH_MAX_BYTES: 60000,                   /* keepalive 요청 본문 상한 (브라우저 64KB 제한 여유) */
  FRESH_MAX_STAGE: 2,                       /* Case B 판정: 사실상 새 회차 (최고 Stage 2 이하 · 윤회 0 · 누적 골드 5000 미만) */
  FRESH_MAX_GOLD: 5000,
  PREV_BACKUP_KEY: 'cg:prevSaveBackup'       /* v1.0.9 — 자동 최신 유지로 밀려난 기록 1건 백업 (localStorage 전용) */
};

var _cloudAuth = null;            /* { v, credential, exp, sessionToken, sessionExp, email, sub, name, linkedAt, lastSyncAt } */
var _cloudLastCode = '';          /* 클라우드와 마지막으로 맞춘 CA1: 세이브 코드 (메모리 전용) */
var _cloudDirty = false;          /* 로컬 저장이 클라우드보다 새로운 상태인지 */
var _cloudTimer = null;
var _cloudHold = false;           /* 로그인 · 불러오기 · 내보내기 진행 중에는 자동 동기화를 멈춘다 */
var _cloudPendingChoice = null;   /* Case C 비교 선택 대기 { cloud, local } — 선택 전까지 자동 동기화 금지 */
var _cloudBusy = false;           /* 중복 네트워크 요청 방지 */
var _cloudSeq = 0;                /* 업로드 중 새 로컬 저장이 들어왔는지 판별 */
var _cloudGsiPromise = null;
var _cloudCheckAt = 0;            /* 마지막 원격 최신 확인 시각 (쿨다운용) */
var _cloudCheckPending = false;   /* 원격 최신 확인 중 — 끝날 때까지 자동 업로드를 보류해 옛 로컬이 클라우드를 덮어쓰는 사고를 막는다 */
var _cloudMissedSave = false;     /* 확인 중에 들어온 로컬 저장 — 확인이 끝나면 평소 자동 동기화로 보낸다 */
var _cloudBootCheckArmed = false; /* 부팅 시 원격 확인 예약됨 */

/* ---------- 작은 도우미 ---------- */
function caCloudEsc(s){
  if (typeof escHtmlText === 'function') return escHtmlText(String(s == null ? '' : s));
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function caCloudFmtNum(n){
  if (typeof fmt === 'function') { try { return fmt(n); } catch (e) {} }
  return String(Math.floor(Number(n) || 0));
}
function caCloudFmtTime(ms){
  ms = Number(ms) || 0;
  if (!ms) return '-';
  var d = new Date(ms);
  function p(n){ return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function caCloudFmtAgo(ms){
  ms = Number(ms) || 0;
  if (!ms) return '';
  var diff = Math.max(0, Date.now() - ms);
  if (diff < 60000) return '방금 전';
  if (diff < 3600000) return Math.floor(diff / 60000) + '분 전';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '시간 전';
  return caCloudFmtTime(ms);
}
function caCloudB64UrlJson(part){
  try {
    var t = String(part).replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    var bin = atob(t);
    if (typeof TextDecoder === 'function'){
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder('utf-8').decode(bytes));
    }
    return JSON.parse(decodeURIComponent(escape(bin)));
  } catch (e) { return null; }
}

/* ---------- 로그인 상태 저장 (localStorage 'cg:cloudAuth' · 슬롯 공용) ---------- */
function caCloudReadAuth(){
  try {
    var raw = localStorage.getItem(CA_CLOUD_CFG.AUTH_KEY);
    if (!raw) return null;
    var o = JSON.parse(raw);
    if (!o || typeof o !== 'object' || !o.sub) return null;
    return o;
  } catch (e) { return null; }
}
function caCloudPersistAuth(){
  try {
    if (_cloudAuth) localStorage.setItem(CA_CLOUD_CFG.AUTH_KEY, JSON.stringify(_cloudAuth));
    else localStorage.removeItem(CA_CLOUD_CFG.AUTH_KEY);
  } catch (e) {}
}
/* Worker 장기 세션 토큰(30일 슬라이딩)이 아직 유효한가 — Google ID 토큰 1시간 만료와 무관 */
function caCloudSessionValid(){
  return !!(_cloudAuth && _cloudAuth.sessionToken && (Number(_cloudAuth.sessionExp) || 0) > Date.now() + 30000);
}
/* Google ID 토큰(1시간)이 아직 유효한가 */
function caCloudCredValid(){
  return !!(_cloudAuth && _cloudAuth.credential && (Number(_cloudAuth.exp) || 0) * 1000 > Date.now() + 30000);
}
function caCloudAuthValid(){
  return caCloudSessionValid() || caCloudCredValid();
}
/* 요청에 쓸 토큰 — 장기 세션 토큰 우선, 없거나 만료면 Google ID 토큰 */
function caCloudAuthToken(){
  if (caCloudSessionValid()) return _cloudAuth.sessionToken;
  if (caCloudCredValid()) return _cloudAuth.credential;
  return '';
}
/* 요청 본문에 실을 인증 정보 — sessionToken 우선이지만 credential 도 함께 보내 만료 시 재발급을 돕는다 */
function caCloudAuthBody(extra){
  var b = extra ? Object.assign({}, extra) : {};
  if (_cloudAuth){
    if (_cloudAuth.credential) b.credential = _cloudAuth.credential;
    if (_cloudAuth.sessionToken) b.sessionToken = _cloudAuth.sessionToken;
  }
  return b;
}
/* Worker 응답의 sessionToken · sessionExp 를 _cloudAuth 에 반영(슬라이딩 연장) */
function caCloudStoreSession(data){
  if (!data || !_cloudAuth) return;
  var changed = false;
  if (typeof data.sessionToken === 'string' && data.sessionToken && data.sessionToken !== _cloudAuth.sessionToken){
    _cloudAuth.sessionToken = data.sessionToken; changed = true;
  }
  if (Number(data.sessionExp) > 0 && Number(data.sessionExp) !== Number(_cloudAuth.sessionExp)){
    _cloudAuth.sessionExp = Number(data.sessionExp); changed = true;
  }
  if (changed) caCloudPersistAuth();
}
/* 401 — 장기 세션과 Google 토큰이 모두 만료됨: 재연결 필요 상태로 표시 */
function caCloudAuthExpiredReset(){
  if (!_cloudAuth) return;
  _cloudAuth.credential = '';
  _cloudAuth.sessionToken = '';
  _cloudAuth.sessionExp = 0;
  caCloudPersistAuth();
  caCloudRefreshSettings();
  caCloudNotifyRankIdentity();   /* 세션 만료 → 랭킹 제출 보류(pending) (#1434) */
}

/* ---------- 로컬(게스트) 진행도 ---------- */
function caCloudLocalInfo(){
  var st = (typeof S !== 'undefined' && S) ? S : null;
  var sm = {exists: false, stage: 0, maxStage: 0, rebirths: 0};
  try { if (typeof slotSummary === 'function') sm = slotSummary(typeof activeSlot === 'number' ? activeSlot : 1); } catch (e) {}
  var maxStage = st ? Math.max(1, Math.floor(Number(st.maxStage) || 1)) : Math.max(1, sm.maxStage || 1);
  var stage = st ? Math.max(1, Math.floor(Number(st.stage) || 1)) : Math.max(1, sm.stage || 1);
  var rebirths = st ? Math.max(0, Math.floor(Number(st.rebirths) || 0)) : Math.max(0, sm.rebirths || 0);
  var totalGold = st ? Math.max(0, Number(st.totalGold) || 0) : 0;
  var exists = !!sm.exists || !!(st && st.loaded);
  var fresh = (!exists) || (maxStage <= CA_CLOUD_CFG.FRESH_MAX_STAGE && rebirths === 0 && totalGold < CA_CLOUD_CFG.FRESH_MAX_GOLD);
  var lastSavedAt = st ? Math.max(Number(st.lastSavedAt) || 0, Number(st.prevSavedAt) || 0) : 0;
  return { exists: exists, stage: stage, maxStage: maxStage, rebirths: rebirths, totalGold: totalGold,
           lastSavedAt: lastSavedAt, slot: (typeof activeSlot === 'number' ? activeSlot : 1), fresh: fresh };
}

/* 현재 세이브의 세이브 코드 — exportSaveCode 가 부르는 saveGame('export') 은 자동 동기화 대상에서 뺀다 */
function caCloudCurrentCode(){
  return caCloudBundleCode();
}

/* ===== ☁️ 클라우드 업로드용 세이브 코드 — 2026-12-22 1슬롯 통합: 단일 CA1 코드만 올린다 =====
   · payload = { v:1, slot:1, at, keys } (bundle 없음)
   · 예전 3슬롯 번들 CA1 코드가 클라우드에 남아 있어도 수신 측(importSaveBundle)이 최고 진행 슬롯을 추출해 호환한다.
   · 함수 이름은 기존 테스트/API 호환을 위해 caCloudBundleCode / CA_CLOUD.bundleCode 로 유지. */
/* 현재 슬롯의 저장 키 6개 — v1.0.16 저장 봉투(CA1:서명:Base64)는 평문 JSON 으로 풀어서 돌려준다 */
function caCloudSlotRawKeys(n){
  var p = slotPrefix(n), out = {}, cnt = 0;
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i], raw = null;
    try { raw = localStorage.getItem(p + k); } catch (e) {}
    if (raw === null) continue;
    if (typeof saveDecodeText === 'function'){
      var dec = saveDecodeText(raw);
      if (!dec.ok) continue;
      raw = dec.text;
    }
    out[k] = raw; cnt++;
  }
  return cnt ? out : null;
}
function caCloudBundleCode(){
  if (typeof exportSaveCode !== 'function' || typeof SAVE_CODE_PREFIX === 'undefined') return '';
  var hold = _cloudHold;
  _cloudHold = true;
  var code = '';
  try {
    var r = exportSaveCode();          /* 현재 세이브(슬롯 1)의 단일 CA1 코드 */
    if (r && r.ok && typeof r.code === 'string') code = r.code;
  } catch (e) {} finally { _cloudHold = hold; }
  return code;
}
/* 세이브 코드 내용 지문 — meta.lastSavedAt 같은 휘발성 타임스탬프를 뺀 내용만 비교한다 */
function caCloudCodeSig(code){
  if (!code) return '';
  var pb = null;
  try { pb = (typeof parseSaveBundle === 'function') ? parseSaveBundle(code) : null; } catch (e) { pb = null; }
  if (!pb || !pb.ok) return '';
  function canon(k, raw){
    if (raw === undefined || raw === null) return '';
    if (k === 'meta'){
      try {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object'){ delete o.lastSavedAt; delete o.prevSavedAt; return JSON.stringify(o); }
      } catch (e) {}
    }
    return String(raw);
  }
  var s = '';
  if (pb.hasBundle){
    s = 'B' + pb.activeSlot;
    for (var n = 1; n <= 3; n++){
      var ks = pb.slots[n];
      s += '|' + n + ':';
      if (ks) for (var i = 0; i < SAVE_KEYS.length; i++){ var k = SAVE_KEYS[i]; if (ks[k] != null) s += k + '=' + canon(k, ks[k]) + ';'; }
    }
  } else {
    var ks2 = pb.single && pb.single.keys ? pb.single.keys : {};
    for (var j = 0; j < SAVE_KEYS.length; j++){ var k2 = SAVE_KEYS[j]; if (ks2[k2] != null) s += k2 + '=' + canon(k2, ks2[k2]) + ';'; }
  }
  var h = 5381;
  for (var x = 0; x < s.length; x++) h = ((h * 33) ^ s.charCodeAt(x)) >>> 0;
  return s.length + ':' + h.toString(36);
}

/* ---------- v1.0.9 — 진행도 비교(자동 최신 유지) · 직전 기록 백업 1건 ----------
   비교 우선순위(높을수록 최신): 윤회 수 → 최고 스테이지 → 현재 스테이지 → 누적 골드 → 저장 시각.
   충돌 비교 모달 대신 이 순서로 더 높은 쪽을 자동으로 유지하고, 밀려난 쪽은 cg:prevSaveBackup 에 1건만 보관한다. */
function caCloudCodeStats(code){
  var out = { stage: 0, maxStage: 0, rebirths: 0, totalGold: 0, lastSavedAt: 0 };
  if (!code) return out;
  var pb = null;
  try { pb = (typeof parseSaveBundle === 'function') ? parseSaveBundle(code) : null; } catch (e) { pb = null; }
  if (!pb || !pb.ok) return out;
  var keys = null;
  try {
    if (pb.hasBundle && pb.slots){
      keys = pb.slots[pb.activeSlot] || pb.slots[1] || pb.slots[2] || pb.slots[3] || null;
    } else if (pb.single && pb.single.keys){
      keys = pb.single.keys;
    }
  } catch (e2) { keys = null; }
  if (!keys) return out;
  try {
    var st = JSON.parse(keys.stats || '{}');
    out.stage = Math.max(1, Math.floor(Number(st.stage) || 1));
    out.maxStage = Math.max(out.stage, Math.floor(Number(st.maxStage) || out.stage));
    out.rebirths = Math.max(0, Math.floor(Number(st.rebirths) || 0));
    out.totalGold = Math.max(0, Number(st.totalGold) || 0);
  } catch (e3) {}
  try {
    var meta = JSON.parse(keys.meta || '{}');
    out.lastSavedAt = Math.max(0, Number(meta.lastSavedAt) || 0);
  } catch (e4) {}
  return out;
}
function caCloudCloudInfo(cloud){
  var c = caCloudCodeStats(cloud && cloud.saveCode);
  if (cloud && !c.maxStage){
    c.stage = Math.max(1, Math.floor(Number(cloud.stage) || 1));
    c.maxStage = Math.max(c.stage, Math.floor(Number(cloud.maxStage) || c.stage));
    c.rebirths = Math.max(0, Math.floor(Number(cloud.rebirths) || 0));
  }
  c.savedAt = Math.max(Number(cloud && cloud.updatedAtMs) || 0, Number(c.lastSavedAt) || 0);
  return c;
}
function caCloudCmpLatest(a, b){
  var ka = [Number(a && a.rebirths) || 0, Number(a && a.maxStage) || 0, Number(a && a.stage) || 0, Number(a && a.totalGold) || 0, Number(a && (a.savedAt != null ? a.savedAt : a.lastSavedAt)) || 0];
  var kb = [Number(b && b.rebirths) || 0, Number(b && b.maxStage) || 0, Number(b && b.stage) || 0, Number(b && b.totalGold) || 0, Number(b && (b.savedAt != null ? b.savedAt : b.lastSavedAt)) || 0];
  for (var i = 0; i < ka.length; i++){
    if (ka[i] > kb[i]) return 1;
    if (ka[i] < kb[i]) return -1;
  }
  return 0;
}
function caCloudSummary(info){
  var i = info || {};
  var ms = Math.max(1, Math.floor(Number(i.maxStage) || 1));
  var rb = Math.max(0, Math.floor(Number(i.rebirths) || 0));
  return { stage: Math.max(0, Math.floor(Number(i.stage) || 0)), maxStage: ms, rebirths: rb,
           totalGold: Math.max(0, Number(i.totalGold) || 0),
           text: '최고 Stage ' + ms + ' · 윤회 ' + rb + '회' + (i.stage ? (' · Stage ' + Math.floor(Number(i.stage) || 0)) : '') };
}
function caCloudSavePrevBackup(code, source, info){
  if (!code) return null;
  var entry = { v: 1, code: String(code), savedAt: Math.max(0, Math.floor(Number(info && (info.savedAt != null ? info.savedAt : info.lastSavedAt)) || 0)),
                summary: caCloudSummary(info), source: (source === 'cloud' ? 'cloud' : 'local'), at: Date.now() };
  try { localStorage.setItem(CA_CLOUD_CFG.PREV_BACKUP_KEY, JSON.stringify(entry)); } catch (e) {}
  return entry;
}
function caCloudReadPrevBackup(){
  try {
    var raw = localStorage.getItem(CA_CLOUD_CFG.PREV_BACKUP_KEY);
    if (!raw) return null;
    var o = JSON.parse(raw);
    if (!o || typeof o !== 'object' || typeof o.code !== 'string' || o.code.slice(0, 4).toUpperCase() !== 'CA1:') return null;
    return o;
  } catch (e) { return null; }
}
function caCloudClearPrevBackup(){ try { localStorage.removeItem(CA_CLOUD_CFG.PREV_BACKUP_KEY); } catch (e) {} }

/* ---------- Worker API ---------- */
function caCloudApi(path, method, body){
  var headers = {};
  var token = caCloudAuthToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  /* GET 이 아니면 본문에 credential · sessionToken 을 자동으로 함께 싣는다 */
  var payload = body || null;
  if (_cloudAuth && method !== 'GET') payload = caCloudAuthBody(payload);
  if (payload) headers['Content-Type'] = 'application/json';
  var init = { method: method, headers: headers };
  if (payload) init.body = JSON.stringify(payload);
  var ctrl = null, timer = null;
  if (typeof AbortController === 'function'){
    ctrl = new AbortController();
    init.signal = ctrl.signal;
    timer = setTimeout(function(){ try { ctrl.abort(); } catch (e) {} }, 20000);
  }
  return fetch(CA_CLOUD_CFG.WORKER_URL + path, init).then(function(res){
    if (timer) clearTimeout(timer);
    return res.text().then(function(t){
      var data = null;
      try { data = t ? JSON.parse(t) : null; } catch (e) { data = null; }
      if (!res.ok || !data || data.ok !== true){
        var err = new Error((data && data.msg) || ('요청을 처리하지 못했습니다 (' + res.status + ')'));
        err.code = (data && data.code) || ('http_' + res.status);
        err.status = res.status;
        throw err;
      }
      caCloudStoreSession(data);   /* 응답의 sessionToken · sessionExp(슬라이딩 연장) 반영 */
      try { window.__caSyncN = (window.__caSyncN || 0) + 1; } catch (e) {}   /* 익명 튕김 브레드크럼용 동기화 횟수 */
      return data;
    });
  }, function(){
    if (timer) clearTimeout(timer);
    var err = new Error('네트워크에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요');
    err.code = 'network';
    err.status = 0;
    throw err;
  });
}

/* ---------- Google Identity Services (필요할 때만 지연 로드) ---------- */
function caCloudEnsureGsi(){
  if (_cloudGsiPromise) return _cloudGsiPromise;
  _cloudGsiPromise = new Promise(function(resolve, reject){
    function ready(){ return !!(typeof window !== 'undefined' && window.google && google.accounts && google.accounts.id); }
    if (ready()) { resolve(); return; }
    var done = false;
    function ok(){
      if (done) return; done = true;
      if (ready()) resolve();
      else { _cloudGsiPromise = null; reject(new Error('gsi_unavailable')); }
    }
    function fail(){
      if (done) return; done = true;
      _cloudGsiPromise = null;
      reject(new Error('gsi_load_failed'));
    }
    var sc = document.createElement('script');
    sc.src = CA_CLOUD_CFG.GSI_SRC;
    sc.async = true;
    sc.defer = true;
    sc.onload = ok;
    sc.onerror = fail;
    document.head.appendChild(sc);
    setTimeout(function(){ if (!done){ if (ready()) ok(); else fail(); } }, 9000);
  });
  return _cloudGsiPromise;
}
function caCloudInitGsi(){
  return caCloudEnsureGsi().then(function(){
    if (!(typeof window !== 'undefined' && window.google && google.accounts && google.accounts.id)) throw new Error('gsi_unavailable');
    google.accounts.id.initialize({
      client_id: CA_CLOUD_CFG.CLIENT_ID,
      callback: caCloudOnGoogleCredential,
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
      context: 'signin',
      itp_support: true
    });
    return window.google;
  });
}
function caCloudRenderGoogleButton(){
  var host = document.getElementById('caGoogleLoginBtn');
  if (!host) return false;
  host.innerHTML = '';
  try {
    google.accounts.id.renderButton(host, {
      type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with',
      shape: 'pill', logo_alignment: 'left', width: 280, locale: 'ko'
    });
    return true;
  } catch (e) {
    host.innerHTML = '<div class="ca-cloud-error">Google 로그인 버튼을 표시하지 못했습니다.<br>브라우저를 새로고침한 뒤 다시 시도해 주세요.</div>';
    return false;
  }
}
function caCloudOnGoogleCredential(resp){
  var cred = resp && resp.credential;
  if (!cred){ toast('Google 로그인 응답이 없습니다. 다시 시도해 주세요'); return; }
  caCloudAcceptCredential(cred);
}

/* ---------- 설정 모달 섹션 ---------- */
function caCloudSectionHtml(){
  var h = '<div class="set-cloud" id="setCloud">';
  h += '<div class="set-sec-title">☁️ Google 클라우드 저장<small>다른 기기에서도 이어서 플레이</small></div>';
  var linked = !!_cloudAuth;
  var valid = caCloudAuthValid();
  if (linked){
    var email = caCloudEsc(_cloudAuth.email || 'Google 계정');
    h += '<div class="ca-cloud-badge linked" id="caCloudBadge" role="status">'
      + '<b>☁️ Google 연동됨 (<span class="ca-cloud-email">' + email + '</span>)</b>'
      + (valid ? '' : '<i class="ca-cloud-warn">재연결 필요</i>') + '</div>';
    if (!valid){
      h += '<div class="ca-cloud-desc">Google 로그인 세션이 만료되었습니다. 아래 버튼으로 다시 연결하면 자동 동기화가 이어집니다. (클라우드 세이브는 그대로 보관 중입니다)</div>';
      h += '<button class="btn small ca-cloud-login-btn" type="button" data-act="cloudLogin">☁️ Google 계정 다시 연결</button>';
      h += '<div class="ca-cloud-row"><button class="btn small" type="button" data-act="cloudLogout">로그아웃</button>'
        + '<button class="btn small crimson" type="button" data-act="cloudDeleteAsk">🗑️ 클라우드 데이터 삭제</button></div>';
    } else {
      var syncTxt = _cloudAuth.lastSyncAt ? ('마지막 동기화 ' + caCloudFmtAgo(_cloudAuth.lastSyncAt)) : '아직 동기화 기록이 없습니다';
      h += '<div class="ca-cloud-desc" id="caCloudSyncInfo">자동 동기화 켜짐 · ' + caCloudEsc(syncTxt) + ' · 진행도가 높은 쪽을 자동으로 최신 유지합니다.</div>';
      h += '<div class="ca-cloud-row">'
        + '<button class="btn small gold" type="button" data-act="cloudSyncNow">☁️ 지금 동기화</button>'
        + (caCloudReadPrevBackup() ? '<button class="btn small" type="button" data-act="cloudRestoreAsk">⏪ 직전 기록 복구</button>' : '')
        + '</div>';
      h += '<div class="ca-cloud-row">'
        + '<button class="btn small" type="button" data-act="cloudSaveNow">☁️ 지금 클라우드에 저장</button>'
        + '<button class="btn small" type="button" data-act="cloudLoadAsk">⬇️ 클라우드에서 불러오기</button>'
        + '</div>';
      h += '<div class="ca-cloud-row">'
        + '<button class="btn small" type="button" data-act="cloudLogout">로그아웃</button>'
        + '<button class="btn small crimson" type="button" data-act="cloudDeleteAsk">🗑️ 클라우드 데이터 삭제</button>'
        + '</div>';
    }
  } else {
    h += '<div class="ca-cloud-badge guest" id="caCloudBadge" role="status"><b>🎮 게스트 (이 기기만 저장)</b></div>';
    h += '<div class="ca-cloud-desc">지금은 이 기기의 브라우저에만 저장됩니다. Google로 로그인하면 게임 데이터가 Google 계정에 연동되어 다른 기기에서도 이어서 플레이할 수 있어요.</div>';
    h += '<button class="btn small ca-cloud-login-btn" type="button" data-act="cloudLogin">☁️ Google로 로그인해 클라우드 저장</button>';
  }
  var _bkInfo = caCloudReadPrevBackup();
  if (_bkInfo){
    var _bsm = _bkInfo.summary || {};
    h += '<div class="ca-cloud-desc" id="caCloudBackupInfo">⏪ 직전 기록 백업 1건 보관 중 — ' + caCloudEsc(_bsm.text || '') + ' · ' + caCloudFmtTime(_bkInfo.savedAt)
      + (_bkInfo.source === 'cloud' ? ' (클라우드에서 밀려남)' : ' (이 기기에서 밀려남)') + '</div>';
    if (!linked || !valid || !_cloudPendingChoice){
      if (!(linked && valid)) h += '<button class="btn small" type="button" data-act="cloudRestoreAsk">⏪ 직전 기록 복구</button>';
    }
  }
  h += '<div class="ca-cloud-privacy">저장 항목은 Google 계정 고유 ID·이메일과 게임 세이브뿐입니다. 로그인하지 않으면 아무 데이터도 전송되지 않으며, 언제든 삭제할 수 있습니다.</div>';
  h += '</div>';
  return h;
}
function caCloudRefreshSettings(){
  if (typeof refreshSettingsModal === 'function') { refreshSettingsModal(); return; }
  if (typeof showSettingsModal === 'function' && typeof modalOpen === 'function' && modalOpen()) showSettingsModal();
}
function caCloudAfterAuthFlow(){
  if (typeof modalOpen === 'function' && modalOpen() && typeof showSettingsModal === 'function') showSettingsModal();
}

/* ---------- 로그인 모달 ---------- */
function caCloudLoginModalHtml(inner){
  var inapp = (typeof caPwaIsInApp === 'function' && caPwaIsInApp());
  var h = '<div class="cloud-modal">';
  h += '<h2>☁️ Google 클라우드 저장</h2>';
  h += '<div class="m-sub">Google 계정으로 로그인하면 이 기기의 게스트 데이터가 계정에 안전하게 연동됩니다.</div>';
  if (inapp) h += '<div class="ca-cloud-note">지금은 앱 안의 내장 브라우저로 보고 있어요. Google 로그인이 막히면 사파리·크롬 같은 브라우저에서 게임 주소를 열어 로그인해 주세요.</div>';
  h += '<div class="ca-cloud-google-host"><div id="caGoogleLoginBtn" class="ca-cloud-google-btn">' + (inner || '<span class="ca-cloud-loading">Google 로그인을 불러오는 중…</span>') + '</div></div>';
  h += '<div class="ca-cloud-note">로그인하지 않아도 게임은 지금처럼 이 기기에만 저장되며 자유롭게 플레이할 수 있습니다.</div>';
  h += '<div class="m-actions"><button class="btn" type="button" data-act="cloudCancel">취소</button></div>';
  h += '</div>';
  return h;
}
function caCloudLoginClick(){
  if (caCloudAuthValid()) { toast('☁️ 이미 Google 계정에 연동되어 있습니다'); return; }
  if (typeof openModal === 'function') openModal(caCloudLoginModalHtml(), 'cloud');
  caCloudInitGsi().then(function(){
    if (!document.getElementById('caGoogleLoginBtn')) return;   /* 사용자가 모달을 먼저 닫음 */
    caCloudRenderGoogleButton();
  }).catch(function(){
    var host = document.getElementById('caGoogleLoginBtn');
    if (host) host.innerHTML = '<div class="ca-cloud-error">Google 로그인을 불러오지 못했습니다.<br>네트워크를 확인한 뒤 다시 시도하거나, 다른 브라우저에서 열어 주세요.</div>';
    toast('Google 로그인을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요');
  });
}
function caCloudCancelClick(){
  /* 로그인 · 불러오기 등 하위 모달의 취소 → 설정 모달로 복귀 */
  caCloudAfterAuthFlow();
}

/* ---------- 업로드 ---------- */
function caCloudUploadNow(reason){
  if (!caCloudAuthValid()){
    var e = new Error('Google 로그인 세션이 만료되었습니다. 다시 로그인해 주세요');
    e.code = 'expired'; e.status = 401; return Promise.reject(e);
  }
  var code = caCloudCurrentCode();
  if (!code){
    var e2 = new Error('내보낼 세이브 데이터가 없습니다');
    e2.code = 'no_code'; return Promise.reject(e2);
  }
  var seq = _cloudSeq;
  return caCloudApi('/api/sync/save', 'POST', { saveCode: code }).then(function(res){
    _cloudLastCode = code;
    _cloudAuth.lastSyncSig = caCloudCodeSig(code);
    _cloudAuth.lastCloudSig = _cloudAuth.lastSyncSig;   /* v1.0.9 — 클라우드에 올라간 기록 지문 (같은 기록 재적용 루프 방지) */
    if (_cloudSeq === seq) _cloudDirty = false;
    _cloudAuth.lastSyncAt = Date.now();
    _cloudAuth.lastSyncStage = res.maxStage;
    _cloudAuth.lastSyncRebirths = res.rebirths;
    caCloudPersistAuth();
    return res;
  });
}

/* ---------- 클라우드 세이브를 현재 슬롯에 적용 ---------- */
function caCloudApplyCloudSave(cloud){
  if (!cloud || typeof cloud.saveCode !== 'string') return { ok: false, msg: '클라우드 세이브가 비어 있습니다' };
  if (typeof importSaveCode !== 'function') return { ok: false, msg: '세이브 불러오기 기능을 찾을 수 없습니다' };
  var hold = _cloudHold;
  _cloudHold = true;
  try {
    /* preserveSavedAt: 세이브에 기록된 실제 lastSavedAt 을 S.prevSavedAt 으로 복원 — 클라우드 자동 불러오기 직후에도
       오프라인 보상(offlineReward)이 정상 계산되게 한다 (2026-12-21 버그 수정) */
    var keepOpt = { preserveSavedAt: true };
    var r = (typeof importSaveBundle === 'function') ? importSaveBundle(cloud.saveCode, keepOpt) : importSaveCode(cloud.saveCode, keepOpt);
    if (!r || !r.ok) return { ok: false, msg: (r && r.msg) || '세이브 코드를 불러오지 못했습니다' };
    _cloudLastCode = cloud.saveCode;
    _cloudDirty = false;
    _cloudPendingChoice = null;
    if (_cloudAuth){
      /* 적용 직후 로컬 상태(재직렬화 포함)의 지문을 마지막 동기화 지문으로 기록하고,
         lastSyncAt 은 클라우드 갱신 시각 이상으로 올려 → 다음 확인에서 곧바로 충돌 모달이 다시 뜨지 않게 한다 */
      var lcAfter = '', sigAfter = '';
      try { lcAfter = caCloudBundleCode(); sigAfter = caCloudCodeSig(lcAfter); } catch (e) {}
      if (lcAfter) _cloudLastCode = lcAfter;
      _cloudAuth.lastSyncAt = Math.max(Date.now(), Number(cloud.updatedAtMs) || 0);
      _cloudAuth.lastSyncSig = sigAfter || caCloudCodeSig(cloud.saveCode);
      _cloudAuth.lastCloudSig = caCloudCodeSig(cloud.saveCode);   /* v1.0.9 — 적용한 클라우드 기록 지문 */
      _cloudAuth.lastSyncStage = r.stage;
      caCloudPersistAuth();
    }
    /* 타이틀이 이미 닫혀 본게임 중이면 오프라인 보상 모달을 즉시 확인 (타이틀 중이면 titlePostEntry 가 처리) */
    if (typeof checkOfflineRewardNow === 'function'){ try { checkOfflineRewardNow(); } catch (e) {} }
    caCloudNotifyRankState();   /* 불러온 세이브 기준으로 랭킹 제출 갱신 (#1434) */
    return r;
  } catch (e) {
    return { ok: false, msg: '세이브를 불러오는 중 오류가 발생했습니다' };
  } finally {
    _cloudHold = hold;
  }
}

/* ---------- 로그인 상태 변경을 랭킹(45-rank.js)에 알린다 — 2026-12-27 #1434 계정 랭킹 통합 ---------- */
function caCloudNotifyRankIdentity(){
  try { if (typeof window !== 'undefined' && window.caRank && typeof window.caRank.identityChanged === 'function') window.caRank.identityChanged(); } catch (e) {}
}
function caCloudNotifyRankState(){
  try {
    if (typeof window === 'undefined' || !window.caRank || typeof window.caRank.recordChanged !== 'function') return;
    var st = (typeof GAME !== 'undefined' && GAME && typeof GAME.state === 'function') ? GAME.state() : (typeof S !== 'undefined' ? S : null);
    if (st) window.caRank.recordChanged(st);
  } catch (e) {}
}

/* ---------- Google 로그인 콜백 처리: 게스트 → Google 승계 (Case A/B/C) ---------- */
function caCloudAcceptCredential(credential){
  var payload = caCloudB64UrlJson(String(credential || '').split('.')[1] || '');
  if (!payload || !payload.sub || !payload.exp) {
    toast('Google 로그인 정보를 읽지 못했습니다. 다시 시도해 주세요');
    return Promise.resolve({ ok: false, code: 'bad_credential' });
  }
  if (_cloudBusy) return Promise.resolve({ ok: false, code: 'busy' });
  var prevLinkedSub = (_cloudAuth && _cloudAuth.sub) ? _cloudAuth.sub : '';
  _cloudBusy = true; _cloudHold = true;
  _cloudPendingChoice = null;
  _cloudAuth = { v: 1, credential: credential, exp: Number(payload.exp) || 0, email: payload.email || '', sub: payload.sub,
                 name: payload.name || '', linkedAt: Date.now(), lastSyncAt: 0,
                 sessionToken: (prevLinkedSub && _cloudAuth && _cloudAuth.sub === payload.sub) ? (_cloudAuth.sessionToken || '') : '',
                 sessionExp: (prevLinkedSub && _cloudAuth && _cloudAuth.sub === payload.sub) ? (Number(_cloudAuth.sessionExp) || 0) : 0 };
  caCloudPersistAuth();
  return caCloudApi('/api/sync/load', 'POST', {}).then(function(res){
    var local = caCloudLocalInfo();
    if (!res.exists){
      /* Case A — 클라우드 세이브 없음: 현재 게스트 데이터를 그대로 클라우드에 자동 업로드(승계) */
      return caCloudUploadNow('link').then(function(up){
        toast('☁️ 게스트 데이터가 Google 계정에 연동·저장되었습니다 (최고 Stage ' + caCloudFmtNum(up.maxStage) + ' · 윤회 ' + up.rebirths + '회)');
        caCloudAfterAuthFlow();
        return { ok: true, case: 'A', maxStage: up.maxStage, rebirths: up.rebirths };
      });
    }
    var cloud = res.save || {};
    var localCode = caCloudCurrentCode();
    var cloudSig = caCloudCodeSig(cloud.saveCode);
    if (localCode && cloudSig && caCloudCodeSig(localCode) === cloudSig){
      /* 이미 같은 세이브 — 바로 최신 상태로 기록 */
      _cloudLastCode = cloud.saveCode; _cloudDirty = false;
      _cloudAuth.lastSyncAt = Date.now(); _cloudAuth.lastSyncSig = cloudSig; caCloudPersistAuth();
      toast('☁️ Google 계정에 연동되었습니다 · 이미 최신 상태입니다');
      caCloudAfterAuthFlow();
      return { ok: true, case: 'synced' };
    }
    if (local.fresh){
      /* Case B — 클라우드 있음 + 게스트가 사실상 초기 상태: 묻지 않고 클라우드 세이브 자동 불러오기 */
      var r = caCloudApplyCloudSave(cloud);
      if (!r || !r.ok){
        toast('클라우드 세이브를 불러오지 못했습니다: ' + ((r && r.msg) || ''));
        caCloudAfterAuthFlow();
        return { ok: false, case: 'B', msg: (r && r.msg) || '' };
      }
      toast('☁️ 클라우드 세이브를 불러왔습니다 (최고 Stage ' + caCloudFmtNum(cloud.maxStage || 1) + ' · 윤회 ' + (Number(cloud.rebirths) || 0) + '회)');
      caCloudAfterAuthFlow();
      return { ok: true, case: 'B', maxStage: cloud.maxStage, rebirths: cloud.rebirths };
    }
    if (prevLinkedSub && prevLinkedSub === payload.sub){
      /* 같은 기기에서 같은 계정에 다시 연결 — 이 기기의 최신 진행을 이어서 올린다 */
      return caCloudUploadNow('relink').then(function(up){
        toast('☁️ 클라우드에 최신 진행을 저장했습니다 (최고 Stage ' + caCloudFmtNum(up.maxStage) + ' · 윤회 ' + up.rebirths + '회)');
        caCloudAfterAuthFlow();
        return { ok: true, case: 'continuation' };
      });
    }
    /* Case C — v1.0.9: 충돌 비교 창 없이 진행도가 높은 쪽을 자동 최신 유지.
       · 이 기기(게스트)가 더 높으면 → 클라우드를 밀어내고 이 기기 기록을 업로드 (밀려난 클라우드는 백업 1건)
       · 클라우드가 더 높으면 → 클라우드를 불러오고 이 기기 기록을 백업 1건으로 보관 */
    var cloudInfoC = caCloudCloudInfo(cloud);
    var localCmpC = { stage: local.stage, maxStage: local.maxStage, rebirths: local.rebirths, totalGold: local.totalGold, savedAt: local.lastSavedAt };
    var cmpC = caCloudCmpLatest(cloudInfoC, localCmpC);
    if (cmpC < 0){
      caCloudSavePrevBackup(cloud.saveCode, 'cloud', cloudInfoC);
      return caCloudUploadNow('link-latest').then(function(up){
        toast('☁️ 이 기기의 최신 진행을 클라우드에 유지했습니다 · 밀려난 기록은 [직전 기록 복구]에 보관');
        caCloudAfterAuthFlow();
        return { ok: true, case: 'C', winner: 'local', backup: true, maxStage: up.maxStage, rebirths: up.rebirths };
      });
    }
    caCloudSavePrevBackup(localCode, 'local', localCmpC);
    var rC = caCloudApplyCloudSave(cloud);
    if (!rC || !rC.ok){
      toast('클라우드 세이브를 불러오지 못했습니다: ' + ((rC && rC.msg) || ''));
      caCloudAfterAuthFlow();
      return { ok: false, case: 'C', winner: 'cloud', msg: (rC && rC.msg) || '' };
    }
    toast('☁️ 클라우드의 최신 진행을 불러왔습니다 · 밀려난 기록은 [직전 기록 복구]에 보관');
    caCloudAfterAuthFlow();
    return { ok: true, case: 'C', winner: 'cloud', backup: true, maxStage: cloud.maxStage, rebirths: cloud.rebirths };
  }).catch(function(err){
    _cloudAuth = null; caCloudPersistAuth();
    _cloudPendingChoice = null;
    try { sessionStorage.removeItem('cg:cloudReauthTried'); } catch (e) {}
    toast('☁️ 클라우드 연결 실패: ' + ((err && err.message) || '잠시 후 다시 시도해 주세요'));
    caCloudAfterAuthFlow();
    return { ok: false, code: (err && err.code) || 'error', msg: err && err.message };
  }).then(function(out){
    _cloudHold = false; _cloudBusy = false;
    caCloudNotifyRankIdentity();   /* 로그인·실패 시 랭킹 정체성 재적용(계정 ↔ 게스트 분리) */
    return out;
  });
}

/* ---------- 수동 버튼 ---------- */
function caCloudSaveNowClick(){
  if (!caCloudAuthValid()){ toast('Google 로그인 세션이 만료되었습니다. 다시 연결해 주세요'); caCloudRefreshSettings(); return; }
  if (_cloudBusy) return;
  _cloudBusy = true; _cloudHold = true;
  try { if (typeof saveGame === 'function') saveGame('cloud'); } catch (e) {}
  caCloudUploadNow('manual').then(function(res){
    toast('☁️ 클라우드에 저장했습니다 (최고 Stage ' + caCloudFmtNum(res.maxStage) + ' · 윤회 ' + res.rebirths + '회)');
  }, function(err){
    toast('☁️ 클라우드 저장 실패: ' + ((err && err.message) || '잠시 후 다시 시도해 주세요'));
    if (err && err.status === 401) caCloudAuthExpiredReset();
  }).then(function(){
    _cloudHold = false; _cloudBusy = false;
    caCloudRefreshSettings();
  });
}
function caCloudLoadCompareCards(cloud, local){
  var h = '<div class="ca-cloud-compare">';
  h += '<div class="ca-cloud-card cloud"><b>☁️ 클라우드 세이브</b>'
    + '<div class="ca-cloud-prog">최고 Stage <strong>' + caCloudFmtNum(cloud.maxStage || 1) + '</strong> · 윤회 <strong>' + (Number(cloud.rebirths) || 0) + '</strong>회</div>'
    + '<small>저장 시각: ' + caCloudFmtTime(Number(cloud.updatedAtMs) || Date.parse(cloud.updatedAt) || 0) + '</small></div>';
  h += '<div class="ca-cloud-card local"><b>🎮 현재 기기</b>'
    + '<div class="ca-cloud-prog">최고 Stage <strong>' + caCloudFmtNum(local.maxStage) + '</strong> · 윤회 <strong>' + local.rebirths + '</strong>회</div>'
    + '<small>지금 이 기기에 저장된 진행도 (불러오면 덮어써짐)</small></div>';
  h += '</div>';
  return h;
}
function caCloudLoadAskClick(){
  if (!caCloudAuthValid()){ toast('Google 로그인 세션이 만료되었습니다. 다시 연결해 주세요'); caCloudRefreshSettings(); return; }
  if (_cloudBusy) return;
  _cloudBusy = true; _cloudHold = true;
  caCloudApi('/api/sync/load', 'POST', {}).then(function(res){
    if (!res.exists){
      toast('☁️ 클라우드에 저장된 세이브가 없습니다');
      _cloudBusy = false; _cloudHold = false;
      caCloudRefreshSettings();
      return;
    }
    var local = caCloudLocalInfo();
    var cloud = res.save;
    var h = '<div class="cloud-modal">'
      + '<h2>⬇️ 클라우드에서 불러오기</h2>'
      + '<div class="m-sub">이 Google 계정의 클라우드 세이브로 이 기기의 현재 세이브를 덮어씁니다.</div>'
      + caCloudLoadCompareCards(cloud, local)
      + '<div class="ca-cloud-note">⚠️ 지금 이 기기의 세이브(최고 Stage ' + caCloudFmtNum(local.maxStage) + ' · 윤회 ' + local.rebirths + '회)는 클라우드 세이브로 바뀝니다. 필요하면 먼저 📦 세이브 코드 백업으로 현재 데이터를 내보내 두세요.</div>'
      + '<div class="m-actions"><button class="btn" type="button" data-act="cloudCancel">취소</button>'
      + '<button class="btn gold" type="button" data-act="cloudLoadConfirm">☁️ 클라우드 세이브 불러오기</button></div>'
      + '</div>';
    if (typeof openModal === 'function') openModal(h, 'cloud');
    _cloudBusy = false; _cloudHold = false;
  }, function(err){
    toast('☁️ 클라우드 확인 실패: ' + ((err && err.message) || '잠시 후 다시 시도해 주세요'));
    if (err && err.status === 401) caCloudAuthExpiredReset();
    _cloudBusy = false; _cloudHold = false;
    caCloudRefreshSettings();
  });
}
function caCloudLoadConfirmClick(){
  if (!caCloudAuthValid()){ toast('Google 로그인 세션이 만료되었습니다. 다시 연결해 주세요'); return; }
  if (_cloudBusy) return;
  _cloudBusy = true; _cloudHold = true;
  caCloudApi('/api/sync/load', 'POST', {}).then(function(res){
    if (!res.exists){
      toast('☁️ 클라우드에 저장된 세이브가 없습니다');
    } else {
      var r = caCloudApplyCloudSave(res.save);
      if (r && r.ok) toast('☁️ 클라우드 세이브를 불러왔습니다 (최고 Stage ' + caCloudFmtNum(res.save.maxStage || 1) + ' · 윤회 ' + (Number(res.save.rebirths) || 0) + '회)');
      else toast('클라우드 세이브를 불러오지 못했습니다: ' + ((r && r.msg) || ''));
    }
  }, function(err){
    toast('☁️ 클라우드 불러오기 실패: ' + ((err && err.message) || '잠시 후 다시 시도해 주세요'));
    if (err && err.status === 401) caCloudAuthExpiredReset();
  }).then(function(){
    _cloudHold = false; _cloudBusy = false;
    caCloudAfterAuthFlow();
  });
}
function caCloudLogoutClick(){
  /* 서버의 장기 세션 토큰도 함께 폐기 (실패해도 로컬 로그아웃은 그대로 진행) */
  if (_cloudAuth && _cloudAuth.sessionToken){
    try {
      var tok = _cloudAuth.sessionToken;
      caCloudApi('/api/sync/logout', 'POST', { sessionToken: tok }).catch(function(){});
    } catch (e) {}
  }
  _cloudAuth = null; caCloudPersistAuth();
  _cloudLastCode = ''; _cloudDirty = false; _cloudPendingChoice = null;
  if (_cloudTimer){ try { clearTimeout(_cloudTimer); } catch (e) {} _cloudTimer = null; }
  try { if (typeof window !== 'undefined' && window.google && google.accounts && google.accounts.id && google.accounts.id.disableAutoSelect) google.accounts.id.disableAutoSelect(); } catch (e) {}
  try { sessionStorage.removeItem('cg:cloudReauthTried'); } catch (e) {}
  caCloudNotifyRankIdentity();   /* 로그아웃 → 랭킹은 게스트(cg:uid) 정체성으로 분리 (#1434) */
  toast('Google 계정 연결을 해제했습니다 · 클라우드 세이브는 그대로 보관됩니다');
  caCloudRefreshSettings();
}

/* ---------- 클라우드 데이터 삭제 ---------- */
function caCloudDeleteAskClick(){
  if (!_cloudAuth){ toast('Google 계정이 연결되어 있지 않습니다'); return; }
  if (!caCloudAuthValid()){ toast('Google 로그인 세션이 만료되었습니다. 다시 연결한 뒤 삭제해 주세요'); caCloudRefreshSettings(); return; }
  var h = '<div class="cloud-modal">'
    + '<h2>🗑️ 클라우드 데이터 삭제</h2>'
    + '<div class="m-sub">Google 계정(<b>' + caCloudEsc(_cloudAuth.email || '') + '</b>)에 저장된 클라우드 세이브를 영구 삭제하고 연동을 해제합니다.</div>'
    + '<div class="ca-cloud-note">✅ 이 기기의 게임 데이터(로컬 세이브)는 그대로 유지됩니다. 클라우드에 저장된 데이터만 삭제되며 되돌릴 수 없습니다.</div>'
    + '<div class="m-actions"><button class="btn" type="button" data-act="cloudCancel">취소</button>'
    + '<button class="btn crimson" type="button" data-act="cloudDeleteConfirm">🗑️ 클라우드 데이터 삭제</button></div>'
    + '</div>';
  if (typeof openModal === 'function') openModal(h, 'cloud');
}
function caCloudDeleteConfirmClick(){
  if (!caCloudAuthValid() || !_cloudAuth){ toast('Google 로그인 세션이 만료되었습니다. 다시 연결해 주세요'); return; }
  if (_cloudBusy) return;
  _cloudBusy = true; _cloudHold = true;
  caCloudApi('/api/sync/account', 'DELETE', {}).then(function(){
    _cloudAuth = null; caCloudPersistAuth();
    _cloudLastCode = ''; _cloudDirty = false; _cloudPendingChoice = null;
    if (_cloudTimer){ try { clearTimeout(_cloudTimer); } catch (e) {} _cloudTimer = null; }
    caCloudNotifyRankIdentity();   /* 클라우드 삭제·연동 해제 → 랭킹은 게스트 정체성으로 분리 (#1434) */
    try { sessionStorage.removeItem('cg:cloudReauthTried'); } catch (e) {}
    try { if (typeof window !== 'undefined' && window.google && google.accounts && google.accounts.id && google.accounts.id.disableAutoSelect) google.accounts.id.disableAutoSelect(); } catch (e) {}
    toast('☁️ 클라우드 데이터를 삭제하고 Google 연동을 해제했습니다');
  }, function(err){
    toast('☁️ 클라우드 데이터 삭제 실패: ' + ((err && err.message) || '잠시 후 다시 시도해 주세요'));
    if (err && err.status === 401) caCloudAuthExpiredReset();
  }).then(function(){
    _cloudHold = false; _cloudBusy = false;
    caCloudAfterAuthFlow();
  });
}

/* ---------- v1.0.9 수동 버튼: ☁️ 지금 동기화 · ⏪ 직전 기록 복구 ---------- */
function caCloudSyncNowClick(){
  if (!caCloudAuthValid()){ toast('Google 로그인 세션이 만료되었습니다. 다시 연결해 주세요'); caCloudRefreshSettings(); return; }
  if (_cloudBusy || _cloudCheckPending) return;
  caCloudCheckRemoteLatest({ force: true, manual: true }).then(function(out){
    if (!out || !out.ok){
      toast('☁️ 동기화 실패: ' + ((out && out.msg) || '잠시 후 다시 시도해 주세요'));
    } else if (out.action === 'same'){
      toast('☁️ 이미 최신 상태입니다');
    }
    caCloudRefreshSettings();
  }, function(){
    caCloudRefreshSettings();
  });
}
function caCloudRestoreAskClick(){
  var bk = caCloudReadPrevBackup();
  if (!bk){ toast('복구할 직전 기록이 없습니다'); caCloudRefreshSettings(); return; }
  var sm = bk.summary || {};
  var text = sm.text || ('최고 Stage ' + caCloudFmtNum(sm.maxStage) + ' · 윤회 ' + (Number(sm.rebirths) || 0) + '회');
  var h = '<div class="cloud-modal">'
    + '<h2>⏪ 직전 기록 복구</h2>'
    + '<div class="m-sub">자동 최신 유지로 밀려나 백업해 둔 기록 1건을 되돌립니다.</div>'
    + '<div class="ca-cloud-compare">'
    + '<div class="ca-cloud-card cloud"><b>⏪ 백업된 직전 기록</b>'
    + '<div class="ca-cloud-prog">' + caCloudEsc(text) + '</div>'
    + '<small>' + (bk.source === 'cloud' ? '클라우드에서 밀려난 기록' : '이 기기에서 밀려난 기록') + ' · 저장 ' + caCloudFmtTime(bk.savedAt) + '</small></div>'
    + '</div>'
    + '<div class="ca-cloud-note">⚠️ 지금 진행 중인 기록은 새 백업 1건으로 바뀌어 보관됩니다(다시 되돌리기 가능). 로그인 상태면 복구한 기록을 클라우드에도 바로 반영합니다.</div>'
    + '<div class="m-actions"><button class="btn" type="button" data-act="cloudCancel">취소</button>'
    + '<button class="btn gold" type="button" data-act="cloudRestoreConfirm">⏪ 이 기록으로 복구</button></div>'
    + '</div>';
  if (typeof openModal === 'function') openModal(h, 'cloud');
}
function caCloudRestoreConfirmClick(){
  var bk = caCloudReadPrevBackup();
  if (!bk){ toast('복구할 직전 기록이 없습니다'); caCloudAfterAuthFlow(); return; }
  if (_cloudBusy) return;
  _cloudBusy = true; _cloudHold = true;
  var prevCode = '', prevInfo = null;
  try {
    prevCode = caCloudBundleCode();
    prevInfo = caCloudLocalInfo();
    prevInfo.savedAt = prevInfo.lastSavedAt;
  } catch (e) {}
  var r = (typeof importSaveBundle === 'function') ? importSaveBundle(bk.code, { preserveSavedAt: true }) : importSaveCode(bk.code, { preserveSavedAt: true });
  if (!r || !r.ok){
    _cloudHold = false; _cloudBusy = false;
    toast('직전 기록을 복구하지 못했습니다: ' + ((r && r.msg) || ''));
    caCloudAfterAuthFlow();
    return;
  }
  /* 되돌리기용 스왑 — 방금까지의 기록을 새 백업 1건으로 보관 */
  if (prevCode) caCloudSavePrevBackup(prevCode, 'local', prevInfo);
  else caCloudClearPrevBackup();
  var restored = caCloudLocalInfo();
  toast('⏪ 직전 기록을 복구했습니다 (' + caCloudSummary(restored).text + ')');
  caCloudNotifyRankState();   /* 복구한 기록 기준으로 랭킹 제출 갱신 (#1434) */
  if (caCloudAuthValid()){
    caCloudUploadNow('restore-backup').then(function(){
      toast('☁️ 복구한 기록을 클라우드에도 반영했습니다');
    }, function(err){
      toast('☁️ 클라우드 반영 실패: ' + ((err && err.message) || '잠시 후 다시 시도해 주세요'));
    }).then(function(){
      _cloudHold = false; _cloudBusy = false;
      caCloudAfterAuthFlow();
    });
  } else {
    _cloudHold = false; _cloudBusy = false;
    caCloudAfterAuthFlow();
  }
}

/* ---------- 시작 · 포그라운드 복귀 시 원격 최신 세이브 확인 (양방향 자동 동기화) ----------
   1) 앱을 열거나 백그라운드에서 돌아오면(로그인 유지 상태) 클라우드 상태를 확인한다(쿨다운 20초).
   2) v1.0.9 — 충돌 비교 창 없이 진행도(윤회 → 최고 스테이지 → 현재 스테이지 → 누적 골드 → 저장 시각)가
      더 높은 쪽을 자동으로 최신 유지한다. 밀려난 쪽은 cg:prevSaveBackup 에 1건만 백업(설정 → 데이터 [⏪ 직전 기록 복구]).
   3) 확인이 끝날 때까지(_cloudCheckPending) 자동 업로드를 보류해, 부팅 직후의 옛 로컬 세이브가 클라우드를 덮어쓰지 않게 한다. */
function caCloudCheckRemoteLatest(opts){
  opts = opts || {};
  var force = !!opts.force;
  if (typeof fetch !== 'function' || !caCloudAuthValid()){
    _cloudCheckPending = false;
    return Promise.resolve({ ok: false, code: 'no_auth' });
  }
  if (_cloudPendingChoice){ _cloudCheckPending = false; return Promise.resolve({ ok: false, code: 'pending' }); }
  if (_cloudBusy){ _cloudCheckPending = false; return Promise.resolve({ ok: false, code: 'busy' }); }
  if (!opts.armed && !opts.silentBusy){
    if (_cloudCheckPending) return Promise.resolve({ ok: false, code: 'checking' });
    var now0 = Date.now();
    if (!force && _cloudCheckAt && (now0 - _cloudCheckAt) < Math.max(1000, Number(CA_CLOUD_CFG.CHECK_COOLDOWN_MS) || 20000)) return Promise.resolve({ ok: false, code: 'cooldown' });
  }
  _cloudCheckAt = Date.now();
  _cloudCheckPending = true;
  /* 번들 코드를 만들며 exportSaveCode→saveGame('export') 가 lastSavedAt 를 새로 찍으므로, 저장돼 있던 시각은 미리 잡아둔다 */
  var localSavedAtBefore = (typeof S !== 'undefined' && S) ? Math.max(Number(S.lastSavedAt) || 0, Number(S.prevSavedAt) || 0) : 0;
  return caCloudApi('/api/sync/load', 'POST', {}).then(function(res){
    var out = { ok: true, action: 'none', exists: !!(res && res.exists) };
    if (!res || !res.exists || !res.save || typeof res.save.saveCode !== 'string') return out;
    var cloud = res.save;
    var localCode = caCloudBundleCode();
    if (!localCode){ out.action = 'no_local'; return out; }
    var cloudSig = caCloudCodeSig(cloud.saveCode);
    var localSig = caCloudCodeSig(localCode);
    if (cloudSig && localSig && cloudSig === localSig){
      _cloudLastCode = cloud.saveCode; _cloudDirty = false;
      _cloudAuth.lastSyncSig = localSig;
      _cloudAuth.lastCloudSig = cloudSig;
      _cloudAuth.lastSyncAt = Math.max(Number(_cloudAuth.lastSyncAt) || 0, Number(cloud.updatedAtMs) || 0);
      caCloudPersistAuth();
      out.action = 'same';
      return out;
    }
    if (cloudSig && _cloudAuth.lastCloudSig && _cloudAuth.lastCloudSig === cloudSig){
      /* v1.0.9 — 이미 이 클라우드 기록을 적용/동기화해 본 상태이고 클라우드에 새 변경이 없다 → 로컬이 최신(자동 업로드에 맡김).
         (적용 직후 로컬 재직렬화·진행 변화로 지문이 달라져 같은 기록을 반복 적용/백업하는 루프를 막는다) */
      out.action = 'local_newer';
      return out;
    }
    var localInfo = caCloudLocalInfo();
    if (localInfo.fresh && !_cloudDirty && !_cloudMissedSave){
      /* 이 기기가 사실상 새 회차(빈 슬롯) → 무조건 클라우드 세이브로 (밀려날 진행도가 없으니 백업 불필요) */
      var r0 = caCloudApplyCloudSave(cloud);
      if (r0 && r0.ok){
        toast('☁️ 다른 기기 최신 세이브 자동 동기화 (최고 Stage ' + caCloudFmtNum(cloud.maxStage || 1) + ')');
        caCloudRefreshSettings();
        out.action = 'auto_loaded'; out.fresh = true;
        return out;
      }
      out.action = 'apply_failed'; out.msg = r0 && r0.msg;
      return out;
    }
    /* v1.0.9 자동 최신 유지 — 진행도가 더 높은 쪽이 이긴다. 비교 창 없음. */
    localInfo.savedAt = localSavedAtBefore;
    var cloudInfo = caCloudCloudInfo(cloud);
    var cmp = caCloudCmpLatest(cloudInfo, localInfo);
    if (cmp < 0){
      /* 이 기기 진행도가 더 높음 → 클라우드에 업로드하고 밀려난 클라우드 기록을 백업 1건으로 보관 */
      _cloudBusy = true;
      caCloudSavePrevBackup(cloud.saveCode, 'cloud', cloudInfo);
      return caCloudUploadNow('latest-local').then(function(){
        _cloudBusy = false;
        toast('☁️ 이 기기의 최신 진행을 클라우드에 유지했습니다 · 밀려난 기록은 [직전 기록 복구]에 보관');
        caCloudRefreshSettings();
        out.action = 'auto_uploaded'; out.winner = 'local'; out.backup = true;
        return out;
      }, function(err){
        _cloudBusy = false;
        if (err && err.status === 401) caCloudAuthExpiredReset();
        out.action = 'upload_failed'; out.msg = err && err.message;
        return out;
      });
    }
    /* 클라우드 진행도가 더 높음(또는 동일) → 불러오고, 밀려난 이 기기 기록을 백업 1건으로 보관 */
    caCloudSavePrevBackup(localCode, 'local', localInfo);
    var r = caCloudApplyCloudSave(cloud);
    if (r && r.ok){
      toast('☁️ 다른 기기 최신 세이브 자동 동기화');
      caCloudRefreshSettings();
      out.action = 'auto_loaded'; out.winner = 'cloud'; out.backup = true;
      return out;
    }
    out.action = 'apply_failed'; out.msg = r && r.msg;
    return out;
  }).catch(function(err){
    if (err && err.status === 401) caCloudAuthExpiredReset();
    return { ok: false, code: (err && err.code) || 'error', msg: err && err.message };
  }).then(function(out){
    _cloudCheckPending = false;
    if (_cloudMissedSave){ _cloudMissedSave = false; try { caCloudOnLocalSave('post-check'); } catch (e) {} }
    return out;
  });
}

/* 장기 세션 토큰이 없는 기존 로그인(또는 둘 다 만료) — GSI 원탭/자동 재발급을 한 번 시도한다.
   Google 세션이 살아 있으면 credential 이 콜백으로 와서 같은 계정 세션을 새로 발급받고, 아니면 조용히 끝난다(설정에 재연결 안내). */
function caCloudSilentReauth(){
  if (typeof document === 'undefined') return;
  try { if (sessionStorage.getItem('cg:cloudReauthTried') === '1') return; sessionStorage.setItem('cg:cloudReauthTried', '1'); } catch (e) {}
  caCloudEnsureGsi().then(function(){
    if (!(typeof window !== 'undefined' && window.google && google.accounts && google.accounts.id)) return;
    google.accounts.id.initialize({
      client_id: CA_CLOUD_CFG.CLIENT_ID,
      callback: function(resp){
        if (!resp || !resp.credential) return;
        caCloudReauthCredential(resp.credential);
      },
      ux_mode: 'popup',
      auto_select: true,
      cancel_on_tap_outside: true,
      context: 'signin',
      itp_support: true
    });
    try { google.accounts.id.prompt(); } catch (e) {}
  }).catch(function(){});
}
function caCloudReauthCredential(credential){
  var payload = caCloudB64UrlJson(String(credential || '').split('.')[1] || '');
  if (!payload || !payload.sub || !payload.exp) return;
  if (!_cloudAuth || _cloudAuth.sub !== payload.sub){
    /* 다른 계정이면 평소 로그인 흐름(Case A/B/C)으로 */
    try { caCloudAcceptCredential(credential); } catch (e) {}
    return;
  }
  _cloudAuth.credential = credential;
  _cloudAuth.exp = Number(payload.exp) || 0;
  if (payload.email) _cloudAuth.email = payload.email;
  caCloudPersistAuth();
  caCloudNotifyRankIdentity();   /* 재인증 성공 → 랭킹 계정 정체성 복귀 (#1434) */
  _cloudBootCheckArmed = true;
  _cloudCheckAt = 0;   /* 재인증 직후 최초 확인은 쿨다운 없이 즉시 */
  try { caCloudCheckRemoteLatest({ reason: 'reauth', armed: true, force: true }); } catch (e) { _cloudCheckPending = false; }
}

/* 부팅 시 로그인 상태면 즉시 업로드를 잠그고 원격 확인을 예약한다 (boot() 이후에 실행) */
function caCloudArmBootCheck(){
  if (_cloudBootCheckArmed) return;
  if (!_cloudAuth) return;
  if (!caCloudAuthValid()){
    /* 1시간 지난 기존 로그인(세션 토큰 없음) 또는 30일 세션까지 만료 → GSI 원탭/자동 재발급 1회 시도 */
    caCloudSilentReauth();
    return;
  }
  _cloudBootCheckArmed = true;
  _cloudCheckPending = true;
  var kicked = false;
  var kick = function(){
    if (kicked) return;
    kicked = true;
    setTimeout(function(){
      try { caCloudCheckRemoteLatest({ reason: 'boot', armed: true, force: true }); } catch (e) { _cloudCheckPending = false; }
    }, 30);
  };
  if (typeof window !== 'undefined' && window.addEventListener){
    if (typeof document !== 'undefined' && document.readyState === 'complete') kick();
    else window.addEventListener('load', kick);
    setTimeout(kick, 1500);
  } else {
    setTimeout(kick, 0);
  }
}

/* ---------- 자동 동기화 (saveGame 래핑 · 25초 디바운스 · 이탈 시 flush) ---------- */
function caCloudOnLocalSave(reason){
  if (_cloudHold) return;
  if (reason === 'export') return;
  if (!caCloudAuthValid() || _cloudPendingChoice) return;
  _cloudSeq++;
  _cloudDirty = true;
  if (_cloudCheckPending){ _cloudMissedSave = true; return; }   /* 원격 확인이 끝난 뒤에 올린다 */
  if (_cloudTimer) return;   /* 연속 저장 중에도 타이머는 되감지 않는다 → 최소 25초 간격 업로드 */
  _cloudTimer = setTimeout(function(){
    _cloudTimer = null;
    caCloudAutoFlush();
  }, Math.max(50, Number(CA_CLOUD_CFG.DEBOUNCE_MS) || 25000));
}
function caCloudAutoFlush(){
  if (!_cloudDirty || _cloudHold || _cloudPendingChoice || _cloudBusy) return Promise.resolve(null);
  if (_cloudCheckPending){ _cloudMissedSave = true; return Promise.resolve(null); }   /* 원격 확인 끝나면 다시 시도 */
  if (!caCloudAuthValid()) return Promise.resolve(null);
  if (typeof document !== 'undefined' && document.hidden) return Promise.resolve(null);
  var seq = _cloudSeq;
  return caCloudUploadNow('auto').then(function(res){
    if (_cloudSeq !== seq && !_cloudTimer){
      _cloudTimer = setTimeout(function(){ _cloudTimer = null; caCloudAutoFlush(); }, 3000);
    }
    if (res && res.saved) caCloudRefreshSettings();
    return res;
  }, function(err){
    if (err && err.status === 401) caCloudAuthExpiredReset();
    return null;
  });
}
function caCloudFlushOnHide(){
  if (_cloudCheckPending) return;   /* 원격 최신 확인 전에는 옛 로컬로 덮어쓰지 않는다 */
  if (!_cloudDirty || _cloudHold || _cloudPendingChoice || _cloudBusy || !caCloudAuthValid()) return;
  var code = caCloudCurrentCode();
  if (!code || code === _cloudLastCode || code.length > CA_CLOUD_CFG.FLUSH_MAX_BYTES) return;
  var token = caCloudAuthToken();
  if (!token) return;
  try {
    fetch(CA_CLOUD_CFG.WORKER_URL + '/api/sync/save', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify(caCloudAuthBody({ saveCode: code }))
    });
    _cloudLastCode = code; _cloudDirty = false;
    _cloudAuth.lastSyncAt = Date.now(); _cloudAuth.lastSyncSig = caCloudCodeSig(code); _cloudAuth.lastCloudSig = _cloudAuth.lastSyncSig; caCloudPersistAuth();
    try { window.__caSyncN = (window.__caSyncN || 0) + 1; } catch (e) {}
  } catch (e) {}
}

/* ---------- 시작: 저장된 로그인 상태 복원 · saveGame 래핑 · 이탈/복귀 훅 ---------- */
_cloudAuth = caCloudReadAuth();
(function(){
  if (typeof saveGame === 'function' && !saveGame.__caCloudWrapped){
    var origSaveGame = saveGame;
    var wrappedSaveGame = function(reason){
      var res = origSaveGame.apply(this, arguments);
      try { if (!_cloudHold) caCloudOnLocalSave(reason || 'auto'); } catch (e) {}
      return res;
    };
    wrappedSaveGame.__caCloudWrapped = true;
    saveGame = wrappedSaveGame;
  }
  /* 슬롯 전환 · 슬롯 삭제 후에도 3슬롯 번들 + 활성 슬롯 변경이 자동 동기화 대상이 된다 */
  if (typeof switchSaveSlot === 'function' && !switchSaveSlot.__caCloudWrapped){
    var origSwitchSlot = switchSaveSlot;
    var wrappedSwitchSlot = function(n){
      var res = origSwitchSlot.apply(this, arguments);
      try { if (res && res.ok && !res.same) caCloudOnLocalSave('slot'); } catch (e) {}
      return res;
    };
    wrappedSwitchSlot.__caCloudWrapped = true;
    switchSaveSlot = wrappedSwitchSlot;
  }
  if (typeof deleteSaveSlot === 'function' && !deleteSaveSlot.__caCloudWrapped){
    var origDeleteSlot = deleteSaveSlot;
    var wrappedDeleteSlot = function(n){
      var res = origDeleteSlot.apply(this, arguments);
      try { if (res && res.ok) caCloudOnLocalSave('slot-delete'); } catch (e) {}
      return res;
    };
    wrappedDeleteSlot.__caCloudWrapped = true;
    deleteSaveSlot = wrappedDeleteSlot;
  }
})();
if (typeof document !== 'undefined' && document.addEventListener){
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState === 'hidden' || document.hidden) caCloudFlushOnHide();
    else { try { caCloudCheckRemoteLatest({ reason: 'visible' }); } catch (e) {} try { if (typeof caPingSend === 'function') caPingSend(false); } catch (e2) {} }
  });
}
if (typeof window !== 'undefined' && window.addEventListener){
  window.addEventListener('pagehide', caCloudFlushOnHide);
  window.addEventListener('online', function(){ try { caCloudAutoFlush(); caCloudCheckRemoteLatest({ reason: 'online' }); } catch (e) {} });
}
try { caCloudArmBootCheck(); } catch (e) {}
try { caCloudNotifyRankIdentity(); } catch (e) {}   /* 부팅 시 로그인 상태면 랭킹을 계정 정체성으로 전환 (#1434) */

/* ---------- 📊 익명 접속 통계 ping (로그인 여부 무관 · 앱 실행 시 + 1시간마다) ----------
   · localStorage 'cg:visitor' 에 익명 visitorId(UUID) 를 만들어 POST /ping (Worker 통계 전용 · 개인정보 없음)
   · 2026-12-22 — KV 일일 쓰기 한도 절약 + iOS 배터리·메모리 부담 완화: 2.5분 → 5분 간격, 최소 간격 90초 → 150초
   · v1.0.16 — Cloudflare KV 쓰기 절감: 5분 → 1시간(3600000ms) 간격, 최소 간격 150초 → 30분(1800000ms).
     서버도 st:on 재기록을 60분에 1회로 제한하므로(worker.js STATS_ONLINE_WRITE_GAP_MS) 첫 로드 1회 + 1시간마다만 보낸다.
   · 로컬(localhost·127.0.0.1·file://) 또는 자동화 브라우저(navigator.webdriver)에서는 전송하지 않는다 (통계 오염 방지)
   · 화면이 숨겨진 동안은 보내지 않고, 다시 보이면 MIN_GAP_MS 간격 제한 안에서 한 번 더 보낸다. */
var CA_PING_CFG = { VISITOR_KEY: 'cg:visitor', INTERVAL_MS: 3600000, MIN_GAP_MS: 1800000 };
var _pingTimer = null;
var _pingLastAt = 0;
function caPingVisitorId(){
  var id = '';
  try { id = localStorage.getItem(CA_PING_CFG.VISITOR_KEY) || ''; } catch (e) {}
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)){
    id = '';
    try {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') id = 'v-' + crypto.randomUUID();
    } catch (e2) { id = ''; }
    if (!id){
      var hex = '';
      try {
        var arr = new Uint8Array(16);
        if (typeof crypto !== 'undefined' && crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
        else for (var i = 0; i < 16; i++) arr[i] = Math.floor(Math.random() * 256);
        for (var j = 0; j < 16; j++) hex += (arr[j] < 16 ? '0' : '') + arr[j].toString(16);
      } catch (e3) { hex = String(Date.now()) + String(Math.random()).slice(2, 10); }
      id = 'v-' + hex.slice(0, 32);
    }
    try { localStorage.setItem(CA_PING_CFG.VISITOR_KEY, id); } catch (e4) {}
  }
  return id;
}
/* 🚧 통계 오염 방지 가드 — 로컬·자동화 브라우저(Playwright 의 navigator.webdriver=true 포함)에서는 /ping 을 보내지 않는다 */
function caPingAllowed(){
  try {
    if (typeof navigator !== 'undefined' && navigator && navigator.webdriver === true) return false;
    if (typeof location !== 'undefined' && location){
      if (location.protocol === 'file:') return false;
      var h = String(location.hostname || '').toLowerCase();
      if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '[::1]') return false;
    }
  } catch (e) {}
  return true;
}
function caPingSend(force){
  if (!caPingAllowed()) return Promise.resolve(null);
  var now = Date.now();
  if (!force && now - _pingLastAt < CA_PING_CFG.MIN_GAP_MS) return Promise.resolve(null);
  if (typeof document !== 'undefined' && document.hidden) return Promise.resolve(null);
  if (typeof fetch !== 'function') return Promise.resolve(null);
  _pingLastAt = now;
  try {
    return fetch(CA_CLOUD_CFG.WORKER_URL + '/ping', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: caPingVisitorId() })
    }).then(function(res){ return !!(res && res.ok); }, function(){ return false; });
  } catch (e) { return Promise.resolve(null); }
}
function caPingStart(){
  if (_pingTimer) return;
  if (!caPingAllowed()) return;          /* 로컬·Playwright 등 자동화 환경에서는 통계 전송 안 함 */
  caPingSend(true);
  if (typeof setInterval === 'function'){
    _pingTimer = setInterval(function(){
      if (typeof document !== 'undefined' && document.hidden) return;
      caPingSend(false);
    }, CA_PING_CFG.INTERVAL_MS);
  }
}
try { caPingStart(); } catch (e) {}
if (typeof window !== 'undefined'){
  window.CA_CLOUD = {
    config: CA_CLOUD_CFG,
    state: function(){
      return {
        linked: !!_cloudAuth,
        email: _cloudAuth ? (_cloudAuth.email || '') : '',
        sub: _cloudAuth ? (_cloudAuth.sub || '') : '',
        valid: caCloudAuthValid(),
        sessionValid: caCloudSessionValid(),
        hasSession: !!(_cloudAuth && _cloudAuth.sessionToken),
        sessionExp: _cloudAuth ? (Number(_cloudAuth.sessionExp) || 0) : 0,
        credValid: caCloudCredValid(),
        dirty: _cloudDirty,
        pending: !!_cloudPendingChoice,
        lastSyncAt: _cloudAuth ? (_cloudAuth.lastSyncAt || 0) : 0,
        lastCodeLen: _cloudLastCode.length,
        lastSyncSig: _cloudAuth ? (_cloudAuth.lastSyncSig || '') : '',
        checkAt: _cloudCheckAt,
        checkPending: _cloudCheckPending,
        bootCheckArmed: _cloudBootCheckArmed,
        busy: _cloudBusy,
        hold: _cloudHold
      };
    },
    acceptCredential: caCloudAcceptCredential,
    onCredential: caCloudOnGoogleCredential,
    loginClick: caCloudLoginClick,
    logout: caCloudLogoutClick,
    localInfo: caCloudLocalInfo,
    flushNow: function(){ return caCloudAutoFlush(); },
    checkRemote: caCloudCheckRemoteLatest,
    bundleCode: caCloudBundleCode,
    codeSig: caCloudCodeSig,
    setDebounceMs: function(ms){ CA_CLOUD_CFG.DEBOUNCE_MS = ms; },
    setCheckCooldownMs: function(ms){ CA_CLOUD_CFG.CHECK_COOLDOWN_MS = ms; },
    sectionHtml: caCloudSectionHtml,
    syncNow: caCloudSyncNowClick,
    restoreAsk: caCloudRestoreAskClick,
    restoreConfirm: caCloudRestoreConfirmClick,
    prevBackup: caCloudReadPrevBackup,
    clearPrevBackup: caCloudClearPrevBackup,
    cloudInfo: caCloudCloudInfo,
    cmpLatest: caCloudCmpLatest,
    ping: function(force){ return caPingSend(!!force); },
    visitorId: caPingVisitorId,
    decodeJwtPayload: function(cred){ return caCloudB64UrlJson(String(cred || '').split('.')[1] || ''); }
  };
}
