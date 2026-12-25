/* ===== 35-skills : 25명 용병 고유 스킬 · 등급별 메커니즘 · 전투 적용 =====
   각 용병은 고유 스킬(이름·쿨타임·효과)을 가지며 전투 중 쿨타임마다 자동 발동한다.
   · 상태 연계 — 적의 화상(burn)에 비전/화염 스킬 적중 → 원소 폭발(🔥 폭발!)
                적의 빙결(chill)에 물리/철벽/암흑 스킬 적중 → 쇄빙 강타(❄️ 쇄빙!)
   · 등급 메커니즘 — 일반·희귀(g0·g1): 심플한 단타 / 영웅(g2): 상태이상 동반 + 2겹 이펙트
                    전설(g3): 콤보 이펙트 + 다단히트 + 치명타 시 쿨타임 단축
                    신화(g4): 전용 기믹(오르텐·탈린·카인·녹스·솔렘) + 최상위 이펙트 */

var HERO_SKILLS = {
  /* ---- 탱커 ---- */
  t1: {name:'철벽 방패',     cd:10, type:'guard',      mul:0.8, dur:3.0, red:0.30, desc:'방패로 충격을 주고 3초간 받는 피해 30% 감소'},
  t2: {name:'수호의 맹세',   cd:9,  type:'aegis',      pct:0.08, dur:3.5, red:0.20, desc:'아군 전체 체력 8% 회복, 3.5초간 받는 피해 20% 감소'},
  t3: {name:'도발의 함성',   cd:9,  type:'guard',      mul:1.3, dur:4.5, red:0.40, desc:'함성으로 피해를 주고 4.5초간 받는 피해 40% 감소'},
  t4: {name:'암흑 장벽',     cd:10, type:'shield_self',mul:1.0, dur:4.0, red:0.35, color:'#b48cff', desc:'어둠의 방벽으로 피해를 주고 4초간 받는 피해 35% 감소'},
  t5: {name:'성광의 방패',   cd:9,  type:'holy_guard', mul:1.5, pct:0.10, dur:4.0, red:0.25, color:'#ffe08e', desc:'성광으로 피해를 주고 아군 10% 회복, 4초간 받는 피해 25% 감소',
       gimmick:'신화 · 성광 방벽 — 파티 전체에 성광 방벽을 두르고, 방벽이 버티는 4초 동안 받는 피해의 60%를 적에게 반사'},
  t6: {name:'화염 충격',     cd:8,  type:'storm',      mul:1.5, dur:3.0, dot:0.35, desc:'화염 충격으로 피해, 3초간 화상 피해'},
  t7: {name:'수정 반사',     cd:9,  type:'guard',      mul:1.4, dur:3.0, red:0.25, color:'#8de0ff', desc:'수정 파편을 튕겨 피해를 주고 3초간 받는 피해 25% 감소'},
  t8: {name:'광휘 폭발',     cd:9,  type:'nova',       mul:2.1, pct:0.12, color:'#ffe08e', desc:'광휘가 폭발해 큰 피해, 아군 전체 12% 회복',
       gimmick:'신화 · 빛의 날개 — 피격 또는 공격 시 빛의 날개가 적을 심판해 반격하고 적을 기절시킴'},

  /* ---- 딜러 ---- */
  d1: {name:'불화살 연사',   cd:7,  type:'multi',      hits:2, mul:1.0, desc:'불화살 2연발을 꽂아 넣는다'},
  d2: {name:'그림자 급습',   cd:8,  type:'crit_strike',mul:2.3, color:'#b48cff', desc:'그림자에서 급습해 반드시 치명타'},
  d3: {name:'연쇄 번개',     cd:8,  type:'chain',      hits:4, mul:0.8, color:'#ffe66d', desc:'번개가 4번 연쇄 낙하'},
  d4: {name:'화염 폭풍',     cd:9,  type:'storm',      mul:2.0, dur:4.0, dot:0.45, desc:'화염 폭풍으로 피해, 4초간 화상 피해'},
  d5: {name:'흡혈 베기',     cd:7,  type:'drain',      mul:2.6, amt:0.35, color:'#ff5b6e', desc:'큰 피해를 입히고 피해량의 35%를 회복',
       gimmick:'신화 · 혈검 광폭화 — 잃은 HP 비율에 비례해 공격력·공격속도가 급상승하고, 붉은 혈검 폭풍이 3연타를 퍼붓는다'},
  d6: {name:'성화 관통',     cd:8,  type:'pierce',     mul:2.4, amt:0.35, color:'#ffe08e', desc:'보스·정예·던전 타겟에게 +35% 추가 피해'},
  d7: {name:'철벽 관통탄',   cd:8,  type:'strike',     mul:2.2, desc:'강궁을 끝까지 당겨 강력한 단일 피해'},
  d8: {name:'비전 창 폭발',  cd:8,  type:'nova',       mul:2.5, color:'#b47cff', desc:'비전 창이 터져 큰 피해'},
  d9: {name:'심연의 손아귀', cd:10, type:'stun',       mul:2.4, dur:1.6, color:'#b48cff', desc:'큰 피해, 1.6초간 적 행동 봉쇄',
       gimmick:'신화 · 공허 저주 — 적중 시 공허 저주 1스택, 4스택째에 적 최대 체력 비례로 심연 대폭발'},

  /* ---- 힐러 ---- */
  h1: {name:'치유의 기도',   cd:9,  type:'heal_low',   mul:2.4, desc:'가장 다친 아군을 크게 회복'},
  h2: {name:'불꽃 축복',     cd:8,  type:'buff_atk',   amt:0.18, dur:5.0, mul:0.9, desc:'5초간 파티 공격력 +18%, 불꽃 피해'},
  h3: {name:'야전 봉합',     cd:8,  type:'heal_all',   pct:0.11, dur:2.5, red:0.20, desc:'아군 전체 11% 회복, 2.5초간 받는 피해 20% 감소'},
  h4: {name:'달빛 세례',     cd:9,  type:'heal_all',   pct:0.15, buffCrit:0.15, dur:4.0, color:'#bfe1ff', desc:'아군 전체 15% 회복, 4초간 치명타 확률 +15%'},
  h5: {name:'대부활의 빛',   cd:12, type:'heal_all',   pct:0.22, revive:true, color:'#ffe08e', desc:'아군 전체 22% 회복, 쓰러진 1명 부활',
       gimmick:'신화 · 불사 보호막 — 아군이 치명 위기(HP 20% 이하)에 몰리면 쿨타임당 1회 긴급 불사 보호막과 천상의 빛기둥을 발동'},
  h6: {name:'약초 연고',     cd:8,  type:'heal_low',   mul:2.7, desc:'가장 다친 아군을 회복'},
  h7: {name:'어둠의 속삭임', cd:8,  type:'buff_as',    amt:0.25, dur:5.0, mul:0.9, color:'#b48cff', desc:'5초간 아군 공격 속도 +25%, 어둠 피해'},
  h8: {name:'서리의 축복',   cd:8,  type:'frost',      mul:1.7, dur:4.0, slow:0.4, pct:0.08, color:'#8de0ff', desc:'서리 피해·4초간 적 둔화, 아군 8% 회복'}
};

HEROES.forEach(function(h){ h.skill = HERO_SKILLS[h.id]; });

/* ---- 성급(★) 연동 고유 스킬 진화 (Lv.1 ~ Lv.4) ----
   별도 재화 없이 영웅의 성급(★)에 따라 고유 스킬이 자동으로 진화한다.
   ★1~2 Lv.1 기본 / ★3~4 Lv.2 (위력 ×1.20 · 쿨타임 -10%)
   ★5~7 Lv.3 (위력 ×1.45 · 쿨타임 -18% · 상태이상 지속/강도 +12%)
   ★8~10 Lv.4 [초월] (위력 ×1.80 · 쿨타임 -25% · 상태이상 +20% · 최상위 배율) */
var SKILL_EVO_TIERS = [
  {lv:1, minStar:1, power:1.00, cd:1.00, status:1.00},
  {lv:2, minStar:3, power:1.20, cd:0.90, status:1.00},
  {lv:3, minStar:5, power:1.45, cd:0.82, status:1.12},
  {lv:4, minStar:8, power:1.80, cd:0.75, status:1.20, transcend:true}
];
function skillEvoTier(star){
  var s = clamp(Math.floor(star || 1), 1, (typeof STAR_MAX === 'number' ? STAR_MAX : 10));
  var t = SKILL_EVO_TIERS[0];
  for (var i = 0; i < SKILL_EVO_TIERS.length; i++){
    if (s >= SKILL_EVO_TIERS[i].minStar) t = SKILL_EVO_TIERS[i];
  }
  return t;
}
function skillEvoForStar(star){ return skillEvoTier(star); }
function skillEvoOfHero(id){
  var star = 1;
  if (typeof S !== 'undefined' && S && S.heroes && S.heroes.owned && S.heroes.owned[id]) star = S.heroes.owned[id].star || 1;
  return skillEvoTier(star);
}
function skillLevelOf(id){ return skillEvoOfHero(id).lv; }
function skillEvoNext(star){
  var s = clamp(Math.floor(star || 1), 1, (typeof STAR_MAX === 'number' ? STAR_MAX : 10));
  for (var i = 0; i < SKILL_EVO_TIERS.length; i++){
    if (s < SKILL_EVO_TIERS[i].minStar) return SKILL_EVO_TIERS[i];
  }
  return null;
}
/* 실제 적용 쿨타임(스킬 레벨 반영 · v1.1.0 잠재 [스킬 쿨감%] 반영 — 최소 30% 보장) */
function skillCdOf(id, sk){
  var base = sk ? sk.cd : (HERO_SKILLS[id] ? HERO_SKILLS[id].cd : 10);
  var cd = base * skillEvoOfHero(id).cd;
  var red = (typeof potVal === 'function') ? potVal(id, 'cdr') : 0;
  if (red > 0) cd *= Math.max(0.3, 1 - red / 100);
  return Math.round(cd * 100) / 100;
}
function skillEvoPowerText(tier){
  if (!tier) return '';
  var t = '위력 ×' + tier.power.toFixed(2) + ' · 쿨타임 -' + Math.round((1 - tier.cd) * 100) + '%';
  if (tier.status > 1) t += ' · 상태이상 +' + Math.round((tier.status - 1) * 100) + '%';
  if (tier.transcend) t += ' [초월]';
  return t;
}
function skillEvoLvName(tier){
  if (!tier) return '';
  return 'Lv.' + tier.lv + (tier.transcend ? ' [초월]' : '');
}

/* ---- 등급별 메커니즘 상수 ---- */
var GRADE_MECH = {
  g2Status:      true,                 /* 영웅(g2): 상태이상 동반 + 2겹 이펙트 */
  g3ComboHits:   2,                    /* 전설(g3): 추가 콤보 2연타 */
  g3ComboMul:    0.36,                 /*           추가 타격 배율 */
  g3CritCdCut:   0.20,                 /*           치명타 시 스킬 쿨타임 20% 단축 */
  g2BurnMul:     0.25, g2BurnDur: 3.0,
  g2ChillDur:    3.0,  g2ChillPct: 0.35,
  g2ShieldDur:   2.5,  g2ShieldRed: 0.15,
  g2StunDur:     0.6
};
var ELEM = {
  burnExplodeMin: 1.5, burnExplodeMax: 1.7,   /* 원소 폭발: 1.5~1.7배 추가딜 */
  shatterMin:     1.4, shatterMax:     1.6,   /* 쇄빙 강타: 1.4~1.6배 추가딜 */
  /* 신화(g4) 전용 기믹 */
  ortentReflectPct: 0.60, ortentReflectDur: 4.0,
  talinMul: 1.2, talinStun: 0.8, talinIc: 3.0,
  kainMaxAtk: 1.0, kainMaxAs: 0.8,
  voidCurseMax: 4, voidExplodeHpPct: 0.12, voidExplodeMul: 8.0,
  solCrisisPct: 0.20, solCrisisCd: 25, solShieldDur: 2.5, solShieldRed: 0.5
};

/* ---- 전투 보조 수치 ---- */
function activeAtkMul(){ return B.buffAtkT > 0 ? (1 + B.buffAtkPct) : 1; }
function battleCrit(){
  var bonus = B.buffCritT > 0 ? B.buffCritPct : 0;
  return clamp(critRate() + bonus, 0, 0.95);
}

function skillColor(sk, h){
  if (sk.color) return sk.color;
  var t = sk.type;
  if (t === 'heal_low' || t === 'heal_all' || t === 'buff_atk') return '#6fe08e';
  if (t === 'frost') return '#8de0ff';
  if (t === 'chain') return '#ffe66d';
  if (t === 'guard' || t === 'aegis' || t === 'shield_self' || t === 'holy_guard') return '#7fb8ff';
  if (t === 'nova') return TAGS[h.tag] ? TAGS[h.tag].color : '#ffd76a';
  if (t === 'storm') return '#ff8a45';
  if (t === 'drain') return '#ff5b6e';
  return (TAGS[h.tag] && TAGS[h.tag].color) || '#ffd76a';
}

/* ---- 상태이상 판정 ---- */
function isBurnDot(d){ return !!(d && d.t > 0 && (d.kind === 'burn' || d.color === '#ff8a45' || d.color === '#ff7a35')); }
function enemyHasBurn(){
  if (!B || !B.dots || !B.dots.length) return false;
  for (var i = 0; i < B.dots.length; i++) if (isBurnDot(B.dots[i])) return true;
  return false;
}
function enemyHasChill(){ return !!(B && B.slowT > 0 && (B.slowPct || 0) > 0); }
/* 스킬 계열 — 비전/화염은 원소(폭발), 물리·철벽·암흑은 쇄빙 */
function skillElemOf(h){
  if (!h) return 'none';
  if (h.tag === 'fire' || h.tag === 'arcane') return 'elem';
  if (h.tag === 'guard' || h.tag === 'shadow') return 'phys';
  return 'holy';
}

/* ---- 스킬 피해 · 회복 ---- */
function skillHit(amount, sk, col, opts){
  opts = opts || {};
  var crit = opts.crit !== undefined ? opts.crit : (Math.random() < battleCrit());
  var hid = (S && S.heroes && S.heroes.party && opts.by) ? S.heroes.party[opts.by] : '';
  var dmg = amount * randBetween(0.95, 1.05);
  if (crit) dmg *= critDmgFor(hid);
  if (opts.bonus) dmg *= (1 + opts.bonus);
  if (isBossLike()) dmg *= bossDmgMul();
  dmg = Math.max(1, dmg);
  hitEnemy(dmg, {crit: crit, skill: true, color: col, by: opts.by});
  return dmg;
}
function lowestAlly(){
  var target = null, worst = 9;
  for (var i = 0; i < B.units.length; i++){
    var t = B.units[i];
    if (!t.alive) continue;
    var r = t.hp / t.maxHp;
    if (r < worst){ worst = r; target = t; }
  }
  return target;
}
function healUnit(t, amount, col, quiet, by){
  if (!t || !t.alive) return 0;
  var before = t.hp;
  t.hp = Math.min(t.maxHp, t.hp + amount);
  var gained = t.hp - before;
  if (gained >= 1){
    if (typeof meterAddHeal === 'function') meterAddHeal(by || 'healer', gained);
    fxDamage(gained, 'heal', {unit: t});
    /* ⚔ Canvas 2D — 시전자 → 회복 대상 치유 빛줄기 */
    if (typeof fxcHealBeam === 'function' && by && by !== t.role) fxcHealBeam(by, t.role, col || '#8ff0b0');
    flashUnit(t.role, 'healed');
  }
  return gained;
}
function healAll(pct, col, by){
  /* v1.1.0 — 잠재 [치유량%]: 비율 회복에도 적용 */
  pct = pct * potHealMulParty();
  for (var i = 0; i < B.units.length; i++){
    var t = B.units[i];
    if (t.alive) healUnit(t, t.maxHp * pct, col, false, by);
  }
}
function reviveOne(pct, by){
  for (var i = 0; i < B.units.length; i++){
    var t = B.units[i];
    if (!t.alive){
      t.alive = true;
      t.hp = Math.max(1, t.maxHp * pct * 0.85);
      if (typeof meterAddHeal === 'function') meterAddHeal(by || 'healer', t.hp);
      fxDamage(t.hp, 'heal', {unit: t});
      flashUnit(t.role, 'healed');
      return t;
    }
  }
  return null;
}

/* ---- 원소 연계 : 원소 폭발(화상 + 비전/화염) · 쇄빙 강타(빙결 + 물리/철벽/암흑) ---- */
function elemExplosion(u, h, sk, atk, col){
  if (!B || B.hp <= 0) return 0;
  var mul = randBetween(ELEM.burnExplodeMin, ELEM.burnExplodeMax);
  var dmg = Math.max(1, atk * (sk.mul || 1) * mul);
  if (isBossLike()) dmg *= bossDmgMul();
  B.elemExplosions = (B.elemExplosions || 0) + 1;
  hitEnemy(dmg, {skill: true, color: '#ff7a35', by: u.role});
  fxElementPopup('🔥 폭발!', '#ffb054', 'explode');
  fxElementBurst('fire');
  return dmg;
}
function shatterStrike(u, h, sk, atk, col){
  if (!B || B.hp <= 0) return 0;
  var mul = randBetween(ELEM.shatterMin, ELEM.shatterMax);
  var dmg = Math.max(1, atk * (sk.mul || 1) * mul);
  if (isBossLike()) dmg *= bossDmgMul();
  B.shatters = (B.shatters || 0) + 1;
  B.slowT = 0; B.slowPct = 0;          /* 빙결을 깨부순다 */
  hitEnemy(dmg, {skill: true, color: '#9fe8ff', by: u.role});
  fxElementPopup('❄️ 쇄빙!', '#b8f0ff', 'shatter');
  fxElementBurst('ice');
  return dmg;
}
function tryElementLink(h, u, sk, atk, col, hadBurn, hadChill, dealt){
  if (!dealt || !B || B.hp <= 0) return 0;
  var elem = skillElemOf(h);
  if (elem === 'elem' && hadBurn) return elemExplosion(u, h, sk, atk, col);
  if (elem === 'phys' && hadChill) return shatterStrike(u, h, sk, atk, col);
  return 0;
}

/* ---- 등급별 메커니즘 ---- */
/* 영웅(g2): 스킬 계열에 맞는 상태이상 동반 */
function applyGradeStatus(h, u, atk){
  if (!h || h.grade !== 2 || !B || B.hp <= 0) return null;
  if (h.tag === 'arcane'){
    var cur = B.slowT > 0 ? (B.slowPct || 0) : 0;
    B.slowT = Math.max(B.slowT, GRADE_MECH.g2ChillDur);
    B.slowPct = Math.max(cur, GRADE_MECH.g2ChillPct);
    return 'chill';
  }
  if (h.tag === 'guard'){
    applyGuard(GRADE_MECH.g2ShieldDur, GRADE_MECH.g2ShieldRed);
    return 'shield';
  }
  if (h.tag === 'fire'){
    addDot(atk * GRADE_MECH.g2BurnMul, GRADE_MECH.g2BurnDur, '#ff8a45', 'burn', u.role);
    return 'burn';
  }
  if (h.tag === 'shadow'){
    B.stunT = Math.max(B.stunT, GRADE_MECH.g2StunDur);
    return 'stun';
  }
  return null;
}
/* 전설(g3): 콤보 추가 타격 + 치명타 시 스킬 쿨타임 단축 */
function gradeLegendCombo(h, sk, u, atk, col){
  if (!h || h.grade !== 3 || !B || B.hp <= 0) return 0;
  var total = 0;
  for (var i = 0; i < GRADE_MECH.g3ComboHits; i++){
    if (B.hp <= 0) break;
    var d = Math.max(1, atk * (sk.mul || 0.8) * GRADE_MECH.g3ComboMul);
    if (isBossLike()) d *= bossDmgMul();
    hitEnemy(d, {skill: true, color: col, by: u.role});
    total += d;
  }
  B.gradeCombos = (B.gradeCombos || 0) + 1;
  /* 치명타 시 스킬 쿨타임 단축 (스킬 진화 반영 쿨타임 기준) */
  if (Math.random() < battleCrit()){
    var effCd = (typeof skillCdOf === 'function') ? skillCdOf(h.id, sk) : sk.cd;
    var left = (u.skAt != null && u.skAt > 0) ? u.skAt : effCd;
    u.skAt = Math.max(0, left - effCd * GRADE_MECH.g3CritCdCut);
    B.cdCuts = (B.cdCuts || 0) + 1;
  }
  return total;
}

/* ---- 신화(g4) 전용 기믹 ---- */
/* d5 암혈검사 카인 — 잃은 HP 비율에 비례해 공격력·공속 급상승(광폭화) */
function kainBerserk(u){
  if (!u || u.id !== 'd5') return {lost: 0, atkMul: 1, asMul: 1};
  var lost = clamp(1 - (u.hp / Math.max(1, u.maxHp)), 0, 1);
  return {lost: lost, atkMul: 1 + lost * ELEM.kainMaxAtk, asMul: 1 + lost * ELEM.kainMaxAs};
}
/* t8 광휘의 탈린 — 피격/공격 시 빛의 날개 심판 반격 + 적 기절 */
function talinJudgment(source){
  if (!B || B.hp <= 0) return 0;
  var u = null;
  for (var i = 0; i < B.units.length; i++){
    if (B.units[i].id === 't8' && B.units[i].alive){ u = B.units[i]; break; }
  }
  if (!u || (B.talinIcT || 0) > 0) return 0;
  B.talinIcT = ELEM.talinIc;
  var dmg = Math.max(1, u.atk * activeAtkMul() * ELEM.talinMul * randBetween(0.95, 1.05));
  if (isBossLike()) dmg *= bossDmgMul();
  B.talinCounters = (B.talinCounters || 0) + 1;
  B.stunT = Math.max(B.stunT, ELEM.talinStun);
  hitEnemy(dmg, {skill: true, color: '#ffe08e', by: u.role});
  fxLightWing(source);
  return dmg;
}
/* h5 빛의 대현자 솔렘 — 아군 치명 위기(HP 20% 이하) 시 쿨타임당 1회 불사 보호막 */
function solCrisisCheck(target){
  if (!B || !target) return false;
  if ((B.solCrisisCd || 0) > 0) return false;
  var sol = null;
  for (var i = 0; i < B.units.length; i++){
    if (B.units[i].id === 'h5' && B.units[i].alive){ sol = B.units[i]; break; }
  }
  if (!sol) return false;
  var dead = target.hp <= 0;
  if (!dead && target.hp / Math.max(1, target.maxHp) > ELEM.solCrisisPct) return false;
  target.alive = true;
  target.hp = Math.max(target.hp, target.maxHp * ELEM.solCrisisPct);
  applyGuard(ELEM.solShieldDur, ELEM.solShieldRed);
  B.solCrisisCd = ELEM.solCrisisCd;
  B.solSaves = (B.solSaves || 0) + 1;
  fxCelestialPillar(target.role, '#ffe08e');
  fxElementPopup('✨ 불사!', '#ffe9a8', 'immortal');
  return true;
}

/* ---- 고유 스킬 발동 ---- */
function heroSkillCast(u){
  if (!S || !u || !u.alive) return false;
  if (B.wipeT > 0 || B.spawnT > 0 || B.hp <= 0) return false;
  var h = HERO_BY_ID[u.id];
  var sk = h && h.skill;
  if (!sk) return false;
  /* 성급(★) 연동 고유 스킬 진화 Lv.1~4 — 위력 · 상태이상 지속/강도 */
  var evo = (typeof skillEvoOfHero === 'function') ? skillEvoOfHero(u.id) : {lv:1, power:1, cd:1, status:1};
  var atk = u.atk * activeAtkMul() * evo.power;
  if (u.id === 'd5') atk *= kainBerserk(u).atkMul;          /* 카인 광폭화 */
  var col = skillColor(sk, h);
  var vfxK = (typeof HERO_VFX !== 'undefined' && HERO_VFX[h.id]) || '';
  var hadBurn = enemyHasBurn(), hadChill = enemyHasChill();
  var hpBefore = B.hp;
  /* 상태이상(화상·빙결·기절) 지속/강도 — ★5(Lv.3)부터 소폭 상승. 회복 위력은 evo.power 반영 */
  var sm = evo.status || 1;
  var durOf = function(d){ return (d || 0) * sm; };
  var dotOf = function(x){ return (x || 0) * sm; };
  var slowOf = function(x){ return Math.min(0.65, (x || 0) * sm); };
  var pctOf = function(p){ return Math.min(0.6, (p || 0) * evo.power); }; 
  B.skillLevel = evo.lv;
  flashUnit(u.role, 'cast');
  fxSkillName(u, sk.name, col);
  /* ⚔ Canvas 2D — 속성별 고퀄 스킬 연출 (시전 링 + 궤적 + 타격 폭발) */
  if (typeof fxcHeroCast === 'function') fxcHeroCast(u, sk, h, col);
  if (typeof sfxPlay === 'function') sfxPlay('skill');
  B.skillCasts = (B.skillCasts || 0) + 1;
  if (!B.skillLog) B.skillLog = [];
  B.skillLog.push({hero: u.id, name: sk.name, type: sk.type});
  if (B.skillLog.length > 30) B.skillLog.shift();

  var t = sk.type, d;
  if (t === 'guard'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    applyGuard(durOf(sk.dur), sk.red || 0.30);
    fxShieldRing(u.role, col);
  } else if (t === 'aegis'){
    healAll(pctOf(sk.pct), col, u.role);
    applyGuard(durOf(sk.dur), sk.red || 0.20);
    fxShieldRing(null, col);
    fxHeal();
  } else if (t === 'shield_self'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    applyGuard(durOf(sk.dur), sk.red || 0.35);
    fxShieldRing(u.role, col);
  } else if (t === 'holy_guard'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    healAll(pctOf(sk.pct), col, u.role);
    applyGuard(durOf(sk.dur), sk.red || 0.25);
    fxShieldRing(u.role, col);
    fxHeal();
    /* t5 성기사 오르텐 — 파티 전체 성광 방벽 + 반사 피해 */
    if (h.id === 't5'){
      B.reflectT = Math.max(B.reflectT, ELEM.ortentReflectDur);
      B.reflectPct = Math.max((B.reflectT > 0 ? (B.reflectPct || 0) : 0), ELEM.ortentReflectPct);
      fxShieldRing(null, '#ffe08e');
      fxHolyBarrier();
    }
  } else if (t === 'storm'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    addDot(dotOf(atk * (sk.dot || 0.35)), durOf(sk.dur || 3), '#ff8a45', 'burn', u.role);
    fxFireStorm();
    shakeArena();
  } else if (t === 'nova'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    if (sk.pct){ healAll(pctOf(sk.pct), col, u.role); fxHeal(); }
    fxNova(col);
    shakeArena();
  } else if (t === 'multi'){
    var hits = sk.hits || 2;
    for (var i = 0; i < hits; i++){
      if (B.hp <= 0) break;
      skillHit(atk * sk.mul, sk, col, {by: u.role});
      fxSlashArc(col, i, h.grade >= 3, vfxK);
    }
  } else if (t === 'crit_strike'){
    skillHit(atk * sk.mul, sk, col, {crit: true, by: u.role});
    fxSlashArc(col, 0, h.grade >= 3, vfxK);
  } else if (t === 'chain'){
    var n = sk.hits || 3;
    for (var j = 0; j < n; j++){
      if (B.hp <= 0) break;
      skillHit(atk * sk.mul, sk, '#ffe66d', {by: u.role});
      fxLightning(j);
    }
    shakeArena();
  } else if (t === 'drain'){
    d = skillHit(atk * sk.mul, sk, col, {by: u.role});
    healUnit(u, d * (sk.amt || 0.3), col, true, u.role);
    fxDrain(u.role, col);
    /* d5 암혈검사 카인 — 붉은 혈검 폭풍 3연타 */
    if (h.id === 'd5' && B.hp > 0){
      for (var k = 0; k < 3; k++){
        if (B.hp <= 0) break;
        var bd = Math.max(1, atk * (sk.mul || 1) * 0.38 * randBetween(0.94, 1.06));
        if (isBossLike()) bd *= bossDmgMul();
        hitEnemy(bd, {skill: true, color: '#ff5b6e', by: u.role});
      }
      fxBloodStorm();
      shakeArena('soft');
    }
  } else if (t === 'pierce'){
    var kindNow = (B.enemy && B.enemy.kind) || 'normal';
    var bonus = (kindNow === 'elite' || kindNow === 'mid' || kindNow === 'boss' || kindNow === 'dungeon') ? (sk.amt || 0.35) : 0;
    skillHit(atk * sk.mul, sk, col, {bonus: bonus, by: u.role});
    fxSlashArc(col, 0, h.grade >= 3, vfxK);
  } else if (t === 'stun'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    B.stunT = Math.max(B.stunT, durOf(sk.dur));
    fxStun();
    /* d9 심연술사 녹스 — 공허 저주 스택 → 4스택째 심연 대폭발 */
    if (h.id === 'd9' && B.hp > 0){
      B.voidCurse = (B.voidCurse || 0) + 1;
      fxVoidCurse(B.voidCurse);
      if (B.voidCurse >= ELEM.voidCurseMax){
        B.voidCurse = 0;
        B.voidExplosions = (B.voidExplosions || 0) + 1;
        var vd = Math.max(atk * ELEM.voidExplodeMul, B.maxHp * ELEM.voidExplodeHpPct);
        if (isBossLike()) vd *= bossDmgMul();
        hitEnemy(vd, {skill: true, color: '#b48cff', by: u.role});
        fxAbyssExplosion();
      }
    }
  } else if (t === 'heal_low'){
    var target = lowestAlly();
    if (target) healUnit(target, atk * sk.mul * healMul(), col, false, u.role);
    fxHealPillar(target ? target.role : u.role, col);
  } else if (t === 'heal_all'){
    healAll(pctOf(sk.pct), col, u.role);
    if (sk.revive) reviveOne(pctOf(sk.pct), u.role);
    if (sk.dur && sk.red) applyGuard(durOf(sk.dur), sk.red);
    if (sk.buffCrit) applyBuffCrit(sk.dur || 4, sk.buffCrit);
    fxHeal();
    for (var r = 0; r < B.units.length; r++) if (B.units[r].alive) fxHealPillar(B.units[r].role, col);
    /* h5 빛의 대현자 솔렘 — 천상의 빛기둥 */
    if (h.id === 'h5'){
      for (var r2 = 0; r2 < B.units.length; r2++) if (B.units[r2].alive) fxCelestialPillar(B.units[r2].role, '#ffe08e');
    }
  } else if (t === 'buff_atk'){
    applyBuffAtk(sk.dur, sk.amt);
    if (sk.mul) skillHit(atk * sk.mul, sk, col, {by: u.role});
    fxBuff(col);
  } else if (t === 'buff_as'){
    applyBuffAs(sk.dur, sk.amt);
    if (sk.mul) skillHit(atk * sk.mul, sk, col, {by: u.role});
    fxBuff(col);
  } else if (t === 'frost'){
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    var curSlow = B.slowT > 0 ? B.slowPct : 0;
    B.slowT = Math.max(B.slowT, durOf(sk.dur));
    B.slowPct = Math.max(curSlow, slowOf(sk.slow || 0.4));
    if (sk.pct) healAll(pctOf(sk.pct), col, u.role);
    fxIceShards();
  } else {
    skillHit(atk * sk.mul, sk, col, {by: u.role});
    fxSlashArc(col, 0, h.grade >= 3, vfxK);
  }

  /* ---- 상태 연계 : 원소 폭발 · 쇄빙 강타 ---- */
  var dealt = B.hp < hpBefore;
  tryElementLink(h, u, sk, atk, col, hadBurn, hadChill, dealt);

  /* ---- 등급별 메커니즘 (신화 이상은 기본 이펙트 위에 최상위 레이어) ---- */
  if (h.grade === 2){
    applyGradeStatus(h, u, atk);
  } else if (h.grade === 3){
    gradeLegendCombo(h, sk, u, atk, col);
  }
  if (h.grade >= 2) fxGradeLayer(h, sk, col, u.role);
  return true;
}

/* 등급별 스킬 메커니즘 한 줄 설명 (영웅 상세 모달 · 스킬 탭) */
function gradeMechNote(h){
  if (!h || !h.skill) return '';
  if (h.skill.gimmick) return h.skill.gimmick;
  if (h.grade === 2) return '영웅 · 상태이상 동반 + 2겹 이펙트';
  if (h.grade === 3) return '전설 · 콤보 이펙트 + 추가 2연타 · 치명타 시 쿨타임 20% 단축';
  if (h.grade === 1) return '희귀 · 심플한 기본 단타';
  return '일반 · 심플한 기본 단타';
}

/* 영웅 상세 모달 · 스킬 탭 공용 — 현재 스킬 Lv 뱃지 · 진화 효과 · 다음 진화 안내 */
function skillEvoBadgeHtml(tier){
  if (!tier) return '';
  return '<span class="sk-evo-badge lv' + tier.lv + (tier.transcend ? ' transcend' : '') + '">스킬 ' + skillEvoLvName(tier) + '</span>';
}
function skillEvoLineHtml(star){
  var s = clamp(Math.floor(star || 1), 1, STAR_MAX);
  var evo = skillEvoTier(s), nx = skillEvoNext(s);
  return '<div class="sk-evo-line"><span class="sk-evo-cur">' + skillEvoPowerText(evo) + '</span>'
    + (nx ? '<span class="sk-evo-next">★' + nx.minStar + '에서 ' + skillEvoLvName(nx) + ' 진화 · ' + skillEvoPowerText(nx) + '</span>'
          : '<span class="sk-evo-next max">★10 최대 진화 달성 — 최상위 배율</span>') + '</div>';
}
