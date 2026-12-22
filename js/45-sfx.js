/* ===== 45-sfx : 효과음(SFX) — v11 고음질 스테레오 CC0 오디오 스프라이트 ===== */
/* S.sfx (cg:flags.sfx, 기본 ON) 로 켜고 끈다.
   assets/sfx_sprite.mp3 한 파일에 26종 효과음을 0.15초 무음 간격으로 담았다 (v1.0.15e).
   · 44.1kHz 스테레오 192kbps MP3 (약 45.26초 · 약 1,062KB) · 전체 -16.6 LUFS · True Peak -2.1 dBFS.
   · 과도한 리미터(-10.5 LUFS 강제 압축) 제거 — 슬롯별 자연 다이나믹(-20.5 ~ -15.5 LUFS, 최상단 피크만
     룩어헤드 억제, 초단발 click 은 압축 없이 피크 기준) / 모든 원음 CC0 1.0 · v1.0.15d~e Pixabay 원본 단일 음원.
   · 기존 18종 키 + v11 신규 5종(hitSword·hitArrow·hitHammer·hitMagic·ultShield) + v1.0.15b legend + v1.0.15d allyDown
     + v1.0.15e tabClick(탭 전환)·defeat(전멸) — mythic 슬롯은 제거(무음 · 호환 안전). 출처: work/_sfx_cc0/SOURCES.txt.

   · Web Audio AudioContext 가 있는 환경(PC·웹·안드로이드):
       fetch('assets/sfx_sprite.mp3') → decodeAudioData 1회 → AudioBufferSourceNode.start(0, start, dur)
       지연 0ms · 다중 동시 재생 · 슬롯별 게인 밸런싱.
   · AudioContext 가 없는 핸드폰 화면(iPhone 미니앱) 또는 로딩 실패:
       <audio src="assets/sfx_sprite.mp3"> 풀(pool)로 같은 스프라이트의 구간(start~start+dur)을 재생.
   · 단일 HTML 파일로 열 때를 위해 build.py 가 SFX_SPRITE_DATA_URI 에 data URI 를 심고,
     상대경로 fetch 가 막히면 그 data URI 로 한 번 더 시도한다.

   기존 API 100% 호환: sfxPlay(name) · SFX_DEFS 18키 · SFX_THROTTLE ·
   _sfxCalls/_sfxPlayed/_sfxAt · sfxOn() · cg:audio 글로벌 토글. */
var _sfxCtx = null;
var _sfxMaster = null;
var _sfxBuf = null;          /* 디코딩된 오디오 스프라이트 AudioBuffer */
var _sfxBufLoading = false;
var _sfxBufFailed = false;
var _sfxPending = [];        /* 디코딩 완료 직전 찰나에 들어온 재생 요청 */
var _sfxUseHtml = false;     /* Web Audio 로딩 실패 → HTMLAudioElement 폴백 */
var _sfxHtmlPool = [];
var _sfxHtmlPoolTried = false;
var _sfxHtmlIdx = 0;
var _sfxHtmlUnlocked = false;
var _sfxCalls = {};          /* 이름별 호출 횟수 (ON/OFF 와 무관하게 시도 수) */
var _sfxPlayed = {};         /* 이름별 실제 재생 횟수 (소리를 낸 횟수) */
var _sfxAt = {};             /* 이름별 마지막 재생 시각 — 연타 소리 제한 */
var _sfxActive = [];         /* v1.0.7 — 재생 중인 AudioBufferSourceNode 목록 (sfxFlush 용) */
var _sfxTotal = 0;
var _sfxPlayedTotal = 0;
var SFX_VOL = 0.525;           /* 100% 볼륨일 때 마스터 게인 — 기본 사용자 음량 60%(sfxVolNow) × 이 값 = 0.315
                                  (2026-12-22 60/60 기본 개편: 예전 75% × 0.42 = 0.315 와 같은 체감. 100%까지 올리면 예전보다 크게) */
var SFX_SPRITE_URL = 'assets/sfx_sprite.mp3?v=1.0.15e';   /* v1.0.15e — 뽑기 4단 사운드 개편(카드 셔플 · 하프 · 트럼펫 · 오케스트라 풀버전) · mythic 제거 · tabClick · defeat 신규 · upgrade/levelup 653304 · 캐시 갱신 */
var SFX_SPRITE_DATA_URI = '';  /* build.py --inline-sfx 로 단일 HTML 공유용 폴백을 심을 때만 채워진다(정식 빌드는 상대경로 사용) */
var SFX_HTML_POOL_SIZE = 6;
/* v14 — iOS 연타 보호: 종류별 최소 50ms 쿨다운(기존 click 40ms → 50ms). 연타해도 같은 소리가
   1초에 20번 넘게 겹치지 않게 하고, <audio> 풀이 전부 바쁘면 재생 중인 요소를 강제로 되감지 않고 소리를 버린다. */
var SFX_MIN_GAP_MS = 50;
/* 🎚 뽑기·전설/신화 강림 믹스 보강(2026-12-21 태완님 — "뽑기 오픈·신화 강림 효과음이 전투 타격음 대비 시원하게"):
   스프라이트 메타(SFX_DEFS.gain)는 원본 그대로 두고, 재생 시 추가 게인 배율만 얹는다.
   hit 0.80 → 실효 0.80 : gacha 0.82×1.28=1.05 · gachaGood 0.92×1.33=1.22 · gachaBig 0.95×1.42=1.35 · legend 0.92×1.45=1.33
   (v1.0.15e — mythic 슬롯 제거로 SFX_BOOST.mythic 도 제거. gachaGood 은 스프라이트 자체가 -20.5 LUFS 로 낮아졌다) */
var SFX_BOOST = { gacha: 1.28, gachaGood: 1.33, gachaBig: 1.42, legend: 1.45 };   /* v1.0.15b — legend(전설 전용 황금 팡파레) 추가 · v1.0.15e mythic 제거 */
function sfxGainOf(def, name){
  var g = (def && def.gain != null) ? def.gain : 1;
  if (name && SFX_BOOST[name]) g *= SFX_BOOST[name];
  return g;
}
function sfxGapMs(name){
  var g = (typeof SFX_THROTTLE !== 'undefined' && SFX_THROTTLE[name] != null) ? SFX_THROTTLE[name] : 0.05;
  return Math.max(SFX_MIN_GAP_MS, Math.round(g * 1000));
}

function sfxOn(){ return !S || S.sfx !== false; }
/* 마스터 게인 = 기준 게인 × 사용자 효과음 음량(기본 60%) — 0% 로 내리면 무음 */
function sfxMasterGain(){
  var v = (typeof sfxVolNow === 'function') ? sfxVolNow() : 0.6;
  return Math.max(0, Math.min(1.2, SFX_VOL * v));
}
/* 설정 슬라이더 즉시 반영 — Web Audio 마스터 게인 + HTML 폴백 풀은 다음 재생 때 새 음량 사용 */
function sfxApplyVolume(){
  var g = sfxMasterGain();
  /* 뮤트 후 해제(2026-12-22): 게인 노드가 사라졌으면 다시 만든다 */
  if (!_sfxMaster && g > 0 && sfxAvailable()){ try { sfxCtxGet(); } catch (e) {} }
  if (_sfxMaster && _sfxMaster.gain){ try { _sfxMaster.gain.value = g; } catch (e) {} }
  return g;
}

function sfxAvailable(){
  return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
}

function sfxCtxGet(){
  if (!sfxAvailable()) return null;
  /* iOS 가 컨텍스트를 닫아버린 경우(closed) 와 게인 노드 누락 복구 — 2026-12-22 소리 먹통 픽스 */
  if (_sfxCtx && _sfxCtx.state === 'closed'){ _sfxCtx = null; _sfxMaster = null; }
  if (_sfxCtx){
    if (!_sfxMaster && typeof _sfxCtx.createGain === 'function'){
      try { _sfxMaster = _sfxCtx.createGain(); _sfxMaster.gain.value = sfxMasterGain(); _sfxMaster.connect(_sfxCtx.destination); } catch (e) { _sfxMaster = null; }
    }
    return _sfxCtx;
  }
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    _sfxCtx = new AC();
    if (_sfxCtx && _sfxCtx.createGain){
      _sfxMaster = _sfxCtx.createGain();
      _sfxMaster.gain.value = sfxMasterGain();
      _sfxMaster.connect(_sfxCtx.destination);
    }
  } catch (e) { _sfxCtx = null; _sfxMaster = null; }
  return _sfxCtx;
}

/* iOS 는 AudioContext 상태가 'suspended' 뿐 아니라 'interrupted'(중단) 로도 멈춘다
   → running 이 아니면 항상 resume (2026-12-22 소리 먹통 픽스: suspended 만 보던 조건 보정) */
function sfxResumeCtx(ctx){
  if (!ctx) return false;
  if (ctx.state !== 'running' && typeof ctx.resume === 'function'){
    try {
      var r = ctx.resume();
      if (r && typeof r.then === 'function') r.then(function(){}, function(){});
    } catch (e) {}
  }
  return true;
}

/* 첫 사용자 터치에서 AudioContext 를 만들고 잠긴 상태면 깨운다 (iOS 자동재생 정책).
   AudioContext 가 없으면 <audio> 풀을 만들고 무음 재생으로 잠금을 해제한다. */
function sfxUnlock(){
  var ctx = sfxCtxGet();
  if (ctx){
    sfxResumeCtx(ctx);
    if (!_sfxBuf && !_sfxBufFailed && !_sfxBufLoading) _sfxLoadBuf();
    return true;
  }
  _sfxHtmlUnlock();
  return false;
}
function sfxResume(){
  if (!_sfxCtx){
    if (!sfxAvailable()) _sfxHtmlUnlock();
    return false;
  }
  sfxResumeCtx(_sfxCtx);
  return true;
}

function _sfxNow(){ return (typeof nowMs === 'function') ? nowMs() : (new Date()).getTime(); }

/* ─────────────────────────── Web Audio: fetch → decode 1회 ─────────────────────────── */
function _sfxFetchFn(){
  if (typeof window !== 'undefined' && typeof window.fetch === 'function') return window.fetch;
  if (typeof fetch === 'function') return fetch;
  return null;
}

function _sfxLoadBuf(){
  if (_sfxBuf) return true;
  if (_sfxBufLoading) return false;
  var ctx = sfxCtxGet();
  if (!ctx) return false;
  var ffn = _sfxFetchFn();
  if (!ffn || typeof ctx.decodeAudioData !== 'function'){ _sfxOnBufFail(); return false; }

  var urls = [SFX_SPRITE_URL];
  if (SFX_SPRITE_DATA_URI) urls.push(SFX_SPRITE_DATA_URI);
  _sfxBufLoading = true;
  var idx = 0;

  function decode(ab){
    if (!ab){ attempt(); return; }
    var done = false;
    function ok(b){ if (done) return; done = true; if (!b) { attempt(); return; } _sfxOnBufReady(ctx, b); }
    function bad(){ if (done) return; done = true; attempt(); }
    try {
      var r = ctx.decodeAudioData(ab, ok, bad);
      if (r && typeof r.then === 'function') r.then(ok, bad);
    } catch (e) { bad(); }
  }
  function attempt(){
    if (_sfxBuf) return;
    if (idx >= urls.length){ _sfxOnBufFail(); return; }
    var url = urls[idx++];
    var p = null;
    try { p = ffn(url); } catch (e) { attempt(); return; }
    if (!p || typeof p.then !== 'function'){ attempt(); return; }
    p.then(function(res){
      if (!res || res.ok === false || typeof res.arrayBuffer !== 'function'){ attempt(); return; }
      var abp = null;
      try { abp = res.arrayBuffer(); } catch (e) { attempt(); return; }
      if (abp && typeof abp.then === 'function'){
        abp.then(function(ab){ decode(ab); }, function(){ attempt(); });
      } else {
        decode(abp);
      }
    }, function(){ attempt(); });
  }
  attempt();
  return !!_sfxBuf;
}

function _sfxOnBufReady(ctx, buf){
  _sfxBuf = buf;
  _sfxBufLoading = false;
  _sfxBufFailed = false;
  _sfxUseHtml = false;
  /* 디코딩 완료 직전 찰나에 들어온 재생 요청을 그대로 재생 */
  var pend = _sfxPending; _sfxPending = [];
  for (var i = 0; i < pend.length; i++){
    var p = pend[i];
    if (_sfxNow() - p.t <= 500) _sfxStartBuf(ctx, SFX_DEFS[p.name] || SFX_DEFS.click, p.name);
  }
}

function _sfxOnBufFail(){
  _sfxBufLoading = false;
  _sfxBufFailed = true;
  _sfxUseHtml = true;
  /* 디코딩 대기 중이던 요청은 HTMLAudio 폴백으로 */
  var pend = _sfxPending; _sfxPending = [];
  for (var i = 0; i < pend.length; i++){
    var p = pend[i];
    if (_sfxNow() - p.t <= 500) _sfxHtmlPlay(SFX_DEFS[p.name] || SFX_DEFS.click, p.name);
  }
}

/* AudioBufferSourceNode.start(0, start, dur) 로 슬롯 구간만 정확히 재생 */
function _sfxStartBuf(ctx, def, name){
  try {
    if (!_sfxBuf || typeof ctx.createBufferSource !== 'function') return false;
    var src = ctx.createBufferSource();
    if (!src) return false;
    src.buffer = _sfxBuf;
    var gainVal = sfxGainOf(def, name);
    var out = src;
    var g = null;                         /* v12: 재생 종료 후 disconnect 하기 위해 참조 유지 */
    if (typeof ctx.createGain === 'function'){
      g = ctx.createGain();
      if (g && g.gain){
        try {
          if (typeof g.gain.setValueAtTime === 'function') g.gain.setValueAtTime(gainVal, ctx.currentTime || 0);
          else g.gain.value = gainVal;
        } catch (e) { try { g.gain.value = gainVal; } catch (e2) {} }
      }
      try { src.connect(g); } catch (e) {}
      out = g;
    }
    try {
      if (_sfxMaster) out.connect(_sfxMaster); else out.connect(ctx.destination);
    } catch (e) {}
    if (typeof src.start !== 'function') return false;
    /* v12 — 재생이 끝나면 노드 연결을 끊어 WKWebView 오디오 그래프 누적을 막는다 */
    src.onended = function(){
      for (var ai = 0; ai < _sfxActive.length; ai++){
        if (_sfxActive[ai] && _sfxActive[ai].src === src){ _sfxActive.splice(ai, 1); break; }
      }
      try { src.disconnect(); } catch (e) {}
      try { if (g && g.disconnect) g.disconnect(); } catch (e2) {}
      src.onended = null;
    };
    src.start(0, def.start || 0, def.dur || 0.2);
    if (_sfxActive.length > 24) _sfxActive.shift();      /* 누수 방지 상한 */
    _sfxActive.push({ src: src, g: g });
    _sfxPlayed[name] = (_sfxPlayed[name] || 0) + 1;
    _sfxPlayedTotal++;
    return true;
  } catch (e) { return false; }
}

/* v1.0.7 — 재생 중인 효과음 노드·HTML 풀·대기 큐를 모두 정지·해제한다.
   iOS 보스전 전환(challengeBoss) 순간 기존 오디오 꼬리를 깔끔히 비우는 용도 (BGM 노드는 유지). */
function sfxFlush(){
  var A = _sfxActive;
  for (var i = 0; i < A.length; i++){
    var o = A[i];
    if (!o) continue;
    try { if (o.src) o.src.onended = null; } catch (e) {}
    try { if (o.src && typeof o.src.stop === 'function') o.src.stop(0); } catch (e) {}
    try { if (o.src) o.src.disconnect(); } catch (e) {}
    try { if (o.g && o.g.disconnect) o.g.disconnect(); } catch (e) {}
  }
  A.length = 0;
  try { _sfxPending.length = 0; } catch (e) {}
  for (var k = 0; k < _sfxHtmlPool.length; k++){
    var a = _sfxHtmlPool[k];
    if (!a) continue;
    try { a.pause(); } catch (e) {}
    try { a.currentTime = 0; } catch (e) {}
    if (a.__sfxTimer){ try { clearTimeout(a.__sfxTimer); } catch (e) {} a.__sfxTimer = null; }
    a.__sfxBusy = false;
  }
  return true;
}

/* ─────────────────────── <audio> 풀: AudioContext 없는 화면용 폴백 ─────────────────────── */
function _sfxHtmlSupported(){
  try {
    if (typeof document === 'undefined' || !document.createElement) return false;
    var a = document.createElement('audio');
    return !!(a && typeof a.play === 'function' && ('currentTime' in a || typeof a.currentTime === 'number'));
  } catch (e) { return false; }
}

function _sfxHtmlPoolGet(){
  /* v14 — SFX 가 꺼져 있으면 풀을 만들지 않는다. (예전엔 첫 터치의 sfxUnlock 이 SFX OFF 상태에서도
     preload=auto <audio> 6개 × 584KB 스프라이트를 미리 받아 iOS 미디어 메모리를 잡아먹었다) */
  if (sfxOn() === false) return [];
  if (_sfxHtmlPool.length || _sfxHtmlPoolTried) return _sfxHtmlPool;
  _sfxHtmlPoolTried = true;
  if (!_sfxHtmlSupported()) return _sfxHtmlPool;
  for (var i = 0; i < SFX_HTML_POOL_SIZE; i++){
    try {
      var a = document.createElement('audio');
      a.preload = 'auto';
      a.__sfxBusy = false;
      a.__sfxTimer = null;
      try { a.src = SFX_SPRITE_URL; } catch (e) {}
      (function(el){
        if (typeof el.addEventListener === 'function'){
          el.addEventListener('error', function(){
            try {
              if (SFX_SPRITE_DATA_URI && el.src && String(el.src).indexOf('data:') !== 0) el.src = SFX_SPRITE_DATA_URI;
            } catch (e) {}
          });
          /* v12 — 재생 종료 이벤트로 풀 슬롯을 바로 돌려놓고 대기 타이머도 정리 (누수 방지) */
          el.addEventListener('ended', function(){
            el.__sfxBusy = false;
            if (el.__sfxTimer){ try { clearTimeout(el.__sfxTimer); } catch (e) {} el.__sfxTimer = null; }
          });
        }
      })(a);
      if (typeof a.load === 'function'){ try { a.load(); } catch (e) {} }
      _sfxHtmlPool.push(a);
    } catch (e) {}
  }
  return _sfxHtmlPool;
}

function _sfxHtmlUnlock(){
  var pool = _sfxHtmlPoolGet();
  if (!pool.length) return false;
  if (_sfxHtmlUnlocked) return true;
  _sfxHtmlUnlocked = true;
  /* iOS: 첫 사용자 제스처 안에서 풀의 첫 요소 하나만 무음으로 재생해 <audio> 잠금을 해제
     (v14 — 6개를 한꺼번에 muted play 하던 것을 1개로 줄여 미디어 프로세스 부담을 낮춤) */
  for (var i = 0; i < 1 && i < pool.length; i++){
    (function(a){
      try {
        a.__sfxUnlockVol = a.volume;
        a.muted = true;
        try { a.volume = 0; } catch (e) {}
        var stop = function(){
          try { a.pause(); } catch (e) {}
          try { a.currentTime = 0; } catch (e) {}
          try { a.muted = false; a.volume = (a.__sfxUnlockVol == null ? 1 : a.__sfxUnlockVol); } catch (e) {}
        };
        var pr = a.play();
        if (pr && typeof pr.then === 'function') pr.then(stop, function(){ stop(); });
        else setTimeout(stop, 0);
      } catch (e) {}
    })(pool[i]);
  }
  return true;
}

function _sfxHtmlPlay(def, name){
  var pool = _sfxHtmlPoolGet();
  if (!pool.length) return false;
  var a = null;
  for (var k = 0; k < pool.length; k++){
    var idx = (_sfxHtmlIdx + k) % pool.length;
    if (!pool[idx].__sfxBusy){ a = pool[idx]; _sfxHtmlIdx = (idx + 1) % pool.length; break; }
  }
  /* v14 — 풀 6개가 모두 재생 중이면 재생 중인 <audio> 를 강제로 되감아 덮어쓰지 않고 이 소리를 버린다 */
  if (!a) return false;
  var startT = def.start || 0;
  var durS = Math.max(0.05, def.dur || 0.2);
  var gainVal = sfxGainOf(def, name);
  try {
    a.__sfxBusy = true;
    try { a.volume = Math.max(0, Math.min(1, sfxMasterGain() * 1.9 * gainVal)); } catch (e) {}
    try { a.currentTime = startT; } catch (e) {}
    var seekAndPlay = function(){
      try {
        if (a.readyState >= 1 && Math.abs(a.currentTime - startT) > 0.03) a.currentTime = startT;
      } catch (e) {}
      try {
        var pr = a.play();
        if (pr && typeof pr.catch === 'function') pr.catch(function(){});
      } catch (e) {}
    };
    var onMeta = function(){
      try { if (a.removeEventListener) a.removeEventListener('loadedmetadata', onMeta); } catch (e) {}
      seekAndPlay();
    };
    if (a.readyState >= 1) seekAndPlay();
    else if (a.addEventListener) a.addEventListener('loadedmetadata', onMeta, {once:true});   /* v12: once — 기모 풀 재사용 시 리스너 누적 방지 */
    else seekAndPlay();
    if (a.__sfxTimer){ try { clearTimeout(a.__sfxTimer); } catch (e) {} }
    a.__sfxTimer = setTimeout(function(){
      try { a.pause(); } catch (e) {}
      a.__sfxTimer = null;
      a.__sfxBusy = false;
    }, durS * 1000 + 30);
    _sfxPlayed[name] = (_sfxPlayed[name] || 0) + 1;
    _sfxPlayedTotal++;
    return true;
  } catch (e) { a.__sfxBusy = false; return false; }
}

/* ───────────────────────────── 효과음 정의 (v11 23종 → v1.0.15b 24종 → v1.0.15d 25종 → v1.0.15e 26종) ─────────────────────────────
   v1.0.15e — 뽑기 등급별 사운드 전면 개편 + mythic 제거 + tabClick · defeat 신규 + upgrade/levelup 교체.
   v1.0.15d — legend(전설 등장 전용 팡파레 · Pixabay 6185) · allyDown(아군 쓰러짐 · Pixabay 250069).
   기존 18종 키 중 mythic 을 뺀 17종 + v11 신규 5종(hitSword·hitArrow·hitHammer·hitMagic·ultShield) + legend + allyDown + tabClick + defeat = 26종.
     · mythic 은 v1.0.15e 에서 슬롯 자체를 제거했다(신화 카드 뒤집기 무음 — 창 열림 gachaBig 한 방만).
   값 = { start: 스프라이트 내 시작(초), dur: 길이(초), gain: 게인 밸런스 }.
   · assets/sfx_sprite.mp3 = 44.1kHz 스테레오 192kbps / 약 45.26초 / 전체 -16.60 LUFS / True Peak -2.10 dBFS (슬롯 간격 0.15초).
   · v1.0.15e — gacha (일반·희귀): Pixabay `Riffle Card Shuffle`(104313) 원본 단일 · 1.00~1.88초(0.88초) · fade in 0.015 / out 0.08 · -17.0 LUFS.
   · v1.0.15e — gachaGood (영웅): Pixabay `Harp Glissando Descending Short`(103886) 원본 단일 · 앞뒤 무음 제거 후 2.16초 · fade out 0.25 · -20.5 LUFS(하프 볼륨 -4dB 하향).
   · v1.0.15e — gachaBig (신화): Pixabay `Orchestral Win`(331233) 원본 단일 · 앞 무음만 제거한 풀버전(10.02초) · -15.5 LUFS.
   · v1.0.15e — legend (전설): Pixabay `Success Fanfare Trumpets`(6185) 그대로 유지 · -16.0 LUFS · 3.628초 · gain 0.92.
   · v1.0.15e — upgrade·levelup: Pixabay `Item Pickup Sound Effect`(653304, TommasoMotteran) 원본 단일 · 앞뒤 무음 트림(0.397초) · -18.5 LUFS · gain 0.34.
   · v1.0.15e — tabClick 신규: Pixabay `Inventory Open ...`(640957, TommasoMotteran) 원본 단일 · 앞 공백·뒤 무음 제거(0.395초) · -18.5 LUFS · gain 0.30 · 스로틀 0.08초.
   · v1.0.15e — defeat 신규: Pixabay `Colossal Bell Stinger - Dark Fantasy Rune Lock`(591739, TommasoMotteran) 원본 단일 · 긴 종 울림 풀버전(9.701초) · -16.0 LUFS · gain 0.95 · 스로틀 1.5초.
   · v1.0.15d — allyDown 신규: Pixabay `Character Fall Impact`(250069, Universfield) 원본 단일 — 0.668초 · -17.0 LUFS · gain 0.85 · 스로틀 0.25초.
   · UI/버튼(click·select·upgrade·levelup·deny·tabClick)은 gain 0.28~0.34 로 크게 낮췄고,
     전투 타격·뽑기·돌파는 0.80~1.00 으로 유지한다. 타임스탬프는 sfx_sprite_meta_v1015e.json 실측 기준. */
var SFX_DEFS = {
  /* UI — 나무를 톡 두드리는 클릭 (gain 0.28 · 인터페이스 신스 0) */
  click:     { start: 0.000, dur: 0.156, gain: 0.28 },
  /* 선택 — 부드러운 마력 차임 + 책 놓기 (gain 0.33 · 인터페이스 신스 0) */
  select:    { start: 0.306, dur: 0.360, gain: 0.33 },
  /* 기본 타격 — 깔끔한 참격 + 금속 임팩트 (호환 유지) */
  hit:       { start: 0.816, dur: 0.331, gain: 0.80 },
  /* 치명타 — 날카로운 강철 + 묵직한 저음 */
  crit:      { start: 1.298, dur: 0.491, gain: 0.92 },
  /* 고유 스킬 — 마력 발동 + 주문 시퀀스 + 칼바람 */
  skill:     { start: 1.938, dur: 0.871, gain: 0.85 },
  /* 궁극기 · 유성 낙하 — 화염 굉음 + 대폭발 */
  ult:       { start: 2.959, dur: 1.604, gain: 0.95 },
  /* 궁극기 · 전체 치유 — 순수·맑은 성광 하프/천상 차임 + 영롱한 오라 패드 (v11.1) */
  ultHeal:   { start: 4.713, dur: 1.561, gain: 0.92 },
  /* v1.0.15e — 일반·희귀 뽑기: Pixabay `Riffle Card Shuffle`(104313) 원본 단일 카드 셔플 (0.880초 · -17.0 LUFS · gain 0.82) */
  gacha:     { start: 6.424, dur: 0.880, gain: 0.82 },
  /* v1.0.15e — 영웅 뽑기: Pixabay `Harp Glissando Descending Short`(103886) 원본 단일 하프 (2.160초 · -20.5 LUFS · gain 0.92) */
  gachaGood: { start: 7.454, dur: 2.160, gain: 0.92 },
  /* v1.0.15e — 신화 뽑기: Pixabay `Orchestral Win`(331233) 원본 단일 오케스트라 승전 팡파르 풀버전 (10.020초 · -15.5 LUFS · gain 0.95) */
  gachaBig:  { start: 9.764, dur: 10.020, gain: 0.95 },
  /* 성물 — 신비로운 종소리 + 보석 차임 */
  relic:     { start: 19.934, dur: 1.220, gain: 0.82 },
  /* 스테이지 돌파 — 심플·경쾌한 짧은 상승 차임 (PIZZI04+SAX04 · 0.57초, v11.1) */
  stageClear: { start: 21.304, dur: 0.565, gain: 0.88 },
  /* 보스 격파 — 심플하고 또렷한 짧은 승전보 (PIZZI10+SAX10 · 0.99초, v11.1) */
  bossClear: { start: 22.019, dur: 0.993, gain: 0.95 },
  /* v1.0.15e — 강화 버튼음: Pixabay `Item Pickup Sound Effect`(653304) 원본 단일 픽업음 (0.397초 · -18.5 LUFS · gain 0.34) */
  upgrade:   { start: 23.162, dur: 0.397, gain: 0.34 },
  /* v1.0.15e — 영웅 레벨업: upgrade 와 똑같은 Pixabay 653304 원본 단일 픽업음으로 통일 (0.397초 · -18.5 LUFS · gain 0.34) */
  levelup:   { start: 23.709, dur: 0.397, gain: 0.34 },
  /* 거부 — 나무 둔탁음 + 돌 + 책 닫기 (gain 0.30) */
  deny:      { start: 24.257, dur: 0.335, gain: 0.30 },
  /* 보스 광폭화 — 1.64초 길고 깊게 울리는 괴수/용 포효 그로울링 (v11.1) */
  enrage:    { start: 24.742, dur: 1.643, gain: 0.95 },
  /* v11 신규 — 검/도끼 근접: 날카로운 금속 쉬익-촛! 베기 */
  hitSword:  { start: 26.534, dur: 0.344, gain: 0.84 },
  /* v11 신규 — 활/창: 바람 가르는 퓩-탁! 꽂히기 */
  hitArrow:  { start: 27.028, dur: 0.357, gain: 0.82 },
  /* v11 신규 — 망치/철퇴: 묵직하고 단단한 쿵! */
  hitHammer: { start: 27.535, dur: 0.400, gain: 0.86 },
  /* v11.1 — 마법사/힐러: 판타지 불꽃 파이어볼(훅-퍼석) + 영롱한 마력 울림 (레이저/사이버틱 0) */
  hitMagic:  { start: 28.086, dur: 0.440, gain: 0.80 },
  /* v11.1 — 궁극기 · 방패 돌진: 무거운 철갑 돌진 우르릉 + 성문/강철 방패 쾅! 저음 임팩트 + 금속 잔향 */
  ultShield: { start: 28.675, dur: 1.593, gain: 0.95 },
  /* v1.0.15d — 전설 등장: Pixabay `Success Fanfare Trumpets`(6185) 원본 단일 음원 브라스 팡파르 (3.628초 · -16.0 LUFS · gain 0.92 · clip 0) */
  legend:    { start: 30.419, dur: 3.628, gain: 0.92 },
  /* v1.0.15d 신규 — 아군 쓰러짐: Pixabay `Character Fall Impact`(250069) 원본 단일 음원 둔탁한 낙하 충격음 (0.668초 · gain 0.85) */
  allyDown:  { start: 34.197, dur: 0.668, gain: 0.85 },
  /* v1.0.15e 신규 — 하단 메인 탭·서브탭 전환 클릭음: Pixabay `Inventory Open ...`(640957) 원본 단일 (0.395초 · -18.5 LUFS · gain 0.30) */
  tabClick:  { start: 35.015, dur: 0.395, gain: 0.30 },
  /* v1.0.15e 신규 — 파티 전멸: Pixabay `Colossal Bell Stinger - Dark Fantasy Rune Lock`(591739) 원본 단일 긴 종 울림 (9.701초 · -16.0 LUFS · gain 0.95) */
  defeat:    { start: 35.560, dur: 9.701, gain: 0.95 }
};

var SFX_THROTTLE = { click: 0.05, select: 0.05, hit: 0.06, crit: 0.07, skill: 0.12, ult: 0.15, ultHeal: 0.15,
  gacha: 0.15, gachaGood: 0.15, gachaBig: 0.15, relic: 0.15, stageClear: 0.15, bossClear: 0.15,
  upgrade: 0.06, levelup: 0.06, deny: 0.15, enrage: 0.15, legend: 0.25, allyDown: 0.25,
  hitSword: 0.06, hitArrow: 0.06, hitHammer: 0.07, hitMagic: 0.07, ultShield: 0.15,
  tabClick: 0.08, defeat: 1.5 };   /* v1.0.15e — tabClick 0.08초 · defeat 1.5초(전멸 시 딱 1회) · mythic 스로틀 제거 */

function sfxPlay(name){
  name = name || 'click';
  _sfxCalls[name] = (_sfxCalls[name] || 0) + 1;
  _sfxTotal++;
  /* v1.0.15e — 정의가 없는 이름(제거된 mythic 등)은 오류 없이 무음으로 무시 */
  if (!SFX_DEFS[name]) return false;
  if (!sfxOn()) return false;
  var t = _sfxNow();
  var gapMs = sfxGapMs(name);
  if (_sfxAt[name] && (t - _sfxAt[name]) < gapMs) return false;
  _sfxAt[name] = t;
  var def = SFX_DEFS[name];   /* v1.0.15e — 미리 정의 확인(sfxPlay 앞부분) · 정의 없는 이름은 무음 */
  var played = false;
  if (sfxAvailable() && !_sfxUseHtml){
    var ctx = sfxCtxGet();
    if (ctx){
      sfxResumeCtx(ctx);
      if (!_sfxBuf && !_sfxBufFailed) _sfxLoadBuf();
      if (_sfxBuf){
        played = _sfxStartBuf(ctx, def, name);
      } else if (!_sfxBufFailed && _sfxBufLoading){
        /* 디코딩 완료 직전 찰나 — 완료되면 바로 재생 */
        _sfxPending.push({name:name, t:t});
        if (_sfxPending.length > 4) _sfxPending.shift();
        played = true;
      }
      if (!played && _sfxBufFailed){
        _sfxUseHtml = true;
        played = _sfxHtmlPlay(def, name);
      }
    }
  } else {
    /* AudioContext 없는 환경(iPhone 미니앱 화면) 또는 Web Audio 로딩 실패 → <audio> 풀 */
    played = _sfxHtmlPlay(def, name);
  }
  return played;
}

/* Web Audio 환경이면 페이지 로드 직후 스프라이트를 미리 받아 디코딩해 둔다 (첫 재생 지연 0ms). */
try { if (typeof window !== 'undefined' && sfxAvailable()) _sfxLoadBuf(); } catch (e) {}
