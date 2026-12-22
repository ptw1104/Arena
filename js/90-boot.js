/* ===== 90-boot : 시작 ===== */
function boot(){
  loadGame();
  if (typeof fxcInit === 'function') fxcInit();
  /* v1.0.12 — 저장된 S.fx(이펙트 OFF)면 #fxCanvas 를 이미 숨긴 상태로 시작 */
  if (typeof fxCanvasSync === 'function') fxCanvasSync();
  buildUnits(true);
  startStage(S.stage);
  renderPartyArt();
  renderTabs();
  switchTab('party');
  updateHud();
  bindEvents();
  if (typeof bgmSyncBtn === 'function') bgmSyncBtn();
  startLoop();
  /* 신규 회차는 첫 저장을 바로 남긴다 (타이틀 화면 확인 후 입장) */
  if (!S.loaded) saveGame('new');
  /* 앱을 열면 전투 화면 위로 메인 타이틀 화면(#titleScreen)이 먼저 뜬다.
     [⚔️ 전투 입장/이어하기] → titlePostEntry() 가 인트로/첫 안내/오프라인 보상을 이어서 처리 */
  if (!(typeof showTitleScreen === 'function' && showTitleScreen(true))){
    if (typeof titlePostEntry === 'function') titlePostEntry();
  }
}

if (typeof window !== 'undefined'){
  window.GAME = {
    boot: boot,
    state: function(){ return S; },
    B: B,
    tick: stepBattle,
    tap: tapStrike,
    cast: castUlt,
    pull: pullHeroes,
    levelUp: doLevelUp,
    deploy: deployHero,
    starUp: doStarUp,
    buyRelic: buyRelic,
    buyTalent: buyTalent,
    upgradeUlt: upgradeUlt,
    rebirth: doRebirth,
    dungeon: startDungeon,
    startDungeon: startDungeon,
    freePull: doFreePull,
    save: saveGame,
    load: loadGame,
    offline: offlineReward,
    claimOffline: claimOffline,
    challenge: challengeBoss,
    advance: advanceHold,
    bossAction: bossTapAction,
    bossState: bossButtonState,
    reset: hardReset,
    switchSlot: switchSaveSlot,
    deleteSlot: deleteSaveSlot,
    slotSummary: slotSummary,
    exportSave: exportSaveCode,
    importSave: importSaveCode,
    slot: function(){ return activeSlot; },
    enemy: enemyStats,
    stageInfo: stageEnemyInfo,
    skills: function(){ return HERO_SKILLS; },
    lore: function(){ return (typeof WORLDVIEW !== 'undefined') ? WORLDVIEW : null; },
    openLore: function(){ return showLoreModal(); },
    openGuide: function(){ return showGuideModal(); },
    openSettings: function(){ return showSettingsModal(); },
    openPatchNotes: function(){ return showPatchNoteModal(); },
    openPrivacy: function(){ return showPrivacyModal(); },
    patchNoteVer: function(){ return PATCH_NOTE_VER; },
    newsUnseen: function(){ return patchNoteUnseen(); },
    eventUnseen: function(){ return (typeof eventNoteUnseen === 'function') ? eventNoteUnseen() : false; },
    eventNoteVer: function(){ return (typeof EVENT_NOTE_VER !== 'undefined') ? EVENT_NOTE_VER : ''; },
    titleOpen: function(){ return titleOpen(); },
    titleEnter: function(){ return titleEnter(); },
    bgmToggle: function(){ return bgmToggle(); },
    sfx: function(n){ return sfxPlay(n || 'click'); },
    sfxOn: function(){ return sfxOn(); },
    stats: function(){
      return {
        dps: partyDps(), atk: partyAtkSum(), hp: partyHpSum(),
        crit: critRate(), cdmg: critDmg(), goldMul: goldMul(),
        dr: dmgTakenMul(), power: combatPower()
      };
    },
    heroes: function(){ return HEROES; },
    keys: function(){ return {stats:SAVE_PREFIX + 'stats', heroes:SAVE_PREFIX + 'heroes'}; }
  };
}

if (typeof window !== 'undefined' && !window.__NO_BOOT){
  if (typeof document !== 'undefined' && document.getElementById('arena')) boot();
}
