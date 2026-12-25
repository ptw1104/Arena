/* ===== 40-ui : DOM · HUD · 이펙트 · 토스트 · 모달 ===== */
/* v12 발열 최적화 — HUD DOM dirty-check 캐시.
   updateHud() 는 약 11Hz 로 돌면서 같은 자리(상단 HUD · HP바 · 쿨타임 등)를 계속 다시 쓴다.
   마지막으로 쓴 값과 다를 때만 querySelector · DOM 쓰기를 한다. 전체 innerHTML 재렌더 시 resetDomCache(). */
var _domTextCache = {};
var _domWidthCache = {};
var _domHiddenCache = {};
/* v14 — [data-cost] 버튼 목록 캐시. 강화 연타마다 refreshAffordability 가 문서 전체를
   querySelectorAll 하지 않고, 패널/모달이 다시 그려질 때만 목록을 새로 찾는다. */
var _affordNodes = null;
function resetAffordCache(){ _affordNodes = null; }
function affordNodes(){
  if (_affordNodes && _affordNodes.length){
    var first = _affordNodes[0];
    if (first && first.parentNode) return _affordNodes;   /* 아직 문서에 붙어 있는 노드면 캐시 재사용 */
  }
  _affordNodes = document.querySelectorAll ? document.querySelectorAll('[data-cost]') : [];
  return _affordNodes;
}
function resetDomCache(){
  _domTextCache = {}; _domWidthCache = {}; _domHiddenCache = {};
  resetAffordCache();
  if (typeof resetCountdownCache === 'function') resetCountdownCache();
}
function $(sel){ return document.querySelector(sel); }
function setText(sel, txt){
  if (_domTextCache[sel] === txt) return;
  var el = $(sel); if (!el) return;
  if (el.textContent !== txt) el.textContent = txt;
  _domTextCache[sel] = txt;
}
function setWidth(sel, pctValue){
  var v = Math.max(0, Math.min(100, pctValue)) + '%';
  if (_domWidthCache[sel] === v) return;
  var el = $(sel); if (!el) return;
  if (el.style.width !== v) el.style.width = v;
  _domWidthCache[sel] = v;
}
function setHidden(sel, on){
  on = !!on;
  if (_domHiddenCache[sel] === on) return;
  var el = $(sel); if (!el) return;
  if (el.hidden !== on) el.hidden = on;
  _domHiddenCache[sel] = on;
}
function toggleCls(el, cls, on){
  if (!el || !el.classList) return;
  on = !!on;
  if (typeof el.classList.contains === 'function' && el.classList.contains(cls) === on) return;
  if (on) el.classList.add(cls); else el.classList.remove(cls);
}

/* ═══════════ v11 — 알림 룬 젬(.dot) 판정 헬퍼 ═══════════
   4탭 개편(파티 · 모집 · 강화 · 원정)의 메인 탭과 내부 서브탭에 각각 할 일을 연동한다.
   · 파티 : 출전 중인 3인 중 승급/초월 가능한 영웅(중복 충분 또는 같은 등급 영혼 파편 10개 대체) → [출전] 카드 ◆ 표시
            (단순 레벨업·창고 영웅 승급으로는 ◆ 없음 · [보유 영웅] 서브탭은 상시 ◆ 없음)
   · 모집 : 모집권 > 0 || 무료 모집 준비 (골드/보석 보유만으로는 ◆ 없음)
   · 강화 : ◆ 없음 — 골드 강화는 상시 행동이라 알림을 띄우지 않는다
   · 원정 : 던전/광산 입장 가능 || 특성에 쓸 훈장(SP) > 0 → [전투·던전] = 던전/광산 / [윤회] = 특성 훈장
   · 상단 출석 버튼 : 오늘 출석 보상 미수령 시 */
function soulExchangeReady(){
  /* 영혼 파편만으로 승급(★ 승급 시 중복 부족분을 파편으로 대체)할 수 있는 보유 영웅이 있는지 */
  try {
    var owned = (S.heroes && S.heroes.owned) || {};
    for (var k in owned){
      if (!owned.hasOwnProperty(k)) continue;
      var hero = HERO_BY_ID[k];
      var o = owned[k];
      if (!hero || !o || o.star >= STAR_MAX) continue;
      if (o.star === 5 && !canTranscend()) continue;
      var miss = Math.max(0, STAR_NEED[o.star] - o.dup);
      if (miss > 0 && soulCount(hero.grade) >= miss * SOUL_TO_DUP) return true;
    }
  } catch (e) {}
  return false;
}
function anyOwnedStarUpReady(){
  try {
    var owned = (S.heroes && S.heroes.owned) || {};
    for (var k in owned){
      if (owned.hasOwnProperty(k) && typeof canStarUp === 'function' && canStarUp(k)) return true;
    }
  } catch (e) {}
  return false;
}
function partyDotReady(){
  /* ◆ 최소화 — 파티 탭은 출전 중인 3인 중 승급(초월) 가능할 때만 (창고 영웅·단순 레벨업으로는 켜지 않는다) */
  return deploySubDotReady();
}
function deploySubDotReady(){
  try {
    for (var i = 0; i < ROLE_ORDER.length; i++){
      var id = S.heroes.party[ROLE_ORDER[i]];
      if (id && typeof canStarUp === 'function' && canStarUp(id)) return true;
    }
  } catch (e) {}
  return false;
}
function rosterSubDotReady(){ return false; }   /* 보유 영웅 서브탭 — 상시 ◆ 없음 */
/* v1.0.15k — 파티 골드 레벨업 🟡 옐로우닷 · v1.0.15l — 판정 분리
   · [+N] 버튼 숫자는 1/N 균등 예산으로 살 수 있는 반응형 개수(adaptiveBtnStep)로 복구하고,
   · 🟡 옐로우닷만 "반응형 N >= 현재 레벨의 15%(최소 5·최대 10 = upgDotStep(lv))"일 때 ON.
   (초월 자동 승급 빨간 점 deploySubDotReady 는 그대로 둔다 — 두 점은 나란히 동시 표시) */
function heroUpDotReady(id){
  try {
    if (!S || !S.heroes || !HERO_BY_ID[id] || !S.heroes.owned[id]) return false;
    var lv = heroLv(id), remain = Math.max(0, LV_MAX - lv);
    if (remain <= 0) return false;
    return upgDotReadyByStep('hero', id, lv, remain);
  } catch (e) { return false; }
}
function partyHeroUpDotReady(){
  try {
    for (var i = 0; i < ROLE_ORDER.length; i++){
      var id = S.heroes.party[ROLE_ORDER[i]];
      if (id && heroUpDotReady(id)) return true;
    }
  } catch (e) {}
  return false;
}
/* v1.0.15b — 2색 알림 점
   · 빨간 점(.has-dot)  : 해야 할 일 (모집: 보너스 광고 10회 남음·모집권 10장+ / 원정: 원정 특성·던전 즉시입장 광고 남음 / 강화: 지금 골드로 +10 강화 가능한 스킬·유물)
   · 금색 점(.has-gdot) : 쿨타임만 기다리면 되는 무료 보상 준비 완료 (모집: 무료 모집 5분 / 원정: 보석 광산·황금 유적 10분)
   · 같은 탭에 빨간 점+금색 점이 동시에 해당하면 빨간 점 우선 (탭 안 개별 버튼·카드는 각자 자기 색). */
/* v1.0.15b — 광고 버튼이 “실제로 보이는지” 판정 (광고 차단기·미해금·used·리스트 밖 등 유령 레드닷 방지) */
function adBtnVisible(el){
  if (!el) return false;
  if (el.hidden || el.disabled) return false;
  if (el.classList && el.classList.contains('used')) return false;
  var cs = (typeof getComputedStyle === 'function') ? getComputedStyle(el) : null;
  if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return false;
  var box = (el.getBoundingClientRect) ? el.getBoundingClientRect() : null;
  if (box && (box.width < 1 || box.height < 1)) return false;
  return true;
}
var _adDotCache = {pullT:0, pullV:false, dgT:0, dgV:false, pullSeen:false, pullHidden:false, dgHidden:false};
function adViewShown(id){
  try {
    if (typeof document === 'undefined' || !document.getElementById) return false;
    var v = document.getElementById(id);
    if (!v) return false;
    return getComputedStyle(v).display !== 'none';
  } catch (e) { return false; }
}
function adPullDotReady(){
  /* [모집] 보너스 고급 10회 버튼 조건과 완벽히 일치: 광고 ON + 버튼 함수 존재 + 남은 횟수>0 + (모집 탭이 보일 때) 실제로 보임 */
  try {
    var now = Date.now();
    var v = false;
    if (typeof caAdsRewardedEnabled === 'function' && caAdsRewardedEnabled()
        && typeof bonusPullBtnHtml === 'function'
        && typeof caAdsRemaining === 'function' && caAdsRemaining('pull') > 0
        && (typeof bonusPullDotAllowed !== 'function' || bonusPullDotAllowed())){
      var el = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('bonusPullBtn') : null;
      if (el && adViewShown('v-recruit')){
        _adDotCache.pullSeen = true;
        v = adBtnVisible(el);
        _adDotCache.pullHidden = !v;
      } else {
        v = !(_adDotCache.pullSeen && _adDotCache.pullHidden);
      }
    }
    _adDotCache.pullT = now; _adDotCache.pullV = v;
    return v;
  } catch (e) { return false; }
}
function dungeonAdDotReady(){
  /* [원정] 던전 즉시 입장 버튼 조건과 완벽히 일치: 광고 ON + 버튼 함수 + 남은 횟수>0 + 쿨타임 중 + (원정 탭이 보일 때) 실제 버튼 보임 */
  try {
    var now = Date.now();
    if (_adDotCache.dgT && now - _adDotCache.dgT < 400) return _adDotCache.dgV;
    var v = false;
    if (typeof caAdsRewardedEnabled === 'function' && caAdsRewardedEnabled()
        && typeof instantDgBtnHtml === 'function'
        && typeof caAdsRemaining === 'function'
        && ((caAdsRemaining('dungeon_gem') > 0) || (caAdsRemaining('dungeon_gold') > 0))
        && !(typeof B !== 'undefined' && B && B.dungeon)
        && (!(typeof dungeonReady === 'function' && dungeonReady()) || !(typeof gemMineReady === 'function' && gemMineReady()))){
      var btns = [];
      if (typeof document !== 'undefined' && document.getElementById){
        var g = document.getElementById('instantDgBtn-gem'), o = document.getElementById('instantDgBtn-gold');
        if (g && !(g.parentNode && g.parentNode.hidden)) btns.push(g);
        if (o && !(o.parentNode && o.parentNode.hidden)) btns.push(o);
      }
      if (btns.length && adViewShown('v-camp')){
        v = false;
        for (var i = 0; i < btns.length; i++){ if (adBtnVisible(btns[i])){ v = true; break; } }
        _adDotCache.dgHidden = !v;
      } else if (btns.length){
        v = !_adDotCache.dgHidden;        /* 다른 탭에 있어 못 보는 상태 → 설정 기준 (차단으로 숨김 확인된 적 있으면 false) */
      } else {
        v = true;
      }
    }
    _adDotCache.dgT = now; _adDotCache.dgV = v;
    return v;
  } catch (e) { return false; }
}
function recruitDotReady(){
  try { return !!adPullDotReady(); } catch(e) { return false; }
}
function recruitGoldDotReady(){ return (typeof freePullReady === 'function') ? !!freePullReady() : false; }
/* 모집 탭은 실제 결제 계획으로 점/가격/활성 상태를 항상 동기화한다. */
function syncRecruitButtonDots(){
  try {
    if (typeof S === 'undefined' || !S) return;
    var freeReady = recruitGoldDotReady();
    if (typeof syncBonusPullButton === 'function') syncBonusPullButton();
    var adDot = recruitDotReady();
    toggleCls(document.getElementById('tabRecruit'), 'has-dot', adDot);
    toggleCls(document.getElementById('tabRecruit'), 'has-gdot', freeReady);
    toggleCls(document.getElementById('freePullBtn'), 'has-gdot', freeReady);
    toggleCls(document.getElementById('freePullBtn'), 'has-dot', false);
    toggleCls(document.getElementById('bonusPullBtn'), 'has-dot', adDot);
    var p1 = highPull1Plan(), p10 = highPull10Plan();
    var b1 = document.getElementById('highPull1Btn'), b10 = document.getElementById('highPull10Btn'), auto = document.getElementById('highPullAutoBtn');
    toggleCls(b1, 'ticket-funded', p1.mode === 'ticket');
    toggleCls(b10, 'ticket-funded', !!p10.tickets);
    if (b1 && b1.disabled !== !p1.can) b1.disabled = !p1.can;
    if (b10 && b10.disabled !== !p10.can) b10.disabled = !p10.can;
    if (auto && auto.disabled !== !p10.can) auto.disabled = !p10.can;
    _cdSetText(document.getElementById('highPull1Cost'), p1.txt + (p1.mode==='ticket' ? ' · 보유 '+fmtExact(S.tickets)+'장':''));
    _cdSetText(document.getElementById('highPull10Cost'), p10.txt + (p10.tickets ? ' · 보유 '+fmtExact(S.tickets)+'장':''));
  } catch(e) {}
}
/* v1.0.15g — [강화] 15% 연동 → v1.0.15k — 표시 스텝과 기준 통일 → v1.0.15l — 버튼은 반응형 복구 · 🟡 옐로우닷만 15% 기준 분리
   · [+N] 버튼 숫자 = 1/N 균등 예산으로 지금 골드에서 살 수 있는 최대 개수(adaptiveBtnStep, 반응형).
   · 🟡 옐로우닷(.has-gdot) = 그 반응형 N 이 현재 레벨의 15%(최소 5 · 최대 10 = upgDotStep(lv)) 이상일 때만 ON.
     단, 남은 레벨(remain)이 15% 스텝보다 적으면 남은 레벨을 전부 살 수 있을 때(step >= remain && remain >= 1) ON. */
function upgDotStep(lv){ return Math.min(10, Math.max(5, Math.floor((lv || 1) * 0.15))); }
function upgDotReadyByStep(kind, id, lv, remain, stepIn){
  if (!(remain >= 1)) return false;
  var step = (stepIn == null) ? adaptiveBtnStep(kind, id) : stepIn;   /* v1.0.15m — 이미 계산한 step 이 있으면 재사용 */
  var need = upgDotStep(lv);
  if (remain < need) return step >= remain && remain >= 1;
  return step >= need;
}
function ultUpDotReady(id){
  try {
    if (!S || !S.heroes || !ULT_BY_ID[id]) return false;
    if (ultMaxed(id)) return false;
    var lv = Math.max(1, S.ults[id] || 1);
    var mx = ultMaxLv(id), remain = isFinite(mx) ? Math.max(0, mx - lv) : 9999;
    return upgDotReadyByStep('ult', id, lv, remain);
  } catch (e) { return false; }
}
function relicUpDotReady(id){
  try {
    if (!S || !S.heroes || !RELIC_BY_ID[id]) return false;
    if (relicMaxed(id)) return false;
    return upgDotReadyByStep('relic', id, relicLv(id), relicRemain(id));
  } catch (e) { return false; }
}
function upgCanBuy10Ready(kind){
  try {
    if (!S || !S.heroes) return false;
    var i;
    if (kind !== 'relic'){
      for (i = 0; i < ULTS.length; i++){ if (ultUpDotReady(ULTS[i].id)) return true; }
    }
    if (kind !== 'skill'){
      for (i = 0; i < RELICS.length; i++){ if (relicUpDotReady(RELICS[i].id)) return true; }
    }
  } catch (e) {}
  return false;
}
/* v1.0.15k — 강화(스킬·유물) 카드 [+N] · 파티 영웅 카드 [+N] 버튼 옆 🟡 옐로우닷 동기화 (골드 소비 = 옐로우닷, 버튼 숫자 N 과 같은 기준)
   v1.0.15m — 🔥 핫픽스: 🟡 옐로우닷만 토글하던 것을 버튼 숫자(+N/xN)·비용·data-step·data-cost·잠금(disabled)까지
   같이 갱신한다. updateHud() 가 매 틱(약 0.09초) 부르므로 250ms(초당 4회) 스로틀로 가볍게 돌린다.
   · 버튼 안의 <span class="dot upg-dot"> 은 patchCostBtn 이 건드리지 않는다 — 비용 래퍼(<b>/<small>/<span>)만 바뀐다.
   · 파티 MAX 버튼(psBM-)의 +kA 표기 · 영웅 상세창(hmBA-)도 같은 주기로 따라간다. */
var _syncCardT = 0;
function syncUpgradeCardDots(){
  try {
    if (typeof S === 'undefined' || !S || !S.heroes) return;
    var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (_syncCardT && now >= _syncCardT && (now - _syncCardT) < 250) return;
    _syncCardT = now;
    var i, id, btn, mb, maxed, lv, mx, remain, step, cost, dot;
    /* 스킬(궁극기) — ultBA- */
    for (i = 0; i < ULTS.length; i++){
      id = ULTS[i].id;
      btn = document.getElementById('ultBA-' + id);
      if (!btn) continue;
      maxed = ultMaxed(id);
      lv = Math.max(1, S.ults[id] || 1);
      mx = ultMaxLv(id);
      remain = isFinite(mx) ? Math.max(0, mx - lv) : 9999;
      step = maxed ? 0 : adaptiveBtnStep('ult', id);
      cost = maxed ? 0 : ultCostTotal(id, step);
      dot = maxed ? false : upgDotReadyByStep('ult', id, lv, remain, step);
      patchCostBtn(btn, { cost: cost, step: step, locked: (maxed || step < 1), b: '+' + step, span: maxed ? 'MAX' : (step > 0 ? fmtGold(cost) : '골드 부족') });
      toggleCls(btn, 'has-gdot', dot);
      toggleCls(btn, 'has-dot', false);
    }
    /* 유물 — rlBA- */
    for (i = 0; i < RELICS.length; i++){
      id = RELICS[i].id;
      btn = document.getElementById('rlBA-' + id);
      if (!btn) continue;
      maxed = relicMaxed(id);
      lv = relicLv(id);
      remain = relicRemain(id);
      step = maxed ? 0 : adaptiveBtnStep('relic', id);
      cost = maxed ? 0 : relicCostTotal(id, Math.min(step, remain));
      dot = maxed ? false : upgDotReadyByStep('relic', id, lv, remain, step);
      patchCostBtn(btn, { cost: cost, step: step, locked: (maxed || step < 1), b: 'x' + step, span: maxed ? 'MAX' : (step > 0 ? fmtGold(cost) : '골드 부족') });
      toggleCls(btn, 'has-gdot', dot);
      toggleCls(btn, 'has-dot', false);
    }
    /* 파티 출전 3인 — psBA- (+ psBM- MAX 표기) */
    for (i = 0; i < ROLE_ORDER.length; i++){
      id = S.heroes.party[ROLE_ORDER[i]];
      if (!id) continue;
      btn = document.getElementById('psBA-' + id);
      maxed = heroLv(id) >= LV_MAX;
      if (btn){
        lv = heroLv(id);
        remain = Math.max(0, LV_MAX - lv);
        var aqDot = maxed ? {n:0, cost:0} : heroAdaptiveQuote(id);   /* v1.0.17b — 표시 N·비용 단일 견적 */
        step = aqDot.n;
        cost = aqDot.cost;
        dot = maxed ? false : upgDotReadyByStep('hero', id, lv, remain, step);
        patchCostBtn(btn, { cost: cost, step: step, locked: (maxed || step < 1), text: '+' + step, span: maxed ? 'MAX' : (step > 0 ? fmtGold(cost) : '골드 부족') });
        toggleCls(btn, 'has-gdot', dot);
        toggleCls(btn, 'has-dot', false);
      }
      mb = document.getElementById('psBM-' + id);
      if (mb){
        var kA = maxed ? 0 : lvAffordableCount(id);
        patchCostBtn(mb, { cost: 0, locked: maxed, span: maxed ? 'MAX' : (kA > 0 ? ('+' + kA) : '0') });
      }
    }
    /* 영웅 상세창(Lv+N) — 열려 있을 때만 */
    if (typeof patchHeroModal === 'function' && typeof modalOpen === 'function' && modalOpen()) patchHeroModal();
  } catch (e) {}
}
function skillSubDotReady(){ return upgCanBuy10Ready('skill'); }     /* 강화(스킬) — 반응형 N 이 레벨의 15% 스텝(최소 5·최대 10) 이상일 때 🟡 가능 */
function relicSubDotReady(){ return upgCanBuy10Ready('relic'); }     /* 강화(유물) — 반응형 N 이 레벨의 15% 스텝(최소 5·최대 10) 이상일 때 🟡 가능 */
function upgradeDotReady(){ return upgCanBuy10Ready(null); }          /* 강화 탭 — 스킬 또는 유물 +N 가능 */
/* 특성에 쓸 수 있는 훈장(SP) > 0 — 윤회 3회 해금 + 실제로 하나 이상 살 수 있을 때만 표시 */
function talentDotReady(){
  try {
    if (typeof canUseTalents !== 'function' || !canUseTalents()) return false;
    for (var i = 0; i < TALENTS.length; i++){
      var t = TALENTS[i];
      if (talentLv(t.id) >= talentMaxLv(t.id)) continue;
      if (S.medals >= talentCost(t.id)) return true;
    }
  } catch (e) {}
  return false;
}
/* 최초 돌파(마일스톤) 보상 수령 가능 — 아직 안 받은 돌파 보상이 남아 있을 때 */
function mileDotReady(){
  try {
    var nx = (typeof nextMilestoneStage === 'function') ? nextMilestoneStage() : 0;
    if (nx > 0 && S.maxStage >= nx && (S.mile || 0) < nx) return true;
    if (typeof _pendingChapterReward !== 'undefined' && _pendingChapterReward) return true;
  } catch (e) {}
  return false;
}
function campTabDotReady(){
  try {
    return talentDotReady() || dungeonAdDotReady();
  } catch (e) { return false; }
}
/* 원정 탭 금색 점 — 보석 광산·황금 유적 10분 쿨타임 완료(무료 입장 준비) */
function campTabGoldDotReady(){
  try {
    return (typeof dungeonReady === 'function' && dungeonReady())
      || (typeof gemMineReady === 'function' && gemMineReady());
  } catch (e) { return false; }
}

/* ---- 토스트 ---- */
var _toastTimer = null;
function toast(msg, force){
  var el = document.getElementById('toast');
  if (!el) return;
  /* 🃏 풀스크린 뽑기(카드깡) 화면이 열려 있는 동안에는 전투·일반 토스트가 뽑기 UI(천장 게이지 바·카드) 위를 덮지 않도록 억제한다.
     뽑기 자체 안내(자동 연속 중지 등)는 pullNotice() 로 뽑기 하단 안내 줄(#pullNotice)에 표시하고,
     #toast 쪽은 열림 상태에서 z-index 를 뽑기 오버레이 아래(100 < 120)로 내려 화면에 보이지 않게만 둔다. */
  var _bgT = document.getElementById('modalBg');
  if (!force && _bgT && _bgT.classList && _bgT.classList.contains('gacha-open')) return;
  el.textContent = String(msg);
  el.classList.add('on');
  try { clearTimeout(_toastTimer); } catch (e) {}
  _toastTimer = setTimeout(function(){ el.classList.remove('on'); }, 2000);
}
/* v1.0.15b — HTML 토스트 (무료 모집 즉시 지급: 등급·영웅명을 등급 색으로 표시). 1줄·2.6초 */
function toastHtml(html, force){
  var el = document.getElementById('toast');
  if (!el) return;
  var _bgT = document.getElementById('modalBg');
  if (!force && _bgT && _bgT.classList && _bgT.classList.contains('gacha-open')) return;
  el.innerHTML = String(html);
  el.classList.add('on');
  try { clearTimeout(_toastTimer); } catch (e) {}
  _toastTimer = setTimeout(function(){ el.classList.remove('on'); }, 2600);
}

/* 🃏 뽑기(풀스크린 카드깡) 안내 줄 — 토스트처럼 화면을 덮지 않고 뽑기 하단 버튼 영역(#pullNotice) 안에만 표시 */
var _pullNoticeTimer = null;
function pullNotice(msg){
  var el = document.getElementById('pullNotice');
  if (!el || !msg) return false;
  el.textContent = String(msg);
  el.hidden = false;
  try { clearTimeout(_pullNoticeTimer); } catch (e) {}
  _pullNoticeTimer = setTimeout(function(){ el.hidden = true; }, 3200);
  return true;
}
/* 뽑기 안내가 필요할 때 — 뽑기 화면이 열려 있으면 안내 줄, 아니면 일반 토스트 */
function pullToast(msg){
  var n = document.getElementById('pullNotice');
  if (n) pullNotice(msg);
  if (typeof toast === 'function') toast(msg, true);
}
/* 뽑기 오버레이 배치 —
   · 모바일(<860px): 상단 재화 HUD(#hud)까지 덮고 화면 최상단(top:0)부터 연다 (2026-12-21 태완님 확정 —
     "위에 골드 보석 헤더까지 살릴 필요는 없지 않나 싶은데 그 자리까지 덮어서 조금 화면을 넓게 쓰는 게…").
     다이나믹 아일랜드·노치 회피는 CSS `.gacha-screen{padding-top:env(safe-area-inset-top)}` 가 맡는다.
   · PC 와이드(≥860px): 지금처럼 상단 HUD 아래부터 게임 창 영역을 덮는다. */
function positionGachaOverlay(){
  var bg = document.getElementById('modalBg');
  if (!bg) return;
  var on = !!(bg.classList && bg.classList.contains('gacha-open'));
  var root = (typeof document !== 'undefined') ? document.documentElement : null;
  if (root && root.classList) toggleCls(root, 'gacha-lock', on);
  if (!on){
    bg.style.top = ''; bg.style.left = ''; bg.style.right = ''; bg.style.bottom = '';
    return;
  }
  var hud = document.getElementById('hud');
  var app = document.getElementById('app');
  var winW = (typeof window !== 'undefined' && window.innerWidth) || (root ? root.clientWidth : 0) || 0;
  var winH = (typeof window !== 'undefined' && window.innerHeight) || (root ? root.clientHeight : 0) || 0;
  var top = 0, left = 0, right = 0, bottom = 0;
  var mobileOverlay = winW < 860;                       /* 모바일: HUD 까지 덮는다 (top:0 + safe-area) */
  if (!mobileOverlay && hud && hud.getBoundingClientRect){ var hr = hud.getBoundingClientRect(); top = Math.max(0, Math.round(hr.bottom)); }
  if (app && app.getBoundingClientRect){
    var ar = app.getBoundingClientRect();
    left = Math.max(0, Math.round(ar.left));
    right = Math.max(0, Math.round(winW - ar.right));
    bottom = Math.max(0, Math.round(winH - ar.bottom));
    /* 모바일 하단 광고 배너(62px 띠)는 카드깡 오버레이 동안만 덮는다 — 오버레이가 #app 아래 배너 띠까지 내려와
       기존 모바일 뽑기 모달 높이(스크롤 0 · CLS 0)를 그대로 유지한다 */
    if (root && root.classList && root.classList.contains('has-ad-banner') && winW < 860) bottom = Math.max(0, bottom - 62);
  }
  /* 🖥 PC 배율 — #modalBg 도 --wide-zoom 만큼 확대되므로(style.css), 인라인 좌표는 확대 전 좌표로 나눠 넣어야
     화면에서는 정확히 #app · HUD 경계에 맞는다 (모바일 <900px 는 zoom 미적용 → z=1). */
  var zoom = 1;
  if (winW >= 900){
    try { zoom = parseFloat(getComputedStyle(root).getPropertyValue('--wide-zoom')) || 1; } catch (e) { zoom = 1; }
    if (!(zoom > 0)) zoom = 1;
  }
  bg.style.top = (top / zoom) + 'px';
  bg.style.left = (left / zoom) + 'px';
  bg.style.right = (right / zoom) + 'px';
  bg.style.bottom = (bottom / zoom) + 'px';
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function'){
  window.addEventListener('resize', function(){
    var bg = document.getElementById('modalBg');
    if (bg && bg.classList && bg.classList.contains('gacha-open')) positionGachaOverlay();
  });
}

/* ---- 모달 ---- */
function resetModalScroll(){
  var bg = document.getElementById('modalBg');
  var body = document.getElementById('modalBody');
  var card = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('#modalBg .modal') : null;
  if (!card && bg && bg.querySelector) card = bg.querySelector('.modal');
  if (card){ try { card.scrollTop = 0; } catch (e) {} }
  if (body){
    try { body.scrollTop = 0; } catch (e) {}
    var hero = body.querySelector ? body.querySelector('.hero-modal') : null;
    if (hero){ try { hero.scrollTop = 0; } catch (e) {} }
  }
}
var _modalKind = '', _lastClosedKind = '';   /* 모달 종류(offline·attendance·intro 등) — 닫힌 뒤 후속 흐름 판단용 */
function openModal(html, kind){
  var body = document.getElementById('modalBody');
  var bg = document.getElementById('modalBg');
  if (!body || !bg) return;
  body.innerHTML = html;
  if (typeof resetAffordCache === 'function') resetAffordCache();   /* 모달 안 data-cost 버튼 새로 찾기 */
  bg.hidden = false;
  _modalKind = kind || '';
  /* 모집 결과는 풀스크린 카드깡 오버레이(#modalBg.gacha-open)로 */
  var card = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('#modalBg .modal') : null;
  if (card && card.classList) toggleCls(card, 'pull-modal', _modalKind === 'pull');
  if (bg.classList) toggleCls(bg, 'gacha-open', _modalKind === 'pull');
  /* v1.0.15h — 뽑기(모집) 결과 화면이 열려 있는 동안: 이미 울리던 전투 SFX 중지 + BGM 30% 덕킹 (닫으면 closeModal 에서 원복) */
  if (_modalKind === 'pull' && typeof sfxStopCombat === 'function') sfxStopCombat();
  if (typeof bgmApplyGain === 'function') bgmApplyGain();
  /* 🃏 뽑기 모달은 상단 재화 HUD 를 덮지 않고 그 아래부터 뜬다 */
  positionGachaOverlay();
  /* 모달은 항상 맨 위에서 열린다 — 이전 스크롤 위치(특히 iOS)가 남지 않도록 명시 */
  resetModalScroll();
  setTimeout(resetModalScroll, 0);
}
function closeModal(){
  /* v1.0.12 — 미지급 오프라인 보상(_pendingOffline)이 모달 닫힘과 함께 사라지지 않도록 자동 지급(중복 방지: _claimed + null).
     showOfflineModal 이 여는 순간 이미 지급하므로, 여기 걸리는 건 예외 경로(인트로 대기 중 다른 모달 닫힘 등)뿐이다. */
  if (typeof _pendingOffline !== 'undefined' && _pendingOffline){
    var _rw = _pendingOffline;
    _pendingOffline = null;
    if (!_rw._claimed && typeof claimOffline === 'function'){
      _rw._claimed = true;
      claimOffline(_rw);
      if (typeof toast === 'function' && typeof fmtGoldText === 'function') toast('방치 보상 +' + fmtGoldText(_rw.gold) + ' 자동 수령');
      if (typeof markPanelDirty === 'function') markPanelDirty();
    }
  }
  if (typeof pullAutoStop === 'function') pullAutoStop();
  if (typeof clearPullFlipTimers === 'function') clearPullFlipTimers();
  if (typeof resetAffordCache === 'function') resetAffordCache();
  var body = document.getElementById('modalBody');
  var bg = document.getElementById('modalBg');
  var card = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('#modalBg .modal') : null;
  if (card && card.classList) toggleCls(card, 'pull-modal', false);
  if (bg && bg.classList) toggleCls(bg, 'gacha-open', false);
  positionGachaOverlay();
  if (body) body.innerHTML = '';
  if (bg) bg.hidden = true;
  _lastClosedKind = _modalKind;
  _modalKind = '';
  /* v1.0.15h — 뽑기 결과 화면 닫힘: 전투 SFX 차단 해제 + BGM 원복 */
  if (typeof bgmApplyGain === 'function') bgmApplyGain();
}
function modalOpen(){
  var bg = document.getElementById('modalBg');
  return !!(bg && !bg.hidden);
}

/* ---- 📊 접이식 PIP 역할별 기여 미터 (아이폰 유튜브 PIP처럼 화살표 손잡이로 접고 펼친다) ----
   탱커 = 받은 피해(탱킹 · DTPS) · 딜러 = 가한 피해(DPS) · 힐러 = 회복량(HPS).
   각 행은 평균(메인 굵은 수치 · 스테이지 시작부터 누적) + 실시간 최근 8초 이동평균(서브 수치) 딱 2가지만 보여준다(누적 총량 표기 없음).
   막대는 세 역할의 평균 수치 중 가장 큰 값을 100%로 둔 상대 크기. */
var DPS_PIP_ROLES = ['tank', 'dealer', 'healer'];
function dpsPipOpen(){
  var pip = document.getElementById('dpsPip');
  return !!(pip && pip.classList && pip.classList.contains('open'));
}
function setDpsPipOpen(on){
  var pip = document.getElementById('dpsPip');
  var box = document.getElementById('dpsPipBox');
  var btn = document.getElementById('dpsPipToggle');
  var arrow = document.getElementById('dpsPipArrow');
  toggleCls(pip, 'open', !!on);
  if (box) box.hidden = !on;
  if (arrow) arrow.textContent = on ? '▶' : '◀';
  if (btn && btn.setAttribute){
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '역할별 기여도 접기' : '역할별 기여도 열기');
  }
  if (on) renderDpsPip();
  return !!on;
}
function toggleDpsPip(){
  return setDpsPipOpen(!dpsPipOpen());
}
function renderDpsPip(){
  if (typeof B === 'undefined' || !B || !B.meter) return;
  var avg = {tank: 0, dealer: 0, healer: 0}, live = {tank: 0, dealer: 0, healer: 0};
  for (var i = 0; i < DPS_PIP_ROLES.length; i++){
    var role = DPS_PIP_ROLES[i];
    avg[role] = meterAvgRate(role);
    live[role] = meterLiveRate(role);
  }
  var maxV = Math.max(avg.tank, avg.dealer, avg.healer, 1);
  function pctOf(v){ return Math.max(0, Math.min(100, Math.round((v / maxV) * 100))); }
  /* 메인 굵은 수치 — 평균 DTPS / DPS / HPS */
  setText('#dpsPipAvgTank', fmt(Math.round(avg.tank)));
  setText('#dpsPipAvgDealer', fmt(Math.round(avg.dealer)));
  setText('#dpsPipAvgHealer', fmt(Math.round(avg.healer)));
  /* 서브 수치 — 실시간 최근 8초 창 DTPS / DPS / HPS */
  setText('#dpsPipLiveTank', fmt(Math.round(live.tank)));
  setText('#dpsPipLiveDealer', fmt(Math.round(live.dealer)));
  setText('#dpsPipLiveHealer', fmt(Math.round(live.healer)));
  setWidth('#dpsPipBarTank', pctOf(avg.tank));
  setWidth('#dpsPipBarDealer', pctOf(avg.dealer));
  setWidth('#dpsPipBarHealer', pctOf(avg.healer));
}
/* 아레나 탭(지휘 강타)과 PIP 버튼 클릭이 겹치지 않도록 — PIP 내부 노든지 판별 */
function inDpsPip(node){
  var n = node, guard = 0;
  while (n && guard < 14){
    if (n.id === 'dpsPip') return true;
    if (n.getAttribute && n.getAttribute('data-act') === 'dpsPipToggle') return true;
    n = n.parentNode; guard++;
  }
  return false;
}
/* 아레나 안쪽의 버튼 오버레이(교전 중 배너 등 data-act 컨트롤)인지 — 탭 강타 예외용 */
function inArenaControl(node){
  var n = node, guard = 0;
  while (n && guard < 14){
    if (n.id === 'stageLoopBanner') return true;
    if (n.getAttribute && n.getAttribute('data-act')) return true;
    n = n.parentNode; guard++;
  }
  return false;
}

/* ---- 이펙트 ---- */
/* iOS WKWebView 메모리 보호 — 동시에 살아 있는 이펙트 DOM 상한.
   FX_LIMIT(전체 절대 상한) + FX_TEXT_LIMIT(동시 데미지 숫자·타격 문구) + FX_PARTICLE_LIMIT(파티클·힐표시 종류별)
   연타·오토 전투에서 DOM·레이어가 순간적으로 폭증하지 않도록 pushFx 한 곳에서 안전하게 막는다. */
var FX_LIMIT = 90;
var FX_TEXT_LIMIT = 16;
var FX_PARTICLE_LIMIT = 16;
var FX_TEXT_CLASSES = { 'dmg':1, 'fx-hitword':1 };
var FX_PARTICLE_CLASSES = { 'fx-skillname':1 };
/* 스킬 이펙트 토글 (S.fx, 기본 ON) — OFF 면 화려한 이펙트·화면 흔들림만 끄고 데미지 숫자·전투 모션은 유지 */
function fxEnabled(){ return !S || S.fx !== false; }
/* v1.0.12 — 이펙트 OFF 면 #fxCanvas 를 아예 숨긴다(display:none · 블렌드 그룹 해제). S.fx 가 바뀌는 곳(토글·로드·초기화)에서 호출 */
function fxCanvasSync(){
  var c = null;
  try { c = document.getElementById('fxCanvas'); } catch (e) {}
  if (!c) return;
  var on = fxEnabled();
  if (c.classList){ if (on) c.classList.remove('fx-off'); else c.classList.add('fx-off'); }
  if (c.hidden !== !on) c.hidden = !on;
}
function fxLayer(){ return document.getElementById('fx'); }
function countFx(){
  var l = fxLayer(); if (!l) return 0;
  return l.childNodes ? l.childNodes.length : 0;
}
function fxClassTokens(el){
  var c = (el && el.className) ? String(el.className) : '';
  c = c.replace(/^\s+|\s+$/g, '');
  return c ? c.split(/\s+/) : [];
}
function isFxTextEl(el){
  var t = fxClassTokens(el);
  for (var i = 0; i < t.length; i++){ if (FX_TEXT_CLASSES[t[i]]) return true; }
  return false;
}
function fxParticleFamily(el){
  var t = fxClassTokens(el);
  for (var i = 0; i < t.length; i++){ if (FX_PARTICLE_CLASSES[t[i]]) return t[i]; }
  return '';
}
function pushFx(el, force){
  var l = fxLayer(); if (!l) return null;
  var list = l.childNodes || [];
  if (list.length >= FX_LIMIT) return null;      /* 전체 절대 상한 — force 여부와 무관 */
  if (isFxTextEl(el)){
    var tc = 0;
    for (var i = 0; i < list.length; i++){ if (isFxTextEl(list[i])) tc++; }
    if (tc >= FX_TEXT_LIMIT) return null;        /* 동시 플로팅 텍스트 상한 */
  } else {
    var fam = fxParticleFamily(el);
    if (fam){
      var pc = 0;
      for (var j = 0; j < list.length; j++){ if (fxParticleFamily(list[j]) === fam) pc++; }
      if (pc >= FX_PARTICLE_LIMIT) return null;  /* 파티클 종류별 동시 상한 */
    }
  }
  l.appendChild(el);
  return el;
}
/* v1.0.12 — .dmg DOM 풀링: 매 타격 createElement/removeChild 대신 미리 만든 고정 슬롯(iOS lowPower 12 · 그 외 16)을 재사용한다.
   iOS WKWebView 는 제거된 요소·완료 애니메이션을 GC 하지 않아 장시간 전투에서 메모리가 누적된다(진단 P1-4).
   슬롯은 #fxPool 에 상주(pool-idle = display:none)하며 text/left/top/class 만 교체한다. */
var DMG_POOL_MAX = 16;
var DMG_POOL_LOW = 12;
var _dmgPool = null, _dmgPoolCap = 0, _dmgPoolIdx = 0, _dmgPoolAlt = false;
function dmgPoolReady(){
  if (_dmgPool) return _dmgPool;
  var layer = null;
  try { layer = document.getElementById('fxPool'); } catch (e) {}
  if (!layer) return null;
  var low = false;
  try { low = !!(typeof FXC !== 'undefined' && FXC && FXC.lowPower); } catch (e2) {}
  _dmgPoolCap = low ? DMG_POOL_LOW : DMG_POOL_MAX;
  _dmgPool = []; _dmgPoolIdx = 0;
  for (var i = 0; i < _dmgPoolCap; i++){
    var d = document.createElement('div');
    d.className = 'dmg pool-idle';
    d.setAttribute('aria-hidden', 'true');
    d._t = 0;
    layer.appendChild(d);
    _dmgPool.push(d);
  }
  return _dmgPool;
}
function fxText(text, cls, xPct, yPct, color){
  var pool = dmgPoolReady();
  if (!pool || !pool.length) return;
  var d = pool[_dmgPoolIdx];
  _dmgPoolIdx = (_dmgPoolIdx + 1) % _dmgPoolCap;
  if (d._t){ clearTimeout(d._t); d._t = 0; }
  d.textContent = text;
  d.style.left = xPct.toFixed(1) + '%';
  d.style.top = yPct.toFixed(1) + '%';
  d.style.color = color || '';
  /* pop-a/pop-b 로 animation-name 을 번갈아 바꿔 강제 리플로우 없이 재시작 */
  _dmgPoolAlt = !_dmgPoolAlt;
  d.className = 'dmg ' + (cls || '') + (_dmgPoolAlt ? ' pop-a' : ' pop-b');
  d._t = setTimeout(function(){
    d._t = 0;
    if (d.className !== 'dmg pool-idle'){ d.className = 'dmg pool-idle'; d.textContent = ''; }
  }, 820);
}
/* 화면 왼쪽부터 힐러(후위) → 딜러(중위) → 탱커(전위) — 탱커가 적 바로 앞 */
function unitPos(role){
  if (role === 'healer') return {x: 12, y: 58};
  if (role === 'dealer') return {x: 29, y: 60};
  return {x: 46, y: 62};
}
function enemyPos(){ return {x: 78, y: 52}; }

function fxDamage(amount, kind, o){
  o = o || {};
  var v = Math.max(1, Math.round(amount));
  var txt = fmt(v);
  if (kind === 'enemy'){
    var p = enemyPos();
    var cls = o.ult ? 'ult' : (o.tap ? 'tap' : (o.skill ? 'skill' : ''));
    if (o.crit) cls += ' crit';
    fxText(txt, cls, p.x + randBetween(-5, 5), p.y + randBetween(-8, 8), o.color);
  } else if (kind === 'party'){
    var up = unitPos(o.unit ? o.unit.role : 'tank');
    fxText('-' + txt, 'party', up.x + randBetween(-4, 4), up.y + randBetween(-6, 2));
  } else if (kind === 'heal'){
    var hp = unitPos(o.unit ? o.unit.role : 'healer');
    fxText('+' + txt, 'heal', hp.x + randBetween(-4, 4), hp.y + randBetween(-4, 4));
  } else if (kind === 'gold'){
    fxText('+' + txt, 'gold', enemyPos().x + randBetween(-4, 4), enemyPos().y - 14);   /* 골드 획득 플로팅 텍스트 — 단위 'G'와 골드 'G' 충돌 방지(2026-12-22) */
  }
}

/* ===== 고유 스킬 · 원소 연계 이펙트 — 32-fxcanvas.js 텍스처 이펙트로 통합 (2026-12-21) =====
   구버전 CSS 도형/SVG DOM 이펙트(fx-arc·fx-cross·fx-proj·fx-dome·fx-bolt·fx-nova·fx-hexcircle·fx-spike·
   fx-pillar·fx-ring·fx-vortex·fx-drain·fx-stun·fx-buff·fx-spear·fx-crescent·fx-wing·fx-abyss-core… )는
   전부 제거됐다. 텍스트/드롭/흔들림(fxDamage·fxSkillName·fxHitWord·fxElementPopup·fxRain·shakeArena)만
   DOM 을 쓰고, 시각 연출은 32-fxcanvas.js 의 8종 VFX 텍스처(fire·ice·thunder·light·dark·slash·shield·heal)
   기반 fxc* 연출이 전담한다. 아래 함수들은 옛 호출부(35-skills.js · 30-battle.js) 호환용 라우팅 래퍼다. */

/* 기본 평타 참격은 fxcHeroStrike, 지휘 강타는 fxcTapStrike 가 캔버스에 그린다 */
function fxSlash(crit){}
function fxBurst(){}
function fxShield(){}
/* 치유 '+' 텍스트(숫자 레이어)만 남긴다 */
function fxHeal(){
  if (!fxEnabled()) return;
  for (var i = 0; i < 3; i++){
    var u = B.units[i];
    if (!u || !u.alive) continue;
    var p = unitPos(u.role);
    fxText('+', 'heal', p.x + randBetween(-3, 3), p.y - 6);
  }
}
function fxDrop(d, ms){ setTimeout(function(){ if (d.parentNode) d.parentNode.removeChild(d); }, ms); }
function fxSkillName(u, name, color){
  if (!fxEnabled()) return;
  var p = unitPos(u.role);
  var d = document.createElement('div');
  d.className = 'fx-skillname';
  d.textContent = name;
  d.style.left = p.x.toFixed(1) + '%';
  d.style.top = (p.y - 17).toFixed(1) + '%';
  if (color) d.style.color = color;
  if (!pushFx(d)) return;
  fxDrop(d, 980);
}
/* 색 → 캔버스 속성 매핑 (모르는 색은 fallback 속성) */
function fxElemOfColor(color, fallback){
  if (typeof fxcElemByColor === 'function'){
    var e = fxcElemByColor(color);
    if (e) return e;
  }
  return fallback || 'light';
}
function fxSparkBurst(xPct, yPct, color, n, spread){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst(fxElemOfColor(color, 'light'), null, 0.85 + 0.25 * (spread || 0.6));
}
/* 날카로운 베기 궤적 — v9 무기·스킬 성격별 라우팅:
   claw→vfx_claw 할퀴기 · hammer→vfx_hammer 대지 충격파 · holy→vfx_holy_ray 빛기둥 · arrow→vfx_arrow 화살(착탄) · 기본→vfx_slash 교차 참격 */
function fxSlashArc(color, idx, heavy, vfx){
  if (!fxEnabled()) return;
  var kind = vfx || '';
  var useSlash = (typeof fxcSlashBurst === 'function');
  if (kind === 'claw'){
    if (typeof fxcClawBurst === 'function') fxcClawBurst(color || '#ff5b6e', {idx: idx || 0, heavy: !!heavy, delay: (idx || 0) * 0.04});
    return;
  }
  if (kind === 'hammer'){
    if (typeof fxcHammerBurst === 'function') fxcHammerBurst('enemy', color || '#ffb04a', {heavy: !!heavy, delay: (idx || 0) * 0.04});
    return;
  }
  if (kind === 'holy'){
    if (typeof fxcHolyBurst === 'function') fxcHolyBurst(color || '#ffe08e', {role: 'enemy', heavy: !!heavy, delay: 0.04});
    if (typeof fxcElemBurst === 'function') fxcElemBurst('light', null, heavy ? 1.15 : 0.95, 0.04, !!heavy);
    return;
  }
  if (kind === 'arrow'){
    if (typeof fxcArrowBurst === 'function') fxcArrowBurst(color || '#ff9c40', {idx: idx || 0, heavy: !!heavy});
    if (typeof fxcElemBurst === 'function') fxcElemBurst(fxElemOfColor(color, 'light'), null, heavy ? 1.1 : 0.85, 0.16, !!heavy);
    return;
  }
  if (useSlash) fxcSlashBurst(color, {idx: idx || 0, heavy: !!heavy});
}
/* 아군 → 적 투사체 — fxcHeroCast 궤적 + 캔버스 속성 폭발로 통합 */
function fxProjectile(kind, src, dst, ms, color){
  if (!fxEnabled()) return null;
  if (typeof fxcElemBurst === 'function') fxcElemBurst(fxElemOfColor(color, kind === 'fire' ? 'fire' : 'light'), null, 1.0);
  return null;
}
/* 아군 반투명 방패 돔 — 캔버스 방패 텍스처(vfx_shield) */
function fxShieldDome(xPct, yPct, color){
  if (!fxEnabled()) return;
  if (typeof fxcShieldBurst === 'function') fxcShieldBurst('tank', color || '#7fb8ff', 1.0);
}
/* 떠오르는 빛 입자 — 캔버스 성광 폭발로 통합 */
function fxHealMotes(xPct, yPct, color, n){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('light', null, 0.9);
}
/* 번개 낙뢰 — 캔버스 천둥 텍스처 폭발 */
function fxLightning(idx){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('thunder', null, 1.1, (idx || 0) * 0.05, false);
}
/* 화염 폭풍 — 캔버스 화염 폭발 + 착탄 링 */
function fxFireStorm(){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('fire', null, 1.3, 0, true);
}
function fxNova(color){
  if (!fxEnabled()) return;
  /* 🍎 v1.0.7 iOS — 광휘 폭발: fxcHeroCast(nova) 가 이미 같은 속성 폭발을 그리므로 중복 폭발 생략 */
  if (typeof FXC !== 'undefined' && FXC.lowPower) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst(fxElemOfColor(color, 'light'), null, 1.25, 0, true);
}
function fxIceShards(){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('ice', null, 1.3, 0, true);
}
/* 떠오르는 힐 십자 — 캔버스 성광 연출로 통합 */
function fxHealRise(xPct, yPct, color, n, big){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('light', null, big ? 1.0 : 0.8);
}
function fxHealPillar(role, color){
  if (!fxEnabled()) return;
  if (typeof fxcElemOnRole === 'function') fxcElemOnRole('light', role || 'healer', 1.0, 0, false);
}
function fxShieldRing(role, color){
  if (!fxEnabled()) return;
  var c = color || '#7fb8ff';
  if (typeof fxcShieldBurst !== 'function') return;
  if (role){ fxcShieldBurst(role, c, 1.0); }
  else { for (var i = 0; i < ROLE_ORDER.length; i++) fxcShieldBurst(ROLE_ORDER[i], c, 0.9); }
}
function fxDrain(role, color){
  if (!fxEnabled()) return;
  /* 🍎 v1.0.7 iOS — 흡혈 베기: fxcHeroCast(drain) 가 이미 할퀴기·심연 폭발·빔을 그리므로 중복 생략 */
  if (typeof FXC !== 'undefined' && FXC.lowPower) return;
  if (typeof fxcDrainFx === 'function') fxcDrainFx(role, color || '#ff5b6e');
  else if (typeof fxcElemBurst === 'function') fxcElemBurst('dark', null, 1.15);
}
function fxStun(){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('thunder', null, 1.0);
}
function fxBuff(color){
  if (!fxEnabled()) return;
  if (typeof fxcElemOnRole !== 'function') return;
  for (var i = 0; i < 3; i++){
    var u = B.units[i];
    if (!u || !u.alive) continue;
    fxcElemOnRole(fxElemOfColor(color, 'light'), u.role, 0.75, i * 0.05, false);
  }
}

/* ===== 등급별 스킬 이펙트 · 원소 연계 · 신화 기믹 (텍스트 + 캔버스 라우팅) ===== */
function fxElementPopup(text, color, cls){
  var p = enemyPos();
  if (fxEnabled()) fxHitWord(text, p.x, p.y - 15, color || '#ffb054', cls || '');
  else fxText(text, 'popup', p.x, p.y - 10, color || '#ffb054');
}
function fxElementBurst(kind){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst(kind === 'ice' ? 'ice' : 'fire', null, 1.2, 0, true);
}
/* 등급별 이펙트 스케일 — g0·g1 기본 / g2 2겹 / g3 콤보 / g4 최상위 (전부 캔버스 텍스처) */
function fxGradeLayer(h, sk, col, role){
  if (!fxEnabled() || !h) return;
  var p = enemyPos();
  var elem = fxElemOfColor(col, 'light');
  if (h.grade === 2){
    if (typeof fxcElemBurst === 'function') fxcElemBurst(elem, null, 0.95, 0, false);
  } else if (h.grade === 3){
    if (h.id === 't4' || h.id === 'd3') fxChainStorm(col);
    else if (h.id === 'd4' || h.id === 'd8') fxSpearBarrage(col);
    else fxMoonWave(col);
    var word3 = (h.id === 't4' || h.id === 'd3') ? '연쇄 낙뢰!' : ((h.id === 'd4' || h.id === 'd8') ? '창 폭격!' : '달빛 파동!');
    fxHitWord(word3, p.x - 2, p.y - 16, col || '#ffe08e', 'grade3');
  } else if (h.grade === 4){
    if (typeof fxcElemBurst === 'function') fxcElemBurst(elem, null, 1.4, 0, true);
    if (typeof fxcElemBurst === 'function') fxcElemBurst('light', null, 1.0, 0.06, false);
    /* v9 신화 전용 레이어 — 성광(t5·t8)은 천상의 빛기둥, 혈검·공허(d5·d9)는 3줄기 할퀴기 */
    if (h.id === 't5' || h.id === 't8'){
      if (typeof fxcHolyBurst === 'function') fxcHolyBurst('#ffe08e', {role: 'enemy', scale: 1.25, heavy: true, delay: 0.05});
    } else if (h.id === 'd5' || h.id === 'd9'){
      if (typeof fxcClawBurst === 'function'){
        fxcClawBurst('#ff5b6e', {idx: 0, heavy: true, scale: 1.25, delay: 0.05});
        fxcClawBurst('#ff5b6e', {idx: 1, heavy: true, scale: 1.08, delay: 0.12});
      }
    }
    var word4 = h.id === 't5' ? '성광 방벽!' : (h.id === 't8' ? '광휘 심판!' : (h.id === 'd5' ? '혈검 폭풍!' : (h.id === 'd9' ? '공허의 손아귀!' : '천상의 빛기둥!')));
    fxHitWord(word4, p.x - 2, p.y - 17, col || '#ffe08e', 'mythic');
  }
}
function fxChainStorm(col){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst !== 'function') return;
  for (var i = 0; i < 3; i++) fxcElemBurst('thunder', null, 1.1, i * 0.06, false);
}
function fxSpearBarrage(col){
  if (!fxEnabled()) return;
  if (typeof fxcSlashBurst === 'function') fxcSlashBurst(col || '#ffd76a', {heavy: false, elem: fxElemOfColor(col, 'light')});
  if (typeof fxcElemBurst === 'function') fxcElemBurst(fxElemOfColor(col, 'light'), null, 1.15, 0, true);
}
function fxMoonWave(col){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst(fxElemOfColor(col, 'ice'), null, 1.1, 0, false);
  if (typeof fxcSlashBurst === 'function') fxcSlashBurst(col || '#bfe1ff', {idx: 1, elem: fxElemOfColor(col, 'ice')});
}
/* t5 성기사 오르텐 — 파티 전체 성광 방벽 (캔버스 방패+성광) */
function fxHolyBarrier(){
  if (!fxEnabled()) return;
  for (var hb = 0; hb < ROLE_ORDER.length; hb++){
    if (typeof fxcElemOnRole === 'function') fxcElemOnRole('light', ROLE_ORDER[hb], 0.7, hb * 0.05, false);
    if (typeof fxcShieldBurst === 'function') fxcShieldBurst(ROLE_ORDER[hb], '#ffe08e', 0.85);
  }
}
function fxReflectBurst(){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('light', null, 0.85);
}
/* t8 광휘의 탈린 — 빛의 날개 심판 (캔버스 성광 폭발 + 참격 + v9 천상의 빛기둥) */
function fxLightWing(source){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('light', null, 1.1, 0, true);
  if (typeof fxcSlashBurst === 'function') fxcSlashBurst('#ffe08e', {idx: 0, heavy: true, role: 'tank'});
  if (typeof fxcHolyBurst === 'function') fxcHolyBurst('#ffe08e', {role: 'enemy', scale: 1.15, heavy: true, delay: 0.04});
}
/* d5 암혈검사 카인 — 붉은 혈검 폭풍 (v9: 3줄기 혈검 할퀴기 vfx_claw + 심연 폭발) */
function fxBloodStorm(){
  if (!fxEnabled()) return;
  if (typeof FXC !== 'undefined' && FXC.lowPower){
    /* 🍎 v1.0.7 iOS — 흡혈 베기 연속 타격: 할퀴기 1회만 (무거운 dark 폭발·참격 3종 생략) */
    if (typeof fxcClawBurst === 'function') fxcClawBurst('#ff5b6e', {idx: 0, heavy: true, scale: 1.05, delay: 0});
    return;
  }
  if (typeof fxcElemBurst === 'function') fxcElemBurst('dark', null, 1.35, 0, true);
  if (typeof fxcClawBurst === 'function'){
    for (var i = 0; i < 3; i++) fxcClawBurst('#ff5b6e', {idx: i, heavy: true, scale: 1.18 - i * 0.06, delay: i * 0.06});
  }
  if (typeof fxcSlashBurst === 'function') fxcSlashBurst('#ff5b6e', {idx: 2, heavy: true, elem: 'dark'});
}
/* d9 심연술사 녹스 — 공허 저주 스택 표시 → 심연 대폭발 */
function fxVoidCurse(stack){
  var p = enemyPos();
  fxText('공허 저주 ' + stack + '/' + ELEM.voidCurseMax, 'popup curse', p.x, p.y + 14, '#c9a8ff');
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('dark', null, 0.75);
}
function fxAbyssExplosion(){
  if (!fxEnabled()) return;
  if (typeof fxcElemBurst === 'function') fxcElemBurst('dark', null, 1.7, 0, true);
  if (typeof fxcElemBurst === 'function') fxcElemBurst('dark', null, 1.1, 0.08, false);
  var p = enemyPos();
  fxHitWord('심연 대폭발!', p.x - 2, p.y - 18, '#c9a8ff', 'mythic');
  shakeArena('soft');
}
/* h5 빛의 대현자 솔렘 — 천상의 빛기둥 (성광 룬 + v9 vfx_holy_ray 수직 빛기둥) */
function fxCelestialPillar(role, color){
  if (!fxEnabled()) return;
  if (typeof fxcElemOnRole === 'function') fxcElemOnRole('light', role || 'healer', 1.15, 0, true);
  if (typeof fxcHolyBurst === 'function') fxcHolyBurst(color || '#ffe08e', {role: role || 'healer', scale: 1.05, delay: 0});
}
/* ===== 궁극기 전용 이펙트 ===== */
function fxHitWord(text, xPct, yPct, color, cls){
  if (!fxEnabled()) return;
  var d = document.createElement('div');
  d.className = 'fx-hitword' + (cls ? ' ' + cls : '');
  d.textContent = text;
  d.style.left = xPct.toFixed(1) + '%';
  d.style.top = yPct.toFixed(1) + '%';
  if (color) d.style.color = color;
  if (!pushFx(d, true)) return;
  fxDrop(d, 900);
}
/* ===== 구버전 DOM/SVG 궁극기 이펙트 — 정리 완료(2026-12-21) =====
   유성 낙하 운석 SVG(fx-meteor/fx-crater) · 방패 돌진 방패 SVG(fx-ult-shield/fx-ult-vwave) ·
   전체 치유 성광 마법진 SVG(fx-ult-circle) · 깃털(fx-feather) 은 제거됐다.
   궁극기 3종의 시각 연출은 32-fxcanvas.js 의 고퀄 텍스처 캔버스 이펙트(fxcUltFx)가 전담하며,
   화면 흔들림(shakeArena)은 castUlt(30-battle.js)에서 그대로 유지한다.
   아래 래퍼는 옛 호출부 호환용 안전한 빈 함수(아무 DOM 도 만들지 않는다). */
function fxUltMeteor(){}
function fxUltShield(){}
function fxUltHeal(){}
/* 던전 클리어 — 보석/골드가 우르르 쏟아지는 연출 */
function fxRain(kind, killed){
  if (!fxEnabled()) return;                /* v1.0.12 — 이펙트 OFF: 연출·DOM 생성 0 */
  var color = kind === 'gold' ? '#f2c14e' : '#5ee1e8';
  var glyph = kind === 'gold' ? '●' : '◆';
  var n = killed ? 12 : 8;                 /* v1.0.12 — 30개 → 12개(최대)로 축소 · 이펙트 ON 전용 */
  for (var i = 0; i < n; i++){
    var d = document.createElement('div');
    d.className = 'fx-rain ' + kind;
    d.textContent = glyph;
    d.style.left = randBetween(6, 94).toFixed(1) + '%';
    d.style.top = '-4%';
    d.style.setProperty('--d', (i * 0.045).toFixed(2) + 's');
    d.style.setProperty('--dur', randBetween(0.8, 1.3).toFixed(2) + 's');
    d.style.color = color;
    if (!pushFx(d, true)) break;
    setTimeout(function(el){ return function(){ if (el.parentNode) el.parentNode.removeChild(el); }; }(d), 1700);
  }
}
function shakeRemove(a){
  if (!a || !a.classList) return;
  a.classList.remove('shake'); a.classList.remove('soft'); a.classList.remove('hard');
}
function shakeArena(power){
  if (!fxEnabled()) return;
  var a = document.getElementById('arena');
  if (!a || !a.classList) return;
  if (a.classList.contains('shake')) return;   /* v1.0.12 — 이미 흔들리는 중이면 스킵(void offsetWidth 강제 리플로우 제거) */
  a.classList.add('shake');
  if (power === 'soft' || power === 'hard') a.classList.add(power);
  setTimeout(function(){ shakeRemove(a); }, power === 'hard' ? 300 : 240);
}
function flashUnit(role, cls){
  if (!fxEnabled()) return;                    /* v1.0.12 — 이펙트 OFF: 클래스 토글·강제 리플로우 0회 */
  var map = {tank: 'unitTank', dealer: 'unitDealer', healer: 'unitHealer'};
  var el = document.getElementById(map[role] || 'unitTank');
  if (!el || !el.classList) return;
  if (el.classList.contains(cls)) return;      /* 이미 재생 중이면 스킵 — void offsetWidth 강제 리플로우 제거 */
  el.classList.add(cls);
  var ms = cls === 'cast' ? 560 : (cls === 'healed' ? 480 : 240);
  setTimeout(function(){ el.classList.remove(cls); }, ms);
}
/* 적 피격(붉은 플래시) · 적 공격(전진) · 쓰러짐 연출 */
function flashEnemy(cls){
  if (!fxEnabled()) return;                    /* v1.0.12 — 이펙트 OFF: 클래스 토글·강제 리플로우 0회 */
  var el = document.getElementById('enemyBox');
  if (!el || !el.classList) return;
  if (el.classList.contains(cls)) return;      /* 이미 재생 중이면 스킵 — void offsetWidth 강제 리플로우 제거 */
  el.classList.add(cls);
  var ms = cls === 'dying' ? 280 : (cls === 'atk' ? 230 : 210);
  setTimeout(function(){ el.classList.remove(cls); }, ms);
}

/* ---- 아레나 렌더 ---- */
/* 스테이지 구간(10스테이지 챕터, 6종 순환)에 따라 아레나 배경 전환
   v1.0.7 — 문자열 키(_arenaBgKey) 기반: 던전(보석 광산·황금 유적) 전용 배경(DUNGEONS[kind].bg)으로
   입장/종료 시 전환·복원한다. */
var _arenaBgKey = '';
function arenaBgIdx(stage){
  var s = Math.max(1, Math.floor(stage || 1));
  return Math.floor((s - 1) / 10) % 6 + 1;   /* bandOf(stage) + 1 과 동일 */
}
function arenaBgSrc(){
  if (B && B.dungeon){
    var dg = DUNGEONS[B.dungeon.kind];
    if (dg && dg.bg) return dg.bg;
    return 'assets/bg_dungeon_' + B.dungeon.kind + '.jpg';
  }
  return 'assets/arena_bg_' + arenaBgIdx(S ? S.stage : 1) + '.jpg';
}
var _arenaBgSwapT = 0;
var _arenaBgWarmT = 0, _arenaBgWarm = false;
/* v1.0.14 — 숨겨진 배경 레이어 8장을 유휴 시간에 미리 디코딩해 둔다(구역 전환 순간 디코딩 0). */
function warmArenaBg(){
  _arenaBgWarmT = 0;
  if (_arenaBgWarm) return;
  var el = document.getElementById('arenaBg');
  if (!el || !el.querySelectorAll) return;
  var imgs = el.querySelectorAll('img.arena-bg-img');
  if (!imgs || !imgs.length) return;
  _arenaBgWarm = true;
  for (var i = 0; i < imgs.length; i++){
    var im = imgs[i];
    if (im && typeof im.decode === 'function'){
      try { var pr = im.decode(); if (pr && pr.catch) pr.catch(function(){}); } catch (e) {}
    }
  }
}
function renderArenaBg(force){
  /* v1.0.14 — #arenaBg 안에 미리 고정 배치된 <img> 8장(arena_bg_1~6 · bg_dungeon_gem/gold) 중
     현재 챕터/던전 레이어만 .on(opacity:1)으로 전환한다. style.backgroundImage 교체(이미지 재요청·재디코딩·
     GPU 텍스처 재업로드)를 완전히 없애 구역 전환 순간의 iOS WebKit 강제 리로드를 막는다. */
  var el = document.getElementById('arenaBg');
  if (!el) return;
  var src = arenaBgSrc();
  if (!force && _arenaBgKey === src) return;
  var swapped = _arenaBgKey !== '' && _arenaBgKey !== src;
  _arenaBgKey = src;
  var imgs = el.querySelectorAll ? el.querySelectorAll('img.arena-bg-img') : null;
  if (imgs && imgs.length){
    for (var i = 0; i < imgs.length; i++){
      var on = imgs[i].getAttribute('data-bg') === src;
      if (imgs[i].classList){
        if (on){ if (!imgs[i].classList.contains('on')) imgs[i].classList.add('on'); }
        else if (imgs[i].classList.contains('on')) imgs[i].classList.remove('on');
      } else imgs[i].className = 'arena-bg-img' + (on ? ' on' : '');
    }
    if (!_arenaBgWarm && !_arenaBgWarmT && typeof setTimeout === 'function') _arenaBgWarmT = setTimeout(warmArenaBg, 1500);
  }
  if (swapped){
    var arena = document.getElementById('arena');
    if (arena && arena.classList){
      if (_arenaBgSwapT){ clearTimeout(_arenaBgSwapT); _arenaBgSwapT = 0; }
      if (!arena.classList.contains('bg-swap')) arena.classList.add('bg-swap');   /* 강제 리플로우 없이 토글 */
      _arenaBgSwapT = setTimeout(function(){ _arenaBgSwapT = 0; if (arena.classList) arena.classList.remove('bg-swap'); }, 520);
    }
  }
}
var _enemySpawnT = 0;
function renderEnemy(force){
  renderArenaBg();
  var wrap = document.getElementById('enemyWrap');
  var box = document.getElementById('enemyBox');
  var nm = document.getElementById('enemyName');
  var arena = document.getElementById('arena');
  var info, sig, isFinal = false;
  if (B.dungeon){
    var dg = DUNGEONS[B.dungeon.kind];
    info = {kind:'dungeon', name:dg.target, art:dg.art, boss:true};
    sig = 'dg|' + B.dungeon.kind + '|' + B.dungeon.tier;
    toggleCls(arena, 'dg-gem', B.dungeon.kind === 'gem');
    toggleCls(arena, 'dg-gold', B.dungeon.kind === 'gold');
  } else {
    info = stageEnemyInfo(B.stage);
    sig = B.stage + '|' + info.artId + '|' + info.kind;
    isFinal = isFinalBossStage(B.stage);
    toggleCls(arena, 'dg-gem', false);
    toggleCls(arena, 'dg-gold', false);
  }
  var cyc = cycleOf(B.stage);
  /* 제2 순환 이상: 아레나 배경 테두리에 은은한 붉은 혈월 오라 */
  toggleCls(arena, 'bloodmoon', !B.dungeon && cyc >= 2);
  var bossLike = info.kind === 'boss' || info.kind === 'mid' || info.kind === 'dungeon';
  toggleCls(wrap, 'boss', bossLike && info.kind !== 'mid');
  toggleCls(wrap, 'mid', info.kind === 'mid');
  toggleCls(wrap, 'elite', info.kind === 'elite');
  toggleCls(wrap, 'dungeon', info.kind === 'dungeon');
  toggleCls(wrap, 'final-boss', isFinal && !B.dungeon);
  if (force || B.artistSig !== sig){
    B.artistSig = sig;
    if (box){
      /* v1.0.12 — 스테이지마다 box.innerHTML 재생성 대신 #enemyImg 1개를 유지하며 .src 만 교체 (제거·재생성 0, 진단 P1-6) */
      var img = document.getElementById('enemyImg');
      if (!img || img.parentNode !== box){
        img = document.createElement('img');
        img.id = 'enemyImg';
        img.alt = '';
        img.setAttribute('draggable', 'false');
        img.setAttribute('decoding', 'async');
        box.appendChild(img);
      }
      var imgCls = 'enemy-img' + (bossLike ? ' boss-img' : '');
      if (img.className !== imgCls) img.className = imgCls;
      if (img.getAttribute('src') !== info.art) img.setAttribute('src', info.art);
    }
    if (nm){
      var nmTxt = info.name + (info.kind === 'elite' ? ' · 정예' : (info.kind === 'normal' ? '  Lv' + B.stage : ''));
      /* 제2 순환 이상: 적 이름 앞에 [순환 II] · [순환 III] … */
      if (!B.dungeon && cyc >= 2) nmTxt = '[순환 ' + romanOf(cyc) + '] ' + nmTxt;
      nm.textContent = nmTxt;
    }
    if (box && box.classList){
      if (!bossLike){
        if (_enemySpawnT){ clearTimeout(_enemySpawnT); _enemySpawnT = 0; }
        if (!box.classList.contains('spawn')) box.classList.add('spawn');   /* 강제 리플로우 없이 토글 */
        _enemySpawnT = setTimeout(function(){ _enemySpawnT = 0; if (box && box.classList) box.classList.remove('spawn'); }, 320);
      }
    }
  }
  refreshEnrageUi();
}

/* 보스 광폭화 UI — 적 슬롯 .enraged 맥동 + 「💢 광폭화」 배지 */
function refreshEnrageUi(){
  var active = !!(B && B.enraged === true && !B.dungeon && (B.kind === 'mid' || B.kind === 'boss') && B.hp > 0);
  toggleCls(document.getElementById('enemyWrap'), 'enraged', active);
  var badge = document.getElementById('enrageBadge');
  if (badge && badge.hidden !== !active) badge.hidden = !active;
}
function fxEnrage(){
  var p = enemyPos();
  if (fxEnabled()){
    fxHitWord('💢 광폭화!', p.x, p.y - 15, '#ff6b7a', 'enrage');
    if (typeof fxcElemBurst === 'function') fxcElemBurst('fire', null, 1.0, 0, true);
  } else {
    fxText('💢 광폭화!', 'enrage', p.x, p.y - 10, '#ff6b7a');
  }
}

function renderPartyArt(){
  for (var i = 0; i < ROLE_ORDER.length; i++){
    var role = ROLE_ORDER[i];
    var id = S.heroes.party[role];
    var hero = HERO_BY_ID[id];
    var art = document.getElementById('art' + cap(role));
    if (art) art.innerHTML = heroArt(hero);
    var nm = document.getElementById('name' + cap(role));
    if (nm) nm.textContent = hero ? hero.name : '-';
    var unit = document.getElementById('unit' + cap(role));
    if (unit && unit.style && hero) unit.style.setProperty('--hero-c', GRADE_COLOR[hero.grade]);
    if (unit && unit.classList && hero){
      for (var g = 0; g < 5; g++) unit.classList.remove('hg' + g);
      unit.classList.add('hg' + hero.grade);          /* 영웅 등급 이상(hg2~4): 아우라 + 시전 모션 */
    }
  }
  B.artistSig = '';
}
function cap(s){ return s.charAt(0).toUpperCase() + s.slice(1); }

/* ---- HUD ---- */
var _panelDirty = true;
function markPanelDirty(){ _panelDirty = true; }

/* ===== v12 — 실시간 카운트다운 (무료 모집 · 보석 광산 · 황금 유적) =====
   updateHud() 에서 매번 호출되지만 마지막으로 쓴 값과 다를 때만 DOM 을 건드린다.
   · 카운트다운 숫자는 1초에 한 번만 갱신 (hhmmss 값이 바뀌는 순간)
   · 00:00 도달 순간 버튼 disabled 해제 · cyan 강조 · 입장 가능 문구 · 던전 카드 ◆has-dot 전환
   · 탭/서브탭 ◆ 마크는 updateHud 의 기존 판정(partyDotReady · campTabDotReady)이 매 틱 반영 */
var _cdCache = { freeTxt:'', freeReady:null, gemTxt:'', gemReady:null, gemDis:null, gemProg:-1, goldTxt:'', goldReady:null, goldDis:null, goldProg:-1 };
var _cdSentinel = true;
function resetCountdownCache(){
  _cdCache = { freeTxt:'', freeReady:null, gemTxt:'', gemReady:null, gemDis:null, gemProg:-1, goldTxt:'', goldReady:null, goldDis:null, goldProg:-1 };
  _cdSentinel = true;
}
function _cdSetText(el, txt){
  if (el && el.textContent !== txt) el.textContent = txt;
}
/* 카운트다운 표시 — 남은 시간을 올림 초로 보여줘서 "0:00" 은 실제로 입장 가능한 순간에만 나온다 */
function cdClock(ms){
  ms = Math.max(0, ms || 0);
  return hhmmss(Math.ceil(ms / 1000) * 1000);
}
/* 던전 카드 상태 (보석 광산 'gem' / 황금 유적 'gold') — 초기 렌더와 실시간 패치가 같은 계산을 공유 */
function dungeonCardState(kind){
  var inDungeon = !!(typeof B !== 'undefined' && B && B.dungeon);
  var ready = kind === 'gem' ? gemMineReady() : dungeonReady();
  var cd = kind === 'gem' ? GEM_MINE_CD : DUNGEON_CD;
  var at = kind === 'gem' ? ((S && S.gemMineAt) || 0) : ((S && S.dungeonAt) || 0);
  var left = ready ? 0 : Math.max(0, cd - (nowMs() - at));
  return {
    ready: ready, inDungeon: inDungeon, left: left,
    txt: inDungeon ? '전투 중' : (ready ? '전투 입장' : '입장까지 ' + cdClock(left)),
    disabled: !(ready && !inDungeon),
    prog: ready ? 100 : Math.max(0, Math.min(100, Math.round((1 - left / cd) * 100)))
  };
}
function updateCountdowns(){
  if (!S) return;
  /* 1) 파티 탭 — 무료 모집 */
  var freeReady = (typeof freePullReady === 'function') ? freePullReady() : false;
  var freeTxt = freeReady ? '지금 가능' : cdClock(freePullLeft());
  if (_cdSentinel || _cdCache.freeTxt !== freeTxt){
    _cdCache.freeTxt = freeTxt;
    _cdSetText(document.getElementById('freePullTxt'), freeTxt);
  }
  if (_cdSentinel || _cdCache.freeReady !== freeReady){
    _cdCache.freeReady = freeReady;
    var fBtn = document.getElementById('freePullBtn');
    if (fBtn){
      if (fBtn.disabled !== !freeReady) fBtn.disabled = !freeReady;
      toggleCls(fBtn, 'cyan', freeReady);
      toggleCls(fBtn, 'has-gdot', freeReady);   /* v1.0.15b — 무료 모집은 금색 점 */
      toggleCls(fBtn, 'has-dot', false);
      if (fBtn.setAttribute){
        var fAria = freeReady ? '무료 모집 — 지금 가능' : '무료 모집';
        if (!fBtn.getAttribute || fBtn.getAttribute('aria-label') !== fAria) fBtn.setAttribute('aria-label', fAria);
      }
    }
  }
  if (typeof syncRecruitButtonDots === 'function') syncRecruitButtonDots();
  /* 2) 원정 → 전투·던전 — 보석 광산 / 황금 유적 */
  for (var ci = 0; ci < 2; ci++){
    var k = ci === 0 ? 'gem' : 'gold';
    var st = dungeonCardState(k);
    var tKey = k + 'Txt', rKey = k + 'Ready', dKey = k + 'Dis', pKey = k + 'Prog';
    var btn = document.getElementById(k === 'gem' ? 'dgBtnGem' : 'dgBtnGold');
    if (_cdSentinel || _cdCache[tKey] !== st.txt){
      _cdCache[tKey] = st.txt;
      _cdSetText(btn, st.txt);
    }
    if (_cdSentinel || _cdCache[rKey] !== st.ready || _cdCache[dKey] !== st.disabled){
      _cdCache[rKey] = st.ready; _cdCache[dKey] = st.disabled;
      if (btn && btn.disabled !== st.disabled) btn.disabled = st.disabled;
      toggleCls(document.getElementById(k === 'gem' ? 'dgCardGem' : 'dgCardGold'), 'has-gdot', st.ready);   /* v1.0.15b — 무료 입장 준비는 금색 점 */
      toggleCls(document.getElementById(k === 'gem' ? 'dgCardGem' : 'dgCardGold'), 'has-dot', false);
    }
    if (_cdSentinel || _cdCache[pKey] !== st.prog){
      _cdCache[pKey] = st.prog;
      var bar = document.getElementById(k === 'gem' ? 'dgProgGem' : 'dgProgGold');
      if (bar && bar.style){
        var w = st.prog + '%';
        if (bar.style.width !== w) bar.style.width = w;
      }
    }
    var cdLabel = document.getElementById(k === 'gem' ? 'dgCooldownGem' : 'dgCooldownGold');
    if (cdLabel) _cdSetText(cdLabel, st.inDungeon ? '전투 중' : st.ready ? '입장 가능' : '남은 시간 ' + cdClock(st.left));
    if (typeof syncInstantDgButton === 'function') syncInstantDgButton(k, st);   /* 🎬 광고 즉시입장 버튼 표시 동기화 */
  }
  _cdSentinel = false;
}

/* ---- 📜 공지 · 업데이트 노트 NEW 표식 ----
   PATCH_NOTE_VER 보다 사용자가 마지막으로 열어본 버전(localStorage 'cg:newsSeen')이 작으면
   ⚙️ 설정 버튼(상단 HUD · 타이틀 화면)에 룬 젬(--dot)을 띄운다. 한 번 열어보면 markPatchNoteSeen() 이 기록해 사라진다. */
var _newsSeenVer = null;
var _eventSeenVer = null;
function patchNoteSeenVersion(){
  if (_newsSeenVer === null){
    try { _newsSeenVer = localStorage.getItem(PATCH_NOTE_SEEN_KEY) || ''; } catch (e) { _newsSeenVer = ''; }
  }
  return _newsSeenVer;
}
function patchNoteUnseen(){ return patchNoteSeenVersion() !== PATCH_NOTE_VER; }
function markPatchNoteSeen(){
  _newsSeenVer = PATCH_NOTE_VER;
  writeRawStorage(PATCH_NOTE_SEEN_KEY, PATCH_NOTE_VER);
  refreshNewsBadge();
}
/* ---- v1.0.11 🎉 이벤트 탭 NEW 점 ----
   EVENT_NOTE_VER(최신 이벤트 id) 과 사용자가 마지막으로 열어본 이벤트(cg:eventSeen)가 다르면
   [공지 | 이벤트 | 패치노트] 모달의 이벤트 탭에 룬 젬(.)을 띄운다. 이벤트 탭을 한 번 열면 markEventNoteSeen() 이 기록해 사라진다. */
function eventNoteSeenVersion(){
  if (_eventSeenVer === null){
    try { _eventSeenVer = localStorage.getItem(EVENT_NOTE_SEEN_KEY) || ''; } catch (e) { _eventSeenVer = ''; }
  }
  return _eventSeenVer;
}
function eventNoteUnseen(){ return (typeof EVENT_NOTE_VER !== 'undefined') && eventNoteSeenVersion() !== EVENT_NOTE_VER; }
function markEventNoteSeen(){
  if (typeof EVENT_NOTE_VER === 'undefined') return;
  _eventSeenVer = EVENT_NOTE_VER;
  writeRawStorage(EVENT_NOTE_SEEN_KEY, EVENT_NOTE_VER);
  refreshNewsBadge();
}
/* 설정 버튼 룬 젬은 새 패치노트나 새 이벤트 중 하나라도 안 읽었으면 켜진다 */
function newsUnseen(){ return patchNoteUnseen() || eventNoteUnseen(); }
function refreshNewsBadge(){
  if (typeof document === 'undefined' || !document.getElementById) return;
  var unseen = newsUnseen();
  toggleCls(document.getElementById('settingsBtn'), 'has-news', unseen);
  toggleCls(document.getElementById('titleSettingsBtn'), 'has-news', unseen);
}

/* ⚡ v1.0.17 — 전생의 메아리(메아리 2×) 배지 동기화.
   가속 대상 구간(윤회 직후 ~ 직전 최고층 80% 미만)일 때만 아레나 상단 좌측에 노출하고,
   ON/OFF 토글 상태(localStorage cg:echo2x) · 보스/던전 대기(1배속) 상태를 반영한다.
   80%에 도달해 구간이 끝나는 순간 1회 토스트로 자동 종료를 알린다. */
var _echoWasInRange = false;
function echoSyncUi(force){
  if (!S) return false;
  var inR = (typeof echoInRange === 'function') ? echoInRange() : false;
  var pref = (typeof echoPrefOn === 'function') ? echoPrefOn() : false;
  var active = (typeof echoSpeedOn === 'function') ? echoSpeedOn() : false;
  if (_echoWasInRange && !inR && pref && typeof toast === 'function'){
    toast('전생의 메아리 종료 — 정상 속도');
  }
  _echoWasInRange = inR;
  var el = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('echoBadge') : null;
  if (!el) return inR;
  if (el.hidden === inR) el.hidden = !inR;
  toggleCls(el, 'on', pref && active);
  toggleCls(el, 'off', !pref);
  toggleCls(el, 'paused', pref && !active);
  var stateTxt = pref ? 'ON' : 'OFF';
  var stateEl = document.getElementById('echoState');
  if (stateEl && stateEl.textContent !== stateTxt) stateEl.textContent = stateTxt;
  var noteEl = document.getElementById('echoNote');
  if (noteEl){
    var noteShow = inR && pref && !active;
    if (noteEl.hidden === noteShow) noteEl.hidden = !noteShow;
    var noteTxt = (B && B.dungeon) ? '던전 1×' : '보스전 1×';
    if (noteShow && noteEl.textContent !== noteTxt) noteEl.textContent = noteTxt;
  }
  if (el.setAttribute){
    var lim = (typeof echoLimitStage === 'function') ? echoLimitStage() : 0;
    el.setAttribute('aria-pressed', pref ? 'true' : 'false');
    el.setAttribute('data-echo-active', active ? '1' : '0');
    el.setAttribute('aria-label', '전생의 메아리 2배속 ' + stateTxt + (lim > 0 ? ' · Stage ' + lim + ' 도달 시 종료' : ''));
  }
  return inR;
}

function updateHud(){
  if (!S) return;
  setText('#stageVal', String(S.stage));
  /* v1.0.15k — 상단 STAGE 배지: 자동 진행 중 "STAGE {n} ▾" · 안전 파밍 중 "🛡️ STAGE {n} ▾" · 고정 파밍 중 "📍 STAGE {n} ▾"
     (새 버튼 없이 기존 배지 텍스트만 개선 — 파밍/hold 상태는 S.hold, 방식은 S.farmMode) */
  var stageLblTxt = (S.hold ? (S.farmMode === 'fixed' ? '📍' : '🛡️') + ' ' : '') + 'STAGE';
  setText('#stageLbl', stageLblTxt);
  var chipEl = document.getElementById('stageChip');
  if (chipEl && chipEl.setAttribute){
    var chipAria = (S.hold ? (S.farmMode === 'fixed' ? '📍 고정 파밍 중' : '🛡️ 안전 파밍 중') : '자동 진행 중') + ' — Stage ' + S.stage + ' · 탭하면 파밍 방식 전환';
    if (chipEl.getAttribute('aria-label') !== chipAria) chipEl.setAttribute('aria-label', chipAria);
  }
  var cyc = cycleOf(S.stage);
  /* 제2 순환 이상: 상단 헤더에 제2 순환 뱃지 */
  setHidden('#cycleBadge', cyc < 2);
  if (cyc >= 2) setText('#cycleBadge', '제' + cyc + ' 순환');
  var finalStage = !B.dungeon && isFinalBossStage(S.stage);
  setHidden('#stageBossTag', !isBossStage(S.stage) || finalStage);
  setText('#goldVal', fmt(S.gold));
  setText('#gemVal', fmtExact(S.gems));
  setText('#soulVal', fmtExact(soulTotal()));
  setText('#ticketVal', fmtExact(S.tickets));
  /* 상단 HUD 구역 헤더 — 제N 구역 · 지역명 (던전 전투 중에는 원정 표기) */
  if (B.dungeon){
    var zdg = DUNGEONS[B.dungeon.kind];
    setText('#zoneNo', '원정');
    setText('#zoneName', zdg.name + ' Tier ' + B.dungeon.tier);
  } else {
    var zband = bandOf(S.stage);
    setText('#zoneNo', '제' + (zband + 1) + ' 구역');
    setText('#zoneName', REGIONS[zband]);
  }

  /* 교전 중 배너 — 아레나 안쪽 상단(#stageLoopBanner) 고정 오버레이. 뜨고 사라져도 화면 높이가 변하지 않는다
     보스 교전 중에는 '보스 포기'(data-act=bossAbandon) 로 활성화된다. */
  var st = bossButtonState();
  var btn = document.getElementById('bossBtn');
  if (btn){
    btn.hidden = (st.mode === 'hidden' || st.mode === 'dungeon');
    if (btn.textContent !== st.label) btn.textContent = st.label;
    toggleCls(btn, 'retry', st.mode === 'retry' || st.mode === 'advance');
    toggleCls(btn, 'busy', false);
    toggleCls(btn, 'abandon', st.mode === 'fighting');
    var bAct = st.mode === 'fighting' ? 'bossAbandon' : 'bossChallenge';
    if (btn.getAttribute && btn.getAttribute('data-act') !== bAct) btn.setAttribute('data-act', bAct);
    var bAria = st.mode === 'fighting' ? '보스전 포기하고 일반 사냥으로 복귀' : st.label;
    if (btn.setAttribute && (!btn.getAttribute || btn.getAttribute('aria-label') !== bAria)) btn.setAttribute('aria-label', bAria);
    setHidden('#stageLoopBanner', btn.hidden);
  }
  /* ⚡ 전생의 메아리 배지 — 가속 구간일 때만 아레나 상단 좌측 노출 */
  if (typeof echoSyncUi === 'function') echoSyncUi();
  /* 📅 출석 버튼 — 오늘 아직 안 받았으면 붉은 알림 점(.dot) */
  var attBtn = document.getElementById('attendanceBtn');
  if (attBtn){
    var attPend = (typeof attendancePendingToday === 'function') ? attendancePendingToday() : false;
    toggleCls(attBtn, 'pending', attPend);
    var attAria = attPend ? '7일 출석체크 — 오늘 보상 받기' : '7일 출석체크';
    if (attBtn.setAttribute && (!attBtn.getAttribute || attBtn.getAttribute('aria-label') !== attAria)) attBtn.setAttribute('aria-label', attAria);
  }
  /* 📜 공지 · 업데이트 노트 — 새 버전을 아직 안 열어봤으면 ⚙️ 설정 버튼에 룬 젬(.dot) */
  if (typeof refreshNewsBadge === 'function') refreshNewsBadge();

  /* 아레나 정보 */
  var info;
  if (B.dungeon){
    var dg = DUNGEONS[B.dungeon.kind];
    info = dg.name + ' Tier ' + B.dungeon.tier + ' · ' + dg.target;
  } else {
    var region = REGIONS[bandOf(S.stage)];
    var kindTag = isChapterBoss(S.stage) ? ' · 챕터 대보스' : (isMidBoss(S.stage) ? ' · 중간보스' : (isEliteStage(S.stage) ? ' · 정예 구역' : ' · 다음 보스 ' + nextBossStage(S.stage)));
    info = region + kindTag;
  }
  /* 60의 배수 최종 보스: 일반 보스 태그 대신 붉은 오라 배지 */
  var finalNow = !B.dungeon && isFinalBossStage(S.stage);
  setHidden('#arenaInfo', finalNow);
  var fb = document.getElementById('finalBossBadge');
  if (fb){
    fb.hidden = !finalNow;
    if (finalNow){
      var fbTxt = '🔥 제' + cyc + '순환 최종 보스 · 심연의 마왕';
      if (fb.textContent !== fbTxt) fb.textContent = fbTxt;
    }
  }
  if (!finalNow) setText('#arenaInfo', info);
  renderArenaBg();
  /* ⚡ v1.0.7 던전 자동 지휘 강타 배지 (기존 tap-hint 자리 재사용) */
  var th = document.getElementById('tapHint');
  if (th){
    var thTxt = B.dungeon ? '⚡ 자동 지휘 강타 · 초당 4.5타' : '화면을 탭하면 지휘 강타';
    if (th.textContent !== thTxt) th.textContent = thTxt;
    toggleCls(th, 'auto', !!B.dungeon);
  }
  var timerEl = document.getElementById('bossTimer');
  toggleCls(timerEl, 'dg', !!B.dungeon);
  setHidden('#bossTimer', !(B.boss && B.hp > 0 && B.wipeT <= 0));
  if (B.boss && B.hp > 0) setText('#bossTimerTxt', Math.max(0, B.bossTimer).toFixed(1) + 's');
  refreshEnrageUi();

  /* 적 HP */
  var ep = B.maxHp > 0 ? (B.hp / B.maxHp) * 100 : 0;
  setWidth('#enemyHpFill', ep);
  setText('#enemyHpText', fmt(Math.max(0, B.hp)) + ' / ' + fmt(B.maxHp));

  /* 아군 HP · 고유 스킬 쿨타임 바 */
  for (var i = 0; i < B.units.length; i++){
    var u = B.units[i];
    var p = u.maxHp > 0 ? (u.hp / u.maxHp) * 100 : 0;
    setWidth('#hp-' + u.role, p);
    var el = document.getElementById('unit' + cap(u.role));
    toggleCls(el, 'dead', !u.alive);
    var hero = HERO_BY_ID[u.id];
    var sk = hero && hero.skill;
    if (sk){
      /* 성급 진화(Lv.1~4)로 줄어든 실제 쿨타임 기준으로 게이지 계산 */
      var skCd = (typeof skillCdOf === 'function') ? skillCdOf(u.id, sk) : sk.cd;
      var prog = clamp(1 - (u.skAt || 0) / skCd, 0, 1) * 100;
      setWidth('#sk-' + u.role, prog);
      toggleCls(document.getElementById('skb-' + u.role), 'ready', prog >= 85);
      toggleCls(document.getElementById('skb-' + u.role), 'casting', (u.skAt || 0) > skCd - 0.4 && (u.skAt || 0) <= skCd);
    }
  }

  /* 재정비 표시 */
  var wp = document.getElementById('wipeNote');
  if (wp){
    wp.hidden = B.wipeT <= 0;
    if (B.wipeT > 0) wp.textContent = '재정비 ' + Math.ceil(B.wipeT) + '초';
  }

  /* 궁극기 칩 */
  for (var j = 0; j < ULTS.length; j++){
    var ult = ULTS[j];
    var chip = document.getElementById('ult-' + ult.id);
    var cooling = B.cd[ult.id] > 0;
    toggleCls(chip, 'cooling', cooling);
    toggleCls(chip, 'ready', !cooling);
    setText('#cd_' + ult.id, cooling ? Math.ceil(B.cd[ult.id]) : '');
  }
  setText('#autoMiniTxt', S.autoSkill ? 'ON' : 'OFF');
  toggleCls(document.getElementById('autoMini'), 'on', S.autoSkill);
  /* ✅ v4탭 알림 룬 젬(.dot) — v1.0.15b 2색: 빨간 점(.has-dot)=할 일 · 금색 점(.has-gdot)=쿨타임 준비 완료. 같은 탭에 둘 다면 빨간 점 우선 */
  var campRed = (typeof campTabDotReady === 'function') ? campTabDotReady() : false;
  var campGold = (typeof campTabGoldDotReady === 'function') ? campTabGoldDotReady() : false;
  var recRed = (typeof recruitDotReady === 'function') ? !!recruitDotReady() : false;
  var recGold = (typeof recruitGoldDotReady === 'function') ? !!recruitGoldDotReady() : false;
  /* v1.0.15g — 2색 알림 점 룰 통일 + 동시 표시: 빨간 점(.has-dot)=지금 할 수 있는 행동 · 금색 점(.has-gdot)=쿨타임 완료.
     한 탭에 두 조건이 모두 맞으면 덮어쓰지 않고 두 점을 나란히 표시한다 (CSS: .dot + .dot.gdot). */
  toggleCls(document.getElementById('tabCamp'), 'has-dot', !!campRed);
  toggleCls(document.getElementById('tabCamp'), 'has-gdot', !!campGold);
  toggleCls(document.getElementById('tabParty'), 'has-dot', (typeof partyDotReady === 'function') ? !!partyDotReady() : false);
  toggleCls(document.getElementById('tabParty'), 'has-gdot', (typeof partyHeroUpDotReady === 'function') ? !!partyHeroUpDotReady() : false);   /* v1.0.15k — 레벨업(골드)은 옐로우닷, 초월 빨간 점과 동시 표시 */
  toggleCls(document.getElementById('tabRecruit'), 'has-dot', recRed);
  toggleCls(document.getElementById('tabRecruit'), 'has-gdot', recGold);
  if (typeof syncRecruitButtonDots === 'function') syncRecruitButtonDots();
  toggleCls(document.getElementById('tabUpgrade'), 'has-dot', false);
  toggleCls(document.getElementById('tabUpgrade'), 'has-gdot', (typeof upgradeDotReady === 'function') ? !!upgradeDotReady() : false);   /* v1.0.15k — 강화(골드)는 옐로우닷 */
  if (typeof syncUpgradeCardDots === 'function') syncUpgradeCardDots();
  /* 파티 서브탭 — [출전] = 출전 3인 승급 가능(빨간 점) + 레벨업 가능(옐로우닷) / [보유 영웅] = 승급·영혼 교환 가능 */
  toggleCls(document.getElementById('partySubTabDeploy'), 'has-dot', (typeof deploySubDotReady === 'function') ? !!deploySubDotReady() : false);
  toggleCls(document.getElementById('partySubTabDeploy'), 'has-gdot', (typeof partyHeroUpDotReady === 'function') ? !!partyHeroUpDotReady() : false);
  toggleCls(document.getElementById('partySubTabRoster'), 'has-dot', (typeof rosterSubDotReady === 'function') ? !!rosterSubDotReady() : false);
  /* 강화 서브탭 — v1.0.15k 골드 강화(스킬·유물)는 옐로우닷 (표시 N 과 같은 기준) */
  toggleCls(document.getElementById('upgSubTabSkill'), 'has-dot', false);
  toggleCls(document.getElementById('upgSubTabSkill'), 'has-gdot', (typeof skillSubDotReady === 'function') ? !!skillSubDotReady() : false);
  toggleCls(document.getElementById('upgSubTabRelic'), 'has-dot', false);
  toggleCls(document.getElementById('upgSubTabRelic'), 'has-gdot', (typeof relicSubDotReady === 'function') ? !!relicSubDotReady() : false);
  /* ⚔ 원정 → 전투 · 던전 서브탭 + 각 던전 카드(보석 광산 / 황금 유적): 금색=무료 입장 준비 / 빨간=즉시입장 광고 남음 */
  var campSubRed = (typeof dungeonAdDotReady === 'function') ? dungeonAdDotReady() : false;
  var campSubGold = (typeof dungeonReady === 'function' && dungeonReady()) || (typeof gemMineReady === 'function' && gemMineReady());
  toggleCls(document.getElementById('campSubTabMain'), 'has-dot', !!campSubRed);
  toggleCls(document.getElementById('campSubTabMain'), 'has-gdot', !!campSubGold);   /* v1.0.15g — 두 조건 동시 표시 */
  var gemCard = document.getElementById('dgCardGem');
  if (gemCard){ toggleCls(gemCard, 'has-gdot', (typeof gemMineReady === 'function') && gemMineReady()); toggleCls(gemCard, 'has-dot', false); }
  var goldCard = document.getElementById('dgCardGold');
  if (goldCard){ toggleCls(goldCard, 'has-gdot', (typeof dungeonReady === 'function') && dungeonReady()); toggleCls(goldCard, 'has-dot', false); }
  /* 던전 카드 안 즉시입장 광고 버튼 — 남은 횟수 있고 버튼이 보일 때 빨간 점 */
  /* v1.0.15c — 던전 즉시입장 광고 횟수 분리: 보석 광산(dungeon_gem)·황금 유적(dungeon_gold) 각각 남은 횟수로 개별 빨간 점 */
  var adDgGem = 0, adDgGold = 0;
  try {
    if (typeof caAdsRewardedEnabled === 'function' && caAdsRewardedEnabled() && typeof caAdsRemaining === 'function'){
      adDgGem = caAdsRemaining('dungeon_gem'); adDgGold = caAdsRemaining('dungeon_gold');
    }
  } catch (e) { adDgGem = 0; adDgGold = 0; }
  toggleCls(document.getElementById('instantDgBtn-gem'), 'has-dot', adDgGem > 0);
  toggleCls(document.getElementById('instantDgBtn-gold'), 'has-dot', adDgGold > 0);
  /* 달의 눈 원정 → 윤회 서브탭 — 원정 특성에 쓸 훈장(SP) > 0 */
  toggleCls(document.getElementById('campSubTabUnlock'), 'has-dot', (typeof talentDotReady === 'function') ? !!talentDotReady() : false);
  toggleCls(document.getElementById('campSubTabUnlock'), 'has-gdot', false);
  /* 🔄 아레나 원클릭 윤회 버튼 — Stage 30+ 이고 전멸·보스 실패로 막혔을 때만 노출 */
  var arBtn = document.getElementById('arenaRebirthBtn');
  if (arBtn){
    var arShow = (typeof arenaRebirthReady === 'function') ? !!arenaRebirthReady() : false;
    if (arBtn.hidden !== !arShow) arBtn.hidden = !arShow;
    /* 🏆 v1.0.17 후보 — 윤회 가능 상태가 되면 .pulse-glow 강조 (준비 상태 동안 반복 · 준비 해제 시 즉시 제거) */
    if (arShow && typeof triggerRebirthPulse === 'function') triggerRebirthPulse();
    else if (!arShow && typeof toggleCls === 'function') toggleCls(arBtn, 'pulse-glow', false);
  }
  /* 📅 상단 출석 버튼(.pending)은 바로 위 출석 블록에서 attendancePendingToday() 로 갱신된다 */

  /* 📊 접이식 PIP 딜미터기 — 펼쳐져 볼 때만 렌더 (접힌 기본 상태에서는 11Hz 로 헛일하지 않는다).
     펼침(setDpsPipOpen)은 열 때 renderDpsPip 을 직접 호출한다. */
  if (typeof dpsPipOpen === 'function' ? dpsPipOpen() : true) renderDpsPip();

  /* 원정 → 전투·던전 탭의 '보스 원정' 카드 버튼도 같은 상태로 갱신 (패널을 다시 그리지 않아도 반영) */
  var campBoss = document.getElementById('campBossBtn');
  if (campBoss){
    var cLabel = st.mode === 'fighting' ? '보스 포기' : (st.mode === 'dungeon' ? '던전 전투 중…' : (st.mode === 'retry' ? '보스 재도전' : (st.mode === 'advance' ? (S.stage + 1) + ' 스테이지 도전' : '자동 진행 중')));
    if (campBoss.textContent !== cLabel) campBoss.textContent = cLabel;
    toggleCls(campBoss, 'boss-abandon', st.mode === 'fighting');
    var cAct = st.mode === 'fighting' ? 'bossAbandon' : 'bossChallenge';
    if (campBoss.getAttribute && campBoss.getAttribute('data-act') !== cAct) campBoss.setAttribute('data-act', cAct);
    var cDis = (st.mode === 'hidden' || st.mode === 'dungeon');
    if (campBoss.disabled !== cDis) campBoss.disabled = cDis;
  }


  /* BGM 토글 버튼 상태 (⚙️ 설정 모달 안) */
  if (typeof bgmSyncBtn === 'function') bgmSyncBtn();
  else {
    var bgmBtn = document.getElementById('bgmBtn');
    if (bgmBtn){
      var bgmOn = S.bgm !== false;
      toggleCls(bgmBtn, 'on', bgmOn);
      toggleCls(bgmBtn, 'off', !bgmOn);
      bgmBtn.setAttribute('aria-label', bgmOn ? '배경음악 끄기' : '배경음악 켜기');
    }
  }

  if (_panelDirty){ _panelDirty = false; renderPanel(); }
  /* v12 — 현재 보이는 모든 카운트다운(무료 모집 · 보석 광산 · 황금 유적) 실시간 갱신.
     내부 dirty-check 로 텍스트는 1초에 한 번, 상태 전환(00:00 → 입장 가능) 시에만 버튼/◆ 마크를 바꿔준다. */
  if (typeof updateCountdowns === 'function') updateCountdowns();
  _affordT -= 0.08;
  if (_affordT <= 0){ _affordT = 0.4; refreshAffordability(); }
}

var _affordT = 0.4;

/* ---- 값이 바뀌어도 innerHTML을 다시 그리지 않고 구매 버튼만 갱신 ---- */
function refreshAffordability(){
  var nodes = affordNodes();
  if (!nodes || !nodes.length) return;
  for (var i = 0; i < nodes.length; i++){
    var el = nodes[i];
    if (el.getAttribute('data-locked')) continue;   /* MAX · 잠금 버튼은 잠금 상태를 유지 */
    if (el.id === 'ticketPull10Btn'){
      /* 모집권 10회 버튼은 모집권+부족분 보석 혼합 결제 가능 여부로 판정 (data-cost=10 단독 비교 금지) */
      var pl10 = (typeof highPull10Plan === 'function') ? highPull10Plan() : null;
      var can10 = !!(pl10 && pl10.mode !== 'gem' && pl10.can);
      if (el.disabled !== !can10) el.disabled = !can10;
      continue;
    }
    var raw = el.getAttribute('data-cost');
    /* parseInt 로는 1e21 이상(지수 표기 '8.15e+21') 비용이 8 로 읽혀 버려 — 보유 골드가 있다고 버튼이 활성화되던 버그(2026-12-22 IMG_7940). Number() 로 정확히 읽는다. */
    var c = (raw === null || raw === '') ? NaN : Number(raw);
    if (!isFinite(c)) continue;
    var kind = el.getAttribute('data-cost-kind') || 'gold';
    var have = kind === 'gem' ? S.gems : (kind === 'medal' ? S.medals : (kind === 'ticket' ? S.tickets : (kind === 'free' ? 1 : S.gold)));
    var can = have >= c;
    if (el.disabled !== !can) el.disabled = !can;
  }
}

/* ---- 메인 루프 ---- */
/* v1.0.12 — rAF 체인은 항상 1개만 유지한다.
   기존 stopLoop 은 _running=false 만 해서 예약된 rAF 가 남고, 백그라운드 복귀(startLoop)마다 체인이 하나씩 늘어
   복귀 N회 후 60×N fps 로 돌았다(진단 P2-8 · 실측 120/s). _rafId 취소 + _loopSeq 토큰으로 옛 체인을 버린다. */
var _lastTs = 0, _acc = 0, _hudAcc = 0, _running = false, _rafId = 0, _loopSeq = 0;
function _armLoop(){
  if (!_running || typeof requestAnimationFrame !== 'function') return;
  var seq = _loopSeq;
  _rafId = requestAnimationFrame(function(ts){
    if (!_running || seq !== _loopSeq) return;   /* 무효화된 옛 체인 — 새 체인만 유지 */
    _rafId = 0;
    loop(ts);
  });
}
function loop(ts){
  if (!_running) return;
  if (!_lastTs) _lastTs = ts;
  var dt = (ts - _lastTs) / 1000;
  _lastTs = ts;
  if (!isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(0.3, dt);
  /* 타이틀 화면 · 프롤로그 인트로 · 새 챕터 스토리 팝업 · 윤회 진입 카드가 열려 있으면 전투를 멈추고 닫은 뒤 재개한다 */
  if ((typeof titleOpen === 'function' && titleOpen()) || (typeof introOpen === 'function' && introOpen()) || _modalKind === 'intro' || (typeof chapterOpen === 'function' && chapterOpen()) || (typeof cycleOpen === 'function' && cycleOpen())){
    _acc = 0;
    _hudAcc += dt;
    if (_hudAcc >= 0.09){ _hudAcc = 0; updateHud(); }
    _armLoop();
    return;
  }
  _acc += dt;
  var guard = 0;
  while (_acc >= 0.1 && guard < 24){
    stepBattle(0.1);
    _acc -= 0.1;
    guard++;
  }
  if (guard >= 24) _acc = 0;
  _hudAcc += dt;
  if (_hudAcc >= 0.09){ _hudAcc = 0; updateHud(); }
  _armLoop();
}
function startLoop(){
  if (_running) return;
  _running = true;
  _loopSeq++;
  if (_rafId && typeof cancelAnimationFrame === 'function'){ try { cancelAnimationFrame(_rafId); } catch (e) {} }
  _rafId = 0;
  _lastTs = 0; _acc = 0; _hudAcc = 0;
  _armLoop();
}
function stopLoop(){
  _running = false;
  _loopSeq++;
  if (_rafId && typeof cancelAnimationFrame === 'function'){ try { cancelAnimationFrame(_rafId); } catch (e) {} }
  _rafId = 0;
}

/* ═══════════ 🏆 v1.0.17 후보 — 첫 1분 동선 가이드 · 윤회 준비 펄스 (@제미나이 #292 매핑) ═══════════
   · 첫 1분 동선: localStorage 'cg:guided' 가 없으면 [모집] 탭(#tabRecruit)에 .pulse 강조.
     원안의 #quest-btn(첫 강화·모집) 은 이 게임의 4탭 구조에 없는 ID 라, 실제 DOM ID 인 #tabRecruit(모집 — 첫 용병 뽑기)로 매핑했다.
   · 해당 버튼을 누르면 'cg:guided' = '1' 저장 + 강조 해제 (아래 capture 클릭 리스너).
   · 윤회 준비 펄스: 아레나 원클릭 윤회 버튼(#arenaRebirthBtn · 원안 #rebirth-btn 대응)이 윤회 가능 상태로 나타나면 .pulse-glow 강조.
     triggerRebirthPulse() 는 1.5초 강조를 반복 호출하며, updateHud() 가 준비 상태인 동안 계속 강조를 유지한다. */
var GUIDE_KEY = 'cg:guided';
function guideDone(){
  try { return localStorage.getItem(GUIDE_KEY) === '1'; } catch (e) { return false; }
}
function markGuideDone(){
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch (e) {}
  var b = document.getElementById('tabRecruit');
  if (b) toggleCls(b, 'pulse', false);
}
function initGuide(){
  var b = document.getElementById('tabRecruit');
  if (!b) return false;
  if (guideDone()){ toggleCls(b, 'pulse', false); return false; }
  toggleCls(b, 'pulse', true);
  return true;
}
function triggerRebirthPulse(){
  var e = document.getElementById('arenaRebirthBtn');
  if (!e || e.hidden) return false;
  if (e.classList && e.classList.contains('pulse-glow')) return true;
  toggleCls(e, 'pulse-glow', true);
  setTimeout(function(){ toggleCls(e, 'pulse-glow', false); }, 1500);
  return true;
}
if (typeof document !== 'undefined'){
  /* 첫 1분 강조 대상([모집] 탭)을 누르면 안내 완료로 기록하고 강조 해제 */
  document.addEventListener('click', function(e){
    if (guideDone()) return;
    var t = e && e.target;
    var hit = null;
    try { hit = (t && typeof t.closest === 'function') ? t.closest('#tabRecruit') : null; } catch (err) { hit = null; }
    if (hit) markGuideDone();
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ initGuide(); });
  else { try { initGuide(); } catch (e) {} }
}
