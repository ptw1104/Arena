/* ===== 50-panels : 하단 4탭 화면 (파티 · 모집 · 강화 · 원정) ===== */
var activeTab = 'party';
var _pendingOffline = null;

/* 하단 4탭 서브탭 상태 — 화면 상태이므로 저장하지 않고 메모리에만 둔다 */
var partySubTab = 'deploy';     /* 'deploy' 출전 | 'roster' 보유 영웅 */
var upgradeSubTab = 'skill';    /* 'skill' 스킬 | 'relic' 유물 */

/* 파티 탭 필터 — 화면 상태이므로 저장하지 않고 메모리에만 둔다 */
var partyRoleFilter = 'all';   /* 'all' | 'tank' | 'dealer' | 'healer' */
var partyOwnedOnly = true;     /* 보유한 용병만 보기 */

function ultIcon(id){
  if (id === 'shield') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l8 3v6.2c0 4.8-3.2 8.2-8 9.8-4.8-1.6-8-5-8-9.8V5.5Z" fill="#173a5c" stroke="#6fb7ff" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 7v9M8.5 10.5h7" stroke="#bfe1ff" stroke-width="2" stroke-linecap="round"/></svg>';
  if (id === 'meteor') return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="16" cy="15" r="5.4" fill="#ff7a45"/><circle cx="14.6" cy="13.6" r="2" fill="#ffd76a"/><path d="M11 10L3 3.5M9.5 13L2.6 9.6M13.6 9L8.6 2.4" stroke="#ffb066" stroke-width="2" stroke-linecap="round"/></svg>';
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#123a22" stroke="#6fe08e" stroke-width="1.8"/><path d="M12 6.6v10.8M6.6 12h10.8" stroke="#b8ffcb" stroke-width="2.6" stroke-linecap="round"/></svg>';
}

var MAIN_TABS = ['party', 'recruit', 'upgrade', 'camp'];
var MAIN_VIEWS = ['party', 'recruit', 'upgrade', 'camp'];
function renderTabs(){
  var tabs = document.querySelectorAll('.tab');
  for (var i = 0; i < tabs.length; i++){
    var t = tabs[i];
    var name = t.getAttribute('data-tab');
    if (name === activeTab) t.classList.add('on'); else t.classList.remove('on');
  }
  for (var j = 0; j < MAIN_VIEWS.length; j++){
    var v = document.getElementById('v-' + MAIN_VIEWS[j]);
    if (v) { if (MAIN_VIEWS[j] === activeTab) v.classList.add('on'); else v.classList.remove('on'); }
  }
}

function switchTab(name){
  /* 예전 탭 이름(skills·relics)은 강화 탭의 서브탭으로 이어진다 */
  if (name === 'skills'){ name = 'upgrade'; upgradeSubTab = 'skill'; }
  else if (name === 'relics'){ name = 'upgrade'; upgradeSubTab = 'relic'; }
  if (MAIN_TABS.indexOf(name) < 0) return;
  activeTab = name;
  var pnl = document.getElementById('panel');
  if (pnl && typeof pnl.scrollTop === 'number') pnl.scrollTop = 0;
  renderTabs();
  renderPanel();
}

function renderPanel(){
  if (!S) return;
  if (activeTab === 'party') renderParty();
  else if (activeTab === 'recruit') renderRecruit();
  else if (activeTab === 'upgrade') renderUpgrade();
  else renderCamp();
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
  if (typeof _panelDirty !== 'undefined') _panelDirty = false;
}

/* ---- 서브탭 전환 ---- */
function setPartySubTab(sub){
  if (sub !== 'deploy' && sub !== 'roster') return false;
  partySubTab = sub;
  applyPartySubTabs();
  return true;
}
function applyPartySubTabs(){
  var dep = document.getElementById('partySubDeploy');
  var ros = document.getElementById('partySubRoster');
  var bDep = document.getElementById('partySubTabDeploy');
  var bRos = document.getElementById('partySubTabRoster');
  var onDep = partySubTab !== 'roster';
  if (dep) dep.hidden = !onDep;
  if (ros) ros.hidden = onDep;
  toggleCls(bDep, 'on', onDep); toggleCls(bRos, 'on', !onDep);
  if (bDep && bDep.setAttribute) bDep.setAttribute('aria-selected', onDep ? 'true' : 'false');
  if (bRos && bRos.setAttribute) bRos.setAttribute('aria-selected', onDep ? 'false' : 'true');
}
function setUpgradeSubTab(sub){
  if (sub !== 'skill' && sub !== 'relic') return false;
  upgradeSubTab = sub;
  applyUpgradeSubTabs();
  return true;
}
function applyUpgradeSubTabs(){
  var sk = document.getElementById('v-skills');
  var rl = document.getElementById('v-relics');
  var bSk = document.getElementById('upgSubTabSkill');
  var bRl = document.getElementById('upgSubTabRelic');
  var onSk = upgradeSubTab !== 'relic';
  if (sk) sk.hidden = !onSk;
  if (rl) rl.hidden = onSk;
  toggleCls(bSk, 'on', onSk); toggleCls(bRl, 'on', !onSk);
  if (bSk && bSk.setAttribute) bSk.setAttribute('aria-selected', onSk ? 'true' : 'false');
  if (bRl && bRl.setAttribute) bRl.setAttribute('aria-selected', onSk ? 'false' : 'true');
}
/* 강화 탭 상단 서브탭 바 [스킬 ◆ | 유물 ◆] */
function upgradeSubBarHtml(){
  /* v1.0.15k — 골드 강화(스킬·유물)는 🟡 옐로우닷 (두 색 동시 표시용 .dot.gdot 스팬 포함) */
  var skGold = (typeof skillSubDotReady === 'function') ? skillSubDotReady() : false;
  var rlGold = (typeof relicSubDotReady === 'function') ? relicSubDotReady() : false;
  var onSk = upgradeSubTab !== 'relic';
  var h = '<div class="camp-subtabs subtabs-2 subtab-main" role="tablist" aria-label="강화 서브탭">';
  h += '<button id="upgSubTabSkill" class="camp-subtab' + (onSk ? ' on' : '') + (skGold ? ' has-gdot' : '') + '" type="button" role="tab" aria-selected="' + (onSk ? 'true' : 'false') + '" data-act="upgradeSubTab" data-sub="skill"><span class="dot" aria-hidden="true"></span><span class="dot gdot" aria-hidden="true"></span><svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-skill"/></svg>스킬</button>';
  h += '<button id="upgSubTabRelic" class="camp-subtab' + (!onSk ? ' on' : '') + (rlGold ? ' has-gdot' : '') + '" type="button" role="tab" aria-selected="' + (!onSk ? 'true' : 'false') + '" data-act="upgradeSubTab" data-sub="relic"><span class="dot" aria-hidden="true"></span><span class="dot gdot" aria-hidden="true"></span><svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-relic"/></svg>유물</button>';
  h += '</div>';
  return h;
}
function renderUpgrade(){
  var bar = document.getElementById('upgradeSubBar');
  if (bar) bar.innerHTML = upgradeSubBarHtml();
  renderSkills();
  renderRelics();
  applyUpgradeSubTabs();
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
}
/* 파티 탭 상단 서브탭 바 [출전 ◆ | 보유 영웅 ◆] */
function partySubBarHtml(){
  /* v1.0.15k — [출전] = 초월 빨간 점(그대로) + 골드 레벨업 🟡 옐로우닷(2색 동시 표시) */
  var depDot = (typeof deploySubDotReady === 'function') ? deploySubDotReady() : false;
  var depGold = (typeof partyHeroUpDotReady === 'function') ? partyHeroUpDotReady() : false;
  var rosDot = (typeof rosterSubDotReady === 'function') ? rosterSubDotReady() : false;
  var onDep = partySubTab !== 'roster';
  var h = '<div class="camp-subtabs subtabs-2 subtab-main" role="tablist" aria-label="파티 서브탭">';
  h += '<button id="partySubTabDeploy" class="camp-subtab' + (onDep ? ' on' : '') + (depDot ? ' has-dot' : '') + (depGold ? ' has-gdot' : '') + '" type="button" role="tab" aria-selected="' + (onDep ? 'true' : 'false') + '" data-act="partySubTab" data-sub="deploy"><span class="dot" aria-hidden="true"></span><span class="dot gdot" aria-hidden="true"></span><svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-sword"/></svg>출전</button>';
  h += '<button id="partySubTabRoster" class="camp-subtab' + (!onDep ? ' on' : '') + (rosDot ? ' has-dot' : '') + '" type="button" role="tab" aria-selected="' + (!onDep ? 'true' : 'false') + '" data-act="partySubTab" data-sub="roster"><span class="dot" aria-hidden="true"></span><span class="dot gdot" aria-hidden="true"></span><svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-party"/></svg>보유 영웅</button>';
  h += '</div>';
  return h;
}

/* ---------- 1. 파티 ---------- */
function starBtnInfo(o){
  var starMax = o.star >= STAR_MAX;
  var tLock = !starMax && o.star === 5 && !canTranscend();
  var need = starMax ? 0 : STAR_NEED[o.star];
  return {starMax:starMax, tLock:tLock, need:need};
}

/* 출전 슬롯의 Lv · MAX 뱃지 · 성급 표기 — 초기 렌더와 경량 패치가 같은 문자열을 쓴다.
   초월/승급 버튼은 출전 카드에서 제거하고(카드 클릭 → 상세 모달) 현재 성급 상태만 별·배지로 표시한다. */
function partySlotMetaHtml(id){
  /* v1.0.15k — 레벨은 역할 슬롯 공유(heroLv), 성급은 영웅 고유(heroStar) */
  var lv = heroLv(id), star = heroStar(id);
  return 'Lv <b>' + lv + '</b>' + (lv >= LV_MAX ? ' <span class="maxbadge">MAX</span>' : '') + ' ' + starHtml(star)
    + (star >= STAR_MAX ? ' <span class="maxbadge starmax">★10 MAX</span>' : '');
}
function partySlotHtml(role){
  var id = S.heroes.party[role];
  var hero = HERO_BY_ID[id];
  var o = S.heroes.owned[id];
  if (!hero || !o) return '';
  var maxed = heroLv(id) >= LV_MAX;
  var c1 = maxed ? 0 : lvCost(id);
  var c10 = maxed ? 0 : lvCostTotal(id, 10);
  var c50 = maxed ? 0 : lvCostTotal(id, 50);
  var upReady = canStarUp(id);
  var h = '<div class="pslot ' + GRADE_CLS[hero.grade] + (o.star > 5 ? ' trans' : '') + (upReady ? ' can-up' : '') + '" data-slot-role="' + role + '" data-slot-id="' + id + '">';
  h += '<button class="ps-info" type="button" data-act="openHero" data-id="' + id + '" aria-label="' + hero.name + ' 상세 모달">'
    + heroThumb(hero, 'ps-art', false)   /* 화면 최상단 3인 — 즉시 표시, 비동기 디코딩만 */
    + '<span class="ps-txt">'
    + '<span class="ps-line1"><span class="ps-role">' + ROLE[role].name + '</span><span class="ps-name">' + hero.name + '</span>'
    + (o.star > 5 ? '<span class="trans-tag">초월</span>' : '') + '' + '</span>'
    + '<span class="ps-meta" id="psMeta-' + id + '">' + partySlotMetaHtml(id) + '</span>'
    + '</span>'
    + '</button>';
  /* 이 영웅 1명의 개별 스펙 (공격력 · 체력 · 속성) — ⚡ v10: 카드 하단 별도 행 → 이름 오른쪽 빈 공간(1행 우측)으로 이동 */
  var tg = TAGS[hero.tag] || {name:hero.tag, color:'#9aa7bd'};
  h += '<div class="ps-stats" aria-label="' + hero.name + ' 개별 스펙">'
    + '<span class="ps-stat atk" title="개별 공격력"><i>공격력</i><b id="psAtk-' + id + '">' + fmt(heroAtkFinal(id)) + '</b></span>'
    + '<span class="ps-stat hp" title="개별 체력"><i>체력</i><b id="psHp-' + id + '">' + fmt(heroHpFinal(id)) + '</b></span>'
    + '<span class="ps-stat tag" style="--tc:' + tg.color + '">' + tg.name + '</span>'
    + '</div>';
  h += '<div class="ps-acts">';
  h += '<button id="psB1-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="1" data-cost="' + c1 + '"' + (maxed ? ' data-locked="1" disabled' : '') + '>+1<small>' + (maxed ? 'MAX' : fmtGold(c1)) + '</small></button>';
  h += '<button id="psB10-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="10" data-cost="' + c10 + '"' + ((maxed || LV_MAX - heroLv(id) < 10) ? ' data-locked="1" disabled' : '') + '>+10<small>' + (maxed ? 'MAX' : (LV_MAX - heroLv(id) < 10 ? '잔여 ' + (LV_MAX - heroLv(id)) : fmtGold(c10))) + '</small></button>';
  h += '<button id="psB50-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="50" data-cost="' + c50 + '"' + ((maxed || LV_MAX - heroLv(id) < 50) ? ' data-locked="1" disabled' : '') + '>+50<small>' + (maxed ? 'MAX' : (LV_MAX - heroLv(id) < 50 ? '잔여 ' + (LV_MAX - heroLv(id)) : fmtGold(c50))) + '</small></button>';
  var kA = maxed ? 0 : lvAffordableCount(id);
  var aq = heroAdaptiveQuote(id);   /* v1.0.17b — 표시 N·비용·구매가 모두 같은 quoteLevels 견적을 공유 */
  var aStep = maxed ? 0 : aq.n;
  var aCost = maxed ? 0 : aq.cost;
  var aLock = (maxed || aStep < 1) ? ' data-locked="1" disabled' : '';
  h += '<button id="psBA-' + id + '" class="btn' + (heroUpDotReady(id) ? ' has-gdot' : '') + '" type="button" data-act="levelUp" data-id="' + id + '" data-mode="adaptive" data-step="' + aStep + '" data-cost="' + aCost + '"' + aLock + '>+' + aStep + '<small>' + (maxed ? 'MAX' : (aStep > 0 ? fmtGold(aCost) : '골드 부족')) + '</small><span class="dot upg-dot" aria-hidden="true"></span></button>';   /* v1.0.15k — 골드 레벨업 🟡 옐로우닷 */
  var maxSmall = maxed ? 'MAX' : (kA > 0 ? ('+' + kA) : '0');
  h += '<button id="psBM-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="max" data-cost="' + c1 + '"' + (maxed ? ' data-locked="1" disabled' : '') + '>MAX<small>' + maxSmall + '</small></button>';
  h += '</div>';
  h += '</div>';
  return h;
}

function visibleRoster(){
  var out = [];
  for (var i = 0; i < HEROES.length; i++){
    var hero = HEROES[i];
    if (partyRoleFilter !== 'all' && hero.role !== partyRoleFilter) continue;
    if (partyOwnedOnly && !S.heroes.owned[hero.id]) continue;
    out.push(hero);
  }
  out.sort(function(a, b){
    var ao = S.heroes.owned[a.id] ? 1 : 0, bo = S.heroes.owned[b.id] ? 1 : 0;
    if (ao !== bo) return bo - ao;
    if (ao && bo){
      var ap = S.heroes.party[a.role] === a.id ? 1 : 0, bp = S.heroes.party[b.role] === b.id ? 1 : 0;
      if (ap !== bp) return bp - ap;
      var al = heroLv(a.id), bl = heroLv(b.id);
      if (al !== bl) return bl - al;
    }
    if (a.grade !== b.grade) return b.grade - a.grade;
    return ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role);
  });
  return out;
}

/* ---- 시너지 표시 헬퍼 (속성 단일 · 영웅 인연 · 상위 등급 공통) ---- */
function synLabel(syn){ return (syn.icon ? syn.icon + ' ' : '') + syn.name; }
/* 지금 발동 중인 시너지 뱃지 (속성 T1/T2 · 영웅 인연 · 전설/신화 3인) */
function activeSynBadgesHtml(){
  var act = activeSyns();
  var h = '<div class="syn-active-row" aria-label="현재 발동 중인 시너지">';
  h += '<span class="syn-active-lbl">발동</span>';
  if (!act.length){
    h += '<span class="syn-active-none">없음 — 속성 · 인연 · 상위 등급 3인으로 발동</span>';
  } else {
    for (var i = 0; i < act.length; i++){
      var a = act[i], syn = a.syn;
      var kind = syn.kind || 'single';
      var kindCls = (kind === 'grade') ? 'gsyn' : kind;   /* .grade 는 영웅 카드 등급 배지 클래스라 충돌 방지 */
      var tierTxt = (kind === 'single') ? (a.tier === 2 ? ' T2' : ' T1') : '';
      h += '<span class="syn-pill active ' + kindCls + '" data-syn="' + syn.id + '" style="--syn:' + syn.color + '">'
        + synLabel(syn) + tierTxt + '</span>';
    }
  }
  h += '</div>';
  return h;
}
/* 출전 속성 구성 — 예: 암흑2 · 비전1 (많은 수 우선, 같으면 화염→철벽→신성→암흑→비전 순) */
function partyTagSummaryText(tc){
  tc = tc || partyTagCount();
  var order = ['fire', 'guard', 'holy', 'shadow', 'arcane'];
  var parts = [];
  for (var i = 0; i < order.length; i++){
    var n = tc[order[i]] || 0;
    if (n > 0) parts.push({tag:order[i], n:n, idx:i});
  }
  parts.sort(function(a, b){ return (b.n - a.n) || (a.idx - b.idx); });
  var out = [];
  for (var j = 0; j < parts.length; j++) out.push(TAGS[parts[j].tag].name + parts[j].n);
  return out.length ? out.join(' · ') : '—';
}
/* 파티 탭 — 출전 3인 카드 하단 얇은 1줄 스펙 요약 바: 총 공격력 · 총 체력 · 출전 속성 구성 · 발동 시너지
   + 배지 옆에 [파티 시너지] · [고유 스킬] 모달 버튼을 각각 따로 배치 */
function partySpecBarHtml(tc, gc){
  tc = tc || partyTagCount();
  var h = '<div class="party-spec" aria-label="현재 파티 스펙 요약"><div class="pspec-line">';
  h += '<span class="pspec-item atk">총 공격력 <b id="pspecAtk">' + fmt(partyAtkSum()) + '</b></span>';
  h += '<span class="pspec-dot" aria-hidden="true">·</span>';
  h += '<span class="pspec-item hp">총 체력 <b id="pspecHp">' + fmt(partyHpSum()) + '</b></span>';
  h += '<span class="pspec-dot" aria-hidden="true">·</span>';
  h += '<span class="pspec-item tag"><b id="pspecTags">' + partyTagSummaryText(tc) + '</b></span>';
  h += activeSynBadgesHtml();
  h += '<div class="spec-modal-btns">'
    + '<button class="btn small syn-modal-btn" type="button" data-act="partySynergyModal" aria-label="파티 시너지 조합표 모달 열기"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-skill"/></svg>파티 시너지</button>'
    + '<button class="btn small sk-modal-btn" type="button" data-act="heroSkillsModal" aria-label="영웅 고유 스킬 목록 모달 열기"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-book"/></svg>고유 스킬</button>'
    + '<button class="btn small stat-modal-btn" type="button" data-act="totalStatsModal" aria-label="총 스탯 상세 모달 열기">📊 총 스탯</button>'
    + '</div>';
  h += '</div></div>';
  return h;
}
/* 파티 탭 — 영웅 인연 시너지(발동 중 강조) + 상위 등급 시너지 진행(전설/신화 3인) 칩 */
function bondGradeChipsHtml(tc, gc){
  tc = tc || partyTagCount();
  gc = gc || partyGradeCount();
  var i, h = '';
  var actBond = activeSynsOfKind('bond');
  h += '<div class="syn-mini syn-bond-mini" aria-label="영웅 인연 시너지">';
  h += '<span class="syn-mini-lbl">인연</span>';
  if (actBond.length){
    for (i = 0; i < actBond.length; i++){
      var bd = actBond[i].syn;
      h += '<span class="syn-pill bond on" data-syn="' + bd.id + '" style="--syn:' + bd.color + '">' + synLabel(bd) + '</span>';
    }
  } else {
    h += '<span class="syn-pill bond off">없음 · 영웅 인연 2~3인</span>';
  }
  h += '</div>';
  h += '<div class="syn-mini syn-grade-mini" aria-label="상위 등급 시너지">';
  h += '<span class="syn-mini-lbl">등급</span>';
  for (i = 0; i < GRADE_SYNS.length; i++){
    var gs = GRADE_SYNS[i], gt = synTier(gs), gcnt = gc[gs.grade] || 0;
    var gst = gt > 0 ? '--syn:' + gs.color : '';
    h += '<span class="syn-pill gsyn ' + (gt > 0 ? 'on' : '') + '" data-syn="' + gs.id + '" style="' + gst + '">'
      + synLabel(gs) + ' ' + (gt > 0 ? '발동' : (gcnt + '/' + (gs.need[0] || 3))) + '</span>';
  }
  h += '</div>';
  return h;
}

/* 첫 10뽑 온보딩 — 아직 기본 3인뿐이고 1일차 출석 보석(≥300)으로 고급 10회(270)를 돌릴 수 있는 상태.
   한 번이라도 뽑아 영웅이 4명 이상 되거나 보석이 270 미만이면 자동으로 사라진다. */
function tenPullGuideReady(){
  if (!S || !S.heroes || !S.heroes.owned) return false;
  return Object.keys(S.heroes.owned).length <= 3 && S.gems >= 270;
}

/* 🎯 천장 한 줄 — 파티 탭 용병 모집 카드 (N / 100 · 전설 90% · 신화 10% 확정) */
function pityLineText(){
  var n = Math.max(0, Math.min(PITY_MAX, Math.floor(S.pity || 0)));
  var p3 = Math.round((RATE_PITY[3] || 0) * 100), p4 = Math.round((RATE_PITY[4] || 0) * 100);
  return '🎯 천장 ' + n + ' / ' + PITY_MAX + ' (' + GRADE_NAME[3] + ' ' + p3 + '% · ' + GRADE_NAME[4] + ' ' + p4 + '% 확정)';
}

/* 💎 등급별 영혼 파편 보유 칩 행 — 파티 탭 모집 카드 · 영웅 상세 모달 공용 (hlGrade: 현재 영웅 등급 강조) */
function soulPouchHtml(hlGrade){
  var h = '<div class="soul-pouch" aria-label="등급별 영혼 파편 보유">';
  h += '<span class="sp-lbl"><img class="soul-ico sp-ico" src="assets/gui/ic_soul_s.webp" alt="" draggable="false">영혼 파편</span>';
  for (var g = 0; g < SOUL_GRADES; g++){
    var n = soulCount(g);
    h += '<span class="sp-chip ' + GRADE_CLS[g] + (n > 0 ? ' has' : '') + (g === hlGrade ? ' cur' : '') + '" data-soul-grade="' + g + '">'
      + '<i>' + GRADE_NAME[g] + '</i><b>' + fmtExact(n) + '</b></span>';
  }
  h += '</div>';
  return h;
}

/* 💎 v1.0.13 — 상단 헤더 파편 칸 탭 → 5등급별 영혼 파편 보유량 팝업
   헤더에는 soulTotal() 합계만 보여서 영웅 파편만 있는 것처럼 헷갈리던 문제를 해결한다.
   일반·희귀·영웅·전설·신화 5등급별 보유량을 등급 배지 + 수량으로 보여 주고 합계를 함께 표시한다. */
function soulModalHtml(){
  var h = '<div class="soul-modal">';
  h += '<button class="hm-close" type="button" data-act="closeModal" aria-label="닫기">✕</button>';
  /* v1.0.14 — 제목 아이콘: 파란 💎 대신 상단 헤더 파편 칸(.res.soul)과 같은 보라색 파편 아이콘 */
  h += '<h2><img class="soul-ico" src="assets/gui/ic_soul_s.webp" alt="" draggable="false">영혼 파편 보유량</h2>';
  h += '<div class="m-sub">등급별로 따로 쌓이는 영혼 파편입니다. 같은 등급 영혼 파편 ' + SOUL_TO_DUP + '개 = 그 등급 용병 중복 +1 (승급 재료).</div>';
  h += '<div class="soul-grid">';
  for (var g = 0; g < SOUL_GRADES; g++){
    var n = soulCount(g);
    h += '<div class="soul-row ' + GRADE_CLS[g] + (n > 0 ? ' has' : '') + '" data-soul-row="' + g + '">'
      + '<span class="sr-name"><i class="sr-badge">' + GRADE_NAME[g] + '</i> 영혼 파편</span>'
      + '<b class="sr-cnt">' + fmtExact(n) + '</b></div>';
  }
  h += '</div>';
  h += '<div class="soul-total-row"><span>합계</span><b id="soulModalTotal">' + fmtExact(soulTotal()) + '</b></div>';
  h += '<p class="soul-note">보유 영웅 탭 → 영혼 파편 교환에서 같은 등급 파편 ' + SOUL_TO_DUP + '개로 중복 승급 재료를 만들 수 있습니다.</p>';
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  h += '</div>';
  return h;
}
function showSoulModal(){
  openModal(soulModalHtml(), 'souls');
}

/* ---------- 1. 파티 (서브탭: 출전 | 보유 영웅) ---------- */
function renderParty(){
  var el = document.getElementById('v-party');
  if (!el) return;
  /* 서브탭 바 + 두 패널을 v-party 안에 한 번에 렌더 (비활성 패널은 hidden) */
  var h = partySubBarHtml();
  h += '<div id="partySubDeploy" class="sub-panel"' + (partySubTab === 'roster' ? ' hidden' : '') + '>' + partyDeployHtml() + '</div>';
  h += '<div id="partySubRoster" class="sub-panel"' + (partySubTab === 'roster' ? '' : ' hidden') + '>' + partyRosterHtml() + '</div>';
  el.innerHTML = h;
  applyPartySubTabs();
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
}

/* 출전 서브탭 — 출전 중인 3인 카드 + 1줄 스펙/시너지 배지 + 모달 버튼 (목록·모집 없음) */
function partyDeployHtml(){
  var h = '';
  h += '<div class="sec-title first">출전 중인 3인<span class="cnt" id="partyPowerCnt">전투력 ' + fmt(combatPower()) + '</span></div>';
  h += '<div class="party-slots">';
  for (var i = 0; i < ROLE_ORDER.length; i++) h += partySlotHtml(ROLE_ORDER[i]);
  h += '</div>';
  var tc = partyTagCount();
  var gc = partyGradeCount();
  h += partySpecBarHtml(tc, gc);
  h += '<p class="gem-hint">💡 보유 영웅 목록 · 편성 교체 · 영혼 파편 교환은 위 [보유 영웅] 서브탭에서!</p>';
  return h;
}

/* 보유 영웅 서브탭 — 영혼 파편 교환 + 역할 필터 + 보유 영웅 목록 (교체/출전 배치 · 승급/초월) */
function partyRosterHtml(){
  var ownedCount = Object.keys(S.heroes.owned).length;
  var h = '';
  /* 💎 영혼 파편 → 중복 승급 재료 교환 (v1.0.15b: 보라색 파편 아이콘으로 통일) */
  h += '<div class="card soul-exchange-card" aria-label="영혼 파편 교환">';
  h += '<div class="gc-head"><b><img class="soul-ico sp-ico" src="assets/gui/ic_soul_s.webp" alt="" draggable="false">영혼 파편 → 중복 승급 재료</b><span class="cnt">' + SOUL_TO_DUP + '개 = 중복 +1</span></div>';
  h += soulPouchHtml(-1);
  h += '<p class="sx-hint">중복 카드가 부족하면 같은 등급 영혼 파편 ' + SOUL_TO_DUP + '개로 중복 1장을 대신해 승급할 수 있습니다. 승급·초월은 영웅 카드를 눌러 상세 모달에서!</p>';
  h += '</div>';

  h += '<div class="sec-title roster-title">보유 영웅<span class="cnt" id="rosterOwnedCnt">' + ownedCount + ' / ' + HEROES.length + '</span></div>';
  h += '<div class="filter-row">';
  var filters = [['all', '전체'], ['tank', '탱커'], ['dealer', '딜러'], ['healer', '힐러']];
  for (var f = 0; f < filters.length; f++){
    h += '<button class="chip ' + (partyRoleFilter === filters[f][0] ? 'on' : '') + '" type="button" data-act="partyFilter" data-role="' + filters[f][0] + '">' + filters[f][1] + '</button>';
  }
  h += '<button class="chip owned ' + (partyOwnedOnly ? 'on' : '') + '" type="button" data-act="partyOwned" aria-pressed="' + (partyOwnedOnly ? 'true' : 'false') + '">보유만</button>';
  h += '<button class="toggle slim ' + (S.autoStar ? 'on' : '') + '" type="button" data-act="autoStar" aria-label="자동 승급 전환">자동승급 ' + (S.autoStar ? 'ON' : 'OFF') + '</button>';
  h += '</div>';

  var list = visibleRoster();
  if (!list.length){
    h += '<div class="roster-empty">조건에 맞는 용병이 없습니다.'
      + (partyOwnedOnly ? '<button class="btn small" type="button" data-act="partyOwned">미보유까지 보기</button>' : '') + '</div>';
  } else {
    h += '<div class="hero-grid">';
    for (var k = 0; k < list.length; k++) h += heroCardHtml(list[k]);
    h += '</div>';
    if (partyOwnedOnly && ownedCount < HEROES.length){
      h += '<button class="roster-more" type="button" data-act="partyOwned">미보유 용병 ' + (HEROES.length - ownedCount) + '명 보기 · 중복은 성급·초월 재료</button>';
    }
  }
  h += '<p class="gem-hint">보석 획득: 보석 광산 던전(10분) · 보스·중간보스 격파 · 스테이지 최초 돌파. 중복 영웅은 성급·초월 재료, ★10 중복은 영혼 파편.</p>';
  return h;
}

function heroCardHtml(hero){
  var o = S.heroes.owned[hero.id];
  var inParty = S.heroes.party[hero.role] === hero.id;
  var cls = 'hero-wrap ' + GRADE_CLS[hero.grade] + (o ? (o.star > 5 ? ' trans' : '') : ' locked') + (inParty ? ' inparty' : '');
  var out = '<div class="' + cls + '">';
  out += '<button class="hero-card" type="button" data-act="openHero" data-id="' + hero.id + '" aria-label="' + hero.name + (o ? ' 상세 모달' : ' 도감 상세 모달') + '">'
    + heroThumb(hero, 'hc-art', true)   /* 용병 목록·도감 카드 — 스크롤 화면 밖은 지연 로딩 */
    + '<span class="hc-main">'
    + '<span class="hc-top"><b>' + hero.name + '</b><span class="grade">' + GRADE_NAME[hero.grade] + '</span></span>'
    + '<span class="hc-sub">'
    + '<span class="hc-role">' + ROLE[hero.role].name + '</span>'
    + (o ? ('<span class="hc-lv" id="hcLv-' + hero.id + '">Lv ' + heroLv(hero.id) + '</span>' + starHtml(o.star))
         : '<span class="hc-no">미보유</span>')
    + '<i class="tg tg-' + hero.tag + '">' + TAGS[hero.tag].name + '</i>'
    + (inParty ? '<i class="hc-party">출전</i>' : '')
    + (o && o.dup > 0 ? '<i class="hc-dup">+' + o.dup + '</i>' : '')
    + '</span>'
    + '</span>'
    + '</button>';
  /* 승급/초월·영혼 파편 교환은 상세 모달에서 (카드에는 별도 승급 배지를 두지 않는다 — 파티 탭 ◆ 로만 알림) */
  out += '</div>';
  return out;
}

/* ---------- v1.1.0 잠재능력 3슬롯 UI (영웅 상세 모달 안 · 15-potential.js 데이터) ----------
   문구는 다크 판타지 단정형(#636) — 요체 없음. 잠금/전후 비교/확률·수치 보기 토글을 렌더한다. */
var _potOddsFor = '';   /* 확률·수치 보기 펼친 영웅 id (세션 UI 상태 · 저장 안 함) */
function potValText(v){ return (Math.round(Number(v) * 10) / 10).toFixed(1); }
function potLinePlainHtml(line){
  if (!line) return '<span class="pot-empty">미각성</span>';
  var nm = Potential.labels[line.key] || line.key;
  return '<span class="pot-grade pg' + line.grade + '">' + Potential.grades[line.grade] + '</span>'
    + '<span class="pot-name">' + nm + ' <b>+' + potValText(line.value) + '%</b></span>';
}
function potOddsHtml(hero){
  var role = hero.role;
  var keys = Potential.commonFor(role).concat(Potential.roles[role] || []);
  var h = '<div class="pot-odds" id="potOdds">';
  h += '<div class="pot-odds-top"><b>등급 확률</b> 일반 65% · 희귀 25% · 영웅 9% · 전설 1%</div>';
  h += '<div class="pot-odds-sub">99회 연속 전설 미등장 시 100회차 미잠금 줄에 전설 1개 이상 보장</div>';
  h += '<div class="pot-table-wrap"><table class="pot-table"><thead><tr><th>옵션</th><th>일반</th><th>희귀</th><th>영웅</th><th>전설</th></tr></thead><tbody>';
  for (var i = 0; i < keys.length; i++){
    var k = keys[i], rg = Potential.ranges[k];
    if (!rg) continue;
    h += '<tr><td class="pot-tk">' + (Potential.labels[k] || k) + '</td>';
    for (var g = 0; g < 4; g++) h += '<td>' + potValText(rg[g][0]) + '~' + potValText(rg[g][1]) + '</td>';
    h += '</tr>';
  }
  h += '</tbody></table></div>';
  h += '<div class="pot-odds-note">표 수치는 %·0.1% 단위 · 치명타 확률 제외 — 최종 상한 75% 적용</div>';
  h += '<div class="pot-odds-note">받는 피해 감소는 기존 경감 뒤 곱연산 (기존 60% + 잠재 10% → 최종 64%)</div>';
  if (role === 'healer') h += '<div class="pot-odds-note">지원형 공통 풀 제외: 치명타 피해 · 메아리 구간 피해 (회복에 치명타·피해 판정 없음)</div>';
  h += '<div class="pot-odds-note">잠금 비용 0줄 50 · 1줄 150 · 2줄 450 보석 × 등급 가중치(영웅 1.5 · 전설 2) → 전설 1줄 300 · 전설 2줄 900 · 3줄 잠금 리롤 불가</div>';
  h += '</div>';
  return h;
}
function potentialBlockHtml(hero){
  if (typeof Potential === 'undefined') return '';
  var id = hero.id;
  var p = Potential.get(S, id);
  var cost = Potential.cost(p);
  var oddsOpen = (_potOddsFor === id);
  var i, h = '<div class="pot" id="heroPotential">';
  h += '<div class="pot-head"><span class="pot-title">잠재능력</span>'
    + '<span class="pot-ceil">천장 ' + (p.pity || 0) + '/' + Potential.PITY + ' · 도달 시 전설 보장</span></div>';
  if (p.pending){
    h += '<div class="pot-cmp-title">이전 버전 리롤 결과 · 선택 확정</div>';
    h += '<div class="pot-cmp-head"><span>리롤 전</span><span>리롤 후</span></div>';
    h += '<div class="pot-cmp-rows">';
    for (i = 0; i < 3; i++){
      var a = p.lines[i], b = p.pending[i], lk = !!(p.locks[i] && a);
      h += '<div class="pot-cmp-row' + (lk ? ' locked' : '') + '">'
        + '<div class="pot-cmp-cell' + (a ? ' pg' + a.grade : ' empty') + '">' + potLinePlainHtml(a) + '</div>'
        + '<span class="pot-cmp-arrow">→</span>'
        + '<div class="pot-cmp-cell' + (b ? ' pg' + b.grade : ' empty') + '">' + potLinePlainHtml(b) + (lk ? '<i class="pot-mini-lock">잠김</i>' : '') + '</div>'
        + '</div>';
    }
    h += '</div>';
    h += '<div class="pot-actions">'
      + '<button class="btn" type="button" data-act="potChoose" data-id="' + id + '" data-accept="0">기존 유지</button>'
      + '<button class="btn gold" type="button" data-act="potChoose" data-id="' + id + '" data-accept="1">새 옵션 적용</button>'
      + '</div>';
  } else {
    var lockN = 0;
    for (i = 0; i < 3; i++) if (p.locks[i] && p.lines[i]) lockN++;
    h += '<div class="pot-sub">3슬롯 · 중복 옵션 불가 · 잠긴 줄 유지</div>';
    h += '<div class="pot-list">';
    for (i = 0; i < 3; i++){
      var ln = p.lines[i], on = !!(p.locks[i] && ln);
      h += '<div class="pot-row' + (ln ? ' pg' + ln.grade : ' empty') + (on ? ' locked' : '') + '">'
        + '<div class="pot-line">' + potLinePlainHtml(ln) + '</div>';
      if (ln) h += '<button class="pot-lock' + (on ? ' on' : '') + '" type="button" data-act="potLock" data-id="' + id + '" data-i="' + i + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? '잠김' : '잠금') + '</button>';
      h += '</div>';
    }
    h += '</div>';
    var have = Math.floor(safeNum(S.gems, 0));
    h += '<div class="pot-foot"><span class="pot-have">보유 보석 <b>' + fmtExact(have) + '</b></span>';
    if (cost === null) h += '<span class="pot-req warn">전부 잠김 · 잠금 해제 필요</span>';
    else if (have < cost) h += '<span class="pot-req warn">보석 부족 · 보석 ' + fmtExact(cost) + ' 필요</span>';
    else h += '<span class="pot-req">보석 ' + fmtExact(cost) + ' 필요 · 잠금 ' + lockN + '줄</span>';
    h += '</div>';
    var btnTxt, dis;
    if (cost === null){ btnTxt = '전부 잠김'; dis = true; }
    else if (have < cost){ btnTxt = '보석 부족 · 보석 ' + fmtExact(cost) + ' 필요'; dis = true; }
    else { btnTxt = '리롤 · 보석 ' + fmtExact(cost); dis = false; }
    h += '<div class="pot-actions">'
      + '<button class="btn gold pot-roll" type="button" data-act="potRoll" data-id="' + id + '"' + (dis ? ' disabled' : '') + '>' + btnTxt + '</button>'
      + '<button class="btn pot-odds-btn" type="button" data-act="potOdds" data-id="' + id + '">' + (oddsOpen ? '확률·수치 닫기' : '확률·수치 보기') + '</button>'
      + '</div>';
  }
  if (oddsOpen) h += potOddsHtml(hero);
  h += '</div>';
  return h;
}

/* ---------- 영웅 상세 모달 (출전 슬롯 · 용병 목록 카드 공통 — 미보유는 도감 상세) ---------- */
function heroModalHtml(hero){
  var id = hero.id, o = S.heroes.owned[id];
  var inParty = !!o && S.heroes.party[hero.role] === id;
  var h = '<div class="hero-modal ' + GRADE_CLS[hero.grade] + (o ? '' : ' codex') + '">';
  h += '<button class="hm-close" type="button" data-act="closeModal" aria-label="닫기">✕</button>';
  /* v1.1.0b — 모달 상단 [잠재] 바로가기: 잠재능력 섹션(#heroPotential)으로 부드럽게 스크롤 (보유 영웅만) */
  if (o) h += '<button type="button" class="potential-jump" onclick="document.getElementById(\'heroPotential\')?.scrollIntoView({block:\'start\',behavior:\'smooth\'})">잠재</button>';
  /* 상단 2열: 왼쪽 일러스트(112~120px) + 오른쪽 이름·역할·태그·등급·성급·스탯 — 작은 화면에서도 스크롤 없이 한눈에 */
  h += '<div class="hm-top">';
  h += '<div class="hm-art">' + heroArt(hero, true) + '</div>';
  h += '<div class="hm-info">';
  h += '<h2 class="hm-name">' + hero.name + '</h2>';
  h += '<div class="hm-tags">'
    + '<span class="hm-role">' + ROLE[hero.role].name + '</span>'
    + '<i class="tg tg-' + hero.tag + '">' + TAGS[hero.tag].name + '</i>'
    + '<span class="grade">' + GRADE_NAME[hero.grade] + '</span>'
    + (o ? ('<span class="hm-lv" id="hmLv-' + id + '">Lv <b>' + heroLv(id) + '</b></span>' + starHtml(o.star))
         : '<span class="hm-lv hm-lock">미보유 · 도감</span>')
    + (inParty ? '<i class="hc-party">출전</i>' : '')
    + '</div>';
  h += '<div class="hm-stats">'
    + '<span id="hmAtk-' + id + '">' + (o ? '공격력' : 'Lv ' + heroLv(id) + ' 공격력') + ' <b>' + fmt(heroAtkFinal(id)) + '</b></span>'
    + '<span id="hmHp-' + id + '">' + (o ? '체력' : 'Lv ' + heroLv(id) + ' 체력') + ' <b>' + fmt(heroHpFinal(id)) + '</b></span>'
    + '<span>계열 <b>' + TAGS[hero.tag].name + '</b></span>'
    + '</div>';
  h += '</div></div>';
  h += '<p class="hm-desc">' + hero.desc + '</p>';
  /* 세계관 — 출신 차원 · 소환 기록 · 배경 스토리 · 대사 (보유·도감 공통) */
  h += '<div class="hm-lore">'
    + '<div class="hm-origin"><span class="hm-origin-tag">출신 차원</span><b>' + (hero.origin || '알 수 없는 차원') + '</b></div>'
    + (hero.summon ? '<span class="hm-summon">' + hero.summon + '</span>' : '')
    + '<div class="hm-lore-head">배경 스토리 · 배틀월드 소환</div>'
    + '<p>' + (hero.lore || '') + '</p>'
    + (hero.quote ? '<blockquote class="hm-quote">“' + hero.quote + '”</blockquote>' : '')
    + '</div>';
  var sk = hero.skill;
  if (sk){
    var mechNote = (typeof gradeMechNote === 'function') ? gradeMechNote(hero) : '';
    /* 성급(★) 연동 고유 스킬 진화 Lv.1~4 — 현재 Lv 뱃지 · 실제 쿨 · 다음 진화 안내 */
    var starNow = o ? (o.star || 1) : 1;
    var evoNow = (typeof skillEvoTier === 'function') ? skillEvoTier(starNow) : {lv:1, power:1, cd:1, status:1, transcend:false};
    var effCd = Math.round(sk.cd * evoNow.cd * 10) / 10;
    h += '<div class="hm-skill">'
      + '<div class="hm-sk-head"><b>' + (o ? '고유 스킬' : '고유 스킬 미리보기') + ' · ' + sk.name + '</b>'
      + (typeof skillEvoBadgeHtml === 'function' ? skillEvoBadgeHtml(evoNow) : '')
      + '<span class="sk-cd">쿨 ' + effCd + '초</span></div>'
      + '<span class="hm-sk-desc">' + sk.desc + '</span>'
      + (typeof skillEvoLineHtml === 'function' ? skillEvoLineHtml(starNow) : '')
      + (mechNote ? '<span class="hm-gimmick">' + mechNote + '</span>' : '')
      + '</div>';
  }
  if (!o){
    h += '<div class="m-note">아직 보유하지 않은 용병입니다. 용병 모집에서 획득할 수 있습니다.</div>';
    h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div></div>';
    return h;
  }
  var maxed = heroLv(id) >= LV_MAX;
  var c1 = maxed ? 0 : lvCost(id), c10 = maxed ? 0 : lvCostTotal(id, 10);
  var canStar = canStarUp(id);
  var si = starBtnInfo(o);
  var lock = maxed ? ' data-locked="1" disabled' : '';
  h += '<div class="hm-grid">';
  h += inParty
    ? '<button class="btn" type="button" disabled>편성 중</button>'
    : '<button class="btn" type="button" data-act="deploy" data-id="' + id + '">파티 편성</button>';
  h += '<button id="hmB1-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="1" data-cost="' + c1 + '"' + lock + '>Lv+1 <span class="cost">' + (maxed ? 'MAX' : fmtGold(c1)) + '</span></button>';
  h += '<button id="hmB10-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="10" data-cost="' + c10 + '"' + ((maxed || LV_MAX - heroLv(id) < 10) ? ' data-locked="1" disabled' : '') + '>Lv+10 <span class="cost">' + (maxed ? 'MAX' : (LV_MAX - heroLv(id) < 10 ? '잔여 ' + (LV_MAX - heroLv(id)) : fmtGold(c10))) + '</span></button>';
  var kM = maxed ? 0 : lvAffordableCount(id);
  var aqM = heroAdaptiveQuote(id);   /* v1.0.17b — 모달 표시 N·비용도 같은 견적 */
  var aStepM = maxed ? 0 : aqM.n;
  var aCostM = maxed ? 0 : aqM.cost;
  h += '<button id="hmBA-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="adaptive" data-step="' + aStepM + '" data-cost="' + aCostM + '"' + ((maxed || aStepM < 1) ? ' data-locked="1" disabled' : '') + '>Lv+' + aStepM + ' <span class="cost">' + (maxed ? 'MAX' : (aStepM > 0 ? fmtGold(aCostM) : '골드 부족')) + '</span></button>';
  h += '<button id="hmBM-' + id + '" class="btn" type="button" data-act="levelUp" data-id="' + id + '" data-mode="max" data-cost="' + c1 + '"' + lock + '>' + (maxed ? 'Lv MAX' : 'Lv MAX') + '</button>';
  var starTxt;
  var soulHaveM = soulCount(hero.grade);
  var shardNeedM = starUpShardNeed(id);
  if (si.starMax) starTxt = '★10 MAX 달성';
  else if (si.tLock) starTxt = '초월 잠금 (윤회 7회)';
  else starTxt = (o.star >= 5 ? '초월 ★' : '승급 ★') + o.star + '→★' + (o.star + 1) + '<span class="cost">' + (si.need === 0 ? '' : ('중복 ' + o.dup + '/' + si.need + (o.dup < si.need ? (' · 파편 ' + fmtExact(shardNeedM) + '/' + fmtExact(soulHaveM)) : ' · 중복만으로 승급'))) + '</span>';
  h += '<button class="btn gold hm-star-btn" type="button" data-act="starUp" data-id="' + id + '"' + (canStar ? '' : ' disabled') + '>' + starTxt + '</button>';
  /* v1.0.15l — 영웅 상세창 [레벨 초기화] 버튼 제거: 슬롯 레벨 승계 전환 후에는 해당 역할 슬롯 전체가 Lv 1로 초기화되는 함정이 됨 */
  h += '</div>';
  /* ★ 승급 재료 안내 — 중복 카드 우선, 부족분은 같은 등급 영혼 파편 10개가 중복 1장 대체 */
  h += '<div class="hm-star-note" aria-label="승급 재료">'
    + (si.starMax ? '★10 MAX 달성 — 최고 초월 성급입니다.'
      : (si.tLock ? '★5 → ★6 초월 각성은 윤회 7회 후 해금됩니다.'
        : '★ ' + (o.star >= 5 ? '초월' : '승급') + ' 재료: 중복 카드 또는 ' + GRADE_NAME[hero.grade] + ' 영혼 파편 ' + SOUL_TO_DUP + '개 = 중복 1장 · 현재 중복 <b>' + o.dup + '/' + si.need + '</b> · ' + GRADE_NAME[hero.grade] + ' 영혼 파편 <b>' + fmtExact(soulHaveM) + '</b>개'))
    + '</div>';
  /* 💎 등급별 영혼 파편 보유 현황 */
  h += '<div class="hm-souls">' + soulPouchHtml(hero.grade) + '</div>';
  h += potentialBlockHtml(hero);   /* v1.1.0 — 잠재능력 3슬롯 (공통 2 + 역할 1) */
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">닫기</button></div>';
  h += '</div>';
  return h;
}

/* ---------- 2. 스킬 · 시너지 ---------- */
/* v1.1.0b — 궁극기 하단 설명의 위력/치유 수치를 현재 레벨 값으로 동적 치환(상단 위력 표시와 같은 공식)
   · 방패 돌진 Lv1 240% → Lv2 270% · 유성 낙하 500% → 대응 · 전체 치유는 실제 치유에 쓰는 healPct+healPer*(lv-1) 재사용 */
function ultDescText(u, lv){
  if (!u) return '';
  lv = lv || 1;
  var desc = u.desc || '';
  if (u.id === 'heal'){
    var healPct = u.healPct + (u.healPer || 0) * (lv - 1);
    return desc.replace(/체력 [0-9.]+% 회복/, '체력 ' + pctText(healPct) + ' 회복');
  }
  var powerPct = (u.dmg + u.dmgPer * (lv - 1)) * 100;
  return desc.replace(/공격력 [0-9.]+% 피해/, '공격력 ' + Math.round(powerPct) + '% 피해');
}
function renderSkills(){
  var el = document.getElementById('v-skills');
  if (!el) return;
  var h = '';

  /* 1) 파티 궁극기 — 가장 먼저! 중복 헤더(오토·이펙트 토글) 없이 카드부터 최상단 배치 */

  for (var i = 0; i < ULTS.length; i++){
    var u = ULTS[i], lv = S.ults[u.id] || 1;
    var cd = u.cd * ultCdMul(), cost = ultCost(u.id);
    var maxLv = ultMaxLv(u.id), maxed = lv >= maxLv;
    var n10 = Math.min(10, maxLv - lv);
    var c10 = maxed ? 0 : ultCostTotal(u.id, n10);
    var c50 = maxed ? 0 : ultCostTotal(u.id, Math.min(50, maxLv - lv));
    var kU = maxed ? 0 : ultAffordableCount(u.id);
    var aStepU = maxed ? 0 : adaptiveBtnStep('ult', u.id);
    var aCostU = maxed ? 0 : ultCostTotal(u.id, aStepU);
    var aLockU = (maxed || aStepU < 1) ? ' data-locked="1" disabled' : '';
    var lock = maxed ? ' data-locked="1" disabled' : '';
    var valueLine;
    if (u.id === 'heal') valueLine = '체력 ' + pctText(u.healPct + (u.healPer || 0) * (lv - 1)) + ' 회복';
    else valueLine = '위력 ' + Math.round((u.dmg + u.dmgPer * (lv - 1)) * 100) + '%';
    h += '<div class="card ult-card ult-slim' + (maxed ? ' maxed' : '') + '" style="--ucolor:' + u.color + '" data-ult-id="' + u.id + '">'
      + '<div class="us-top">'
      + '<span class="ult-ico">' + ultIcon(u.id) + '</span>'
      + '<div class="us-name"><b>' + u.name + '</b><span class="lv" id="ultLv-' + u.id + '">Lv ' + lv + (isFinite(maxLv) ? '/' + maxLv : '') + '</span>'
      + (maxed ? '<span class="maxbadge">MAX</span>' : '') + '</div>'
      + '<span class="us-cd" id="ultVal-' + u.id + '">쿨 ' + cd.toFixed(1) + '초 · ' + valueLine + '</span>'
      + '</div>'
      + '<div class="us-bottom">'
      + '<div class="ult-desc">' + ultDescText(u, lv) + '</div>'
      + '<div class="ult-btns">'
      + '<button id="ultB1-' + u.id + '" class="btn small gold" type="button" data-act="ultUp" data-id="' + u.id + '" data-mode="1" data-cost="' + (maxed ? 0 : cost) + '"' + lock + '><b>+1</b><span class="cost">' + (maxed ? 'MAX' : fmtGold(cost)) + '</span></button>'
      + '<button id="ultB10-' + u.id + '" class="btn small gold" type="button" data-act="ultUp" data-id="' + u.id + '" data-mode="10" data-cost="' + c10 + '"' + ((maxed || maxLv - lv < 10) ? ' data-locked="1" disabled' : '') + '><b>+10</b><span class="cost">' + (maxed ? 'MAX' : (maxLv - lv < 10 ? '잔여 ' + (maxLv - lv) : fmtGold(c10))) + '</span></button>'
      + '<button id="ultB50-' + u.id + '" class="btn small gold" type="button" data-act="ultUp" data-id="' + u.id + '" data-mode="50" data-cost="' + c50 + '"' + ((maxed || maxLv - lv < 50) ? ' data-locked="1" disabled' : '') + '><b>+50</b><span class="cost">' + (maxed ? 'MAX' : (maxLv - lv < 50 ? '잔여 ' + (maxLv - lv) : fmtGold(c50))) + '</span></button>'
      + '<button id="ultBA-' + u.id + '" class="btn small gold' + (ultUpDotReady(u.id) ? ' has-gdot' : '') + '" type="button" data-act="ultUp" data-id="' + u.id + '" data-mode="adaptive" data-step="' + aStepU + '" data-cost="' + aCostU + '"' + aLockU + '><b>+' + aStepU + '</b><span class="cost">' + (maxed ? 'MAX' : (aStepU > 0 ? fmtGold(aCostU) : '골드 부족')) + '</span><span class="dot upg-dot" aria-hidden="true"></span></button>'   /* v1.0.15k — 골드 강화 🟡 옐로우닷 */
      + '<button id="ultBM-' + u.id + '" class="btn small gold" type="button" data-act="ultUp" data-id="' + u.id + '" data-mode="max" data-cost="' + (maxed ? 0 : cost) + '"' + lock + '><b>MAX</b><span class="cost">' + (maxed ? 'MAX' : '가능') + '</span></button>'
      + '</div></div></div>';
  }

  /* 파티 시너지 · 고유 스킬은 파티 탭 모달로 이동 — 아래는 궁극기 안내만 */
  h += '<p class="gem-hint">💡 파티 시너지 조합표 · 영웅 고유 스킬 목록은 [파티 → 출전]의 버튼에서 확인할 수 있습니다.</p>';

  el.innerHTML = h;
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
}

/* 영웅 1명의 고유 스킬 카드 (고유 스킬 모달 공용) — 성급(★) 연동 자동 진화 Lv.1~4 */
function heroSkillCardHtml(hero, role){
  if (!hero || !hero.skill) return '';
  var sk = hero.skill;
  var gm = (typeof gradeMechNote === 'function') ? gradeMechNote(hero) : '';
  var o = S.heroes.owned[hero.id];
  var star = (o && o.star) || 1;
  var evo = (typeof skillEvoTier === 'function') ? skillEvoTier(star) : {lv:1, power:1, cd:1, status:1};
  var effCd = Math.round(sk.cd * evo.cd * 10) / 10;
  var inParty = S.heroes.party[hero.role] === hero.id;
  return '<div class="card uskill-card ' + GRADE_CLS[hero.grade] + (inParty ? ' inparty' : '') + '" data-skill-hero="' + hero.id + '">'
    + '<div class="us-top"><span class="usk-role">' + ROLE[role || hero.role].name + '</span><b>' + hero.name + '</b>'
    + '<span class="grade">' + GRADE_NAME[hero.grade] + '</span>'
    + (inParty ? '<i class="hc-party">출전</i>' : '')
    + (typeof skillEvoBadgeHtml === 'function' ? skillEvoBadgeHtml(evo) : '')
    + '<span class="us-cd">쿨 ' + effCd + '초</span></div>'
    + '<div class="usk-line"><b>' + sk.name + '</b><span>' + sk.desc + '</span></div>'
    + (typeof skillEvoLineHtml === 'function' ? skillEvoLineHtml(star) : '')
    + (gm ? '<span class="hm-gimmick">' + gm + '</span>' : '')
    + '</div>';
}

/* 파티 시너지 — 전체 조합표 (속성 단일 5 / 영웅 인연 8 / 상위 등급 2) — 파티 탭 모달 공용 */
function synergyGridAllHtml(){
  var tc = partyTagCount();
  var gc = partyGradeCount();
  var h = '';
  h += '<div class="syn-subhead">단일 태그 시너지<small>같은 태그 2명 / 3명</small><span class="syn-subcnt">' + activeSynsOfKind('single').length + ' / ' + SYNS.length + '</span></div>';
  h += '<div class="syn-grid">';
  for (var s = 0; s < SYNS.length; s++){
    var syn = SYNS[s], tier = synTier(syn), n = tc[syn.tag] || 0;
    var members = HEROES.filter(function(x){ return x.tag === syn.tag; });
    var mHtml = '';
    for (var m = 0; m < members.length; m++){
      var mm = members[m];
      var owned = !!S.heroes.owned[mm.id];
      var inP = S.heroes.party[mm.role] === mm.id;
      var st = inP ? 'color:#0c0e14;background:' + GRADE_COLOR[mm.grade] + ';border-color:transparent'
                   : (owned ? 'color:' + GRADE_COLOR[mm.grade] + ';border-color:' + GRADE_COLOR[mm.grade] + ';opacity:.8' : '');
      mHtml += '<i class="tg" style="' + st + '">' + mm.name + '</i>';
    }
    var parts = syn.desc.split(' / ');
    h += '<div class="card syn-card ' + (tier ? 't' + tier : 'off') + '" data-syn="' + syn.id + '" style="--scolor:' + syn.color + '">'
      + '<div class="syn-head"><b>' + syn.name + '</b><span class="syn-state">' + (tier ? ('발동 T' + tier) : (n + ' / ' + syn.need[0] + '명')) + '</span></div>'
      + '<div class="syn-members">' + mHtml + '</div>'
      + '<div class="syn-tiers">'
      + '<span class="' + (tier >= 1 ? 'on' : '') + '">2명 ' + parts[0] + '</span>'
      + '<span class="' + (tier >= 2 ? 'on' : '') + '">3명 ' + (parts[1] || syn.desc) + '</span>'
      + '</div></div>';
  }
  h += '</div>';

  h += '<div class="syn-subhead">영웅별 인연 시너지<small>서로 다른 속성·역할의 영웅 2~3인 조합</small><span class="syn-subcnt">' + activeSynsOfKind('bond').length + ' / ' + HERO_SYNS.length + '</span></div>';
  h += '<div class="bond-grid">';
  for (var bs = 0; bs < HERO_SYNS.length; bs++){
    var bd = HERO_SYNS[bs], bon = synTier(bd) > 0;
    var bmHtml = '';
    for (var bi = 0; bi < bd.heroes.length; bi++){
      var bh = HERO_BY_ID[bd.heroes[bi]];
      if (!bh) continue;
      var bOwned = !!S.heroes.owned[bh.id];
      var bInP = S.heroes.party[bh.role] === bh.id;
      var bSt = bInP ? 'color:#0c0e14;background:' + bd.color + ';border-color:transparent'
                     : (bOwned ? 'color:' + bd.color + ';border-color:' + bd.color + ';opacity:.8' : '');
      bmHtml += '<i class="tg" style="' + bSt + '">' + bh.name + '</i>';
    }
    h += '<div class="card bond-card ' + (bon ? 'on' : 'off') + '" data-syn="' + bd.id + '" style="--scolor:' + bd.color + '">'
      + '<div class="syn-head"><b>' + synLabel(bd) + '</b><span class="syn-state">' + (bon ? '발동' : (bd.heroes.length + '인')) + '</span></div>'
      + '<div class="syn-members">' + bmHtml + '</div>'
      + '<div class="bond-desc">' + bd.desc + '</div>'
      + '</div>';
  }
  h += '</div>';

  h += '<div class="syn-subhead">상위 등급 시너지<small>같은 상위 등급 3명 전원 편성 시 발동</small><span class="syn-subcnt">' + activeSynsOfKind('grade').length + ' / ' + GRADE_SYNS.length + '</span></div>';
  h += '<div class="grade-grid">';
  for (var gs = 0; gs < GRADE_SYNS.length; gs++){
    var gr = GRADE_SYNS[gs], gon = synTier(gr) > 0, gcnt = gc[gr.grade] || 0;
    var gMembers = HEROES.filter(function(x){ return x.grade === gr.grade; });
    var gmHtml = '';
    for (var gm = 0; gm < gMembers.length; gm++){
      var gh = gMembers[gm];
      var gOwned = !!S.heroes.owned[gh.id];
      var gInP = S.heroes.party[gh.role] === gh.id;
      var gSt = gInP ? 'color:#0c0e14;background:' + gr.color + ';border-color:transparent'
                     : (gOwned ? 'color:' + gr.color + ';border-color:' + gr.color + ';opacity:.8' : '');
      gmHtml += '<i class="tg" style="' + gSt + '">' + gh.name + '</i>';
    }
    h += '<div class="card grade-card ' + (gon ? 'on' : 'off') + '" data-syn="' + gr.id + '" style="--scolor:' + gr.color + '">'
      + '<div class="syn-head"><b>' + synLabel(gr) + '</b><span class="syn-state">' + (gon ? '발동 3/3' : gcnt + ' / 3명') + '</span></div>'
      + '<div class="syn-members">' + gmHtml + '</div>'
      + '<div class="bond-desc">' + gr.desc + '</div>'
      + '</div>';
  }
  h += '</div>';
  return h;
}

/* 원소 연계 · 등급별 메커니즘 · 성급 스킬 진화 안내 카드 */
function skillLinkCardHtml(){
  return '<div class="card skill-link-card">'
    + '<div class="hm-lore-head">원소 연계 · 등급별 메커니즘 · 성급 진화</div>'
    + '<span class="hm-sk-desc">🔥 <b>원소 폭발</b> — 적에게 화상이 걸린 동안 비전·화염 스킬이 적중하면 1.5~1.7배 추가 폭발</span>'
    + '<span class="hm-sk-desc">❄️ <b>쇄빙 강타</b> — 적에게 빙결이 걸린 동안 물리·철벽·암흑 스킬이 적중하면 1.4~1.6배 추가 피해</span>'
    + '<span class="hm-sk-desc">일반·희귀 단타 → 영웅 상태이상·2겹 → 전설 콤보·쿨타임 단축 → 신화 전용 기믹</span>'
    + '<span class="hm-sk-desc">⭐ <b>고유 스킬 성급 진화</b> — ★1~2 Lv.1 / ★3~4 Lv.2 (×1.20 · 쿨 -10%) / ★5~7 Lv.3 (×1.45 · 쿨 -18% · 상태이상 +12%) / ★8~10 Lv.4 [초월] (×1.80 · 쿨 -25% · 상태이상 +20%)</span>'
    + '</div>';
}

/* [파티 시너지] 모달 — 전체 시너지 조합표 */
function partySynergyModalHtml(){
  var h = '<div class="syn-modal">';
  h += '<button class="hm-close" type="button" data-act="closeModal" aria-label="닫기">✕</button>';
  h += '<h2>파티 시너지</h2>';
  h += '<div class="m-sub">파티 3인 조합으로 발동하는 시너지 — 속성 5종 · 영웅 인연 8종 · 상위 등급 2종 (총 ' + ALL_SYNS.length + '종)</div>';
  h += '<div class="camp-inline syn-now-line"><span>지금 발동 중 <b>' + activeSyns().length + ' / ' + ALL_SYNS.length + '</b></span></div>';
  h += synergyGridAllHtml();
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  h += '</div>';
  return h;
}
function showPartySynergyModal(){
  openModal(partySynergyModalHtml(), 'synergy');
}

/* [고유 스킬] 모달 — 출전 3인 + 보유 영웅 고유 스킬 목록 */
function heroSkillsModalHtml(){
  var h = '<div class="skill-modal">';
  h += '<button class="hm-close" type="button" data-act="closeModal" aria-label="닫기">✕</button>';
  h += '<h2>고유 스킬</h2>';
  h += '<div class="m-sub">영웅마다 다른 고유 스킬 — 쿨타임마다 자동 발동하고 성급(★)에 따라 진화합니다.</div>';
  h += '<div class="sec-title first">출전 3인 고유 스킬<span class="cnt">현재 출전 파티</span></div>';
  h += '<div class="uskill-list">';
  for (var r = 0; r < ROLE_ORDER.length; r++){
    var role = ROLE_ORDER[r];
    var hero = HERO_BY_ID[S.heroes.party[role]];
    if (hero && hero.skill) h += heroSkillCardHtml(hero, role);
  }
  h += '</div>';
  /* 보유 영웅 전체 고유 스킬 (출전·고등급 순) */
  var owned = [];
  for (var i = 0; i < HEROES.length; i++){
    var hh = HEROES[i];
    if (S.heroes.owned[hh.id] && hh.skill) owned.push(hh);
  }
  owned.sort(function(a, b){
    var ap = S.heroes.party[a.role] === a.id ? 1 : 0, bp = S.heroes.party[b.role] === b.id ? 1 : 0;
    if (ap !== bp) return bp - ap;
    if (a.grade !== b.grade) return b.grade - a.grade;
    return ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role);
  });
  if (owned.length){
    h += '<div class="sec-title">보유 영웅 고유 스킬<span class="cnt">' + owned.length + '명</span></div>';
    h += '<div class="uskill-list">';
    for (var k = 0; k < owned.length; k++) h += heroSkillCardHtml(owned[k], owned[k].role);
    h += '</div>';
  }
  h += skillLinkCardHtml();
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  h += '</div>';
  return h;
}
function showHeroSkillsModal(){
  openModal(heroSkillsModalHtml(), 'skills');
}

/* ===== v1.0.15b — [📊 총 스탯] 모달 (실제 전투 공식 직결 · 10-core.js 함수 그대로) ===== */
function statRowHtml(label, val, cls){
  return '<div class="ts-row' + (cls ? ' ' + cls : '') + '"><span class="ts-l">' + label + '</span><b class="ts-v">' + val + '</b></div>';
}
function statMulRowHtml(label, addPct, cls){
  var f = 1 + (addPct || 0);
  var p = (addPct || 0) > 0 ? ('+' + pctText(addPct)) : '—';
  return statRowHtml(label, p + ' <em>×' + f.toFixed(2) + '</em>', cls);
}
function totalStatsModalHtml(){
  /* 공격력·체력 기본(성급·초월 제외) 합계 — 10-core.js heroAtkBase/heroHpBase 와 같은 공식 */
  var baseAtk = 0, baseHp = 0, withStarAtk = 0, withStarHp = 0;
  for (var i = 0; i < ROLE_ORDER.length; i++){
    var id = S.heroes.party[ROLE_ORDER[i]], h = HERO_BY_ID[id];
    if (!h) continue;
    var gm = GRADE_MUL[h.grade] * heroLevelScale(h.grade, heroLv(id));
    baseAtk += h.atk * gm; baseHp += h.hp * gm;
    withStarAtk += heroAtkBase(id); withStarHp += heroHpBase(id);
  }
  var starAtkAvg = baseAtk > 0 ? withStarAtk / baseAtk : 1;
  var starHpAvg = baseHp > 0 ? withStarHp / baseHp : 1;
  var awDef = relicAwakenLv('def');
  var awDefP = awDef > 0 ? (RELIC_BY_ID.def.awaken.per * awDef) : 0;
  var awCrit = relicAwakenLv('crit');
  var awCritP = awCrit > 0 ? (RELIC_BY_ID.crit.awaken.per * awCrit) : 0;
  var relicCrit = Math.min(RELIC_BY_ID.crit.cap, RELIC_BY_ID.crit.per * relicLv('crit'));
  var king = kingStatMul();
  var offEff = ((typeof OFFLINE_EFFICIENCY === 'number') ? OFFLINE_EFFICIENCY : 0.80) * (hasUnlock('grandbless') ? 2 : 1);
  var spd = 1 / ROLE.dealer.atkI;
  var h = '<div class="stat-modal">';
  h += '<button class="hm-close" type="button" data-act="closeModal" aria-label="닫기">✕</button>';
  h += '<h2>📊 총 스탯</h2>';
  h += '<div class="m-sub">실제 전투 공식으로 계산한 현재 파티의 최종 수치입니다.</div>';
  h += '<div class="ts-grid">'
    + '<div class="ts-cell"><i>최종 공격력</i><b id="tsAtk">' + fmt(partyAtkSum()) + '</b></div>'
    + '<div class="ts-cell"><i>최종 체력</i><b id="tsHp">' + fmt(partyHpSum()) + '</b></div>'
    + '<div class="ts-cell"><i>초당 피해 (DPS)</i><b id="tsDps">' + fmt(partyDps()) + '</b></div>'
    + '<div class="ts-cell"><i>골드 획득 배율</i><b id="tsGold">×' + goldMul().toFixed(2) + '</b></div>'
    + '<div class="ts-cell"><i>치명타 확률</i><b id="tsCrit">' + pctText(critRate()) + '</b></div>'
    + '<div class="ts-cell"><i>치명타 피해</i><b id="tsCdmg">×' + critDmg().toFixed(2) + '</b></div>'
    + '<div class="ts-cell"><i>공격 속도</i><b id="tsSpd">' + spd.toFixed(2) + '회/초</b></div>'
    + '<div class="ts-cell"><i>방치 효율</i><b id="tsOff">' + Math.round(offEff * 100) + '%</b></div>'
    + '</div>';
  /* ① 공격력 출처 — 기본·성급 → + 합연산 / × 곱연산 출처 → 최종 */
  h += '<div class="sec-title ts-title">공격력 출처</div>';
  h += statRowHtml('영웅 기본 · 레벨 · 등급', fmt(baseAtk * 1), 'base');
  h += statRowHtml('성급 · 초월 각성', '+' + fmt((withStarAtk - baseAtk) * atkMul()) + ' <em>×' + starAtkAvg.toFixed(2) + '</em>', 'add');
  h += statMulRowHtml('파티 시너지', synSum('atk') * 1);
  h += statMulRowHtml('유물 · 전투의 룬', relicLinearValue('atk'));
  h += statMulRowHtml('원정 특성 · 훈장의 검', talentPer('atk'));
  h += statMulRowHtml('윤회 훈장 (누적 ' + (S.medalTotal != null ? S.medalTotal : S.medals) + ')', rebirthAtkMul() - 1);
  h += statMulRowHtml('귀속 성물', rebirthRelicSum('atk'));
  h += statRowHtml('전체 스탯 특전', (king > 1 ? '<em>×' + king.toFixed(2) + '</em>' : '—'), king > 1 ? 'mul' : 'off');
  h += statRowHtml('최종 공격력', fmt(partyAtkSum()), 'total');
  /* ② 체력 출처 */
  h += '<div class="sec-title ts-title">체력 출처</div>';
  h += statRowHtml('영웅 기본 · 레벨 · 등급', fmt(baseHp), 'base');
  h += statRowHtml('성급 · 초월 각성', '+' + fmt((withStarHp - baseHp) * hpMul()) + ' <em>×' + starHpAvg.toFixed(2) + '</em>', 'add');
  h += statMulRowHtml('파티 시너지', synSum('hp') * 1);
  h += statMulRowHtml('유물 · 생명의 성수', relicLinearValue('hp'));
  h += statRowHtml('철벽의 방패 각성', (awDefP > 0 ? ('+' + pctText(awDefP) + ' <em>×' + (1 + awDefP).toFixed(2) + '</em>') : '—'), awDefP > 0 ? 'add' : 'off');
  h += statMulRowHtml('원정 특성 · 강철의 의지', talentPer('hp'));
  h += statMulRowHtml('귀속 성물', rebirthRelicSum('hp'));
  h += statRowHtml('전체 스탯 특전', (king > 1 ? '<em>×' + king.toFixed(2) + '</em>' : '—'), king > 1 ? 'mul' : 'off');
  h += statRowHtml('최종 체력', fmt(partyHpSum()), 'total');
  /* ③ 치명타 출처 */
  h += '<div class="sec-title ts-title">치명타 출처</div>';
  h += statRowHtml('치명타 확률', '기본 5% + 유물 ' + pctText(relicCrit) + ' + 시너지 ' + pctText(synSum('crit')) + ' + 성물 ' + pctText(rebirthRelicSum('crit')) + ' → <b>' + pctText(critRate()) + '</b>', 'formula');
  h += statRowHtml('치명타 피해', '기본 160% + 유물 ' + pctText(relicLinearValue('cdmg')) + (awCritP > 0 ? (' + 각성 ' + pctText(awCritP)) : '') + ' + 특성 ' + pctText(TALENT_BY_ID.crit ? TALENT_BY_ID.crit.per * talentLv('crit') : 0) + ' + 성물 ' + pctText(rebirthRelicSum('cdmg')) + ' + 시너지 ' + pctText(synSum('cdmg')) + (kingCritDmgBonus() > 0 ? (' + 전체 특전 ' + pctText(kingCritDmgBonus())) : '') + ' → <b>×' + critDmg().toFixed(2) + '</b>', 'formula');
  /* ④ 골드 획득 배율 출처 — 실제 적용 중인 항목만 */
  h += '<div class="sec-title ts-title">골드 획득 배율 출처</div>';
  var anyGold = false;
  if (relicLinearValue('gold') > 0){ anyGold = true; h += statMulRowHtml('유물 · 황금 인장', relicLinearValue('gold')); }
  if (talentPer('gold') > 0){ anyGold = true; h += statMulRowHtml('원정 특성 · 황금의 길', talentPer('gold')); }
  if (rebirthGoldMul() > 1){ anyGold = true; h += statMulRowHtml('윤회 훈장 (누적 ' + (S.medalTotal != null ? S.medalTotal : S.medals) + ')', rebirthGoldMul() - 1); }
  if (rebirthRelicSum('gold') > 0){ anyGold = true; h += statMulRowHtml('귀속 성물', rebirthRelicSum('gold')); }
  if (king > 1){ anyGold = true; h += statRowHtml('전체 스탯 특전', '<em>×' + king.toFixed(2) + '</em>', 'mul'); }
  if (!anyGold) h += statRowHtml('적용 중인 골드 배율 항목', '없음', 'off');
  h += statRowHtml('최종 골드 배율', '×' + goldMul().toFixed(2), 'total');
  if (gemMul() > 1) h += statRowHtml('보석 획득 배율 (귀속 성물)', '×' + gemMul().toFixed(2), 'mul');
  /* 보스·던전 추가 피해 — 공격력 배율과 별도 곱연산 */
  if (bossDmgMul() > 1) h += statRowHtml('보스 · 던전 추가 피해', '+' + pctText(bossDmgMul() - 1) + (hasUnlock('bosshunter') ? ' (초월 각성 +15% · 보스 사냥꾼 +35%)' : ' (초월 각성)'), 'mul');
  h += '<p class="ts-note">💡 방치 효율 ' + Math.round(offEff * 100) + '% = 기본 방치 보상' + ((typeof OFFLINE_EVENT_ACTIVE !== 'undefined' && OFFLINE_EVENT_ACTIVE) ? ' (오픈베타 이벤트 100%)' : '') + (hasUnlock('grandbless') ? ' × 대원정의 축복 2배' : '') + ' · 공격 속도는 딜러 기준(탱커 ' + (1 / ROLE.tank.atkI).toFixed(2) + ' · 힐러 ' + (1 / ROLE.healer.atkI).toFixed(2) + '회/초)</p>';
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  h += '</div>';
  return h;
}
function showTotalStatsModal(){
  openModal(totalStatsModalHtml(), 'stats');
}


/* ---------- 2. 모집 (독립 메인 탭) ---------- */
function pityGaugeHtml(){
  var n = Math.max(0, Math.min(PITY_MAX, Math.floor(S.pity || 0)));
  var pct = Math.round((n / PITY_MAX) * 100);
  return '<div class="pity-line" data-pity="' + n + '">' + pityLineText() + '</div>'
    + '<div class="pity-gauge" role="progressbar" aria-label="100회 천장 게이지" aria-valuemin="0" aria-valuemax="' + PITY_MAX + '" aria-valuenow="' + n + '"><i style="width:' + pct + '%"></i></div>';
}

/* 모집 확률 한 줄 요약 — '신화 0.8% · 전설 5.2% · 영웅 14% · 희귀 44% · 일반 36%' (모집 탭 기본 화면 · 결과 모달 공용) */
function ratePctText(r){
  var v = (r || 0) * 100;
  if (v === 0) return '0';
  if (v >= 10) return String(Math.round(v * 10) / 10).replace(/\.0$/, '');
  return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}
function oddsChipsHtml(rates){
  var out = '';
  for (var g = 4; g >= 0; g--){
    out += '<span class="ol-chip ' + GRADE_CLS[g] + '"><i>' + GRADE_NAME[g] + '</i><b>' + ratePctText(rates[g]) + '%</b></span>';
  }
  return out;
}
function oddsLineHtml(label, rates, cls){
  return '<div class="odds-line ' + (cls || '') + '" role="group" aria-label="' + label + ' 소환 확률">'
    + '<span class="ol-lbl">' + label + '</span>' + oddsChipsHtml(rates) + '</div>';
}
function pullOddsCompactHtml(cur){
  var high = (cur !== 'gold');
  return oddsLineHtml(high ? '고급 확률' : '일반 확률', high ? RATE_GEM : RATE_GOLD, 'modal-odds');
}

function renderRecruit(){
  var el = document.getElementById('v-recruit');
  if (!el) return;
  var ownedCount = Object.keys(S.heroes.owned).length;
  var guideTen = tenPullGuideReady();
  var gc = pullCostGold(), gc10 = pullCostGold10();
  var freeReady = freePullReady();
  /* 🎟 고급 10회 최적 결제 (모집권 10장 → 모집권 1~9장 + 부족분 27보석/장 → 보석 270) */
  var t10 = (typeof highPull10Plan === 'function') ? highPull10Plan() : {mode:'gem', tickets:0, gems:270, can:(S.gems >= 270), txt:'270 보석'};
  var t1 = highPull1Plan();
  var bonusHtml = typeof bonusPullBtnHtml === 'function' ? bonusPullBtnHtml() : '';
  var h = '';
  h += '<div class="sec-title first">용병 모집<span class="cnt" id="recruitOwnedCnt">' + ownedCount + ' / ' + HEROES.length + '</span></div>';
  h += '<div class="card gc-card recruit-card">';
  /* 1) 일반 모집 (골드) */
  h += '<div class="recruit-sec"><div class="recruit-lbl"><b>일반 모집</b><span>골드</span></div>';
  h += '<div class="gc-btns two">';
  h += '<button class="btn gb" type="button" data-act="pull" data-kind="gold" data-id="1" data-cost="' + gc + '" aria-label="일반 모집 1회">일반 1회<small>' + fmtGold(gc) + '</small></button>';
  h += '<button class="btn gb" type="button" data-act="pull" data-kind="gold" data-id="10" data-cost="' + gc10 + '" aria-label="일반 모집 10회">일반 10회<small>' + fmtGold(gc10) + '</small></button>';
  h += '</div></div>';
  /* 2) 고급 모집 (보석 · 무료 · 모집권) */
  h += '<div class="recruit-sec"><div class="recruit-lbl"><b>고급 모집</b><span>보석 · 모집권</span></div>';
  h += '<div class="gc-btns two recruit-free-row" id="recruitFreeRow">';
  h += '<button id="freePullBtn" class="btn ' + (freeReady ? 'cyan has-gdot' : '') + ' gb" type="button" data-act="freePull" ' + (freeReady ? '' : 'disabled') + ' aria-label="무료 모집"><span class="dot" aria-hidden="true"></span>무료 (5분)<small id="freePullTxt" data-cd="freePull">' + (freeReady ? '지금 가능' : cdClock(freePullLeft())) + '</small></button>';
  h += bonusHtml;
  h += '</div>';
  h += '<div class="gc-btns two">';
  h += '<button id="highPull1Btn" class="btn cyan gb" type="button" data-act="pull" data-kind="gem" data-id="1" aria-label="고급 모집 1회"' + (t1.can ? '' : ' disabled') + '>고급 1회<small id="highPull1Cost">' + t1.txt + '</small></button>';
  h += '<button id="highPull10Btn" class="btn cyan gb' + (guideTen ? ' btn-guide-pulse' : '') + '" type="button" data-act="pull" data-kind="gem" data-id="10" aria-label="고급 모집 10회"' + (t10.can ? '' : ' disabled') + '>고급 10회<small id="highPull10Cost">' + t10.txt + '</small></button>';
  h += '</div>';
  h += '<button id="highPullAutoBtn" class="btn cyan gc-auto" type="button" data-act="pullAutoStart" aria-label="자동 연속 뽑기 시작"' + (t10.can ? '' : ' disabled') + '>⚡ 자동 연속<small>고급 10회 반복 · 모집권 우선</small></button>';
  h += '</div>';
  /* 🎯 100회 천장 게이지 */
  h += pityGaugeHtml();
  /* 🎲 등급별 소환 확률 + 100회 천장 규정 — 모집 탭 기본 화면에 항상 표시 (뽑기 중이 아닐 때도 한눈에) */
  h += '<div class="recruit-odds" id="recruitOdds" aria-label="등급별 소환 확률">';
  h += oddsLineHtml('고급', RATE_GEM, 'gem');
  h += oddsLineHtml('일반', RATE_GOLD, 'gold');
  h += '<p class="ro-note">🎯 고급 모집 100회째 천장: 전설 ' + Math.round(RATE_PITY[3] * 100) + '% · 신화 ' + Math.round(RATE_PITY[4] * 100) + '% 확정 · 10회 모집은 영웅 이상 1명 보장</p>';
  h += '</div>';
  /* 💎 영혼 파편 현황 (읽기 전용 요약 — 교환은 [파티 → 보유 영웅]) */
  h += '<div class="recruit-souls">' + soulPouchHtml(-1)
    + '<p class="gem-hint"><img class="soul-ico sp-ico" src="assets/gui/ic_soul_s.webp" alt="" draggable="false">영혼 파편 교환은 [파티 → 보유 영웅] 서브탭에서 할 수 있습니다.</p></div>';
  h += '</div>';
  el.innerHTML = h;
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
}

/* ---------- 3. 유물 (강화 탭 → 유물 서브탭) ---------- */
/* 상단 1줄 — 현재 유물 6종 총합 버프 요약 */
function relicSumBarHtml(){
  function val(id){
    var r = RELIC_BY_ID[id];
    if (!r) return 0;
    var lv = relicLv(id), aw = relicAwakenLv(id);
    if (r.kind === 'dr' || r.kind === 'crit') return Math.min(r.cap, r.per * lv);
    if (r.kind === 'pct' && id === 'hp') return relicLinearValue('hp') + (relicAwaken('def') ? relicAwaken('def').per * relicAwakenLv('def') : 0);   /* v1.0.15k — 철벽의 방패 각성 레벨(def) 정상 반영 */
    if (r.kind === 'cdmg') return relicLinearValue('cdmg') + (relicAwaken('crit') ? relicAwaken('crit').per * relicAwakenLv('crit') : 0);
    return relicLinearValue(id);
  }
  var h = '<div class="relic-sum" id="relicSumBar" aria-label="현재 유물 총합 버프">';
  h += '<span class="rs-lbl">유물 총합</span>';
  h += '<span>공격력 <b id="rsumAtk">+' + pctText(val('atk')) + '</b></span>';
  h += '<span>체력 <b id="rsumHp">+' + pctText(val('hp')) + '</b>' + (relicAwakenLv('def') > 0 ? '<em class="rsum-aw" title="철벽의 방패 ✨각성 ' + relicAwakenLv('def') + ' (파티 체력 +2%/각성)">✨</em>' : '') + '</span>';
  h += '<span>받피해 <b id="rsumDef">-' + pctText(val('def')) + '</b></span>';
  h += '<span>치확 <b id="rsumCrit">+' + pctText(val('crit')) + '</b></span>';
  h += '<span>치피 <b id="rsumCdmg">+' + pctText(val('cdmg')) + '</b>' + (relicAwakenLv('crit') > 0 ? '<em class="rsum-aw" title="예리한 송곳니 ✨각성 ' + relicAwakenLv('crit') + ' (치명타 피해 +2.5%/각성)">✨</em>' : '') + '</span>';   /* v1.0.15k — 다른 5개처럼 유물 자체 보너스(+%) 기준으로 통일 */
  h += '<span>골드 <b id="rsumGold">+' + pctText(val('gold')) + '</b></span>';
  h += '</div>';
  return h;
}
function renderRelics(){
  var el = document.getElementById('v-relics');
  if (!el) return;
  var h = relicSumBarHtml();
  /* 헤더 행(유물 단련 · 골드 강화 · 파티 스탯 · 현재 골드) 제거 — 6개 카드가 한 화면에 다 들어오도록 */
  for (var i = 0; i < RELICS.length; i++){
    var r = RELICS[i], lv = relicLv(r.id);
    var inf = !isFinite(r.maxLv);                /* 상한 없는 유물 — MAX 뱃지/잠금 없이 골드가 되는 대로 */
    var aw = r.awaken || null;                    /* ✨ 각성 유물(def·crit) — Lv 300 위로 각성 구간 */
    var awLv = relicAwakenLv(r.id);
    var maxed = lv >= relicMaxLv(r.id);
    var c1 = maxed ? 0 : relicCost(r.id);
    var n10 = Math.min(10, relicRemain(r.id));
    var c10 = maxed ? 0 : relicCostTotal(r.id, n10);
    var c50 = maxed ? 0 : relicCostTotal(r.id, Math.min(50, relicRemain(r.id)));
    var kR = maxed ? 0 : relicAffordableCount(r.id);
    var aStepR = maxed ? 0 : adaptiveBtnStep('relic', r.id);
    var aCostR = maxed ? 0 : relicCostTotal(r.id, Math.min(aStepR, relicRemain(r.id)));
    var aLockR = (maxed || aStepR < 1) ? ' data-locked="1" disabled' : '';
    var lock = maxed ? ' data-locked="1" disabled' : '';
    var lvText = inf ? ('Lv ' + lv + ' / ∞') : (awLv > 0 ? ('Lv ' + r.maxLv + ' ✨' + awLv) : ('Lv ' + lv + '/' + r.maxLv));
    var awBadge = (aw && lv >= r.maxLv) ? ('<span class="inf-tag awaken-tag">✨각성</span>') : '';
    h += '<div class="card relic-slim' + (maxed ? ' maxed' : '') + (inf ? ' inf' : '') + (aw ? ' awaken' : '') + '" data-relic-card="' + r.id + '">'
      + '<div class="rs-info">'
      + '<div class="rs-name"><b>' + r.name + '</b><span class="lv" id="rlLv-' + r.id + '">' + lvText + '</span>'
      + (maxed ? '<span class="maxbadge">MAX</span>' : (aw ? awBadge : (inf ? '<span class="inf-tag">무한</span>' : ''))) + '</div>'
      + '<div class="rs-val">' + r.stat + ' <b id="rlVal-' + r.id + '">' + relicValueText(r.id) + '</b>'
      + (maxed ? '<span class="max-note" id="rlNx-' + r.id + '">최대치 달성</span>' : '<span class="nx" id="rlNx-' + r.id + '">→ ' + relicNextText(r.id) + '</span>')
      + '</div>'
      + '</div>'
      + '<div class="rs-btns">'
      + '<button id="rlB1-' + r.id + '" class="btn" type="button" data-act="relic" data-id="' + r.id + '" data-mode="1" data-cost="' + c1 + '"' + lock + '><b>x1</b><span>' + (maxed ? 'MAX' : fmtGold(c1)) + '</span></button>'
      + '<button id="rlB10-' + r.id + '" class="btn" type="button" data-act="relic" data-id="' + r.id + '" data-mode="10" data-cost="' + c10 + '"' + ((maxed || relicRemain(r.id) < 10) ? ' data-locked="1" disabled' : '') + '><b>x' + '10' + '</b><span>' + (maxed ? 'MAX' : (relicRemain(r.id) < 10 ? '잔여 ' + (relicRemain(r.id)) : fmtGold(c10))) + '</span></button>'
      + '<button id="rlB50-' + r.id + '" class="btn" type="button" data-act="relic" data-id="' + r.id + '" data-mode="50" data-cost="' + c50 + '"' + ((maxed || relicRemain(r.id) < 50) ? ' data-locked="1" disabled' : '') + '><b>x' + '50' + '</b><span>' + (maxed ? 'MAX' : (relicRemain(r.id) < 50 ? '잔여 ' + (relicRemain(r.id)) : fmtGold(c50))) + '</span></button>'
      + '<button id="rlBA-' + r.id + '" class="btn' + (relicUpDotReady(r.id) ? ' has-gdot' : '') + '" type="button" data-act="relic" data-id="' + r.id + '" data-mode="adaptive" data-step="' + aStepR + '" data-cost="' + aCostR + '"' + aLockR + '><b>x' + aStepR + '</b><span>' + (maxed ? 'MAX' : (aStepR > 0 ? fmtGold(aCostR) : '골드 부족')) + '</span><span class="dot upg-dot" aria-hidden="true"></span></button>'   /* v1.0.15k — 골드 강화 🟡 옐로우닷 */
      + '<button id="rlBM-' + r.id + '" class="btn gold" type="button" data-act="relic" data-id="' + r.id + '" data-mode="max" data-cost="' + c1 + '"' + lock + '><b>' + (aw ? '✨MAX' : 'MAX') + '</b><span>' + (maxed ? 'MAX' : (aw ? '각성 한도' : (inf ? '골드 한도' : '전부'))) + '</span></button>'
      + '</div></div>';
  }
  el.innerHTML = h;
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
}

/* ---------- 4. 원정 (서브탭: 전투 · 던전 | 윤회) ---------- */
/* 원정 탭 서브탭 — 화면 상태이므로 저장하지 않고 메모리 변수에만 둔다 (기본 'main') */
var campSubTab = 'main';   /* 'main' 전투·던전 | 'unlock' 윤회 */
var CAMP_SUBTABS = [
  {id:'main',   label:'<svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-sword"/></svg>전투 · 던전'},
  {id:'unlock', label:'<img class="ct-ic ct-eye" src="assets/gui/moon_eye_icon.webp" alt="" draggable="false">윤회'}
];
function setCampSubTab(sub){
  var ok = false;
  for (var i = 0; i < CAMP_SUBTABS.length; i++) if (CAMP_SUBTABS[i].id === sub) ok = true;
  if (!ok) return false;
  campSubTab = sub;
  if (typeof renderCamp === 'function') renderCamp();
  return true;
}
/* ⚔ 전투·던전 서브탭 레드닷 — 보석 광산 또는 황금 유적 중 하나라도 입장 가능하면 표시 (하단 원정 탭 .dot 과 동일한 룬 젬) */
function campDungeonDotReady(){
  try {
    return (typeof dungeonReady === 'function' && dungeonReady())
      || (typeof gemMineReady === 'function' && gemMineReady());
  } catch (e) { return false; }
}
/* v11 — 원정 서브탭별 알림: ⚔ 전투·던전 = 던전 입장 가능 / 달의 눈 윤회 = 원정 특성에 쓸 훈장(SP) > 0 */
function campSubTabsHtml(){
  /* v1.0.15g — 2색 점 통일: 전투·던전 = 빨강(즉시 입장 광고 남음) + 금색(던전·광산 10분 쿨타임 완료) 동시 표시 · 윤회 = 빨강(원정 특성) */
  var mainRed = (typeof dungeonAdDotReady === 'function') ? dungeonAdDotReady() : false;
  var mainGold = campDungeonDotReady();
  var relicDot = (typeof talentDotReady === 'function') ? talentDotReady() : false;
  var h = '<div class="camp-subtabs subtabs-2" role="tablist" aria-label="원정 서브탭">';
  for (var i = 0; i < CAMP_SUBTABS.length; i++){
    var t = CAMP_SUBTABS[i], on = campSubTab === t.id;
    var isMain = t.id === 'main';
    var red = isMain ? mainRed : relicDot;
    var gold = isMain ? mainGold : false;
    var btnId = isMain ? ' id="campSubTabMain"' : ' id="campSubTabUnlock"';
    h += '<button' + btnId + ' class="camp-subtab ' + (on ? 'on' : '') + (red ? ' has-dot' : '') + (gold ? ' has-gdot' : '') + '" type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-act="campSubTab" data-sub="' + t.id + '">'
      + '<span class="dot" aria-hidden="true"></span><span class="dot gdot" aria-hidden="true"></span>' + t.label + '</button>';
  }
  h += '</div>';
  return h;
}

/* ===== v1.0.15 — 원정 탭 재사용 렌더 (iOS WebKit GPU 타일 드롭·합성기 크래시 대응) =====
   탭을 오갈 때마다 #v-camp 를 통째로 innerHTML 재생성(자식 전부 파괴 → 재생성 → 이미지 재디코딩 → 합성 레이어 재할당)하지 않는다.
   · 같은 서브탭이고 구조 서명(campRenderSig)이 같으면: 이미 그려 둔 노드를 그대로 두고 patchCamp() 로 숫자·문구만 국소 갱신.
   · 구조가 바뀔 때만(서브탭 전환 · 윤회/성물 · 마일스톤/던전 Tier 변화) 다시 그린다.
   · 저장 불러오기/초기화 직후처럼 DOM 을 무효화해야 할 때는 invalidateCampRender() 로 서명을 비운다. */
function campRenderSig(){
  if (campSubTab === 'unlock'){
    var sanc = '';
    try { sanc = JSON.stringify(S.sanctum || {}); } catch (e) { sanc = ''; }
    return 'u|' + (S.rebirths || 0) + '|' + (canUseTalents() ? 1 : 0) + '|' + (hasUnlock('transcend') ? 1 : 0) + '|' + sanc;
  }
  /* 전투·던전: 다음 돌파 마일스톤 · 던전 Tier · 윤회 횟수(던전 Tier 해금 조건)만 구조에 영향 */
  return 'm|' + nextMilestoneStage() + '|' + dungeonTier('gem') + '|' + dungeonTier('gold') + '|' + (S.rebirths || 0);
}
function invalidateCampRender(){
  var el = document.getElementById('v-camp');
  if (el && el.removeAttribute) el.removeAttribute('data-camp-sig');
}
function setCampText(id, txt){
  var el = document.getElementById(id);
  if (el && el.textContent !== txt) el.textContent = txt;
}
function setCampHtml(id, html){
  var el = document.getElementById(id);
  if (el && el.innerHTML !== html) el.innerHTML = html;
}
/* 귀속 성물 합산 요약 HTML — 초기 렌더와 patchCamp 가 같은 문자열을 쓴다 */
function sanctumSumHtml(){
  var ownedRelics = 0;
  for (var p = 0; p < SANCTUM_POOL.length; p++){
    if (sanctumLv(SANCTUM_POOL[p].id) > 0) ownedRelics++;
  }
  var h = '<span>성물 <b>' + ownedRelics + ' / ' + SANCTUM_POOL.length + '</b></span>'
    + (rebirthRelicSum('atk') ? '<span>공격력 <b>+' + pctText(rebirthRelicSum('atk')) + '</b></span>' : '')
    + (rebirthRelicSum('hp') ? '<span>체력 <b>+' + pctText(rebirthRelicSum('hp')) + '</b></span>' : '')
    + (rebirthRelicSum('gold') ? '<span>골드 <b>+' + pctText(rebirthRelicSum('gold')) + '</b></span>' : '')
    + (rebirthRelicSum('cdmg') ? '<span>치명타 피해 <b>+' + pctText(rebirthRelicSum('cdmg')) + '</b></span>' : '')
    + (rebirthRelicSum('crit') ? '<span>치명타 확률 <b>+' + pctText(rebirthRelicSum('crit')) + '</b></span>' : '')
    + (rebirthRelicSum('gem') ? '<span>보석 <b>+' + pctText(rebirthRelicSum('gem')) + '</b></span>' : '');
  return h;
}
/* 이미 그려진 #v-camp 안에서 자주 바뀌는 값만 국소 갱신 (노드 파괴 · innerHTML 통째 교체 0) */
function patchCamp(){
  if (campSubTab === 'main'){
    var bossStage = S.bossFail > 0 ? S.bossFail : nextBossStage(S.stage);
    var bossInfo = stageEnemyInfo(bossStage);
    setCampText('campMaxStage', '최고 Stage ' + S.maxStage);
    setCampHtml('campFieldLine', '전장 <b>Stage ' + S.stage + '</b> · ' + REGIONS[bandOf(S.stage)]);
    setCampHtml('campNextBoss', '다음 보스 <b>Stage ' + bossStage + '</b> ' + bossInfo.name + (isChapterBoss(bossStage) ? ' (챕터 대보스)' : ' (중간보스)'));
    var nextMs = nextMilestoneStage(), msRw = milestoneReward(nextMs);
    if (msRw){
      setCampText('campMileTag', 'Stage ' + nextMs);
      setCampText('campMileSub', '보석 +' + fmtExact(msRw.gems) + ' · 골드 +' + fmt(msRw.gold) + (msRw.tickets ? ' · 모집권 +' + fmtExact(msRw.tickets) : '') + ' · 최초 1회');
      setCampText('campMileProg', '돌파 ' + (S.mile || 0));
    }
    /* v1.0.15b — 카드 미리보기·< > 버튼은 선택 Tier(dungeonSelTier) 기준으로 국소 갱신 */
    var mprev = dungeonRewardPreview('gem');
    var mMax = dungeonTier('gem'), mSel = mprev.tier;
    var mNextLock = dungeonTierLocked(mMax + 1);
    setCampText('campGemTier', 'Tier ' + mprev.tier);
    setCampText('campGemSub', '10분마다 · 13초 미니 전투 · 처치 시 보석 +' + fmtExact(mprev.gems) + ' (황금 유적 보석 몫 포함)');
    setCampText('campGemNext', mSel < mMax
      ? ('다음 Tier ' + (mSel + 1) + ' · 보상 ' + fmtExact(gemMineRewardAtTier(mSel + 1)) + ' 보석 (+' + Math.round((gemMineTierMul(mSel + 1) / gemMineTierMul(mSel) - 1) * 100) + '%)')
      : (mNextLock ? 'Tier ' + (mSel + 1) + '는 윤회 1회 후 해금' : '처치 시 ' + gemMineNextTierText(mSel + 1)));
    var mPB = document.getElementById('dgPrevGem'), mNB = document.getElementById('dgNextGem');
    if (mPB && mPB.disabled !== (mSel <= 1)) mPB.disabled = (mSel <= 1);
    if (mNB && mNB.disabled !== (mSel >= mMax)) mNB.disabled = (mSel >= mMax);
    var gprev = dungeonRewardPreview('gold');
    var gMax = dungeonTier('gold'), gSel = gprev.tier;
    var gNextLock = dungeonTierLocked(gMax + 1);
    setCampText('campGoldTier', 'Tier ' + gprev.tier);
    setCampHtml('campGoldSub', '10분마다 · 13초 미니 전투 · 처치 시 +' + fmtGold(gprev.gold));
    setCampText('campGoldNext', gSel < gMax
      ? ('다음 Tier ' + (gSel + 1) + ' · 보상 ' + DUNGEON_TIER_REWARD + '배 (' + fmtGoldText(dungeonGoldRewardAtTier(gSel + 1)) + ')')
      : (gNextLock ? 'Tier ' + (gSel + 1) + '는 윤회 1회 후 해금' : '처치 시 Tier ' + (gSel + 1) + ' 해금 · 보상 ' + DUNGEON_TIER_REWARD + '배'));
    var gPB = document.getElementById('dgPrevGold'), gNB = document.getElementById('dgNextGold');
    if (gPB && gPB.disabled !== (gSel <= 1)) gPB.disabled = (gSel <= 1);
    if (gNB && gNB.disabled !== (gSel >= gMax)) gNB.disabled = (gSel >= gMax);
    setCampText('campRecCnt', S.rebirths + '회 윤회 · 보스 ' + Math.floor(S.maxStage / 10) + '회 격파');
    setCampText('campPower', fmt(combatPower()));
    setCampText('campDps', fmt(partyDps()));
    setCampText('campTickets', fmtExact(S.tickets));
    setCampText('campSouls', fmtExact(soulTotal()));
    return;
  }
  /* 윤회 서브탭 — 윤회 카드 숫자 · 특성 버튼 · 성물 합산 */
  var medals = rebirthMedalGain();
  var can = canRebirth();
  setCampText('campMedalGain', '+' + medals + ' 훈장');
  setCampHtml('campRebNeed', '필요 <b>Stage ' + REBIRTH_MIN + '</b> (현재 ' + S.maxStage + ')');
  setCampHtml('campRebMedals', '보유 훈장 <b>' + S.medals + '</b> · 누적 <b>' + S.medalTotal + ' → ' + (S.medalTotal + medals) + '</b>');
  setCampHtml('campRebBonus', '영구 효과 : 피해 <b>+' + pctText(rebirthAtkMulAt(S.medalTotal + medals) - 1) + '</b> 골드 <b>+' + pctText(rebirthGoldMulAt(S.medalTotal + medals) - 1) + '</b>');
  var rcard = document.getElementById('campRebirthCard');
  if (rcard && rcard.classList) toggleCls(rcard, 'can', can);
  var rbtn = document.getElementById('campRebirthBtn');
  if (rbtn){
    var rlbl = can ? ('윤회 · 훈장 ' + medals + '개') : ('Stage ' + REBIRTH_MIN + ' 도달 시 가능');
    if (rbtn.textContent !== rlbl) rbtn.textContent = rlbl;
    if (rbtn.disabled !== !can) rbtn.disabled = !can;
  }
  if (canUseTalents()){
    for (var ti = 0; ti < TALENTS.length; ti++){
      if (typeof patchTalentRow === 'function') patchTalentRow(TALENTS[ti].id);
    }
  }
  setCampText('talentHeadCnt', canUseTalents() ? ('보유 훈장 ' + S.medals + '개') : '윤회 3회 해금');
  setCampHtml('campSanctumSum', sanctumSumHtml());
}

function renderCamp(){
  var el = document.getElementById('v-camp');
  if (!el) return;
  var sig = campRenderSig();
  if (el.getAttribute && el.getAttribute('data-camp-sig') === sig && el.firstChild){
    /* 이미 그려 둔 원정 화면 재사용 — 숫자·문구만 국소 패치 (DOM 재생성 0) */
    patchCamp();
  } else {
    var h = campSubTabsHtml();
    if (campSubTab === 'unlock') h += campUnlockHtml();
    else h += campMainHtml();
    el.innerHTML = h;
    if (el.setAttribute) el.setAttribute('data-camp-sig', sig);
    patchCamp();
  }
  refreshAffordability();
  if (typeof resetDomCache === 'function') resetDomCache();
}

/* 서브탭 1 — 전투 · 던전: 보스 원정(재도전) + 최초 돌파 보상 + 10분 던전 2종 + 전투 기록 */
function campMainHtml(){
  var h = '';
  var st = bossButtonState();
  var bossStage = S.bossFail > 0 ? S.bossFail : nextBossStage(S.stage);
  var bossInfo = stageEnemyInfo(bossStage);

  /* 보스 원정 */
  h += '<div class="card camp-card">';
  h += '<div class="camp-head"><b>보스 원정</b><span class="cnt" id="campMaxStage">최고 Stage ' + S.maxStage + '</span></div>';
  h += '<div class="camp-inline">'
    + '<span id="campFieldLine">전장 <b>Stage ' + S.stage + '</b> · ' + REGIONS[bandOf(S.stage)] + '</span>'
    + '<span id="campNextBoss">다음 보스 <b>Stage ' + bossStage + '</b> ' + bossInfo.name + (isChapterBoss(bossStage) ? ' (챕터 대보스)' : ' (중간보스)') + '</span>'
    + '</div>';
  /* 보스 교전 중에는 '교전 중…' 배지 대신 누를 수 있는 '보스 포기'(bossAbandon) 버튼으로 활성화 */
  var fighting = (st.mode === 'fighting');
  var btnLabel = fighting ? '보스 포기' : (st.mode === 'dungeon' ? '던전 전투 중…' : (st.mode === 'retry' ? '보스 재도전' : (st.mode === 'advance' ? (S.stage + 1) + ' 스테이지 도전' : '자동 진행 중')));
  var btnDis = (st.mode === 'hidden' || st.mode === 'dungeon') ? 'disabled' : '';
  var btnAct = fighting ? 'bossAbandon' : 'bossChallenge';
  h += '<button id="campBossBtn" class="btn crimson camp-btn' + (fighting ? ' boss-abandon' : '') + '" type="button" data-act="' + btnAct + '" ' + btnDis + '>'
    + btnLabel + '</button>';
  h += '</div>';

  /* 최초 돌파 마일스톤 */
  var nextMs = nextMilestoneStage();
  var msRw = milestoneReward(nextMs);
  if (msRw){
    h += '<div class="card camp-slim mile-slim">'
      + '<div class="cs-info"><b>최초 돌파 보상 <span class="tier-tag" id="campMileTag">Stage ' + nextMs + '</span></b>'
      + '<span class="sub" id="campMileSub">보석 +' + fmtExact(msRw.gems) + ' · 골드 +' + fmt(msRw.gold) + (msRw.tickets ? ' · 모집권 +' + fmtExact(msRw.tickets) : '') + ' · 최초 1회</span></div>'
      + '<span class="mile-prog" id="campMileProg">돌파 ' + (S.mile || 0) + '</span>'
      + '</div>';
  }

  /* 보석 광산 — 10분 쿨타임, Tier 단계 미니 전투 (v12: 버튼·진행바에 id 로 실시간 카운트다운 패치) */
  var mineSt = dungeonCardState('gem');
  var mineReady = mineSt.ready;
  var mprev = dungeonRewardPreview('gem');
  var mMax = dungeonTier('gem'), mSel = mprev.tier;
  var mNextLock = dungeonTierLocked(mMax + 1);
  h += '<div id="dgCardGem" class="card camp-slim dg-card gem-dg' + (mineReady ? ' has-gdot' : '') + '">'
    + '<span class="dot" aria-hidden="true"></span>'
    + '<div class="cs-info"><b>보석 광산 <span class="tier-ctrl"><button id="dgPrevGem" class="tier-nav" type="button" data-act="dgTier" data-kind="gem" data-dir="-1" aria-label="보석 광산 한 단계 낮은 티어"' + (mSel <= 1 ? ' disabled' : '') + '>&lt;</button><span class="tier-tag" id="campGemTier">Tier ' + mprev.tier + '</span><button id="dgNextGem" class="tier-nav" type="button" data-act="dgTier" data-kind="gem" data-dir="1" aria-label="보석 광산 한 단계 높은 티어"' + (mSel >= mMax ? ' disabled' : '') + '>&gt;</button></span></b>'
    + '<span class="sub" id="campGemSub">10분마다 · 13초 미니 전투 · 처치 시 보석 +' + fmtExact(mprev.gems) + ' (황금 유적 보석 몫 포함)</span>'
    + '<span class="sub dg-next" id="campGemNext">' + (mSel < mMax
        ? ('다음 Tier ' + (mSel + 1) + ' · 보상 ' + fmtExact(gemMineRewardAtTier(mSel + 1)) + ' 보석 (+' + Math.round((gemMineTierMul(mSel + 1) / gemMineTierMul(mSel) - 1) * 100) + '%)')
        : (mNextLock ? 'Tier ' + (mSel + 1) + '는 윤회 1회 후 해금' : '처치 시 ' + gemMineNextTierText(mSel + 1))) + '</span>'
    + '<span class="sub dg-countdown" id="dgCooldownGem">' + (mineSt.inDungeon ? '전투 중' : mineSt.ready ? '입장 가능' : '남은 시간 ' + cdClock(mineSt.left)) + '</span></div>'
    + '<button id="dgBtnGem" class="btn cyan cs-btn" type="button" data-act="gemMine" data-cd="gemMine" ' + (mineSt.disabled ? 'disabled' : '') + '>'
    + mineSt.txt + '</button>'
    + '<div class="dg-prog" aria-hidden="true"><i id="dgProgGem" style="width:' + mineSt.prog + '%"></i></div>'
    + (typeof instantDgBtnHtml === 'function' ? instantDgBtnHtml('gem', mineSt) : '')   /* 🎬 광고 보고 즉시 입장 */
    + '</div>';

  /* 황금 유적 — 10분 쿨타임, Tier 단계 미니 전투 */
  var goldSt = dungeonCardState('gold');
  var ready = goldSt.ready;
  var gprev = dungeonRewardPreview('gold');
  var gMax = dungeonTier('gold'), gSel = gprev.tier;
  var gNextLock = dungeonTierLocked(gMax + 1);
  h += '<div id="dgCardGold" class="card camp-slim dg-card gold-dg' + (ready ? ' has-gdot' : '') + '">'
    + '<span class="dot" aria-hidden="true"></span>'
    + '<div class="cs-info"><b>황금 유적 <span class="tier-ctrl"><button id="dgPrevGold" class="tier-nav" type="button" data-act="dgTier" data-kind="gold" data-dir="-1" aria-label="황금 유적 한 단계 낮은 티어"' + (gSel <= 1 ? ' disabled' : '') + '>&lt;</button><span class="tier-tag" id="campGoldTier">Tier ' + gprev.tier + '</span><button id="dgNextGold" class="tier-nav" type="button" data-act="dgTier" data-kind="gold" data-dir="1" aria-label="황금 유적 한 단계 높은 티어"' + (gSel >= gMax ? ' disabled' : '') + '>&gt;</button></span></b>'
    + '<span class="sub" id="campGoldSub">10분마다 · 13초 미니 전투 · 처치 시 +' + fmtGold(gprev.gold) + '</span>'
    + '<span class="sub dg-next" id="campGoldNext">' + (gSel < gMax
        ? ('다음 Tier ' + (gSel + 1) + ' · 보상 ' + DUNGEON_TIER_REWARD + '배 (' + fmtGoldText(dungeonGoldRewardAtTier(gSel + 1)) + ')')
        : (gNextLock ? 'Tier ' + (gSel + 1) + '는 윤회 1회 후 해금' : '처치 시 Tier ' + (gSel + 1) + ' 해금 · 보상 ' + DUNGEON_TIER_REWARD + '배')) + '</span>'
    + '<span class="sub dg-countdown" id="dgCooldownGold">' + (goldSt.inDungeon ? '전투 중' : goldSt.ready ? '입장 가능' : '남은 시간 ' + cdClock(goldSt.left)) + '</span></div>'
    + '<button id="dgBtnGold" class="btn gold cs-btn" type="button" data-act="dungeon" data-cd="dungeon" ' + (goldSt.disabled ? 'disabled' : '') + '>'
    + goldSt.txt + '</button>'
    + '<div class="dg-prog" aria-hidden="true"><i id="dgProgGold" style="width:' + goldSt.prog + '%"></i></div>'
    + (typeof instantDgBtnHtml === 'function' ? instantDgBtnHtml('gold', goldSt) : '')   /* 🎬 광고 보고 즉시 입장 */
    + '</div>';
  h += '<p class="gem-hint">💡 보석: 광산·보스·최초 돌파 / 골드: 유적 (실패 시 피해 비례 보상)</p>';

  /* 전투 기록 요약 (윤회는 [윤회 · 특전] 서브탭 · 초기화는 ⚙️ 설정) — 카드 안에는 기록 숫자만 */
  h += '<div class="card camp-card">'
    + '<div class="camp-head"><b>전투 기록</b><span class="cnt" id="campRecCnt">' + S.rebirths + '회 윤회 · 보스 ' + Math.floor(S.maxStage / 10) + '회 격파</span></div>'
    + '<div class="camp-inline">'
    + '<span>전투력 <b id="campPower">' + fmt(combatPower()) + '</b></span>'
    + '<span>초당 피해 <b id="campDps">' + fmt(partyDps()) + '</b></span>'
    + '<span>모집권 <b id="campTickets">' + fmtExact(S.tickets) + '</b></span>'
    + '<span>영혼 파편 <b id="campSouls">' + fmtExact(soulTotal()) + '</b></span>'
    + '</div>'
    + '</div>';
  /* 1번 서브탭(전투 · 던전) 끝 — 수동/빠른 저장 버튼 삭제 (자동 저장 · 클라우드 자동 동기화만 사용) */
  return h;
}

/* 윤회(환생) 카드 — [달의 눈 윤회 · 특전] 서브탭 상단 */
function rebirthCardHtml(){
  var h = '';
  var medals = rebirthMedalGain();
  var can = canRebirth();
  h += '<div id="campRebirthCard" class="card camp-card rebirth-card ' + (can ? 'can' : '') + '">'
    + '<div class="camp-head"><b>윤회</b><span class="lv">모래시계 뒤집기</span><span class="medal-gain" id="campMedalGain">+' + medals + ' 훈장</span></div>'
    + '<div class="camp-inline">'
    + '<span id="campRebNeed">필요 <b>Stage ' + REBIRTH_MIN + '</b> (현재 ' + S.maxStage + ')</span>'
    + '<span id="campRebMedals">보유 훈장 <b>' + S.medals + '</b> · 누적 <b>' + S.medalTotal + ' → ' + (S.medalTotal + medals) + '</b></span>'
    + '<span id="campRebBonus">영구 효과 : 피해 <b>+' + pctText(rebirthAtkMulAt(S.medalTotal + medals) - 1) + '</b> 골드 <b>+' + pctText(rebirthGoldMulAt(S.medalTotal + medals) - 1) + '</b></span>'
    + '<span id="campRebMileHint" class="camp-mile-hint">💰 이미 돌파한 5·10·15… 재도달 시 돌파 골드 100% 재지급</span>'
    + '</div>'
    + '<div class="kept-rows">'
    + '<p class="kept-row keep-row"><span class="keep">✅ 유지</span> 영웅·성급·성물·특성·보석·특전·던전Tier</p>'
    + '<p class="kept-row reset-row"><span class="reset">🔄 초기화</span> 영웅Lv·유물·궁극기·스테이지(' + fastStartStage() + '부터)·골드</p>'
    + '</div>'
    + '<button id="campRebirthBtn" class="btn gold camp-btn" type="button" data-act="rebirthAsk" ' + (can ? '' : 'disabled') + '>' + (can ? '윤회 · 훈장 ' + medals + '개' : 'Stage ' + REBIRTH_MIN + ' 도달 시 가능') + '</button>'
    + '</div>';
  return h;
}

/* 서브탭 2(윤회)에 함께 표시 — 원정 특성 5종 + 귀속 성물 보관함(2열 컴팩트 카드 10종) */
function campRelicHtml(){
  var h = '';

  /* 원정 특성 (환생 3회 해금) */
  h += '<div class="sec-title talent-head">원정 특성<span class="cnt" id="talentHeadCnt">' + (canUseTalents() ? ('보유 훈장 ' + S.medals + '개') : '윤회 3회 해금') + '</span></div>';
  if (canUseTalents()) h += '<p class="gem-hint talent-hint">💡 훈장을 써도 누적 훈장 배율(피해·골드)은 유지</p>';
  if (!canUseTalents()){
    h += '<div class="card camp-slim locked-card"><div class="cs-info"><b>잠김 — 원정 특성</b><span class="sub">윤회 3회를 달성하면 훈장으로 영구 특성을 찍을 수 있습니다.</span></div></div>';
  } else {
    for (var t = 0; t < TALENTS.length; t++){
      var tl = TALENTS[t], tlv = talentLv(tl.id), tmax = talentMaxLv(tl.id);
      var tMaxed = tlv >= tmax;
      var tcst = tMaxed ? 0 : talentCost(tl.id);
      h += '<div class="card camp-slim talent-slim' + (tMaxed ? ' maxed' : '') + '" data-talent-row="' + tl.id + '">'
        + '<div class="cs-info"><b>' + tl.name + ' <span class="lv" id="talLv-' + tl.id + '">Lv ' + tlv + '/' + tmax + '</span></b>'
        + '<span class="sub">' + tl.stat + ' +' + pctText(tl.per) + '/Lv' + (tl.cap ? ' (최대 ' + pctText(tl.cap) + ')' : '') + '</span></div>'
        + '<button id="talBtn-' + tl.id + '" class="btn gold small" type="button" data-act="talent" data-id="' + tl.id + '" data-cost-kind="medal" data-cost="' + tcst + '"' + (tMaxed ? ' data-locked="1" disabled' : '') + '>'
        + (tMaxed ? 'MAX' : '훈장 ' + tcst) + '</button>'
        + '</div>';
    }
  }

  /* 귀속 성물 보관함 (윤회 제단 · 성물 소환) — 하단 배치 */
  h += '<div class="sec-title">귀속 성물 보관함<span class="cnt">윤회 제단 · 성물 소환</span></div>';
  h += '<div class="sanctum-grid">';
  for (var p = 0; p < SANCTUM_POOL.length; p++){
    var sr = SANCTUM_POOL[p], slv = sanctumLv(sr.id);
    var rc = SANCTUM_RARITIES[sr.rarity];
    h += '<div class="sanctum-card ' + (slv > 0 ? 'on' : 'off') + '" style="--sc:' + rc.color + '">'
      + '<div class="sc-top"><span class="sanctum-ico">' + sanctumIcon(sr.id) + '</span>'
      + '<span class="sc-name"><b>' + sr.name + '</b><em>' + (slv > 0 ? 'Lv ' + slv : '미보유') + '</em></span>'
      + '<span class="sanctum-badge">' + rc.name + '</span></div>'
      + '<span class="sc-desc">' + (slv > 0 ? sr.desc : '미보유 · 성물 소환으로 획득') + '</span>'
      + '</div>';
  }
  h += '</div>';
  h += '<div class="camp-inline sanctum-sum" id="campSanctumSum">' + sanctumSumHtml() + '</div>';
  return h;
}

/* 서브탭 2 — 달의 눈 윤회: 윤회 실행 카드 + 원정 특성 · 귀속 성물 보관함 + 윤회 특전 로드맵 */
function campUnlockHtml(){
  var h = '';
  /* 윤회 실행 카드 */
  h += rebirthCardHtml();
  /* 원정 특성 · 귀속 성물 보관함 */
  h += campRelicHtml();
  var rbNow = S.rebirths || 0;
  var nu = nextUnlock();
  var nuRemain = unlockRemain();
  h += '<div class="sec-title">윤회 특전<span class="cnt">' + rbNow + '회 윤회' + (nu ? ' · 다음 해금까지 ' + nuRemain + '회 남음' : ' · 전부 해금') + '</span></div>';
  h += '<div class="card camp-card unlock-card">';
  h += '<div class="camp-inline unlock-progress">'
    + (nu
      ? '<span>현재 <b>' + rbNow + '회</b> 윤회</span><span>다음 목표 <b>' + nu.name + '</b> (' + nu.need + '회)</span><span>남은 윤회 <b>' + nuRemain + '회</b></span>'
      : '<span>현재 <b>' + rbNow + '회</b> 윤회 — 모든 윤회 특전 획득!</span>')
    + '</div>';
  for (var u = 0; u < REBIRTH_UNLOCKS.length; u++){
    var un = REBIRTH_UNLOCKS[u];
    var got = hasUnlock(un.id);
    var isNext = !!(nu && nu.id === un.id);
    h += '<div class="unlock-row ' + (got ? 'on' : (isNext ? 'next' : 'off')) + '">'
      + '<span class="unlock-flag">' + (got ? '해금' : (isNext ? ('D-' + nuRemain) : (un.need + '회'))) + '</span>'
      + '<span class="unlock-txt"><b>' + un.name + ' <em class="unlock-need">윤회 ' + un.need + '회</em></b><span>' + un.desc + '</span></span>'
      + '</div>';
  }
  h += '<p class="gem-hint">' + (nu ? ('다음 해금 목표: 윤회 ' + nu.need + '회 — ' + nu.name + ' · 남은 윤회 ' + nuRemain + '회') : '모든 윤회 특전을 획득했습니다!') + '</p>';
  h += '</div>';
  return h;
}

/* ===== ⚙️ 설정 모달 — 💾 단일 세이브 · 세이브 코드 백업 섹션 (2026-12-22 1슬롯 통합) ===== */
function saveSlotLabel(n){
  var sm = slotSummary(n);
  if (!sm.exists) return '새 회차';
  return 'Stage ' + fmt(sm.stage) + ' · 윤회 ' + sm.rebirths + '회';
}
function saveSectionHtml(){
  var sm = slotSummary(1);
  var h = '<div class="set-saves">';
  h += '<div class="set-sec-title">💾 세이브<small>단일 세이브 · 자동 저장</small></div>';
  h += '<div class="set-single-save" id="singleSaveCard">'
    + '<span class="sss-txt"><span class="sss-line">' + (sm.exists ? ('Stage ' + fmt(sm.stage) + ' · 최고 Stage ' + fmt(sm.maxStage) + ' · 윤회 ' + sm.rebirths + '회') : '새 회차') + '</span><br>'
    + '진행 상황은 자동 저장됩니다 · 데브 서버는 왼쪽 🛠️ DEV 버튼에서 스냅샷을 불러옵니다</span></div>';
  h += '<div class="set-sec-title">📦 세이브 코드 백업<small>다른 기기로 옮기거나 되돌릴 때</small></div>';
  h += '<div class="save-backup-row">'
    + '<button class="btn small" type="button" data-act="exportSave">📤 코드 내보내기</button>'
    + '<button class="btn small" type="button" data-act="importSaveAsk">📥 코드 불러오기</button>'
    + '</div>';
  /* v1.0.5 — 세이브 백업 · 홈 화면 추가 안내 */
  h += '<div class="save-backup-note">'
    + '<p>⚠️ ' + SAVE_BACKUP_TIP + '</p>'
    + '<p>' + HOME_SCREEN_TIP + '</p>'
    + '</div>';
  if (_saveUi.exportCode){
    h += '<div class="save-code-wrap">';
    h += '<textarea class="save-code-box" id="saveCodeBox" readonly rows="3" data-act="selectSaveCode" aria-label="내보낸 세이브 코드">' + escHtmlText(_saveUi.exportCode) + '</textarea>';
    h += '<div class="save-code-foot"><span>' + escHtmlText(_saveUi.exportMsg || '아래 코드를 복사해 보관하십시오') + '</span>'
       + '<button class="btn small gold" type="button" data-act="copySaveCode">복사</button></div>';
    h += '</div>';
  }
  if (_saveUi.importOpen){
    h += '<div class="save-import-wrap">';
    h += '<textarea class="save-code-box" id="saveImportBox" rows="3" placeholder="CA1:... 세이브 코드를 여기에 붙여넣으십시오" aria-label="불러올 세이브 코드">' + escHtmlText(_saveUi.importText || '') + '</textarea>';
    if (_saveUi.importMsg) h += '<div class="save-msg' + (_saveUi.importErr ? ' err' : '') + '">' + escHtmlText(_saveUi.importMsg) + '</div>';
    h += '<div class="save-code-foot"><span>현재 세이브에 덮어씁니다</span>'
       + '<button class="btn small" type="button" data-act="importSaveCancel">취소</button>'
       + '<button class="btn small gold" type="button" data-act="importSaveGo">불러오기</button></div>';
    h += '</div>';
  }
  /* v1.0.15i — 🗑️ 기록 초기화 복구 (1슬롯 통합 이후 사라졌던 초기화 진입점 · 📦 세이브 코드 백업 섹션 아래) */
  h += '<div class="save-backup-row">'
    + '<button class="btn small crimson" type="button" data-act="resetAsk">🗑️ 기록 초기화</button>'
    + '</div>';
  h += '</div>';
  return h;
}

/* ============================================================================
   v12 — 강화 연타 경량 패치 (innerHTML 통째 재생성 제거)
   · 레벨업 · 유물 · 궁극기 · 특성 강화는 구조가 바뀌지 않으므로, 해당 카드의
     숫자·비용·버튼 disabled/텍스트만 국소 갱신한다. 카드 자체와 <img> 노드는 재파괴하지 않는다.
   · 구조가 바뀌는 경우(상한 MAX 도달 · 첫 레벨업으로 레벨 초기화 버튼 등장 · 승급 · 편성 · 탭 전환)만
     호출부(handleAct)가 markPanelDirty() 로 전체 렌더를 다시 그린다.
   ============================================================================ */
var _v12PatchStats = { relic:0, ult:0, talent:0, heroSlot:0, heroModal:0, fullFallback:0 };

function isLiveDom(el){ return !!(el && typeof el.getElementsByTagName === 'function'); }
function setNodeText(el, txt){ if (el && el.textContent !== txt) el.textContent = txt; }
function setNodeHtml(el, html){ if (el && el.innerHTML !== html) el.innerHTML = html; }

/* 버튼 하나의 data-cost · data-step · locked · <b>/<span>/<small> 텍스트만 갱신 */
function patchCostBtn(el, st){
  if (!el || !st) return;
  if (st.cost != null){
    var cs = String(st.cost);
    if (el.getAttribute('data-cost') !== cs) el.setAttribute('data-cost', cs);
  }
  if (st.step != null){
    var ss = String(st.step);
    if (el.getAttribute('data-step') !== ss) el.setAttribute('data-step', ss);
  }
  if (st.locked){
    if (el.getAttribute('data-locked') !== '1') el.setAttribute('data-locked', '1');
    if (el.disabled !== true) el.disabled = true;
  } else if (el.getAttribute('data-locked') === '1'){
    if (typeof el.removeAttribute === 'function') el.removeAttribute('data-locked');
    if (el.disabled !== false) el.disabled = false;
  }
  if (st.text != null && el.childNodes && el.childNodes.length){
    for (var ci = 0; ci < el.childNodes.length; ci++){
      var tn = el.childNodes[ci];
      if (tn && tn.nodeType === 3 && /\S/.test(tn.textContent)){
        if (tn.textContent !== st.text) tn.textContent = st.text;
        break;
      }
    }
  }
  if (st.b != null && typeof el.querySelector === 'function'){
    var bEl = el.querySelector('b');
    if (bEl && bEl.textContent !== st.b) bEl.textContent = st.b;
  }
  if (st.span != null && typeof el.querySelector === 'function'){
    /* v1.0.15 PC 레벨업 글자 겹침 수정 — 파티 카드 버튼은 <small> 안에 fmtGold() 의 <span class="gcoin"> …
       가 들어 있어, 예전 querySelector('span') 는 그 gcoin 스팬 자체를 잡아 그 안에 다시 gcoin+숫자를 박았다
       ("24.8G" 두 겹 겹침). span.cost → small → (유물 x1 버튼의) span 순으로 정확히 비용 래퍼만 고른다. */
    var sEl = el.querySelector('span.cost') || el.querySelector('small') || el.querySelector('span');
    if (sEl && sEl.getAttribute('data-gh') !== st.span){
      /* fmtGold() 는 커스텀 금화 아이콘(.gcoin) HTML 을 포함한다 — HTML 로 교체, 일반 문자열은 textContent */
      if (String(st.span).indexOf('<span class="gcoin"') === 0) sEl.innerHTML = st.span;
      else sEl.textContent = st.span;
      sEl.setAttribute('data-gh', st.span);
    }
  }
}

/* ---------- 유물 탭 ---------- */
function patchRelicCard(id){
  var r = RELIC_BY_ID[id]; if (!r) return false;
  if (!document.querySelector('[data-relic-card="' + id + '"]')) return false;
  var lv = relicLv(id), inf = !isFinite(r.maxLv), maxed = relicMaxed(id), aw = r.awaken || null, awLv = relicAwakenLv(id);
  var n10 = Math.min(10, relicRemain(id));
  var c1 = maxed ? 0 : relicCost(id);
  var c10 = maxed ? 0 : relicCostTotal(id, n10);
  var c50 = maxed ? 0 : relicCostTotal(id, Math.min(50, relicRemain(id)));
  var aStep = maxed ? 0 : adaptiveBtnStep('relic', id);
  var aCost = maxed ? 0 : relicCostTotal(id, Math.min(aStep, relicRemain(id)));
  setNodeText(document.getElementById('rlLv-' + id), inf ? ('Lv ' + lv + ' / ∞') : (awLv > 0 ? ('Lv ' + r.maxLv + ' ✨' + awLv) : ('Lv ' + lv + '/' + r.maxLv)));
  setNodeText(document.getElementById('rlVal-' + id), relicValueText(id));
  setNodeText(document.getElementById('rlNx-' + id), maxed ? '최대치 달성' : ('→ ' + relicNextText(id)));
  patchCostBtn(document.getElementById('rlB1-' + id), { cost: c1, locked: maxed, span: maxed ? 'MAX' : fmtGold(c1) });
  patchCostBtn(document.getElementById('rlB10-' + id), { cost: c10, locked: (maxed || relicRemain(id) < 10), b: 'x' + '10', span: maxed ? 'MAX' : (relicRemain(id) < 10 ? '잔여 ' + (relicRemain(id)) : fmtGold(c10)) });
  patchCostBtn(document.getElementById('rlB50-' + id), { cost: c50, locked: (maxed || relicRemain(id) < 50), b: 'x' + '50', span: maxed ? 'MAX' : (relicRemain(id) < 50 ? '잔여 ' + (relicRemain(id)) : fmtGold(c50)) });
  patchCostBtn(document.getElementById('rlBA-' + id), { cost: aCost, step: aStep, locked: (maxed || aStep < 1), b: 'x' + aStep, span: maxed ? 'MAX' : (aStep > 0 ? fmtGold(aCost) : '골드 부족') });
  patchCostBtn(document.getElementById('rlBM-' + id), { cost: c1, locked: maxed, b: aw ? '✨MAX' : 'MAX', span: maxed ? 'MAX' : (aw ? '각성 한도' : (inf ? '골드 한도' : '전부')) });
  var awTag = document.querySelector('[data-relic-card="' + id + '"] .awaken-tag');
  if (awTag) setNodeText(awTag, '✨각성');
  _v12PatchStats.relic++;
  return true;
}
function patchRelicsPanel(){
  var ok = true;
  for (var i = 0; i < RELICS.length; i++) ok = patchRelicCard(RELICS[i].id) && ok;
  if (ok && typeof refreshAffordability === 'function') refreshAffordability();
  return ok;
}

/* ---------- 파티 탭 (출전 3인 슬롯 · 스펙 바 · 용병 목록 Lv) ---------- */
function patchPartySlot(role, id){
  var hero = HERO_BY_ID[id], o = hero && S.heroes.owned[id];
  if (!hero || !o) return false;
  if (!document.querySelector('[data-slot-id="' + id + '"]')) return false;
  var maxed = heroLv(id) >= LV_MAX;
  var c1 = maxed ? 0 : lvCost(id), c10 = maxed ? 0 : lvCostTotal(id, 10), c50 = maxed ? 0 : lvCostTotal(id, 50);
  var kA = maxed ? 0 : lvAffordableCount(id);
  var aqp = heroAdaptiveQuote(id);   /* v1.0.17b — 경량 패치도 같은 견적 */
  var aStep = maxed ? 0 : aqp.n;
  var aCost = maxed ? 0 : aqp.cost;
  setNodeHtml(document.getElementById('psMeta-' + id), partySlotMetaHtml(id));
  setNodeText(document.getElementById('psAtk-' + id), fmt(heroAtkFinal(id)));
  setNodeText(document.getElementById('psHp-' + id), fmt(heroHpFinal(id)));
  patchCostBtn(document.getElementById('psB1-' + id), { cost: c1, locked: maxed, span: maxed ? 'MAX' : fmtGold(c1) });
  patchCostBtn(document.getElementById('psB10-' + id), { cost: c10, locked: (maxed || LV_MAX - heroLv(id) < 10), span: maxed ? 'MAX' : (LV_MAX - heroLv(id) < 10 ? '잔여 ' + (LV_MAX - heroLv(id)) : fmtGold(c10)) });
  if (document.getElementById('psB50-' + id)) patchCostBtn(document.getElementById('psB50-' + id), { cost: c50, locked: (maxed || LV_MAX - heroLv(id) < 50), span: maxed ? 'MAX' : (LV_MAX - heroLv(id) < 50 ? '잔여 ' + (LV_MAX - heroLv(id)) : fmtGold(c50)) });
  patchCostBtn(document.getElementById('psBA-' + id), { cost: aCost, step: aStep, locked: (maxed || aStep < 1), text: '+' + aStep, span: maxed ? 'MAX' : (aStep > 0 ? fmtGold(aCost) : '골드 부족') });
  patchCostBtn(document.getElementById('psBM-' + id), { cost: c1, locked: maxed, span: maxed ? 'MAX' : (kA > 0 ? ('+' + kA) : '0') });
  _v12PatchStats.heroSlot++;
  return true;
}
function patchPartyPanels(){
  var ok = true;
  for (var i = 0; i < ROLE_ORDER.length; i++){
    var role = ROLE_ORDER[i], id = S.heroes.party[role];
    ok = patchPartySlot(role, id) && ok;
  }
  if (ok){
    setNodeText(document.getElementById('pspecAtk'), fmt(partyAtkSum()));
    setNodeText(document.getElementById('pspecHp'), fmt(partyHpSum()));
    setNodeText(document.getElementById('partyPowerCnt'), '전투력 ' + fmt(combatPower()));
    if (typeof refreshAffordability === 'function') refreshAffordability();
  }
  return ok;
}
function patchHeroRoster(id){
  var o = S.heroes.owned[id]; if (!o) return;
  setNodeText(document.getElementById('hcLv-' + id), 'Lv ' + heroLv(id));
}

/* ---------- 스킬 탭 (파티 궁극기 3종) ---------- */
function patchUltCard(id){
  var u = ULT_BY_ID[id]; if (!u) return false;
  var card = document.querySelector('[data-ult-id="' + id + '"]');
  if (!card) return false;
  var lv = S.ults[id] || 1;
  var cd = u.cd * ultCdMul(), cost = ultCost(id);
  var maxLv = ultMaxLv(id), maxed = lv >= maxLv;
  var n10 = Math.min(10, maxLv - lv);
  var c10 = maxed ? 0 : ultCostTotal(id, n10);
  var c50 = maxed ? 0 : ultCostTotal(id, Math.min(50, maxLv - lv));
  var aStep = maxed ? 0 : adaptiveBtnStep('ult', id);
  var aCost = maxed ? 0 : ultCostTotal(id, aStep);
  var valueLine = (id === 'heal') ? ('체력 ' + pctText(u.healPct + (u.healPer || 0) * (lv - 1)) + ' 회복')
                                  : ('위력 ' + Math.round((u.dmg + u.dmgPer * (lv - 1)) * 100) + '%');
  setNodeText(document.getElementById('ultLv-' + id), 'Lv ' + lv + (isFinite(maxLv) ? '/' + maxLv : ''));
  setNodeText(document.getElementById('ultVal-' + id), '쿨 ' + cd.toFixed(1) + '초 · ' + valueLine);
  var descEl = card.querySelector('.ult-desc');
  if (descEl) setNodeText(descEl, ultDescText(u, lv));
  patchCostBtn(document.getElementById('ultB1-' + id), { cost: (maxed ? 0 : cost), locked: maxed, span: maxed ? 'MAX' : fmtGold(cost) });
  patchCostBtn(document.getElementById('ultB10-' + id), { cost: c10, locked: (maxed || maxLv - lv < 10), span: maxed ? 'MAX' : (maxLv - lv < 10 ? '잔여 ' + (maxLv - lv) : fmtGold(c10)) });
  patchCostBtn(document.getElementById('ultB50-' + id), { cost: c50, locked: (maxed || maxLv - lv < 50), span: maxed ? 'MAX' : (maxLv - lv < 50 ? '잔여 ' + (maxLv - lv) : fmtGold(c50)) });
  patchCostBtn(document.getElementById('ultBA-' + id), { cost: aCost, step: aStep, locked: (maxed || aStep < 1), b: '+' + aStep, span: maxed ? 'MAX' : (aStep > 0 ? fmtGold(aCost) : '골드 부족') });
  patchCostBtn(document.getElementById('ultBM-' + id), { cost: (maxed ? 0 : cost), locked: maxed, span: maxed ? 'MAX' : '가능' });
  toggleCls(card, 'maxed', maxed);
  _v12PatchStats.ult++;
  return true;
}
function patchUltsPanel(){
  var ok = true;
  for (var i = 0; i < ULTS.length; i++) ok = patchUltCard(ULTS[i].id) && ok;
  if (ok && typeof refreshAffordability === 'function') refreshAffordability();
  return ok;
}

/* ---------- 원정 → 특성·성물 탭 (원정 특성 5종) ---------- */
function patchTalentRow(id){
  var tl = TALENT_BY_ID[id]; if (!tl) return false;
  var row = document.querySelector('[data-talent-row="' + id + '"]');
  if (!row) return false;
  var tlv = talentLv(id), tmax = talentMaxLv(id), tMaxed = tlv >= tmax;
  var tcst = tMaxed ? 0 : talentCost(id);
  setNodeText(document.getElementById('talLv-' + id), 'Lv ' + tlv + '/' + tmax);
  var btn = document.getElementById('talBtn-' + id);
  if (btn){
    var lbl = tMaxed ? 'MAX' : '훈장 ' + tcst;
    if (btn.textContent !== lbl) btn.textContent = lbl;
    var cs = String(tcst);
    if (btn.getAttribute('data-cost') !== cs) btn.setAttribute('data-cost', cs);
    if (tMaxed){
      if (btn.getAttribute('data-locked') !== '1') btn.setAttribute('data-locked', '1');
      if (btn.disabled !== true) btn.disabled = true;
    } else if (btn.getAttribute('data-locked') === '1'){
      if (typeof btn.removeAttribute === 'function') btn.removeAttribute('data-locked');
      if (btn.disabled !== false) btn.disabled = false;
    }
  }
  toggleCls(row, 'maxed', tMaxed);
  setNodeText(document.getElementById('talentHeadCnt'), canUseTalents() ? ('보유 훈장 ' + S.medals + '개') : '윤회 3회 해금');
  if (typeof refreshAffordability === 'function') refreshAffordability();
  _v12PatchStats.talent++;
  return true;
}
