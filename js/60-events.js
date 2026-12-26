/* ===== 60-events : 입력 처리 · 모달 흐름 · 이탈 저장 ===== */
function nodeAct(node){
  var n = node, guard = 0;
  while (n && guard < 14){
    if (n.getAttribute){
      var a = n.getAttribute('data-act');
      if (a) return n;
    }
    n = n.parentNode; guard++;
  }
  return null;
}

/* v14 — 강화·조작 액션은 handleAct 안에서 자기 효과음(upgrade/levelup/deny 등)을 이미 낸다.
   예전에는 onDocClick 이 매 탭마다 'click' 을 먼저 내고 액션 소리까지 겹쳐서
   한 번 누를 때 <audio> 재생 요청이 2배(연타 시 1초 30~40회)로 폭주했다. */
function actHasOwnSfx(act){
  return act === 'levelUp' || act === 'relic' || act === 'ultUp' || act === 'talent' || act === 'starUp'
      || act === 'deploy' || act === 'cast' || act === 'claimAttendance' || act === 'sfxToggle'
      || act === 'saveSlot' || act === 'deleteSlotGo' || act === 'importSaveGo'
      /* v1.0.15e — 탭·서브탭 전환은 전용 tabClick 효과음을 따로 낸다(기본 click 과 이중 재생 금지) */
      || act === 'tab' || act === 'partySubTab' || act === 'upgradeSubTab' || act === 'campSubTab'
      || act === 'settingsTab' || act === 'newsTab';
}

function onDocClick(e){
  var t = e.target;
  var node = nodeAct(t);
  if (!node) return;
  var act = node.getAttribute('data-act');
  if (!actHasOwnSfx(act) && typeof sfxPlay === 'function') sfxPlay('click');
  handleAct(act, node);
}

/* ---- 영웅 상세 모달 (출전 슬롯 · 용병 목록 카드 공통 / 미보유는 도감 상세) ---- */
var _heroModalId = null;
function showHeroModal(id){
  var hero = HERO_BY_ID[id];
  if (!hero) return;
  /* 다른 영웅 모달을 열면 확률·수치 보기 펼침 상태는 초기화 */
  if (typeof _potOddsFor !== 'undefined' && _heroModalId !== id) _potOddsFor = '';
  _heroModalId = id;
  openModal(heroModalHtml(hero));
  if (typeof refreshAffordability === 'function') refreshAffordability();
}
function refreshHeroModal(forceFull){
  if (!_heroModalId || !modalOpen()) return;
  var body = document.getElementById('modalBody');
  if (!body || body.innerHTML.indexOf('hero-modal') < 0) return;
  var hero = HERO_BY_ID[_heroModalId];
  if (!hero) return;
  /* v12 — 레벨업 연타 시 모달 전체(일러스트 <img> 포함)를 재생성하지 않고 숫자·버튼만 패치한다.
     구조가 바뀌는 경우(forceFull: 첫 레벨업 초기화 버튼 등장 · 상한 도달 · 승급 · 편성 · 초기화)만 전체 재렌더.
     브라우저 실 DOM 이 아니면(테스트 shim 등) patchHeroModal 이 false 를 돌려주어 전체 렌더로 폴백한다. */
  if (!forceFull && typeof patchHeroModal === 'function' && patchHeroModal()) return;
  openModal(heroModalHtml(hero));
  if (typeof refreshAffordability === 'function') refreshAffordability();
}
/* v1.1.0 — 잠재능력 조작 후 모달 전체를 다시 그리되 스크롤 위치를 유지한다 (openModal 의 resetModalScroll 로 맨 위로 튀지 않게) */
function refreshHeroModalPot(){
  if (!_heroModalId || !modalOpen()) return;
  var hero = HERO_BY_ID[_heroModalId];
  var body = document.getElementById('modalBody');
  if (!hero || !body) return;
  var card = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('#modalBg .modal') : null;
  var scr = card ? card.scrollTop : 0;
  body.innerHTML = heroModalHtml(hero);
  if (typeof resetAffordCache === 'function') resetAffordCache();
  if (typeof refreshAffordability === 'function') refreshAffordability();
  if (card){ try { card.scrollTop = scr; } catch (e) {} }
}

/* v1.1.0c — 전설 보호 확인은 기존 모달 위에 표시하여 스크롤/버튼 위치 유지. */
function showPotLegendWarning(id){
  var body = document.getElementById('modalBody');
  if (!body || _heroModalId !== id || !modalOpen() || document.getElementById('potLegendWarning')) return;
  var overlay = document.createElement('div');
  overlay.id = 'potLegendWarning';
  overlay.className = 'pot-warning-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'potLegendTitle');
  overlay.setAttribute('aria-describedby', 'potLegendDesc');
  overlay._entry = JSON.stringify(Potential.get(S, id));
  overlay._hero = id;
  overlay.innerHTML = '<div class="pot-warning-card"><h2 id="potLegendTitle">전설 옵션이 등장했습니다!</h2>'
    + '<p id="potLegendDesc" class="m-sub">잠금하지 않은 전설 옵션이 있습니다. 계속 리롤하면 이 옵션이 사라집니다. 정말 계속하시겠습니까?</p>'
    + '<div class="m-actions"><button class="btn" type="button" data-act="potCancel">유지하기</button>'
    + '<button class="btn gold" type="button" data-act="potConfirm" data-id="' + id + '">계속 리롤</button></div></div>';
  body.appendChild(overlay);
  var keep = overlay.querySelector('[data-act="potCancel"]');
  if (keep && keep.focus) keep.focus();
  overlay.addEventListener('keydown', function(e){
    if (e.key === 'Escape'){ e.preventDefault(); hidePotLegendWarning(); }
    else if (e.key === 'Tab'){
      var buttons = overlay.querySelectorAll('button');
      if (buttons.length === 2 && ((e.shiftKey && document.activeElement === buttons[0]) || (!e.shiftKey && document.activeElement === buttons[1]))){
        e.preventDefault(); buttons[e.shiftKey ? 1 : 0].focus();
      }
    }
  });
}
function hidePotLegendWarning(){
  var overlay = document.getElementById('potLegendWarning');
  if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
}

/* 히어로 상세 모달 경량 패치 — hmLv · hmAtk · hmHp 스팬과 강화 버튼 4개의 비용/잠금만 갱신 (일러스트 <img> 유지) */
function patchHeroModal(){
  if (!_heroModalId || !modalOpen()) return false;
  var body = document.getElementById('modalBody');
  if (!isLiveDom(body)) return false;              /* 테스트 shim 등 비실제 DOM → 전체 렌더 폴백 */
  if (!body.innerHTML || body.innerHTML.indexOf('hero-modal') < 0) return false;
  var id = _heroModalId, hero = HERO_BY_ID[id], o = hero && S.heroes.owned[id];
  if (!hero || !o) return false;
  var lvEl = document.getElementById('hmLv-' + id);
  if (!lvEl) return false;
  var maxed = heroLv(id) >= LV_MAX;
  setNodeHtml(lvEl, 'Lv <b>' + heroLv(id) + '</b>');
  setNodeHtml(document.getElementById('hmAtk-' + id), '공격력 <b>' + fmt(heroAtkFinal(id)) + '</b>');
  setNodeHtml(document.getElementById('hmHp-' + id), '체력 <b>' + fmt(heroHpFinal(id)) + '</b>');
  var c1 = maxed ? 0 : lvCost(id), c10 = maxed ? 0 : lvCostTotal(id, 10);
  var aqHm = heroAdaptiveQuote(id);   /* v1.0.17b — 모달 경량 패치도 같은 견적 */
  var aStepM = maxed ? 0 : aqHm.n;
  var aCostM = maxed ? 0 : aqHm.cost;
  patchCostBtn(document.getElementById('hmB1-' + id), { cost: c1, locked: maxed, span: maxed ? 'MAX' : fmtGold(c1) });
  patchCostBtn(document.getElementById('hmB10-' + id), { cost: c10, locked: (maxed || LV_MAX - heroLv(id) < 10), span: maxed ? 'MAX' : (LV_MAX - heroLv(id) < 10 ? '잔여 ' + (LV_MAX - heroLv(id)) : fmtGold(c10)) });
  patchCostBtn(document.getElementById('hmBA-' + id), { cost: aCostM, step: aStepM, locked: (maxed || aStepM < 1), text: 'Lv+' + aStepM + ' ', span: maxed ? 'MAX' : (aStepM > 0 ? fmtGold(aCostM) : '골드 부족') });
  patchCostBtn(document.getElementById('hmBM-' + id), { cost: c1, locked: maxed });
  /* v1.0.15l — 영웅 상세창 [레벨 초기화] 버튼 제거에 따라 환급액 경량 패치 블록도 삭제 (요소가 없어도 에러 없음) */
  if (typeof refreshAffordability === 'function') refreshAffordability();
  _v12PatchStats.heroModal++;
  return true;
}
/* 강화 성공 직후 — 현재 탭 패널과 영웅 모달을 경량 패치. 구조에 변화가 있으면 전체 렌더 폴백 */
function patchAfterHeroGrowth(id, structChanged){
  if (activeTab === 'party'){
    if (structChanged || !patchPartyPanels()){
      _v12PatchStats.fullFallback++;
      markPanelDirty();
    }
    patchHeroRoster(id);
  }
}

function handleAct(act, node){
  var id = node.getAttribute('data-id') || '';
  var mode = node.getAttribute('data-mode') || '';
  var kind = node.getAttribute('data-kind') || '';
  if (document.getElementById('potLegendWarning') && act !== 'potConfirm' && act !== 'potCancel' && act !== 'closeModal') return;
  switch (act){
    case 'tab':
      /* v1.0.15e — 하단 메인 탭 전환 클릭음(tabClick · Pixabay Inventory Open 원본 · 스로틀 0.08초) */
      if (typeof sfxPlay === 'function') sfxPlay('tabClick');
      switchTab(node.getAttribute('data-tab') || id);
      break;

    case 'partySubTab':
      if (typeof sfxPlay === 'function') sfxPlay('tabClick');
      setPartySubTab(node.getAttribute('data-sub') || '');
      break;

    case 'upgradeSubTab':
      if (typeof sfxPlay === 'function') sfxPlay('tabClick');
      setUpgradeSubTab(node.getAttribute('data-sub') || '');
      break;

    case 'partySynergyModal':
      if (typeof showPartySynergyModal === 'function') showPartySynergyModal();
      break;

    case 'heroSkillsModal':
      if (typeof showHeroSkillsModal === 'function') showHeroSkillsModal();
      break;

    case 'totalStatsModal':         /* v1.0.15b — [파티 → 출전] [📊 총 스탯] 모달 */
      if (typeof showTotalStatsModal === 'function') showTotalStatsModal();
      break;

    case 'openSouls':               /* v1.0.13 — 상단 헤더 파편 칸 탭 → 5등급별 영혼 파편 보유량 팝업 */
      if (typeof showSoulModal === 'function') showSoulModal();
      break;

    case 'rebirthArena':            /* 🔄 아레나 원클릭 윤회 — 기존 윤회 버튼과 동일한 확인 창 */
      showRebirthModal();
      break;

    case 'campSubTab':
      if (typeof sfxPlay === 'function') sfxPlay('tabClick');
      setCampSubTab(node.getAttribute('data-sub') || '');
      break;

    case 'dgTier': {                /* v1.0.15b — 던전 카드 Tier < > 버튼 (선택 Tier 변경) */
      var dtKind = (kind === 'gold') ? 'gold' : 'gem';
      var dtDir = (parseInt(node.getAttribute('data-dir'), 10) === 1) ? 1 : -1;
      var dtCur = dungeonSelTier(dtKind);
      var dtNew = dungeonSetSelTier(dtKind, dtCur + dtDir);
      if (dtNew !== dtCur && activeTab === 'camp' && campSubTab === 'main' && typeof renderCamp === 'function') renderCamp();
      break;
    }

    case 'lore':
      showLoreModal();
      break;

    case 'cloudLogin':            /* ☁️ Google 클라우드 저장 — 로그인 모달 (웹 전용 · 52-cloud.js) */
      if (typeof caCloudLoginClick === 'function') caCloudLoginClick();
      break;

    case 'cloudCancel':           /* ☁️ 하위 모달 취소 → 설정 모달 복귀 */
      if (typeof caCloudCancelClick === 'function') caCloudCancelClick();
      break;

    case 'cloudSaveNow':
      if (typeof caCloudSaveNowClick === 'function') caCloudSaveNowClick();
      break;

    case 'cloudLoadAsk':
      if (typeof caCloudLoadAskClick === 'function') caCloudLoadAskClick();
      break;

    case 'cloudLoadConfirm':
      if (typeof caCloudLoadConfirmClick === 'function') caCloudLoadConfirmClick();
      break;

    case 'cloudLogout':
      if (typeof caCloudLogoutClick === 'function') caCloudLogoutClick();
      break;

    case 'cloudDeleteAsk':
      if (typeof caCloudDeleteAskClick === 'function') caCloudDeleteAskClick();
      break;

    case 'cloudDeleteConfirm':
      if (typeof caCloudDeleteConfirmClick === 'function') caCloudDeleteConfirmClick();
      break;

    case 'cloudPickLoad':
      if (typeof caCloudComparePick === 'function') caCloudComparePick('load');
      break;

    case 'cloudPickOverwrite':
      if (typeof caCloudComparePick === 'function') caCloudComparePick('overwrite');
      break;

    case 'cloudCompareCancel':
      if (typeof caCloudCompareCancel === 'function') caCloudCompareCancel();
      break;

    case 'cloudResumeCompare':
      if (typeof caCloudResumeCompare === 'function') caCloudResumeCompare();
      break;
    case 'cloudSyncNow':          /* v1.0.9 ☁️ 지금 동기화 — 즉시 최신 비교/동기화 */
      if (typeof caCloudSyncNowClick === 'function') caCloudSyncNowClick();
      break;

    case 'cloudRestoreAsk':       /* v1.0.9 ⏪ 직전 기록 복구 — 1회 확인 모달 */
      if (typeof caCloudRestoreAskClick === 'function') caCloudRestoreAskClick();
      break;

    case 'cloudRestoreConfirm':
      if (typeof caCloudRestoreConfirmClick === 'function') caCloudRestoreConfirmClick();
      break;


    case 'attendance':
      showAttendanceModal();
      break;

    case 'dpsPipToggle':
      toggleDpsPip();
      break;

    case 'pullSkip':
      pullSkipFlips();
      break;

    case 'pullAuto':
      togglePullAuto();
      break;

    case 'pullAutoCond':
      setPullAutoCond(node.getAttribute('data-cond') || '');
      break;

    case 'pullAutoStart':
      startPullAutoFromPanel('gem', 10);
      break;

    case 'pullAgain':
      pullAgain();
      break;

    case 'claimAttendance': {
      var ar = claimAttendance();
      if (!ar.ok){
        toast(ar.msg || '오늘은 이미 출석 보상을 받았습니다');
        showAttendanceModal();
        break;
      }
      if (typeof sfxPlay === 'function') sfxPlay(ar.legend ? (ar.legend.grade >= 4 ? 'gachaBig' : 'gachaGood') : 'upgrade');
      markPanelDirty();
      showAttendanceModal(ar);
      updateHud();
      /* 1일차(또는 보상 후) 기본 3인 · 보석 270+ 이면 10뽑 안내 토스트, 아니면 수령 요약 토스트 */
      if (!tenPullGuideToastOnce()) toast('📅 ' + ar.day + '일차 출석 보상: ' + attendanceRewardText(ar));
      break;
    }

    case 'titleStart':
      titleEnter();
      break;

    case 'settingsTab':
      if (typeof sfxPlay === 'function') sfxPlay('tabClick');
      setSettingsTab(node.getAttribute('data-sub') || '');
      break;

    case 'newsTab':
      if (typeof sfxPlay === 'function') sfxPlay('tabClick');
      setNewsTab(node.getAttribute('data-sub') || '');
      break;

    case 'titleSlots':
      showSettingsModal('data');
      scrollToSaveSlots();
      break;

    case 'titleLoreGuide':
      showTitleLoreGuideModal();
      break;

    case 'titleSettings':
      showSettingsModal();
      break;

    case 'titleOpen':
      closeModal();
      showTitleScreen(false);
      break;

    case 'introReplay':
      closeModal();
      showIntroOverlay(true);
      break;

    case 'introClose':
      closeIntroOverlay();
      break;

    case 'chapterClose':
      closeChapterOverlay();
      break;

    case 'cycleClose':
      closeCycleOverlay();
      break;

    case 'chapterReplay': {
      var cn = parseInt(id, 10) || 1;
      showChapterOverlay(cn, true);
      break;
    }

    case 'guide':
      showGuideModal();
      break;

    case 'patchNotes':
      showPatchNoteModal();
      break;

    case 'privacy':
      showPrivacyModal();
      break;

    case 'settings':
      showSettingsModal();
      break;

    case 'bgmToggle':
      bgmToggle();
      break;

    case 'sfxToggle': {
      S.sfx = !sfxOn();
      if (S.sfx && typeof sfxVolNow === 'function' && sfxVolNow() <= 0 && typeof setSfxVolPct === 'function'){
        setSfxVolPct(Math.round(AUDIO_VOL_DEFAULT.sfx * 100));
        S.sfx = true;
      }
      if (typeof saveAudioPref === 'function') saveAudioPref(S.bgm !== false, S.sfx !== false, bgmVolNow(), sfxVolNow());
      saveGame('flag');
      if (typeof sfxApplyVolume === 'function') sfxApplyVolume();
      if (S.sfx && typeof sfxPlay === 'function') sfxPlay('select');
      toast('효과음 ' + (S.sfx ? 'ON' : 'OFF'));
      refreshSettingsModal();
      markPanelDirty();
      break;
    }

    case 'setBgmVol':
      setBgmVolumeAction(id);
      break;

    case 'setSfxVol':
      setSfxVolumeAction(id);
      break;

    case 'volMute': {                 /* % 배지 탭 — 음소거 ↔ 복원 (마지막 0 초과 음량 기억) */
      var vk = kind === 'sfx' ? 'sfx' : 'bgm';
      var cur = Math.round((vk === 'bgm' ? bgmVolNow() : sfxVolNow()) * 100);
      if (vk === 'bgm'){
        if (cur <= 0){ setBgmVolumeAction(_bgmVolRestore, false); }
        else { _bgmVolRestore = cur; setBgmVolumeAction(0, false); }
      } else {
        if (cur <= 0){ setSfxVolumeAction(_sfxVolRestore, false); }
        else { _sfxVolRestore = cur; setSfxVolumeAction(0, false); }
      }
      refreshSettingsModal();
      markPanelDirty();
      break;
    }

    case 'setPcScale':
      setPcScalePref(id);
      refreshSettingsModal();
      break;

    case 'setNumUnit':
      setNumUnitPref(id);
      toast('숫자 표기: ' + (numUnitPref() === 'ko' ? '한글 단위 (만·억·조·경)' : '영문 단위 (A·B·C)'));
      if (typeof updateHud === 'function') updateHud();
      markPanelDirty(); refreshSettingsModal();
      break;

    case 'openHero': {
      showHeroModal(id);
      break;
    }

    case 'deploy': {
      var d = deployHero(id);
      toast(d.ok ? (HERO_BY_ID[id].name + ' 편성 완료') : d.msg);
      renderPartyArt();
      markPanelDirty();
      if (d.ok){
        if (typeof sfxPlay === 'function') sfxPlay('select');
        refreshHeroModal(true);
      } else if (typeof sfxPlay === 'function') sfxPlay('deny');
      break;
    }

    /* ===== v1.1.0 — 잠재능력 3슬롯: 잠금 · 리롤 · 전후 선택 · 확률·수치 보기 ===== */
    case 'potLock': {
      var potI = parseInt(node.getAttribute('data-i'), 10);
      var potLk = potentialAct(id, {type:'lock', i:potI});
      if (potLk.ok){
        toast(potLk.entry.locks[potI] ? '선택한 줄 잠금' : '잠금 해제');
        refreshHeroModalPot();
      } else {
        toast(potLk.msg || '다시 시도');
        if (typeof sfxPlay === 'function') sfxPlay('deny');
      }
      break;
    }

    case 'potCancel':
      hidePotLegendWarning();
      break;
    case 'potConfirm':
    case 'potRoll': {
      var confirmed = act === 'potConfirm';
      if (confirmed){
        var dialog = document.getElementById('potLegendWarning');
        if (!dialog || dialog._hero !== id || _heroModalId !== id || dialog._entry !== JSON.stringify(Potential.get(S,id))){
          hidePotLegendWarning();
          break;
        }
        hidePotLegendWarning();
      }
      var potRl = potentialAct(id, {type:'roll', confirmLegend:confirmed});
      if (potRl.ok){
        toast('잠재능력 변경 · 보석 -' + fmtExact(potRl.cost));
        if (typeof sfxPlay === 'function') sfxPlay('upgrade');
        if (typeof updateHud === 'function') updateHud();
        markPanelDirty();
        refreshHeroModalPot();
      } else if (potRl.code === 'confirmLegend') {
        showPotLegendWarning(id);
      } else {
        toast(potRl.msg || '다시 시도');
        if (typeof sfxPlay === 'function') sfxPlay('deny');
      }
      break;
    }

    case 'potChoose': {
      var potAcc = node.getAttribute('data-accept') === '1';
      var potCh = potentialAct(id, {type:'choose', accept: potAcc});
      if (potCh.ok){
        toast(potAcc ? '새 옵션 적용' : '기존 유지');
        if (typeof sfxPlay === 'function') sfxPlay('select');
        markPanelDirty();
        refreshHeroModalPot();
      } else {
        toast(potCh.msg || '다시 시도');
        if (typeof sfxPlay === 'function') sfxPlay('deny');
      }
      break;
    }

    case 'potOdds': {
      if (typeof _potOddsFor !== 'undefined') _potOddsFor = (_potOddsFor === id) ? '' : id;
      refreshHeroModalPot();
      break;
    }

    case 'levelUp': {
      var prevLv = heroLv(id);
      var lv = doLevelUp(id, mode, node.getAttribute('data-step'));
      /* v1.0.17b — 부분 성공(골드가 줄어 표시 N 보다 적게 상승)은 성공 토스트 대신 이유를 그대로 알린다(조용한 무반응 금지) */
      toast(lv.ok ? (lv.partial ? lv.msg : ('Lv ' + lv.lv + ' 달성 (+' + lv.n + ')')) : lv.msg);
      if (lv.ok){
        if (typeof sfxPlay === 'function') sfxPlay('levelup');
        var lvStruct = (prevLv <= 1 || lv.lv >= LV_MAX);   /* 첫 레벨업(초기화 버튼 등장) · 상한 MAX 도달만 전체 렌더 */
        patchAfterHeroGrowth(id, lvStruct);
        refreshHeroModal(lvStruct);
      } else if (typeof sfxPlay === 'function') sfxPlay('deny');
      break;
    }

    case 'starUp': {
      var su = doStarUp(id);
      var suh = HERO_BY_ID[id] || {grade:0};
      toast(su.ok ? ('★' + su.star + ' 승급!' + (su.usedSouls ? (' (중복 카드 대신 ' + GRADE_NAME[suh.grade] + ' 영혼 파편 ' + su.usedSouls + '개 사용 · ' + su.soulLeft + '개 남음)') : '')) : su.msg);
      if (su.ok){
        if (typeof sfxPlay === 'function') sfxPlay('upgrade');
        markPanelDirty(); refreshHeroModal(true);
      } else if (typeof sfxPlay === 'function') sfxPlay('deny');
      break;
    }

    case 'resetHero': {
      var rh = doResetHero(id);
      toast(rh.ok ? (HERO_BY_ID[id].name + ' Lv ' + rh.before + ' → 1 · ' + fmtGoldText(rh.refund) + ' 환급') : rh.msg);
      if (rh.ok){ markPanelDirty(); refreshHeroModal(true); }
      break;
    }

    case 'partyFilter':
      partyRoleFilter = node.getAttribute('data-role') || 'all';
      renderParty();
      break;

    case 'partyOwned':
      partyOwnedOnly = !partyOwnedOnly;
      renderParty();
      break;

    case 'pull': {
      var cnt = parseInt(id, 10) || 1;
      /* 고급 10회(보석 버튼)도 모집권을 먼저 쓰고 부족분만 27보석/장으로 차감하는 혼합 결제 */
      var res = kind === 'gem' ? (cnt === 10 ? pullAutoCost10() : pullAutoCost1()) : pullHeroes(kind, cnt);
      if (!res.ok){ toast(res.msg); break; }
      showPullResult(res);
      markPanelDirty();
      break;
    }

    case 'freePull': {
      var fr = doFreePull();
      if (!fr.ok){ toast(fr.msg); break; }
      /* v1.0.15b — 무료 모집은 결과 모달(gacha-screen) 없이 즉시 지급 + 1줄 토스트.
         토스트 안 등급·영웅명은 해당 등급 색, 효과음은 등급별(신화 gachaBig · 전설 legend · 영웅 upgrade · 일반/희귀 select). */
      var fr0 = (fr.results && fr.results[0]) || null;
      var frHero = fr0 ? HERO_BY_ID[fr0.id] : null;
      var frGrade = frHero ? frHero.grade : 0;
      var frCol = (typeof GRADE_COLOR !== 'undefined' && GRADE_COLOR[frGrade]) ? GRADE_COLOR[frGrade] : '#ffe9a8';
      var frStat = fr0 ? (fr0.soul ? ('영혼 파편 +' + fr0.soul) : (fr0.upgraded ? ('★' + fr0.star + ' 승급!') : '중복 +1')) : '';
      var frHtml = '🎁 무료 모집! <b style="color:' + frCol + ';text-shadow:0 0 8px ' + frCol + '">'
        + (fr0 && fr0.isNew ? '✨ NEW! ' : '') + '[' + GRADE_NAME[frGrade] + '] ' + (frHero ? frHero.name : '') + '</b> ' + frStat;
      if (typeof toastHtml === 'function') toastHtml(frHtml); else toast('🎁 무료 모집! [' + GRADE_NAME[frGrade] + '] ' + (frHero ? frHero.name : '') + ' ' + frStat);
      if (typeof markPanelDirty === 'function') markPanelDirty();
      if (typeof updateHud === 'function') updateHud();
      /* v1.0.15e — 신화 등급은 제거된 mythic 대신 gachaBig(오케스트라 승전 풀버전)으로 — 창 없이 즉시 지급되는 무료 모집에서도 신화 소리가 난다
         v1.0.15f — 영웅(gachaGood 2)·전설(legend 3)·신화(gachaBig 4)는 단일 뽑기 채널 sfxPlayGacha 경유 · 일반/희귀는 기존 select 유지 */
      if (frGrade >= 2 && typeof sfxPlayGacha === 'function'){
        if (frGrade >= 4) sfxPlayGacha('gachaBig', 4);
        else if (frGrade === 3) sfxPlayGacha('legend', 3);
        else sfxPlayGacha('gachaGood', 2);
      } else if (typeof sfxPlay === 'function') sfxPlay('select');
      break;
    }

    case 'autoStar':
      S.autoStar = !S.autoStar;
      saveGame('flag');
      toast('자동 승급 ' + (S.autoStar ? 'ON' : 'OFF'));
      markPanelDirty();
      break;

    case 'autoSkill':
      S.autoSkill = !S.autoSkill;
      saveGame('flag');
      toast('오토 스킬 ' + (S.autoSkill ? 'ON' : 'OFF'));
      markPanelDirty();
      break;

    case 'fxToggle':
      S.fx = !fxEnabled();
      saveGame('flag');
      toast('스킬 이펙트 ' + (S.fx ? 'ON' : 'OFF'));
      /* v1.0.12 — OFF 면 #fxCanvas 숨김(.fx-off) · ON 이면 다시 보이고 해상도 재계산 */
      if (typeof fxCanvasSync === 'function') fxCanvasSync();
      if (fxEnabled()){ if (typeof fxcResize === 'function') fxcResize(); }
      else if (typeof fxcStop === 'function') fxcStop();
      refreshSettingsModal();
      markPanelDirty();
      break;

    case 'cast': {
      var c = castUlt(id, false);
      if (!c.ok && c.msg) toast(c.msg);
      break;
    }

    case 'ultUp': {
      var uCnt = mode === 'max' ? 'max' : (mode === '10' ? 10 : (mode === '50' ? 50 : (mode === 'adaptive' ? 'adaptive' : 1)));
      var uu = upUlt(id, uCnt, node.getAttribute('data-step'));
      toast(uu.ok ? (ULT_BY_ID[id].name + ' Lv ' + uu.lv + (uu.n > 1 ? ' (+' + uu.n + ')' : '')) : uu.msg);
      if (uu.ok){
        if (typeof sfxPlay === 'function') sfxPlay('upgrade');
        /* v12 — 궁극기 연타: 카드 전체 재렌더 대신 해당 카드 숫자·비용·버튼만 패치 (상한 MAX 도달 시만 전체 렌더) */
        if (uu.maxed) markPanelDirty();
        else if (!(activeTab === 'upgrade' && patchUltsPanel())) markPanelDirty();
      } else if (typeof sfxPlay === 'function') sfxPlay('deny');
      break;
    }

    case 'relic': {
      var rb = buyRelic(id, mode, node.getAttribute('data-step'));
      toast(rb.ok ? (RELIC_BY_ID[id].name + ' Lv ' + rb.lv + ' (+' + rb.n + ')') : rb.msg);
      if (rb.ok){
        if (typeof sfxPlay === 'function') sfxPlay('upgrade');
        /* v12 — 유물 연타: innerHTML 통째 재생성 제거, 6개 카드 숫자·비용·버튼만 국소 패치 */
        var _rr = RELIC_BY_ID[id];
        var _crossed = !!(_rr && _rr.awaken && rb.lv >= _rr.maxLv && (rb.lv - rb.n) < _rr.maxLv);
        if (rb.maxed || _crossed) markPanelDirty();   /* MAX 도달 · Lv 300 ✨각성 진입은 구조 변화라 전체 렌더 */
        else if (!(activeTab === 'upgrade' && patchRelicsPanel())) markPanelDirty();
      } else if (typeof sfxPlay === 'function') sfxPlay('deny');
      break;
    }

    case 'echoToggle': {            /* ⚡ v1.0.17 전생의 메아리 2배속 ON/OFF 토글 (아레나 상단 ⚡ 배지) */
      if (typeof echoToggleClick === 'function') echoToggleClick();
      break;
    }

    case 'bossChallenge': {
      var bc = bossTapAction();
      if (!bc.ok && bc.msg) toast(bc.msg);
      markPanelDirty();
      break;
    }

    case 'bossAbandon': {
      /* 🚪 보스전 포기 — 교전 중인 보스를 버리고 직전 일반 사냥으로 복귀 */
      var ba = abandonBoss();
      if (!ba.ok && ba.msg) toast(ba.msg);
      markPanelDirty();
      break;
    }

    case 'instantDungeon':            /* 🎬 광고 보고 던전 즉시 입장 */
      if (typeof handleInstantDungeon === 'function') handleInstantDungeon(kind);
      break;

    case 'doubleOffline':      /* 🎬 광고 보고 오프라인 보상 2배 */
      if (typeof handleDoubleOffline === 'function') handleDoubleOffline();
      break;

    case 'bonusPull':          /* 🎬 광고 보고 보너스 고급 모집 1회 */
      if (typeof handleBonusPull === 'function') handleBonusPull();
      break;

    case 'dungeon': {
      var dg = startDungeon('gold');
      if (dg.ok) toast('황금 유적 Tier ' + dg.tier + ' 전투 시작! 13초 안에 처치!');
      else toast(dg.msg);
      if (dg.ok) markPanelDirty();
      break;
    }

    case 'gemMine': {
      var gm = startDungeon('gem');
      if (gm.ok) toast('보석 광산 Tier ' + gm.tier + ' 전투 시작! 13초 안에 처치!');
      else toast(gm.msg);
      if (gm.ok) markPanelDirty();
      break;
    }

    case 'ticketPull': {
      var tpCnt = parseInt(id, 10) === 10 ? 10 : 1;
      var tp = pullWithTicket(tpCnt);
      if (!tp.ok){ toast(tp.msg); break; }
      showPullResult(tp);
      markPanelDirty();
      break;
    }

    case 'soulUp': {
      var su2 = useSoulShard(id);
      var suHero = HERO_BY_ID[id];
      toast(su2.ok ? (suHero.name + ' 중복 +1 (' + GRADE_NAME[suHero.grade] + ' 영혼 파편 ' + soulCount(suHero.grade) + ' 남음)') : su2.msg);
      if (su2.ok){ markPanelDirty(); refreshHeroModal(true); }
      break;
    }

    case 'talent': {
      var tb = buyTalent(id);
      toast(tb.ok ? (TALENT_BY_ID[id].name + ' Lv ' + tb.lv) : tb.msg);
      if (tb.ok){
        if (typeof sfxPlay === 'function') sfxPlay('upgrade');
        /* v12 — 특성 연타: 특성 카드 5종 전체 재렌더 대신 해당 행만 패치 (상한 MAX 도달 시만 전체 렌더) */
        if (tb.maxed) markPanelDirty();
        else if (!(activeTab === 'camp' && campSubTab === 'unlock' && patchTalentRow(id))) markPanelDirty();
      } else if (typeof sfxPlay === 'function') sfxPlay('deny');
      break;
    }

    case 'save':
      saveGame('manual');
      toast('저장되었습니다');
      break;

    case 'saveSlot': {
      var sn = parseInt(id, 10);
      var sw = switchSaveSlot(sn);
      if (!sw.ok){
        if (!sw.same) toast(sw.msg || '슬롯을 전환하지 못했습니다');
        break;
      }
      if (typeof sfxPlay === 'function') sfxPlay('select');
      toast(sw.msg);
      refreshSettingsModal();
      syncTitleAfterSlotChange(sw.fresh);
      /* 인게임(타이틀 닫힘)에서 인트로 미시청 새 회차 슬롯으로 전환하면
         모달을 닫고 오프닝 인트로를 바로 이어서 띄운다 */
      if (!titleOpen() && typeof introEligible === 'function' && introEligible()){
        closeModal();
        if (!S.loaded) saveGame('new');
        showIntroOverlay(false);
        markPanelDirty();
      } else if (sw.offline){
        if (!presentOfflineReward(sw.offline)) markPanelDirty();
      } else {
        markPanelDirty();
      }
      break;
    }

    case 'deleteSlot':
      showDeleteSlotModal(parseInt(id, 10));
      break;

    case 'deleteSlotCancel':
      showSettingsModal();
      break;

    case 'deleteSlotGo': {
      var dn = parseInt(id, 10);
      var ds = deleteSaveSlot(dn);
      if (!ds.ok){
        toast(ds.msg || '슬롯을 삭제하지 못했습니다');
        showSettingsModal();
        break;
      }
      var wasTitle = titleOpen();
      if (typeof sfxPlay === 'function') sfxPlay('select');
      toast(ds.msg);
      markPanelDirty();
      if (wasTitle){
        showSettingsModal();
      } else {
        /* 인게임에서 슬롯을 삭제하면 모달을 닫고 타이틀 화면으로 강제 이동 */
        closeModal();
        showTitleScreen(!!ds.freshReset);
      }
      syncTitleAfterSlotChange(!!ds.freshReset);
      break;
    }

    case 'exportSave': {
      var ex = exportSaveCode();
      _saveUi.exportCode = ex.code || '';
      _saveUi.importOpen = false;
      _saveUi.importMsg = '';
      _saveUi.importErr = false;
      _saveUi.importText = '';
      _saveUi.exportCopied = false;
      var copied = copyTextClipboard(_saveUi.exportCode);
      if (!copied) _saveUi.exportMsg = '아래 코드를 길게 눌러 복사하십시오';
      else if (!_saveUi.exportCopied) _saveUi.exportMsg = '복사 버튼을 누르거나 코드를 길게 눌러 복사하십시오';
      refreshSettingsModal();
      toast('세이브 코드를 생성했습니다');
      break;
    }

    case 'copySaveCode': {
      if (!_saveUi.exportCode){ toast('먼저 코드를 내보내 주십시오'); break; }
      if (copyTextClipboard(_saveUi.exportCode)){
        if (!_saveUi.exportCopied){
          _saveUi.exportMsg = '복사 버튼을 누르거나 코드를 길게 눌러 복사하십시오';
          refreshSettingsModal();
        }
      } else {
        var cbox = document.getElementById('saveCodeBox');
        if (cbox && typeof cbox.focus === 'function'){ try { cbox.focus(); if (typeof cbox.select === 'function') cbox.select(); } catch (e) {} }
        _saveUi.exportMsg = '아래 코드를 길게 눌러 복사하십시오';
        refreshSettingsModal();
        toast('코드를 길게 눌러 전체 선택 후 복사하십시오');
      }
      break;
    }

    case 'selectSaveCode': {
      var sbox = document.getElementById('saveCodeBox');
      if (sbox && typeof sbox.focus === 'function'){ try { sbox.focus(); if (typeof sbox.select === 'function') sbox.select(); } catch (e) {} }
      break;
    }

    case 'importSaveAsk':
      _saveUi.importOpen = true;
      _saveUi.importText = '';
      _saveUi.importMsg = '';
      _saveUi.importErr = false;
      _saveUi.exportCode = '';
      _saveUi.exportMsg = '';
      refreshSettingsModal();
      break;

    case 'importSaveCancel':
      _saveUi.importOpen = false;
      _saveUi.importText = '';
      _saveUi.importMsg = '';
      _saveUi.importErr = false;
      refreshSettingsModal();
      break;

    case 'importSaveGo': {
      var ibox = document.getElementById('saveImportBox');
      var codeTxt = (ibox && typeof ibox.value === 'string') ? ibox.value : '';
      _saveUi.importText = codeTxt;
      var ir = importSaveCode(codeTxt);
      if (!ir.ok){
        _saveUi.importMsg = ir.msg || '세이브 코드를 불러오지 못했습니다';
        _saveUi.importErr = true;
        toast(_saveUi.importMsg);
        refreshSettingsModal();
        break;
      }
      _saveUi.importOpen = false;
      _saveUi.importText = '';
      _saveUi.importMsg = '';
      _saveUi.importErr = false;
      _saveUi.exportCode = '';
      _saveUi.exportMsg = '';
      if (typeof sfxPlay === 'function') sfxPlay('select');
      closeModal();
      toast('세이브 코드를 불러왔습니다');
      syncTitleAfterSlotChange(false);
      break;
    }

    case 'rebirthAsk':
      showRebirthModal();
      break;

    case 'rebirthGo': {
      var rr = doRebirth();
      if (!rr.ok){ toast(rr.msg); break; }
      renderPartyArt();
      markPanelDirty();
      toast(rr.relic ? ('윤회 · ' + rr.relic.relic.name + (rr.relic.isNew ? ' 획득!' : ' Lv ' + rr.relic.level + '!')) : ('윤회 · 훈장 +' + rr.medals));
      showRebirthResultModal(rr);
      break;
    }

    /* v1.0.15g — STAGE 배지 하이브리드 파밍 전환 모달 (안전 파밍 / 이전 층 고정 / 최고 층 도전) */
    case 'farmMode':
      showFarmModal();
      break;

    case 'farmGoSafe': {
      closeModal();
      var fs = farmGoMode('auto');
      if (!fs.ok && fs.msg) toast(fs.msg);
      break;
    }

    case 'farmGoFixed': {
      closeModal();
      var ff = farmGoMode('fixed');
      if (!ff.ok && ff.msg) toast(ff.msg);
      break;
    }

    case 'farmChallenge': {
      closeModal();
      var fc = farmChallengeGo();
      if (!fc.ok && fc.msg) toast(fc.msg);
      break;
    }

    case 'resetAsk':
      showResetModal();
      break;

    case 'resetGo':
      hardReset();
      syncTitleAfterSlotChange(true);
      break;

    case 'claimOffline':
      /* v1.0.12 — 예전 [수령하기] 버튼 호환: 아직 미지급(_claimed 없음)이면 지급하고, 이미 지급됐으면 건너뛴다 */
      if (_pendingOffline){
        if (!_pendingOffline._claimed){
          _pendingOffline._claimed = true;
          claimOffline(_pendingOffline);
          toast('+' + fmtGoldText(_pendingOffline.gold) + ' 수령');
        }
        _pendingOffline = null;
      }
      closeModal();
      markPanelDirty();
      /* 오프라인 보상 모달을 닫은 뒤 오늘 출석 모달을 이어서 띄운다 */
      maybeOpenAttendanceModal();
      break;

    case 'installApp':            /* 📲 앱처럼 홈 화면에 추가 (웹 전용 · 49-pwa.js) */
      if (typeof caPwaInstallClick === 'function') caPwaInstallClick();
      break;

    case 'openMail':              /* 🎁 v1.0.15f 우편함 — 헤더 🎁 버튼 (웹 전용 · 55-mail.js) */
      if (typeof caMailOpenClick === 'function') caMailOpenClick();
      break;

    case 'claimMail':             /* 🎁 우편 [수령] — data-id 보상 id (웹 전용 · 55-mail.js) */
      if (typeof caMailClaimClick === 'function') caMailClaimClick(id);
      break;

    case 'claimAllMail':          /* 🎁 우편 [모두 받기] (웹 전용 · 55-mail.js) */
      if (typeof caMailClaimAllClick === 'function') caMailClaimAllClick();
      break;

    case 'closeModal':
      _heroModalId = null;
      closeModal();
      markPanelDirty();
      /* 첫 실행 안내 · 오프라인 보상 모달을 닫으면 이어서 오늘 출석 모달 */
      if (_lastClosedKind === 'intro' || _lastClosedKind === 'offline') maybeOpenAttendanceModal();
      /* v1.0.15j — 자동 오픈된 우편함 모달을 닫으면 이어서 오늘 출석 모달 */
      else if (_lastClosedKind === 'mail' && typeof window !== 'undefined' && typeof window.caMailAutoChainPending === 'function' && window.caMailAutoChainPending()) maybeOpenAttendanceModal();
      break;

    default:
      break;
  }
}

/* ---- 모집 결과 — 🃏 풀스크린 다크 판타지 카드깡 오버레이 ----
   · 화면 전체(#modalBg.gacha-open)를 쓰는 오버레이. 10연차는 3-4-3 진열, 1연차는 중앙에 크게(single).
   · 뒷면 스포일러 없음: 뽑힌 등급과 무관하게 모든 카드가 같은 assets/card_back.png 뒷면(.gcard.back)으로 시작.
     (등급 예고 테두리 빛 없음 — 10장 모두 같은 뒷면)
   · 뒤집히는 순간: 전설(.flip-legend) 금빛 아우라 · 신화(.flip-mythic) 크림슨 심연 아우라
     + 왕관 크레스트(.oc-crest) + 「신화 강림」 배너(#pullMythicBanner) 폭발.
     (v1.0.15e — 신화 카드 뒤집기 전용 mythic 효과음은 제거: 창을 열 때 울리는 gachaBig 오케스트라 풀버전 한 방만 깔끔하게 남긴다)
   · ⚡ 자동 연속 뽑기: 지금 뽑기 방식(보석/골드/모집권/무료)으로 다음 뽑기를 계속 회전하다가
     ① 전설 이상(전설·신화) 획득 ② 재화/티켓 부족 ③ ⏸ 중지 또는 닫기 시 안전하게 정지 + 타이머 전부 정리.
     버튼을 누르면 기존 화면(이전 회차)의 전설/신화 결과와 무관하게 즉시 다음 회차를 실행하고,
     새 회차의 카드 공개가 끝난 시점에 전설 이상 여부를 판정한다.
   · GPU 경량: transform · opacity · box-shadow 만 사용. */
var PULL_FLIP_STEP_MS = 90;
var PULL_FLIP_SINGLE_MS = 120;
var PULL_AUTO_DELAY_MS = 1100;
var _pullFlipSeq = 0;
var _pullFlipTimers = [];
var _pullFlipCards = [];
var _pullFlipDone = true;
var _pullState = null;        /* 마지막 뽑기 방식 {currency, count} — 다시 뽑기 · 자동 연속의 기반 */
var _pullAuto = false;
var _pullAutoTimer = null;
/* 자동 연속 뽑기 중지 조건 — none: 제한 없이 · mythic: 신화 멈춤 · legend: 전설+ 멈춤(기본)
   2026-12-22 — 마지막으로 고른 중지 조건을 cg:pull_stop 에 기억해 다시 열거나 재시작해도 유지 */
var PULL_AUTO_CONDS = ['none', 'mythic', 'legend'];
var PULL_STOP_KEY = 'cg:pull_stop';
function pullStopPref(){
  try {
    var v = localStorage.getItem(PULL_STOP_KEY);
    if (v && PULL_AUTO_CONDS.indexOf(v) >= 0) return v;
  } catch (e) {}
  return 'legend';
}
var _pullAutoCond = pullStopPref();

function cancelPullFlipTimers(){
  _pullFlipSeq++;
  for (var i = 0; i < _pullFlipTimers.length; i++){
    try { clearTimeout(_pullFlipTimers[i]); } catch (e) {}
  }
  _pullFlipTimers = [];
}
function clearPullFlipTimers(){
  cancelPullFlipTimers();
  _pullFlipCards = [];
  _pullFlipDone = true;
}
function pullAutoActive(){ return !!_pullAuto; }
function cancelPullAutoTimer(){
  if (_pullAutoTimer){
    try { clearTimeout(_pullAutoTimer); } catch (e) {}
    _pullAutoTimer = null;
  }
}
/* 자동 연속 뽑기 정지 — 타이머 정리 + 버튼/라벨 원복. reason 이 있으면 토스트로 알린다 */
function pullAutoStop(reason){
  var was = _pullAuto;
  _pullAuto = false;
  cancelPullAutoTimer();
  syncPullAutoUi();
  if (was && reason){
    /* 뽑기 화면이 열려 있으면 토스트 대신 뽑기 하단 안내 줄(#pullNotice)에만 표시 — 천장 게이지 바·카드를 가리지 않는다 */
    if (typeof pullToast === 'function') pullToast(reason);
    else if (typeof toast === 'function') toast(reason);
  }
  return false;
}
function syncPullAutoUi(){
  var lbl = document.getElementById('pullAutoLabel');
  if (lbl && lbl.textContent !== (_pullAuto ? '⏸ 자동 중지' : '자동 연속 뽑기')) lbl.textContent = _pullAuto ? '⏸ 자동 중지' : '자동 연속 뽑기';
  toggleCls(document.getElementById('pullAutoBtn'), 'on', !!_pullAuto);
  var again = document.getElementById('pullAgainBtn');
  if (again) again.hidden = (!!_pullAuto || !_pullFlipDone);
  try {
    if (typeof document !== 'undefined' && document.querySelectorAll){
      var segs = document.querySelectorAll('#pullAutoSeg button');
      for (var si = 0; si < segs.length; si++){
        var cb = segs[si];
        var on = !!(cb && cb.getAttribute && cb.getAttribute('data-cond') === _pullAutoCond);
        if (cb && cb.classList) cb.classList.toggle('on', on);
        if (cb && cb.setAttribute) cb.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
  } catch (e) {}
}
function pullAutoCondValue(){ return _pullAutoCond; }
function setPullAutoCond(cond){
  if (PULL_AUTO_CONDS.indexOf(cond) < 0) return false;
  _pullAutoCond = cond;
  if (typeof writeRawStorage === 'function') writeRawStorage(PULL_STOP_KEY, cond);   /* 마지막 선택 기억 */
  syncPullAutoUi();
  return true;
}
function pullAutoSegHtml(){
  var opts = [
    ['none', '🔁 제한 없이'],
    ['mythic', '🔥 신화 멈춤'],
    ['legend', '🌟 전설+ 멈춤']
  ];
  var h = '<div class="auto-seg" id="pullAutoSeg" role="group" aria-label="자동 연속 뽑기 중지 조건">'
    + '<span class="as-lbl" aria-hidden="true">중지 조건</span>';
  for (var i = 0; i < opts.length; i++){
    var on = _pullAutoCond === opts[i][0];
    h += '<button type="button" data-act="pullAutoCond" data-cond="' + opts[i][0] + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + opts[i][1] + '</button>';
  }
  h += '</div>';
  return h;
}
function _pullFlipEls(){
  try {
    if (typeof document !== 'undefined' && document.querySelectorAll){
      var list = document.querySelectorAll('#modalBody .gcard');
      if (list && list.length) return list;
    }
  } catch (e) {}
  return null;
}
function finishPullFlipUi(){
  _pullFlipDone = true;
  var n = _pullFlipCards.length;
  /* 👑 신화가 1명 이상이면 상단 메인 배너가 '👑 신화 강림!' 으로 강조 변신 (flipPullCard 에서 이미 변신했으면 유지) */
  var myth = pullHasMythic();
  setText('#pullTitle', myth ? MYTHIC_TITLE_TXT : (n === 1 ? '1명 획득' : (n + '명 획득')));
  var rb = document.getElementById('pullRibbon');
  if (rb && rb.classList) rb.classList.toggle('mythic', !!myth);
  var cf = document.getElementById('pullConfirmBtn');
  if (cf && cf.classList) cf.classList.add('emph');
  var sums = document.getElementById('pullSums');
  if (sums) sums.hidden = false;
  var scr = document.getElementById('pullScreen');
  if (scr && scr.classList) scr.classList.add('opened');
  var grid = document.getElementById('pullGrid');
  if (grid && grid.classList) grid.classList.add('all-open');
  syncPullAutoUi();
  maybeAutoPullNext();
}
function pullCardStatus(r, hero){
  var g = hero ? hero.grade : 0;
  if (r.isNew) return {cls:'new', txt:'NEW'};
  if (r.soul) return {cls:'', txt:(GRADE_NAME[g] + ' 영혼 파편 +' + r.soul)};
  if (r.upgraded) return {cls:'gold', txt:(r.star > 5 ? ('초월 ★' + r.star) : ('★' + r.star + ' 승급'))};
  return {cls:'', txt:'중복 +1'};
}
/* 👑 신화 강림 연출 — 중간 오버레이 리본은 제거(2026-12-21 확정).
   카드 오픈 순간 ① 상단 메인 배너(#pullRibbon/#pullTitle)가 금·적색 '👑 신화 강림!' 으로 변신
                  ② 모달 전체 금·적색 섬광(.mythic-flash.on) 1회 */
function showMythicBanner(c){
  var rb = document.getElementById('pullRibbon');
  var ti = document.getElementById('pullTitle');
  if (rb && rb.classList) rb.classList.add('mythic');
  if (ti && ti.textContent !== MYTHIC_TITLE_TXT) ti.textContent = MYTHIC_TITLE_TXT;
  var scr = null;
  try { scr = document.getElementById('pullScreen'); } catch (e) {}
  var fl = document.getElementById('mythicFlash');
  if (fl && fl.classList){
    fl.classList.remove('on');
    try { void fl.offsetWidth; } catch (e) {}
    fl.classList.add('on');
  }
  if (scr && scr.classList){
    scr.classList.remove('mythic-shake');
    try { void scr.offsetWidth; } catch (e) {}
    scr.classList.add('mythic-shake');
  }
  return true;
}
function flipPullCard(i){
  var c = _pullFlipCards[i];
  if (!c || c.flipped) return false;
  c.flipped = true;
  var node = c.node;
  if (node && node.classList){
    node.classList.remove('back');
    node.classList.add('open');
    node.classList.add(GRADE_CLS[c.grade]);
    node.classList.add('flip-in');
    if (c.grade === 3) node.classList.add('flip-legend');
    if (c.grade === 4) node.classList.add('flip-mythic');
    if (c.grade >= 3) node.classList.add('hi');
  }
  if (c.grade === 4){
    if (node && node.classList) node.classList.add('mythic-impact');
    /* v1.0.15e — 신화 카드 뒤집기 사운드(mythic) 제거: 창 열림 gachaBig 오케스트라 풀버전 한 방만 (중첩 방지) */
    showMythicBanner(c);
  }
  /* v1.0.15f — 앞면 공개 시점 사운드(단일 뽑기 채널 sfxPlayGacha · rank 우선순위 보호):
     1뽑 = 등급별 딱 1개(일반·희귀 cardFlip(1) / 영웅 gachaGood(2) / 전설 legend(3) / 신화 gachaBig(4))
     10연차 = 일반·희귀 무음 · 영웅 이상만 재생(영웅 2 · 전설 3 · 신화 4 → 신화 재생 중 영웅/전설 무시, 높은 등급이 오면 이전만 0.05초 페이드아웃 후 교체) */
  if (typeof sfxPlayGacha === 'function'){
    var onePull = _pullFlipCards.length === 1;
    var flipGrade = c.grade;
    if (flipGrade >= 4) sfxPlayGacha('gachaBig', 4);
    else if (flipGrade === 3) sfxPlayGacha('legend', 3);
    else if (flipGrade === 2) sfxPlayGacha('gachaGood', 2);
    else if (onePull) sfxPlayGacha('cardFlip', 1);
  }
  var all = true;
  for (var k = 0; k < _pullFlipCards.length; k++){
    if (!_pullFlipCards[k].flipped){ all = false; break; }
  }
  if (all) finishPullFlipUi();
  return true;
}
function pullSkipFlips(){
  if (_pullFlipDone) return false;
  cancelPullFlipTimers();
  for (var i = 0; i < _pullFlipCards.length; i++) flipPullCard(i);
  finishPullFlipUi();
  return true;
}
function startPullFlip(results){
  _pullFlipCards = [];
  var n = (results && results.length) ? results.length : 0;
  for (var i = 0; i < n; i++){
    var r = results[i] || {}, hero = HERO_BY_ID[r.id] || null;
    var st = pullCardStatus(r, hero);
    _pullFlipCards.push({ grade: hero ? hero.grade : 0, pity: !!r.pity, flipped: false, node: null,
      heroName: hero ? hero.name : '', statusTxt: st.txt });
  }
  _pullFlipDone = _pullFlipCards.length === 0;
  cancelPullFlipTimers();
  var nodes = _pullFlipEls();
  if (nodes){
    for (var k = 0; k < _pullFlipCards.length && k < nodes.length; k++) _pullFlipCards[k].node = nodes[k];
  }
  if (_pullFlipDone){ finishPullFlipUi(); return; }
  var seq = _pullFlipSeq;
  for (var j = 0; j < n; j++){
    var delay = n === 1 ? PULL_FLIP_SINGLE_MS : PULL_FLIP_STEP_MS * (j + 1);
    (function(idx, d, s){
      var tid = setTimeout(function(){
        if (s !== _pullFlipSeq) return;        /* 닫힘·스킵·다음 뽑기로 취소된 뒤의 잔여 콜백 무시 */
        flipPullCard(idx);
      }, d);
      _pullFlipTimers.push(tid);
    })(j, delay, seq);
  }
}

/* ---- ⚡ 자동 연속 뽑기 · 🔁 다시 뽑기 ---- */
function pullRows(n){
  if (n <= 1) return [[0]];
  if (n === 10) return [[0, 1, 2], [3, 4, 5, 6], [7, 8, 9]];   /* 3-4-3 진열 */
  var rows = [], i = 0;
  while (i < n){
    var len = Math.min(3, n - i), row = [];
    for (var k = 0; k < len; k++) row.push(i + k);
    rows.push(row);
    i += len;
  }
  return rows;
}
function pullCurrencyPillHtml(cur){
  if (cur === 'ticket') return '<img src="assets/gui/ic_ticket_s.webp" alt=""><b>' + fmtExact(S.tickets) + '</b>';
  if (cur === 'gold') return '<img src="assets/gui/ic_coin_s.webp" alt=""><b>' + fmt(S.gold) + '</b>';
  return '<img src="assets/gui/ic_gem_s.webp" alt=""><b>' + fmtExact(S.gems) + '</b>';
}
function pullOddsHtml(cur){
  if (cur === 'mixed') cur = 'gem';   /* 혼합 결제(모집권+보석)도 고급 확률·천장 동일 */
  var high = (cur === 'gem' || cur === 'ticket' || cur === 'ad');
  var rates = high ? RATE_GEM : RATE_GOLD;
  var h = '<div class="odds" id="pullOdds">'
    + '<div class="odds-h"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-relic"/></svg><b>등급별 확률</b>'
    + '<span>' + (high ? '고급 모집 · 보석/모집권' : '일반 모집 · 골드') + '</span></div>'
    + '<div class="odds-row">';
  for (var g = 4; g >= 0; g--){
    h += '<span class="oc-chip ' + GRADE_CLS[g] + '">' + GRADE_NAME[g] + '<b>' + ratePctText(rates[g]) + '%</b></span>';
  }
  h += '</div></div>';
  return h;
}
function pullPityHtml(cur){
  if (cur === 'mixed') cur = 'gem';
  if (cur !== 'gem' && cur !== 'ticket' && cur !== 'ad'){
    /* 일반(골드) 모집은 천장 미적용 — 게이지 대신 같은 높이의 고정 안내 줄로 대체해 모달 높이 흔들림 0 */
    return '<div class="pity pity-off" id="pullPity"><div class="pity-top"><span class="pt-l"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-clock"/></svg>일반 모집 · <b>천장 미적용</b></span>'
      + '<span class="pt-r">천장은 고급 모집(보석·모집권) 100회 전용</span></div></div>';
  }
  var n = Math.max(0, Math.min(PITY_MAX, Math.floor(S.pity || 0)));
  var left = Math.max(0, PITY_MAX - n);
  var pct = Math.round((n / PITY_MAX) * 100);
  return '<div class="pity" id="pullPity">'
    + '<div class="pity-top"><span class="pt-l"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-clock"/></svg>천장까지 <b>' + left + '</b>회</span>'
    + '<span class="pt-r">' + PITY_MAX + '회째 전설 ' + Math.round(RATE_PITY[3] * 100) + '% · 신화 ' + Math.round(RATE_PITY[4] * 100) + '% 확정</span></div>'
    + '<div class="pity-bar"><i style="width:' + pct + '%"></i><span></span></div>'
    + '</div>';
}
function pullCardHtml(r, idx){
  var hero = HERO_BY_ID[r.id];
  if (!hero) return '';
  var g = hero.grade;
  var st = pullCardStatus(r, hero);
  var roleIc = hero.role === 'tank' ? 'ic-shield' : (hero.role === 'dealer' ? 'ic-sword' : 'ic-heal');
  var roleBg = hero.role === 'tank' ? '#1c4570' : (hero.role === 'dealer' ? '#6b2416' : '#14512f');
  var h = '<div class="gcard back" data-idx="' + idx + '">'
    + '<img class="cb" src="assets/card_back.png" alt="" draggable="false" decoding="async">'
    + '<i class="sheen" aria-hidden="true"></i>'
    + '<div class="oc">'
    + '<div class="oc-glow"></div>'
    + (g >= 3 ? '<div class="oc-sigil"></div><i class="cnr tl"></i><i class="cnr tr"></i><i class="cnr bl"></i><i class="cnr br"></i>' : '')
    + '<span class="oc-grade">' + GRADE_NAME[g] + '</span>'
    + '<span class="oc-role" style="background:' + roleBg + '"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + roleIc + '"/></svg></span>'
    + '<div class="oc-art">' + (hero.art ? '<img src="' + hero.art + '" alt="" draggable="false" decoding="async">' : '') + '</div>'   /* v1.0.15k — 지연 로딩(lazy) 제거: 카드 뒤집기·천장 연출 순간 빈칸 방지 */
    + '<div class="oc-foot"><span class="oc-name">' + hero.name + '</span><span class="oc-st' + (st.cls ? ' ' + st.cls : '') + '">' + st.txt + '</span></div>'
    + (r.pity ? '<span class="oc-pity">🎯 천장</span>' : '')
    + '</div>'
    + (g === 4 ? '<span class="oc-crest"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-crown"/></svg></span>' : '')
    + (g === 4 ? '<i class="mw w1" aria-hidden="true"></i><i class="mw w2" aria-hidden="true"></i>' : '')
    + '</div>';
  return h;
}
function showPullResult(res, keepAuto){
  res = res || {};
  var results = res.results || [];
  var n = results.length;
  var cur = res.currency || 'gem';
  if (!keepAuto && _pullAuto) pullAutoStop();
  cancelPullAutoTimer();
  _pullState = { currency: cur, count: n };
  var counts = [0, 0, 0, 0, 0], best = 0;
  for (var j = 0; j < n; j++){
    var hj = results[j] ? HERO_BY_ID[results[j].id] : null;
    if (hj){ counts[hj.grade]++; if (hj.grade > best) best = hj.grade; }
  }
  var baseTitle = cur === 'gold' ? '일반 모집' : (cur === 'free' ? '무료 모집' : (cur === 'mixed' ? '고급 모집 (혼합 결제)' : '고급 모집'));
  var costTxt;
  if (cur === 'ad') costTxt = '<span>광고 보상 고급 10회</span>';
  else if (cur === 'free') costTxt = '<span>무료</span>';
  else if (cur === 'ticket') costTxt = '<img src="assets/gui/ic_ticket_s.webp" alt="">' + fmtExact(res.cost || 1) + ' 모집권';
  else if (cur === 'gold') costTxt = '<img src="assets/gui/ic_coin_s.webp" alt="">' + fmt(res.cost || 0);
  else if (cur === 'mixed') costTxt = '<img src="assets/gui/ic_ticket_s.webp" alt="">' + fmtExact(res.ticketsUsed || 0) + ' 모집권 + <img src="assets/gui/ic_gem_s.webp" alt="">' + fmtExact(res.gemsUsed || 0) + ' 보석 소모';
  else costTxt = '<img src="assets/gui/ic_gem_s.webp" alt="">' + fmtExact(res.cost || 0) + ' 보석';
  var rows = pullRows(n);
  var cardsHtml = '';
  for (var ri = 0; ri < rows.length; ri++){
    cardsHtml += '<div class="crow">';
    for (var ci = 0; ci < rows[ri].length; ci++){
      var idx = rows[ri][ci];
      cardsHtml += pullCardHtml(results[idx] || {}, idx);
    }
    cardsHtml += '</div>';
  }
  /* 등급 요약 칩 — 뒤집기가 모두 끝난 뒤(finishPullFlipUi)에만 표시해 스포일러를 막는다 */
  var sumsHtml = '<div class="grade-sums" id="pullSums" hidden>';
  for (var sg = 4; sg >= 0; sg--){
    if (!counts[sg]) continue;
    sumsHtml += '<span class="gs ' + GRADE_CLS[sg] + '">' + GRADE_NAME[sg] + ' <b>' + counts[sg] + '</b></span>';
  }
  sumsHtml += '</div>';
  var pityHits = 0;
  for (var pi = 0; pi < n; pi++) if (results[pi] && results[pi].pity) pityHits++;
  var h = '<div class="gacha-screen" id="pullScreen">'
    + '<div class="gacha-bg"></div><div class="gacha-lattice"></div>'
    + '<div class="mythic-flash" id="mythicFlash" aria-hidden="true"></div>'
    + '<svg class="summon-circle" viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="#d8b15c" stroke-width="1"><circle cx="200" cy="200" r="192" opacity=".14"/><circle cx="200" cy="200" r="180" opacity=".3" stroke-dasharray="2 7"/><circle cx="200" cy="200" r="152" opacity=".12"/><circle cx="200" cy="200" r="120" opacity=".24" stroke-dasharray="14 6"/><circle cx="200" cy="200" r="86" opacity=".12"/></g><g stroke="#c2293c" stroke-width="1" opacity=".55"><path d="M200 4v22M200 374v22M4 200h22M374 200h22"/><path d="M56 56l16 16M344 56l-16 16M56 344l16-16M344 344l-16-16"/></g></svg>'
    + '<div class="gacha-frame" aria-hidden="true"><img class="gc tl" src="assets/gui/corner.webp" alt=""><img class="gc tr" src="assets/gui/corner.webp" alt=""><img class="gc bl" src="assets/gui/corner.webp" alt=""><img class="gc br" src="assets/gui/corner.webp" alt=""></div>'
    + '<div class="gacha-inner">'
    + '<header class="g-top"><div class="g-brand"><span class="crest sm" aria-hidden="true"><img class="crest-img" src="assets/gui/moon_eye_icon.webp" alt="" draggable="false"></span><div><span class="k">CRIMSON ARENA</span><b>용병 모집</b></div></div>'
    + '<div class="g-tr"><span class="cur-pill" id="pullCurPill">' + pullCurrencyPillHtml(cur) + '</span>'
    + '<button class="x-btn" type="button" data-act="closeModal" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-x"/></svg></button></div></header>'
    + '<div class="g-ribbon' + (n === 1 ? ' small' : '') + '" id="pullRibbon"><img src="assets/gui/ribbon_s.webp" alt=""><h1 id="pullTitle">' + baseTitle + '</h1></div>'
    + '<img class="g-divider" src="assets/gui/divider_s.webp" alt="">'
    + '<div class="g-sub"><span>' + (n === 1 ? '1회 소환' : n + '회 연속 소환') + '</span><i>◆</i><span class="cost">' + costTxt + '</span></div>'
    + pullOddsCompactHtml(cur)                       /* 🎲 확률 한 줄 — 뽑기 중·결과 모두 항상 같은 자리(고정 슬롯) */
    + sumsHtml
    + '<div class="cgrid' + (n === 1 ? ' single' : '') + '" id="pullGrid" data-act="pullSkip" role="button" aria-label="카드를 탭하면 전부 엽니다">' + cardsHtml + '</div>'
    + '<div class="m-note pity-note" id="pullPityNote"' + (pityHits ? '' : ' hidden') + '>' + (pityHits ? ('🎯 ' + PITY_MAX + '회 천장 발동! ' + GRADE_NAME[3] + ' ' + Math.round(RATE_PITY[3] * 100) + '% · ' + GRADE_NAME[4] + ' ' + Math.round(RATE_PITY[4] * 100) + '% 확정 추첨 · 카운트 리셋') : '') + '</div>'
    + pullOddsHtml(cur)
    + '<footer class="g-foot">'
    + '<div class="pull-notice" id="pullNotice" role="status" aria-live="polite" hidden></div>'
    /* 🎯 천장 게이지 — 푸터 고정 슬롯 첫 줄. 자동 연속 뽑기 중에도 항상 표시(매 회차 실시간 갱신) · 높이 고정(출렁임 0) */
    + pullPityHtml(cur)
    + pullAutoSegHtml()
    + '<div class="frow">'
    + '<button class="fbtn tg" type="button" data-act="pullAuto" id="pullAutoBtn"><svg class="fi" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-bolt"/></svg><span id="pullAutoLabel">자동 연속 뽑기</span></button>'
    + '<button class="fbtn tg" type="button" data-act="pullAgain" id="pullAgainBtn" hidden><svg class="fi" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-repeat"/></svg><span id="pullAgainLabel">' + n + '회 다시 뽑기</span></button>'
    + '</div>'
    + '<button class="fbtn tv big" type="button" data-act="closeModal" id="pullConfirmBtn">확인</button>'
    + '</footer>'
    + '</div></div>';
  /* v1.0.15f — 뽑기 사운드 타이밍: 1뽑(results.length===1)은 창 열림 때 시작음 X(앞면 공개 시점에 flipPullCard 가 등급별 딱 1개만) ·
     10연차(results.length>1)는 창 열림 때 카드 셔플 gacha(0.88초)만 일반 채널로 재생(팡파레 채널과 별도) */
  if (n > 1 && typeof sfxPlay === 'function') sfxPlay('gacha');
  openModal(h, 'pull');
  startPullFlip(results);
  syncPullAutoUi();
}
/* 현재 뽑기 방식 그대로 한 번 더 (고급 10회는 모집권 우선 · 부족분 보석 27/장 혼합 결제) */
function repeatPullFromState(preferTicket){
  var st = _pullState;
  if (!st) return {ok:false, msg:'다시 뽑을 수 없습니다'};
  if (st.count === 10 && (st.currency === 'gem' || st.currency === 'ticket' || st.currency === 'mixed')) return pullAutoCost10();
  if (preferTicket && (st.currency === 'ad' || st.currency === 'free')) return {ok:false,msg:'무료·광고 모집은 자동 연속할 수 없습니다'};
  if (preferTicket && (st.currency === 'gem' || st.currency === 'ticket' || st.currency === 'mixed')) return pullAutoCost10();
  if (st.currency === 'gem') return pullAutoCost1();
  if (st.currency === 'gold') return pullHeroes('gold', st.count);
  if (st.currency === 'ticket') return pullAutoCost1();
  if (st.currency === 'free') return doFreePull();
  if (st.currency === 'ad') return {ok:false, msg:'광고 보상 모집은 모집 탭의 고급 10회 버튼에서 다시 이용할 수 있습니다'};
  return {ok:false, msg:'다시 뽑을 수 없습니다'};
}
function pullAgain(){
  if (!_pullState) return false;
  if (_pullAuto) pullAutoStop();
  cancelPullAutoTimer();
  var res = repeatPullFromState();
  if (!res || !res.ok){
    if (typeof pullToast === 'function') pullToast((res && res.msg) || '재화가 부족합니다');
    else if (typeof toast === 'function') toast((res && res.msg) || '재화가 부족합니다');
    return false;
  }
  if (typeof markPanelDirty === 'function') markPanelDirty();
  showPullResult(res);
  return true;
}
var MYTHIC_TITLE_TXT = '👑 신화 강림!';
function pullHasMythic(){
  for (var i = 0; i < _pullFlipCards.length; i++){
    if (_pullFlipCards[i].grade >= 4) return true;
  }
  return false;
}
function pullAutoHasLegend(){
  for (var i = 0; i < _pullFlipCards.length; i++){
    if (_pullFlipCards[i].grade >= 3) return true;
  }
  return false;
}
/* 선택한 중지 조건(제한 없이 / 신화 멈춤 / 전설+ 멈춤)에 해당하는 카드가 있으면 그 종류를 반환 */
function pullAutoStopHit(){
  if (_pullAutoCond === 'none') return '';
  for (var i = 0; i < _pullFlipCards.length; i++){
    var g = _pullFlipCards[i].grade;
    if (_pullAutoCond === 'mythic' && g >= 4) return 'mythic';
    if (_pullAutoCond === 'legend' && g >= 3) return 'legend';
  }
  return '';
}
/* 자동 연속 다음 회차를 실제로 실행한다. immediate=true 면 대기 없이 즉시 실행 (결과 화면 버튼·모집 패널 시작용).
   이미 화면에 떠 있던 이전 회차의 전설/신화는 판정하지 않고, 새로 뽑은 회차의 공개가 끝난 뒤 maybeAutoPullNext 에서 판정한다. */
function pullAutoRunNext(immediate){
  if (!_pullAuto) return false;
  if (!modalOpen()){ pullAutoStop(); return false; }
  cancelPullAutoTimer();
  var res = repeatPullFromState(true);
  /* ② 재화/티켓 부족 → 정지 */
  if (!res || !res.ok){ pullAutoStop((res && res.msg) ? res.msg : '재화가 부족해 자동 연속 뽑기를 중지했습니다'); return false; }
  if (typeof markPanelDirty === 'function') markPanelDirty();
  showPullResult(res, true);
  return true;
}
function maybeAutoPullNext(){
  if (!_pullAuto) return false;
  if (!_pullFlipDone) return false;
  /* ① 방금 공개가 끝난 '새 회차'가 선택한 중지 조건에 해당 → 정지 */
  var hit = pullAutoStopHit();
  if (hit){ pullAutoStop(hit === 'mythic' ? '신화 획득 — 자동 연속 뽑기 중지' : '전설 이상 획득 — 자동 연속 뽑기 중지'); return false; }
  if (_pullAutoTimer) return false;
  var seq = _pullFlipSeq;
  _pullAutoTimer = setTimeout(function(){
    _pullAutoTimer = null;
    if (seq !== _pullFlipSeq || !_pullAuto || !modalOpen()) return;
    pullAutoRunNext(false);
  }, PULL_AUTO_DELAY_MS);
  return true;
}
function togglePullAuto(){
  /* ③ 유저가 ⏸ 중지 → 정지 */
  if (_pullAuto){ pullAutoStop(); return false; }
  _pullAuto = true;
  syncPullAutoUi();
  /* 기존 결과 화면에 전설/신화가 이미 떠 있더라도 무시하고 즉시 다음 회차를 실행한다 */
  return pullAutoRunNext(true);
}
/* 모집 패널의 ⚡ 자동 연속 버튼 — 결과 화면을 거치지 않고 바로 첫 회차부터 자동 연속 시작
   (모집권이 10장 이상이면 모집권 10장 우선 소모 → 부족하면 보석 270개 소모) */
function startPullAutoFromPanel(kind, count){
  if (_pullAuto) pullAutoStop();
  cancelPullAutoTimer();
  var k = kind === 'gold' ? 'gold' : 'gem';
  var n = count || 10;
  var res = k === 'gem' ? (n === 10 ? pullAutoCost10() : pullAutoCost1()) : pullHeroes(k,n);
  if (!res || !res.ok){
    if (typeof pullToast === 'function') pullToast((res && res.msg) || '재화가 부족합니다');
    else if (typeof toast === 'function') toast((res && res.msg) || '재화가 부족합니다');
    return false;
  }
  _pullAuto = true;
  if (typeof markPanelDirty === 'function') markPanelDirty();
  showPullResult(res, true);
  syncPullAutoUi();
  return true;
}
/* ---- 던전 미니 전투 결과 ---- */
function showDungeonResult(res){
  var isGem = res.kind === 'gem';
  var h = '<h2>' + res.name + (res.killed ? ' 돌파!' : ' 전투 종료') + '</h2>';
  h += '<div class="m-sub">' + res.target + ' · Tier ' + res.tier + ' · '
    + (res.killed ? ('제한시간 내 처치 성공 (' + res.timeUsed.toFixed(1) + '초)') : ('누적 피해 ' + pctText(res.ratio) + ' 달성')) + '</div>';
  if (isGem){
    /* v1.1.0b — 보석 광산 보상 내역 명시: 기본 보상 / 추가 보상(성물 gemMul %) / 총 지급량 (지급은 위에서 1회만 · 중복 지급 없음) */
    var gBase = (res.gemsBase != null) ? res.gemsBase : res.gems;
    var gExtra = (res.gemsExtra != null) ? res.gemsExtra : 0;
    var gTotal = (res.gemsGained != null) ? res.gemsGained : res.gems;
    var mulPct = res.gemMulPct || 0;
    var precisionLoss = res.gemsWalletDelta != null && res.gemsWalletDelta !== gTotal;
    var rewardLabel = precisionLoss ? '계산된 지급량' : '총 지급량';
    h += '<div class="m-big">보석 +' + fmtExact(gTotal) + '<small>' + rewardLabel + '</small></div>';
    h += '<div class="dg-reward-lines">'
      + '<div class="dg-rl"><span>기본 보상</span><b>+' + fmtExact(gBase) + '</b></div>'
      + '<div class="dg-rl"><span>추가 보상 · ' + (mulPct > 0 ? ('성물 보석 획득 +' + mulPct + '%') : '성물 보석 획득 없음') + '</span><b>+' + fmtExact(gExtra) + '</b></div>'
      + '<div class="dg-rl total"><span>' + rewardLabel + '</span><b>+' + fmtExact(gTotal) + '</b></div>'
      + '</div>';
    if (precisionLoss) h += '<div class="m-note">현재 보석 잔액이 매우 커 수치 정밀도 때문에 표시·실제 증가량에 차이가 있습니다.</div>';
  } else {
    h += '<div class="m-big">+' + fmtGold(res.gold)
      + '<small>처치 보상 +' + fmtGold(res.fullGold) + '</small></div>';
  }
  /* 황금 유적은 골드 전용 던전 — 보석 보상 없음 */
  if (res.killed && res.nextTier){
    h += '<div class="m-note dg-next-note">' + (isGem
      ? ('Tier ' + res.nextTier + ' 해금! 다음 보상이 ' + fmtExact(gemMineRewardAtTier(res.nextTier)) + ' 보석으로 늘어납니다.')
      : ('Tier ' + res.nextTier + ' 해금! 다음 보상이 ' + DUNGEON_TIER_REWARD + '배로 늘어납니다.')) + '</div>';
  } else if (res.killed && res.tierLocked){
    h += '<div class="m-note">Tier ' + (res.tier + 1) + '는 윤회 ' + DUNGEON_TIER_REBIRTH + '회 후 해금됩니다.</div>';
  } else if (!res.killed){
    h += '<div class="m-note">처치하면 전액 보상과 다음 Tier 해금! 제한시간 13초 동안 ⚡ 자동 지휘 강타가 쏟아집니다.</div>';
  }
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  openModal(h);
}

/* ---- 최초 돌파 마일스톤 보상 ---- */
function showMilestoneReward(rw){
  if (!rw || !rw.modal) return;
  showMilestoneModal(rw);
}
/* 스토리 팝업이 뜨는 구간의 챕터 대보스 최초 돌파 보상은 별도 모달 대신
   다음 챕터 스토리 카드(하단)에 합쳐 표시하도록 대기시킨다. */
var _pendingChapterReward = null;
function queueChapterReward(rw){
  _pendingChapterReward = rw || null;
  return _pendingChapterReward;
}
function milestoneRewardLine(rw){
  if (!rw) return '';
  var t = '🎁 최초 돌파 보상 · 보석 +' + fmtExact(rw.gems);
  if (rw.gold) t += ' · 골드 +' + fmt(rw.gold);
  if (rw.tickets) t += ' · 모집권 +' + fmtExact(rw.tickets);
  return t;
}
function showMilestoneModal(rw){
  /* v1.1.0c — 보상은 claimMilestone에서 이미 지급. 별도 보상창만 토스트로 교체.
     showChapterOverlay/순환 카드·보상 지급·최초 기록은 변경하지 않는다. */
  if (!rw) return;
  toast('Stage ' + rw.stage + ' 최초 돌파! · ' + milestoneRewardLine(rw));
}

/* ---- 윤회 결과 (성물 소환) ---- */
function showRebirthResultModal(rr){
  if (typeof sfxPlay === 'function') sfxPlay('relic');
  var h = '<h2>윤회 완료</h2>';
  h += '<div class="m-sub">훈장 +' + rr.medals + ' (누적 ' + rr.total + ') · ' + rr.startStage + '스테이지에서 재출발</div>';
  if (rr.relic){
    var rc = SANCTUM_RARITIES[rr.relic.rarity];
    h += '<div class="relic-summon-title">성물 소환 결과</div>';
    h += '<div class="relic-pull" style="--sc:' + rc.color + '">'
      + '<span class="rp-rarity">' + rc.name + '</span>'
      + '<b>' + rr.relic.relic.name + (rr.relic.isNew ? ' <em>NEW!</em>' : ' <em>Lv ' + rr.relic.level + ' +1</em>') + '</b>'
      + '<span>' + rr.relic.relic.desc + '</span>'
      + '</div>';
  }
  if (rr.unlocked && rr.unlocked.length){
    h += '<div class="m-note">새 해금: ' + rr.unlocked.map(function(u){ return u.name; }).join(', ') + '</div>';
  }
  h += '<div class="m-note">🔄 초기화: 영웅Lv·유물·궁극기·스테이지 · ✅ 유지: 영웅·성물·특성·보석·특전</div>';
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  openModal(h);
}

/* ---- 오프라인 방치 보상 ---- */
/* v1.0.12 — 모달을 띄우는 시점에 보상을 먼저 claimOffline() 으로 지급 완료한다(버튼 [확인]).
   예전에는 [수령하기]를 눌러야 지급돼, 모달 바깥 터치·다른 모달에 덮임·새로고침으로 창이 닫히면 보상이 사라졌다.
   중복 지급 방지: 보상 객체의 _claimed 플래그 + _pendingOffline 은 2배 광고(48-ads.js)용으로만 유지하고 닫을 때 비운다. */
function showOfflineModal(rew){
  /* v1.0.11 — 오픈베타 이벤트(오프라인 방치 보상 100%) 배지 1줄 (강제 팝업 없음 · 모달 안 배지만) */
  var evtOn = (typeof OFFLINE_EVENT_ACTIVE !== 'undefined') ? !!OFFLINE_EVENT_ACTIVE : !!(rew && rew.event);
  if (rew && !rew._claimed){
    rew._claimed = true;                         /* 같은 객체 중복 호출·재오픈에도 1회만 지급 */
    claimOffline(rew);
    if (typeof markPanelDirty === 'function') markPanelDirty();
  }
  var h = '<h2>원정에서 돌아왔습니다</h2>'
    + '<div class="m-sub">용병단이 ' + durationText(rew.ms) + ' 동안 자동으로 사냥했습니다.</div>'
    + (evtOn ? '<div class="offline-event-badge" role="note">🎉 오픈베타 이벤트 · 방치 보상 100% 적용 중!</div>' : '')
    + '<div class="m-big">+' + fmtGold(rew.gold) + '<small>Stage ' + S.stage + ' 방치 보상</small></div>'
    + '<div class="m-note">최대 ' + Math.round(offlineCapMs() / 3600000) + '시간까지 쌓입니다.</div>'
    + '<div class="m-actions m-stack">'
    + (typeof doubleOffBtnHtml === 'function' ? doubleOffBtnHtml(rew) : '')   /* ⏳ 2배 받기 (15초) — rewarded.enabled=false 면 빈 문자열 */
    + '<button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  openModal(h, 'offline');
}
/* v1.0.9 — 오프라인 방치 보상 표시 분기:
   · 5분(300000ms) 이상 → 수령 팝업 모달(showOfflineModal)을 띄운다 (true 반환)
   · 1분 이상 ~ 5분 미만 → 팝업 없이 조용히 자동 지급 + 짧은 토스트 1줄 (false 반환 · S.prevSavedAt 갱신으로 중복 지급 방지) */
function presentOfflineReward(rew){
  if (!rew) return false;
  var minMs = (typeof OFFLINE_MODAL_MIN_MS === 'number') ? OFFLINE_MODAL_MIN_MS : 300000;
  if (rew.ms < minMs){
    claimOffline(rew);
    toast('방치 보상 +' + ((typeof fmtGoldText === 'function') ? fmtGoldText(rew.gold) : fmt(rew.gold)) + ' 자동 수령');
    return false;
  }
  _pendingOffline = rew;
  showOfflineModal(rew);
  return true;
}

/* ---- 📅 7일 순환 출석체크 모달 ----
   7일차에는 전설~신화 영웅 1명이 확정 지급된다. (화면 문구에는 확률 퍼센트를 표기하지 않는다) */
function attendanceRewardText(ar){
  var parts = [];
  if (ar.gems > 0) parts.push('보석 +' + fmtExact(ar.gems));
  if (ar.gold > 0) parts.push('골드 +' + fmt(ar.gold));
  if (ar.tickets > 0) parts.push('고급 모집권 +' + fmtExact(ar.tickets) + '장');
  if (ar.legend){
    parts.push('[' + ar.legend.gradeName + '] ' + ar.legend.name + (ar.legend.isNew ? ' 획득!' : ' 확정'));
    parts.push('전설~신화 영웅 확정');
  }
  return parts.join(' · ');
}
function attendanceRewardCell(dayIdx){
  /* v1.0.15b — 1~7일차 칸에 보상 숫자가 뚜렷하게 보이도록 main(숫자)·sub(종류)·extra(추가)로 나눈다 */
  var rw = attendanceRewardFor(dayIdx);
  var icon = rw.legend ? '👑' : ((rw.tickets > 0 && !rw.gems) ? '🎫' : '💎');
  var main = '', sub = '', extra = '';
  if (rw.legend){
    main = '+' + fmtExact(rw.gems); sub = '보석'; extra = '전설~신화 확정';
  } else if (rw.tickets > 0){
    main = fmtExact(rw.tickets) + '장'; sub = '모집권'; extra = rw.gold > 0 ? ('+' + fmt(rw.gold) + ' 골드') : '';
  } else if (rw.gems > 0){
    main = '+' + fmtExact(rw.gems); sub = '보석';
  } else if (rw.gold > 0){
    main = '+' + fmt(rw.gold); sub = '골드';
  }
  var txt = main + ' ' + sub + (extra ? ' ' + extra : '');
  return {icon: icon, txt: txt, main: main, sub: sub, extra: extra};
}
function showAttendanceModal(result){
  var claimedToday = attendanceClaimedToday();
  var curIdx = attendanceDayIndex();
  var just = (result && result.ok) ? result : null;
  var h = '<div class="att-modal">';
  h += '<h2>📅 7일 출석체크</h2>';
  h += '<div class="m-sub">매일 1회 출석 보상! 7일차에는 <b>전설~신화 영웅 1명</b>이 확정 지급되고, 7일 후 다시 1일차부터 순환합니다.</div>';
  h += '<div class="att-progress">';
  if (just) h += '✅ ' + just.day + '일차 출석 완료!<small>다음 출석은 내일</small>';
  else if (claimedToday) h += '✅ 오늘 출석 완료!<small>내일 다시 뵙겠습니다 · 다음 ' + (curIdx + 1) + '일차</small>';
  else h += '🎁 오늘은 ' + (curIdx + 1) + '일차 보상!<small>하루 1회 · 이번 순환 ' + curIdx + ' / 7 완료</small>';
  h += '</div>';
  h += '<div class="att-grid">';
  for (var i = 0; i < 7; i++){
    var cell = attendanceRewardCell(i);
    var state;
    if (just){
      state = (i === just.dayIdx) ? 'just' : ((i < just.dayIdx) ? 'done' : 'up');
    } else if (claimedToday){
      state = (i < curIdx) ? 'done' : 'up';
    } else {
      state = (i < curIdx) ? 'done' : (i === curIdx ? 'today' : 'up');
    }
    h += '<div class="att-day d' + (i + 1) + ' ' + state + '">'
      + '<span class="ad-num">' + (i + 1) + '일차' + (i === 6 ? ' · 확정' : '') + '</span>'
      + '<span class="ad-ico">' + cell.icon + '</span>'
      + '<span class="ad-txt"><b class="ad-main">' + cell.main + '</b><em class="ad-sub">' + cell.sub + '</em>'
      + (cell.extra ? '<em class="ad-sub ad-extra">' + cell.extra + '</em>' : '') + '</span>'
      + '<span class="ad-mark">✓ 수령</span>'
      + '</div>';
  }
  h += '</div>';
  if (just){
    h += '<div class="att-result"><b>🎉 ' + just.day + '일차 출석 보상 수령!</b>';
    h += '<span class="att-result-line">' + attendanceRewardText(just) + '</span>';
    if (just.legend){
      var lg = just.legend;
      var statusTxt = lg.isNew ? '새 영웅이 용병단에 합류했습니다!'
        : (lg.soul ? ('최대 성급 중복 → ' + GRADE_NAME[lg.grade] + ' 영혼 파편 +' + lg.soul) : ('중복 +1' + (lg.upgraded ? ' · ★' + lg.star + ' 승급!' : '')));
      h += '<div class="att-legend ' + GRADE_CLS[lg.grade] + '">'
        + '<b>[' + lg.gradeName + '] ' + lg.name + (lg.isNew ? '<em>NEW!</em>' : (lg.upgraded ? '<em>★' + lg.star + ' 승급!</em>' : '')) + '</b>'
        + '<span>' + statusTxt + '</span>'
        + '</div>';
    }
    h += '</div>';
  } else if (claimedToday){
    h += '<div class="m-note">오늘 출석 보상을 이미 받았습니다. 내일 다시 받을 수 있습니다.</div>';
  }
  h += '<div class="att-prob">7일차 확정 추첨: 전설~신화 영웅 1명 확정 · 7일 후 1일차부터 다시 순환</div>';
  if (just || claimedToday){
    h += '<div class="m-actions att-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  } else {
    h += '<div class="att-sub-btns">'
      + '<button class="btn" type="button" data-act="closeModal">나중에</button>'
      + '<button class="btn gold" type="button" data-act="claimAttendance">🎁 ' + (curIdx + 1) + '일차 보상 받기</button>'
      + '</div>';
  }
  h += '</div>';
  openModal(h, 'attendance');
}
/* 입장 후 오늘 출석을 아직 안 받았으면 출석 모달 자동 오픈 — 다른 모달·오버레이가 떠 있으면 양보.
   v1.0.15j — 미수령 우편이 있고 오늘 아직 우편함 자동 오픈을 안 했으면 출석보다 먼저 우편함 모달(하루 1회). */
function maybeOpenAttendanceModal(){
  if (!S) return false;
  if (modalOpen()) return false;
  if (typeof introOpen === 'function' && introOpen()) return false;
  if (typeof chapterOpen === 'function' && chapterOpen()) return false;
  if (typeof cycleOpen === 'function' && cycleOpen()) return false;
  if (typeof titleOpen === 'function' && titleOpen()) return false;
  if (typeof window !== 'undefined' && typeof window.caMailAutoOpenIfPending === 'function' && window.caMailAutoOpenIfPending()) return true;
  if (typeof attendancePendingToday === 'function' && !attendancePendingToday()) return false;
  showAttendanceModal();
  return true;
}

/* ---- 첫 실행 안내 ---- */
function showIntroModal(){
  var h = '<h2>크림슨 아레나: 무한 윤회</h2>'
    + '<div class="m-sub">크림슨 용병단이 잿빛 들판에 도착했습니다.</div>'
    + '<ul class="camp-list" style="margin-top:12px">'
    + '<li><span>전투</span><b>화면을 탭하면 지휘 강타</b></li>'
    + '<li><span>성장</span><b>파티 · 스킬 · 유물 · 원정</b></li>'
    + '<li><span>방치</span><b>닫아도 최대 12시간 보상</b></li>'
    + '</ul>'
    + '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">출발</button></div>';
  openModal(h, 'intro');
}

/* ---- v1.0.15g — STAGE 배지 탭: 파밍 방식 하이브리드 전환 모달 ---- */
function showFarmModal(){
  if (!S) return;
  var auto = farmModeIsAuto();
  var cur = (S.bossFail > 0) ? retreatStage(S.bossFail) : (S.stage || 1);
  var safe = safeFarmStage(S.bossFail > 0 ? retreatStage(S.bossFail) : Math.max(1, (S.stage || 1) - 1));
  var fixed = S.bossFail > 0 ? retreatStage(S.bossFail) : (S.stage || 1);
  var chal = farmChallengeTarget();
  var blocked = !!(S.hold || S.bossFail > 0 || (typeof B !== 'undefined' && B.wipeT > 0));
  var stateTxt = blocked ? (auto ? '🛡 안전 파밍 중' : '📍 이전 층 고정 파밍 중') : '⚔ 자동 진행 중';
  var h = '<div class="farm-modal">'
    + '<h2>파밍 방식</h2>'
    + '<div class="m-sub">STAGE 배지를 눌러 안전 파밍과 최고 층 도전을 바로 바꿉니다.</div>'
    + '<div class="farm-current">현재 <b>Stage ' + (S.stage || 1) + '</b> · 최고 기록 <b>Stage ' + (S.maxStage || 1) + '</b>'
    + (S.bossFail > 0 ? ' · 실패한 도전 <b>Stage ' + S.bossFail + '</b>' : '')
    + '<br>' + stateTxt + ' — 전멸해도 골드 0으로 죽기만 하지 않습니다.</div>'
    + '<div class="farm-opts">'
    + '<button class="farm-opt' + (auto && blocked ? ' on' : '') + '" type="button" data-act="farmGoSafe">'
    + '<span class="fo-ic">🛡</span><span class="fo-tx"><b>안전 파밍 · Stage ' + safe + '</b><span>안전하게 잡히는 가장 높은 층에서 꾸준히 골드를 모읍니다 (자동)</span></span>'
    + (auto && blocked ? '<span class="fo-now">사용 중</span>' : '') + '</button>'
    + '<button class="farm-opt' + (!auto && blocked ? ' on' : '') + '" type="button" data-act="farmGoFixed">'
    + '<span class="fo-ic">📍</span><span class="fo-tx"><b>이전 층 고정 파밍 · Stage ' + fixed + '</b><span>실패 지점 바로 앞 일반 층에 머물러 수동으로만 다시 도전합니다</span></span>'
    + (!auto && blocked ? '<span class="fo-now">사용 중</span>' : '') + '</button>'
    + '<button class="farm-opt" type="button" data-act="farmChallenge">'
    + '<span class="fo-ic">⚔</span><span class="fo-tx"><b>최고 층 도전 · Stage ' + chal + '</b><span>' + (S.bossFail > 0 ? '실패한 보스에 다시 도전' : '다음 층으로 올라가 자동 진행을 다시 켭니다') + '</span></span></button>'
    + '</div>'
    + '<div class="farm-note">안전 파밍 하한은 실패 지점보다 최대 ' + FARM_SAFE_DROP + '층 아래입니다. 층이 높을수록 골드가 많아 안전한 최고 층을 고릅니다.</div>'
    + '<div class="m-actions"><button class="btn" type="button" data-act="closeModal">닫기</button></div>'
    + '</div>';
  openModal(h, 'farm');
}

/* ---- 윤회 확인 ---- */
function showRebirthModal(){
  var gain = rebirthMedalGain();
  if (!canRebirth()){ toast('Stage ' + REBIRTH_MIN + ' 이상에서만 가능합니다'); return; }
  var curTotal = (S.medalTotal != null) ? S.medalTotal : S.medals;
  var nextTotal = curTotal + gain;
  var curRb = (S.rebirths || 0), nextRb = curRb + 1;
  /* v1.0.15g — 이번 윤회로 해금되는 특전 / 다음 특전 (실제 REBIRTH_UNLOCKS 기준) */
  var newly = [], nextU = null;
  for (var ui = 0; ui < REBIRTH_UNLOCKS.length; ui++){
    var uu = REBIRTH_UNLOCKS[ui];
    if (uu.need <= curRb) continue;
    if (uu.need <= nextRb) newly.push(uu);
    else if (!nextU || uu.need < nextU.need) nextU = uu;
  }
  var unlockHtml = '';
  if (newly.length){
    unlockHtml += '<div class="m-note">🎉 이번 윤회로 해금 · ' + newly.map(function(u){ return '윤회 ' + u.need + '회 <b>' + u.name + '</b> — ' + u.desc; }).join('<br>') + '</div>';
  }
  if (nextU){
    unlockHtml += '<div class="m-note">🔜 다음 특전 해금 · 윤회 ' + nextU.need + '회 <b>' + nextU.name + '</b> — ' + nextU.desc + ' (' + (nextU.need - nextRb) + '회 남음)</div>';
  }
  /* 🏅 v1.0.17b — 이전 최고층(lifetimeMaxStage)보다 낮은 층에서 윤회하면 시작 골드가 줄어든다 — 실수 방지 경고
     (시작 골드 = max(이번 회차 기준, 통산 최고층 기준 × 50% 하한) · 메아리 2× 종료 층수는 통산 최고층 80% 로 유지) */
  var lowRebirthWarn = '';
  var lifeMax = Math.max(0, Math.floor(safeNum(S.lifetimeMaxStage, 0)));
  var curMaxStage = Math.max(0, Math.floor(safeNum(S.maxStage, 0)));
  if (lifeMax > curMaxStage){
    lowRebirthWarn = '<div class="m-note m-warn">⚠️ 이전 최고층 <b>' + fmt(lifeMax) + '층</b>보다 낮아 시작 골드가 줄어듭니다'
      + '<small>지금 Stage ' + fmt(curMaxStage) + ' 기준으로 윤회합니다 · 시작 골드는 이전 최고층 기준의 50%까지 보장 · 계속 올리면 이전만큼 받습니다</small></div>';
  }
  var h = '<h2>윤회</h2>'
    + '<div class="m-sub">용병단이 모래시계를 뒤집고 첫 걸음으로 되돌아갑니다.</div>'
    + lowRebirthWarn
    + '<div class="m-big">+' + gain + ' 훈장<small>보유 ' + S.medals + ' → ' + (S.medals + gain) + ' · 누적 ' + nextTotal + '</small></div>'
    + '<div class="m-note">훈장 보너스 · <b>공격 +' + pctText(rebirthAtkMulAt(nextTotal) - 1) + ' · 골드 +' + pctText(rebirthGoldMulAt(nextTotal) - 1) + '</b>'
    + ' (지금 공격 +' + pctText(rebirthAtkMulAt(curTotal) - 1) + ' · 골드 +' + pctText(rebirthGoldMulAt(curTotal) - 1) + ' · 훈장 1개당 공격 +20% / 골드 +15%)</div>'
    + '<div class="m-note">💰 윤회 후 이미 돌파한 5·10·15… 스테이지에 다시 도달하면 돌파 골드 100% 재지급</div>'
    + unlockHtml
    + '<div class="kept-rows">'
    + '<p class="kept-row keep-row"><span class="keep">✅ 유지</span> 영웅·성급·성물·특성·보석·특전·던전Tier</p>'
    + '<p class="kept-row reset-row"><span class="reset">🔄 초기화</span> 영웅Lv·유물·궁극기·스테이지(' + fastStartStage() + '부터)·골드</p>'
    + '</div>'
    + '<div class="m-note">성물 소환 1회 (희귀~전설 · 중복 시 Lv+1)</div>'
    + '<div class="m-actions"><button class="btn" type="button" data-act="closeModal">돌아가기</button>'
    + '<button class="btn gold" type="button" data-act="rebirthGo">윤회</button></div>';
  openModal(h);
}

/* ---- 세이브 슬롯 삭제 확인 (슬롯 1·2·3 공통) ---- */
function showDeleteSlotModal(n){
  var slot = parseInt(n, 10);
  if (!(slot === 1 || slot === 2 || slot === 3)){
    toast('잘못된 슬롯 번호입니다');
    showSettingsModal();
    return;
  }
  var active = (slot === activeSlot);
  var other = 0;
  if (active){
    for (var k = 1; k <= 3; k++){ if (k !== slot && slotSummary(k).exists){ other = k; break; } }
  }
  var h = '<h2>🗑️ 세이브 슬롯 삭제</h2>'
    + '<div class="m-sub">슬롯 ' + slot + ' 데이터를 완전히 삭제하고 빈 슬롯으로 비우시겠습니까? (다른 슬롯은 안전)</div>'
    + (active
        ? (other
            ? '<div class="m-note">지금 사용 중인 슬롯입니다. 삭제하면 남아 있는 슬롯 ' + other + '로 자동 전환됩니다.</div>'
            : '<div class="m-note">지금 사용 중인 유일한 슬롯입니다. 삭제하면 새 회차로 시작합니다.</div>')
        : '<div class="m-note">이 슬롯의 용병 · 유물 · 훈장 기록이 모두 사라지며 되돌릴 수 없습니다.</div>')
    + '<div class="m-actions"><button class="btn" type="button" data-act="deleteSlotCancel">취소</button>'
    + '<button class="btn crimson" type="button" data-act="deleteSlotGo" data-id="' + slot + '">🗑️ 삭제</button></div>';
  openModal(h);
}

/* ---- 기록 초기화 (1슬롯 통합 — 메인 세이브) ---- */
function showResetModal(){
  var h = '<h2>기록 초기화</h2>'
    + '<div class="m-sub">이 기기의 모든 용병 · 유물 · 훈장 기록이 사라지며 되돌릴 수 없습니다.</div>'
    + '<div class="m-note">Google 클라우드 연동 중이면 [🗑️ 클라우드 데이터 삭제]도 함께 진행해야 완전히 새로 시작됩니다. (BGM·효과음 설정은 유지됩니다)</div>'
    + '<div class="m-actions"><button class="btn" type="button" data-act="closeModal">취소</button>'
    + '<button class="btn crimson" type="button" data-act="resetGo">초기화</button></div>';
  openModal(h);
}

function hardReset(){
  try {
    var keys = ['stats', 'heroes', 'relics', 'ults', 'flags', 'meta'];
    var p = slotPrefix(activeSlot);           /* 현재 슬롯의 키만 지운다 (다른 슬롯 보존) */
    for (var i = 0; i < keys.length; i++) localStorage.removeItem(p + keys[i]);
    localStorage.removeItem('cg:mailAutoDate');   /* v1.0.15k — 초기화 직후 재진입 시 미수령 우편함이 출석보다 먼저 다시 자동 오픈되도록 */
    localStorage.removeItem('cg:guided');         /* v1.0.17 — 기록 초기화 시 첫 1분 모집 탭 가이드(.pulse)도 다시 표시 */
  } catch (e) {}
  _saveCache = {};
  _pendingOffline = null;          /* v1.0.12 — 초기화 시 이전 세이브의 대기 보상을 새 상태에 지급하지 않도록 비운다 */
  S = defaultState();
  B.cd = {shield:0, meteor:0, heal:0};
  B.wipeT = 0; B.spawnT = 0; B.tapCd = 0; B.guardT = 0; B.guardRed = 0;
  if (typeof resetBattleBuffs === 'function') resetBattleBuffs();
  B.dungeon = null;
  B.lastDungeon = null;
  buildUnits(true);
  startStage(1);
  activeTab = 'party';
  if (typeof campSubTab !== 'undefined') campSubTab = 'main';
  if (typeof invalidateCampRender === 'function') invalidateCampRender();   /* v1.0.15 — 원정 탭 재사용 서명 비우기 */
  renderPartyArt();
  renderTabs();
  if (typeof initGuide === 'function') initGuide();   /* v1.0.17b — 기록 초기화로 cg:guided 가 지워지면 모집 탭 .pulse 를 바로 다시 표시 */
  closeModal();
  if (typeof fxCanvasSync === 'function') fxCanvasSync();   /* v1.0.12 — 초기화 기본값(이펙트 ON)에 맞춰 #fxCanvas 표시 동기화 */
  saveGame('reset');
  if (typeof bgmSyncBtn === 'function') bgmSyncBtn();
  /* 초기화로 기본값(BGM ON)이 되면 이어서 재생 */
  if (typeof bgmOn === 'function' && bgmOn() && typeof bgmRetryNow === 'function') bgmRetryNow();
  markPanelDirty();
  toast('기록을 초기화했습니다');
}

/* ---- 페이지 전환 ---- */
function onVisibility(){
  var hidden = (typeof document.hidden === 'boolean') ? document.hidden : false;
  if (hidden){
    stopLoop();
    /* v12 — 예약된 디바운스 저장이 있으면 즉시 flush (숨김 순간까지 연타한 내역 보존) */
    if (typeof flushScheduledSave === 'function') flushScheduledSave('hide'); else saveGame('hide');
    if (typeof bgmPause === 'function') bgmPause();
    _bgmNeedRetry = true;             /* 돌아오면 다시 재생 시도 */
  } else {
    startLoop();
    if (typeof sfxResume === 'function') sfxResume();
    if (typeof bgmOnReturn === 'function') bgmOnReturn();
    if (!modalOpen()){
      var rew = offlineReward(S.lastSavedAt);
      if (rew) presentOfflineReward(rew);
    }
  }
}

/* 📱 모바일 더블탭·핀치 확대 방지 — 버튼 연타 click·스크롤은 절대 막지 않는다.
   · touch-action: manipulation(CSS)이 iOS 13.4+ / 안드로이드 크롬에서 더블탭 확대를 차단
   · iOS Safari 핀치 확대는 gesturestart/gesturechange/gestureend preventDefault 로 차단
   · touchend 더블탭 보완은 터치 액션 미지원 구형 웹뷰용 — 버튼·링크·아레나처럼 연타 클릭이 필요한 곳은 제외 */
function bindZoomGuard(){
  if (typeof document === 'undefined' || !document.addEventListener) return;
  var pd = function(e){ try { if (e && e.cancelable !== false && typeof e.preventDefault === 'function') e.preventDefault(); } catch (err) {} };
  document.addEventListener('gesturestart', pd, {passive:false});
  document.addEventListener('gesturechange', pd, {passive:false});
  document.addEventListener('gestureend', pd, {passive:false});
  document.addEventListener('dblclick', pd, {passive:false});
  var lastT = 0, lastX = 0, lastY = 0;
  document.addEventListener('touchend', function(e){
    try {
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var now = Date.now();
      var dt = now - lastT, dx = Math.abs(t.clientX - lastX), dy = Math.abs(t.clientY - lastY);
      var tg = e.target;
      var keepClick = tg && typeof tg.closest === 'function'
        && tg.closest('button, a, input, select, textarea, label, [data-act], #arena, #tabs, #skillBar');
      if (dt > 0 && dt < 300 && dx < 32 && dy < 32 && !keepClick && e.cancelable) e.preventDefault();
      lastT = now; lastX = t.clientX; lastY = t.clientY;
    } catch (err) {}
  }, {passive:false});
}

function bindEvents(){
  bindZoomGuard();
  document.addEventListener('click', onDocClick);
  var arena = document.getElementById('arena');
  if (arena) arena.addEventListener('click', function(e){
    if (modalOpen()) return;
    /* 아레나 위 오버레이 컨트롤(PIP 딜미터기 · 교전 중 배너 버튼) 클릭은 지휘 강타(tapStrike)로 새지 않게 예외 처리 */
    var t = e && e.target;
    if (t && typeof t.closest === 'function' && (t.closest('#dpsPip') || t.closest('#stageLoopBanner'))) return;
    if (inDpsPip(t) || inArenaControl(t)) return;
    if (B.dungeon) return;          /* v1.0.7 던전은 자동 지휘 강타 전용 — 수동 강타 OFF (연타해도 무반응이 정상) */
    tapStrike();
  });
  var bg = document.getElementById('modalBg');
  if (bg) bg.addEventListener('click', function(e){
    if (e.target === bg && !bg.getAttribute('data-lock')){
      closeModal();
      /* 오프라인 보상 모달을 바깥 터치로 닫은 경우에도 이어서 오늘 출석 모달 */
      if (_lastClosedKind === 'offline' && typeof maybeOpenAttendanceModal === 'function') maybeOpenAttendanceModal();
      /* v1.0.15j — 자동 오픈된 우편함 모달을 바깥 터치로 닫은 경우에도 이어서 오늘 출석 모달 */
      else if (_lastClosedKind === 'mail' && typeof window !== 'undefined' && typeof window.caMailAutoChainPending === 'function' && window.caMailAutoChainPending() && typeof maybeOpenAttendanceModal === 'function') maybeOpenAttendanceModal();
    }
  });
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('input', onDocVolInput);
  document.addEventListener('change', onDocVolChange);
  applyPcScale();
  iosFullHeightFix();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function'){
    window.addEventListener('resize', function(){ applyPcScale(); iosFullHeightFix(); });
    window.addEventListener('orientationchange', function(){ setTimeout(function(){ applyPcScale(); iosFullHeightFix(); }, 120); });
    /* iOS Safari 주소창·홈바 변화처럼 innerHeight 만 바뀌는 경우도 즉시 반영 */
    if (window.visualViewport && window.visualViewport.addEventListener){
      window.visualViewport.addEventListener('resize', function(){ iosFullHeightFix(); });
    }
  }
  /* 모바일 자동재생 정책 — 첫 사용자 터치/클릭에 BGM · SFX 재생 시작 */
  var unlockBgm = function(){ if (typeof bgmStartOnGesture === 'function') bgmStartOnGesture(); };
  document.addEventListener('pointerdown', unlockBgm, {passive:true});
  document.addEventListener('touchstart', unlockBgm, {passive:true});
  document.addEventListener('click', unlockBgm);
  document.addEventListener('keydown', unlockBgm);
  if (typeof window !== 'undefined' && window.addEventListener){
    window.addEventListener('pagehide', function(){
      if (typeof flushScheduledSave === 'function') flushScheduledSave('pagehide'); else saveGame('pagehide');
    });
    /* 채팅창 등으로 나갔다 돌아올 때: 포커스/페이지 복귀마다 BGM 재생 재시도 */
    window.addEventListener('focus', function(){ if (typeof bgmOnReturn === 'function') bgmOnReturn(); });
    window.addEventListener('pageshow', function(){ if (typeof bgmOnReturn === 'function') bgmOnReturn(); });
  }
}

/* ---- 배경음악(BGM) — Web Audio GainNode 경로(iOS volume 고정 문제 해결) · 첫 터치 재생 · 복귀 시 재언락 ----
   iOS Safari/PWA 는 HTMLAudioElement.volume 이 읽기 전용(항상 1.0)이라 슬라이더가 먹지 않는다.
   → 같은 오디오 파일을 fetch → decodeAudioData 1회 → AudioBufferSourceNode(loop) → GainNode → destination.
   GainNode.gain 을 실시간으로 바꿔 0~100% 가 iOS 에서도 그대로 작동한다. (AudioContext 는 SFX 와 하나만 공유)
   Web Audio 가 없거나 디코딩 실패 시에만 기존 <audio> 요소(volume) 로 폴백. */
var BGM_VOL = 0.36;            /* 내부 기준 게인 — 기본 슬라이더 60% × 0.36 = 0.216 (예전 35% 체감과 비슷) · 100% → 0.36 */
var _bgmCtx = null, _bgmGain = null, _bgmNode = null, _bgmBuf = null;
var _bgmBufLoading = false, _bgmBufFailed = false, _bgmNodeWant = false, _bgmFallback = false;
var _bgmNodeAt = 0;            /* 현재 소스 노드를 시작한 시각 — 비정상 종료(onended) 시 무한 재시작 방지 */
var _bgmUnlocked = false;
var _bgmNeedRetry = false;    /* 숨김/차단 뒤 다시 재생이 필요한 상태 */
var _bgmBlocked = false;      /* Autoplay blocked 판정 */
var _bgmRetryArmed = false;   /* 1회성 언락 리스너 등록 여부 */
var _bgmRetryFn = null;
function bgmEl(){ return document.getElementById('bgmAudio'); }
function bgmOn(){ return !S || S.bgm !== false; }
/* v1.0.15h — 뽑기(모집) 결과 화면이 열려 있는 동안 BGM 을 30% 로 덕킹 (새 BGM 파일 없이 기존 곡 볼륨만 내림) */
function bgmDuckMul(){ return (typeof _modalKind !== 'undefined' && _modalKind === 'pull') ? 0.30 : 1; }
function bgmGainVal(){
  var v = (typeof bgmVolNow === 'function') ? bgmVolNow() : 0.6;
  return Math.max(0, Math.min(1.5, BGM_VOL * v * bgmDuckMul()));
}
/* 슬라이더 변경 즉시 반영 — GainNode.gain 실시간 + (폴백) <audio>.volume */
function bgmApplyGain(){
  var g = bgmGainVal();
  /* 무음 해제(2026-12-22): 게인 노드가 사라졌으면 다시 만든다 */
  if (!_bgmGain && g > 0 && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)){ try { _bgmCtxGet(); } catch (e) {} }
  if (_bgmGain && _bgmGain.gain){ try { _bgmGain.gain.value = g; } catch (e) {} }
  var a = bgmEl();
  if (a){ try { a.volume = Math.max(0, Math.min(1, ((typeof bgmVolNow === 'function') ? bgmVolNow() : 0.6) * bgmDuckMul())); } catch (e) {} }
  return g;
}
function bgmSyncBtn(){
  var btn = document.getElementById('bgmBtn');
  if (!btn) return;
  if (btn.classList){
    if (bgmOn()){ btn.classList.add('on'); btn.classList.remove('off'); }
    else { btn.classList.remove('on'); btn.classList.add('off'); }
  }
  btn.setAttribute('aria-label', bgmOn() ? '배경음악 끄기' : '배경음악 켜기');
  if (btn.getAttribute && btn.getAttribute('data-act') === 'bgmToggle' && 'textContent' in btn){
    btn.textContent = bgmOn() ? 'ON' : 'OFF';
  }
}
function _bgmCtxGet(){
  if (typeof window === 'undefined' || !(window.AudioContext || window.webkitAudioContext)) return null;
  /* iOS 가 컨텍스트를 닫아버린 경우(closed) · 게인 누락 복구 — 2026-12-22 소리 먹통 픽스 */
  if (_bgmCtx && _bgmCtx.state === 'closed'){ _bgmCtx = null; _bgmGain = null; _bgmNode = null; }
  if (_bgmCtx && _bgmGain) return _bgmCtx;
  try {
    if (!_bgmCtx) _bgmCtx = (typeof sfxCtxGet === 'function') ? sfxCtxGet() : null;
    if (!_bgmCtx){ var AC = window.AudioContext || window.webkitAudioContext; _bgmCtx = new AC(); }
    if (_bgmCtx && !_bgmGain && typeof _bgmCtx.createGain === 'function'){
      _bgmGain = _bgmCtx.createGain();
      _bgmGain.gain.value = bgmGainVal();
      _bgmGain.connect(_bgmCtx.destination);
    }
  } catch (e) { _bgmCtx = null; _bgmGain = null; }
  return _bgmCtx;
}
function _bgmBufFallback(){
  _bgmBufFailed = true;
  _bgmFallback = true;
  if (_bgmNodeWant && bgmOn()) bgmPlayHtml();
}
function _bgmLoadBuf(){
  if (_bgmBuf || _bgmBufLoading || _bgmBufFailed) return !!_bgmBuf;
  var ctx = _bgmCtxGet();
  if (!ctx || typeof ctx.decodeAudioData !== 'function' || typeof fetch !== 'function'){ _bgmBufFallback(); return false; }
  _bgmBufLoading = true;
  try {
    fetch('assets/bgm.mp3').then(function(res){
      if (!res || res.ok === false) throw new Error('bgm fetch');
      return res.arrayBuffer();
    }).then(function(ab){
      return new Promise(function(resolve, reject){
        var done = false;
        var ok = function(b){ if (done) return; done = true; resolve(b); };
        var bad = function(){ if (done) return; done = true; reject(new Error('decode')); };
        try {
          var r = ctx.decodeAudioData(ab, ok, bad);
          if (r && typeof r.then === 'function') r.then(ok, bad);
        } catch (e) { bad(); }
      });
    }).then(function(buf){
      _bgmBuf = buf || null; _bgmBufLoading = false;
      if (_bgmBuf && _bgmNodeWant && bgmOn() && _bgmUnlocked){ if (!bgmStartNode()) bgmPlay(); }
    }, function(){
      _bgmBufLoading = false;
      _bgmBufFallback();
    });
  } catch (e) { _bgmBufLoading = false; _bgmBufFallback(); }
  return false;
}
function bgmStopNode(){
  if (_bgmNode){
    try { _bgmNode.onended = null; } catch (e) {}
    try { _bgmNode.stop(0); } catch (e) {}
    try { _bgmNode.disconnect(); } catch (e) {}
    _bgmNode = null;
  }
}
function bgmStartNode(){
  var ctx = _bgmCtxGet();
  if (!ctx || !_bgmBuf) return false;
  if (_bgmNode) return true;
  /* iOS WKWebView: AudioContext 가 suspended/interrupted 상태일 때 start(0) 한 소스는
     재개(resume) 후에도 소리가 안 나는 경우가 있어, running 일 때만 노드를 만든다 (bgmPlay 가 resume 후 재시도) */
  if (ctx.state !== 'running') return false;
  try {
    var src = ctx.createBufferSource();
    src.buffer = _bgmBuf;
    src.loop = true;
    var self = src;
    src.onended = function(){
      if (_bgmNode !== self) return;          /* 의도적 정지(교체·일시정지)는 무시 */
      _bgmNode = null;
      /* 뮤트/중단으로 소스가 예기치 않게 끝났으면 — 재생을 원하는 상태일 때만 새 소스로 재시작 */
      if (_bgmNodeWant && bgmOn() && _bgmUnlocked && (Date.now() - _bgmNodeAt) > 300) bgmPlay();
    };
    if (_bgmGain) src.connect(_bgmGain); else src.connect(ctx.destination);
    src.start(0);
    _bgmNode = src;
    _bgmNodeAt = Date.now();
    _bgmBufFailed = false;
    return true;
  } catch (e) { return false; }
}
function bgmPlayHtml(){
  var a = bgmEl();
  if (!a || typeof a.play !== 'function') return false;
  try {
    a.volume = Math.max(0, Math.min(1, ((typeof bgmVolNow === 'function') ? bgmVolNow() : 0.6) * bgmDuckMul()));
    var pr = a.play();
    if (pr && typeof pr.then === 'function'){
      pr.then(function(){ _bgmBlocked = false; _bgmNeedRetry = false; bgmDisarmRetry(); },
              function(){ _bgmBlocked = true; _bgmNeedRetry = true; bgmArmRetry(); });
    } else { _bgmBlocked = false; _bgmNeedRetry = false; bgmDisarmRetry(); }
    return true;
  } catch (e) { _bgmBlocked = true; _bgmNeedRetry = true; bgmArmRetry(); }
  return false;
}
function bgmPlay(){
  if (!bgmOn()) return false;
  _bgmNodeWant = true;
  /* 1) Web Audio GainNode 경로 (iOS 포함 현대 브라우저) */
  if (!_bgmFallback){
    var ctx = _bgmCtxGet();
    if (ctx){
      if (ctx.state !== 'running'){
        /* 2026-12-22 소리 먹통 픽스 — iOS 는 'suspended' 뿐 아니라 'interrupted' 로도 멈춘다.
           1) 멈춘 컨텍스트에서 만든 이전 소스 노드는 버리고,
           2) 반드시 지금(사용자 제스처 안) ctx.resume() 을 건 뒤
           3) resume 이 완료되면 새 AudioBufferSourceNode 를 만들어 시작한다. */
        bgmStopNode();
        try {
          var rp = (typeof ctx.resume === 'function') ? ctx.resume() : null;
          if (rp && typeof rp.then === 'function'){
            rp.then(function(){
              if (_bgmNodeWant && bgmOn() && _bgmUnlocked){ _bgmBlocked = false; _bgmNeedRetry = false; bgmDisarmRetry(); bgmStartNode(); }
            }, function(){ _bgmBlocked = true; _bgmNeedRetry = true; bgmArmRetry(); });
          }
        } catch (e) {}
        if (!_bgmBuf){ _bgmLoadBuf(); }
        return true;
      }
      if (_bgmBuf){ if (bgmStartNode()) return true; }
      else { _bgmLoadBuf(); return true; }         /* 디코딩 끝나면 자동 시작 */
      if (!_bgmBufFailed) return true;
    }
  }
  /* 2) HTMLAudio 폴백 */
  return bgmPlayHtml();
}
function bgmPause(){
  _bgmNodeWant = false;
  bgmStopNode();
  var a = bgmEl();
  if (a && typeof a.pause === 'function'){ try { a.pause(); } catch (e) {} }
}
function bgmArmRetry(){
  if (_bgmRetryArmed) return;
  if (typeof document === 'undefined' || !document.addEventListener) return;
  _bgmRetryArmed = true;
  _bgmRetryFn = function(){ bgmRetryNow(); };
  document.addEventListener('pointerdown', _bgmRetryFn, {passive:true});
  document.addEventListener('touchstart', _bgmRetryFn, {passive:true});
  document.addEventListener('click', _bgmRetryFn);
}
function bgmDisarmRetry(){
  if (!_bgmRetryArmed) return;
  _bgmRetryArmed = false;
  var fn = _bgmRetryFn;
  _bgmRetryFn = null;
  if (fn && typeof document !== 'undefined' && document.removeEventListener){
    document.removeEventListener('pointerdown', fn, {passive:true});
    document.removeEventListener('touchstart', fn, {passive:true});
    document.removeEventListener('click', fn);
  }
}
/* 1회성 언락 리스너가 터치를 받으면 호출 — 한 번의 터치로 즉시 BGM 재생 */
function bgmRetryNow(){
  bgmDisarmRetry();
  if (!S) return false;
  _bgmUnlocked = true;
  if (typeof sfxUnlock === 'function') sfxUnlock();
  if (!bgmOn()) return false;
  return bgmPlay();
}
/* 숨겼다 돌아오거나 focus/pageshow 될 때 */
function bgmOnReturn(){
  if (!S || !bgmOn() || !_bgmUnlocked) return false;
  if (_bgmRetryArmed) return false;      /* 이미 터치 대기 중 — 중복 시도하지 않는다 */
  return bgmPlay();
}
function bgmStartOnGesture(){
  if (typeof sfxUnlock === 'function') sfxUnlock();
  if (!S) return;
  if (_bgmRetryArmed) return;             /* 무장된 1회성 리스너가 처리 */
  var first = !_bgmUnlocked;
  _bgmUnlocked = true;
  if (!bgmOn()) return;
  /* 재생이 필요한 경우에만 시도 — 첫 재생 · 차단 · 소스 노드 없음(뮤트/종료 후) · 멈춘 컨텍스트(interrupted 등) */
  var bctx = _bgmFallback ? null : _bgmCtxGet();
  var ctxStopped = !!(bctx && bctx.state !== 'running' && _bgmNodeWant);
  var noNode = !_bgmFallback && !_bgmNode && _bgmNodeWant;
  if (first || _bgmNeedRetry || _bgmBlocked || noNode || ctxStopped) bgmPlay();
}
function bgmToggle(){
  if (!S) return;
  S.bgm = !bgmOn();
  /* 음량 0%(자동 OFF)에서 토글로 다시 켤 때는 기본 음량으로 되돌려 소리가 나게 한다 */
  if (S.bgm && typeof bgmVolNow === 'function' && bgmVolNow() <= 0 && typeof setBgmVolPct === 'function'){
    setBgmVolPct(Math.round(AUDIO_VOL_DEFAULT.bgm * 100));
    S.bgm = true;
  }
  _bgmUnlocked = true;
  if (typeof saveAudioPref === 'function') saveAudioPref(S.bgm !== false, S.sfx !== false, bgmVolNow(), sfxVolNow());
  saveGame('flag');
  if (S.bgm){ _bgmNeedRetry = true; bgmPlay(); }
  else { bgmPause(); _bgmNeedRetry = false; _bgmBlocked = false; bgmDisarmRetry(); }
  bgmSyncBtn();
  toast('배경음악 ' + (S.bgm ? 'ON' : 'OFF'));
  markPanelDirty();
  if (typeof refreshSettingsModal === 'function') refreshSettingsModal();
}

/* ---- 🔊 BGM · SFX 음량(0~100%) 슬라이더 · ⚙️ 설정 게임 탭 ---- */
var _bgmVolRestore = 60, _sfxVolRestore = 60;   /* 음소거됐다가 배지 탭으로 복원할 때 되돌릴 마지막 음량 */
function onDocVolInput(e){
  var t = e && e.target;
  if (!t || !t.getAttribute) return;
  var k = t.getAttribute('data-vol');
  if (!k) return;
  if (k === 'bgm') setBgmVolumeAction(t.value, true);
  else if (k === 'sfx') setSfxVolumeAction(t.value, true);
}
function onDocVolChange(e){
  /* 드래그를 마치면 설정 모달의 표시 숫자·토글 상태를 다시 맞춘다 */
  var t = e && e.target;
  if (!t || !t.getAttribute || !t.getAttribute('data-vol')) return;
  if (typeof refreshSettingsModal === 'function') refreshSettingsModal();
}
function setBgmVolumeAction(pct, live){
  var v = Math.round(Math.max(0, Math.min(100, Number(pct) || 0)));
  if (v > 0) _bgmVolRestore = v;
  setBgmVolPct(v);
  bgmApplyGain();                         /* GainNode.gain 실시간 반영 (iOS 포함) */
  if (v > 0 && S){
    _bgmUnlocked = true;
    if (!bgmOn()){ S.bgm = true; }
    if (typeof bgmPlay === 'function') bgmPlay();
  } else if (typeof bgmPause === 'function'){
    bgmPause();
  }
  var lbl = document.getElementById('bgmVolVal'); if (lbl) lbl.textContent = v + '%';
  var row = document.getElementById('bgmVolRow'); if (row && row.classList) row.classList.toggle('off', v <= 0);
  var badge = document.getElementById('bgmVolBadge'); if (badge){ badge.textContent = v <= 0 ? '🔇' : (v + '%'); }
  if (!live) toast('배경음 음량 ' + v + '%');
  return v;
}
function setSfxVolumeAction(pct, live){
  var v = Math.round(Math.max(0, Math.min(100, Number(pct) || 0)));
  if (v > 0) _sfxVolRestore = v;
  setSfxVolPct(v);
  if (typeof sfxApplyVolume === 'function') sfxApplyVolume();
  if (v > 0 && live && typeof sfxPlay === 'function'){
    /* 슬라이더를 올리면 바로 소리로 확인 — 드래그 중 연속 재생은 스로틀이 막아 준다 */
    sfxPlay('select');
  }
  var lbl = document.getElementById('sfxVolVal'); if (lbl) lbl.textContent = v + '%';
  var row = document.getElementById('sfxVolRow'); if (row && row.classList) row.classList.toggle('off', v <= 0);
  var badge = document.getElementById('sfxVolBadge'); if (badge){ badge.textContent = v <= 0 ? '🔇' : (v + '%'); }
  if (!live) toast('효과음 음량 ' + v + '%');
  return v;
}

/* ---- 🖥 PC 화면 배율 (2026-12-22 재조정 — 상한 1.5 → 2.2 · 높이 기준 910 → 840)
   scale = clamp(1, min(2.2, (vw - 48) / 1280, (vh - 110) / 840))
   · FHD 1920×1080 → 1.155(≈116%) · QHD 2560×1440 → 1.583(≈158%) · 4K 3840×2160 → 2.2(220%)
   · #app 뿐 아니라 #modalBg · #toast 등 바깥 오버레이도 같은 --wide-zoom 으로 확대(style.css) — 모든 팝업이 동일 비율
   · 설정 → 게임 탭 '화면 배율'에서 자동 / 100% / 125% / 150% / 175% / 200% 선택 (localStorage 'ca_pc_scale')
   · 수동 배율도 화면에 맞는 최대치(min(선택값, 자동 상한))로 클램프해 잘림·스크롤이 생기지 않는다 */
var PC_SCALE_KEY = 'ca_pc_scale';
var PC_SCALE_MAX = 2.2;
var PC_SCALE_OPTIONS = [['auto', '자동'], ['100', '100%'], ['125', '125%'], ['150', '150%'], ['175', '175%'], ['200', '200%']];
function pcScalePref(){
  try {
    var raw = localStorage.getItem(PC_SCALE_KEY);
    for (var i = 0; i < PC_SCALE_OPTIONS.length; i++){ if (raw === PC_SCALE_OPTIONS[i][0] && raw !== 'auto') return raw; }
  } catch (e) {}
  return 'auto';
}
function pcScaleFitAuto(){
  if (typeof window === 'undefined') return 1;
  var vw = window.innerWidth || 1280, vh = window.innerHeight || 840;
  var fit = Math.min(PC_SCALE_MAX, (vw - 48) / 1280, (vh - 110) / 840);
  return Math.max(1, Math.round(Math.min(PC_SCALE_MAX, fit) * 1000) / 1000);
}
function pcScaleEffective(){
  var auto = pcScaleFitAuto();
  var pref = pcScalePref();
  if (pref === 'auto') return auto;
  var want = (Number(pref) || 100) / 100;
  return Math.max(1, Math.min(want, auto));        /* 화면 밖으로 잘리지 않게 자동 상한으로 클램프 */
}
function applyPcScale(){
  if (typeof document === 'undefined' || !document.documentElement) return 1;
  var root = document.documentElement;
  var s = pcScaleEffective();
  try {
    root.style.setProperty('--wide-zoom', String(s));
    root.style.setProperty('--wide-zoom-inv', String(Math.round((1 / s) * 10000) / 10000));
  } catch (e) {}
  return s;
}
function setPcScalePref(v){
  var ok = false;
  for (var i = 0; i < PC_SCALE_OPTIONS.length; i++){ if (PC_SCALE_OPTIONS[i][0] === String(v)) ok = true; }
  var val = ok ? String(v) : 'auto';
  if (typeof writeRawStorage === 'function') writeRawStorage(PC_SCALE_KEY, val);
  /* 저장은 writeRawStorage 한 곳을 통해서만 (localStorage 직접 쓰기 금지) */
  var s = applyPcScale();
  toast('화면 배율 ' + (val === 'auto' ? '자동' : val + '%') + ' (' + Math.round(s * 100) + '%)');
  return s;
}

/* ---- 🍎 iOS 홈 화면 앱(standalone PWA) 뷰포트 높이 (v1.0.9 긴급 핫픽스) ----
   v1.0.8 은 iOS 18.7 standalone 웹뷰가 screen.height(956px)를 반환하지만 innerHeight(894px)를 돌려주는 것을
   ‘버그’로 보고 --vv-full 을 screen.height 로 늘렸다. 그러나 실기기 녹화 확인 결과 실제 그리기·클리핑 경계는
   innerHeight(894px) 였고, 늘린 956px 기준으로 배치된 하단 고정 요소(타이틀 [세계관·도움말]/[설정], 뽑기 [확인],
   하단 광고 배너)가 894px 아래로 잘리고 894↔956 리페인트로 깜빡였다.
   → v1.0.9: screen.height 강제 확장 보정과 확장 클래스 규칙을 완전히 제거했다.
     --vv-full 은 어떤 경우에도 실제 가시 높이 window.innerHeight + 'px' 단일 값만 사용한다. */
function isIosStandalone(){
  try {
    if (typeof navigator !== 'undefined' && navigator.standalone === true) return true;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) {}
  return false;
}
var _vvFullVal = '';   /* v1.0.12 — 마지막으로 쓴 --vv-full 값 (바뀔 때만 setProperty) */
function iosFullHeightFix(){
  if (typeof document === 'undefined' || !document.documentElement) return 0;
  var root = document.documentElement;
  try { var cl = root.classList; if (cl && cl.remove) cl.remove('\u0076v-full-fix'); } catch (e) {}
  /* v1.0.9 — iOS 18.7 standalone 은 window.innerHeight 가 956↔894 로 출렁이지만 documentElement.clientHeight 는 894 고정.
     --vv-full 은 항상 min(innerHeight, clientHeight) 로 고정해 innerH 가 956 으로 튀는 순간에도 894px(가시 경계)를 넘지 않는다. */
  var ih = (typeof window !== 'undefined' && window.innerHeight) || 0;
  var ch = root.clientHeight || 0;
  var h = ih > 0 ? ih : ch;
  if (ch > 0 && (h <= 0 || ch < h)) h = ch;
  /* v1.0.12 — 값이 실제로 바뀔 때만 커스텀 프로퍼티를 쓴다 (iOS WebKit 상속 커스텀 프로퍼티 쓰기 누수 방지 · 진단 P1-7) */
  if (h > 0){
    var px = Math.round(h) + 'px';
    if (_vvFullVal !== px){
      _vvFullVal = px;
      try { root.style.setProperty('--vv-full', px); } catch (e) {}
    }
  }
  return Math.round(h);
}

/* ---- 클라우드 자동 동기화 직후 오프라인 보상 확인 ----
   타이틀에서 자동 불러오기가 끝난 뒤 이미 타이틀이 닫혀 본게임에 들어간 상태라면
   세이브에 기록된 실제 마지막 저장 시각(S.prevSavedAt)으로 오프라인 보상을 즉시 계산해 모달을 띄운다. */
function checkOfflineRewardNow(){
  if (typeof S === 'undefined' || !S || !S.loaded) return false;
  if (typeof modalOpen === 'function' && modalOpen()) return false;
  if (typeof titleOpen === 'function' && titleOpen()) return false;
  if (typeof introOpen === 'function' && introOpen()) return false;
  var rew = offlineReward(S.prevSavedAt);
  if (!rew) return false;
  return presentOfflineReward(rew);
}

/* ---- 세계관 해금 규칙 (스포일러 방지 — 진행도 단계별 공개) ----
   6대 구역: 챕터 입구 Stage 1 · 11 · 21 · 31 · 41 · 51 도달 시 해금
   의회 비밀: 1 기본 / 2 환생 1회 또는 Stage 30 / 3 환생 3회 또는 Stage 50 / 4 환생 7회 또는 Stage 60 */
var LORE_REGION_GATES = [1, 11, 21, 31, 41, 51];
var LORE_SECRET_RULES = [
  null,
  {rb:1, stage:30, lock:'🔒 잠긴 기록 — 윤회 1회 이상 또는 Stage 30 돌파'},
  {rb:3, stage:50, lock:'🔒 잠긴 기록 — 윤회 3회 이상 또는 Stage 50 돌파'},
  {rb:7, stage:60, lock:'🔒 잠긴 기록 — 윤회 7회 이상 또는 Stage 60 돌파'}
];
function loreMaxStage(){ return (S && S.maxStage) ? S.maxStage : 1; }
function loreRebirths(){ return (S && S.rebirths) ? S.rebirths : 0; }
function loreRegionGate(i){ return LORE_REGION_GATES[i] || (1 + i * 10); }
function loreRegionUnlocked(i){ return loreMaxStage() >= loreRegionGate(i); }
function loreSecretRule(i){ return LORE_SECRET_RULES[i] || null; }
function loreSecretUnlocked(i){
  if (i <= 0) return true;                      /* 비밀 1: 기본 해금 */
  var r = loreSecretRule(i);
  if (!r) return false;
  return loreRebirths() >= r.rb || loreMaxStage() >= r.stage;
}
function loreEpilogueUnlocked(){ return loreMaxStage() >= LORE_REGION_GATES[5]; }

/* ---- 세계관 모달 : 붉은 달에 갇힌 차원 투기장 × 붉은 눈의 관측 의회 ---- */
function showLoreModal(){
  var w = WORLDVIEW;
  var uR = 0, uS = 0;
  for (var u = 0; u < w.regions.length; u++) if (loreRegionUnlocked(u)) uR++;
  for (var v = 0; v < w.council.secrets.length; v++) if (loreSecretUnlocked(v)) uS++;
  var h = '<div class="lore-modal">';
  h += '<h2>📜 크림슨 아레나: 무한 윤회</h2>';
  h += '<div class="m-sub">' + w.title + ' — ' + w.sub + '</div>';
  h += '<div class="lore-progress">최고 Stage <b>' + fmt(loreMaxStage()) + '</b> · 구역 기록 <b>' + uR + ' / ' + w.regions.length + '</b> · 의회 비밀 <b>' + uS + ' / ' + w.council.secrets.length + '</b></div>';
  h += '<div class="lore-hero"><b>프롤로그 — 붉은 달이 뜨는 밤</b>';
  for (var i = 0; i < w.prologue.length; i++) h += '<p>' + w.prologue[i] + '</p>';
  h += '</div>';
  h += '<div class="lore-council"><b>🩸 ' + w.council.name + '</b>';
  h += '<span class="lore-tag">' + w.council.tagline + '</span>';
  h += '<p style="font-size:11.5px;color:#b9a8d9;line-height:1.6;margin-top:6px">' + w.council.intro + '</p>';
  for (var s = 0; s < w.council.secrets.length; s++){
    if (loreSecretUnlocked(s)){
      h += '<div class="lore-secret"><b>' + w.council.secrets[s].title + '</b><p>' + w.council.secrets[s].text + '</p></div>';
    } else {
      var rule = loreSecretRule(s);
      h += '<div class="lore-secret locked"><b>🔒 미해금 비밀 ' + (s + 1) + '</b><p>' + (rule ? rule.lock : '🔒 잠긴 기록 — 진행도 부족') + '</p></div>';
    }
  }
  h += '</div>';
  h += '<div class="lore-section-title">🗺️ 6개 구역 관측 기록 <small>붉은 달이 지켜보는 시련의 땅</small></div>';
  for (var r = 0; r < w.regions.length; r++){
    var rg = w.regions[r];
    if (loreRegionUnlocked(r)){
      h += '<div class="lore-region"><b>' + rg.name + ' <em>' + rg.sub + '</em></b><p>' + rg.record + '</p>'
        + '<button class="btn small lore-replay" type="button" data-act="chapterReplay" data-id="' + (r + 1) + '">📜 구역 기록 연출 보기</button></div>';
    } else {
      h += '<div class="lore-region locked"><b>🔒 미개방 구역 <em>' + rg.sub + '</em></b><p>🔒 미개방 구역 · Stage ' + loreRegionGate(r) + ' 도달 시 해금</p></div>';
    }
  }
  if (loreEpilogueUnlocked()){
    h += '<p class="lore-epilogue">' + w.epilogue + '</p>';
  } else {
    h += '<p class="lore-epilogue locked">🔒 최종 기록 — Stage ' + LORE_REGION_GATES[5] + ' 도달 시 해금</p>';
  }
  h += '<div class="m-actions"><button class="btn" type="button" data-act="introReplay">🎬 인트로 다시 보기</button><button class="btn gold" type="button" data-act="closeModal">닫기</button></div>';
  h += '</div>';
  openModal(h);
}

/* ---- 메인 타이틀 화면 (#titleScreen) — 앱을 열면 전투 화면 위로 풀스크린 ---- */
var _titleBootPending = false;

function titleOpen(){
  var el = document.getElementById('titleScreen');
  return !!(el && !el.hidden);
}
function titleSlotText(){
  /* 1슬롯 통합(2026-12-22) — '슬롯 N · ' 접두사 제거 */
  if (!S || !S.loaded) return '새 회차';
  return 'Stage ' + fmt(S.stage) + ' · 윤회 ' + (S.rebirths || 0) + '회';
}
function titleStartLabel(){
  if (!S || !S.loaded) return '전투 입장';
  if ((S.maxStage || 1) > 1 || (S.rebirths || 0) > 0 || (S.stage || 1) > 1) return '이어하기';
  return '전투 입장';
}
function renderTitleScreen(){
  /* 키 아트 배경의 붉은 달의 눈이 로고 상단에 그대로 드러난다 (별도 SVG 심볼 없음) */
  var chip = document.getElementById('titleSlotChip');
  if (chip) chip.textContent = titleSlotText();
  /* v1.0.15b — 타이틀 하단 안쪽 버전 표시 (PATCH_NOTE_VER 단일 상수 연동) */
  var tv = document.getElementById('titleVer');
  if (tv) tv.textContent = (typeof PATCH_NOTE_VER !== 'undefined') ? PATCH_NOTE_VER : '';
  var btn = document.getElementById('titleStartBtn');
  var btnTxt = document.getElementById('titleStartTxt');
  if (btnTxt) btnTxt.textContent = titleStartLabel();
  else if (btn) btn.textContent = titleStartLabel();
  moonEyeLayout();
}
/* 슬롯 전환·삭제·초기화·불러오기 직후 — 타이틀이 열려 있으면 칩·버튼 라벨을 즉시 갱신하고,
   새 회차 슬롯이면 입장 시 오프닝 인트로(titlePostEntry)가 이어지도록 _titleBootPending 을 세팅한다 */
function syncTitleAfterSlotChange(freshRun){
  if (!titleOpen()) return;
  var newRun = !!freshRun || !S || !S.loaded
    || (typeof introEligible === 'function' && introEligible())
    || (typeof titleStartLabel === 'function' && titleStartLabel() === '전투 입장');
  _titleBootPending = newRun;
  renderTitleScreen();
}
/* 붉은 달의 눈 위치 — #titleScreen 실제 크기로 cover + center 14px 기준을 직접 계산해 px로 세팅
   (iOS WKWebView에서 calc(max(100vw, 56.25vh)) + 중첩 keyframe이 무시되는 문제를 우회).
   .title-bg 는 위에서 14px 내려 배치돼 있고 transform-origin:50% 0 으로 scale(1.02~1.04) 확대된다. */
function moonEyeLayout(){
  var el = document.getElementById('titleScreen');
  var eye = document.querySelector('#titleScreen .moon-eye');
  if (!el || !eye) return;
  var w = el.clientWidth || (typeof window !== 'undefined' && window.innerWidth) || 0;
  var h = el.clientHeight || (typeof window !== 'undefined' && window.innerHeight) || 0;
  if (!w || !h) return;
  /* 키아트 720×1280 (9:16) — background-size:cover */
  var tw = Math.max(w, h * 0.5625);
  var th = Math.max(h, w * 1.7777778);
  /* background-position: center 14px → 이미지 상단 y0 (상단 기준 scale 1.02~1.04 의 중간값 1.03 로 보정) */
  var y0 = 14;
  var sc = 1.03;
  eye.style.top = ((y0 + th * 0.22854) * sc).toFixed(1) + 'px';
  eye.style.width = ((tw * 0.3194) * sc).toFixed(1) + 'px';
  eye.style.height = ((th * 0.0906) * sc).toFixed(1) + 'px';
  /* PC·4K 와이드(≥900px): 키아트를 contain 으로 중앙 프레임에 전체 표시 — 눈 좌표를 contain 기준(scale 1)으로 다시 계산 */
  if (w >= 900){
    var ch = Math.min(h, w / 0.5625);
    var cw = ch * 0.5625;
    var cy0 = (h - ch) / 2;
    eye.style.top = (cy0 + ch * 0.22854).toFixed(1) + 'px';
    eye.style.width = (cw * 0.3194).toFixed(1) + 'px';
    eye.style.height = (ch * 0.0906).toFixed(1) + 'px';
  }
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function'){
  window.addEventListener('resize', function(){ if (titleOpen()) moonEyeLayout(); });
}
function showTitleScreen(fromBoot){
  var el = document.getElementById('titleScreen');
  _titleBootPending = !!fromBoot;
  /* 타이틀 이동 시 보스 광폭화 상태 초기화 */
  if (typeof clearBossEnrage === 'function') clearBossEnrage();
  /* 📊 PIP 딜미터기 — 타이틀 복귀 시 전투 메모리 초기화 */
  if (typeof resetMeter === 'function') resetMeter();
  renderTitleScreen();
  if (!el) return false;
  /* 타이틀 키아트 배경 복구 — hideTitleScreen 에서 해제한 GPU 이미지 메모리를 다시 연결 */
  var bg = (el.querySelector ? el.querySelector('.title-bg') : null);
  if (bg && bg.style) bg.style.backgroundImage = '';
  el.hidden = false;
  /* 뷰포트 밖(홈인디케이터 띠) root 캔버스 배경을 타이틀 하단 색(#04050a)과 맞춰 끊김 없는 밤색으로 */
  if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) toggleCls(document.documentElement, 'title-open', true);
  if (el.classList){
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }
  moonEyeLayout();
  return true;
}
function hideTitleScreen(){
  var el = document.getElementById('titleScreen');
  if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) toggleCls(document.documentElement, 'title-open', false);
  if (el){
    el.hidden = true;
    /* 타이틀 키아트(title_keyart.jpg, 디코딩 ≈3.5MB)를 GPU 메모리에서 즉시 해제 — 전투 중 메모리 확보.
       showTitleScreen() 에서 backgroundImage = '' 로 다시 복구한다. */
    var bg = (el.querySelector ? el.querySelector('.title-bg') : null);
    if (bg && bg.style) bg.style.backgroundImage = 'none';
  }
}
/* [⚔️ 전투 입장/이어하기] — 타이틀을 닫고, 첫 터치로 BGM(ON일 때)을 즉시 언락·재생 */
function titleEnter(){
  if (!titleOpen()) return false;
  hideTitleScreen();
  if (typeof bgmStartOnGesture === 'function') bgmStartOnGesture();
  var fromBoot = _titleBootPending;
  _titleBootPending = false;
  if (fromBoot && typeof titlePostEntry === 'function') titlePostEntry();
  else if (typeof introEligible === 'function' && introEligible()){
    /* 타이틀 화면(설정 → 🏠 타이틀 화면으로, 슬롯 삭제/전환 후 등)을 거쳐 다시 입장해도
       아직 오프닝 인트로를 보지 않은 새 회차라면 인트로를 이어서 띄운다 */
    if (!S.loaded) saveGame('new');
    showIntroOverlay(false);
    markPanelDirty();
  }
  else {
    markPanelDirty();
    /* 기존 회차도 입장 직후 오늘 출석을 아직 안 받았으면 출석 모달 */
    if (typeof maybeOpenAttendanceModal === 'function') maybeOpenAttendanceModal();
  }
  return true;
}
/* 출석 보상 수령 후 첫 10뽑 온보딩 토스트 — 보석 270개 이상 + 기본 3인일 때 한 번만 안내.
   S._tenGuideToasted 는 저장하지 않는 세션 1회 가드(상태를 새로 불러오면 함께 초기화된다). */
function tenPullGuideToastOnce(){
  if (typeof tenPullGuideReady !== 'function' || !tenPullGuideReady()) return false;
  if (S._tenGuideToasted) return false;
  S._tenGuideToasted = true;
  toast('🎁 출석 보상 수령! 아래 [고급 10회]로 첫 용병을 뽑아 보십시오');
  return true;
}

/* 타이틀이 닫힌 뒤의 부팅 후속 흐름 — 인트로 / 첫 안내 / 오프라인 보상 / 오늘 출석 */
function titlePostEntry(){
  /* v1.1.0 — 10층 단위 마일스톤 보석 상향 차액 1회 소급 토스트 (세션 1회) */
  if (S && S._mileGemRetro > 0 && typeof toast === 'function'){
    toast('지난 기록 보상 도착 · ' + S._mileGemRetroMile + '층까지 마일스톤 차액 +' + fmtExact(S._mileGemRetro) + ' 보석 자동 지급', true);
    S._mileGemRetro = 0;
  }
  if (typeof introEligible === 'function' && introEligible()){
    /* 최초 1회 프롤로그 인트로 — cg:flags.introSeen 없음 + 초반(maxStage<=2 · rebirths 0) */
    if (!S.loaded){
      saveGame('new');
    } else {
      var rew0 = offlineReward(S.prevSavedAt);
      if (rew0){
        if (rew0.ms < ((typeof OFFLINE_MODAL_MIN_MS === 'number') ? OFFLINE_MODAL_MIN_MS : 300000)) presentOfflineReward(rew0);   /* 5분 미만 — 조용히 자동 지급 */
        else _pendingOffline = rew0;   /* 5분 이상 — 인트로가 닫힌 뒤 팝업 */
      }
    }
    showIntroOverlay(false);
  } else if (!S.loaded){
    saveGame('new');
    showIntroModal();
    /* 인트로를 안 거치고 바로 들어가는 새 회차 — 오늘 출석을 이미 받은 상태일 때만 지금 안내한다.
       출석 대기 중이면 [출발]을 닫은 뒤 출석 모달 → 수령 후 10뽑 안내 토스트가 이어진다. */
    if (!attendancePendingToday()) tenPullGuideToastOnce();
  } else {
    var rew = offlineReward(S.prevSavedAt);
    if (rew && presentOfflineReward(rew)){ /* 5분 이상 — 팝업 모달 표시 */ }
    else {
      if (S.relicRefundPending > 0) toast('유물 상한 조정으로 초과 레벨을 골드 +' + fmt(S.relicRefundPending) + '로 환급했습니다');
      /* 기존 회차 — 오늘 출석을 아직 안 받았으면 출석 모달 자동 오픈 */
      maybeOpenAttendanceModal();
    }
  }
}
function scrollToSaveSlots(){
  try {
    var grid = document.querySelector('#modalBg .slot-grid');
    if (grid && typeof grid.scrollIntoView === 'function') grid.scrollIntoView({block:'center'});
  } catch (e) {}
}
function showTitleLoreGuideModal(){
  var h = '<div class="title-guide-modal">';
  h += '<h2>📖 세계관 · 도움말</h2>';
  h += '<div class="m-sub">크림슨 아레나: 무한 윤회 — 세계관과 초보자 도움말을 확인합니다.</div>';
  h += '<div class="title-guide-btns">';
  h += '<button class="btn" type="button" data-act="lore"><b>📜 세계관 보기</b><small>붉은 달 · 관측 의회 · 6개 구역 기록</small></button>';
  h += '<button class="btn" type="button" data-act="guide"><b>❓ 초보자 도움말</b><small>전투 · 모집 · 시너지 · 던전 · 원정</small></button>';
  h += '</div>';
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">닫기</button></div>';
  h += '</div>';
  openModal(h);
}

/* ---- 최초 1회 프롤로그 인트로 연출 (3줄 순차 페이드인 → [전장으로]) ----
   cg:flags.introSeen 이 없고, 아직 초반(maxStage <= 2 · rebirths 0)인 경우에만 자동 1회.
   기존 진행 중인 유저에게는 자동으로 뜨지 않고, 세계관 모달의 "인트로 다시 보기"로만 볼 수 있다. */
function introEligible(){
  if (!S) return false;
  return !S.introSeen && (S.maxStage || 1) <= 2 && (S.rebirths || 0) === 0;
}
function showIntroOverlay(replay){
  var el = document.getElementById('introOverlay');
  if (!el) return false;
  var lines = (typeof WORLDVIEW !== 'undefined' && WORLDVIEW.intro) || [];
  setText('#introTitle', lines[0] || '붉은 달이 하늘을 삼켰다.');
  for (var i = 0; i < 3; i++) setText('#introLine' + (i + 1), lines[i] || '');
  if (!replay && S && !S.introSeen){
    S.introSeen = true;
    saveGame('intro');
  }
  el.hidden = false;
  if (el.classList){
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
  }
  return true;
}
function introOpen(){
  var el = document.getElementById('introOverlay');
  return !!(el && !el.hidden);
}
function closeIntroOverlay(){
  var el = document.getElementById('introOverlay');
  if (el) el.hidden = true;
  if (S && !S.introSeen){ S.introSeen = true; saveGame('flag'); }
  markPanelDirty();
  /* 인트로 뒤에 대기 중이던 오프라인 보상 모달 — 닫은 뒤에 출석 모달이 뜨도록 양보 */
  if (_pendingOffline && !modalOpen()) showOfflineModal(_pendingOffline);
  else if (!modalOpen()) {
    /* 인트로를 닫으면 오늘 출석체크 모달 자동 오픈 → 수령 후 10뽑 안내 */
    if (!maybeOpenAttendanceModal()) tenPullGuideToastOnce();
  }
}

/* ---- 새 챕터(10스테이지) 첫 진입 스토리 팝업 오버레이 ----
   프롤로그 인트로와 같은 어두운 오버레이 + 붉은 테두리 카드로 적안의 서기관 기록을 3줄 페이드인.
   [⚔ 구역 진입] 버튼으로 닫히면 전투 재개(loop 가 overlay 동안 멈춤). 챕터당 1회 자동, 세계관에서 다시 보기 가능. */
function chapterInfoFor(chapNo){
  if (typeof WORLDVIEW === 'undefined' || !WORLDVIEW.chapters || !WORLDVIEW.chapters.length) return null;
  var n = Math.max(1, Math.floor(chapNo || 1));
  return WORLDVIEW.chapters[(n - 1) % WORLDVIEW.chapters.length];
}
/* 1~6챕터 스토리 카드 전용 배경 6종 — 채도·밝기를 낮추고 다크 그라디언트/비네트를 구운 뒷배경 */
var STORY_CH_BG = [
  'assets/gui/story_ch1_bg.webp', 'assets/gui/story_ch2_bg.webp', 'assets/gui/story_ch3_bg.webp',
  'assets/gui/story_ch4_bg.webp', 'assets/gui/story_ch5_bg.webp', 'assets/gui/story_ch6_bg.webp'
];
function showChapterOverlay(chapNo, replay){
  var el = document.getElementById('chapterOverlay');
  var c = chapterInfoFor(chapNo);
  if (!el || !c){
    /* 스토리 카드를 띄울 수 없으면 대기 중인 돌파 보상은 기존 모달로 대체한다 */
    if (_pendingChapterReward){
      var lost = _pendingChapterReward;
      _pendingChapterReward = null;
      if (typeof showMilestoneModal === 'function') showMilestoneModal(lost);
    }
    return false;
  }
  var n = Math.max(1, Math.floor(chapNo || 1));
  var band = ((n - 1) % 6) + 1;
  var rn = (WORLDVIEW.regions && WORLDVIEW.regions[band - 1]) ? WORLDVIEW.regions[band - 1].sub : ('제' + band + ' 구역');
  setText('#chapterEyebrow', '📜 적안의 서기관 기록 · ' + rn + ' · 윤회 ' + n + '번째 기록');
  setText('#chapterTitle', c.name);
  for (var i = 0; i < 3; i++) setText('#chapterLine' + (i + 1), c.lines[i] || '');
  /* 카드 배경에 해당 챕터 전용 스토리 배경(채도·밝기 낮춘 뒷배경)만 깔끔하게 — 배경 위 달 눈알 워터마크/아이콘 없음 */
  var bgEl = document.getElementById('chapterBg');
  if (bgEl && bgEl.style && bgEl.style.setProperty) bgEl.style.setProperty('background-image', "url('" + STORY_CH_BG[band - 1] + "')");
  /* 최초 돌파 보상 통합 — 스토리 팝업이 뜨는 구간의 챕터 대보스 보상은
     별도 모달 없이 카드 하단 한 줄(🎁 최초 돌파 보상 · 보석 +N)로 함께 표시한다. */
  var rw = replay ? null : _pendingChapterReward;
  var rwEl = document.getElementById('chapterReward');
  if (rwEl){
    if (rw){
      rwEl.textContent = milestoneRewardLine(rw);
      rwEl.hidden = false;
    } else {
      rwEl.textContent = '';
      rwEl.hidden = true;
    }
  }
  /* Stage 60(60의 배수) 최초 격파 — 흑막 「붉은 눈의 관측 의회」 조우 연출도 스토리 카드 안에 합친다 */
  var ccEl = document.getElementById('chapterCouncil');
  if (ccEl){
    if (rw && rw.stage % 60 === 0){
      ccEl.innerHTML = '<div class="council-encounter"><b>붉은 눈의 관측 의회</b>'
        + '<span>열세 개의 붉은 눈이 이번 윤회의 기록을 내려다본다.<br>되감기는 모래시계가 다시 뒤집히기 시작한다…</span></div>';
      ccEl.hidden = false;
    } else {
      ccEl.innerHTML = '';
      ccEl.hidden = true;
    }
  }
  if (rw) _pendingChapterReward = null;
  el.hidden = false;
  if (el.classList){
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
  }
  return true;
}
function chapterOpen(){
  var el = document.getElementById('chapterOverlay');
  return !!(el && !el.hidden);
}
function closeChapterOverlay(){
  var el = document.getElementById('chapterOverlay');
  if (el) el.hidden = true;
  markPanelDirty();
}

/* ---- 제N 순환 진입 오버레이 카드 ----
   Stage 60(60의 배수) 최초 격파 후 Stage 61 진입 시: 「붉은 달의 눈」이 쾅 뜨는 순환 진입 카드.
   [⚔ 제N 순환으로]로 닫히면 전투 재개. 닫힐 때 대기 중인 챕터 팝업이 있으면 이어서 띄운다. */
var _pendingChapterOverlay = 0;
function showCycleOverlay(prevCycle, curCycle){
  var el = document.getElementById('cycleOverlay');
  if (!el) return false;
  var p = Math.max(1, Math.floor(prevCycle || 1));
  var c = Math.max(2, Math.floor(curCycle || 2));
  var eyeEl = document.getElementById('cycleEye');
  var cycEyeHtml = (typeof CYCLE_TOWER_EYE_IMG !== 'undefined') ? CYCLE_TOWER_EYE_IMG : COUNCIL_EYE_SVG;
  if (eyeEl && typeof cycEyeHtml !== 'undefined' && eyeEl.innerHTML !== cycEyeHtml) eyeEl.innerHTML = cycEyeHtml;
  setText('#cycleEyebrow', '🩸 제' + p + ' 순환 종료 · 제' + c + ' 순환 시작');
  setText('#cycleTitle', '붉은 달의 눈이 다시 떠오른다');
  setText('#cycleLine1', '심연의 마왕이 쓰러졌다. 그러나 붉은 달이 다시 눈을 뜬다.');
  setText('#cycleLine2', '— 제' + p + ' 순환 종료, 더 짙은 혈월의 제' + c + ' 순환이 시작된다.');
  setText('#cycleBtn', '⚔ 제' + c + ' 순환으로');
  el.hidden = false;
  if (el.classList){
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
  }
  return true;
}
function cycleOpen(){
  var el = document.getElementById('cycleOverlay');
  return !!(el && !el.hidden);
}
function closeCycleOverlay(){
  var el = document.getElementById('cycleOverlay');
  if (el) el.hidden = true;
  var pend = _pendingChapterOverlay;
  _pendingChapterOverlay = 0;
  if (pend && typeof showChapterOverlay === 'function') showChapterOverlay(pend, false);
  else if (_pendingChapterReward){
    var rw = _pendingChapterReward;
    _pendingChapterReward = null;
    showMilestoneModal(rw);
  }
  markPanelDirty();
}

/* ---- 초보자 도움말 모달 (게임 가이드) ---- */
var GUIDE_STEPS = [
  {t:'전투 & 지휘 강타', d:'탱커·딜러·힐러 3인이 자동으로 싸웁니다. <em>화면을 탭</em>하면 지휘 강타로 추가 피해! 궁극기 3종(방패 돌진·유성 낙하·전체 치유)은 쿨타임이 차면 <em>오토 ON</em>으로 자동 발동합니다.'},
  {t:'용병 모집 & 승급/초월', d:'골드·보석·무료 모집으로 용병을 얻습니다. 같은 용병 중복으로 <em>★1~★5 승급</em>, 윤회 7회 후 <em>★6~★10 초월 각성</em>이 열립니다. ★10 중복은 <em>영혼 파편</em>으로 바뀌어 원하는 용병의 중복 +1과 교환합니다.'},
  {t:'스킬 & 원소 연계', d:'고유 스킬은 쿨타임마다 자동 발동하며 등급이 높을수록 화려하고 강해집니다. 적에게 화상이 걸렸을 때 <em>비전·화염 스킬</em>이 적중하면 <em>🔥 원소 폭발</em>, 빙결에 <em>물리·철벽·암흑 스킬</em>이 적중하면 <em>❄️ 쇄빙 강타</em>로 추가 피해! 신화 등급은 전용 기믹을 가집니다.'},
  {t:'10분 던전 — 보석 광산 · 황금 유적', d:'원정 탭에서 10분마다 한 번씩 입장하는 13초 미니 전투입니다. <em>보석 광산</em>은 보석을, <em>황금 유적</em>은 골드를 줍니다(황금 유적의 보석 보상은 보석 광산에 합산). 제한시간 안에 처치하면 전액 보상과 함께 <em>다음 Tier가 해금</em>되어 보상이 커집니다. 실패해도 누적 피해 비율만큼 보상을 받습니다. 던전에서는 <em>⚡ 자동 지휘 강타</em>가 초당 4.5타로 나가며(수동 탭 없음), 체력을 높이기보다 초당 피해를 올려 두면 더 높은 Tier 를 처치합니다.'},
  {t:'윤회 & 성물 소환', d:'Stage 30 이상에서 윤회하면 훈장과 함께 귀속 성물을 1종 소환합니다. <em>초기화</em>: 영웅 레벨·유물·궁극기·스테이지·이번 회차 골드. <em>영구 귀속</em>: 보유 영웅(성급·중복)·성물·특성·보석·훈장·모집권·영혼 파편·던전 Tier·최초 돌파 기록.'}
];
function showGuideModal(){
  var h = '<div class="guide-modal">';
  h += '<h2>❓ 초보자 도움말</h2>';
  /* v1.0.5 — 세이브 백업 · 홈 화면 추가 안내 (도움말 상단) */
  h += '<div class="guide-save-note">';
  h += '<b>💾 세이브 백업 · 홈 화면 추가 안내</b>';
  h += '<p>' + SAVE_BACKUP_TIP + '</p>';
  h += '<p>' + HOME_SCREEN_TIP + '</p>';
  h += '</div>';
  h += '<div class="guide-tip">💡 초반 성장 팁 — 스테이지가 안 밀릴 땐 [원정 → 전투·던전]의 황금 유적(골드) · 보석 광산(보석)을 돌아 용병 뽑기와 유물 단련을 올려 보십시오!</div>';
  h += '<div class="m-sub">크림슨 아레나: 무한 윤회 — 처음 시작했을 때 꼭 알아야 할 5가지만 정리했습니다.</div>';
  for (var i = 0; i < GUIDE_STEPS.length; i++){
    h += '<div class="guide-step"><span class="guide-num">' + (i + 1) + '</span><div><b>' + GUIDE_STEPS[i].t + '</b><p>' + GUIDE_STEPS[i].d + '</p></div></div>';
  }
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  h += '</div>';
  openModal(h);
}

/* ---- 📜 공지 · 이벤트 · 패치노트 모달 (v1.0.7 2탭 → v1.0.11 [📢 공지 | 🎉 이벤트 | 🛠️ 패치노트] 3탭) ----
   공지사항(NEWS_NOTICES) · 진행 중 이벤트(EVENT_NOTES) · 패치노트(PATCH_NOTES)를 탭으로 나눠 보여 준다.
   열어보는 순간 PATCH_NOTE_VER 을 'cg:newsSeen' 에 기록해 패치노트 NEW 표식이 사라지고,
   이벤트 탭은 실제로 열어볼 때 'cg:eventSeen' 에 EVENT_NOTE_VER 이 기록되어 NEW 점이 사라진다. */
var newsTab = 'notice';   /* 'notice' 공지 | 'event' 이벤트 | 'patch' 패치노트 — 화면 상태(저장 안 함) */

function newsTabsHtml(){
  var eventNew = (typeof eventNoteUnseen === 'function') ? eventNoteUnseen() : false;
  var tabs = [{id:'notice', label:'📢 공지'}, {id:'event', label:'🎉 이벤트', dot:eventNew}, {id:'patch', label:'🛠️ 패치노트'}];
  var h = '<div class="camp-subtabs subtabs-3 news-tabs" role="tablist" aria-label="공지·이벤트·패치노트 탭">';
  for (var i = 0; i < tabs.length; i++){
    var t = tabs[i], on = newsTab === t.id;
    h += '<button id="newsTab-' + t.id + '" class="camp-subtab' + (on ? ' on' : '') + (t.dot ? ' has-dot' : '') + '" type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-act="newsTab" data-sub="' + t.id + '">'
      + '<span class="dot" aria-hidden="true"></span>' + t.label + '</button>';
  }
  return h + '</div>';
}
function newsNoticePaneHtml(){
  var h = '';
  /* v1.0.15b — [공지] 탭 최상단: 건의 · 버그 제보 안내 카드 (구글 폼 직결 · 진솔한 사람 톤) */
  h += '<div class="news-feedback-card" role="note">'
    + '<b class="nfb-title">💬 편하게 한마디 남겨 주십시오</b>'
    + '<p>혼자 열심히 깎아 만들고 있는 오픈 베타 게임입니다.</p>'
    + '<p>버그나 튕김, "이건 좀 불편한데?" 싶은 점, "이런 게 있으면 좋겠다!" 싶은 아이디어까지 무엇이든 편하게 적어 주십시오.</p>'
    + '<p>보내 주신 글은 한 줄 한 줄 다 읽고 최대한 빠르게 반영하겠습니다!</p>'
    + '<a class="btn gold nfb-btn" href="' + BUG_REPORT_FORM_URL + '" target="_blank" rel="noopener noreferrer">건의 · 버그 제보 남기기</a>'
    + '</div>';
  for (var i = 0; i < NEWS_NOTICES.length; i++){
    var n = NEWS_NOTICES[i];
    h += '<div class="news-banner"><b>' + n.icon + ' ' + n.title + '</b>';
    for (var j = 0; j < n.lines.length; j++) h += '<p>' + n.lines[j] + '</p>';
    h += '</div>';
  }
  return h;
}
function newsEventPaneHtml(){
  var h = '<div class="news-sec-title">🎉 진행 중 이벤트<small>' + EVENT_NOTES.length + '건</small></div>';
  for (var i = 0; i < EVENT_NOTES.length; i++){
    var ev = EVENT_NOTES[i];
    h += '<div class="news-event' + (i === 0 ? ' latest' : '') + '">'
      + '<div class="news-head"><b>' + ev.icon + ' ' + ev.title + '</b>' + (ev.tag ? '<em class="news-tag">' + ev.tag + '</em>' : '') + '</div>'
      + '<div class="news-event-date">' + ev.date + '</div>'
      + '<ul>';
    for (var j = 0; j < ev.lines.length; j++) h += '<li>' + ev.lines[j] + '</li>';
    h += '</ul></div>';
  }
  return h;
}
function newsPatchPaneHtml(){
  var h = '<div class="news-sec-title">🛠️ 패치노트<small>최신 ' + PATCH_NOTE_VER + '</small></div>';
  for (var k = 0; k < PATCH_NOTES.length; k++){
    var pn = PATCH_NOTES[k];
    h += '<div class="news-card' + (k === 0 ? ' latest' : '') + '"><div class="news-head"><b>' + pn.ver + '</b><span>' + pn.date + '</span>' + (k === 0 ? '<em class="news-tag">최신</em>' : '') + '</div>';
    h += '<div class="news-title">' + pn.title + '</div><ul>';
    for (var m = 0; m < pn.items.length; m++) h += '<li>' + pn.items[m] + '</li>';
    h += '</ul></div>';
  }
  return h;
}
function newsPaneLabel(){
  return newsTab === 'patch' ? '패치노트' : (newsTab === 'event' ? '이벤트' : '공지');
}
function patchNotesHtml(){
  var h = '<div class="news-modal">';
  /* v1.0.8 — 상단 우측 ✕ 닫기 버튼 (하단 [확인] 버튼도 유지) */
  h += '<button class="news-close" type="button" data-act="closeModal" aria-label="공지 · 이벤트 · 패치노트 닫기" title="닫기">✕</button>';
  h += '<h2>📜 공지 · 이벤트 · 패치노트</h2>';
  h += '<div class="m-sub">크림슨 아레나: 무한 윤회 — 운영 공지, 진행 중인 이벤트와 버전별 패치 내역을 탭으로 나눠 확인합니다.</div>';
  h += newsTabsHtml();
  h += '<div role="tabpanel" aria-label="' + newsPaneLabel() + '">' + (newsTab === 'patch' ? newsPatchPaneHtml() : (newsTab === 'event' ? newsEventPaneHtml() : newsNoticePaneHtml())) + '</div>';
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div></div>';
  return h;
}
function showPatchNoteModal(){
  markPatchNoteSeen();   /* 1번 열어보면 패치노트 NEW 표식이 사라진다 */
  newsTab = 'notice';    /* 열 때마다 기본은 공지 탭 */
  openModal(patchNotesHtml(), 'news');
}
function setNewsTab(tab){
  newsTab = (tab === 'patch') ? 'patch' : (tab === 'event' ? 'event' : 'notice');
  if (newsTab === 'event' && typeof markEventNoteSeen === 'function') markEventNoteSeen();   /* v1.0.11 — 이벤트 탭을 열면 NEW 점이 사라진다 */
  var body = document.getElementById('modalBody');
  if (body){ body.innerHTML = patchNotesHtml(); if (typeof resetModalScroll === 'function') resetModalScroll(); }
  return newsTab;
}

/* ---- 📄 개인정보처리방침 모달 (v1.0.5 운영) ---- */
function privacyModalHtml(){
  var h = '<div class="privacy-modal">';
  h += '<h2>📄 개인정보처리방침</h2>';
  h += '<div class="m-sub">최종 수정: ' + PRIVACY_UPDATED + ' · 크림슨 아레나: 무한 윤회</div>';
  h += '<div class="privacy-item"><b>1. 게임 진행 데이터</b><p>게임 진행 데이터(스테이지, 보유 용병, 골드·보석 등)는 기본적으로 사용자 기기의 브라우저 저장소(<code>localStorage</code>)에만 저장되며, 이용자가 ⚙️ 설정 → ☁️ Google 클라우드 저장에서 Google 로그인을 직접 선택하지 않는 한 <em>서버로 전송되지 않으며</em> 서버에 보관되지 않습니다. Pickle 앱 안에서 실행하는 경우에도 동일합니다.</p></div>';
  h += '<div class="privacy-item"><b>2. Google 클라우드 저장 (선택)</b><p>Google로 로그인해 클라우드 저장을 이용하는 경우에만 Google 계정 식별자(고유 ID·이메일 주소)와 게임 세이브 데이터(CA1: 세이브 코드)가 Cloudflare Workers·KV에 저장되며, 다른 목적으로는 이용하지 않습니다. ⚙️ 설정 → ☁️ Google 클라우드 저장의 <b>로그아웃</b>으로 연동을 해제하거나 <b>🗑️ 클라우드 데이터 삭제</b>로 언제든 지울 수 있습니다. 로그인하지 않으면 아무 데이터도 전송되지 않습니다.</p></div>';
  h += '<div class="privacy-item"><b>3. 세이브 백업</b><p>브라우저 방문 기록·캐시를 지우면 로컬 저장 데이터가 사라질 수 있습니다. ⚙️ 설정 → 📦 세이브 코드 백업에서 코드를 내보내 보관해 주십시오.</p></div>';
  h += '<div class="privacy-item"><b>4. 외부 광고 서비스</b><p>외부 웹 버전(https://crimson-arena-rpg.pages.dev/)은 추후 Google AdSense, Kakao AdFit 등 제3자 광고 서비스가 쿠키나 기기 식별자를 사용할 수 있습니다. 광고가 적용되면 이 방침을 갱신합니다.</p></div>';
  h += '<div class="privacy-item"><b>5. 건의 · 버그 제보</b><p>제보는 Google Forms(Google LLC)를 통해 접수되며, 보내 주신 유형·진행 상황·자세한 내용만 수집합니다. 이메일 주소는 수집하지 않습니다. 자세한 내용에 이름·연락처 등 개인정보를 적지 않도록 주의해 주십시오. 제보 내용은 게임 개선 목적으로만 사용합니다.</p></div>';
  h += '<div class="privacy-item"><b>6. 익명 오류 · 튕김 진단</b><p>서비스 안정성 개선을 위해 오류·비정상 종료 시 <em>개인정보 없이</em> 오류 문구·발생 위치(파일·줄)·Stage·윤회 횟수·열린 화면·최근 행동 5개·최근 발동 스킬 3개·이펙트/BGM 설정 여부·클라우드 동기화 횟수·기기 종류·화면 크기·경과 시간만 익명으로 Cloudflare Workers·KV에 최대 14일 보관합니다. 이메일·계정·세이브 코드·토큰·게임 기록의 내용은 보내지 않으며, 로컬(localhost)·자동화 테스트 환경에서는 전송하지 않습니다. 데브 서버 오류 로그는 env:"dev" 로 분리 저장합니다.</p></div>';  h += '<div class="privacy-item"><b>7. 익명 플레이 요약 통계</b><p>게임 개선을 위해 화면을 나가거나 백그라운드로 갈 때 <em>개인정보 없이</em> 기기마다 무작위로 만든 익명 ID(cg:uid)와 최고 Stage·윤회 횟수·누적 플레이 시간·총 뽑기 수·유입 환경(ios-safari/ios-insta/ios-kakao/ios-pwa/android/pc)·기본 행동 여부(레벨업·우편·뽑기·던전·윤회)·버전만 Cloudflare Workers·KV에 익명으로 보내 하루 1~2회(30분 이상 플레이한 날은 1회 추가) 집계합니다. 이메일·계정·세이브 내용·토큰은 보내지 않으며, 로컬(localhost)·자동화 테스트 환경에서는 전송하지 않습니다.</p></div>';
  h += '<div class="privacy-item"><b>8. 문의</b><p>게임에 대한 문의·건의는 ⚙️ 설정 → 💬 건의 · 버그 제보로 보내 주십시오.</p></div>';
  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">확인</button></div>';
  h += '</div>';
  return h;
}
function showPrivacyModal(){
  openModal(privacyModalHtml(), 'privacy');
}

/* ---- ⚙️ 설정 모달 — 상단 3탭: [게임 | 데이터 | 정보] ---- */
var settingsTab = 'game';   /* 'game' | 'data' | 'info' — 화면 상태(저장 안 함) */
var NUM_UNIT_OPTIONS = [['en', '영문 A·B·C'], ['ko', '한글 만·억']];
var SETTINGS_TABS = [
  {id:'game', label:'게임'},
  {id:'data', label:'데이터'},
  {id:'info', label:'정보'}
];
function settingsTabValid(tab){
  for (var i = 0; i < SETTINGS_TABS.length; i++) if (SETTINGS_TABS[i].id === tab) return true;
  return false;
}
function setSettingsTab(tab){
  if (!settingsTabValid(tab)) return false;
  settingsTab = tab;
  applySettingsTabs();
  return true;
}
function applySettingsTabs(){
  for (var i = 0; i < SETTINGS_TABS.length; i++){
    var t = SETTINGS_TABS[i];
    var btn = document.getElementById('setTab-' + t.id);
    var pane = document.getElementById('setPane-' + t.id);
    var on = settingsTab === t.id;
    if (btn){ toggleCls(btn, 'on', on); if (btn.setAttribute) btn.setAttribute('aria-selected', on ? 'true' : 'false'); }
    if (pane) pane.hidden = !on;
  }
}
function settingsSubTabsHtml(){
  var newsNew = (typeof newsUnseen === 'function') ? newsUnseen() : false;
  var h = '<div class="set-tabs camp-subtabs" role="tablist" aria-label="설정 서브탭">';
  for (var i = 0; i < SETTINGS_TABS.length; i++){
    var t = SETTINGS_TABS[i], on = settingsTab === t.id;
    h += '<button id="setTab-' + t.id + '" class="camp-subtab' + (on ? ' on' : '') + '" type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-act="settingsTab" data-sub="' + t.id + '">'
      + t.label + (t.id === 'info' && newsNew ? ' <span class="set-new" aria-label="새 소식">NEW</span>' : '') + '</button>';
  }
  h += '</div>';
  return h;
}
function settingsToggleRow(act, id, icon, title, desc, on, label){
  return '<div class="set-row">'
    + '<span class="set-ico" aria-hidden="true">' + icon + '</span>'
    + '<span class="set-txt"><b>' + title + '</b><span>' + desc + '</span></span>'
    + '<button class="toggle set-toggle ' + (on ? 'on' : '') + '" id="' + id + '" type="button" data-act="' + act + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + title + ' 전환">' + (label || (on ? 'ON' : 'OFF')) + '</button>'
    + '</div>';
}
/* 🔊 음량 슬라이더 행 — [아이콘·이름 | 슬라이더 | % 배지(탭 시 음소거↔복원)] 1행 통합 (2026-12-22)
   기존 별도 ON/OFF 토글 행 제거 · 0% 면 자동 OFF(배지 🔇) */
function settingsVolumeRow(kind, icon, title, desc, pct){
  var off = pct <= 0;
  return '<div class="set-row vol-row' + (off ? ' off' : '') + '" id="' + kind + 'VolRow">'
    + '<span class="set-ico" aria-hidden="true">' + icon + '</span>'
    + '<span class="set-txt vol-txt"><b>' + title + '</b><span>' + desc + '</span></span>'
    + '<input class="vol-slider" id="' + kind + 'VolSlider" type="range" min="0" max="100" step="5" value="' + pct + '" data-vol="' + kind + '" aria-label="' + title + ' (0~100%)">'
    + '<button class="vol-badge" id="' + kind + 'VolBadge" type="button" data-act="volMute" data-kind="' + kind + '" aria-label="' + title + (off ? ' 켜기' : ' 음소거') + '" title="탭하면 음소거 ↔ 복원">' + (off ? '🔇' : (pct + '%')) + '</button>'
    + '<em class="vol-val" id="' + kind + 'VolVal" hidden>' + pct + '%</em>'
    + '</div>';
}
/* 🖥 PC 전용 화면 배율 선택 행 (모바일에서는 CSS 로 숨김 .set-scale-row) */
function settingsPcScaleRow(){
  var pref = pcScalePref();
  var eff = Math.round(pcScaleEffective() * 100);
  var h = '<div class="set-scale-row" id="pcScaleRow">'
    + '<span class="ssr-ico" aria-hidden="true">🖥️</span>'
    + '<span class="ssr-txt"><b>화면 배율 <span class="ssr-cur" id="pcScaleCur">' + eff + '%</span></b><span>PC 전용 · 자동(화면에 맞춤: FHD ~116% · QHD ~158% · 4K 220%) · 화면 밖으로 잘리지 않는 최대치</span></span>'
    + '<span class="set-scale-btns" role="group" aria-label="화면 배율">';
  for (var i = 0; i < PC_SCALE_OPTIONS.length; i++){
    var o = PC_SCALE_OPTIONS[i], on = pref === o[0];
    h += '<button type="button" class="' + (on ? 'on' : '') + '" data-act="setPcScale" data-id="' + o[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + o[1] + '</button>';
  }
  h += '</span></div>';
  return h;
}
function settingsNumberUnitRow(){
  var pref = numUnitPref(), h = '<div class="set-unit-row" id="numUnitRow"><span class="ssr-ico" aria-hidden="true">🔢</span><span class="ssr-txt"><b>숫자 표기</b><span>한글 단위 · 만 / 억 / 조 / 경 …</span></span><span class="set-unit-btns" role="group" aria-label="숫자 표기">';
  for (var i = 0; i < NUM_UNIT_OPTIONS.length; i++){
    var o = NUM_UNIT_OPTIONS[i], on = pref === o[0];
    h += '<button type="button" class="' + (on ? 'on' : '') + '" data-act="setNumUnit" data-id="' + o[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + o[1] + '</button>';
  }
  return h + '</span></div>';
}
function settingsModalHtml(){
  var bgm = bgmOn(), sfx = sfxOn(), fx = fxEnabled();
  var newsNew = (typeof newsUnseen === 'function') ? newsUnseen() : false;
  var h = '<div class="settings-modal">';
  h += '<h2>⚙️ 설정</h2>';
  h += '<div class="m-sub">게임 · 데이터 · 정보 탭에서 설정을 관리합니다.</div>';
  h += settingsSubTabsHtml();

  /* ── 탭 1. 게임 — 음량 슬라이더(배경음·효과음) · 이펙트 · 숫자 단위 · 화면 배율 · 세계관/도움말 · 타이틀 화면으로 ── */
  h += '<div class="set-pane" id="setPane-game"' + (settingsTab === 'game' ? '' : ' hidden') + ' role="tabpanel" aria-label="게임 설정">';
  h += '<div class="set-list">';
  h += settingsToggleRow('fxToggle', 'settingsFxBtn', '✨', '스킬 이펙트', '화려한 스킬 연출과 화면 흔들림', fx);
  h += settingsVolumeRow('bgm', '🎵', '배경음악', '배지 탭 = 음소거 ↔ 복원 (기본 60%)', Math.round((typeof bgmVolNow === 'function' ? bgmVolNow() : 0.6) * 100));
  h += settingsVolumeRow('sfx', '🔊', '효과음', '타격 · 뽑기 · 궁극기 효과음 (기본 60%)', Math.round((typeof sfxVolNow === 'function' ? sfxVolNow() : 0.6) * 100));
  h += '</div>';
  h += settingsNumberUnitRow();
  h += settingsPcScaleRow();
  /* 📜 세계관 · ❓ 초보자 도움말 바로가기 */
  h += '<div class="set-shortcuts">'
    + '<button class="btn set-shortcut" type="button" data-act="lore" aria-label="세계관 보기">📜 세계관</button>'
    + '<button class="btn set-shortcut" type="button" data-act="guide" aria-label="초보자 도움말">❓ 초보자 도움말</button>'
    + '</div>';
  h += '<button class="btn set-title" type="button" data-act="titleOpen">🏠 타이틀 화면으로</button>';
  h += '</div>';

  /* ── 탭 2. 데이터 — ☁️ Google 클라우드 저장 · 💾 세이브 슬롯 1~3 · 📦 세이브 코드 백업 ── */
  h += '<div class="set-pane" id="setPane-data"' + (settingsTab === 'data' ? '' : ' hidden') + ' role="tabpanel" aria-label="데이터 설정">';
  if (typeof caCloudSectionHtml === 'function') h += caCloudSectionHtml();   /* ☁️ 웹 전용 52-cloud.js */
  h += saveSectionHtml();
  h += '</div>';

  /* ── 탭 3. 정보 — 📲 홈 화면에 추가 · 📜 공지/업데이트 노트 · 💬 건의/버그 제보 · 📄 개인정보처리방침 ── */
  h += '<div class="set-pane" id="setPane-info"' + (settingsTab === 'info' ? '' : ' hidden') + ' role="tabpanel" aria-label="정보">';
  if (typeof caPwaInstallSectionHtml === 'function') h += caPwaInstallSectionHtml();   /* 📲 웹 전용 49-pwa.js */
  h += '<div class="set-ops">';
  h += '<button class="btn set-op" type="button" data-act="patchNotes">📜 공지 · 패치노트' + (newsNew ? ' <span class="set-new" aria-label="새 소식">NEW</span>' : '') + '</button>';
  h += '<a class="btn set-op" href="' + BUG_REPORT_FORM_URL + '" target="_blank" rel="noopener noreferrer">💬 건의 · 버그 제보</a>';
  h += '</div>';
  h += '<button class="btn set-privacy" type="button" data-act="privacy">📄 개인정보처리방침</button>';
  /* 🌐 웹 전용 보조 링크 — 공략 가이드 · 영웅 도감 · 업데이트 노트 · 방침 전문 (새 탭) */
  h += '<div class="set-weblinks" aria-label="가이드 페이지 바로가기">'
    + '<a class="set-weblink" href="guide.html" target="_blank" rel="noopener">📖 공략 가이드</a>'
    + '<a class="set-weblink" href="heroes.html" target="_blank" rel="noopener">⚔️ 영웅 도감</a>'
    + '<a class="set-weblink" href="updates.html" target="_blank" rel="noopener">📜 공지 · 패치노트</a>'
    + '<a class="set-weblink" href="privacy.html" target="_blank" rel="noopener">📄 방침 전문</a>'
    + '</div>';
  /* 하단 초기화/삭제 위험 영역 없음 — 슬롯 삭제는 각 슬롯 카드 아래 개별 🗑️ 삭제 버튼으로 */
  h += '</div>';

  h += '<div class="m-actions"><button class="btn gold" type="button" data-act="closeModal">닫기</button></div>';
  h += '</div>';
  return h;
}
function showSettingsModal(tab){
  if (tab && settingsTabValid(tab)) settingsTab = tab;
  openModal(settingsModalHtml());
  applySettingsTabs();
}
/* 설정 모달이 열려 있으면 토글 결과를 즉시 반영해 다시 그린다 (선택한 서브탭 유지) */
function refreshSettingsModal(){
  if (!S || !modalOpen()) return;
  var body = document.getElementById('modalBody');
  if (!body || body.innerHTML.indexOf('settings-modal') < 0) return;
  openModal(settingsModalHtml());
  applySettingsTabs();
}
