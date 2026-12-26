/* ===== 15-potential : v1.1.0 영웅 잠재능력 3슬롯 (공통 2 + 역할 1 · 중복 금지 · 등급 4단계 · 천장 100) =====
   · 기반 초안: @챗지피티 #633 js/potential.js (등급 4단계 확률 65/25/9/1% · PITY 100 · 15종 옵션 0.1% 단위 · 치확 제외)
   · 슬롯: 0·1번 = 공통 풀, 2번 = 역할 전용 풀 (dealer / tank / healer)
   · 잠금 비용: 50 × [0줄 1×, 1줄 3×, 2줄 9×] × 잠긴 줄 최고 등급 가중치(일반·희귀 1×, 영웅 1.5×, 전설 2×)
       → 전설 1줄 300 · 전설 2줄 900 · 3줄 잠금은 리롤 불가(null)
   · 천장: 새로 돌린 줄에 전설이 없으면 pity +1. pity 가 99 인 롤은 미잠금 줄에 전설 100% 보장.
     잠긴 줄은 천장 판정에서 제외한다. 새 리롤은 즉시 적용한다. 구 세이브의 pending 은 기존 방식으로 한 번만 확정한다.
   · 지원형(힐러) 공통 풀 필터: 치명타 피해(critDmg) · 메아리 구간 피해(echoDmg) 제외
       — 회복에는 치명타 판정이 없고(healerAction 의 회복 · heal_low/heal_all 모두 crit 미적용),
         힐러의 피해 스킬은 8명 중 3명(h2·h7·h8)뿐이라 역할 공통 풀로는 죽은 옵션.
         남는 공통 3종(atk·atkSpd·allMob)으로 2개 공통 슬롯을 채우므로 1줄이 잠겨도 롤 실패가 없다.
       — atk(회복량 비례) · atkSpd(힐러 행동 간격 단축 → 회복 횟수 증가) · allMob(건강할 때 평타 + 피해 스킬)은 실제 전투 코드에서 유효.
   · step() 은 순수 리듀서 — 호출부(potentialAct)가 반환 상태의 gems·potential 을 cg:stats 한 번의 쓰기로 함께 저장하고 S 를 교체한다.
   · ES5 스타일(이 파일은 iOS 구형 Safari · QuickJS 호환을 위해 const/let/화살표/스프레드를 쓰지 않는다). */
(function (G) {
  'use strict';
  var grades = ['일반', '희귀', '영웅', '전설'];
  var probs = [65, 25, 9, 1];
  var PITY = 100;
  /* 모든 수치는 퍼센트(%), 0.1% 단위로 표본 추출. [일반, 희귀, 영웅, 전설] */
  var ranges = {
    atk: [[2, 3], [4, 5], [6, 8], [9, 12]],
    critDmg: [[4, 6], [7, 10], [11, 15], [16, 20]],
    atkSpd: [[1, 2], [3, 4], [5, 6], [7, 9]],
    allMob: [[1, 2], [2.5, 3.5], [4, 5], [6, 8]],
    echoDmg: [[3, 5], [6, 8], [9, 12], [13, 16]],
    bossDmg: [[3, 5], [6, 8], [9, 12], [13, 16]],
    nonBossDmg: [[3, 5], [6, 8], [9, 12], [13, 16]],
    skillDmg: [[3, 5], [6, 8], [9, 12], [13, 16]],
    cdr: [[1, 2], [3, 4], [5, 6], [7, 9]],
    maxHp: [[3, 5], [6, 8], [9, 12], [13, 16]],
    dr: [[1, 2], [3, 4], [5, 7], [8, 10]],
    shield: [[3, 5], [6, 8], [9, 12], [13, 16]],
    counter: [[2, 3], [4, 5], [6, 8], [9, 12]],
    heal: [[3, 5], [6, 8], [9, 12], [13, 16]],
    buffDuration: [[2, 3], [4, 5], [6, 8], [9, 12]]
  };
  var common = ['atk', 'critDmg', 'atkSpd', 'allMob', 'echoDmg'];
  var roles = {
    dealer: ['bossDmg', 'nonBossDmg', 'skillDmg', 'cdr'],
    tank: ['maxHp', 'dr', 'shield', 'counter'],
    healer: ['heal', 'buffDuration', 'cdr', 'dr']
  };
  /* 지원형(힐러) 공통 풀에서 제외하는 옵션 — 회복에 치명타·피해 판정이 없어 죽은 옵션 */
  var roleCommonFilter = { healer: { critDmg: true, echoDmg: true } };
  var labels = {
    atk: '공격력', critDmg: '치명타 피해', atkSpd: '공격 속도', allMob: '모든 몬스터 피해', echoDmg: '메아리 구간 피해',
    bossDmg: '보스 피해', nonBossDmg: '일반·정예 피해', skillDmg: '스킬 피해', cdr: '스킬 쿨감',
    maxHp: '최대 체력', dr: '받는 피해 감소', shield: '보호막 강화', counter: '피격 반격',
    heal: '치유량', buffDuration: '버프 지속'
  };
  var descs = {
    atk: '영웅 공격력 +x% (치유량 비례)', critDmg: '치명타 피해 배율 +x%p', atkSpd: '공격 간격 단축 +x%',
    allMob: '모든 몬스터 피해 +x%', echoDmg: '메아리 구간 피해 +x%', bossDmg: '보스·중간보스·던전 피해 +x%',
    nonBossDmg: '일반·정예 피해 +x%', skillDmg: '스킬 피해 +x%', cdr: '스킬 쿨타임 -x%',
    maxHp: '최대 체력 +x%', dr: '받는 피해 감소 +x% (기존 경감 뒤 곱연산)', shield: '방벽·보호막 효과 +x%',
    counter: '피격 시 공격력 x% 반격', heal: '치유량 +x%', buffDuration: '버프·방벽 지속시간 +x%'
  };

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isArr(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function fail(m) { throw new Error(m); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function empty() { return { lines: [null, null, null], locks: [false, false, false], pity: 0, pending: null }; }

  function commonFor(role) {
    var f = roleCommonFilter[role] || null;
    var out = [], i, k;
    for (i = 0; i < common.length; i++) {
      k = common[i];
      if (f && f[k]) continue;
      out.push(k);
    }
    return out;
  }
  function allowedKeys(role) {
    var out = commonFor(role), rl = roles[role] || [], i;
    for (i = 0; i < rl.length; i++) out.push(rl[i]);
    return out;
  }
  function get(s, id) {
    var p = s && s.potential;
    if (p && has(p, id) && p[id]) return p[id];
    return empty();
  }
  /* 잠금 비용 — 3줄 잠금은 null(리롤 불가) */
  function cost(p) {
    var locked = [], i;
    for (i = 0; i < 3; i++) { if (p && p.locks && p.locks[i] && p.lines && p.lines[i]) locked.push(p.lines[i]); }
    if (locked.length >= 3) return null;
    var g = -1;
    for (i = 0; i < locked.length; i++) { if (locked[i].grade > g) g = locked[i].grade; }
    var gm = (g === 3) ? 2 : (g === 2 ? 1.5 : 1);
    return 50 * [1, 3, 9][locked.length] * gm;
  }
  function hasUnlockedLegend(p) {
    for (var i = 0; i < 3; i++) if (p.lines[i] && p.lines[i].grade === 3 && !p.locks[i]) return true;
    return false;
  }
  function grade(r, forced) {
    var x = r() * 100;
    if (forced) return 3;
    return x < 65 ? 0 : (x < 90 ? 1 : (x < 99 ? 2 : 3));
  }
  function rolled(key, g, r) {
    var rg = ranges[key][g];
    var a = Math.round(rg[0] * 10), b = Math.round(rg[1] * 10);
    var v = (a + Math.floor(r() * (b - a + 1))) / 10;
    if (v < rg[0]) v = rg[0];
    if (v > rg[1]) v = rg[1];
    return { key: key, grade: g, value: Math.round(v * 10) / 10 };
  }
  /* 다음 리롤의 줄당 등급 확률(%) — 천장 도달 직전의 마지막 미잠금 줄(앞 줄에 전설이 없다면) [0,0,0,100] */
  function nextOdds(pity) {
    if ((pity || 0) >= PITY - 1) return [0, 0, 0, 100];
    return probs.slice();
  }

  /* 순수 리듀서. caller: 소유권·역할 검증 후 직렬화해 호출하고, 반환 상태의 gems·potential 을 한 번에 저장한 뒤 S 를 교체한다. */
  function step(s, id, role, a, eligible, r) {
    if (!roles[role] || typeof id !== 'string' || !id || !isArr(eligible)) fail('invalid hero/pool');
    if (!a || !a.type) fail('unknown action');
    if (typeof r !== 'function') r = Math.random;
    var old = get(s, id), p = clone(old), gems = s.gems;
    if (!isFinite(gems) || gems < 0) fail('invalid gems');
    if (p.pending && a.type !== 'choose') fail('choose pending roll first');
    switch (a.type) {
      case 'lock':
        if (!isInt(a.i) || a.i < 0 || a.i > 2 || !p.lines[a.i]) fail('empty slot');
        p.locks[a.i] = !p.locks[a.i];
        break;
      case 'roll': {
        var c = cost(p);
        if (c === null || gems < c) fail('locked or insufficient gems');
        if (hasUnlockedLegend(p) && a.confirmLegend !== true) fail('confirm unlocked legend');
        p.pity = Math.min(PITY - 1, Math.max(0, Math.floor(Number(p.pity) || 0)));
        var cmn = commonFor(role), rls = roles[role];
        var raw = [cmn, cmn, rls], pools = [], i, j, k;
        for (i = 0; i < 3; i++) {
          var f = [], src = raw[i];
          for (j = 0; j < src.length; j++) {
            k = src[j];
            if (eligible.indexOf(k) < 0) continue;
            f.push(k);
          }
          pools.push(f);
        }
        var used = {};
        for (i = 0; i < 3; i++) { if (p.locks[i] && p.lines[i]) used[p.lines[i].key] = true; }
        var open = [];
        for (i = 0; i < 3; i++) { if (!(p.locks[i] && p.lines[i])) open.push(i); }
        var next = [null, null, null];
        for (i = 0; i < 3; i++) { next[i] = (p.locks[i] && p.lines[i]) ? clone(p.lines[i]) : null; }
        var high = false;
        for (i = 0; i < open.length; i++) {
          var at = open[i], pool = [];
          for (j = 0; j < pools[at].length; j++) {
            k = pools[at][j];
            if (used[k]) continue;
            pool.push(k);
          }
          if (!pool.length) fail('no eligible unique option');
          var pick = pool[Math.floor(r() * pool.length)];
          if (pick === undefined) pick = pool[pool.length - 1];
          var forced = (p.pity >= PITY - 1) && !high && (i === open.length - 1);
          var g = grade(r, forced);
          next[at] = rolled(pick, g, r);
          used[pick] = true;
          if (g === 3) high = true;
        }
        gems -= c;
        p.pity = high ? 0 : p.pity + 1;
        if (p.pity > PITY - 1) p.pity = PITY - 1;
        p.lines = next;
        p.pending = null;
        break;
      }
      case 'choose':
        if (!p.pending || typeof a.accept !== 'boolean') fail('no pending roll');
        if (a.accept) p.lines = p.pending;
        p.pending = null;
        break;
      default:
        fail('unknown action');
    }
    var out = {};
    for (var kk in s) { if (has(s, kk)) out[kk] = s[kk]; }
    out.gems = gems;
    var pm = {}, sp = s.potential || {};
    for (var hid in sp) { if (has(sp, hid)) pm[hid] = sp[hid]; }
    pm[id] = p;
    out.potential = pm;
    return out;
  }

  /* ---- 정규화 (세이브 로드 호환) ---- */
  function validKeyFor(role, key) { return allowedKeys(role).indexOf(key) >= 0; }
  function normalizeLine(v, role) {
    if (!v || typeof v !== 'object') return null;
    var key = String(v.key || '');
    if (!has(ranges, key) || !validKeyFor(role, key)) return null;
    var g = Math.floor(Number(v.grade));
    if (!(g >= 0 && g <= 3)) return null;
    var rg = ranges[key][g];
    var val = Number(v.value);
    if (!isFinite(val)) val = rg[0];
    if (val < rg[0]) val = rg[0];
    if (val > rg[1]) val = rg[1];
    return { key: key, grade: g, value: Math.round(val * 10) / 10 };
  }
  function normalizeEntry(raw, role) {
    var e = empty(), i, j;
    if (!raw || typeof raw !== 'object') return e;
    var lines = isArr(raw.lines) ? raw.lines : [], locks = isArr(raw.locks) ? raw.locks : [];
    var seen = {};
    for (i = 0; i < 3; i++) {
      var ln = normalizeLine(lines[i], role);
      if (ln && seen[ln.key]) ln = null;
      if (ln) seen[ln.key] = true;
      e.lines[i] = ln;
      e.locks[i] = !!(ln && locks[i]);
    }
    var pity = Math.floor(Number(raw.pity));
    if (!isFinite(pity) || pity < 0) pity = 0;
    if (pity > PITY - 1) pity = PITY - 1;
    e.pity = pity;
    if (isArr(raw.pending)) {
      var pend = [], ok = true, pu = {};
      for (j = 0; j < 3; j++) {
        var pl = normalizeLine(raw.pending[j], role);
        if (!pl || pu[pl.key]) { ok = false; break; }
        pu[pl.key] = true;
        pend.push(pl);
      }
      if (ok && pend.length === 3) {
        for (j = 0; j < 3; j++) {
          if (e.locks[j]) {
            var cl = e.lines[j];
            if (!cl || cl.key !== pend[j].key || cl.grade !== pend[j].grade || cl.value !== pend[j].value) { ok = false; break; }
          }
        }
        if (ok) e.pending = pend;
      }
    }
    return e;
  }
  function entryHasData(e) {
    if (!e) return false;
    if (e.pending) return true;
    if (e.pity > 0) return true;
    for (var i = 0; i < 3; i++) { if (e.lines[i]) return true; }
    return false;
  }
  function normalizeMap(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (var id in raw) {
      if (!has(raw, id)) continue;
      var h = (typeof HERO_BY_ID !== 'undefined') ? HERO_BY_ID[id] : null;
      if (!h) continue;
      var e = normalizeEntry(raw[id], h.role);
      if (entryHasData(e)) out[id] = e;
    }
    return out;
  }

  /* ---- 전투 · 스탯 조회 (S.potential 기준) ---- */
  function heroVal(s, id, key) {
    var p = get(s, id), t = 0, i, v;
    for (i = 0; i < 3; i++) { v = p.lines[i]; if (v && v.key === key) t += v.value; }
    return t;
  }
  /* 피해 배율: 모든 몬스터 피해(항상) × 보스/일반·정예/스킬/메아리 구간 — 각각 곱연산 */
  function dmgMul(s, id, o) {
    if (!id) return 1;
    var m = 1 + heroVal(s, id, 'allMob') / 100;
    if (o && o.boss) m *= 1 + heroVal(s, id, 'bossDmg') / 100;
    if (o && o.nonBoss) m *= 1 + heroVal(s, id, 'nonBossDmg') / 100;
    if (o && o.skill) m *= 1 + heroVal(s, id, 'skillDmg') / 100;
    if (o && o.echo) m *= 1 + heroVal(s, id, 'echoDmg') / 100;
    return m;
  }
  /* 기존 받피감(0~100%) 뒤에 잠재 받피감(0~100%)을 곱연산 — 60% + 10% → 최종 64% */
  function damageAfter(damage, oldDR, newDR) {
    var d = Number(damage), a = Number(oldDR), b = Number(newDR);
    if (!isFinite(d) || d < 0) d = 0;
    if (!isFinite(a)) a = 0;
    if (!isFinite(b) || b < 0) b = 0;
    if (b > 90) b = 90;
    return d * (1 - a / 100) * (1 - b / 100);
  }

  G.Potential = {
    grades: grades, probs: probs, PITY: PITY, ranges: ranges, common: common, roles: roles,
    roleCommonFilter: roleCommonFilter, labels: labels, descs: descs,
    commonFor: commonFor, allowedKeys: allowedKeys, get: get, cost: cost, hasUnlockedLegend: hasUnlockedLegend, grade: grade, rolled: rolled,
    nextOdds: nextOdds, step: step, normalizeLine: normalizeLine, normalizeEntry: normalizeEntry, normalizeMap: normalizeMap,
    heroVal: heroVal, dmgMul: dmgMul, damageAfter: damageAfter
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ===== 게임 연동 헬퍼 (15-potential.js 로드 뒤 전역) ===== */
function potVal(id, key) {
  if (!id || typeof Potential === 'undefined' || !S) return 0;
  return Potential.heroVal(S, id, key);
}
/* 파티 3인 합산 — 방벽·치유·버프 지속처럼 파티 단위 효과에 쓴다(역할 전용 옵션이라 실제로는 해당 역할 1명의 값) */
function potPartyVal(key) {
  if (!S || !S.heroes || !S.heroes.party || typeof ROLE_ORDER === 'undefined') return 0;
  var t = 0;
  for (var i = 0; i < ROLE_ORDER.length; i++) t += potVal(S.heroes.party[ROLE_ORDER[i]], key);
  return t;
}
function potAtkMul(id) { return 1 + potVal(id, 'atk') / 100; }
function potHpMul(id) { return 1 + potVal(id, 'maxHp') / 100; }
function potHealMulParty() { return 1 + potPartyVal('heal') / 100; }
function potBuffDurMul() { return 1 + potPartyVal('buffDuration') / 100; }
function potShieldMul() { return 1 + potPartyVal('shield') / 100; }
/* 잠재능력으로 실제 고를 수 있는 옵션 키(역할별 유효 풀) — step 의 eligible 인자 */
function potentialEligible(id) {
  var h = (typeof HERO_BY_ID !== 'undefined') ? HERO_BY_ID[id] : null;
  if (!h || !Potential.roles[h.role]) return [];
  return Potential.commonFor(h.role).concat(Potential.roles[h.role]);
}
/* 피격 반격 — 적의 공격 1회마다 탱커가 공격력 대비 잠재 수치%로 반격 */
function potCounterStrike(hitTarget) {
  if (!S || !B || B.hp <= 0 || typeof Potential === 'undefined') return 0;
  var tankId = (S.heroes && S.heroes.party) ? S.heroes.party.tank : '';
  var v = potVal(tankId, 'counter');
  if (!(v > 0)) return 0;
  var tu = null;
  for (var i = 0; i < B.units.length; i++) {
    if (B.units[i].role === 'tank' && B.units[i].alive) { tu = B.units[i]; break; }
  }
  if (!tu) return 0;
  var dmg = tu.atk * (v / 100);
  hitEnemy(dmg, { color: '#ffcf7a', by: 'tank', noSfx: true });
  return dmg;
}

/* ---- 액션 실행기: 중복 클릭 직렬화 + pending 시 선택만 허용 + gems·potential 원자 저장 후 S 교체 ---- */
var _potBusy = false;
function potentialAct(id, action) {
  if (_potBusy) return { ok: false, code: 'busy', msg: '지금은 변경 불가' };
  var h = (typeof HERO_BY_ID !== 'undefined') ? HERO_BY_ID[id] : null;
  if (!h || !S || !S.heroes || !S.heroes.owned || !S.heroes.owned[id]) return { ok: false, code: 'deny', msg: '조건 미충족' };
  if (!action || !action.type) return { ok: false, code: 'deny', msg: '다시 시도' };
  var entry = Potential.get(S, id);
  if (action.type !== 'choose') {
    if (entry.pending) return { ok: false, code: 'pending', msg: '선택 확정' };
    if (action.type === 'lock') {
      if (!(action.i >= 0 && action.i <= 2) || !entry.lines[action.i]) return { ok: false, code: 'deny', msg: '조건 미충족' };
    } else if (action.type === 'roll') {
      var c = Potential.cost(entry);
      if (c === null) return { ok: false, code: 'locked', msg: '전부 잠김' };
      if (!(S.gems >= c)) return { ok: false, code: 'gems', msg: '보석 부족 · 보석 ' + c + ' 필요' };
      if (Potential.hasUnlockedLegend(entry) && action.confirmLegend !== true) return { ok: false, code: 'confirmLegend' };
    }
  } else if (!entry.pending) {
    return { ok: false, code: 'deny', msg: '조건 미충족' };
  }
  _potBusy = true;
  var ns = null, costPaid = 0;
  try {
    if (action.type === 'roll') costPaid = Potential.cost(entry) || 0;
    ns = Potential.step(S, id, h.role, action, potentialEligible(id), Math.random);
    if (!ns || !isFinite(ns.gems) || ns.gems < 0 || !ns.potential) throw new Error('bad state');
    S = ns;                                   /* 반환 상태로 S 교체 */
    if (typeof syncUnits === 'function') syncUnits(false);
    saveGame('potential');                    /* cg:stats 한 번의 쓰기 — gems + potential 원자 저장 */
  } catch (e) {
    _potBusy = false;
    return { ok: false, code: 'err', msg: '다시 시도' };
  }
  _potBusy = false;
  return { ok: true, code: 'ok', cost: costPaid, entry: Potential.get(S, id) };
}
