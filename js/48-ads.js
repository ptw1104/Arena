/* ===== 48-ads : 보상형 광고 브릿지(CA_AD_BRIDGE) · 하단 320×50 슬림 배너 =====
   · 외부 웹 브라우저 / iPhone 사파리 PWA / 추후 AdMob·Unity Ads 네이티브 래핑 공용.
   · 전면(Interstitial) 강제 광고는 없다. 보상형 3곳 + 하단 슬림 배너만 사용한다.
       1) 던전 즉시 입장      (보석 광산 일 5회 · 황금 유적 일 5회 각각 · 자정 초기화)   placement: 'dungeon_instant'
       2) 오프라인 방치 보상 2배 (횟수 제한 없음)      placement: 'offline_double'
       3) 보너스 고급 모집 10회 (일 3회 · 자정 초기화)  placement: 'bonus_pull'
   · 설정은 아래 AD_CONFIG 한 곳만 고치면 된다. (AdSense/AdFit <ins> 코드 · AdMob 연동은 README.md 참고) */

/* ═══════════════════════ AD_CONFIG (광고 설정 포인트) ═══════════════════════
   rewarded.enabled : 보상형 보상 3종(버튼 3곳 + 보상 지급)의 마스터 스위치.
     true (기본값)  : 베타 무료 보상 3종 사용. 실제 광고 네트워크(AdMob·Unity Ads 등) 연동 전까지는
                      mockSeconds 초 동안 '베타 무료 보상 대기' 모달을 보여준다(가짜 광고 UI 아님).
     false          : 버튼 3곳을 모두 숨기고 CA_AD_BRIDGE.showRewarded() 도
                      { rewarded:false, reason:'disabled' } 로 차단한다.
   rewarded.mockSeconds : 베타 무료 보상 대기 시간(초). 실제 광고 길이와 비슷한 15초.
   banner.enabled  : false 면 하단 배너를 완전히 숨긴다(게임 화면 전체 사용).
   banner.provider :
     'placeholder' : 다크 판타지 톤 자리표시 (기본값 · 실제 광고 아님)
     'adsense'     : Google AdSense — adsense.client('ca-pub-…') · adsense.slot('1234567890') 입력
     'adfit'       : Kakao AdFit   — adfit.unit('DAN-xxxxxxxxxxxx') 입력
     'none'        : 배너 숨김 (enabled:false 와 같음)

   ── Google AdSense 예시 ──
     banner: { enabled:true, provider:'adsense',
               adsense:{ client:'ca-pub-1234567890123456', slot:'1234567890' },
               adfit:{ unit:'' } }
   ── Kakao AdFit 예시 ──
     banner: { enabled:true, provider:'adfit',
               adsense:{ client:'', slot:'' },
               adfit:{ unit:'DAN-xxxxxxxxxxxx' } }
   ═══════════════════════════════════════════════════════════════════════════ */
var AD_CONFIG = {
  banner: {
    enabled: true,
    provider: 'placeholder',            /* 'placeholder' | 'adsense' | 'adfit' | 'none' */
    adsense: { client: '', slot: '' },  /* AdSense 발급값 (ca-pub-… / 광고 단위 슬롯) */
    adfit:   { unit: '' },              /* AdFit 광고단위 ID (DAN-…) */
    width: 320,
    height: 50
  },
  rewarded: {
    enabled: true,                      /* 베타 무료 보상 3종 ON/OFF (기본 ON). false 면 버튼 숨김 + 지급 차단 */
    mockSeconds: 15,                    /* 베타 무료 보상 대기 카운트다운(초) — 실제 광고 길이에 적응하도록 15초 */
    dungeonGemDailyLimit: 5,            /* v1.0.15c — 보석 광산 즉시 입장: 하루 최대 5회 (황금 유적과 따로 카운트) */
    dungeonGoldDailyLimit: 5,           /* v1.0.15c — 황금 유적 즉시 입장: 하루 최대 5회 (보석 광산과 따로 카운트) */
    bonusPullDailyLimit: 3              /* 보너스 고급 모집 10회 — 하루 최대 (1일 3회 · 자정 초기화) */
  }
};

/* 보상형 보상 사용 가능 여부 (기본 true) */
function caAdsRewardedEnabled(){
  return !!(typeof AD_CONFIG !== 'undefined' && AD_CONFIG && AD_CONFIG.rewarded && AD_CONFIG.rewarded.enabled);
}
/* 베타 무료 보상 대기 시간(초) — 버튼·모달 문구가 이 값을 따라간다 */
function caAdsWaitSecs(){
  var s = (typeof AD_CONFIG !== 'undefined' && AD_CONFIG && AD_CONFIG.rewarded) ? AD_CONFIG.rewarded.mockSeconds : 15;
  s = Math.round(Number(s) || 15);
  return s < 1 ? 1 : s;
}

/* ═══════════════════════ 보상형 광고 브릿지 ═══════════════════════
   네이티브 앱 래핑(AdMob / Unity Ads 등)에서는 아래 한 메서드만 교체하면 끝:
     window.CA_AD_BRIDGE.showRewarded = function(placement){
       return new Promise(function(resolve){
         // ... 해당 광고 SDK를 띄우고 ...
         resolve({ rewarded: true });                     // 끝까지 시청 → 보상 지급
         // resolve({ rewarded: false, skipped: true });  // 중도 닫기 → 미지급
       });
     };
   placement: 'dungeon_instant' | 'offline_double' | 'bonus_pull'
   웹 기본값은 15초 카운트다운 '베타 무료 보상 대기' 모달이 뜬다(건너뛰기·닫기 시 미지급). */
window.CA_AD_BRIDGE = window.CA_AD_BRIDGE || {
  showRewarded: function(placement){
    if (!caAdsRewardedEnabled()) return Promise.resolve({ rewarded: false, reason: 'disabled' });
    return caAdsMockRewarded(placement);
  }
};

/* ---- 일일 사용 횟수 (기기 공용 · 자정 초기화 · localStorage 'cg:ads:v1') ---- */
var CA_ADS_STATE_KEY = 'cg:ads:v1';
function caAdsTodayStr(){
  var d = new Date();
  var m = d.getMonth() + 1, dd = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
}
function caAdsState(){
  var o = null;
  try { o = JSON.parse(localStorage.getItem(CA_ADS_STATE_KEY) || 'null'); } catch (e) { o = null; }
  if (!o || typeof o !== 'object' || o.date !== caAdsTodayStr()){
    o = { date: caAdsTodayStr(), dungeon_gem: 0, dungeon_gold: 0, pull: 0 };
  }
  /* v1.0.15c — 던전 즉시 입장 횟수를 보석 광산(dungeon_gem) · 황금 유적(dungeon_gold) 으로 분리.
     옛 저장(공유 'dungeon' 키만 있음)은 그 횟수를 두 칸에 각각 안전 폴백한다(하루 지나면 자정 초기화). */
  if (o.dungeon_gem === undefined || o.dungeon_gem === null){
    o.dungeon_gem = (o.dungeon !== undefined && o.dungeon !== null && o.dungeon >= 0) ? Math.floor(o.dungeon) : 0;
  }
  if (o.dungeon_gold === undefined || o.dungeon_gold === null){
    o.dungeon_gold = (o.dungeon !== undefined && o.dungeon !== null && o.dungeon >= 0) ? Math.floor(o.dungeon) : 0;
  }
  if (!(o.dungeon_gem >= 0)) o.dungeon_gem = 0;
  if (!(o.dungeon_gold >= 0)) o.dungeon_gold = 0;
  if (!(o.pull >= 0)) o.pull = 0;
  try { delete o.dungeon; } catch (e) {}
  return o;
}
function caAdsWriteState(o){
  try { localStorage.setItem(CA_ADS_STATE_KEY, JSON.stringify(o)); } catch (e) {}
}
/* v1.0.15c — 던전 즉시 입장 카운트 키: 보석 광산 = 'dungeon_gem'(일 5회) · 황금 유적 = 'dungeon_gold'(일 5회) 각각 독립 */
function caAdsDgKey(kind){ return kind === 'gem' ? 'dungeon_gem' : (kind === 'gold' ? 'dungeon_gold' : null); }
function caAdsLimit(kind){
  if (kind === 'dungeon_gem') return AD_CONFIG.rewarded.dungeonGemDailyLimit;
  if (kind === 'dungeon_gold') return AD_CONFIG.rewarded.dungeonGoldDailyLimit;
  return AD_CONFIG.rewarded.bonusPullDailyLimit;
}
function caAdsUsed(kind){
  var key = (kind === 'dungeon_gem' || kind === 'dungeon_gold') ? kind : 'pull';
  return caAdsState()[key] || 0;
}
function caAdsRemaining(kind){ return Math.max(0, caAdsLimit(kind) - caAdsUsed(kind)); }
function caAdsConsume(kind){
  var o = caAdsState();
  var key = (kind === 'dungeon_gem' || kind === 'dungeon_gold') ? kind : 'pull';
  o[key] = (o[key] || 0) + 1;
  caAdsWriteState(o);
  return o[key];
}

/* ---- 보상형 광고 호출 래퍼: 브릿지가 Promise든 동기 객체든 Promise<{rewarded}> 로 통일 ---- */
function caAdsShowRewarded(placement){
  if (!caAdsRewardedEnabled()) return Promise.resolve({ rewarded: false, reason: 'disabled' });
  var bridge = (typeof window !== 'undefined' && window.CA_AD_BRIDGE) ? window.CA_AD_BRIDGE : null;
  var fn = (bridge && typeof bridge.showRewarded === 'function') ? bridge.showRewarded : null;
  if (!fn) return Promise.resolve({ rewarded: false });
  var ret;
  try { ret = fn.call(bridge, placement); }
  catch (e) { return Promise.resolve({ rewarded: false, error: true }); }
  if (ret && typeof ret.then === 'function'){
    return ret.then(function(r){ return r || { rewarded: false }; }, function(){ return { rewarded: false, error: true }; });
  }
  return Promise.resolve(ret || { rewarded: false });
}

/* ═══════════════════════ 베타 무료 보상 대기 모달 (웹 기본값 · 실제 광고 UI 아님) ═══════════════════════
   15초 카운트다운 → [보상 받기] 활성화 → 누르면 rewarded:true
   [건너뛰기]·닫기 → rewarded:false (보상 없음 · 횟수 미차감) */
var CA_AD_PLACEMENT_LABEL = {
  dungeon_instant: '던전 즉시 입장',
  offline_double: '오프라인 보상 2배',
  bonus_pull: '보너스 고급 모집 10회'
};
var _caAdMockEls = null;
var _caAdMockTimer = null;
var _caAdMockResolve = null;
var _caAdMockBusy = false;

function caAdsMockEnsure(){
  if (_caAdMockEls) return _caAdMockEls;
  var defSecs = caAdsWaitSecs();
  var ov = document.createElement('div');
  ov.id = 'caAdOverlay';
  ov.className = 'ca-ad-overlay';
  ov.hidden = true;
  ov.innerHTML =
      '<div class="ca-ad-box" role="dialog" aria-modal="true" aria-label="베타 무료 보상 대기">'
    + '  <div class="ca-ad-tag"><span>BETA</span> 베타 무료 보상</div>'
    + '  <div class="ca-ad-crest"><img src="assets/gui/moon_eye_icon.webp" alt="" draggable="false"></div>'
    + '  <h3 class="ca-ad-title" id="caAdTitle">베타 무료 보상 대기 중…</h3>'
    + '  <p class="ca-ad-desc" id="caAdDesc">실제 광고 연동 전까지 ' + defSecs + '초 대기 후 보상을 받을 수 있습니다.</p>'
    + '  <div class="ca-ad-count"><b id="caAdCount">' + defSecs + '</b><small>초</small></div>'
    + '  <div class="ca-ad-bar" aria-hidden="true"><i id="caAdBar"></i></div>'
    + '  <div class="ca-rw-btns">'
    + '    <button class="btn" id="caAdSkipBtn" type="button">건너뛰기<small>보상 없음</small></button>'
    + '    <button class="btn gold" id="caAdClaimBtn" type="button" disabled>보상 받기</button>'
    + '  </div>'
    + '  <div class="ca-ad-note" id="caAdNote">' + defSecs + '초 대기를 마쳐야 보상이 열립니다.</div>'
    + '</div>';
  document.body.appendChild(ov);
  var els = {
    ov: ov,
    title: ov.querySelector('#caAdTitle'),
    desc: ov.querySelector('#caAdDesc'),
    count: ov.querySelector('#caAdCount'),
    bar: ov.querySelector('#caAdBar'),
    skip: ov.querySelector('#caAdSkipBtn'),
    claim: ov.querySelector('#caAdClaimBtn'),
    note: ov.querySelector('#caAdNote')
  };
  els.skip.addEventListener('click', function(){ caAdsMockFinish(false, true); });
  /* 바깥(배경)을 눌러도 닫기 = 건너뛰기(보상 없음) */
  ov.addEventListener('click', function(e){ if (e.target === ov) caAdsMockFinish(false, true); });
  els.claim.addEventListener('click', function(){
    if (els.claim.disabled) return;
    caAdsMockFinish(true, false);
  });
  _caAdMockEls = els;
  return els;
}
function caAdsMockRewarded(placement){
  return new Promise(function(resolve){
    if (_caAdMockBusy){ resolve({ rewarded: false, busy: true }); return; }
    _caAdMockBusy = true;
    _caAdMockResolve = resolve;
    var els = caAdsMockEnsure();
    var secs = caAdsWaitSecs();
    var label = CA_AD_PLACEMENT_LABEL[placement] || '보상';
    els.title.textContent = '⏳ ' + label + ' — 베타 무료 보상 대기 중…';
    els.desc.textContent = '실제 광고 연동 전까지 ' + secs + '초 대기 후 보상을 받을 수 있습니다.';
    els.claim.disabled = true;
    els.claim.textContent = '보상 받기';
    els.skip.disabled = false;
    els.skip.innerHTML = '건너뛰기<small>보상 없음</small>';
    els.count.textContent = String(secs);
    if (els.bar.style) els.bar.style.width = '0%';
    els.note.textContent = secs + '초 동안 기다리면 보상이 열립니다 · 건너뛰면 보상 없음';
    els.ov.hidden = false;
    var t0 = Date.now(), total = secs * 1000;
    function tick(){
      var elapsed = Date.now() - t0;
      var left = Math.max(0, total - elapsed);
      var leftSec = Math.ceil(left / 1000);
      if (els.count.textContent !== String(leftSec)) els.count.textContent = String(leftSec);
      if (els.bar.style){
        var w = Math.min(100, Math.round((elapsed / total) * 100)) + '%';
        if (els.bar.style.width !== w) els.bar.style.width = w;
      }
      if (left <= 0){
        if (_caAdMockTimer){ clearInterval(_caAdMockTimer); _caAdMockTimer = null; }
        els.count.textContent = '0';
        els.claim.disabled = false;
        els.skip.disabled = true;
        els.note.textContent = '보상을 받을 수 있습니다. [보상 받기]를 눌러 주십시오.';
        return;
      }
    }
    tick();
    _caAdMockTimer = setInterval(tick, 100);
  });
}
function caAdsMockFinish(rewarded, skipped){
  if (!_caAdMockBusy) return false;
  if (_caAdMockTimer){ clearInterval(_caAdMockTimer); _caAdMockTimer = null; }
  _caAdMockBusy = false;
  if (_caAdMockEls && _caAdMockEls.ov) _caAdMockEls.ov.hidden = true;
  var res = _caAdMockResolve;
  _caAdMockResolve = null;
  if (res) res(rewarded ? { rewarded: true } : { rewarded: false, skipped: !!skipped });
  return true;
}

/* ═══════════════════════ ① 던전 즉시 입장 (v1.0.15c — 보석 광산 일 5회 · 황금 유적 일 5회 각각 독립 · 자정 초기화) ═══════════════════════ */
function instantDgBtnHtml(kind, st){
  if (!caAdsRewardedEnabled()) return '';
  if (!st || st.ready || st.inDungeon) return '';
  var dgKey = caAdsDgKey(kind) || 'dungeon_gem';
  var lim = caAdsLimit(dgKey);
  var left = caAdsRemaining(dgKey);
  var nm = kind === 'gem' ? '보석 광산' : '황금 유적';
  var sec = caAdsWaitSecs();
  var label = left > 0
    ? ('⏳ 즉시 입장 (' + sec + '초)<small>' + nm + ' · 오늘 ' + (lim - left) + ' / ' + lim + '회 사용</small>')
    : ('⏳ 즉시 입장 (' + sec + '초) — 오늘 ' + lim + '회 모두 사용<small>자정에 다시 충전됩니다</small>');
  return '<div class="rw-dg-row" id="instantDgRow-' + kind + '">'
    + '<button id="instantDgBtn-' + kind + '" class="btn rw-btn rw-dg-btn' + (left > 0 ? ' has-dot' : ' used') + '" type="button" data-act="instantDungeon" data-kind="' + kind + '"'
    + (left > 0 ? '' : ' disabled') + ' aria-label="' + nm + ' ' + sec + '초 대기 후 즉시 입장">' + (left > 0 ? '<span class="dot" aria-hidden="true"></span>' : '') + label + '</button>'
    + '</div>';
}
/* 실시간 카운트다운 패치(40-ui.js)가 쿨타임 종료/전투 중에 광고 버튼을 숨긴다 */
function syncInstantDgButton(kind, st){
  var row = document.getElementById('instantDgRow-' + kind);
  if (!row) return;
  var hide = !caAdsRewardedEnabled() || !st || st.ready || st.inDungeon;
  if (row.hidden !== hide) row.hidden = hide;
  /* v1.0.15b — 남은 광고 횟수에 따른 빨간 점(has-dot)·잠금 상태 동기화
     v1.0.15g — 버튼 안 [오늘 X / 5회 사용] 문구도 실시간 갱신 (광고 시청·자정 초기화 직후 즉시 반영) */
  var btn = document.getElementById('instantDgBtn-' + kind);
  if (btn && caAdsRewardedEnabled()){
    var dgKey = caAdsDgKey(kind) || 'dungeon_gem';
    var lim = caAdsLimit(dgKey);
    var left = caAdsRemaining(dgKey);
    if (btn.classList){
      if (left > 0){ btn.classList.add('has-dot'); btn.classList.remove('used'); }
      else { btn.classList.remove('has-dot'); btn.classList.add('used'); }
    }
    if (btn.disabled !== (left <= 0)) btn.disabled = (left <= 0);
    var nm = kind === 'gem' ? '보석 광산' : '황금 유적';
    var sec = caAdsWaitSecs();
    var used = lim - left;
    var wantPlain = left > 0
      ? ('⏳ 즉시 입장 (' + sec + '초)' + nm + ' · 오늘 ' + used + ' / ' + lim + '회 사용')
      : ('⏳ 즉시 입장 (' + sec + '초) — 오늘 ' + lim + '회 모두 사용자정에 다시 충전됩니다');
    var curPlain = String(btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (curPlain !== wantPlain){
      var label = left > 0
        ? ('⏳ 즉시 입장 (' + sec + '초)<small>' + nm + ' · 오늘 ' + used + ' / ' + lim + '회 사용</small>')
        : ('⏳ 즉시 입장 (' + sec + '초) — 오늘 ' + lim + '회 모두 사용<small>자정에 다시 충전됩니다</small>');
      if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-label', nm + ' ' + sec + '초 대기 후 즉시 입장');
      btn.innerHTML = (left > 0 ? '<span class="dot" aria-hidden="true"></span>' : '') + label;
    }
  }
}
function handleInstantDungeon(kind){
  if (!caAdsRewardedEnabled()) return;
  if (kind !== 'gem' && kind !== 'gold') return;
  if (typeof B !== 'undefined' && B && B.dungeon){ toast('이미 던전 전투 중입니다'); return; }
  if (typeof B !== 'undefined' && B && B.wipeT > 0){ toast('재정비 중에는 입장할 수 없습니다'); return; }
  var ready = kind === 'gem' ? gemMineReady() : dungeonReady();
  if (ready){ toast('지금 바로 입장할 수 있습니다'); return; }
  var dgKey = caAdsDgKey(kind) || 'dungeon_gem';
  var lim = caAdsLimit(dgKey);
  if (caAdsRemaining(dgKey) <= 0){ toast((kind === 'gem' ? '보석 광산' : '황금 유적') + ' 즉시 입장 횟수를 모두 사용했습니다 (' + lim + '회 · 자정 초기화)'); return; }
  caAdsShowRewarded('dungeon_instant').then(function(res){
    if (!res || !res.rewarded){
      if (res && res.skipped) toast('대기를 마치지 않아 보상이 지급되지 않았습니다');
      return;
    }
    if (caAdsRemaining(dgKey) <= 0) return;
    if (typeof B !== 'undefined' && B && (B.dungeon || B.wipeT > 0)) return;
    caAdsConsume(dgKey);
    if (kind === 'gem') S.gemMineAt = 0; else S.dungeonAt = 0;   /* 쿨타임 즉시 해제 */
    var r = startDungeon(kind);
    if (r && r.ok) toast((kind === 'gem' ? '보석 광산' : '황금 유적') + ' Tier ' + r.tier + ' 즉시 입장! 13초 안에 처치!');
    else toast((r && r.msg) || '던전에 입장하지 못했습니다');
    if (typeof markPanelDirty === 'function') markPanelDirty();
    if (typeof saveGame === 'function') saveGame('ad-dungeon');
  });
}

/* ═══════════════════════ ② 오프라인 방치 보상 2배 ═══════════════════════ */
function doubleOffBtnHtml(rew){
  if (!caAdsRewardedEnabled() || !rew) return '';
  var sec = caAdsWaitSecs();
  return '<button class="btn rw-btn rw-offline" type="button" data-act="doubleOffline">⏳ 2배 받기 (' + sec + '초)<small>+' + fmtGold(rew.gold * 2) + '</small></button>';
}
function handleDoubleOffline(){
  if (!caAdsRewardedEnabled()) return;
  var rew = (typeof _pendingOffline !== 'undefined') ? _pendingOffline : null;
  if (!rew){ closeModal(); return; }
  caAdsShowRewarded('offline_double').then(function(res){
    if (!res || !res.rewarded){
      if (res && res.skipped) toast(caAdsWaitSecs() + '초 대기를 마치지 않아 2배 보상이 지급되지 않았습니다');
      return;
    }
    if (typeof _pendingOffline === 'undefined' || !_pendingOffline || _pendingOffline !== rew) return;
    /* v1.0.12 — 모달 오픈 시 기본 보상이 이미 지급(_claimed)돼 있으면 추가 1배만 지급해 총 2배(중복 지급 방지) */
    if (!rew._claimed){ rew._claimed = true; claimOffline(rew); }
    claimOffline({gold: rew.gold});            /* 2배 추가 보상 */
    toast('+' + fmtGold(rew.gold * 2) + ' 수령 (2배 보상!)');
    _pendingOffline = null;
    closeModal();
    if (typeof markPanelDirty === 'function') markPanelDirty();
    if (typeof maybeOpenAttendanceModal === 'function') maybeOpenAttendanceModal();
  });
}

/* ═══════════════════════ ③ 보너스 고급 모집 10회 (일 3회 · 자정 초기화) ═══════════════════════ */
var _bonusPullPending = false, _bonusPullFailedDay = '';
function bonusPullDotAllowed(){
  return !_bonusPullPending && _bonusPullFailedDay !== caAdsTodayStr();
}
function bonusPullBtnHtml(){
  if (!caAdsRewardedEnabled()) return '';
  var lim = AD_CONFIG.rewarded.bonusPullDailyLimit;
  var left = caAdsRemaining('pull');
  var sec = caAdsWaitSecs();
  var label = left > 0 ? ('보너스 광고 (' + sec + '초)<small>고급 10회 · 남은 ' + left + '/' + lim + '회</small>') : ('보너스 광고<small>남은 0회 · 자정 초기화</small>');
  var dot = left > 0 && bonusPullDotAllowed();
  return '<button id="bonusPullBtn" class="btn rw-btn gc-bonus gb' + (dot ? ' has-dot' : '') + (left <= 0 ? ' used' : '') + '" type="button" data-act="bonusPull"'
    + (left > 0 && !_bonusPullPending ? '' : ' disabled') + ' aria-label="광고 후 고급 모집 10회 (남은 ' + left + '회)"><span class="dot" aria-hidden="true"></span>' + label + '</button>';
}
/* 날짜/잔여 횟수/광고 실패 전환 즉시 갱신; 동일 버튼은 재생성하지 않는다. */
function syncBonusPullButton(){
  var row = document.getElementById('recruitFreeRow');
  if (!row) return;
  var key = [caAdsRewardedEnabled(),caAdsTodayStr(),caAdsRemaining('pull'),caAdsWaitSecs(),_bonusPullPending,bonusPullDotAllowed()].join('|');
  var button = document.getElementById('bonusPullBtn');
  if (row.dataset.bonusKey !== key) {
    row.dataset.bonusKey = key;
    if (button) button.remove();
    var html = bonusPullBtnHtml();
    if (html) row.insertAdjacentHTML('beforeend', html);
    row.classList.toggle('one', !html); row.classList.toggle('two', !!html);
  }
}
/* 베타 무료 보상 고급 모집 10회 — 보석 비용 0 · 고급 확률(RATE_GEM) · 천장 카운트 포함 · 영웅 이상 1명 보장 */
function bonusPremiumPull(){
  if (!S || !S.heroes || !S.heroes.owned) return {ok:false, msg:'지금은 모집할 수 없습니다'};
  var results = [], gotHigh = false;
  for (var i = 0; i < 10; i++){
    var pityHit = nextPullIsPity();
    var g = rollGemGrade();
    if (g >= 2) gotHigh = true;
    var res = grantHero(randomHeroOfGrade(g));
    if (pityHit) res.pity = true;
    results.push(res);
  }
  if (!gotHigh){
    var idx = Math.floor(Math.random() * results.length);
    results[idx] = grantHero(randomHeroOfGrade(2));
  }
  saveGame('pull');
  return {ok:true, results:results, cost:0, currency:'ad'};
}
function handleBonusPull(){
  if (!caAdsRewardedEnabled() || _bonusPullPending) return;
  var lim = AD_CONFIG.rewarded.bonusPullDailyLimit;
  if (caAdsRemaining('pull') <= 0){ toast('오늘 무료 모집 횟수를 모두 사용했습니다 (' + lim + '회 · 자정 초기화)'); return; }
  _bonusPullPending = true;
  caAdsShowRewarded('bonus_pull').then(function(res){
    _bonusPullPending = false;
    if (!res || !res.rewarded){
      if (!res || !res.skipped) _bonusPullFailedDay = caAdsTodayStr();
      if (res && res.skipped) toast('대기를 마치지 않아 보상이 지급되지 않았습니다');
      return;
    }
    if (caAdsRemaining('pull') <= 0) return;
    var r = bonusPremiumPull();
    if (!r || !r.ok){ toast((r && r.msg) || '모집할 수 없습니다'); return; }
    _bonusPullFailedDay = '';
    caAdsConsume('pull');
    if (typeof showPullResult === 'function') showPullResult(r);
    if (typeof markPanelDirty === 'function') markPanelDirty();
  }).catch(function(){ _bonusPullPending = false; _bonusPullFailedDay = caAdsTodayStr(); });
}

/* ═══════════════════════ 하단 고정 슬림 배너 (320×50) ═══════════════════════
   AD_CONFIG.banner.provider 한 곳만 바꾸면 AdSense/AdFit <ins> 코드가 자동 주입된다.
   (기본 'placeholder' 는 다크 판타지 톤 자리표시 · 전면 광고 없음) */
function caAdsRenderBanner(){
  var host = document.getElementById('adBottomBanner');
  if (!host){
    host = document.createElement('div');
    host.id = 'adBottomBanner';
    host.className = 'ad-bottom-banner';
    host.setAttribute('role', 'complementary');
    host.setAttribute('aria-label', '광고 배너');
    document.body.appendChild(host);
  }
  var cfg = AD_CONFIG.banner || {};
  var on = !!cfg.enabled && cfg.provider !== 'none';
  var root = document.documentElement;
  if (root && root.classList){
    if (on) root.classList.add('has-ad-banner'); else root.classList.remove('has-ad-banner');
  }
  if (!on){ host.hidden = true; host.innerHTML = ''; return false; }
  host.hidden = false;
  if (cfg.provider === 'adsense' && cfg.adsense && cfg.adsense.client && cfg.adsense.slot){
    host.innerHTML = '<ins class="adsbygoogle ad-banner-ins" style="display:inline-block;width:320px;height:50px"'
      + ' data-ad-client="' + cfg.adsense.client + '" data-ad-slot="' + cfg.adsense.slot + '"></ins>';
    if (!document.getElementById('caAdsenseScript')){
      var s = document.createElement('script');
      s.id = 'caAdsenseScript'; s.async = true; s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(cfg.adsense.client);
      document.head.appendChild(s);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
  } else if (cfg.provider === 'adfit' && cfg.adfit && cfg.adfit.unit){
    host.innerHTML = '<ins class="kakao_ad_area" style="display:none;width:320px;height:50px"'
      + ' data-ad-unit="' + cfg.adfit.unit + '" data-ad-width="320" data-ad-height="50"></ins>';
    if (!document.getElementById('caAdfitScript')){
      var s2 = document.createElement('script');
      s2.id = 'caAdfitScript'; s2.async = true;
      s2.src = '//t1.daumcdn.net/kas/static/ba.min.js';
      document.body.appendChild(s2);
    }
  } else {
    host.innerHTML = '<div class="ad-banner-ph" role="img" aria-label="광고 자리 320 x 50">'
      + '<img src="assets/gui/moon_eye_icon.webp" alt="" aria-hidden="true" draggable="false">'
      + '<span class="ab-txt"><b>크림슨 아레나</b><i>광고 자리 · 320 × 50</i></span>'
      + '<span class="ab-tag">AD</span></div>';
  }
  return true;
}

/* 테스트/디버그용 작은 공개 API */
window.CA_ADS = {
  config: AD_CONFIG,
  rewardedEnabled: caAdsRewardedEnabled,
  remaining: caAdsRemaining,
  used: caAdsUsed,
  state: caAdsState,
  consume: caAdsConsume,
  renderBanner: caAdsRenderBanner,
  mockRewarded: caAdsMockRewarded,
  mockFinish: caAdsMockFinish
};

/* 페이지 로드 직후 배너 1회 렌더 */
if (typeof document !== 'undefined' && document.getElementById('arena')) caAdsRenderBanner();
