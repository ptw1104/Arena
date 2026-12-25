/* ============================================================================
   🛠️ DEV 전용 패널 — crimson-arena-dev.pages.dev 전용 (메인 빌드에는 절대 포함하지 않는다)
   · 페치 가드: Workers(crimson-arena-sync) 로 가는 요청을 전부 차단 → 메인 통계·클라우드·오류 로그 오염 0
   · 85-dev.js 로 로드되어 90-boot.js(부팅) 뒤 window load 에 초기화한다.
   · 기능: 내 실제 세이브 불러오기(스냅샷) · 뷰포트 진단 · Stage 점프 · 윤회 수/즉시 윤회 ·
     재화 지급(+1000/×10/×100/∞/커스텀) · 전 영웅 보유·만렙·성급 MAX/개별 조정 ·
     유물·스킬 일괄 UP/초기화 · 보스 즉시 소환/전멸/오프라인 시뮬 · 궁극기 동시 발동 ·
     메모리·FX·DPR 상태 · 세이브 코드 복사/초기화
   ============================================================================ */
(function(){
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  window.__CA_DEV__ = true;

  /* ---- 🚫 Worker 차단 가드 (메인 KV·통계·오류 로그로 나가는 요청 전부 무력화) ---- */
  try {
    if (typeof window.fetch === 'function' && !window.fetch.__caDevGuarded){
      var _origFetch = window.fetch;
      var _guardedFetch = function(input, init){
        var u = '';
        try { u = String((input && input.url) ? input.url : input); } catch (e) {}
        /* v1.0.11 — 익명 오류 리포트(POST /err)는 데브에서도 env:"dev" 로 전송 허용 (통계·클라우드는 계속 차단) */
        var isErrPost = /\/err(\?|$)/.test(u) && u.indexOf('crimson-arena-sync') >= 0;
        if (!isErrPost && (u.indexOf('crimson-arena-sync') >= 0 || u.indexOf('workers.dev') >= 0 || u.indexOf('/api/sync') >= 0 || u.indexOf('/ping') >= 0 || u.indexOf('/err') >= 0)){
          return Promise.resolve(new Response('{"ok":true,"devBlocked":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return _origFetch.apply(this, arguments);
      };
      _guardedFetch.__caDevGuarded = true;
      window.fetch = _guardedFetch;
    }
  } catch (e) {}
  /* v1.0.11 — 데브 서버도 오류 로그를 env:"dev" 로 보낸다 (기존: 전송 차단 true) */
  try { window.__CA_ERR_DISABLED = false; } catch (e) {}

  var PANEL_ID = 'caDevPanel';
  var BTN_ID = 'caDevBtn';

  function q(sel, root){ try { return (root || document).querySelector(sel); } catch (e) { return null; } }
  function qa(sel, root){ try { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); } catch (e) { return []; } }
  function num(v, d){ var n = Number(v); return isFinite(n) ? n : d; }

  function refreshAll(reason){
    try { if (typeof markPanelDirty === 'function') markPanelDirty(); } catch (e) {}
    try { if (typeof updateHud === 'function') updateHud(); } catch (e) {}
    try { if (typeof renderPartyArt === 'function') renderPartyArt(); } catch (e) {}
    try { if (typeof renderPanel === 'function') renderPanel(); } catch (e) {}
    try { if (typeof saveGame === 'function') saveGame(reason || 'dev'); } catch (e) {}
    devInfo();
  }
  function toastDev(msg){
    try { if (typeof toast === 'function') toast('🛠️ ' + msg); } catch (e) {}
  }
  function closeAnyModal(){
    try { if (typeof modalOpen === 'function' && modalOpen() && typeof closeModal === 'function') closeModal(); } catch (e) {}
  }

  /* ---- 1) 내 실제 세이브 불러오기 (백업 스냅샷) ---- */
  function loadSnapshot(){
    var snap = window.__CA_DEV_SNAPSHOT__;
    if (!snap || typeof snap.saveCode !== 'string'){
      toastDev('스냅샷이 없습니다');
      return { ok: false };
    }
    try { closeAnyModal(); } catch (e) {}
    try { if (typeof titleOpen === 'function' && titleOpen() && typeof titleEnter === 'function') titleEnter(); } catch (e) {}
    var r = null;
    try { r = (typeof importSaveCode === 'function') ? importSaveCode(snap.saveCode, {}) : null; } catch (e) { r = { ok: false, msg: String(e) }; }
    if (r && r.ok){
      refreshAll('dev-snapshot');
      toastDev('내 세이브 불러오기 완료 · Stage ' + S.stage + ' · 윤회 ' + S.rebirths + '회');
    } else {
      toastDev('내 세이브 불러오기 실패: ' + ((r && r.msg) || '알 수 없음'));
    }
    devInfo();
    return r;
  }

  /* ---- 2) Stage 점프 ---- */
  function jumpStage(n){
    n = Math.max(1, Math.min(9999, Math.floor(num(n, S.stage || 1))));
    closeAnyModal();
    S.stage = n;
    if (n > (S.maxStage || 1)) S.maxStage = n;
    try { if (typeof lifetimeMaxStageSync === 'function') lifetimeMaxStageSync(); } catch (e) {}   /* v1.0.17b 통산 최고층 동기화 */
    S.hold = false; S.bossFail = 0;
    try { B.wipeT = 0; } catch (e) {}
    try { buildUnits(true); } catch (e) {}
    try { startStage(n); } catch (e) {}
    refreshAll('dev-stage');
    toastDev('Stage ' + n + ' 점프');
    return n;
  }

  /* ---- 3) 윤회 수 변경 / 즉시 윤회 ---- */
  function setRebirths(n){
    S.rebirths = Math.max(0, Math.floor(num(n, 0)));
    refreshAll('dev-rebirths');
    toastDev('윤회 횟수 = ' + S.rebirths);
  }
  function forceRebirth(){
    closeAnyModal();
    try {
      if (typeof canRebirth === 'function' && !canRebirth()) S.stage = 30;
      var r = (typeof doRebirth === 'function') ? doRebirth() : { ok: false, msg: 'doRebirth 없음' };
      refreshAll('dev-rebirth');
      toastDev(r && r.ok ? ('즉시 윤회 완료 · Stage ' + S.stage + ' · 윤회 ' + S.rebirths + '회') : ('윤회 실패: ' + ((r && r.msg) || '')));
    } catch (e) { toastDev('윤회 오류: ' + e); }
  }

  /* ---- 4) 재화 자유 지급 ---- */
  /* ∞ 버튼은 저장 가능한 유한값. 골드만 실제 지갑 상한, 정수 재화는 충분히 크면서 단위 차감 가능한 값. */
  var COUNT_INF = 1e12;
  function goldCap(){ return typeof WALLET_GOLD_SAFE_MAX === 'number' ? WALLET_GOLD_SAFE_MAX : 1e250; }
  function grant(res, mode, custom){
    var v = num(custom, 0);
    function apply(cur){
      var cap = res === 'gold' ? goldCap() : (res === 'gems' ? 1e60 : Number.MAX_SAFE_INTEGER);
      var next = cur;
      if (mode === 'add') next = cur + 1000;
      if (mode === 'x10') next = cur * 10;
      if (mode === 'x100') next = cur * 100;
      if (mode === 'inf') next = res === 'gold' ? cap : COUNT_INF;
      if (mode === 'set') next = v;
      return Math.floor(Math.max(0, Math.min(cap, next)));
    }
    if (res === 'gold' || res === 'gems' || res === 'tickets'){
      S[res] = apply(num(S[res], 0));
    } else if (res === 'souls'){
      if (!Array.isArray(S.souls)) S.souls = [0,0,0,0,0];
      var sel = q('#devSoulGrade');
      var g = sel ? parseInt(sel.value, 10) : -1;
      if (isNaN(g) || g < 0 || g >= SOUL_GRADES){
        for (var i = 0; i < SOUL_GRADES; i++) S.souls[i] = apply(num(S.souls[i], 0));
      } else S.souls[g] = apply(num(S.souls[g], 0));
    } else return {ok:false,msg:'알 수 없는 재화'};
    refreshAll('dev-res');
  }

  /* ---- 5) 영웅 ---- */
  function heroesAllMax(){
    if (!S.heroes) S.heroes = {owned:{},party:{}};
    if (!S.heroes.owned) S.heroes.owned = {};
    for (var i = 0; i < HEROES.length; i++){
      var h = HEROES[i];
      var cur = S.heroes.owned[h.id] || {dup:0};
      S.heroes.owned[h.id] = Object.assign({}, cur, {lv:LV_MAX, star:STAR_MAX, dup:cur.dup || 0});
    }
    if (!S.slotLv) S.slotLv = {};
    /* 실제 게임 레벨은 S.slotLv: 역할별 슬롯을 모두 직접 보장한다. */
    for (var r = 0; r < ROLE_ORDER.length; r++){
      var role = ROLE_ORDER[r];
      if (typeof setHeroSlotLv === 'function') setHeroSlotLv(role, LV_MAX);
      S.slotLv[role] = LV_MAX;
    }
    if (typeof syncUnits === 'function') syncUnits(false);
    refreshAll('dev-heroes');
    var ok = HEROES.every(function(h){ return heroLv(h.id) === LV_MAX && heroStar(h.id) === STAR_MAX; });
    toastDev(ok ? '전 영웅 보유 · Lv ' + LV_MAX + ' · ★' + STAR_MAX : '만렙 적용 검증 실패');
    return {ok:ok};
  }
  function heroSet(id, lv, star){
    try {
      if (!HERO_BY_ID || !HERO_BY_ID[id]) return;
      var cur = (S.heroes.owned && S.heroes.owned[id]) || { dup: 0 };
      var wantLv = Math.max(1, Math.min(LV_MAX, Math.floor(num(lv, 1))));
      var wantStar = Math.max(1, Math.min(STAR_MAX, Math.floor(num(star, 1))));
      S.heroes.owned[id] = { lv: wantLv, star: wantStar, dup: cur.dup || 0 };
      /* v1.1.0b — 레벨 적용은 o.lv 가 아니라 역할 슬롯(S.slotLv[role])을 수정해야 실제 전투·카드 표시에 반영된다 */
      var role = HERO_BY_ID[id].role;
      if (typeof setHeroSlotLv === 'function') setHeroSlotLv(role, wantLv);
      if (typeof syncUnits === 'function') syncUnits(false);
      refreshAll('dev-hero');
      if (typeof scheduleSave === 'function') scheduleSave('devHero');
      toastDev((HERO_BY_ID[id].name || id) + ' Lv ' + (typeof heroSlotLv === 'function' ? heroSlotLv(role) : wantLv) + ' (' + role + ' 슬롯) · ★' + S.heroes.owned[id].star);
    } catch (e) {}
  }

  /* ---- 6) 유물 · 스킬(궁극기) ---- */
  function relicsSet(mode){
    try {
      for (var i = 0; i < RELICS.length; i++){
        var r = RELICS[i];
        var cur = num(S.relics[r.id], 0);
        /* v1.0.9 — 유물 상한 400 하드코딩 해제: 각성 유물은 실제 저장 상한(r.maxLv + 1000 = 1300)까지,
           각성 없는 유물은 maxLv(무제한이면 999) 까지 궁극기처럼 999 이상도 올린다. +50 은 자유 증가. */
        var cap = r.awaken ? (r.maxLv + 1000) : ((r.maxLv && isFinite(r.maxLv)) ? r.maxLv : 999);
        if (mode === 'plus50') S.relics[r.id] = Math.min(cap, cur + 50);
        else if (mode === 'lv300') S.relics[r.id] = Math.min(cap, 300);
        else if (mode === 'max') S.relics[r.id] = cap;
        else if (mode === 'reset') S.relics[r.id] = 0;
      }
    } catch (e) {}
    refreshAll('dev-relics');
    toastDev('유물 일괄: ' + mode);
  }
  function ultsSet(mode){
    try {
      for (var i = 0; i < ULTS.length; i++){
        var u = ULTS[i];
        var cur = num(S.ults[u.id], 1);
        if (mode === 'plus50') S.ults[u.id] = Math.min(999, cur + 50);
        else if (mode === 'lv100') S.ults[u.id] = 100;
        else if (mode === 'max') S.ults[u.id] = 999;
        else if (mode === 'reset') S.ults[u.id] = 1;
      }
    } catch (e) {}
    refreshAll('dev-ults');
    toastDev('궁극기 일괄: ' + mode);
  }

  /* DEV 던전 설정: 실제 타임스탬프·해금/선택 Tier 필드 사용. 진행 중에는 변경 금지. */
  function dungeonSet(kind, tier){
    if (kind !== 'gem' && kind !== 'gold') return {ok:false};
    if (typeof B !== 'undefined' && B.dungeon){ toastDev('던전 전투 중에는 변경할 수 없습니다'); return {ok:false}; }
    var v = Math.max(1, Math.min(999, Math.floor(num(tier, 1))));
    if (!S.dgTier) S.dgTier = {gem:1,gold:1};
    if (!S.dgSelTier) S.dgSelTier = {gem:S.dgTier.gem || 1,gold:S.dgTier.gold || 1};
    S.dgTier[kind] = S.dgSelTier[kind] = v;
    refreshAll('dev-dungeon-tier');
    toastDev((kind === 'gem' ? '보석 광산' : '황금 유적') + ' Tier ' + v);
    return {ok:true,tier:v};
  }
  function dungeonReset(kind, enter){
    if (kind !== 'gem' && kind !== 'gold' && kind !== 'all') return {ok:false};
    if (typeof B !== 'undefined' && B.dungeon){ toastDev('던전 전투 중에는 변경할 수 없습니다'); return {ok:false}; }
    if (kind === 'gold' || kind === 'all') S.dungeonAt = 0;
    if (kind === 'gem' || kind === 'all') S.gemMineAt = 0;
    if (enter && kind !== 'all'){
      closeAnyModal();
      var r = startDungeon(kind);
      refreshAll('dev-dungeon-enter');
      toastDev(r.ok ? '던전 즉시 입장 완료' : r.msg);
      return r;
    }
    refreshAll('dev-dungeon-reset');
    toastDev('던전 쿨타임 초기화');
    return {ok:true};
  }
  function medalsSet(owned, total){
    var limit = 1e9; /* 훈장 배율 테스트용, 유한 정수 */
    var m = Math.max(0, Math.min(limit, Math.floor(num(owned, S.medals || 0))));
    var t = Math.max(m, Math.min(limit, Math.floor(num(total, S.medalTotal || 0))));
    S.medals = m; S.medalTotal = t;
    if (typeof syncUnits === 'function') syncUnits(false);
    refreshAll('dev-medals');
    toastDev('훈장 보유 ' + m + ' / 누적 ' + t);
    return {ok:true,medals:m,medalTotal:t};
  }
  function sanctumSet(id, level){
    var lv = Math.max(0, Math.min(999, Math.floor(num(level, 0))));
    if (id !== 'all' && !SANCTUM_BY_ID[id]) return {ok:false};
    if (!S.sanctum) S.sanctum = {};
    SANCTUM_POOL.forEach(function(r){ if (id === 'all' || id === r.id) S.sanctum[r.id] = lv; });
    if (typeof syncUnits === 'function') syncUnits(false);
    refreshAll('dev-sanctum');
    toastDev('성물 Lv ' + lv + ' 설정');
    return {ok:true,level:lv};
  }

  /* ---- 7) 보스 즉시 소환 · 전멸 테스트 · 오프라인 보상 시뮬 ---- */
  function summonBoss(){
    try {
      if (B.dungeon){ toastDev('던전 전투 중에는 소환 불가'); return; }
      var next = Math.ceil((S.stage + 1) / 5) * 5;
      if (next < 5) next = 5;
      S.stage = next - 1; S.hold = false; S.bossFail = 0; B.wipeT = 0;
      buildUnits(true);
      startStage(S.stage);
      var r = (typeof challengeBoss === 'function') ? challengeBoss() : null;
      refreshAll('dev-boss');
      toastDev('보스 즉시 소환 → Stage ' + next + (r && r.ok ? '' : ' (실패)'));
    } catch (e) { toastDev('보스 소환 오류: ' + e); }
  }
  function wipeTest(){
    try {
      for (var i = 0; i < B.units.length; i++){ B.units[i].hp = 0; B.units[i].alive = false; }
      if (typeof checkWipe === 'function') checkWipe();
      refreshAll('dev-wipe');
      toastDev('전멸 테스트');
    } catch (e) {}
  }
  function offlineSim(sec){
    try {
      var ms = Math.floor(sec * 1000);
      var rew = null;
      try { rew = (typeof offlineReward === 'function') ? offlineReward(Date.now() - ms) : null; } catch (e) { rew = null; }
      if (!rew){
        var rate = 1;
        try { rate = (typeof goldPerSecAt === 'function') ? goldPerSecAt(S.stage) : 1; } catch (e2) {}
        rew = { ms: ms, gold: Math.max(1, Math.floor(rate * sec)), rate: rate };
      }
      rew.ms = ms;
      if (typeof showOfflineModal === 'function') showOfflineModal(rew);
    } catch (e) {}
  }

  /* ---- 8) 이펙트 과부하 테스트 ---- */
  function fxOverload(){
    try {
      ['shield', 'meteor', 'heal'].forEach(function(id){
        try { if (B.cd) B.cd[id] = 0; castUlt(id, false); } catch (e) {}
      });
      toastDev('궁극기 동시 발동');
    } catch (e) {}
  }

  /* ---- 9) 세이브 코드 복사 · 초기화 ---- */
  function copySave(){
    try {
      var r = (typeof exportSaveCode === 'function') ? exportSaveCode() : null;
      var code = (r && typeof r === 'object') ? (r.code || '') : (typeof r === 'string' ? r : '');
      var ta = q('#devSaveBox');
      if (ta) { ta.value = code; try { ta.select(); } catch (e) {} }
      if (code && navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(code).then(function(){ toastDev('세이브 코드 복사 완료 (' + code.length + '자)'); }, function(){ toastDev('클립보드 권한 없음 — 아래 칸에서 복사하십시오'); });
      } else toastDev('세이브 코드 준비 (' + code.length + '자)');
    } catch (e) {}
  }
  function devReset(){
    try {
      if (typeof hardReset === 'function') hardReset();
      refreshAll('dev-reset');
      toastDev('세이브 초기화');
    } catch (e) {}
  }

  /* ---- 10) 뷰포트 진단 · 메모리/FX/DPR 상태 ---- */
  function readSafeB(){
    try {
      var d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px);padding-top:env(safe-area-inset-top,0px)';
      document.body.appendChild(d);
      var cs = getComputedStyle(d);
      var pb = parseFloat(cs.paddingBottom) || 0, pt = parseFloat(cs.paddingTop) || 0;
      document.body.removeChild(d);
      return { b: pb, t: pt };
    } catch (e) { return { b: 0, t: 0 }; }
  }
  function viewportDiag(){
    try {
      var safe = readSafeB();
      var sa = (navigator.standalone === true) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      var vv = document.documentElement.style.getPropertyValue('--vv-full') || '—';
      var ts = q('#titleScreen');
      var tsh = ts ? Math.round(ts.getBoundingClientRect().height) : 0;
      var line = 'innerH ' + window.innerHeight + ' · clientH ' + document.documentElement.clientHeight
        + ' · screenH ' + Math.round((window.screen && window.screen.height) || 0)
        + ' · safe-b ' + (Math.round(safe.b * 100) / 100) + 'px'
        + ' · safe-t ' + (Math.round(safe.t * 100) / 100) + 'px'
        + ' · vv ' + (window.visualViewport ? Math.round(window.visualViewport.height) : '—')
        + ' · innerW ' + window.innerWidth + ' · screenW ' + Math.round((window.screen && window.screen.width) || 0)
        + ' · dpr ' + (window.devicePixelRatio || 1)
        + ' · standalone ' + (sa ? 1 : 0)
        + ' · --vv-full ' + vv
        + (tsh ? (' · titleH ' + tsh) : '');
      return line;
    } catch (e) { return '진단 오류: ' + e; }
  }
  function devInfo(){
    try {
      var vd = q('#devVpDiag'); if (vd) vd.textContent = viewportDiag();
      var st = q('#devFxState');
      if (st){
        var mem = 'n/a';
        try { if (window.performance && performance.memory && performance.memory.usedJSHeapSize) mem = (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + 'MB'; } catch (e) {}
        var f = 'FXC 없음';
        try {
          if (typeof FXC !== 'undefined' && FXC){
            f = 'FX items ' + ((FXC.items && FXC.items.length) || 0) + '/' + (FXC.limit || '?')
              + ' · budget ' + (FXC.drawBudget || '?') + ' · heavyCap ' + (FXC.heavyCap || '?')
              + ' · FXC.dpr ' + (FXC.dpr || '?') + (FXC.lowPower ? ' · LOW' : '');
          }
        } catch (e2) {}
        st.textContent = 'mem ' + mem + ' · dpr ' + (window.devicePixelRatio || 1) + ' · DOM ' + document.getElementsByTagName('*').length + ' · ' + f;
      }
      var cur = q('#devStateLine');
      if (cur && typeof S !== 'undefined' && S){
        cur.textContent = 'Stage ' + S.stage + ' · 최고 ' + S.maxStage + ' · 윤회 ' + S.rebirths + ' · Lv ' + (S.heroes && Object.keys(S.heroes.owned || {}).length) + '명 보유'
          + ' · fx ' + (S.fx === false ? 'OFF' : 'ON') + ' · bgm ' + (S.bgm === false ? 'OFF' : 'ON')
          + ' · 동기화 ' + (window.__caSyncN || 0) + '회';
      }
    } catch (e) {}
  }

  /* ---- UI ---- */
  function buildPanel(){
    if (q('#' + PANEL_ID)) return;
    var btn = document.createElement('button');
    btn.id = BTN_ID;
    btn.type = 'button';
    btn.textContent = '🛠️ DEV';
    btn.setAttribute('aria-label', 'DEV 패널 열기');
    document.body.appendChild(btn);

    var heroOpts = '';
    try {
      for (var i = 0; i < HEROES.length; i++){
        var h = HEROES[i];
        heroOpts += '<option value="' + h.id + '">' + h.name + ' (' + h.role + ' · ' + GRADE_NAME[h.grade] + ')</option>';
      }
    } catch (e) {}
    var sanctumOpts = '<option value="all">전체 성물</option>';
    SANCTUM_POOL.forEach(function(r){ sanctumOpts += '<option value="' + r.id + '">' + r.name + '</option>'; });
    var snap = window.__CA_DEV_SNAPSHOT__ || {};
    var snapTxt = snap.summary || ('Stage ' + (snap.stage || '?') + ' · 최고 ' + (snap.maxStage || '?') + ' · 윤회 ' + (snap.rebirths || '?') + '회');

    var p = document.createElement('div');
    p.id = PANEL_ID;
    p.hidden = true;
    p.innerHTML = ''
      + '<div class="devp-head"><b>🛠️ DEV 패널</b><span class="devp-sub">crimson-arena-dev 전용 · Worker 차단됨</span><button type="button" class="devp-x" data-dev-act="close">✕</button></div>'
      + '<div class="devp-body">'
      + '  <div class="devp-card"><div class="devp-lbl">📐 뷰포트 진단 수치</div><div id="devVpDiag" class="devp-diag">—</div>'
      + '    <div id="devStateLine" class="devp-mini">—</div>'
      + '    <div class="devp-row"><button type="button" data-dev-act="vp-refresh">진단 새로고침</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">💾 내 실제 세이브 불러오기</div><div class="devp-mini">스냅샷: ' + snapTxt + '</div>'
      + '    <div class="devp-row"><button type="button" class="devp-hot" data-dev-act="snapshot">내 세이브 불러오기</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">🎯 Stage 점프</div>'
      + '    <div class="devp-row"><button type="button" data-dev-act="stage-add" data-n="1">+1</button><button type="button" data-dev-act="stage-add" data-n="10">+10</button>'
      + '      <button type="button" data-dev-act="stage-set" data-n="30">30</button><button type="button" data-dev-act="stage-set" data-n="60">60</button>'
      + '      <button type="button" data-dev-act="stage-set" data-n="100">100</button><button type="button" data-dev-act="stage-set" data-n="120">120</button>'
      + '      <button type="button" data-dev-act="stage-set" data-n="150">150</button><button type="button" data-dev-act="stage-set" data-n="240">240</button></div>'
      + '    <div class="devp-row"><input id="devStageIn" type="number" inputmode="numeric" placeholder="Stage 직접 입력" min="1" max="9999">'
      + '      <button type="button" data-dev-act="stage-input">적용</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">🔄 윤회</div>'
      + '    <div class="devp-row"><input id="devRebirthIn" type="number" inputmode="numeric" placeholder="윤회 횟수" min="0">'
      + '      <button type="button" data-dev-act="rebirth-set">횟수 변경</button></div>'
      + '    <div class="devp-row"><button type="button" class="devp-hot" data-dev-act="rebirth-now">즉시 윤회</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">💰 재화 자유 지급</div>'
      + '    <div class="devp-res" data-res="gold"><span>골드</span><button type="button" data-dev-act="grant" data-res="gold" data-mode="add">+1000</button><button type="button" data-dev-act="grant" data-res="gold" data-mode="x10">×10</button><button type="button" data-dev-act="grant" data-res="gold" data-mode="x100">×100</button><button type="button" data-dev-act="grant" data-res="gold" data-mode="inf">∞</button></div>'
      + '    <div class="devp-res" data-res="gems"><span>보석</span><button type="button" data-dev-act="grant" data-res="gems" data-mode="add">+1000</button><button type="button" data-dev-act="grant" data-res="gems" data-mode="x10">×10</button><button type="button" data-dev-act="grant" data-res="gems" data-mode="x100">×100</button><button type="button" data-dev-act="grant" data-res="gems" data-mode="inf">∞</button></div>'
      + '    <div class="devp-res" data-res="tickets"><span>모집권</span><button type="button" data-dev-act="grant" data-res="tickets" data-mode="add">+1000</button><button type="button" data-dev-act="grant" data-res="tickets" data-mode="x10">×10</button><button type="button" data-dev-act="grant" data-res="tickets" data-mode="x100">×100</button><button type="button" data-dev-act="grant" data-res="tickets" data-mode="inf">∞</button></div>'
      + '    <div class="devp-res" data-res="souls"><span>영혼 파편</span>'
      + '      <select id="devSoulGrade" title="등급 선택 (전체 = 5등급 모두)"><option value="-1">전체</option><option value="0">일반</option><option value="1">희귀</option><option value="2">영웅</option><option value="3">전설</option><option value="4">신화</option></select>'
      + '      <button type="button" data-dev-act="grant" data-res="souls" data-mode="add">+1000</button><button type="button" data-dev-act="grant" data-res="souls" data-mode="x10">×10</button><button type="button" data-dev-act="grant" data-res="souls" data-mode="x100">×100</button><button type="button" data-dev-act="grant" data-res="souls" data-mode="inf">∞</button></div>'
      + '    <div class="devp-row"><input id="devResIn" type="number" inputmode="decimal" placeholder="커스텀 값 (예: 1e30)">'
      + '      <select id="devResSel"><option value="gold">골드</option><option value="gems">보석</option><option value="tickets">모집권</option><option value="souls">영혼 파편</option></select>'
      + '      <button type="button" data-dev-act="grant-custom">설정</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">⚔️ 영웅</div>'
      + '    <div class="devp-row"><button type="button" class="devp-hot" data-dev-act="heroes-all">전 영웅 보유 · 만렙 · 성급 MAX</button></div>'
      + '    <div class="devp-row"><select id="devHeroSel">' + heroOpts + '</select></div>'
      + '    <div class="devp-row"><input id="devHeroLv" type="number" inputmode="numeric" placeholder="Lv" min="1"><input id="devHeroStar" type="number" inputmode="numeric" placeholder="★ 1~10" min="1" max="10">'
      + '      <button type="button" data-dev-act="hero-apply">이 영웅 적용</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">💎 유물 · 궁극기</div>'
      + '    <div class="devp-row"><span class="devp-mini">유물</span><button type="button" data-dev-act="relic" data-mode="plus50">+50</button><button type="button" data-dev-act="relic" data-mode="lv300">300</button><button type="button" data-dev-act="relic" data-mode="max" title="저장 가능한 최대 레벨">∞ / MAX</button><button type="button" data-dev-act="relic" data-mode="reset">초기화</button></div>'
      + '    <div class="devp-row"><span class="devp-mini">궁극기</span><button type="button" data-dev-act="ult" data-mode="plus50">+50</button><button type="button" data-dev-act="ult" data-mode="lv100">100</button><button type="button" data-dev-act="ult" data-mode="max" title="저장 가능한 최대 레벨 999">∞ / 999</button><button type="button" data-dev-act="ult" data-mode="reset">초기화</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">🏛️ 던전 · Tier 설정</div>'
      + '    <div class="devp-row"><select id="devDungeonKind"><option value="gem">보석 광산</option><option value="gold">황금 유적</option></select><input id="devDungeonTier" type="number" min="1" max="999" inputmode="numeric" placeholder="Tier 1~999"><button type="button" data-dev-act="dg-tier">해금·입장 Tier 설정</button></div>'
      + '    <div class="devp-row"><button type="button" data-dev-act="dg-reset">선택 던전 쿨타임 초기화</button><button type="button" data-dev-act="dg-allreset">전체 초기화</button><button type="button" class="devp-hot" data-dev-act="dg-enter">선택 던전 즉시 입장</button></div></div>'
      + '  <div class="devp-card"><div class="devp-lbl">🏅 훈장 · 성물 설정</div>'
      + '    <div class="devp-row"><input id="devMedalOwned" type="number" min="0" max="1000000000" placeholder="보유 훈장"><input id="devMedalTotal" type="number" min="0" max="1000000000" placeholder="누적 훈장"><button type="button" data-dev-act="medal-set">훈장 적용</button></div>'
      + '    <div class="devp-row"><select id="devSanctumSel">' + sanctumOpts + '</select><input id="devSanctumLv" type="number" min="0" max="999" placeholder="성물 Lv 0~999"><button type="button" data-dev-act="sanctum-set">성물 적용</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">👹 보스 · 전멸 · 오프라인</div>'
      + '    <div class="devp-row"><button type="button" class="devp-hot" data-dev-act="boss">보스 즉시 소환</button><button type="button" data-dev-act="wipe">전멸 테스트</button></div>'
      + '    <div class="devp-row"><button type="button" data-dev-act="offline" data-h="1">오프라인 보상 1시간</button><button type="button" data-dev-act="offline" data-h="12">12시간</button></div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">💥 이펙트 · 상태</div>'
      + '    <div class="devp-row"><button type="button" data-dev-act="fx">궁극기 동시 발동(과부하)</button><button type="button" data-dev-act="vp-refresh">상태 갱신</button></div>'
      + '    <div id="devFxState" class="devp-mini">—</div></div>'

      + '  <div class="devp-card"><div class="devp-lbl">🗂️ 세이브</div>'
      + '    <div class="devp-row"><button type="button" data-dev-act="copy">세이브 코드 복사</button><button type="button" class="devp-danger" data-dev-act="reset">초기화</button></div>'
      + '    <textarea id="devSaveBox" rows="3" spellcheck="false" placeholder="세이브 코드(CA1:…) 표시"></textarea></div>'
      + '</div>';
    document.body.appendChild(p);

    btn.addEventListener('click', function(){ p.hidden = !p.hidden; if (!p.hidden) devInfo(); });
    p.addEventListener('click', function(e){
      var t = e && e.target;
      var el = t && t.closest ? t.closest('[data-dev-act]') : null;
      if (!el) return;
      e.preventDefault();
      var act = el.getAttribute('data-dev-act');
      var mode = el.getAttribute('data-mode') || '';
      var res = el.getAttribute('data-res') || '';
      if (act === 'close') p.hidden = true;
      else if (act === 'vp-refresh') devInfo();
      else if (act === 'snapshot') loadSnapshot();
      else if (act === 'stage-add') jumpStage((S.stage || 1) + parseInt(el.getAttribute('data-n') || '1', 10));
      else if (act === 'stage-set') jumpStage(parseInt(el.getAttribute('data-n') || '1', 10));
      else if (act === 'stage-input') { var si = q('#devStageIn'); jumpStage(si ? si.value : 1); }
      else if (act === 'rebirth-set') { var ri = q('#devRebirthIn'); setRebirths(ri ? ri.value : S.rebirths); }
      else if (act === 'rebirth-now') forceRebirth();
      else if (act === 'grant') grant(res, mode, 0);
      else if (act === 'grant-custom') { var ci = q('#devResIn'); var rs = q('#devResSel'); grant(rs ? rs.value : 'gold', 'set', ci ? ci.value : 0); }
      else if (act === 'heroes-all') heroesAllMax();
      else if (act === 'hero-apply') { var hs = q('#devHeroSel'); var hl = q('#devHeroLv'); var ht = q('#devHeroStar'); heroSet(hs ? hs.value : '', hl ? hl.value : 1, ht ? ht.value : 1); }
      else if (act === 'relic') relicsSet(mode);
      else if (act === 'ult') ultsSet(mode);
      else if (act === 'dg-tier') { var dk = q('#devDungeonKind'), dt = q('#devDungeonTier'); dungeonSet(dk.value, dt.value); }
      else if (act === 'dg-reset' || act === 'dg-enter') { var dk = q('#devDungeonKind'); dungeonReset(dk.value, act === 'dg-enter'); }
      else if (act === 'dg-allreset') dungeonReset('all', false);
      else if (act === 'medal-set') { var mo = q('#devMedalOwned'), mt = q('#devMedalTotal'); medalsSet(mo.value === '' ? S.medals : mo.value, mt.value === '' ? S.medalTotal : mt.value); }
      else if (act === 'sanctum-set') { var ss = q('#devSanctumSel'), sl = q('#devSanctumLv'); sanctumSet(ss.value, sl.value); }
      else if (act === 'boss') summonBoss();
      else if (act === 'wipe') wipeTest();
      else if (act === 'offline') offlineSim(parseFloat(el.getAttribute('data-h') || '1') * 3600);
      else if (act === 'fx') fxOverload();
      else if (act === 'copy') copySave();
      else if (act === 'reset') devReset();
      devInfo();
    });
    setInterval(function(){ if (!p.hidden) devInfo(); }, 2000);
  }

  function init(){
    try { buildPanel(); devInfo(); } catch (e) {}
  }
  if (document.readyState === 'complete') setTimeout(init, 60);
  else window.addEventListener('load', function(){ setTimeout(init, 60); });

  window.CA_DEV = {
    open: function(){ var p = q('#' + PANEL_ID); if (p) p.hidden = false; devInfo(); },
    close: function(){ var p = q('#' + PANEL_ID); if (p) p.hidden = true; },
    snapshot: loadSnapshot, stage: jumpStage, rebirths: setRebirths, rebirthNow: forceRebirth,
    grant: grant, heroesAllMax: heroesAllMax, heroSet: heroSet, relics: relicsSet, ults: ultsSet,
    dungeonTier: dungeonSet, dungeonReset: dungeonReset, medals: medalsSet, sanctum: sanctumSet,
    boss: summonBoss, wipe: wipeTest, offline: offlineSim, fx: fxOverload,
    diag: viewportDiag, info: devInfo, reset: devReset, copy: copySave
  };
})();
