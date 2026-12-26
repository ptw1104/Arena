/* ===== 30-battle : 전투 루프 ===== */
var B = {
  enemy: null,
  hp: 0, maxHp: 1, atk: 0, interval: 1.6, at: 0,
  boss: false, bossTimer: 0, bossMax: 0, kind: 'normal',
  enraged: false,
  units: [],
  wipeT: 0, spawnT: 0, tapCd: 0, guardT: 0, guardRed: 0,
  cd: {shield:0, meteor:0, heal:0},
  stage: 1, kills: 0,
  /* 던전 미니 전투 · 전투 버프 · 지속 피해 · 고유 스킬 기록 */
  dungeon: null, lastDungeon: null,
  autoTapT: 0, autoTapSeq: 0,          /* v1.0.7 던전 자동 지휘 강타 누적기 · 사운드 스로틀 카운터 */
  dots: [],
  buffAtkT: 0, buffAtkPct: 0,
  buffAsT: 0, buffAsPct: 0,
  buffCritT: 0, buffCritPct: 0,
  stunT: 0, slowT: 0, slowPct: 0,
  /* 신화 기믹 · 등급 연계 상태 */
  reflectT: 0, reflectPct: 0, solCrisisCd: 0, talinIcT: 0, voidCurse: 0,
  elemExplosions: 0, shatters: 0, reflectCount: 0, talinCounters: 0,
  voidExplosions: 0, solSaves: 0, gradeCombos: 0, cdCuts: 0,
  skillLog: [], skillCasts: 0,
  /* 📊 PIP 역할별 기여 평균/실시간 — 비저장 전투 메모리.
     탱커 = 받은 피해(탱킹 · DTPS) · 딜러 = 가한 피해(DPS) · 힐러 = 회복량(HPS), sec = 경과 전투 초.
     live = 최근 8초 창(실시간 수치)용 타임스탬프 기록 [{t, v}] — 누적 총량은 화면에 표시하지 않는다. */
  meter: { tank: {taken: 0, dmg: 0}, dealer: {dmg: 0}, healer: {heal: 0}, sec: 0,
           live: { tank: [], dealer: [], healer: [] } },
  artistSig: ''
};

/* ---- 📊 PIP 역할별 기여 집계 (저장하지 않는 전투 메모리) ----
   평균 수치(메인) = 누적값 / 경과 초 · 실시간 수치(서브) = 최근 DPS_PIP_WINDOW(8)초 창의 초당량.
   v1.0.15g — 실시간 창 3초 → 8초 이동 평균(널뛰기 완화 · 체감 검증 후 8초 확정). */
var DPS_PIP_WINDOW = 8;
function newMeter(){
  return { tank: {taken: 0, dmg: 0}, dealer: {dmg: 0}, healer: {heal: 0}, sec: 0,
           live: { tank: [], dealer: [], healer: [] } };
}
function resetMeter(){
  B.meter = newMeter();
  if (typeof renderDpsPip === 'function') renderDpsPip(true);
  return B.meter;
}
/* 실시간 창 기록 — 지금(경과 전투 초) 시점에 해당 역할량이 늘어났다는 사실을 남긴다 */
function meterLivePush(role, amount){
  var m = B.meter;
  if (!m.live) m.live = { tank: [], dealer: [], healer: [] };
  var arr = m.live[role];
  if (!arr) return;
  arr.push({t: m.sec || 0, v: amount});
}
/* 최근 DPS_PIP_WINDOW(8)초 창 밖으로 밀려난 기록 정리 (stepBattle 경과 초가 오를 때마다 호출) */
function meterLivePrune(){
  var m = B.meter;
  if (!m || !m.live) return;
  var cut = (m.sec || 0) - DPS_PIP_WINDOW;
  for (var k in m.live){
    var arr = m.live[k];
    var i = 0;
    while (i < arr.length && arr[i].t < cut) i++;
    if (i > 0) arr.splice(0, i);
  }
}
/* 최근 DPS_PIP_WINDOW(8)초 창 합계 */
function meterLiveSum(role){
  var m = B.meter;
  if (!m || !m.live) return 0;
  var arr = m.live[role] || [];
  var cut = (m.sec || 0) - DPS_PIP_WINDOW;
  var s = 0;
  for (var i = 0; i < arr.length; i++){ if (arr[i].t >= cut) s += arr[i].v; }
  return s;
}
/* 평균 수치(메인) — 경과 전투 초 전체 기준 초당량 */
function meterAvgRate(role){
  var m = B.meter;
  if (!m) return 0;
  var sec = m.sec || 0;
  if (sec <= 0) return 0;
  var tot = role === 'tank' ? ((m.tank && m.tank.taken) || 0)
          : role === 'dealer' ? ((m.dealer && m.dealer.dmg) || 0)
          : ((m.healer && m.healer.heal) || 0);
  return tot / sec;
}
/* 실시간 수치(서브) — 최근 8초 창 초당량 (전투 시작 8초 미만이면 경과 초로 나눠 평균과 같다) */
function meterLiveRate(role){
  var m = B.meter;
  if (!m) return 0;
  var sec = m.sec || 0;
  if (sec <= 0) return 0;
  return meterLiveSum(role) / Math.min(DPS_PIP_WINDOW, sec);
}
/* 가한 피해 — 탱커·딜러만 집계(역할별 구조에 dmg 필드가 있는 역할만). 실시간 창에는 딜러 피해만 반영. */
function meterAddDmg(role, amount){
  if (!B.meter) resetMeter();
  var m = B.meter[role];
  if (!m || typeof m.dmg !== 'number' || !(amount > 0)) return;
  m.dmg += amount;
  if (role === 'dealer') meterLivePush('dealer', amount);
}
/* 회복시킨 실제량 — 힐러만 집계(힐러 구조에 heal 필드) · 실시간 창에는 힐러 회복만 반영 */
function meterAddHeal(role, amount){
  if (!B.meter) resetMeter();
  var m = B.meter[role];
  if (!m || typeof m.heal !== 'number' || !(amount > 0)) return;
  m.heal += amount;
  if (role === 'healer') meterLivePush('healer', amount);
}
/* 받은 실제 피해 — 전위 탱커가 받은 피해(탱킹 · DTPS)를 누적하고 실시간 창에 반영 */
function meterAddTaken(role, amount){
  if (!B.meter) resetMeter();
  if (role !== 'tank' || !B.meter.tank || !(amount > 0)) return;
  B.meter.tank.taken += amount;
  meterLivePush('tank', amount);
}

function unitMaxHp(id){ return Math.max(1, heroHpFinal(id)); }
function unitAtkVal(id){ return heroAtkFinal(id); }
/* v1.1.0 — 잠재 [공격 속도%]: 공격 간격 = 기본 간격 ÷ (1 + 잠재%) (탱커·딜러·힐러 모두 행동 간격 단축) */
function unitIntervalFor(id, role){
  var base = ROLE[role].atkI;
  var sp = potVal(id, 'atkSpd');
  if (sp > 0) base = base / (1 + sp / 100);
  return Math.max(0.25, base);
}

/* ---- 전투 보조 버프 (고유 스킬 · 궁극기가 공유) ---- */
function applyGuard(dur, red){
  /* v1.1.0 — 잠재 [보호막 강화%]는 방벽·보호막 감소율을 곱연산으로 강화(최대 85%) · [버프 지속%]는 지속시간을 늘린다 */
  var sh = potShieldMul();
  red = Math.min(0.85, (red || 0) * sh);
  dur = (dur || 0) * potBuffDurMul();
  if (B.guardT <= 0 || red >= (B.guardRed || 0)) B.guardRed = red;
  B.guardT = Math.max(B.guardT, dur);
}
function applyBuffAtk(dur, pct){
  dur = (dur || 0) * potBuffDurMul();
  var cur = B.buffAtkT > 0 ? B.buffAtkPct : 0;
  B.buffAtkPct = Math.max(cur, pct);
  B.buffAtkT = Math.max(B.buffAtkT, dur);
}
function applyBuffAs(dur, pct){
  dur = (dur || 0) * potBuffDurMul();
  var cur = B.buffAsT > 0 ? B.buffAsPct : 0;
  B.buffAsPct = Math.max(cur, pct);
  B.buffAsT = Math.max(B.buffAsT, dur);
}
function applyBuffCrit(dur, pct){
  dur = (dur || 0) * potBuffDurMul();
  var cur = B.buffCritT > 0 ? B.buffCritPct : 0;
  B.buffCritPct = Math.max(cur, pct);
  B.buffCritT = Math.max(B.buffCritT, dur);
}
function addDot(dps, dur, color, kind, by){
  if (!B.dots) B.dots = [];
  /* iOS 장시간 전투 메모리 보호 — 동시 지속피해 항목 상한 24 */
  if (B.dots.length >= 24) B.dots.shift();
  B.dots.push({dps: Math.max(1, dps), t: dur, acc: 0, color: color || '#ff8a45', kind: kind || '', by: by || ''});
}
function clearEnemyDebuffs(){
  B.dots = [];
  B.stunT = 0; B.slowT = 0; B.slowPct = 0;
  B.voidCurse = 0;
}
function resetBattleBuffs(){
  B.guardT = 0; B.guardRed = 0;
  B.buffAtkT = 0; B.buffAtkPct = 0;
  B.buffAsT = 0; B.buffAsPct = 0;
  B.buffCritT = 0; B.buffCritPct = 0;
  B.stunT = 0; B.slowT = 0; B.slowPct = 0;
  B.reflectT = 0; B.reflectPct = 0; B.solCrisisCd = 0; B.talinIcT = 0; B.voidCurse = 0;
  B.elemExplosions = 0; B.shatters = 0; B.reflectCount = 0; B.talinCounters = 0;
  B.voidExplosions = 0; B.solSaves = 0; B.gradeCombos = 0; B.cdCuts = 0;
  B.dots = [];
  B.skillLog = []; B.skillCasts = 0;
  B.enraged = false;
}

/* ===== 보스 기본 광폭화(Enrage) =====
   모든 스테이지의 중간보스(45초 제한)·챕터 대보스(60초 제한)가 보스전 시작 후 40초 경과하면 1회 발동.
   발동 중 적 공격력 ×2.5. 제한시간 13초인 던전(B.dungeon)은 대상에서 제외한다. */
var BOSS_ENRAGE_AT = 40;
var BOSS_ENRAGE_ATK_MUL = 2.5;
var BOSS_ENRAGE_TOAST = '💢 보스 광폭화! 공격력이 2.5배로 폭주합니다!';
function bossEnrageEligible(){
  return !!B && !B.dungeon && B.boss === true && (B.kind === 'mid' || B.kind === 'boss') && B.hp > 0;
}
function bossEnrageElapsed(){
  if (!B || !B.boss || B.dungeon) return 0;
  return Math.max(0, (B.bossMax || 0) - Math.max(0, B.bossTimer || 0));
}
function bossEnrageAtkMul(){
  return (B && B.enraged === true && !B.dungeon && (B.kind === 'mid' || B.kind === 'boss')) ? BOSS_ENRAGE_ATK_MUL : 1;
}
function clearBossEnrage(){
  if (!B) return;
  B.enraged = false;
  if (typeof refreshEnrageUi === 'function') refreshEnrageUi();
}
function checkBossEnrage(){
  if (!B || B.enraged || !bossEnrageEligible()) return false;
  if (bossEnrageElapsed() + 1e-9 < BOSS_ENRAGE_AT) return false;
  B.enraged = true;
  if (typeof toast === 'function') toast(BOSS_ENRAGE_TOAST);
  if (typeof fxEnrage === 'function') fxEnrage();
  if (typeof sfxPlay === 'function') sfxPlay('enrage');
  if (typeof refreshEnrageUi === 'function') refreshEnrageUi();
  return true;
}

function buildUnits(full){
  var arr = [];
  for (var i = 0; i < ROLE_ORDER.length; i++){
    var role = ROLE_ORDER[i];
    var id = S.heroes.party[role];
    var iv = unitIntervalFor(id, role);
    var u = {
      role: role, id: id,
      maxHp: unitMaxHp(id), hp: 0, atk: unitAtkVal(id),
      interval: iv, at: 0, alive: true,
      skAt: randBetween(1.4, 2.8)
    };
    u.hp = u.maxHp;
    u.at = u.interval * (0.25 + 0.55 * Math.random());
    arr.push(u);
  }
  B.units = arr;
  B.artistSig = '';
  if (full) resetBattleBuffs();
  return arr;
}

function syncUnits(full){
  if (!B.units || B.units.length !== 3) return;
  for (var i = 0; i < B.units.length; i++){
    var u = B.units[i];
    var nm = unitMaxHp(u.id), na = unitAtkVal(u.id), ni = unitIntervalFor(u.id, u.role);
    u.interval = ni;
    if (full){ u.maxHp = nm; u.atk = na; u.hp = nm; u.alive = true; continue; }
    var gain = Math.max(0, nm - u.maxHp);
    u.maxHp = nm; u.atk = na;
    if (u.alive) u.hp = Math.min(nm, u.hp + gain);
    else u.hp = 0;
  }
}

function anyAlive(){
  for (var i = 0; i < B.units.length; i++) if (B.units[i].alive) return true;
  return false;
}

function startStage(stage){
  stage = Math.max(1, Math.floor(stage));
  var es = enemyStats(stage);
  B.stage = stage;
  B.dungeon = null;
  B.enemy = es;
  B.maxHp = es.hp;
  B.hp = es.hp;
  B.atk = es.atk;
  B.interval = es.interval;
  B.at = es.interval * 0.85;
  B.kind = es.kind;
  B.boss = es.boss;
  B.bossMax = es.time || 0;
  B.bossTimer = B.bossMax;
  B.enraged = false;
  B.spawnT = 0;
  resetMeter();
  clearEnemyDebuffs();
  /* 순환 루프: 60의 배수 최종 보스 격파 후 다음 순환 진입(Stage 61·121…) 시 순환 진입 오버레이 카드 */
  var enteredNewCycle = false;
  if (typeof cycleOf === 'function' && S){
    var cycNow = cycleOf(stage);
    if (stage > 1 && (stage - 1) % 60 === 0 && cycNow >= 2 && (S.cycleSeen || 0) < cycNow){
      S.cycleSeen = cycNow;
      if (typeof showCycleOverlay === 'function') enteredNewCycle = showCycleOverlay(cycNow - 1, cycNow);
      else toast('심연의 마왕이 쓰러졌다. 그러나 붉은 달이 다시 눈을 뜬다. — 제' + (cycNow - 1) + ' 순환 종료, 제' + cycNow + ' 순환 시작');
      saveGame('cycle');
    }
  }
  /* 새 챕터(10스테이지 단위) 첫 진입 시 적안의 서기관 기록 — 스토리 팝업 오버레이 (챕터당 1회)
     풀스크린 스토리 카드는 제1 순환 1~6구역(chapNo 1~6) 최초 1회만 띄우고,
     제2 순환 이상(Stage 61+, chapNo 7+)에서는 이미 본 구역 기록을 반복하지 않는다. */
  if (typeof WORLDVIEW !== 'undefined' && S){
    var chapNo = Math.floor((stage - 1) / 10) + 1;
    if (chapNo > (S.chapSeen || 0)){
      S.chapSeen = chapNo;
      if (chapNo <= 6){
        if (enteredNewCycle) _pendingChapterOverlay = chapNo;   /* 순환 카드를 닫은 뒤 이어서 표시 */
        else if (typeof showChapterOverlay === 'function') showChapterOverlay(chapNo, false);
        else {
          var rec = WORLDVIEW.records[bandOf(stage)] || '';
          if (rec) toast(rec);
        }
      } else {
        /* 제2 순환 이상: 스토리 카드 생략 — 대기 중인 챕터 돌파 보상은 이미 지급됐으므로 표시만 토스트로 정리 */
        if (typeof _pendingChapterReward !== 'undefined' && _pendingChapterReward){
          /* 순환 카드가 닫힌 후 실제 보상 토스트 표시 (스토리/순환 카드 유지). */
          if (!enteredNewCycle){
            var rw = _pendingChapterReward;
            _pendingChapterReward = null;
            if (typeof showMilestoneModal === 'function') showMilestoneModal(rw);
            else toast('🎁 제' + chapNo + ' 챕터 돌파 보상 지급!');
          }
        }
      }
      saveGame('chapter');
    }
  }
  renderEnemy(true);
  /* 60의 배수 최종 보스 결전 — 짧은 결전 대사 토스트 */
  if (!B.dungeon && isFinalBossStage(stage)){
    var fCyc = cycleOf(stage);
    toast('심연의 마왕 — "또 다시 붉은 달이 눈을 뜬다. 제' + fCyc + ' 순환의 끝을 보여주마."');
  }
}

/* v11 — 무기 성격별 일반 공격 타격음 (검/도끼 hitSword · 활/창 hitArrow · 망치 hitHammer · 마법사/힐러 hitMagic) */
function heroHitSfx(u){
  var k = (typeof heroVfxKind === 'function') ? heroVfxKind(u) : '';
  if (k === 'arrow' || k === 'spear') return 'hitArrow';
  if (k === 'hammer') return 'hitHammer';
  if (k === 'orb' || k === 'holy') return 'hitMagic';
  return 'hitSword';
}

/* ---- 아군 공격 ---- */
function unitAttack(u){
  var crit = Math.random() < battleCrit();
  var dmg = u.atk * activeAtkMul() * randBetween(0.92, 1.08);
  /* 암혈검사 카인 — 잃은 HP 비율만큼 공격력 광폭화 */
  if (u.id === 'd5' && typeof kainBerserk === 'function') dmg *= kainBerserk(u).atkMul;
  if (crit) dmg *= critDmgFor(u.id);
  if (isBossLike()) dmg *= bossDmgMul();
  flashUnit(u.role, 'atk');
  /* ⚔ Canvas 2D — 시전자 발밑 시전 링 + 무기·스킬 성격별 궤적(v9: arrow·hammer·holy·claw·slash) */
  if (typeof fxcHeroStrike === 'function') fxcHeroStrike(u, {crit: crit, vfx: (typeof heroVfxKind === 'function' ? heroVfxKind(u) : '')});
  hitEnemy(dmg, {crit: crit, by: u.role, sfx: heroHitSfx(u)});
  /* 광휘의 탈린 — 공격 시 빛의 날개 심판 반격 */
  if (u.id === 't8' && B.hp > 0 && typeof talinJudgment === 'function') talinJudgment('atk');
}

function healerAction(u){
  var target = null, worst = 2;
  for (var i = 0; i < B.units.length; i++){
    var t = B.units[i];
    if (!t.alive) continue;
    var r = t.hp / t.maxHp;
    if (r < worst){ worst = r; target = t; }
  }
  if (!target || worst > 0.94){
    /* 모두 건강하면 힐러도 공격에 가담한다 */
    var dmg = u.atk * activeAtkMul() * 0.55 * randBetween(0.9, 1.1);
    if (typeof fxcHeroStrike === 'function') fxcHeroStrike(u, {vfx: (typeof heroVfxKind === 'function' ? heroVfxKind(u) : '')});
    hitEnemy(dmg, {by: 'healer', sfx: heroHitSfx(u)});
    return;
  }
  /* 힐러 회복량 적정 조정(2026-12-20): 2.6 → 1.8 (치유 과잉으로 탱커 체력이 출렁이지 않도록) */
  var heal = u.atk * 1.8 * healMul();
  var before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + heal);
  var gained = target.hp - before;
  if (gained >= 1){
    meterAddHeal('healer', gained);
    fxDamage(gained, 'heal', {unit: target});
    /* ⚔ Canvas 2D — 힐러 → 회복 대상 치유 빛줄기 */
    if (typeof fxcHealBeam === 'function') fxcHealBeam('healer', target.role, '#8ff0b0');
  }
  flashUnit(target.role, 'healed');
}

/* ---- 적 피격 ---- */
function hitEnemy(dmg, o){
  if (B.hp <= 0 || B.spawnT > 0) return;
  o = o || {};
  /* v1.1.0 — 잠재능력 피해 배율: 시전자(o.by 역할 → 현재 출전 영웅) 기준
     [모든 몬스터 피해%] 항상 · [보스 피해%](보스·중간보스·던전) / [일반·정예 피해%](그 외) / [스킬 피해%](o.skill) / [메아리 구간 피해%](echoInRange) 각각 곱연산.
     지속피해(dot=burn) · 반사(reflect) · 지휘 강타(tap, by 없음) · 궁극기(by 없음)는 제외 */
  if (o.by && !o.dot && !o.reflect && !o.tap && typeof Potential !== 'undefined' && S && S.heroes && S.heroes.party){
    var _potHero = S.heroes.party[o.by];
    if (_potHero){
      var _bossT = isBossLike();
      dmg *= Potential.dmgMul(S, _potHero, { skill: !!o.skill, boss: _bossT, nonBoss: !_bossT, echo: (typeof echoInRange === 'function' && echoInRange()) });
    }
  }
  dmg = Math.max(1, dmg);
  if (o.by) meterAddDmg(o.by, dmg);
  B.hp = Math.max(0, B.hp - dmg);
  if (o.dot){
    if (!o.silent) fxDamage(dmg, 'enemy', o);
  } else {
    flashEnemy('hit');
    /* ⚔ Canvas 2D — 방사형 타격 스파크 + 순간 피격 플래시 + 넉백 */
    if (typeof fxcEnemyHit === 'function') fxcEnemyHit(o.color, {crit: o.crit, skill: o.skill, ult: o.ult});
    fxDamage(dmg, 'enemy', o);
    /* 효과음: 일반/치명타 타격 (궁극기는 castUlt 에서 전용 음) — v11: 무기별 타격음(o.sfx) · v1.0.7: noSfx(자동 강타 스로틀) */
    if (!o.ult && !o.noSfx && typeof sfxPlay === 'function') sfxPlay(o.crit ? 'crit' : (o.sfx || 'hit'));
  }
  if (B.hp <= 0){
    if (B.dungeon) finishDungeon(true);
    else onEnemyKill();
  }
}

function healAfterVictory(){
  for (var i = 0; i < B.units.length; i++){
    var u = B.units[i];
    if (u.alive) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.10);
  }
}

function onEnemyKill(){
  if (!B.enemy) return;
  var g = Math.ceil(B.enemy.gold * goldMul());
  /* v1.0.17 — 보유 골드에 가산할 때도 NaN/Infinity 방지 + JS 안전 상한(1e100) 유지 */
  S.gold = (typeof goldSafeAdd === 'function') ? goldSafeAdd(S.gold, g) : (S.gold + g);
  S.totalGold = (typeof goldSafeAdd === 'function') ? goldSafeAdd(S.totalGold, g) : (S.totalGold + g);
  B.kills += 1;
  fxDamage(g, 'gold', {});
  healAfterVictory();
  var kind = B.enemy.kind || (B.boss ? 'boss' : 'normal');
  var cleared = B.stage;
  B.hp = 0;
  B.enraged = false;
  flashEnemy('dying');
  clearEnemyDebuffs();
  if (kind === 'mid' || kind === 'boss'){
    var gems = Math.ceil((kind === 'mid' ? midBossGems(cleared) : bossGems(cleared)) * gemMul());
    S.gems += gems;
    S.bossFail = 0;
    S.hold = false;
    S.stage = cleared + 1;
    var _rankPrevMaxBoss = S.maxStage;
    S.maxStage = Math.max(S.maxStage, cleared);
    if (typeof lifetimeMaxStageSync === 'function') lifetimeMaxStageSync();   /* 🏅 v1.0.17b 통산 최고층 갱신 */
    /* 🏆 v1.0.17 후보 — 최고 층이 실제로 올랐을 때만 랭킹 기록 변경 알림 (45-rank.js · 웹 전용) */
    if (S.maxStage > _rankPrevMaxBoss && typeof rankRecordChanged === 'function') rankRecordChanged(S);
    var ms = claimMilestone(cleared);
    var label = kind === 'mid' ? '중간보스' : '챕터 보스';
    /* v1.0.15c — 윤회 후 재도달(goldOnly)은 챕터 보스여도 모달 없이 깔끔한 골드 토스트만
       v1.0.15g — 위에서 실제로 지급된 격파 보석(gems)이 있으면 토스트에도 +보석을 함께 표시 (지급 로직과 100% 일치) */
    if (ms && ms.goldOnly) toast('💰 Stage ' + cleared + ' 돌파 골드 +' + fmtGoldText(ms.gold) + (gems > 0 ? ' · 보석 +' + gems : ''));
    else toast('Stage ' + cleared + ' ' + label + ' 격파! +' + fmtGoldText(g) + ' · 보석 +' + gems + (ms ? ' · 최초 돌파!' : ''));
    /* v1.0.15 — 중간보스 격파음도 챕터 보스와 같은 승리 팡파레(bossClear)로 통일 (stageClear 의 된 소리가 '윈도우 에러음'처럼 들리던 문제) */
    if (typeof sfxPlay === 'function') sfxPlay('bossClear');
    saveGame('boss');
    markPanelDirty();
    /* 최초 돌파 보상 팝업 통합 — 다음 스테이지 진입에서 챕터 스토리 팝업이 뜨는 구간이면
       별도 돌파 보상 모달을 띄우지 않고(보상은 위에서 이미 지급) 스토리 카드 하단에 한 줄로 합쳐 표시한다.
       스토리 팝업이 없는 일반/중간보스 돌파 및 예외 구간은 기존처럼 동작. */
    if (ms && !ms.goldOnly && typeof showMilestoneReward === 'function'){
      var nextChap = Math.floor(cleared / 10) + 1;
      var storyNext = ms.modal && (cleared % 10 === 0) && nextChap > (S.chapSeen || 0);
      if (storyNext && typeof queueChapterReward === 'function') queueChapterReward(ms);
      else showMilestoneReward(ms);
    }
  } else {
    var _rankPrevMaxNorm = S.maxStage;
    S.maxStage = Math.max(S.maxStage, cleared);
    if (typeof lifetimeMaxStageSync === 'function') lifetimeMaxStageSync();   /* 🏅 v1.0.17b 통산 최고층 갱신 */
    /* 🏆 v1.0.17 후보 — 최고 층이 실제로 올랐을 때만 랭킹 기록 변경 알림 (45-rank.js · 웹 전용) */
    if (S.maxStage > _rankPrevMaxNorm && typeof rankRecordChanged === 'function') rankRecordChanged(S);
    if (!S.hold) S.stage = cleared + 1;
  }
  B.spawnT = 0.26;
}

/* ---- 적 공격 ---- */
function enemyAttack(){
  var target = null;
  for (var i = 0; i < B.units.length; i++){
    if (B.units[i].alive){ target = B.units[i]; break; }
  }
  if (!target) return;
  flashEnemy('atk');
  /* ⚔ Canvas 2D — 적 → 피격 아군 어두운 붉은 타격선/충격파 + 아군 피격 플래시·움찔 */
  if (typeof fxcEnemyAttack === 'function') fxcEnemyAttack(target.role);
  var dmg = B.atk * randBetween(0.9, 1.1) * bossEnrageAtkMul();
  /* v1.1.0 — 기존 받피감(유물 60% 캡 + 시너지) 뒤에 잠재 [받는 피해 감소%]를 곱연산 (60% + 10% → 최종 64%) */
  if (typeof Potential !== 'undefined'){
    var _oldDR = (1 - dmgTakenMul()) * 100;
    dmg = Potential.damageAfter(dmg, _oldDR, potVal(target.id, 'dr'));
  } else {
    dmg *= dmgTakenMul();
  }
  if (B.guardT > 0) dmg *= (1 - (B.guardRed || 0.4));
  var hpBefore = target.hp;
  target.hp = Math.max(0, target.hp - dmg);
  /* 📊 전위 탱커가 실제로 잃은 체력(과잉 피해 제외)을 탱킹 수치로 누적 */
  var actualTaken = hpBefore - target.hp;
  if (actualTaken > 0) meterAddTaken(target.role, actualTaken);
  fxDamage(dmg, 'party', {unit: target});
  /* 빛의 대현자 솔렘 — 아군 치명 위기(HP 20% 이하) 시 1회 불사 보호막 */
  var saved = (typeof solCrisisCheck === 'function') ? solCrisisCheck(target) : false;
  if (target.hp <= 0 && !saved){
    target.alive = false;
    flashUnit(target.role, 'hit');
    toast(target.role === 'tank' ? '탱커가 쓰러졌습니다!' : (target.role === 'dealer' ? '딜러가 쓰러졌습니다!' : '힐러가 쓰러졌습니다!'));
    /* v1.0.15d — 아군 쓰러짐 전용 SFX (Pixabay Character Fall Impact 원본 · SFX_THROTTLE allyDown 0.25초로 연타 방지) */
    if (typeof sfxPlay === 'function') sfxPlay('allyDown');
  } else {
    flashUnit(target.role, 'hit');
  }
  /* 광휘의 탈린 — 피격 시 빛의 날개 심판 반격 */
  if (B.hp > 0 && typeof talinJudgment === 'function') talinJudgment('hit');
  /* v1.1.0 — 잠재 [피격 반격%]: 피격 시 탱커가 공격력 대비 잠재 수치%로 반격 */
  if (B.hp > 0 && typeof potCounterStrike === 'function') potCounterStrike(target);
  /* 성기사 오르텐 — 성광 방벽 반사 피해 */
  if (B.hp > 0 && B.reflectT > 0 && (B.reflectPct || 0) > 0){
    var rd = dmg * B.reflectPct;
    B.reflectCount = (B.reflectCount || 0) + 1;
    hitEnemy(rd, {reflect: true, color: '#ffe08e', by: 'tank'});
    if (typeof fxReflectBurst === 'function') fxReflectBurst();
  }
  checkWipe();
}

/* 첫 회차(환생 전) 보스 실패·일반 전멸 시 — 원정 던전이 돌아갈 수 있으면 공략 팁 토스트 */
var EARLY_BOSS_TIP = '보스 돌파 실패! 💡 [원정 → 던전]에서 골드·보석을 모아 보십시오';
var EARLY_WIPE_TIP = '전멸! 💡 [원정 → 던전]에서 골드·보석을 모아 보십시오';
function earlyDungeonTip(){
  if (!S) return false;
  if ((S.rebirths || 0) !== 0) return false;
  var gold = (typeof dungeonReady === 'function') && dungeonReady();
  var gem = (typeof gemMineReady === 'function') && gemMineReady();
  return !!(gold || gem);
}
/* 전멸·보스 실패 안내 토스트 — 우선순위:
   1) canRebirth()(Stage 30 도달) 이후 → 스테이지 번호 제한 없이 '원정에서 윤회해 영구 성장(훈장) 챙기기' 안내
      (30초 쿨다운 중이면 기본 토스트로 돌아간다)
   2) 아직 0윤회 초반(canRebirth 거짓) + 던전 준비 → 기존 초반 던전([원정 → 던전]) 공략 팁
   3) 그 밖 → 기본 토스트 (호출부에서 처리) */
function wipeFailTipToast(boss){
  if (typeof canRebirth === 'function' && canRebirth()){
    var guide = takeRebirthGuideTip();
    if (guide){ toast((boss ? '보스 돌파 실패! 💡 ' : '전멸! 💡 ') + guide); return true; }
    return false;
  }
  if (earlyDungeonTip()){ toast(boss ? EARLY_BOSS_TIP : EARLY_WIPE_TIP); return true; }
  return false;
}

function checkWipe(){
  if (anyAlive()) return false;
  if (B.dungeon){
    /* 던전에서 전멸하면 그때까지의 누적 피해만큼 보상하고 복귀 */
    /* v1.0.15e — 파티 전멸 효과음(defeat · Pixabay Colossal Bell Stinger 원본 · SFX_THROTTLE 1.5초로 딱 1회) */
    if (typeof sfxPlay === 'function') sfxPlay('defeat');
    finishDungeon(false, true);
    return true;
  }
  if (B.wipeT > 0) return true;
  B.wipeT = 3.0;
  /* v1.0.15e — 파티 전멸 효과음(defeat · 긴 종 울림 9.7초 · allyDown 과 함께 울려도 됨 · 전멸 시 딱 1회) */
  if (typeof sfxPlay === 'function') sfxPlay('defeat');
  if (!wipeFailTipToast(B.boss)) toast(B.boss ? '전멸 · 보스 도전 실패' : '전멸 · 재정비 중');
  return true;
}

/* 보스·중간보스 스테이지 바로 앞의 일반 스테이지(보스가 아니면 그대로) */
function retreatStage(stageAt){
  var s = Math.max(1, stageAt - 1);
  if (isBossStage(s)) s = Math.max(1, s - 1);
  return s;
}

/* ═══════════ v1.0.15g — 자동 안전 파밍 하이브리드(C안) ═══════════
   전멸·보스 실패로 더 못 밀 때 죽기만 하고 골드 0이 되는 현상을 막기 위해,
   자동으로 "안전하게 잡히는 가장 높은 일반 층"으로 이동해 안정 파밍한다.
   · farmMode 'auto'  = 자동 안전 파밍 (기본값) — 실패 지점보다 최대 FARM_SAFE_DROP(15)층 아래까지만 내려가는 하한
   · farmMode 'fixed' = 이전 층 고정 파밍 (v1.0.11 방식 그대로: 보스 실패만 바로 앞 일반 층 1회 후퇴 · 일반은 제자리)
   · 최고 층 도전 = farmChallengeGo() — 보스 재도전 또는 다음 층 도전으로 즉시 복귀 (전환 UI 는 상단 STAGE 배지) */
var FARM_SAFE_DROP = 15;      /* 안전 파밍 하한 — 실패 지점에서 최대 15층 아래까지만 내려간다 */
function farmModeIsAuto(){ return !S || S.farmMode !== 'fixed'; }
/* 해당 일반 층이 "안전하게 잡히는" 층인지 추정 (파티 DPS · 탱커 체력 기준) */
function farmStageSafe(s){
  if (s <= 1) return true;
  try {
    var es = enemyStats(s);
    var dps = Math.max(1, partyDps());
    var killT = es.hp / dps;                               /* 예상 처치 시간(초) */
    if (killT > 6) return false;
    var hit = es.atk * dmgTakenMul();                      /* 일반 몹 1타 피해(광폭화 없음) */
    var tankId = (S.heroes && S.heroes.party) ? S.heroes.party.tank : null;
    var tankHp = (tankId && typeof unitMaxHp === 'function') ? unitMaxHp(tankId) : Math.max(1, partyHpSum());
    if (hit > tankHp * 0.22) return false;
    return true;
  } catch (e) { return true; }
}
/* 실패 지점(fromStage) 이하에서 안전하게 잡히는 가장 높은 일반 층 — 하한 FARM_SAFE_DROP 층 */
function safeFarmStage(fromStage){
  var hi = Math.max(1, Math.floor(fromStage || 1));
  while (hi > 1 && isBossStage(hi)) hi--;
  var floor = Math.max(1, hi - FARM_SAFE_DROP);
  for (var s = hi; s >= floor; s--){
    if (isBossStage(s)) continue;
    if (farmStageSafe(s)) return s;
  }
  while (floor > 1 && isBossStage(floor)) floor--;
  return floor;
}
/* 최고 층 도전 대상 — 실패한 보스가 있으면 그 보스, 없으면 최고 기록 + 1 */
function farmChallengeTarget(){
  if (S.bossFail > 0) return S.bossFail;
  return Math.max(1, (S.maxStage || 1) + 1);
}
/* 하이브리드 전환 — 안전 파밍(fixed=false) / 이전 층 고정(fixed=true) 으로 이동 */
function farmGoMode(mode){
  if (B.dungeon) return {ok:false, msg:'던전 전투 중입니다'};
  S.farmMode = (mode === 'fixed') ? 'fixed' : 'auto';
  /* v1.0.15k — S.bossFail===0 이고 이미 파밍 중(S.hold)이면 현재 층을 그대로 기준으로 써서
     [이전 층 고정 파밍] ↔ [안전 파밍] 토글 때마다 retreatStage(S.stage) 로 1층씩 내려가던 버그 수정 */
  var ret = S.bossFail > 0 ? retreatStage(S.bossFail) : (S.hold ? (S.stage || 1) : retreatStage(S.stage || 1));
  var t = (S.farmMode === 'fixed') ? ret : safeFarmStage(ret);
  S.hold = true;
  S.stage = t;
  B.wipeT = 0;
  buildUnits(true);
  startStage(t);
  saveGame('farmmode');
  markPanelDirty();
  toast((S.farmMode === 'fixed' ? '📍 이전 층 고정 파밍 · Stage ' : '🛡 안전 파밍 · Stage ') + t);
  return {ok:true, stage:t, mode:S.farmMode};
}
/* 최고 층 도전 — 실패한 보스/다음 층으로 즉시 복귀해 자동 진행 재개 */
function farmChallengeGo(){
  if (B.dungeon) return {ok:false, msg:'던전 전투 중입니다'};
  var target = farmChallengeTarget();
  S.bossFail = 0;
  S.hold = false;
  B.wipeT = 0;
  S.stage = target;
  if ((typeof FXC !== 'undefined' && FXC.lowPower) || (typeof fxcLowPower === 'function' && fxcLowPower())){
    if (typeof fxcStop === 'function') fxcStop();
    if (typeof sfxFlush === 'function') sfxFlush();
  }
  buildUnits(true);
  startStage(target);
  saveGame('farmchallenge');
  markPanelDirty();
  toast('⚔ 최고 층 도전 · Stage ' + target + (isMidBoss(target) ? ' 중간보스전 시작!' : (isChapterBoss(target) ? ' 챕터 보스전 시작!' : ' 도전!')));
  return {ok:true, stage:target};
}

function reviveAfterWipe(){
  var wasBoss = B.boss, stageAt = B.stage;
  B.wipeT = 0;
  /* v1.0.11 — 전멸 스테이지 추락 방지:
     · 보스(중간보스·챕터 보스) 실패 → 바로 앞 일반 스테이지로 후퇴(자동 파밍 · S.bossFail 유지)
     · 일반 스테이지 전멸 → 스테이지를 내리지 않고 제자리 부활
     v1.0.15g — 기본(farmMode 'auto')은 자동 안전 파밍: 안전하게 잡히는 가장 높은 층으로 이동(하한 15층). */
  var prev = S.stage;
  if (wasBoss){
    S.bossFail = stageAt;
    S.stage = farmModeIsAuto() ? safeFarmStage(retreatStage(stageAt)) : retreatStage(stageAt);
  } else {
    S.stage = farmModeIsAuto() ? safeFarmStage(retreatStage(stageAt)) : stageAt;
  }
  S.hold = true;
  buildUnits(true);
  startStage(S.stage);
  saveGame('wipe');
  markPanelDirty();
  if (S.stage === prev){
    toast(wasBoss ? ('Stage ' + S.stage + ' 자동 파밍으로 후퇴') : ('Stage ' + S.stage + ' 재정비 · 제자리 부활'));
  } else {
    toast('🛡 Stage ' + S.stage + (wasBoss ? ' 안전 파밍으로 이동' : ' 안전 파밍 · 재정비'));
  }
}

function failBoss(reason){
  if (B.wipeT > 0) return;
  var bossStage = B.stage;
  S.bossFail = bossStage;
  S.stage = farmModeIsAuto() ? safeFarmStage(retreatStage(bossStage)) : retreatStage(bossStage);   /* v1.0.15g — 자동 안전 파밍(하한 15층) */
  S.hold = true;
  B.wipeT = 0;
  buildUnits(true);
  startStage(S.stage);
  saveGame('bossfail');
  markPanelDirty();
  if (!wipeFailTipToast(true)) toast('보스 도전 실패 · ' + (reason || '시간 초과') + ' (Stage ' + S.stage + ' 자동 파밍)');
}

/* ---- 던전 미니 전투 종료 · 보상 ---- */
function finishDungeon(killed, wiped){
  var D = B.dungeon;
  if (!D) return null;
  var ratio = killed ? 1 : clamp((B.maxHp - B.hp) / Math.max(1, B.maxHp), 0, 1);
  if (!killed && ratio < 0.05 && wiped) ratio = clamp(ratio, 0, 1);
  var full = D.full;
  var gold = killed ? full.gold : Math.ceil(full.gold * ratio);
  var gemsBase = killed ? full.gems : (ratio <= 0 ? 0 : Math.ceil(full.gems * ratio));
  var gems = Math.ceil((killed ? full.gems : full.gems * ratio) * gemMul());
  if (!killed && ratio <= 0){ gold = 0; gems = 0; gemsBase = 0; }
  /* v1.1.0c — 지급 산식 기준으로 표시한다. DEV 초대형 지갑에서 delta가 0이어도 산출 보상은 보존. */
  var gemsBefore = S.gems;
  S.gold += gold; S.totalGold += gold;
  S.gems += gems;
  var gemsWalletDelta = S.gems - gemsBefore;
  var gemsGained = gems;
  var gemsExtra = gems - gemsBase;
  if (gemsExtra < 0) gemsExtra = 0;
  /* Tier 돌파 — 제한시간 내 처치 시 다음 Tier 해금 (Tier 2+ 는 환생 1회 필요)
     v1.0.15b — 선택 Tier(dgSelTier)로 입장: 선택 Tier가 최고 해금 Tier(dgTier)일 때 처치하면 max+1 해금 + 선택 Tier도 함께 올림.
     낮은 Tier 를 골라 돌 때는 이미 해금된 상위 Tier 를 다시 해금하지 않는다. */
  var tier = D.tier || 1;
  var nextTier = null, tierLocked = false;
  if (killed){
    var nx = tier + 1;
    if (dungeonTierLocked(nx)) tierLocked = true;
    else if (tier >= dungeonTier(D.kind)){
      S.dgTier[D.kind] = nx;
      if (!S.dgSelTier) S.dgSelTier = {gem: dungeonTier('gem'), gold: dungeonTier('gold')};
      S.dgSelTier[D.kind] = nx;         /* 선택 Tier도 함께 상승 — 기존 자동 상승 흐름 유지 */
      nextTier = nx;
    }
  }
  var res = {
    kind: D.kind, name: DUNGEONS[D.kind].name, target: DUNGEONS[D.kind].target,
    tier: tier, nextTier: nextTier, tierLocked: tierLocked,
    killed: !!killed, wiped: !!wiped, ratio: ratio,
    gold: gold, gems: gems, fullGold: full.gold, fullGems: full.gems,
    gemsBase: gemsBase, gemsExtra: gemsExtra, gemsGained: gemsGained, gemsWalletDelta: gemsWalletDelta,
    gemMulPct: Math.round((gemMul() - 1) * 1000) / 10,
    timeUsed: Math.max(0, D.maxT - Math.max(0, B.bossTimer))
  };
  B.dungeon = null;
  B.wipeT = 0; B.spawnT = 0;
  clearEnemyDebuffs();
  buildUnits(true);
  startStage(S.stage);
  saveGame('dungeon');
  markPanelDirty();
  B.lastDungeon = res;
  fxRain(D.kind, killed);
  if (killed && typeof sfxPlay === 'function') sfxPlay('stageClear');
  if (typeof showDungeonResult === 'function') showDungeonResult(res);
  return res;
}

/* ---- 지속 피해 ---- */
function tickDots(dt, inDungeon){
  if (!B.dots || !B.dots.length) return;
  var arr = B.dots.slice();
  for (var i = 0; i < arr.length; i++){
    var d = arr[i];
    if (d.t <= 0) continue;
    d.t -= dt;
    d.acc = (d.acc || 0) + dt;
    if (d.acc >= 0.4){
      d.acc -= 0.4;
      if (B.hp > 0) hitEnemy(d.dps * 0.4, {dot: true, silent: true, color: d.color, by: d.by});
      if (inDungeon && !B.dungeon) return;
      if (B.hp <= 0) return;
    }
  }
  if (B.dots){
    for (var j = B.dots.length - 1; j >= 0; j--){
      if (B.dots[j].t <= 0) B.dots.splice(j, 1);
    }
  }
}

/* ---- 타이머 ---- */
function tickBattleTimers(dt){
  if (B.tapCd > 0) B.tapCd = Math.max(0, B.tapCd - dt);
  if (B.guardT > 0){
    B.guardT = Math.max(0, B.guardT - dt);
    if (B.guardT <= 0) B.guardRed = 0;
  }
  if (B.buffAtkT > 0){
    B.buffAtkT = Math.max(0, B.buffAtkT - dt);
    if (B.buffAtkT <= 0) B.buffAtkPct = 0;
  }
  if (B.buffAsT > 0){
    B.buffAsT = Math.max(0, B.buffAsT - dt);
    if (B.buffAsT <= 0) B.buffAsPct = 0;
  }
  if (B.buffCritT > 0){
    B.buffCritT = Math.max(0, B.buffCritT - dt);
    if (B.buffCritT <= 0) B.buffCritPct = 0;
  }
  if (B.stunT > 0) B.stunT = Math.max(0, B.stunT - dt);
  if (B.slowT > 0){
    B.slowT = Math.max(0, B.slowT - dt);
    if (B.slowT <= 0) B.slowPct = 0;
  }
  if (B.reflectT > 0){
    B.reflectT = Math.max(0, B.reflectT - dt);
    if (B.reflectT <= 0) B.reflectPct = 0;
  }
  if (B.solCrisisCd > 0) B.solCrisisCd = Math.max(0, B.solCrisisCd - dt);
  if (B.talinIcT > 0) B.talinIcT = Math.max(0, B.talinIcT - dt);
  for (var k in B.cd){ if (B.cd[k] > 0) B.cd[k] = Math.max(0, B.cd[k] - dt); }
}

/* ---- 메인 스텝 ---- */
function stepBattle(dt){
  if (!S) return;
  tickBattleTimers(dt);
  /* ⚡ v1.0.17 메아리 2× — 일반층(보스·중간보스·던전 아님) · 토글 ON · 직전 최고층 80% 미만일 때만
     이동·공격 타이머(u.at · B.at)와 층 전환 대기(spawnT)만 2배속. 스킬 쿨다운·보스 타이머·DPS 미터 등은 실제 dt 그대로. */
  var __echoSpd = (typeof echoSpeedOn === 'function' && echoSpeedOn()) ? ECHO_SPEED_MUL : 1;
  var dtB = dt * __echoSpd;

  if (B.wipeT > 0){
    B.wipeT -= dt;
    if (B.wipeT <= 0) reviveAfterWipe();
    return;
  }
  var inDungeon = !!B.dungeon;
  if (inDungeon){
    /* 던전 전투 중에는 일반 스테이지가 일시정지되고 제한시간만 흐른다 */
    B.bossTimer -= dt;
    /* ⚡ v1.0.7 던전 자동 지휘 강타 — 0.1초 tick 누적기로 정확히 평균 4.5타/초(13초 58타) */
    if (B.dungeon && B.hp > 0){
      B.autoTapT = (B.autoTapT || 0) + dt;
      while (B.autoTapT >= DUNGEON_AUTO_TAP_CD && B.dungeon && B.hp > 0){
        B.autoTapT -= DUNGEON_AUTO_TAP_CD;
        tapStrike({auto: true});
      }
    }
    if (!B.dungeon) return;                        /* 자동 강타로 처치 완료 → 이번 tick 의 나머지 전투 처리 중단 */
    if (B.bossTimer <= 0){ finishDungeon(false); return; }
  } else {
    if (B.spawnT > 0){
      B.spawnT -= dtB;
      if (B.spawnT <= 0){ B.spawnT = 0; startStage(S.stage); }
      return;
    }
    if (B.boss && B.hp > 0){
      B.bossTimer -= dt;
      if (B.bossTimer <= 0){ failBoss('시간 초과'); return; }
      checkBossEnrage();
    }
  }
  if (B.hp <= 0) return;
  /* 📊 역할별 기여도 경과 전투 초 — 스테이지/던전 시작마다 resetMeter() 로 0 리셋
     실시간 8초 창(DPS_PIP_WINDOW)보다 오래된 기록은 여기서 정리한다 */
  if (B.meter){ B.meter.sec += dt; meterLivePrune(); }

  tickDots(dt, inDungeon);
  if (inDungeon && !B.dungeon) return;
  if (B.hp <= 0) return;

  for (var i = 0; i < B.units.length; i++){
    var u = B.units[i];
    if (!u.alive) continue;
    var hero = HERO_BY_ID[u.id];
    var sk = hero && hero.skill;
    if (sk){
      if (u.skAt > 0) u.skAt -= dt;
      if (u.skAt <= 0){
        u.skAt = (typeof skillCdOf === 'function') ? skillCdOf(u.id, sk) : sk.cd;
        if (typeof heroSkillCast === 'function') heroSkillCast(u);
        if (inDungeon && !B.dungeon) return;
        if (B.hp <= 0) break;
      }
    }
    if (!u.alive) continue;
    var asMul = (u.id === 'd5' && typeof kainBerserk === 'function') ? kainBerserk(u).asMul : 1;
    u.at -= dtB * (B.buffAsT > 0 ? (1 + B.buffAsPct) : 1) * asMul;
    if (u.at <= 0){
      u.at = Math.max(0.25, u.interval);
      if (u.role === 'healer') healerAction(u); else unitAttack(u);
      if (inDungeon && !B.dungeon) return;
      if (B.hp <= 0) break;
    }
  }
  if (B.hp <= 0) return;
  if (inDungeon && !B.dungeon) return;

  if (B.stunT > 0){
    /* 기절: 적 행동 봉쇄 */
  } else {
    B.at -= dtB * (B.slowT > 0 ? (1 - B.slowPct) : 1);
    if (B.at <= 0){
      B.at = B.interval;
      enemyAttack();
      if (B.wipeT > 0) return;
      if (inDungeon && !B.dungeon) return;
    }
  }
  if (S.autoSkill) autoCast();
}

function autoCast(){
  if (!S || !S.autoSkill) return;
  if (B.wipeT > 0 || B.spawnT > 0 || B.hp <= 0) return;
  var dead = false, lowRatios = 0;
  for (var i = 0; i < B.units.length; i++){
    var u = B.units[i];
    if (!u.alive){ dead = true; continue; }
    if (u.hp / u.maxHp < 0.55) lowRatios++;
  }
  if (B.cd.heal <= 0 && (dead || lowRatios >= 2)) castUlt('heal', true);
  if (B.cd.meteor <= 0 && B.hp > 0) castUlt('meteor', true);
  if (B.cd.shield <= 0 && B.hp > 0) castUlt('shield', true);
}

/* ---- 지휘 강타 (탭) ----
   v1.0.7: 던전에서는 자동 지휘 강타({auto:true})만 나가고 수동 탭은 무시한다(수동 강타 OFF).
   자동 강타는 2타마다 1번만 소리(noSfx 스로틀) · 화면 흔들림 생략 · 경량 FX. */
function tapStrike(opts){
  var auto = !!(opts && opts.auto);
  if (!S) return {ok:false};
  if (B.wipeT > 0) return {ok:false, msg:'재정비 중'};
  if (B.spawnT > 0 || B.hp <= 0) return {ok:false};
  if (!auto && B.dungeon) return {ok:false, msg:'던전은 자동 지휘 강타로 나갑니다'};   /* 던전 수동 강타 OFF */
  if (!auto){
    if (B.tapCd > 0) return {ok:false, cd:true};
    B.tapCd = 0.16;
  }
  var tank = B.units[0] ? B.units[0].atk : 1;
  var dl = B.units[1] ? B.units[1].atk : 1;
  var hl = B.units[2] ? B.units[2].atk : 1;
  var base = dl * 1.15 + tank * 0.5 + hl * 0.35;
  var crit = Math.random() < clamp(battleCrit() + 0.05, 0, 0.95);
  var dmg = base * activeAtkMul() * TAP_MUL * randBetween(0.95, 1.05) * (crit ? critDmg() : 1);
  if (isBossLike()) dmg *= bossDmgMul();
  B.autoTapSeq = ((B.autoTapSeq || 0) + 1) % 2;          /* 자동 강타는 2타마다 1번만 소리 */
  var sfx = !auto || B.autoTapSeq === 1;
  hitEnemy(dmg, {crit: crit, tap: true, noSfx: !sfx});
  if (typeof fxcTapStrike === 'function') fxcTapStrike(crit, auto);
  if (!auto) shakeArena();                               /* 자동은 화면 흔들림 생략(초당 4.5회 리플로우 방지) */
  return {ok:true, dmg: dmg, crit: crit, auto: auto};
}

/* ---- 궁극기 ---- */
function castUlt(id, auto){
  var u = ULT_BY_ID[id];
  if (!u) return {ok:false, msg:'없는 스킬입니다'};
  if (B.cd[id] > 0) return {ok:false, msg:'쿨타임 ' + B.cd[id].toFixed(1) + '초'};
  if (B.wipeT > 0) return {ok:false, msg:'재정비 중에는 사용할 수 없습니다'};
  if (B.spawnT > 0 || B.hp <= 0) return {ok:false, msg:'적이 없습니다'};
  if (!anyAlive()) return {ok:false, msg:'아군이 전멸했습니다'};
  var lv = S.ults[id] || 1;
  var atkSum = partyAtkSum();
  B.cd[id] = u.cd * ultCdMul();
  if (id === 'shield' || id === 'meteor'){
    var dmg = atkSum * (u.dmg + u.dmgPer * (lv - 1));
    if (id === 'shield') applyGuard(5, 0.40);
    hitEnemy(dmg, {ult: id, crit: false});
    /* ⚔ Canvas 2D 궁극기 — S.ultFx !== false 일 때만 암전 비네트·초대형 마법진·화면 흔들림 */
    var ultOn = (typeof fxcUltEnabled === 'function') ? fxcUltEnabled() : fxEnabled();
    if (id === 'meteor'){
      if (typeof fxcUltFx === 'function') fxcUltFx('meteor');
      fxUltMeteor();
      if (ultOn) shakeArena('soft');
    } else {
      if (typeof fxcUltFx === 'function') fxcUltFx('shield');
      fxUltShield();
      if (ultOn) shakeArena('hard');
    }
  } else {
    var pct = u.healPct + (u.healPer || 0) * (lv - 1);
    var revived = false;
    for (var i = 0; i < B.units.length; i++){
      var t = B.units[i];
      if (t.alive){
        var before = t.hp;
        t.hp = Math.min(t.maxHp, t.hp + t.maxHp * pct);
        if (t.hp - before >= 1) fxDamage(t.hp - before, 'heal', {unit: t});
      } else if (!revived){
        t.alive = true;
        t.hp = Math.max(1, t.maxHp * pct * 0.85);
        revived = true;
        fxDamage(t.hp, 'heal', {unit: t});
        flashUnit(t.role, 'healed');
      }
    }
    if (typeof fxcUltFx === 'function') fxcUltFx('heal');
    fxUltHeal();
  }
  if (typeof sfxPlay === 'function') sfxPlay(id === 'heal' ? 'ultHeal' : (id === 'shield' ? 'ultShield' : 'ult'));
  if (!auto) toast(u.name + ' 발동!');
  return {ok:true};
}

/* ---- 보스 · 진행 ---- */
/* 🔄 아레나 원클릭 윤회 버튼 노출 조건 — Stage 30+(canRebirth) 이고,
   현재 회차에서 전멸(B.wipeT>0 · S.hold)이나 보스 트라이 실패(S.bossFail>0 · S.hold)로 막혔을 때만 표시 */
function arenaRebirthReady(){
  if (!S || typeof canRebirth !== 'function' || !canRebirth()) return false;
  if (B.dungeon) return false;
  return !!(B.wipeT > 0 || S.bossFail > 0 || S.hold);
}
function bossButtonState(){
  if (B.dungeon) return {mode:'dungeon', label:'던전 전투 중…'};
  /* 🚪 보스 교전 중 — 막혀 있던 '교전 중…' 배지 대신 누를 수 있는 '보스 포기' 버튼 */
  if (B.boss && B.hp > 0 && B.wipeT <= 0) return {mode:'fighting', label:'보스 포기'};
  if (S.bossFail > 0) return {mode:'retry', label:'보스 재도전'};
  if (S.hold){
    var next = S.stage + 1;
    return {mode:'advance', label: next % 5 === 0 ? '보스 도전' : '다음 스테이지'};
  }
  return {mode:'hidden', label:'보스 도전'};
}

function challengeBoss(){
  if (B.dungeon) return {ok:false, msg:'던전 전투 중입니다'};
  var target = 0;
  if (S.bossFail > 0) target = S.bossFail;
  else if ((S.stage + 1) % 5 === 0) target = S.stage + 1;
  if (!target) return {ok:false, msg:'지금은 도전할 보스가 없습니다'};
  S.bossFail = 0;
  S.stage = target;
  S.hold = false;
  B.wipeT = 0;
  /* 🍎 v1.0.7 iOS·모바일 — 보스전 전환 순간 기존 캔버스 파티클·효과음 꼬리를 비워 가산 합성·오디오 그래프 정리 (PC 연출은 유지) */
  if ((typeof FXC !== 'undefined' && FXC.lowPower) || (typeof fxcLowPower === 'function' && fxcLowPower())){
    if (typeof fxcStop === 'function') fxcStop();
    if (typeof sfxFlush === 'function') sfxFlush();
  }
  buildUnits(true);
  startStage(target);
  saveGame('challenge');
  markPanelDirty();
  toast('Stage ' + target + (isMidBoss(target) ? ' 중간보스전 시작!' : (isChapterBoss(target) ? ' 챕터 보스전 시작!' : ' 보스전 시작!')));
  return {ok:true, stage:target};
}

function advanceHold(){
  if (B.dungeon) return {ok:false, msg:'던전 전투 중입니다'};
  if (B.wipeT > 0) return {ok:false, msg:'재정비 중입니다'};
  var next = S.stage + 1;
  S.hold = false;
  S.stage = next;
  buildUnits(true);
  startStage(next);
  saveGame('advance');
  markPanelDirty();
  return {ok:true, stage:next};
}

/* 🚪 보스전 포기 — 교전 중인 보스를 버리고 직전 일반 사냥(루프) 상태로 안전하게 복귀한다.
   실패(failBoss)와 같은 복귀 경로를 쓰되 실패 토스트 대신 포기 안내를 띄우고 보스 재도전 대상은 남긴다. */
function abandonBoss(){
  if (!S) return {ok:false};
  if (B.dungeon) return {ok:false, msg:'던전 전투 중입니다'};
  if (!(B.boss && B.hp > 0 && B.wipeT <= 0)) return {ok:false, msg:'보스 교전 중이 아닙니다'};
  var bossStage = B.stage;
  S.bossFail = bossStage;              /* 보스 재도전 버튼 대상 유지 */
  S.stage = farmModeIsAuto() ? safeFarmStage(retreatStage(bossStage)) : retreatStage(bossStage);   /* v1.0.15g — 기본은 안전 파밍으로 후퇴 */
  S.hold = true;                       /* 자동 진행을 멈추고 그 스테이지 일반 사냥 루프 */
  B.wipeT = 0;
  clearBossEnrage();
  clearEnemyDebuffs();
  buildUnits(true);
  startStage(S.stage);
  saveGame('bossabandon');
  markPanelDirty();
  if (typeof updateHud === 'function') updateHud();
  if (typeof sfxPlay === 'function') sfxPlay('deny');
  toast('보스전 포기 — 일반 사냥으로 복귀');
  return {ok:true, stage:S.stage, bossStage:bossStage};
}

function bossTapAction(){
  var st = bossButtonState();
  if (st.mode === 'retry') return challengeBoss();
  if (st.mode === 'advance') return advanceHold();
  if (st.mode === 'fighting') return abandonBoss();
  if (st.mode === 'dungeon') return {ok:false, msg:'던전 전투 중입니다'};
  return {ok:false, msg:'자동 진행 중입니다'};
}
