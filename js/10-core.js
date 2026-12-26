/* ===== 10-core : 상태 · 저장/복원 · 스탯 계산 · 성장 ===== */
var S = null;                 /* 저장되는 상태 */
var _saveCache = {};          /* 같은 값을 다시 쓰지 않기 위한 캐시 */
var _dirty = false;

/* ---- 세이브 슬롯 (슬롯 1 = 기존 본캐 cg:* 그대로, 슬롯 2 = cg:s2:*, 슬롯 3 = cg:s3:*) ----
   활성 슬롯 번호는 cg:slot ('1' | '2' | '3', 없으면 1). 슬롯 1 은 새 키를 만들지 않는다. */
var activeSlot = 1;
var SAVE_KEYS = ['stats', 'heroes', 'relics', 'ults', 'flags', 'meta'];
var SAVE_SLOT_KEY = 'slot';
var SAVE_CODE_PREFIX = 'CA1:';
/* 설정 모달 세이브 관리 UI 상태 (저장하지 않음) */
var _saveUi = { exportCode: '', exportMsg: '', exportCopied: false, importOpen: false, importText: '', importMsg: '', importErr: false };

/* ===== 🔐 v1.0.16 — 로컬 세이브 가벼운 변조 방지 (서명 + UTF-8 Base64 인코딩) =====
   · localStorage 의 각 세이브 키(cg:stats · cg:heroes · cg:relics · cg:ults · cg:flags · cg:meta)에
     평문 JSON 대신 "CA1:<서명 16자 hex>:<UTF-8 Base64>" 형식으로 저장한다.
   · 서명 = 앱 소금(SAVE_ENC_SALT) + Base64 본문을 FNV-1a · djb2 두 해시로 섞은 16자 hex.
     F12 로 숫자를 직접 고치려면 인코딩·서명까지 다시 만들어야 해서 단순 조작을 막는다(서버 부담 0).
   · 기존 평문 JSON 세이브는 그대로 읽고(legacy), 다음 저장 때 자동으로 인코딩 형식으로 마이그레이션한다.
   · CA1: 로 시작하는데 서명·디코딩이 맞지 않으면 변조·손상으로 보고 경고를 띄우며(원본은 cg:tamperBackup 에 보관)
     그 항목은 불러오지 않는다. (원천 차단은 추후 서버 검증으로 전환) */
var SAVE_ENC_PREFIX = 'CA1:';
var SAVE_ENC_SALT = 'crimson-arena-save-v1-7f3a9c';
var SAVE_TAMPER_BAK_KEY = 'cg:tamperBackup';
var _saveTamper = { count: 0, keys: [], notified: false };

function _saveEncSig(body){
  var s = SAVE_ENC_SALT + '|' + body;
  var h1 = 0x811c9dc5, h2 = 5381;
  for (var i = 0; i < s.length; i++){
    var c = s.charCodeAt(i);
    h1 ^= c;
    h1 = (h1 + ((h1 << 1) + (h1 << 4) + (h1 << 7) + (h1 << 8) + (h1 << 24))) >>> 0;   /* FNV-1a 32-bit */
    h2 = ((((h2 << 5) + h2) >>> 0) ^ c) >>> 0;                                       /* djb2 32-bit */
  }
  h1 = (h1 ^ (h2 >>> 16)) >>> 0;
  h2 = (h2 ^ (h1 << 5)) >>> 0;
  return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
}

/* 평문 JSON → 저장 문자열 (CA1:<서명>:<Base64>) */
function saveEncodeText(text){
  var body = _b64Encode(_utf8Bytes(String(text)));
  return SAVE_ENC_PREFIX + _saveEncSig(body) + ':' + body;
}

/* 저장 문자열 해석 — { ok, text, legacy, encoded, reason }
   평문 JSON 은 legacy:true 로 그대로 통과, CA1: 봉투는 서명·Base64·UTF-8 을 모두 확인한다. */
function saveDecodeText(raw){
  if (raw === null || raw === undefined) return { ok: false, missing: true };
  var s = String(raw);
  if (s.slice(0, SAVE_ENC_PREFIX.length).toUpperCase() !== SAVE_ENC_PREFIX)
    return { ok: true, text: s, legacy: true, encoded: false };
  var rest = s.slice(SAVE_ENC_PREFIX.length);
  var sep = rest.indexOf(':');
  if (sep !== 16) return { ok: false, reason: 'format' };
  var sig = rest.slice(0, 16), body = rest.slice(16 + 1);
  if (!/^[0-9a-f]{16}$/.test(sig)) return { ok: false, reason: 'format' };
  if (_saveEncSig(body) !== sig) return { ok: false, reason: 'checksum' };
  var bytes = _b64Decode(body);
  if (!bytes) return { ok: false, reason: 'base64' };
  var text = _utf8Decode(bytes);
  if (text === null) return { ok: false, reason: 'utf8' };
  return { ok: true, text: text, legacy: false, encoded: true };
}

function noteSaveTamper(key, reason){
  _saveTamper.count++;
  if (_saveTamper.keys.indexOf(key) < 0) _saveTamper.keys.push(key);
  try { if (typeof console !== 'undefined' && console.warn) console.warn('[save] 변조·손상된 세이브 감지 — ' + key + ' (' + reason + ')'); } catch (e) {}
}

/* 변조·손상 원본을 덮어쓰기 전에 1벌 보관 (복구·진단용) */
function saveTamperBackup(fullKey, raw){
  try {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(SAVE_TAMPER_BAK_KEY) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object' || !o.keys) o = { v: 1, at: 0, keys: {} };
    o.v = 1; o.at = nowMs(); o.keys[fullKey] = String(raw);
    localStorage.setItem(SAVE_TAMPER_BAK_KEY, JSON.stringify(o));
  } catch (e) {}
}

/* 변조 경고 — 가능하면 토스트(타이틀 위 z-index) + 콘솔 경고 */
function notifySaveTamper(){
  if (_saveTamper.notified || _saveTamper.count <= 0) return false;
  _saveTamper.notified = true;
  var msg = '⚠️ 세이브 데이터가 변조되었거나 손상되어 정상 항목만 불러왔습니다';
  try { if (typeof toast === 'function') toast(msg, true); } catch (e) {}
  return true;
}

/* 저장 문자열 → 객체 (변조·손상이면 null + 기록) */
function parseStoredSave(fullKey, raw, opts){
  var dec = saveDecodeText(raw);
  if (!dec.ok){
    if (!(opts && opts.quiet)){ noteSaveTamper(fullKey, dec.reason); saveTamperBackup(fullKey, raw); }
    return null;
  }
  var obj = null;
  try { obj = JSON.parse(dec.text); } catch (e) { obj = null; }
  if (!obj || typeof obj !== 'object' || (typeof Array.isArray === 'function' && Array.isArray(obj))){
    if (dec.encoded && !(opts && opts.quiet)){ noteSaveTamper(fullKey, 'json'); saveTamperBackup(fullKey, raw); }
    return null;
  }
  return obj;
}

function slotId(n){
  n = parseInt(n, 10);
  return (n === 2 || n === 3) ? n : 1;
}
function slotPrefix(slot){
  var s = slotId(slot === undefined ? activeSlot : slot);
  return s === 1 ? SAVE_PREFIX : (SAVE_PREFIX + 's' + s + ':');
}
function slotKey(slot, key){ return slotPrefix(slot) + key; }
/* 저장된 활성 슬롯(cg:slot)을 읽는다 — 2026-12-22 '1슬롯 ㄱ' 통합으로 항상 슬롯 1(메인 세이브 cg:*) 고정. */
function readActiveSlot(){
  activeSlot = 1;
  return 1;
}

/* ===== 🔁 1슬롯 통합 (2026-12-22 태완님 확정 '1슬롯 ㄱ') =====
   · 세이브는 이제 항상 슬롯 1(cg:*) 하나만 쓴다. cg:s2:* · cg:s3:* · cg:slot 은 새로 쓰지 않는다.
   · 첫 부팅 때 기존 3슬롯 데이터가 있으면 가장 진행도가 높은 슬롯 1개를 메인 세이브로 자동 승격한다.
     우선순위: 최고 스테이지 → 윤회 수 → 보유 보석 → 마지막 저장 시각.
   · 비활성 슬롯 데이터는 절대 지우지 않고 안전 백업 키 cg:legacy_slots_bak 에 통째로 보관만 해 둔다. */
var LEGACY_SLOTS_BAK_KEY = 'cg:legacy_slots_bak';
function _legacySlotRaw(n){
  var p = slotPrefix(n), out = {}, cnt = 0;
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i], raw = null;
    try { raw = localStorage.getItem(p + k); } catch (e) {}
    if (raw !== null){ out[k] = raw; cnt++; }
  }
  return cnt ? out : null;
}
function legacySlotInfo(n){
  var ks = _legacySlotRaw(n);
  if (!ks || !ks.stats) return null;
  var st = null, meta = null;
  st = parseStoredSave(slotPrefix(n) + 'stats', ks.stats, { quiet: true });
  if (!st) return null;
  if (ks.meta) meta = parseStoredSave(slotPrefix(n) + 'meta', ks.meta, { quiet: true });
  var maxStage = Math.max(1, Math.floor(safeNum(st.maxStage, safeNum(st.stage, 1))));
  var rebirths = Math.max(0, Math.floor(safeNum(st.rebirths, 0)));
  var gems = Math.max(0, Math.floor(safeNum(st.gems, 0)));
  var lastSavedAt = (meta && Number(meta.lastSavedAt)) || 0;
  return { slot:n, keys:ks, maxStage:maxStage, rebirths:rebirths, gems:gems, lastSavedAt:lastSavedAt };
}
/* 진행도 비교 — 음수면 a 가 더 높음 (maxStage → rebirths → gems → lastSavedAt) */
function compareLegacySlot(a, b){
  if (a.maxStage !== b.maxStage) return (b.maxStage || 0) - (a.maxStage || 0);
  if (a.rebirths !== b.rebirths) return (b.rebirths || 0) - (a.rebirths || 0);
  if (a.gems !== b.gems) return (b.gems || 0) - (a.gems || 0);
  return (b.lastSavedAt || 0) - (a.lastSavedAt || 0);
}
function migrateLegacySlots(){
  var res = { migrated:false, bestSlot:0, hadLegacy:false };
  if (typeof localStorage === 'undefined') return res;
  var bak = null;
  try { bak = localStorage.getItem(LEGACY_SLOTS_BAK_KEY); } catch (e) {}
  if (bak) return res;                       /* 이미 한 번 이관 완료 (백업 키 존재) */
  var infos = [], b;
  for (b = 1; b <= 3; b++){ var inf = legacySlotInfo(b); if (inf) infos.push(inf); }
  var legacySel = null;
  try { legacySel = localStorage.getItem(SAVE_PREFIX + SAVE_SLOT_KEY); } catch (e) {}
  var hasOther = infos.length > 1 || (infos.length === 1 && infos[0].slot !== 1);
  if (!hasOther && !(legacySel === '2' || legacySel === '3')){
    try { localStorage.removeItem(SAVE_PREFIX + SAVE_SLOT_KEY); } catch (e) {}
    return res;                              /* 예전 슬롯 구조를 쓰지 않은 유저 — 그대로 */
  }
  res.hadLegacy = true;
  /* 1) 안전 백업 — 1·2·3 슬롯 원본 키를 그대로 통째로 보관 (이후 절대 자동 삭제하지 않는다) */
  var backup = { v:1, at: nowMs(), activeSlot: (legacySel === '2' || legacySel === '3') ? parseInt(legacySel, 10) : 1, slots:{} };
  for (b = 1; b <= 3; b++){ var rawk = _legacySlotRaw(b); if (rawk) backup.slots[String(b)] = rawk; }
  try { writeRawStorage(LEGACY_SLOTS_BAK_KEY, JSON.stringify(backup)); } catch (e) {}
  /* 2) 가장 진행도가 높은 슬롯을 메인 세이브(cg:*)로 자동 승격 */
  if (infos.length){
    infos.sort(compareLegacySlot);
    var best = infos[0];
    res.bestSlot = best.slot;
    if (best.slot !== 1){
      for (var i = 0; i < SAVE_KEYS.length; i++){
        var k = SAVE_KEYS[i];
        if (Object.prototype.hasOwnProperty.call(best.keys, k)) writeRawStorage(SAVE_PREFIX + k, best.keys[k]);
        else { try { localStorage.removeItem(SAVE_PREFIX + k); } catch (e) {} }
      }
    }
    res.migrated = true;
  }
  try { localStorage.removeItem(SAVE_PREFIX + SAVE_SLOT_KEY); } catch (e) {}
  _saveCache = {};
  return res;
}

/* ===== 🔊 글로벌 오디오 설정 (BGM · 효과음 ON/OFF) =====
   슬롯과 무관하게 유지되는 사용자 공용 설정 — 새 슬롯 · 슬롯 전환 · 인트로 · 기록 초기화에서도
   사용자가 꺼둔 소리가 덮어씌워져 다시 켜지지 않는다. localStorage 'cg:audio' (슬롯 접두사 없음) 에
   {"bgm":0|1,"sfx":0|1} 로 저장하며, 사용자가 설정에서 토글할 때 기록된다.
   옛 저장(글로벌 키 없음)은 슬롯 flags 의 bgm/sfx 를 그대로 따른다. */
var AUDIO_PREF_KEY = 'cg:audio';
/* 2026-12-22 태완님 확정 — 슬라이더 기본값 60% / 60%.
   내부 기준 게인(BGM 0.36 · SFX 0.525)이 함께 낮아져 60/60 이 예전 체감 BGM 20~25% · SFX 75~80% 와 비슷하게 들린다.
   (100%까지 올리면 예전보다 더 크게 — 여유 확보) */
var AUDIO_VOL_DEFAULT = { bgm: 0.6, sfx: 0.6 };
var AUDIO_PREF_VER = 2;   /* v2: 60/60 슬라이더 기준. v1(0.35/0.75) 저장값은 읽을 때 환산 이관 */
var _audioPref = null;
function _clampVol(v, dflt){
  if (v === undefined || v === null || v === '') return dflt;
  var n = Number(v);
  if (!isFinite(n)) return dflt;
  if (n > 1) n = n / 100;                          /* 0~100 정수로 저장된 옛/외부 값도 허용 */
  return Math.max(0, Math.min(1, n));
}
function readAudioPref(){
  if (_audioPref) return _audioPref;
  try {
    var raw = localStorage.getItem(AUDIO_PREF_KEY);
    if (!raw) return null;
    var o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return null;
    var bgmVol = _clampVol(o.bgmVol, AUDIO_VOL_DEFAULT.bgm);
    var sfxVol = _clampVol(o.sfxVol, AUDIO_VOL_DEFAULT.sfx);
    if ((Number(o.v) || 1) < AUDIO_PREF_VER){
      /* 구버전(기본 0.35 / 0.75 · BGM 은 audio.volume 직접) → 새 60/60 기준 슬라이더 값으로 비율 환산 이관.
         예: 0.35 → 0.6, 0.75 → 0.6 · 사용자가 따로 맞춘 값은 같은 비율로 유지 */
      if (o.bgmVol !== undefined && o.bgmVol !== null && o.bgmVol !== '') bgmVol = _clampVol(Math.round((Number(o.bgmVol) / 0.35) * AUDIO_VOL_DEFAULT.bgm * 100) / 100, AUDIO_VOL_DEFAULT.bgm);
      if (o.sfxVol !== undefined && o.sfxVol !== null && o.sfxVol !== '') sfxVol = _clampVol(Math.round((Number(o.sfxVol) / 0.75) * AUDIO_VOL_DEFAULT.sfx * 100) / 100, AUDIO_VOL_DEFAULT.sfx);
      if (isFinite(bgmVol)) bgmVol = Math.max(0, Math.min(1, bgmVol));
      if (isFinite(sfxVol)) sfxVol = Math.max(0, Math.min(1, sfxVol));
      _audioPref = { bgm: o.bgm !== 0 && o.bgm !== false, sfx: o.sfx !== 0 && o.sfx !== false, bgmVol: bgmVol, sfxVol: sfxVol };
      try { writeRawStorage(AUDIO_PREF_KEY, JSON.stringify({ v: AUDIO_PREF_VER, bgm: _audioPref.bgm ? 1 : 0, sfx: _audioPref.sfx ? 1 : 0,
                                                             bgmVol: _audioPref.bgmVol, sfxVol: _audioPref.sfxVol })); } catch (e) {}
      return _audioPref;
    }
    _audioPref = { bgm: o.bgm !== 0 && o.bgm !== false, sfx: o.sfx !== 0 && o.sfx !== false,
                   bgmVol: bgmVol, sfxVol: sfxVol };
    return _audioPref;
  } catch (e) { return null; }
}
function applyAudioPref(st){
  if (!st) return st;
  var pref = readAudioPref();
  if (pref){ st.bgm = pref.bgm; st.sfx = pref.sfx; }
  st.bgmVol = pref ? pref.bgmVol : _clampVol(st.bgmVol, AUDIO_VOL_DEFAULT.bgm);
  st.sfxVol = pref ? pref.sfxVol : _clampVol(st.sfxVol, AUDIO_VOL_DEFAULT.sfx);
  return st;
}
function saveAudioPref(bgm, sfx, bgmVol, sfxVol){
  var prev = readAudioPref() || { bgm: true, sfx: true, bgmVol: AUDIO_VOL_DEFAULT.bgm, sfxVol: AUDIO_VOL_DEFAULT.sfx };
  _audioPref = { bgm: bgm !== false, sfx: sfx !== false,
                 bgmVol: _clampVol(bgmVol, prev.bgmVol), sfxVol: _clampVol(sfxVol, prev.sfxVol) };
  writeRawStorage(AUDIO_PREF_KEY, JSON.stringify({ v: AUDIO_PREF_VER, bgm: _audioPref.bgm ? 1 : 0, sfx: _audioPref.sfx ? 1 : 0,
                                                   bgmVol: _audioPref.bgmVol, sfxVol: _audioPref.sfxVol }));
  return _audioPref;
}
/* 현재 볼륨(0~1) — 저장값이 없으면 기본값(BGM 35% · SFX 75%) */
function bgmVolNow(){
  var pref = readAudioPref();
  if (pref) return pref.bgmVol;
  return (typeof S !== 'undefined' && S) ? _clampVol(S.bgmVol, AUDIO_VOL_DEFAULT.bgm) : AUDIO_VOL_DEFAULT.bgm;
}
function sfxVolNow(){
  var pref = readAudioPref();
  if (pref) return pref.sfxVol;
  return (typeof S !== 'undefined' && S) ? _clampVol(S.sfxVol, AUDIO_VOL_DEFAULT.sfx) : AUDIO_VOL_DEFAULT.sfx;
}
/* 볼륨 설정(0~100%) — 즉시 반영 + localStorage(cg:audio) 저장. 0% → 자동 OFF, 올리면 자동 ON */
function setBgmVolPct(pct){
  var v = _clampVol(pct, AUDIO_VOL_DEFAULT.bgm);
  var turnOn = v > 0;
  saveAudioPref(turnOn, (typeof S !== 'undefined' && S) ? (S.sfx !== false) : true, v, sfxVolNow());
  if (typeof S !== 'undefined' && S){ S.bgmVol = v; S.bgm = turnOn; }
  if (turnOn && typeof S !== 'undefined' && S){ try { saveGame('flag'); } catch (e) {} }
  return v;
}
function setSfxVolPct(pct){
  var v = _clampVol(pct, AUDIO_VOL_DEFAULT.sfx);
  var turnOn = v > 0;
  saveAudioPref((typeof S !== 'undefined' && S) ? (S.bgm !== false) : true, turnOn, bgmVolNow(), v);
  if (typeof S !== 'undefined' && S){ S.sfxVol = v; S.sfx = turnOn; }
  if (turnOn && typeof S !== 'undefined' && S){ try { saveGame('flag'); } catch (e) {} }
  return v;
}

function defaultState(){
  var st = {
    gold: 60, gems: 300, medals: 0, medalTotal: 0,   /* 시작 보석 300 — 첫 고급 10연차(270)를 바로 뽑는다 (출석 1일차 보상 ≥300 과도 합산) */
    tickets: 0, souls: [0, 0, 0, 0, 0], pity: 0, mile: 0, runMilestones: {}, chapSeen: 1, cycleSeen: 0,   /* souls: 등급별 영혼 파편 · pity: 천장 카운트 · mile: 최초 돌파 최고 기록 · v1.0.15c runMilestones: 이번 회차 마일스톤 골드 재수령 기록 */
    potential: {},                 /* v1.1.0 — 영웅별 잠재능력 3슬롯 { heroId: { lines, locks, pity, pending } } (cg:stats 에 함께 저장) */
    mileGemV110: false,            /* v1.1.0 — 10층 단위 마일스톤 보석 상향 차액 1회 소급 지급 완료 플래그 */
    attDay: 0, attLast: '',        /* 7일 순환 출석체크: attDay 0~6 = 오늘 받을 차례(0=1일차), attLast = 마지막 수령 로컬 날짜 YYYY-MM-DD */
    claimedMail: {},               /* v1.0.15f — 전체 우편 보상함 수령 기록 { 보상 id: 수령 시각 ms } · 윤회·클라우드 저장에도 영구 유지 */
    stage: 1, maxStage: 1,
    lifetimeMaxStage: 0,   /* 🏅 v1.0.17b — 통산 최고층(회차 무관 기록·랭킹 보호·윤회 경고용) */
    echoMaxStage: 0,   /* ⚡ v1.0.17 — 전생의 메아리 기준층: 직전 윤회 전 최고층(윤회 시 1회 고정 저장 · 옛 저장은 0 = 비활성) */
    hold: false, bossFail: 0,
    farmMode: 'auto',   /* v1.0.15g — 자동 안전 파밍 하이브리드: 'auto'(기본 안전 파밍) · 'fixed'(이전 층 고정) */
    rebirths: 0, totalGold: 0,
    dungeonAt: 0, freePullAt: 0, gemMineAt: 0,   /* v1.0.15f — 새 게임(1층) 시작하자마자 황금 유적·보석 광산 즉시 1판 체험 가능(시작 쿨타임 0) */
    slotLv: {tank:1, dealer:1, healer:1},   /* v1.0.15k — 슬롯 레벨 승계: 역할(탱커·딜러·힐러) 3슬롯이 레벨을 공유한다 */
    heroes: {
      owned: {}, party: {tank:'t1', dealer:'d1', healer:'h1'}
    },
    relics: {atk:0, hp:0, def:0, crit:0, cdmg:0, gold:0},
    talents: {atk:0, hp:0, gold:0, pull:0, crit:0},
    dgTier: {gem:1, gold:1},
    dgSelTier: {gem:1, gold:1},   /* v1.0.15b — 던전 카드 < > 로 고르는 입장 Tier (dgTier = 최고 해금 Tier 유지) */
    sanctum: {bloodseal:0, aegis:0, compass:0, scholar:0, chalice:0, orb:0, dice:0, helm:0, heart:0, crown:0},
    ults: {shield:1, meteor:1, heal:1},
    autoSkill: true,
    autoStar: true,
    fx: true,
    bgm: true,
    sfx: true,
    introSeen: false,
    lastSavedAt: nowMs()
  };
  st.heroes.owned.t1 = {lv:1, star:1, dup:0};
  st.heroes.owned.d1 = {lv:1, star:1, dup:0};
  st.heroes.owned.h1 = {lv:1, star:1, dup:0};
  applyAudioPref(st);                /* 글로벌 BGM·효과음 설정 우선 적용 — 새 슬롯·초기화에도 유지 */
  return st;
}

/* ---- 저장 키 그룹 ---- */
function stateGroups(){
  return {
    stats: {gold: S.gold, gems: S.gems, medals: S.medals, medalTotal: S.medalTotal, tickets: S.tickets, souls: S.souls, pity: S.pity, mile: S.mile,
            runMilestones: S.runMilestones || {}, chapSeen: S.chapSeen || 1, cycleSeen: S.cycleSeen || 0,
            attDay: (S.attDay || 0) % 7, attLast: S.attLast || '',
            claimedMail: S.claimedMail || {},
            stage: S.stage, maxStage: S.maxStage,
            lifetimeMaxStage: Math.max(0, Math.min(LIFETIME_MAX_STAGE_CAP, Math.floor(safeNum(S.lifetimeMaxStage, 0)))),   /* 🏅 v1.0.17b 통산 최고층 */
            echoMaxStage: Math.max(0, Math.floor(safeNum(S.echoMaxStage, 0))),   /* ⚡ v1.0.17 전생의 메아리 기준층 */
            hold: S.hold, bossFail: S.bossFail, farmMode: S.farmMode === 'fixed' ? 'fixed' : 'auto', rebirths: S.rebirths, totalGold: S.totalGold,
            dungeonAt: S.dungeonAt, freePullAt: S.freePullAt, gemMineAt: S.gemMineAt,
            talents: S.talents, dgTier: S.dgTier, dgSelTier: S.dgSelTier, sanctum: S.sanctum,
            potential: S.potential || {},                    /* v1.1.0 — 잠재능력 3슬롯 (보석과 같은 cg:stats 키 → 원자 저장) */
            mileGemV110: S.mileGemV110 ? 1 : 0,              /* v1.1.0 — 마일스톤 차액 소급 1회 지급 완료 플래그 */
            slotLv: S.slotLv || {tank:1, dealer:1, healer:1}},
    heroes: {owned: S.heroes.owned, party: S.heroes.party},
    relics: S.relics,
    ults: S.ults,
    flags: {autoSkill: S.autoSkill, autoStar: S.autoStar, fx: S.fx === false ? 0 : 1, bgm: S.bgm === false ? 0 : 1, sfx: S.sfx === false ? 0 : 1, introSeen: S.introSeen ? 1 : 0},
    meta: {lastSavedAt: nowMs(), rebirths: S.rebirths, bestStage: S.maxStage}
  };
}

/* localStorage 쓰기는 이 한 곳을 통해서만 한다 (실패는 조용히 넘어간다) */
function writeRawStorage(fullKey, text){
  try { localStorage.setItem(fullKey, text); return true; } catch (e) { return false; }
}

function writeKey(key, obj){
  var text = JSON.stringify(obj);
  var ck = activeSlot + ':' + key;                 /* 슬롯별 캐시 (평문 JSON 기준 — 저장은 서명·Base64 봉투) */
  if (_saveCache[ck] === text) return false;
  if (writeRawStorage(slotPrefix(activeSlot) + key, saveEncodeText(text))) _saveCache[ck] = text;
  return true;
}

/* 버튼 조작 · 보스 클리어 · 윤회 · 이탈 시에만 호출한다 (타이머마다 쓰지 않는다) */
function saveGame(reason){
  if (!S) return false;
  if (_saveTimer){ try { clearTimeout(_saveTimer); } catch (e) {} _saveTimer = null; }
  if (reason) S.lastSavedAt = nowMs();
  var g = stateGroups();
  var wrote = false;
  if (writeKey('stats', g.stats)) wrote = true;
  if (writeKey('heroes', g.heroes)) wrote = true;
  if (writeKey('relics', g.relics)) wrote = true;
  if (writeKey('ults', g.ults)) wrote = true;
  if (writeKey('flags', g.flags)) wrote = true;
  if (writeKey('meta', g.meta)) wrote = true;
  _dirty = false;
  return wrote;
}

/* ===== v12 — 저장 디바운스 (강화 연타 시 매 클릭 동기 저장 폭주 방지) =====
   레벨업 · 유물 · 궁극기(+1/적응형) · 특성 · 승급 · 영혼 파편 교환처럼 연타하는 강화 액션은
   scheduleSave() 로 280ms 디바운스해 JSON.stringify ×6 + localStorage 쓰기를 한 번으로 합친다.
   뽑기 · 윤회 · 슬롯 전환 · 수동 저장 · 화면 숨김(pagehide/visibilitychange) 은 즉시 saveGame/flushScheduledSave. */
var _saveTimer = null;
var _saveReason = 'auto';
var SAVE_DEBOUNCE_MS = 280;   /* 250~300ms 범위 */
var _saveScheduled = 0;       /* scheduleSave 가 실제 타이머를 예약한 횟수 (진단·테스트용) */
function scheduleSave(reason){
  if (!S) return false;
  _saveReason = reason || _saveReason || 'auto';
  _dirty = true;
  if (_saveTimer) return false;              /* 이미 예약된 저장에 합친다 */
  _saveScheduled++;
  if (typeof setTimeout === 'function'){
    _saveTimer = setTimeout(function(){
      _saveTimer = null;
      if (_dirty) saveGame(_saveReason || 'auto');
    }, SAVE_DEBOUNCE_MS);
  } else {
    saveGame(_saveReason || 'auto');
  }
  return true;
}
/* 예약된 저장을 지금 즉시 실행한다 (화면 숨김 · 페이지 이탈 · 슬롯 전환 등) */
function flushScheduledSave(reason){
  if (_saveTimer){ try { clearTimeout(_saveTimer); } catch (e) {} _saveTimer = null; }
  if (!S) return false;
  return saveGame(reason || _saveReason || 'auto');
}
/* 예약된 저장을 버린다 (다른 슬롯으로 교체될 때 등) */
function cancelScheduledSave(){
  if (_saveTimer){ try { clearTimeout(_saveTimer); } catch (e) {} }
  _saveTimer = null;
  _dirty = false;
}

function readKey(key){
  try {
    var full = slotPrefix(activeSlot) + key;
    var raw = localStorage.getItem(full);
    if (raw === null || raw === undefined) return null;
    return parseStoredSave(full, raw);
  } catch (e) { return null; }
}

function loadGame(){
  if (_saveTimer){ try { clearTimeout(_saveTimer); } catch (e) {} }
  _saveTimer = null; _dirty = false;
  /* 🔁 1슬롯 통합 — 예전 3슬롯 데이터가 있으면 최고 진행 슬롯을 메인으로 자동 승격 + 백업 (최초 1회) */
  try { migrateLegacySlots(); } catch (e) {}
  readActiveSlot();               /* 항상 슬롯 1 (메인 세이브 cg:*) */
  var st = defaultState();
  var stats = readKey('stats');
  if (stats){
    st.gold = safeNum(stats.gold, 0);
    st.gems = safeNum(stats.gems, 0);
    st.medals = safeNum(stats.medals, 0);
    /* 누적 훈장(영구 배율)과 보유 훈장(특성 구매 재화)을 분리 — 옛 저장은 둘을 같게 둔다 */
    st.medalTotal = Math.max(st.medals, safeNum(stats.medalTotal, st.medals));
    /* 새 필드는 기본값 안전 로드 — 옛 저장은 0 으로 시작한다 */
    st.tickets = Math.max(0, Math.floor(safeNum(stats.tickets, 0)));
    /* 💎 등급별 영혼 파편 — 옛 저장(stats.souls 없음)은 공용 soul 을 영웅 등급(souls[2])으로 무손실 이관 */
    st.souls = [0, 0, 0, 0, 0];
    var soulsLoaded = false;
    if (stats.souls && typeof stats.souls === 'object' && typeof stats.souls.length === 'number'){
      for (var sg = 0; sg < SOUL_GRADES; sg++) st.souls[sg] = Math.max(0, Math.floor(safeNum(stats.souls[sg], 0)));
      soulsLoaded = true;
    }
    if (!soulsLoaded){
      var legacySoul = Math.max(0, Math.floor(safeNum(stats.soul, 0)));
      if (legacySoul > 0) st.souls[2] = legacySoul;
    }
    /* 🎯 고급 모집 천장 카운트 — 옛 저장(필드 없음)은 0, 이상값은 0~99 로 정규화 */
    st.pity = ((Math.floor(safeNum(stats.pity, 0)) % PITY_MAX) + PITY_MAX) % PITY_MAX;
    st.stage = clamp(Math.floor(safeNum(stats.stage, 1)), 1, 9999);
    st.maxStage = clamp(Math.floor(safeNum(stats.maxStage, st.stage)), 1, 9999);
    /* ⚡ v1.0.17 — 전생의 메아리 기준층: 옛 저장(필드 없음)은 0 으로 비활성, 다음 윤회부터 적용. 이상값은 0~99999 로 정규화 */
    st.echoMaxStage = clamp(Math.floor(safeNum(stats.echoMaxStage, 0)), 0, ECHO_MAX_STAGE_CAP);
    /* 🏅 v1.0.17b — 통산 최고층. 옛 저장(필드 없음)은 이번 회차 maxStage · 직전 윤회 echoMaxStage 중 높은 값으로 1회 보정해
       이미 최고층을 찍은 유저의 기록을 보호한다(클라이언트 캐시 cg:rank-best 같은 미신뢰 값은 쓰지 않는다). */
    st.lifetimeMaxStage = clamp(Math.max(Math.floor(safeNum(stats.lifetimeMaxStage, 0)), st.maxStage, st.echoMaxStage), 0, LIFETIME_MAX_STAGE_CAP);
    /* mile 이 없는 옛 저장: 이미 클리어한 5단위 구간은 수령한 것으로 간주해 소급 지급을 막는다 */
    st.mile = (stats.mile !== undefined && stats.mile !== null)
      ? Math.max(0, Math.floor(safeNum(stats.mile, 0)))
      : Math.floor(st.maxStage / 5) * 5;
    /* v1.1.0 — 잠재능력 3슬롯 로드/정규화 (없는 옛 저장은 빈 맵, 잘못된 줄·등급·수치·중복 키는 정리) */
    st.potential = (typeof Potential !== 'undefined') ? Potential.normalizeMap(stats.potential) : {};
    st.mileGemV110 = !!(stats.mileGemV110 === 1 || stats.mileGemV110 === true);
    /* v1.0.15c — 이번 회차 마일스톤 골드 재수령 기록 (옛 저장은 빈 객체로 시작) */
    st.runMilestones = {};
    if (stats.runMilestones && typeof stats.runMilestones === 'object'){
      for (var rmk in stats.runMilestones){
        if (!Object.prototype.hasOwnProperty.call(stats.runMilestones, rmk)) continue;
        var rms = Math.floor(safeNum(rmk, 0));
        if (rms >= 5 && rms % 5 === 0) st.runMilestones[rms] = 1;
      }
    }
    /* 챕터 첫 진입 기록 — 없던 옛 저장은 현재 챕터를 이미 본 것으로 간주해 뒤늦은 토스트를 막는다 */
    st.chapSeen = (stats.chapSeen !== undefined && stats.chapSeen !== null)
      ? Math.max(1, Math.floor(safeNum(stats.chapSeen, 1)))
      : (Math.floor((st.stage - 1) / 10) + 1);
    st.hold = !!stats.hold;
    st.bossFail = Math.floor(safeNum(stats.bossFail, 0));
    st.farmMode = (stats.farmMode === 'fixed') ? 'fixed' : 'auto';   /* v1.0.15g — 옛 저장은 기본 자동 안전 파밍 */
    st.rebirths = Math.floor(safeNum(stats.rebirths, 0));
    st.totalGold = safeNum(stats.totalGold, 0);
    st.dungeonAt = safeNum(stats.dungeonAt, 0);
    st.freePullAt = safeNum(stats.freePullAt, 0);
    st.gemMineAt = safeNum(stats.gemMineAt, 0);
    /* 7일 출석체크 — 옛 저장(필드 없음)은 안전 폴백: 1일차부터, 오늘 미수령 */
    st.attDay = (stats.attDay !== undefined && stats.attDay !== null)
      ? (((Math.floor(safeNum(stats.attDay, 0)) % 7) + 7) % 7) : 0;
    st.attLast = (typeof stats.attLast === 'string') ? stats.attLast : '';
    /* v1.0.15f — 전체 우편 보상함 수령 기록 (옛 저장은 빈 객체 · 클라우드 저장에도 자동 동기화 · 윤회에도 유지) */
    st.claimedMail = {};
    if (stats.claimedMail && typeof stats.claimedMail === 'object' && !Array.isArray(stats.claimedMail)){
      for (var cmk in stats.claimedMail){
        if (!Object.prototype.hasOwnProperty.call(stats.claimedMail, cmk)) continue;
        var cmv = Math.floor(safeNum(stats.claimedMail[cmk], 0));
        if (cmv > 0) st.claimedMail[String(cmk)] = cmv;
      }
    }
    /* 원정 특성 · 던전 Tier — 옛 저장에는 없으므로 기본값 안전 로드 */
    if (stats.talents && typeof stats.talents === 'object'){
      TALENTS.forEach(function(t){ st.talents[t.id] = clamp(Math.floor(safeNum(stats.talents[t.id], 0)), 0, t.maxLv); });
    }
    if (stats.dgTier && typeof stats.dgTier === 'object'){
      st.dgTier.gem = clamp(Math.floor(safeNum(stats.dgTier.gem, 1)), 1, 999);
      st.dgTier.gold = clamp(Math.floor(safeNum(stats.dgTier.gold, 1)), 1, 999);
    }
    /* v1.0.15b — 선택 입장 Tier (저장값이 없으면 최고 해금 Tier 로 기본값) */
    if (stats.dgSelTier && typeof stats.dgSelTier === 'object'){
      st.dgSelTier.gem = clamp(Math.floor(safeNum(stats.dgSelTier.gem, st.dgTier.gem)), 1, st.dgTier.gem);
      st.dgSelTier.gold = clamp(Math.floor(safeNum(stats.dgSelTier.gold, st.dgTier.gold)), 1, st.dgTier.gold);
    } else {
      st.dgSelTier.gem = st.dgTier.gem;
      st.dgSelTier.gold = st.dgTier.gold;
    }
    /* 귀속 성물 — 저장값이 없으면 환생 횟수에서 소급 계산 (기존 rebirths:2/3 저장도 즉시 적용) */
    var sanctum = {};
    SANCTUM_POOL.forEach(function(r){ sanctum[r.id] = 0; });
    if (stats.sanctum && typeof stats.sanctum === 'object'){
      SANCTUM_POOL.forEach(function(r){ sanctum[r.id] = clamp(Math.floor(safeNum(stats.sanctum[r.id], 0)), 0, 999); });
    } else {
      sanctum = sanctumLevelsFor(st.rebirths);
    }
    st.sanctum = sanctum;
  }
  var hs = readKey('heroes');
  if (hs && hs.owned && typeof hs.owned === 'object'){
    var owned = {};
    for (var id in hs.owned){
      if (!HERO_BY_ID[id]) continue;
      var o = hs.owned[id] || {};
      owned[id] = {lv: clamp(Math.floor(safeNum(o.lv, 1)), 1, LV_MAX),
                   star: clamp(Math.floor(safeNum(o.star, 1)), 1, STAR_MAX),
                   dup: Math.max(0, Math.floor(safeNum(o.dup, 0)))};
    }
    if (Object.keys(owned).length) st.heroes.owned = owned;
    if (hs.party){
      ROLE_ORDER.forEach(function(role){
        var pid = hs.party[role];
        if (pid && HERO_BY_ID[pid] && owned[pid] && HERO_BY_ID[pid].role === role) st.heroes.party[role] = pid;
      });
    }
  }
  /* 편성된 용병은 반드시 보유 목록 안에 있어야 한다 */
  ROLE_ORDER.forEach(function(role){
    var pid = st.heroes.party[role];
    if (!st.heroes.owned[pid]){
      var fallback = null;
      for (var i = 0; i < HEROES.length; i++){
        if (HEROES[i].role === role && st.heroes.owned[HEROES[i].id]) { fallback = HEROES[i].id; break; }
      }
      if (fallback) st.heroes.party[role] = fallback;
    }
  });
  /* v1.0.15k — 슬롯 레벨 승계 마이그레이션
     · 새 저장(stats.slotLv 있음): 역할별 슬롯 레벨을 그대로 사용 (1~LV_MAX).
     · 기존 저장(stats.slotLv 없음): 각 역할 보유 영웅들의 최고 레벨(최소 1, 최대 LV_MAX)을 슬롯 레벨로 안전 이전. */
  var _slotLvSrc = (stats && stats.slotLv && typeof stats.slotLv === 'object') ? stats.slotLv : null;
  st.slotLv = {tank:1, dealer:1, healer:1};
  ROLE_ORDER.forEach(function(role){
    if (_slotLvSrc){
      st.slotLv[role] = clamp(Math.floor(safeNum(_slotLvSrc[role], 1)), 1, LV_MAX);
      return;
    }
    var bestLv = 1;
    for (var hid in st.heroes.owned){
      if (!Object.prototype.hasOwnProperty.call(st.heroes.owned, hid)) continue;
      var oh = HERO_BY_ID[hid];
      if (oh && oh.role === role) bestLv = Math.max(bestLv, clamp(Math.floor(safeNum(st.heroes.owned[hid].lv, 1)), 1, LV_MAX));
    }
    st.slotLv[role] = bestLv;
  });
  var rl = readKey('relics');
  var relicRefund = 0;
  if (rl) RELICS.forEach(function(r){
    var raw = Math.floor(safeNum(rl[r.id], 0));
    /* 각성 유물(def·crit)은 Lv 300 초과(각성 구간) 유지, 각성 없는 유물은 maxLv 로 clamp + 초과분 골드 환급 */
    var lv = clamp(raw, 0, relicMaxLv(r.id));
    for (var x = lv; !r.awaken && x < raw; x++){
      relicRefund += Math.ceil(r.base * Math.pow(r.grow, x));
    }
    st.relics[r.id] = lv;
  });
  if (relicRefund > 0){ st.gold += relicRefund; st.relicRefundPending = relicRefund; }
  var ul = readKey('ults');
  if (ul) ULTS.forEach(function(u){ st.ults[u.id] = clamp(Math.floor(safeNum(ul[u.id], 1)), 1, ultMaxLv(u.id)); });
  var fl = readKey('flags');
  if (fl){
    st.autoSkill = fl.autoSkill !== false;
    st.autoStar = fl.autoStar !== false;
    /* 스킬 이펙트 토글 — 옛 저장(fx 없음)은 기본 ON */
    st.fx = fl.fx !== 0 && fl.fx !== false;
    /* BGM 토글 — 옛 저장(bgm 없음)은 기본 ON (첫 터치에 재생 시작) */
    st.bgm = fl.bgm !== 0 && fl.bgm !== false;
    /* 효과음(SFX) 토글 — 옛 저장(sfx 없음)은 기본 ON */
    st.sfx = fl.sfx !== 0 && fl.sfx !== false;
    /* 최초 1회 프롤로그 인트로 시청 여부 */
    st.introSeen = fl.introSeen === 1 || fl.introSeen === true;
  }
  /* 순환 진입 기록(제N 순환 오버레이 1회 표시) — 없던 옛 저장은 지금 순환까지는 진입한 것으로 소급 */
  st.cycleSeen = (stats && stats.cycleSeen !== undefined && stats.cycleSeen !== null)
    ? Math.max(0, Math.floor(safeNum(stats.cycleSeen, 0)))
    : Math.floor((st.stage - 1) / 60);
  var meta = readKey('meta');
  st.lastSavedAt = meta ? safeNum(meta.lastSavedAt, nowMs()) : nowMs();
  st.prevSavedAt = st.lastSavedAt;
  st.loaded = !!(stats || hs);
  applyAudioPref(st);                /* 슬롯 flags 보다 글로벌 BGM·효과음 설정이 우선 */
  S = st;
  /* v1.1.0 — 10층 단위 마일스톤 보석 상향 차액 1회 소급: 지급과 플래그를 같은 cg:stats 쓰기로 원자 저장(재접속 중복 지급 0) */
  if (typeof applyMileGemV110Retro === 'function'){
    var __retro = applyMileGemV110Retro();
    if (__retro > 0) saveGame('mileGemV110');
  }
  if (_saveTamper.count > 0) notifySaveTamper();   /* v1.0.16 — 변조·손상 감지 시 경고 토스트 */
  return st;
}

/* ---- 용병 스탯 ---- */
/* v1.0.15k — 슬롯 레벨 승계: 영웅 고유 레벨 대신 역할(탱커·딜러·힐러) 슬롯 레벨을 쓴다.
   heroLv(id) 는 항상 해당 영웅 역할의 슬롯 레벨을 돌려준다(전투 스탯·전투력·총 스탯·파티 카드·영웅 상세·레벨업 비용 공통). */
function heroSlotLv(role){
  if (S && S.slotLv && typeof S.slotLv[role] === 'number' && isFinite(S.slotLv[role])) return clamp(Math.floor(S.slotLv[role]), 1, LV_MAX);
  return 1;
}
function setHeroSlotLv(role, lv){
  if (!S.slotLv) S.slotLv = {tank:1, dealer:1, healer:1};
  S.slotLv[role] = clamp(Math.floor(lv), 1, LV_MAX);
  return S.slotLv[role];
}
function heroLv(id){
  var h = HERO_BY_ID[id];
  if (h && S && S.slotLv) return heroSlotLv(h.role);
  var o = (S && S.heroes && S.heroes.owned) ? S.heroes.owned[id] : null;
  return o ? o.lv : 1;
}
function heroStar(id){
  var o = S.heroes.owned[id];
  return o ? o.star : 1;
}
function heroDup(id){
  var o = S.heroes.owned[id];
  return o ? o.dup : 0;
}
function starAtkMul(star){ return 1 + STAR_ATK * (Math.min(star, 5) - 1) + STAR_TRANS_ATK * Math.max(0, star - 5); }
function starHpMul(star){ return 1 + STAR_HP * (Math.min(star, 5) - 1) + STAR_TRANS_HP * Math.max(0, star - 5); }
function heroLvGrow(grade){ return STAT_G + (GRADE_GROW[grade] || 0); }
/* v1.1.0b — 레벨 스탯 배율: Lv1~2000 은 등급 성장률(heroLvGrow) 그대로, Lv2001+ 는 1.002/레벨.
   신화(1.169)를 Lv9999 까지 그대로 곱하면 1e678 → Infinity 로 폭발하므로 2000 이후를 완만하게 잇는다. */
function heroLevelScale(grade, lv){
  var n = Math.max(0, (Math.floor(safeNum(lv, 1)) - 1));
  var baseN = Math.min(n, LV_LEVEL_SCALE_SOFT_FROM - 1);
  return Math.pow(heroLvGrow(grade), baseN) * Math.pow(LV_LEVEL_SCALE_LATE, Math.max(0, n - baseN));
}
function heroAtkBase(id){
  var h = HERO_BY_ID[id]; if (!h) return 0;
  var lv = heroLv(id), star = heroStar(id);
  return h.atk * GRADE_MUL[h.grade] * heroLevelScale(h.grade, lv) * starAtkMul(star);
}
function heroHpBase(id){
  var h = HERO_BY_ID[id]; if (!h) return 0;
  var lv = heroLv(id), star = heroStar(id);
  return h.hp * GRADE_MUL[h.grade] * heroLevelScale(h.grade, lv) * starHpMul(star);
}

/* ---- 태그 · 시너지 ---- */
function partyTagCount(){
  var c = {};
  ROLE_ORDER.forEach(function(role){
    var id = S.heroes.party[role];
    var h = HERO_BY_ID[id];
    if (h) c[h.tag] = (c[h.tag] || 0) + 1;
  });
  return c;
}
function partyGradeCount(){
  var c = {};
  ROLE_ORDER.forEach(function(role){
    var id = S.heroes.party[role];
    var h = HERO_BY_ID[id];
    if (h) c[h.grade] = (c[h.grade] || 0) + 1;
  });
  return c;
}
function synTier(s){
  if (!s) return 0;
  if (s.kind === 'bond'){
    /* 영웅별 인연 — 지정된 영웅 2~3명이 모두 출전 3인 안에 있으면 발동 */
    var have = 0;
    for (var b = 0; b < s.heroes.length; b++){
      for (var r = 0; r < ROLE_ORDER.length; r++){
        if (S.heroes.party[ROLE_ORDER[r]] === s.heroes[b]){ have++; break; }
      }
    }
    return (have >= s.heroes.length) ? 1 : 0;
  }
  if (s.kind === 'grade'){
    /* 상위 등급(전설·신화) — 같은 등급 3명 전원 편성 시에만 발동 (2명 조건 없음) */
    var gc = partyGradeCount();
    var needN = (s.need && s.need[0]) ? s.need[0] : 3;
    return ((gc[s.grade] || 0) >= needN) ? 1 : 0;
  }
  var c = partyTagCount();
  var n = c[s.tag] || 0;
  if (n >= s.need[1]) return 2;
  if (n >= s.need[0]) return 1;
  return 0;
}
function synSum(prop){
  var total = 0;
  for (var i = 0; i < ALL_SYNS.length; i++){
    var t = synTier(ALL_SYNS[i]);
    if (t > 0){ var v = ALL_SYNS[i].tiers[t - 1][prop]; if (v) total += v; }
  }
  return total;
}
function activeSyns(){
  var out = [];
  for (var i = 0; i < ALL_SYNS.length; i++){
    var t = synTier(ALL_SYNS[i]);
    if (t > 0) out.push({syn:ALL_SYNS[i], tier:t});
  }
  return out;
}
function activeSynsOfKind(kind){
  var out = [], a = activeSyns();
  for (var i = 0; i < a.length; i++) if ((a[i].syn.kind || 'single') === kind) out.push(a[i]);
  return out;
}

/* ---- 유물 배율 ---- */
function relicLv(id){ return S.relics[id] || 0; }
/* ✨ 각성 유물(def·crit) — Lv 300 까지가 기본 구간, 그 위(Lv 301+)는 각성 구간(상한 없음) */
function relicAwaken(id){ var r = RELIC_BY_ID[id]; return (r && r.awaken) ? r.awaken : null; }
function relicAwakenLv(id){ var r = RELIC_BY_ID[id]; if (!r || !r.awaken) return 0; return Math.max(0, relicLv(id) - r.maxLv); }
function relicMaxLv(id){ var r = RELIC_BY_ID[id]; if (!r) return 0; return r.awaken ? 9999 : r.maxLv; }
function relicMaxed(id){ return relicLv(id) >= relicMaxLv(id); }
function relicCostAtLevel(r, lv){
  if (!r) return Infinity;
  if (!isFinite(r.maxLv)){
    if (r.lateGrow && lv >= RELIC_LATE_FROM){
      var baseLate = Math.ceil(r.base * Math.pow(r.grow, RELIC_LATE_FROM));
      return Math.ceil(baseLate * Math.pow(r.lateGrow, lv - RELIC_LATE_FROM));
    }
    return Math.ceil(r.base * Math.pow(r.grow, lv));
  }
  if (lv < r.maxLv) return Math.ceil(r.base * Math.pow(r.grow, lv));
  if (!r.awaken || lv >= relicMaxLv(r.id)) return Infinity;
  var base300 = Math.ceil(r.base * Math.pow(r.grow, r.maxLv - 1));
  return Math.ceil(base300 * Math.pow(r.awaken.grow || 1.20, Math.min(1000, lv - r.maxLv)) * Math.pow(1.035, Math.max(0, lv - r.maxLv - 1000)));
}
function relicLinearValue(id){
  var r = RELIC_BY_ID[id]; if (!r) return 0;
  var lv = relicLv(id);
  if (!r.latePer || lv <= RELIC_LATE_FROM) return r.per * lv;
  return r.per * RELIC_LATE_FROM + r.latePer * (lv - RELIC_LATE_FROM);
}
function relicNextLinearValue(id){
  var r = RELIC_BY_ID[id]; if (!r) return 0;
  var nlv = relicLv(id) + 1;
  return relicLinearValue(id) + ((r.latePer && nlv > RELIC_LATE_FROM) ? r.latePer : r.per);
}
/* v1.0.15c — 윤회 훈장 1개당 효율 상향: 공격력 +12% → +20%, 골드 +8% → +15% (누적 훈장 기준)
   윤회 직후 역체감("처음보다 못 올라간다") 해결 — Stage 30 첫 윤회 4훈장 = 공격력 ×1.80 · 골드 ×1.60 */
function rebirthAtkMulAt(total){ return 1 + 0.20 * total; }
function rebirthGoldMulAt(total){ return 1 + 0.15 * total; }
function rebirthAtkMul(){ return rebirthAtkMulAt(S.medalTotal != null ? S.medalTotal : S.medals); }
function rebirthGoldMul(){ return rebirthGoldMulAt(S.medalTotal != null ? S.medalTotal : S.medals); }

function atkMul(){
  return (1 + relicLinearValue('atk')) * (1 + talentPer('atk')) * (1 + synSum('atk')) * rebirthAtkMul() * (1 + rebirthRelicSum('atk')) * kingStatMul();
}
function hpMul(){
  /* 철벽의 방패 각성(Lv 301+) 1레벨당 파티 체력 +2% — 체력 유물 배율에 합산 */
  var awDef = relicAwakenLv('def');
  return (1 + relicLinearValue('hp')) * (1 + (awDef > 0 ? (RELIC_BY_ID.def.awaken.per * awDef) : 0)) * (1 + talentPer('hp')) * (1 + synSum('hp')) * (1 + rebirthRelicSum('hp')) * kingStatMul();
}
function drFromRelic(){ return Math.min(RELIC_BY_ID.def.cap, RELIC_BY_ID.def.per * relicLv('def')); }
/* v1.1.0 — 잠재능력 반영 최종 스탯 (15-potential.js potAtkMul · potHpMul · potVal)
   공격력·체력은 잠재 [공격력%]·[최대 체력%]를 곱연산, 치명타 피해는 배율에 +%p 로 더한다(유물 피의 성배와 같은 가산) */
function heroAtkFinal(id){ return heroAtkBase(id) * atkMul() * potAtkMul(id); }
function heroHpFinal(id){ return heroHpBase(id) * hpMul() * potHpMul(id); }
function critDmgFor(id){ return critDmg() + potVal(id, 'critDmg') / 100; }
function dmgTakenMul(){
  var dr = clamp(drFromRelic() + synSum('dr'), 0, 0.82);
  return 1 - dr;
}
function critRate(){
  /* 예리한 송곳니 유물 치확 기여는 Lv 300(캡 60%)에서 멈춘다 — 각성 구간(Lv 301+)은 치명타 피해로 전환 */
  var relicCrit = Math.min(RELIC_BY_ID.crit.cap, RELIC_BY_ID.crit.per * relicLv('crit'));
  return clamp(0.05 + relicCrit + synSum('crit') + rebirthRelicSum('crit'), 0, CRIT_TOTAL_CAP);
}
function critDmg(){
  /* 예리한 송곳니 각성(Lv 301+) 1레벨당 치명타 피해 +2.5% (기존 +5% 에서 절반) */
  var awCrit = relicAwakenLv('crit');
  return 1.6 + relicLinearValue('cdmg') + (awCrit > 0 ? (RELIC_BY_ID.crit.awaken.per * awCrit) : 0) + (TALENT_BY_ID.crit ? TALENT_BY_ID.crit.per * talentLv('crit') : 0) + rebirthRelicSum('cdmg') + kingCritDmgBonus() + synSum('cdmg');
}
function goldMul(){
  return (1 + relicLinearValue('gold')) * (1 + talentPer('gold')) * rebirthGoldMul() * (1 + rebirthRelicSum('gold')) * kingStatMul();
}
/* 불멸의 용병왕(환생 80회) · 영원의 용병단(100회) — 전체 스탯 영구 배율 */
function kingStatMul(){
  if (hasUnlock('eternal')) return 2.0;
  if (hasUnlock('immortal')) return 1.5;
  return 1;
}
function kingCritDmgBonus(){
  if (hasUnlock('eternal')) return 1.0;
  if (hasUnlock('immortal')) return 0.5;
  return 0;
}
function healMul(){ return (1 + synSum('heal')) * potHealMulParty(); }
function ultCdMul(){ return clamp(1 - synSum('cd'), 0.4, 1); }

/* ---- 파티 합계 ---- */
function partyAtkSum(){
  var t = 0;
  ROLE_ORDER.forEach(function(role){ var id = S.heroes.party[role]; t += heroAtkBase(id) * potAtkMul(id); });
  return t * atkMul();
}
function partyHpSum(){
  var t = 0;
  ROLE_ORDER.forEach(function(role){ var id = S.heroes.party[role]; t += heroHpBase(id) * potHpMul(id); });
  return t * hpMul();
}
/* 표시용 초당 피해량(기대값) — v1.1.0: 잠재 공격력·공격속도·치명타 피해·모든 몬스터 피해·일반·정예 피해 반영(일반 몬스터 기준 기대값) */
function partyDps(){
  var total = 0;
  ROLE_ORDER.forEach(function(role){
    var id = S.heroes.party[role];
    var h = HERO_BY_ID[id];
    if (!h || role === 'healer') return;
    var spd = 1 + potVal(id, 'atkSpd') / 100;
    var dmgMulP = (1 + potVal(id, 'allMob') / 100) * (1 + potVal(id, 'nonBossDmg') / 100);
    var critMul = 1 + critRate() * (critDmgFor(id) - 1);
    total += (heroAtkFinal(id) * dmgMulP * critMul) / (ROLE[role].atkI / spd);
  });
  return total;
}
function combatPower(){
  return Math.floor(partyDps() * (1 + partyHpSum() / 120));
}

/* ---- 적 스탯 ---- */
/* 5스테이지 챕터(1~5, 6~10, ...)가 6개 테마를 순환한다 — 배경·몹·보스 공통 */
/* 10스테이지 단위 챕터 — 6개 테마(배경·몹·보스)가 순환한다 */
function bandOf(stage){ return Math.floor((Math.max(1, stage) - 1) / 10) % 6; }
/* 순환(60스테이지 1회차 루프) — Stage 1~60 = 제1 순환, 61~120 = 제2 순환 ... */
function cycleOf(stage){ return Math.floor((Math.max(1, Math.floor(stage || 1)) - 1) / 60) + 1; }
function isFinalBossStage(stage){ var s = Math.max(1, Math.floor(stage || 1)); return s >= 60 && s % 60 === 0; }
function romanOf(n){
  var v = Math.max(0, Math.floor(n || 0));
  if (v <= 0) return '';
  var map = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
  var out = '';
  for (var i = 0; i < map.length; i++){ while (v >= map[i][0]){ out += map[i][1]; v -= map[i][0]; } }
  return out;
}
function cycleTag(stage){ var c = cycleOf(stage); return c >= 2 ? ('[순환 ' + romanOf(c) + '] ') : ''; }
function isChapterBoss(stage){ return stage % 10 === 0; }
function isMidBoss(stage){ return stage % 10 === 5; }
function isBossStage(stage){ return stage % 5 === 0; }      /* 중간보스(5) + 챕터 대보스(10) */
function isEliteStage(stage){
  var r = ((Math.max(1, stage) - 1) % 10) + 1;
  return ELITE_R_IDX[r] !== undefined;
}
/* 스테이지별 적 정보: 종류(normal·elite·mid·boss), 이름, 아트 */
function stageEnemyInfo(stage){
  var s = Math.max(1, Math.floor(stage));
  var ch = bandOf(s), r = ((s - 1) % 10) + 1;
  var c = CHAPTERS[ch];
  if (r === 10){
    var b = c.boss;
    return {kind:'boss', name:b[0], artId:BOSSES[b[1]].id, art:BOSSES[b[1]].art, chapter:ch, boss:true};
  }
  if (r === 5){
    var m = c.mid;
    var mref = m[2] === 'mob' ? MOBS[m[1]] : BOSSES[m[1]];
    return {kind:'mid', name:m[0], artId:mref.id, art:mref.art, chapter:ch, boss:true};
  }
  if (ELITE_R_IDX[r] !== undefined){
    var e = c.elites[ELITE_R_IDX[r]];
    return {kind:'elite', name:e[0], artId:MOBS[e[1]].id, art:MOBS[e[1]].art, chapter:ch, boss:false};
  }
  var n = c.normals[r === 1 ? 0 : (r === 2 ? 1 : 2)];
  return {kind:'normal', name:n[0], artId:MOBS[n[1]].id, art:MOBS[n[1]].art, chapter:ch, boss:false};
}
function enemyStats(stage){
  var s = Math.max(1, stage);
  var info = stageEnemyInfo(s);
  var km = KIND[info.kind] || KIND.normal;
  /* 챕터 대보스(r===10) 공격력 배율은 ENEMY.bossAtk 로 따로 조절 (기존에는 KIND.boss.atk 만 쓰이고 ENEMY.bossAtk 는 무시됨) */
  var kindAtk = (info.kind === 'boss' && ENEMY.bossAtk) ? ENEMY.bossAtk : km.atk;
  /* Stage 30 이후 후반 성장 가속(HP·공격력) — 후반부 스테이지가 너무 빨리 밀리지 않도록.
     v1.0.15h — Stage 1~60 은 기존 곡선 그대로(late* + earlyMul), Stage 61+ 는 구간 쪼개기 없이 단 하나의 상수 기울기
     (ultraFrom 60 · ultraHpG ≈ ×1.44/층 · ultraAtkFrom 60 · ultraAtkG ≈ ×1.41/층)만 곱한다. deepAtk 구간은 제거됐다. */
  var late = Math.max(0, s - (ENEMY.lateFrom || 30));
  var ultra = Math.max(0, s - (ENEMY.ultraFrom || 100000));
  /* 공격력도 같은 60 한 곳에서 시작하는 단일 기울기 — ultraAtkFrom 미지정 시 ultraFrom 을 따른다 */
  var ultraA = Math.max(0, s - (ENEMY.ultraAtkFrom != null ? ENEMY.ultraAtkFrom : (ENEMY.ultraFrom || 100000)));
  var lateHp = Math.pow(ENEMY.lateHpG || 1, late) * Math.pow(ENEMY.ultraHpG || 1, ultra);
  var lateAtk = Math.pow(ENEMY.lateAtkG || 1, late) * Math.pow(ENEMY.ultraAtkG || 1, ultraA);
  /* 일반 잡몹만 HP ×0.70 (NORMAL_HP_MUL) — 정예·중간보스·대보스 HP 는 배율 1 그대로 */
  var hpMul = (info.kind === 'normal') ? NORMAL_HP_MUL : 1;
  /* 초반 완화 — Stage 1~earlyHold 는 earlyMul 고정, earlyHold~earlyEnd 는 선형으로 1배 복귀.
     earlyEnd(35) 이후는 완전히 기존 곡선과 동일하다. */
  var earlyMul = 1;
  if (ENEMY.earlyMul && ENEMY.earlyEnd && s < ENEMY.earlyEnd){
    var eHold = Math.max(1, ENEMY.earlyHold || 1);
    if (s <= eHold) earlyMul = ENEMY.earlyMul;
    else earlyMul = ENEMY.earlyMul + (1 - ENEMY.earlyMul) * ((s - eHold) / Math.max(1, ENEMY.earlyEnd - eHold));
  }
  var out = {
    boss: info.boss, kind: info.kind, band: info.chapter, info: info,
    hp: ENEMY.hp * Math.pow(ENEMY.hpG, s - 1) * km.hp * hpMul * lateHp * earlyMul,
    atk: ENEMY.atk * Math.pow(ENEMY.atkG, s - 1) * kindAtk * lateAtk * earlyMul,
    gold: baseEnemyGold(s) * km.gold,
    interval: ENEMY.interval * km.interval,
    time: info.kind === 'boss' ? ENEMY.bossTime : (info.kind === 'mid' ? ENEMY.midTime : 0)
  };
  if (ENEMY.cycleBossHpMul && s >= (ENEMY.cycleBossFrom || 120) && s % 60 === 0) out.hp *= ENEMY.cycleBossHpMul;
  return out;
}
/* 일반 몹 기본 골드(종류 배율 제외) — 초반~중반 상향분(ENEMY.gold 28 · goldG 1.33)을
   Stage lateGoldFrom(30)+ 부터 lateGoldG(0.93) 로 감쇠하되, 상향 전 기준 곡선(goldFloor 16 · goldFloorG 1.30)
   아래로는 내려가지 않는다(Stage 55 부근부터 기존과 동일). 윤회 시작 골드(fastStartGold)도 같은 곡선을 쓴다. */
function baseEnemyGold(s){
  var boosted = ENEMY.gold * Math.pow(ENEMY.goldG, s - 1) * Math.pow(ENEMY.lateGoldG || 1, Math.max(0, s - (ENEMY.lateGoldFrom || 30)));
  var floorG = (ENEMY.goldFloor || 0) * Math.pow(ENEMY.goldFloorG || 1, s - 1);
  return Math.max(boosted, floorG);
}
/* 다음 보스(중간보스 포함) 스테이지 */
function nextBossStage(stage){
  var s = Math.max(1, stage);
  return Math.floor(s / 5) * 5 + 5;
}
/* 보스·중간보스 격파 보석 */
function midBossGems(stage){ return 8 + Math.floor(Math.max(0, stage) / 10) * 4; }
function bossGems(stage){ return 15 + Math.floor(Math.max(0, stage) / 5) * 5; }

/* ---- 성장 비용 ---- */
/* v1.0.17b — 견적(버튼 표시 N·비용)과 실제 구매(doLevelUp)가 공유하는 단일 견적 함수.
   · lvCostAt(id, lv): 지정 레벨에서 다음 레벨로 올리는 단가 — 실제 결제와 같은 Math.ceil 공식 + LV_MAX(9999)·1e250 안전 가드.
   · quoteLevels(id, budget, maxN): 예산 budget 으로 min(잔여 레벨, maxN) 안에서 살 수 있는 레벨 수 n 과 실제 합계 비용 cost 를 돌려준다.
     합산은 단가를 하나씩 더하며 같은 방식으로 검사하므로, 표시한 +N·비용과 클릭 후 실제 상승량이 항상 100% 일치한다. */
/* v1.1.0 — Lv1000+ 비용 소프트캡: Lv999→1000 전이(LV_COST_G^998)와 값·기울기가 연속되도록
   k = lv - 999 단계마다 성장률 g(k) = LV_SOFT_FLOOR + (LV_COST_G - LV_SOFT_FLOOR) * exp(-(k-1)/LV_SOFT_TAU) 를 곱한다.
   g(1) = 1.16(기존과 동일) → 점진적으로 1.035 에 수렴. 하드 상한 LV_MAX=9999 까지 누적해도 비용은 1e250 미만(총 강화비용 약 1.67e212)으로 유한하다. */
var _lvSoftMulCache = null;
function lvSoftGrowthMul(k){
  if (!_lvSoftMulCache){
    _lvSoftMulCache = [1];
    var acc = 1;
    var nMax = Math.max(0, LV_MAX - LV_SOFT_FROM);
    for (var j = 1; j <= nMax; j++){
      var g = LV_SOFT_FLOOR + (LV_COST_G - LV_SOFT_FLOOR) * Math.exp(-(j - 1) / LV_SOFT_TAU);
      acc *= g;
      _lvSoftMulCache[j] = acc;
    }
  }
  k = Math.floor(safeNum(k, 0));
  if (k < 0) k = 0;
  var maxK = LV_MAX - LV_SOFT_FROM;
  if (k > maxK) k = maxK;
  return _lvSoftMulCache[k];
}
function lvCostAt(id, lv){
  var h = HERO_BY_ID[id]; if (!h) return Infinity;
  lv = Math.floor(safeNum(lv, 1));
  if (lv < 1 || lv >= LV_MAX) return Infinity;
  var raw;
  if (lv <= LV_SOFT_FROM - 1){
    raw = Math.pow(LV_COST_G, lv - 1);
  } else {
    raw = Math.pow(LV_COST_G, LV_SOFT_FROM - 2) * lvSoftGrowthMul(lv - (LV_SOFT_FROM - 1));
  }
  var c = Math.ceil(LV_COST_BASE * raw * (1 + 0.55 * h.grade));
  if (!isFinite(c) || !(c > 0) || c > LV_COST_SAFE_MAX) return Infinity;
  return c;
}
function lvCost(id, lv){
  var at = (lv == null) ? heroLv(id) : lv;
  return lvCostAt(id, at);
}
function quoteLevels(id, budget, maxN){
  var h = HERO_BY_ID[id];
  if (!h) return {n:0, cost:0, lv:1, remain:0, nextCost:Infinity};
  var lv = heroLv(id), remain = Math.max(0, LV_MAX - lv);
  var b = Number(budget);
  if (!isFinite(b) || !(b > 0)) b = 0;
  if (b > LV_COST_SAFE_MAX) b = LV_COST_SAFE_MAX;
  var want = (maxN == null) ? remain : Math.max(0, Math.min(Math.floor(Number(maxN) || 0), remain));
  var n = 0, total = 0;
  while (n < want){
    var c = lvCostAt(id, lv + n);
    if (!isFinite(c) || (total + c) > b) break;
    total += c; n++;
  }
  var nextC = (lv + n < LV_MAX) ? lvCostAt(id, lv + n) : Infinity;
  return {n:n, cost:total, lv:lv, remain:remain, nextCost:nextC};
}
function lvCostTotal(id, n){
  /* n 레벨의 실제 합계 비용(예산 무제한 견적) — LV_MAX 잔여 레벨까지만 */
  return quoteLevels(id, LV_COST_SAFE_MAX, n).cost;
}
function heroAdaptiveQuote(id){
  /* [+N] 버튼·구매 공용 견적: 1/N 균등 예산(adaptiveBudget)으로 지금 살 수 있는 최대 레벨과 그 실제 비용 */
  if (!HERO_BY_ID[id]) return {n:0, cost:0, lv:1, remain:0, nextCost:Infinity};
  var remain = Math.max(0, LV_MAX - heroLv(id));
  return quoteLevels(id, adaptiveBudget('hero'), remain);
}
function relicCost(id){
  var r = RELIC_BY_ID[id];
  if (!r) return Infinity;
  return relicCostAtLevel(r, relicLv(id));
}
function relicCostTotal(id, n){
  var r = RELIC_BY_ID[id];
  if (!r) return 0;
  var lv = relicLv(id), total = 0;
  for (var i = 0; i < n; i++){
    var cost = relicCostAtLevel(r, lv + i);
    if (!isFinite(cost)) break;
    total += cost;
  }
  return total;
}
function relicRemain(id){ return Math.max(0, relicMaxLv(id) - relicLv(id)); }
function relicValue(id){
  var r = RELIC_BY_ID[id], lv = relicLv(id);
  if (r.kind === 'dr' || r.kind === 'crit') return Math.min(r.cap, r.per * lv);
  if (r.kind === 'cdmg') return critDmg();
  return relicLinearValue(id);
}
function relicValueText(id){
  var r = RELIC_BY_ID[id], v = relicValue(id);
  /* 기본 스탯 수치는 캡 그대로 (-60% / +60%) — 각성 수치는 레벨 옆 ✨N 배지로 표시 */
  if (r.kind === 'cdmg') return 'x' + v.toFixed(2);
  if (r.kind === 'dr') return '-' + pctText(v);
  return '+' + pctText(v);
}
function relicNextValue(id){
  var r = RELIC_BY_ID[id], lv = relicLv(id) + 1;
  if (r.kind === 'dr' || r.kind === 'crit') return Math.min(r.cap, r.per * lv);
  /* 치명타 피해는 특성·성물·불멸의 가호가 더해진 현재 값에 이번 레벨 상승분을 더한다 */
  if (r.kind === 'cdmg') return critDmg() + ((r.latePer && lv > RELIC_LATE_FROM) ? r.latePer : r.per);
  return relicNextLinearValue(id);
}
function relicNextText(id){
  var r = RELIC_BY_ID[id], lv = relicLv(id);
  /* Lv 300 이상 — 기본 스탯은 캡에 도달, 다음 레벨은 ✨각성 보너스 */
  if (r.awaken && lv >= r.maxLv) return '✨각성 Lv.' + (lv - r.maxLv + 1) + ' (' + (r.awaken.short || r.awaken.label) + ')';
  var nv = relicNextValue(id);
  if (r.kind === 'cdmg') return 'x' + nv.toFixed(2);
  if (r.kind === 'dr') return '-' + pctText(nv);
  return '+' + pctText(nv);
}
// Keep legacy prices through 999 and stay within the gold limit through 9999.
function ultCostAtLevel(u, lv){
  if (lv >= ultMaxLv(u.id)) return Infinity;
  return Math.ceil(u.cost * Math.pow(u.costG, Math.min(998, lv - 1)) * Math.pow(1.015, Math.max(0, lv - 999)));
}
function ultCost(id){
  var u = ULT_BY_ID[id], lv = S.ults[id] || 1;
  return ultCostAtLevel(u, lv);
}
/* 궁극기 최대 레벨 — ULTS 에 maxLv 가 있으면 그 상한, 없으면 9999 */
function ultMaxLv(id){
  var u = ULT_BY_ID[id];
  return (u && typeof u.maxLv === 'number' && isFinite(u.maxLv)) ? u.maxLv : 9999;
}
function ultMaxed(id){ return (S.ults[id] || 1) >= ultMaxLv(id); }
function ultCostTotal(id, n){
  var u = ULT_BY_ID[id];
  if (!u) return Infinity;
  var lv = S.ults[id] || 1, maxLv = ultMaxLv(id), total = 0;
  for (var i = 0; i < n; i++){
    if (lv + i >= maxLv) break;
    total += ultCostAtLevel(u, lv + i);
  }
  return total;
}

/* ---- 윤회 해금 · 원정 특성 ---- */
/* 기존 저장 호환 — 이미 ★6 이상 초월 각성한 영웅이 있으면 초월 각성 해금을 그대로 유지한다 */
function hasTranscendedHero(){
  if (!S || !S.heroes || !S.heroes.owned) return false;
  for (var id in S.heroes.owned){
    var o = S.heroes.owned[id];
    if (o && o.star > 5) return true;
  }
  return false;
}
function hasUnlock(id){
  for (var i = 0; i < REBIRTH_UNLOCKS.length; i++){
    if (REBIRTH_UNLOCKS[i].id === id){
      if ((S.rebirths || 0) >= REBIRTH_UNLOCKS[i].need) return true;
      if (id === 'transcend' && hasTranscendedHero()) return true;
      return false;
    }
  }
  return false;
}
function nextUnlock(){
  for (var i = 0; i < REBIRTH_UNLOCKS.length; i++){
    var u = REBIRTH_UNLOCKS[i];
    if ((S.rebirths || 0) < u.need && !hasUnlock(u.id)) return u;
  }
  return null;
}
/* 다음 해금 목표까지 남은 환생 횟수 */
function unlockRemain(){
  var nu = nextUnlock();
  return nu ? Math.max(0, nu.need - (S.rebirths || 0)) : 0;
}
function canTranscend(){ return hasUnlock('transcend'); }
function canUseTalents(){ return hasUnlock('talents'); }
/* 귀속 성물 소환 — 윤회 횟수로 옛 저장을 소급 계산할 때의 결정적 순서 */
function sanctumLevelsFor(rebirths){
  var out = {};
  SANCTUM_POOL.forEach(function(r){ out[r.id] = 0; });
  var rb = Math.max(0, Math.floor(rebirths || 0));
  for (var i = 0; i < rb; i++){
    var idx = SANCTUM_RETRO_ORDER[i % SANCTUM_RETRO_ORDER.length] % SANCTUM_POOL.length;
    out[SANCTUM_POOL[idx].id] += 1;
  }
  return out;
}
function sanctumLv(id){ return (S.sanctum && S.sanctum[id]) || 0; }
function sanctumRelicValue(r, prop, lv){
  if (lv <= 0 || !r[prop]) return 0;
  return r[prop] + (lv - 1) * (r[prop + 'Step'] || 0);
}
function rebirthRelicSum(prop){
  var total = 0;
  for (var i = 0; i < SANCTUM_POOL.length; i++){
    var r = SANCTUM_POOL[i];
    if (r[prop]) total += sanctumRelicValue(r, prop, sanctumLv(r.id));
  }
  return total;
}
function gemMul(){ return 1 + rebirthRelicSum('gem'); }
/* 성물 소환 추첨: 등급 가중치(희귀 62 / 영웅 30 / 전설 8) → 해당 등급 풀에서 균등 추첨
   성물 소환 축복(윤회 20회) 해금 시 24 / 52 / 24 로 영웅·전설 확률이 대폭 오른다 */
function rollSanctumRarity(){
  var blessed = hasUnlock('sanctumbless');
  var r = Math.random() * 100, acc = 0;
  var keys = ['rare', 'hero', 'legend'];
  for (var i = 0; i < keys.length; i++){
    acc += blessed ? SANCTUM_RARITIES[keys[i]].blessWeight : SANCTUM_RARITIES[keys[i]].weight;
    if (r < acc) return keys[i];
  }
  return 'legend';
}
function rollSanctum(){
  var rarity = rollSanctumRarity();
  var pool = SANCTUM_POOL.filter(function(x){ return x.rarity === rarity; });
  return pick(pool.length ? pool : SANCTUM_POOL);
}
function grantSanctum(relic){
  if (!S.sanctum) S.sanctum = sanctumLevelsFor(S.rebirths || 0);
  var prev = S.sanctum[relic.id] || 0;
  S.sanctum[relic.id] = prev + 1;
  return {id:relic.id, relic:relic, rarity:relic.rarity, level:S.sanctum[relic.id], isNew: prev === 0};
}
function talentLv(id){ return (S.talents && S.talents[id]) || 0; }
function talentMaxLv(id){
  var t = TALENT_BY_ID[id]; if (!t) return 0;
  return t.maxLv + (hasUnlock('talent2') ? 10 : 0);
}
function talentPer(id){
  var t = TALENT_BY_ID[id]; if (!t || !canUseTalents()) return 0;
  return Math.min(t.cap || 9, t.per * talentLv(id));
}
function talentCost(id){
  var t = TALENT_BY_ID[id]; if (!t) return Infinity;
  return Math.ceil(t.base * Math.pow(t.grow, talentLv(id)));
}
function buyTalent(id){
  var t = TALENT_BY_ID[id];
  if (!t) return {ok:false, msg:'없는 특성입니다'};
  if (!canUseTalents()) return {ok:false, msg:'원정 특성은 윤회 3회 후 해금됩니다'};
  if (talentLv(id) >= talentMaxLv(id)) return {ok:false, msg:'이미 최대 레벨입니다', maxed:true};
  var c = talentCost(id);
  if (S.medals < c) return {ok:false, msg:'훈장이 부족합니다 (필요 ' + c + ')'};
  S.medals -= c;
  S.talents[id] = talentLv(id) + 1;
  syncUnits(false);
  scheduleSave('talent');
  return {ok:true, lv:talentLv(id), maxed:talentLv(id) >= talentMaxLv(id)};
}
/* 초월 각성(7회, 보스 피해 +15%) · 보스 사냥꾼(35회, +35% 추가 → 합산 +50%) — 보스·중간보스·던전 타겟 피해 배율 */
function bossDmgMul(){
  var m = 1;
  if (hasUnlock('transcend')) m += 0.15;
  if (hasUnlock('bosshunter')) m += 0.35;
  return m;
}
function isBossLike(){ return !!(B && (B.dungeon || B.kind === 'mid' || B.kind === 'boss')); }

/* ---- 모집 ---- */
/* 골드 모집 가격 — 기준 스테이지는 현재 진행과 최고 스테이지의 75% 중 높은 쪽(윤회 직후 저층 골드 뽑기 꼼수 방지).
   시간 배수는 Stage 1~15 = 25~40초 부드럽게 시작 → Stage 30+ = 120~180초(2~3분)치로 점진 상향
   (황금 유적 던전 보상 대비 무한 골드 뽑기가 불가능하도록). 모집의 인연 특성으로 할인. */
function goldPullSecs(stage){
  var s = Math.max(1, stage || 1);
  if (s <= 15) return 25 + (s - 1) * (40 - 25) / 14;            /* 25 → 40초 */
  if (s < 30) return 40 + (s - 15) * (120 - 40) / 15;           /* 40 → 120초 */
  return Math.min(180, 120 + (s - 30) * 2);                     /* 120 → 180초 (Stage 60+) */
}
function goldPullRefStage(){
  var st = S.stage || 1, ms = S.maxStage || st;
  return Math.max(st, Math.floor(ms * 0.75));
}
function pullCostGold(){
  var ref = goldPullRefStage();
  var base = Math.max(150, Math.ceil(goldPerSecAt(ref) * goldPullSecs(ref)));
  return Math.max(100, Math.ceil(base * (1 - talentPer('pull'))));
}
function pullCostGold10(){ return Math.ceil(pullCostGold() * 9); }
var GEM_PULL_COST = 30;

/* 무료 모집 — 5분마다 1명 */
function freePullReady(){ return nowMs() - (S.freePullAt || 0) >= FREE_PULL_CD; }
function freePullLeft(){ return Math.max(0, FREE_PULL_CD - (nowMs() - (S.freePullAt || 0))); }
function doFreePull(){
  if (!freePullReady()) return {ok:false, msg:'다음 무료 모집까지 ' + hhmmss(freePullLeft())};
  /* 무료 모집은 아직 없는 용병을 우선 영입한다 (등급 확률은 그대로) */
  var grade = rollGrade(RATE_GOLD);
  var pool = HEROES.filter(function(h){ return h.grade === grade && !S.heroes.owned[h.id]; });
  if (!pool.length) pool = HEROES.filter(function(h){ return h.grade === grade; });
  var id = pick(pool).id;
  var res = grantHero(id);
  S.freePullAt = nowMs();
  saveGame('freepull');
  return {ok:true, results:[res], cost:0, currency:'free'};
}

function rollGrade(rates){
  var r = Math.random(), acc = 0;
  for (var i = 0; i < rates.length; i++){ acc += rates[i]; if (r < acc) return i; }
  return rates.length - 1;
}
function randomHeroOfGrade(grade){
  var pool = HEROES.filter(function(h){ return h.grade === grade; });
  if (!pool.length) pool = HEROES.slice();
  return pick(pool).id;
}

/* 💎 등급별 영혼 파편 도우미 — 인덱스 0=일반 1=희귀 2=영웅 3=전설 4=신화 */
function soulCount(grade){
  if (!S || !S.souls) return 0;
  var n = S.souls[grade];
  return (n > 0) ? Math.floor(n) : 0;
}
function soulGradeName(grade){ return (GRADE_NAME[grade] || GRADE_NAME[0]) + ' 영혼 파편'; }
function soulTotal(){
  var t = 0;
  for (var g = 0; g < SOUL_GRADES; g++) t += soulCount(g);
  return t;
}

/* 중복 영웅: ★5까지는 일반 승급 재료, ★6~★10 초월 각성 재료로 이어진다.
   ★10 최대 성급의 중복만 그 영웅 등급의 영혼 파편으로 전환된다 — 보석은 절대 나오지 않는다. */
function grantHero(id){
  var o = S.heroes.owned[id];
  var out;
  if (!o){
    S.heroes.owned[id] = {lv:1, star:1, dup:0};
    out = {id:id, isNew:true, star:1, soul:0};
  } else if (o.star < STAR_MAX){
    o.dup += 1;
    var upgraded = false;
    if (S.autoStar){
      while (o.star < STAR_MAX && !(o.star === 5 && !canTranscend()) && o.dup >= STAR_NEED[o.star]){ o.dup -= STAR_NEED[o.star]; o.star++; upgraded = true; }
    }
    out = {id:id, isNew:false, star:o.star, upgraded:upgraded, soul:0};
  } else {
    var gh = HERO_BY_ID[id];
    var gg = gh ? gh.grade : 0;
    if (!S.souls) S.souls = [0, 0, 0, 0, 0];
    S.souls[gg] = soulCount(gg) + SOUL_PER_DUP;
    out = {id:id, isNew:false, star:o.star, soul:SOUL_PER_DUP, soulGrade:gg};
  }
  syncUnits(false);
  return out;
}

/* 🎯 고급 모집 천장 — 고급 모집(보석·모집권) 1회마다 카운트 +1.
   다음 1회가 100회째면 그 회차는 RATE_PITY(전설 90% · 신화 10%)로 100% 확정 지급하고 카운트를 0으로 리셋한다. */
function nextPullIsPity(){ return (S.pity || 0) + 1 >= PITY_MAX; }
function rollGemGrade(){
  S.pity = (S.pity || 0) + 1;
  if (S.pity >= PITY_MAX){ S.pity = 0; return rollGrade(RATE_PITY); }
  return rollGrade(RATE_GEM);
}

/* 🎟 고급 10회 혼합 결제 계획 — 보유 모집권 min(10, tickets)장을 먼저 쓰고, 부족분은 1장당 27보석(10장 270보석과 동일 단가) */
var TICKET_GEM_10_UNIT = 27;
function ticketGem10Plan(){
  var t = Math.max(0, Math.min(10, Math.floor((S && S.tickets) || 0)));
  var needT = 10 - t;
  var gems = needT * TICKET_GEM_10_UNIT;
  var gemsHave = Math.max(0, Math.floor((S && S.gems) || 0));
  return { tickets: t, gems: gems, can: (needT === 0) || (gemsHave >= gems), short: Math.max(0, gems - gemsHave) };
}
/* 고급(보석·모집권) 10회 공통 추첨 — 천장 카운트 + 영웅 이상 1명 보장 */
function _pullGem10Draw(){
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
  return results;
}
/* 모집권 1~9장 + 보석 혼합으로 고급 10회 (예: 모집권 5장 + 135보석) */
function pullMixed10(){
  var plan = ticketGem10Plan();
  if (plan.tickets <= 0) return {ok:false, msg:'모집권이 없습니다'};
  if (!plan.can) return {ok:false, msg:'보석이 부족합니다 (모집권 ' + plan.tickets + '장 사용 시 부족분 ' + fmtExact(plan.gems) + ' 보석 필요 · 보유 ' + fmtExact(S.gems) + ')'};
  S.tickets -= plan.tickets;
  S.gems -= plan.gems;
  var results = _pullGem10Draw();
  saveGame('pull');
  return {ok:true, results:results, cost:plan.gems, ticketsUsed:plan.tickets, gemsUsed:plan.gems, currency:'mixed'};
}
/* 모집권 — 고급 모집(1회 또는 10회)을 보석 없이 사용 (천장 카운트 포함 · 10회는 영웅 이상 1명 보장)
   10회인데 모집권이 10장 미만(1~9장)이면 보유 모집권을 전부 쓰고 부족분만큼만 27보석/장 차감하는 혼합 결제로 이어간다. */
function pullWithTicket(count){
  count = (count === 10) ? 10 : 1;
  if (count === 10 && S.tickets < 10){
    if (S.tickets >= 1) return pullMixed10();
    return {ok:false, msg:'모집권이 부족합니다 (필요 10장 · 보유 ' + fmtExact(S.tickets) + '장)'};
  }
  if (S.tickets < count) return {ok:false, msg:'모집권이 부족합니다 (필요 ' + count + '장 · 보유 ' + fmtExact(S.tickets) + '장)'};
  S.tickets -= count;
  var results;
  if (count === 10){
    results = _pullGem10Draw();
  } else {
    results = [];
    var pityHit = nextPullIsPity();
    var g = rollGemGrade();
    var res = grantHero(randomHeroOfGrade(g));
    if (pityHit) res.pity = true;
    results.push(res);
  }
  saveGame('pull');
  return {ok:true, results:results, cost:count, currency:'ticket'};
}
/* 고급 1회는 모집권 우선, 없으면 30보석. */
function highPull1Plan(){
  var ticket = !!(S && S.tickets >= 1);
  return {mode:ticket?'ticket':'gem', can:ticket || (S && S.gems >= GEM_PULL_COST),
          txt:ticket?'모집권 1장':fmtExact(GEM_PULL_COST)+' 보석'};
}
function pullAutoCost1(){ return S.tickets >= 1 ? pullWithTicket(1) : pullHeroes('gem', 1); }
/* ⚡ 고급 10회 최적 결제 — ① 모집권 10장 ② 모집권 1~9장 + 부족분 보석(27/장) ③ 보석 270 */
function pullAutoCost10(){
  if (S.tickets >= 10) return pullWithTicket(10);
  if (S.tickets > 0) return pullMixed10();
  if (S.gems >= 270) return pullHeroes('gem', 10);
  return {ok:false, msg:'보석이 부족합니다 (고급 10회 270보석 · 모집권 10장 우선)'};
}
/* UI 안내용 — 고급 10회 버튼에 표시할 실제 결제 내용 */
function highPull10Plan(){
  var t = Math.max(0, Math.min(10, Math.floor((S && S.tickets) || 0)));
  var gemsHave = Math.max(0, Math.floor((S && S.gems) || 0));
  if (t >= 10) return { mode:'ticket', tickets:t, gems:0, can:true, txt:'모집권 10장' };
  if (t >= 1){ var g = (10 - t) * TICKET_GEM_10_UNIT; return { mode:'mixed', tickets:t, gems:g, can:(gemsHave >= g), shorts:Math.max(0, g - gemsHave), txt:'모집권 ' + t + '장 + ' + fmtExact(g) + '보석' }; }
  return { mode:'gem', tickets:0, gems:270, can:(gemsHave >= 270), shorts:Math.max(0, 270 - gemsHave), txt:'270 보석' };
}

/* 영혼 파편 10개 → 원하는 용병의 중복 +1 (승급/초월 재료)
   반드시 그 용병과 같은 등급의 영혼 파편(S.souls[grade])만 사용한다. */
function useSoulShard(id){
  var o = S.heroes.owned[id];
  if (!o) return {ok:false, msg:'보유하지 않은 용병입니다'};
  if (o.star >= STAR_MAX) return {ok:false, msg:'이미 초월 MAX 입니다'};
  var hero = HERO_BY_ID[id];
  var grade = hero ? hero.grade : 0;
  var have = soulCount(grade);
  if (have < SOUL_TO_DUP) return {ok:false, msg: soulGradeName(grade) + '이 부족합니다 (' + have + '/' + SOUL_TO_DUP + ')'};
  S.souls[grade] = have - SOUL_TO_DUP;
  o.dup += 1;
  var upgraded = false;
  if (S.autoStar){
    while (o.star < STAR_MAX && !(o.star === 5 && !canTranscend()) && o.dup >= STAR_NEED[o.star]){ o.dup -= STAR_NEED[o.star]; o.star++; upgraded = true; }
  }
  syncUnits(false);
  scheduleSave('soul');
  return {ok:true, dup:o.dup, star:o.star, upgraded:upgraded, grade:grade, left:soulCount(grade)};
}

function pullHeroes(kind, count){
  var isGem = kind === 'gem';
  var cost = isGem ? GEM_PULL_COST * count : (count === 10 ? pullCostGold10() : pullCostGold());
  if (isGem && count === 10) cost = 270;
  if (isGem){
    if (S.gems < cost) return {ok:false, msg:'보석이 부족합니다 (필요 ' + fmtExact(cost) + ')'};
  } else {
    if (S.gold < cost) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmt(cost) + ')'};
  }
  if (isGem) S.gems -= cost; else S.gold -= cost;
  var results = [], gotHigh = false;
  var rates = isGem ? RATE_GEM : RATE_GOLD;
  for (var i = 0; i < count; i++){
    var g, pityHit = false;
    if (isGem){
      /* 고급 모집은 1회마다 천장 카운트 — 100회째 칸은 확정 지급 후 0부터 다시 카운트 */
      pityHit = nextPullIsPity();
      g = rollGemGrade();
    } else {
      g = rollGrade(rates);   /* 일반(골드) 모집은 천장 카운트에 포함하지 않는다 */
    }
    if (g >= 2) gotHigh = true;
    var got = grantHero(randomHeroOfGrade(g));
    if (pityHit) got.pity = true;
    results.push(got);
  }
  /* 보석 10회는 영웅 이상 1명 보장 */
  if (isGem && count === 10 && !gotHigh){
    var idx = Math.floor(Math.random() * results.length);
    var rep = grantHero(randomHeroOfGrade(2));
    results[idx] = rep;
  }
  saveGame('pull');
  return {ok:true, results:results, cost:cost, currency:(isGem ? 'gem' : 'gold')};
}

/* ★ 승급 재료 — 중복 카드 우선 소모, 부족한 1장마다 같은 등급 영혼 파편 SOUL_TO_DUP(10)개로 자동 대체.
   (보유 영웅 카드·상세 모달 어디서든 [★ 승급/초월] 버튼 하나로 처리한다) */
function starUpShardNeed(id){
  var o = S.heroes.owned[id]; if (!o || o.star >= STAR_MAX) return 0;
  var miss = Math.max(0, STAR_NEED[o.star] - o.dup);
  return miss > 0 ? miss * SOUL_TO_DUP : 0;
}
function canStarUp(id){
  var o = S.heroes.owned[id];
  if (!o || o.star >= STAR_MAX) return false;
  if (o.star === 5 && !canTranscend()) return false;
  var need = STAR_NEED[o.star];
  if (o.dup >= need) return true;
  var h = HERO_BY_ID[id];
  return soulCount(h ? h.grade : 0) >= (need - o.dup) * SOUL_TO_DUP;
}
function transcendLocked(id){
  var o = S.heroes.owned[id];
  return !!(o && o.star === 5 && !canTranscend());
}
function doStarUp(id){
  var o = S.heroes.owned[id];
  if (!o || o.star >= STAR_MAX) return {ok:false, msg:'이미 초월 MAX 입니다'};
  if (o.star === 5 && !canTranscend()) return {ok:false, msg:'초월 각성(★6 이상)은 윤회 7회 후 해금됩니다'};
  var hero = HERO_BY_ID[id];
  var grade = hero ? hero.grade : 0;
  var need = STAR_NEED[o.star];
  var usedSouls = 0;
  if (o.dup < need){
    var miss = need - o.dup;
    var shardNeed = miss * SOUL_TO_DUP;
    var have = soulCount(grade);
    if (have < shardNeed) return {ok:false, msg:'중복 카드 또는 ' + soulGradeName(grade) + '이 부족합니다 (중복 ' + o.dup + '/' + need + ' · 파편 ' + have + '/' + shardNeed + ')'};
    S.souls[grade] = have - shardNeed;
    usedSouls = shardNeed;
    o.dup = 0;
  } else {
    o.dup -= need;
  }
  var skBefore = (typeof skillLevelOf === 'function') ? skillLevelOf(id) : 1;
  o.star += 1;
  var skAfter = (typeof skillLevelOf === 'function') ? skillLevelOf(id) : 1;
  if (o.star > 5 && o.star <= STAR_MAX) toast(HERO_BY_ID[id].name + ' 초월 각성 ★' + o.star + '!');
  syncUnits(false);
  scheduleSave('star');
  return {ok:true, star:o.star, usedSouls:usedSouls, soulLeft:soulCount(grade), skillEvolved: skAfter > skBefore, skillLv: skAfter};
}

function doLevelUp(id, mode, stepHint){
  var heroH = HERO_BY_ID[id];
  if (!heroH) return {ok:false, msg:'없는 용병입니다'};
  var role = heroH.role;
  var lv = heroLv(id);
  if (lv >= LV_MAX) return {ok:false, msg:'최고 레벨입니다'};
  if (mode === 'max'){
    /* 현재 골드로 살 수 있는 만큼(또는 LV_MAX 까지) — 견적과 실행이 같은 quoteLevels 를 쓴다 */
    var qm = quoteLevels(id, S.gold, null);
    if (qm.n < 1) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmtGoldText(qm.nextCost) + ')'};
    S.gold -= qm.cost;
    setHeroSlotLv(role, lv + qm.n);
    syncUnits(false);
    scheduleSave('level');
    return {ok:true, n:qm.n, lv:heroLv(id)};
  }
  if (mode === 'adaptive'){
    /* v1.0.17b — 버튼에 찍힌 data-step(N) 을 quoteLevels 로 다시 견적해 실제 비용·상승량을 확정한다.
       · 골드가 그대로면 표시된 N 과 100% 같은 레벨이 오른다.
       · 그 사이 골드가 줄어 N 을 다 못 사면 살 수 있는 만큼만 올리고 부분 실패 토스트를 남긴다(조용한 무반응 금지). */
    var hintA = parseInt(stepHint, 10);
    var want = (hintA > 0) ? Math.min(hintA, Math.max(0, LV_MAX - lv)) : quoteLevels(id, adaptiveBudget('hero'), null).n;
    if (want < 1) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmtGoldText(lvCostAt(id, lv)) + ')'};
    var qa = quoteLevels(id, S.gold, want);
    if (qa.n < 1) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmtGoldText(qa.nextCost) + ')'};
    S.gold -= qa.cost;
    setHeroSlotLv(role, lv + qa.n);
    syncUnits(false);
    scheduleSave('level');
    if (qa.n < want) return {ok:true, n:qa.n, lv:heroLv(id), partial:true, msg:'골드가 부족합니다 — +' + qa.n + '만 강화 (Lv ' + heroLv(id) + ')'};
    return {ok:true, n:qa.n, lv:heroLv(id), step:qa.n};
  }
  var n = mode === '10' ? 10 : (mode === '50' ? 50 : 1);
  if (n > LV_MAX - lv) return {ok:false, msg:'남은 강화 가능 레벨이 부족합니다'};
  var qf = quoteLevels(id, S.gold, n);
  if (qf.n < n) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmtGoldText(lvCostTotal(id, n)) + ')'};
  var before = lv;
  S.gold -= qf.cost;
  setHeroSlotLv(role, lv + qf.n);
  syncUnits(false);
  scheduleSave('level');
  return {ok:true, n:heroLv(id) - before, lv:heroLv(id)};
}

/* ---- 적응형 [+N] 스텝 — v1.0.15l 부터 다시 "1/N 균등 예산(adaptiveUnitStep)으로 지금 골드에서 살 수 있는 최대 개수"로 복구
   (상한: 남은 레벨 = LV_MAX · 유물/궁극기 maxLv clamp, 최소 0).
   · 버튼 숫자 N 은 골드 양에 따라 실시간으로 변하는 반응형 값이며, 클릭 시 버튼에 찍힌 data-step(stepHint)을 그대로 적용한다.
   · 🟡 옐로우닷(ultUpDotReady · relicUpDotReady · heroUpDotReady)만 별도로 "반응형 N >= upgDotStep(lv) (자기 레벨의 15%, 최소 5·최대 10)" 기준으로 판정한다. */
function adaptiveShareDivider(kind){ return kind === 'relic' ? 6 : 3; }
function adaptiveBudget(kind){ return Math.floor((S ? S.gold : 0) / adaptiveShareDivider(kind)); }
function adaptiveUnitStep(kind, id){
  var budget = adaptiveBudget(kind);
  if (kind === 'relic') return relicAffordableWithGold(id, budget);
  if (kind === 'ult') return ultAffordableWithGold(id, budget);
  return lvAffordableWithGold(id, budget);
}
function adaptiveUnitReady(kind, id){ return adaptiveUnitStep(kind, id) >= 1; }
function adaptiveBtnStep(kind, id){
  var remain;
  if (kind === 'relic'){
    if (!RELIC_BY_ID[id]) return 0;
    remain = relicRemain(id);
  } else if (kind === 'ult'){
    if (!ULT_BY_ID[id]) return 0;
    var lvU = Math.max(1, S.ults[id] || 1);
    var mxU = ultMaxLv(id); remain = isFinite(mxU) ? Math.max(0, mxU - lvU) : 9999;
  } else {
    if (!HERO_BY_ID[id]) return 0;
    remain = Math.max(0, LV_MAX - heroLv(id));
  }
  if (remain <= 0) return 0;
  var s = adaptiveUnitStep(kind, id);
  if (!isFinite(s) || s < 0) s = 0;
  return Math.max(0, Math.min(Math.floor(s), remain));
}
/* 지정한 골드 예산으로 살 수 있는 최대 레벨 수 (LV_MAX 상한 · quoteLevels 단일 견적) */
function lvAffordableWithGold(id, gold){
  return quoteLevels(id, gold, null).n;
}
function lvAffordableCount(id){ return lvAffordableWithGold(id, S.gold); }
/* 지정한 골드 예산으로 올릴 수 있는 궁극기 최대 레벨 수 (maxLv 상한) */
function ultAffordableWithGold(id, gold){
  var u = ULT_BY_ID[id];
  if (!u) return 0;
  var lv = S.ults[id] || 1, maxLv = ultMaxLv(id), n = 0, guard = 0;
  while (lv < maxLv && guard < 20000){
    var c = ultCostAtLevel(u, lv);
    if (!isFinite(c) || gold < c) break;
    gold -= c; lv++; n++; guard++;
  }
  return n;
}
function ultAffordableCount(id){ return ultAffordableWithGold(id, S.gold); }
/* 지정한 골드 예산으로 올릴 수 있는 유물 최대 레벨 수 (maxLv 상한) */
function relicAffordableWithGold(id, gold){
  var r = RELIC_BY_ID[id];
  if (!r) return 0;
  var lv = relicLv(id), n = 0, guard = 0;
  while (guard < 20000){
    var c = relicCostAtLevel(r, lv);
    if (!isFinite(c) || gold < c) break;
    gold -= c; lv++; n++; guard++;
  }
  return n;
}
function relicAffordableCount(id){ return relicAffordableWithGold(id, S.gold); }

/* ---- 영웅 레벨 초기화 — 1 → 현재 레벨까지 투자한 골드를 100% 환급 ---- */
function heroRefundGold(id){
  var h = HERO_BY_ID[id];
  if (!h) return 0;
  var lv = heroLv(id), total = 0;
  for (var l = 1; l < lv; l++){
    total += Math.ceil(LV_COST_BASE * Math.pow(LV_COST_G, l - 1) * (1 + 0.55 * h.grade));
  }
  return total;
}
function canResetHero(id){
  var o = S.heroes.owned[id];
  return !!(o && heroLv(id) > 1);
}
function doResetHero(id){
  var o = S.heroes.owned[id];
  var hh = HERO_BY_ID[id];
  if (!o || !hh) return {ok:false, msg:'보유하지 않은 용병입니다'};
  var curLv = heroLv(id);
  if (curLv <= 1) return {ok:false, msg:'이미 Lv 1입니다'};
  var refund = heroRefundGold(id);
  var before = curLv;
  setHeroSlotLv(hh.role, 1);   /* v1.0.15k — 슬롯 레벨 초기화 (역할 슬롯 공유) */
  S.gold += refund;
  syncUnits(false);
  saveGame('resethero');
  return {ok:true, refund:refund, lv:1, before:before};
}

function deployHero(id){
  var h = HERO_BY_ID[id];
  if (!h) return {ok:false, msg:'없는 용병입니다'};
  if (!S.heroes.owned[id]) return {ok:false, msg:'아직 보유하지 않은 용병입니다'};
  S.heroes.party[h.role] = id;
  buildUnits(true);
  saveGame('deploy');
  return {ok:true};
}

/* ---- 유물 구매 ---- */
function buyRelic(id, mode, stepHint){
  var r = RELIC_BY_ID[id];
  if (!r) return {ok:false, msg:'없는 유물입니다'};
  if (!isFinite(relicCostAtLevel(r, relicLv(id)))) return {ok:false, msg:'이미 최대 레벨(MAX)입니다', maxed:true};
  var bought = 0;
  if (mode === 'adaptive'){
    /* v1.0.15k~l — [xN] 반응형(1/N 균등 예산) · 버튼에 찍힌 data-step 우선 사용으로 표기·적용량 100% 동기화 */
    var hintR = parseInt(stepHint, 10);
    var stepR = (hintR > 0) ? Math.min(hintR, Math.max(1, relicRemain(id))) : adaptiveBtnStep('relic', id);
    if (stepR < 1) return {ok:false, msg:'골드가 부족합니다 (균등 강화 예산 부족 · 필요 ' + fmtGoldText(relicCostTotal(id, 1)) + ')'};
    var nR = Math.min(stepR, relicRemain(id));
    var totalR = relicCostTotal(id, nR);
    if (!isFinite(totalR) || S.gold < totalR) return {ok:false, msg:'골드가 부족합니다 (균등 강화 예산 부족 · 필요 ' + fmtGoldText(totalR) + ')'};
    S.gold -= totalR; S.relics[id] = relicLv(id) + nR; bought = nR;
  } else if (mode === 'max'){
    /* 현재 골드로 살 수 있는 최대치까지 (상한 없는 유물은 골드가 닳을 때까지 계속) */
    var guard = 0;
    while (guard < 10000){
      var c = relicCost(id);
      if (!isFinite(c) || S.gold < c) break;
      S.gold -= c; S.relics[id] = relicLv(id) + 1; bought++; guard++;
    }
  } else {
    var want = mode === '10' ? 10 : (mode === '50' ? 50 : 1);
    if (want > relicRemain(id)) return {ok:false, msg:'남은 강화 가능 레벨이 부족합니다'};
    var n = want;
    var total = relicCostTotal(id, n);
    if (!isFinite(total) || S.gold < total) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmt(total) + ')'};
    S.gold -= total; S.relics[id] = relicLv(id) + n; bought = n;
  }
  if (!bought) return {ok:false, msg:'골드가 부족합니다'};
  syncUnits(false);
  scheduleSave('relic');
  return {ok:true, n:bought, lv:relicLv(id), maxed:relicMaxed(id), awakenLv:relicAwakenLv(id)};
}

/* ---- 궁극기 강화 · upUlt(id, count) — count 1 / 10 / 'max' ---- */
function upUlt(id, count, stepHint){
  var u = ULT_BY_ID[id];
  if (!u) return {ok:false, msg:'없는 스킬입니다'};
  var lv = S.ults[id] || 1;
  var maxLv = ultMaxLv(id);
  if (lv >= maxLv) return {ok:false, msg:'이미 최대 레벨(MAX)입니다', maxed:true};
  var bought = 0;
  if (count === 'adaptive'){
    /* v1.0.15k~l — [+N] 반응형(1/N 균등 예산) · 버튼에 찍힌 data-step 우선 사용으로 표기·적용량 100% 동기화 */
    var hintU = parseInt(stepHint, 10);
    var remainU = isFinite(maxLv) ? Math.max(0, maxLv - lv) : 9999;
    var stepU = (hintU > 0) ? Math.min(hintU, Math.max(1, remainU)) : adaptiveBtnStep('ult', id);
    if (stepU < 1) return {ok:false, msg:'골드가 부족합니다 (균등 강화 예산 부족 · 필요 ' + fmtGoldText(ultCostTotal(id, 1)) + ')'};
    var nU = Math.min(stepU, maxLv - lv);
    var totalU = ultCostTotal(id, nU);
    if (!isFinite(totalU) || S.gold < totalU) return {ok:false, msg:'골드가 부족합니다 (균등 강화 예산 부족 · 필요 ' + fmtGoldText(totalU) + ')'};
    S.gold -= totalU; S.ults[id] = lv + nU; bought = nU;
  } else if (count === 'max'){
    /* 현재 골드로 올릴 수 있는 만큼 (상한이 있는 스킬은 상한까지) */
    var guard = 0;
    while ((S.ults[id] || 1) < maxLv && guard < 10000){
      var c = ultCost(id);
      if (!isFinite(c) || S.gold < c) break;
      S.gold -= c; S.ults[id] = (S.ults[id] || 1) + 1; bought++; guard++;
    }
    if (!bought) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmt(ultCost(id)) + ')'};
  } else {
    var want = parseInt(count, 10);
    if (!(want > 0)) want = 1;
    if (want > maxLv - lv) return {ok:false, msg:'남은 강화 가능 레벨이 부족합니다'};
    var n = want;
    var total = ultCostTotal(id, n);
    if (!isFinite(total) || S.gold < total) return {ok:false, msg:'골드가 부족합니다 (필요 ' + fmt(total) + ')'};
    S.gold -= total;
    S.ults[id] = lv + n;
    bought = n;
  }
  /* +10 · MAX 대량 강화는 즉시 저장, 연타하는 +1 · 적응형은 280ms 디바운스 */
  var bulkUlt = (count === 'max') || ((parseInt(count, 10) || 1) > 1);
  if (bulkUlt) saveGame('ult'); else scheduleSave('ult');
  return {ok:true, n:bought, lv:S.ults[id], maxed:S.ults[id] >= maxLv};
}
/* 기존 호출 호환 — 1레벨 강화 */
function upgradeUlt(id){ return upUlt(id, 1); }

/* ---- 윤회(환생) ---- */
function rebirthMedals(){
  if (S.maxStage < REBIRTH_MIN) return 0;
  return Math.max(1, Math.floor(Math.pow(S.maxStage / 10, 1.35)));
}
/* 대원정의 축복(환생 55회) — 윤회 훈장 획득 +30% */
function rebirthMedalGain(){
  var m = rebirthMedals();
  if (m <= 0) return 0;
  return hasUnlock('grandbless') ? Math.ceil(m * 1.3) : m;
}
function maxStageForMedals(m){ return Math.floor(10 * Math.pow(m, 1 / 1.35)); }
function canRebirth(){ return S.maxStage >= REBIRTH_MIN; }

/* 전멸·보스 실패 시 윤회 안내 — canRebirth()(Stage 30 도달) 이후에는 스테이지 번호 제한 없이
   '원정에서 윤회해 영구 성장(훈장)을 챙기라'는 안내를 띄운다.
   30초 쿨다운으로 전멸·보스 실패가 이어져도 같은 안내가 매번 스팸처럼 뜨지 않게 한다. */
var REBIRTH_TIP_CD = 30000;
var _rebirthTipAt = 0;
function rebirthGuideTip(){
  return '벽에 막혔다면 원정에서 윤회하십시오! (예상 훈장 +' + rebirthMedalGain() + ')';
}
/* 쿨다운 중이면 빈 문자열, 안내를 띄울 수 있으면 문구를 돌려주고 쿨다운을 시작한다 */
function takeRebirthGuideTip(){
  if (!canRebirth()) return '';
  var now = nowMs();
  if (now - _rebirthTipAt < REBIRTH_TIP_CD) return '';
  _rebirthTipAt = now;
  return rebirthGuideTip();
}

/* 시작 스테이지 — 쾌속 스타트(1회) Stage 3 · 특성 단련(12회) +5 → Stage 8 */
function fastStartStage(){ return 1 + (hasUnlock('fast') ? 2 : 0) + (hasUnlock('talent2') ? 5 : 0); }
/* 윤회 시작 골드 — 직전 최고 스테이지(maxStage)의 일반 몹 골드 × 0.5 × (1 + 0.25 × (윤회 횟수 - 1)).
   Stage 30 1회 윤회 ≈ 54,700 G (파티 Lv 20 안팎 즉시 육성) · Stage 45 2회 윤회 ≈ 195만 G (Stage 30+ 골드 감쇠 반영)
   공식의 적 골드는 종류 배율을 뺀 일반 몹 기준이라 보스/중간보스 스테이지에서 윤회해도 값이 출렁이지 않는다.
   0윤회 첫 플레이(쾌속 스타트 해금 전)는 기존과 동일하게 0. */
/* v1.0.17 ⚖️ 210층+ 동적 상한 — 기존 상한 발동 기준은 baseEnemyGold 단독이 아니라
   fastStartGold() 의 cap 적용 직전 값 ceil(stageGold × 0.5 × rbMul) 이다.
   · 209층 이하(및 210층): cap = 1e25 → min(직전 값, 1e25) 로 기존과 100% 동일 (불연속 점프 0).
   · 211층 이상: cap = 1e25 × 1.05^(최고층 - 210) — 무제한 지수 해제가 아닌 완만한 상한.
   · NaN · Infinity · 음수 입력은 Number.isFinite fallback, 결과는 0 ~ 1e100 JS 안전 범위. */
function fastStartGoldCap(ms){
  ms = Math.floor(safeNum(ms, 0));
  if (!(ms > FAST_START_DYN_FROM)) return FAST_START_GOLD_CAP;
  var over = ms - FAST_START_DYN_FROM;
  if (over > 4000) return FAST_START_SAFE_MAX;            /* pow 오버플로 방지 */
  var cap = FAST_START_GOLD_CAP * Math.pow(FAST_START_DYN_GROW, over);
  if (!Number.isFinite(cap) || cap < FAST_START_GOLD_CAP) return FAST_START_GOLD_CAP;
  return Math.min(cap, FAST_START_SAFE_MAX);
}
function fastStartGoldAt(rawMax, rb){
  rb = Math.max(0, Math.floor(safeNum(rb, 0)));
  if (rb === 0 || !hasUnlock('fast')) return 0;
  rawMax = Math.floor(safeNum(rawMax, 0));
  /* 209층 이하: ms = max(30, min(maxStage, 240)) 로 기존과 완전 동일.
     210층+: ms = max(30, maxStage) — cap(1.05^층) 이 먼저 걸리므로 원값 단계 상한(240)은 더 이상 필요 없다. */
  var ms = Math.max(REBIRTH_MIN, rawMax <= FAST_START_DYN_FROM ? Math.min(rawMax, FAST_START_MAX_STAGE) : rawMax);
  if (ms > FAST_START_STAGE_SAFE) ms = FAST_START_STAGE_SAFE;
  var stageGold = safeNum(baseEnemyGold(ms), 0);
  if (!Number.isFinite(stageGold) || !(stageGold > 0)) return 0;
  var rbMul = Math.min(1 + 0.25 * (rb - 1), FAST_START_RB_MUL_CAP);
  var g = Math.ceil(stageGold * 0.5 * rbMul);
  if (!Number.isFinite(g) || !(g > 0)) return 0;
  var out = Math.min(g, fastStartGoldCap(rawMax));
  if (!Number.isFinite(out) || !(out > 0)) return 0;
  return Math.min(out, FAST_START_SAFE_MAX);
}
function fastStartGold(){
  var rb = Math.max(0, Math.floor(safeNum(S && S.rebirths, 0)));
  if (rb === 0 || !hasUnlock('fast')) return 0;
  /* v1.0.17b — 시작 골드 = max(이번 회차 S.maxStage 기준, 통산 최고층 기준의 50% 하한)
     · 통산 최고층(lifetimeMaxStage) 기준 금액의 절반을 하한으로 보장해 실수로 낮은 층에서 윤회해도 회복 가능.
     · 회차 최고층이 통산 최고층과 같으면 하한이 본값을 넘지 않아 기존과 100% 동일하다. */
  var runG = fastStartGoldAt(S && S.maxStage, rb);
  var lifeG = fastStartGoldAt(S && S.lifetimeMaxStage, rb);
  var floorG = (Number.isFinite(lifeG) && lifeG > 0) ? Math.ceil(lifeG * 0.5) : 0;
  if (!Number.isFinite(floorG) || !(floorG > 0)) floorG = 0;
  if (floorG > FAST_START_SAFE_MAX) floorG = FAST_START_SAFE_MAX;
  var out = Math.max(Number.isFinite(runG) ? runG : 0, floorG);
  if (!Number.isFinite(out) || !(out > 0)) return 0;
  return Math.min(out, FAST_START_SAFE_MAX);
}
/* v1.0.17 — 시작 골드 적용값: NaN/Infinity/음수 fallback + JS 안전 상한 1e100 */
function safeStartGoldValue(v){
  var g = Number(v);
  if (!Number.isFinite(g) || !(g > 0)) return 0;
  g = Math.floor(g);
  return Math.min(g, FAST_START_SAFE_MAX);
}
/* v1.0.17 — 보유 골드에 가산할 때도 NaN/Infinity/음수 방지 + 안전 상한 (v1.1.0b: 최종 상한을 WALLET_GOLD_SAFE_MAX=1e250 로 변경 · 윤회 시작골드 상한 FAST_START_SAFE_MAX 는 그대로) */
function goldSafeAdd(base, add){
  var a = (typeof base === 'number' && Number.isFinite(base) && base > 0) ? base : 0;
  var b = (typeof add === 'number' && Number.isFinite(add) && add > 0) ? add : 0;
  var s = a + b;
  var cap = (typeof WALLET_GOLD_SAFE_MAX === 'number' && WALLET_GOLD_SAFE_MAX > 0) ? WALLET_GOLD_SAFE_MAX : FAST_START_SAFE_MAX;
  if (!Number.isFinite(s) || s > cap) s = cap;
  if (!(s > 0)) s = 0;
  return s;
}

/* v1.0.17b — 통산 최고층(lifetimeMaxStage) 동기화: 회차별 S.maxStage 와 비교해 더 높은 값으로만 올린다.
   · doRebirth() 초기화 직전 · 스테이지 돌파(maxStage 상승) 직후 · dev 패널 이동 시 호출.
   · 시작 골드 50% 하한(fastStartGold) · 메아리 80% 종료 층수(echoPrevMax) · 윤회 경고가 이 값을 쓴다. */
function lifetimeMaxStageSync(){
  if (typeof S === 'undefined' || !S) return 0;
  var cur = Math.floor(safeNum(S.lifetimeMaxStage, 0));
  var ms = Math.floor(safeNum(S.maxStage, 0));
  var v = Math.max(cur > 0 ? cur : 0, ms > 0 ? ms : 0);
  if (v > LIFETIME_MAX_STAGE_CAP) v = LIFETIME_MAX_STAGE_CAP;
  S.lifetimeMaxStage = v;
  return v;
}

/* ===== ⚡ v1.0.17 전생의 메아리 (메아리 2× 가속) =====
   윤회 직후 통산 최고층(S.lifetimeMaxStage · 옛 저장은 S.echoMaxStage)의 80%(floor(prevMax × 0.8)) 미만 일반층에서
   적·아군의 이동·공격 타이머와 층 전환 대기(spawnT)만 ECHO_SPEED_MUL(2)배속한다.
   · 보스전 · 중간보스전 · 던전: 1배속 (가속 제외)
   · 스킬 쿨다운(B.cd · skAt) · 궁극기 · 보스 제한시간 · DPS 미터 · 오프라인 보상: 실제 시간(1배) 그대로
   · 보상(골드 · 재료 · 처치 · 마일스톤)은 기존과 100% 동일 — 1층씩 정상 처리(건너뛰기 없음) */
function echoPrefOn(){
  try { return localStorage.getItem(ECHO_PREF_KEY) !== '0'; } catch (e) { return true; }
}
function echoSetPref(on){
  try { localStorage.setItem(ECHO_PREF_KEY, on ? '1' : '0'); } catch (e) {}
  return !!on;
}
function echoPrevMax(){
  /* v1.0.17b — 메아리 기준층을 통산 최고층(lifetimeMaxStage)으로 통일.
     → 540층을 찍은 유저가 120층에서 실수 윤회해도 floor(540 × 0.8) = 432층까지 메아리 2× 유지.
     · 옛 저장 호환을 위해 echoMaxStage 와 높은 쪽을 쓴다(loadGame 보정으로 보통 lifetimeMaxStage ≥ echoMaxStage). */
  var life = Math.max(0, Math.floor(safeNum(S && S.lifetimeMaxStage, 0)));
  var echo = Math.max(0, Math.floor(safeNum(S && S.echoMaxStage, 0)));
  return Math.max(life, echo);
}
/* 80% 목표층 floor(직전 최고층 × 0.8) — 이 층에 닿으면 가속 종료 (활성 구간: stage < 이 값) */
function echoLimitStage(){
  var m = echoPrevMax();
  if (!(m > 1)) return 0;
  var lim = Math.floor(m * ECHO_END_PCT);
  if (!Number.isFinite(lim) || lim < 0) return 0;
  return lim;
}
function echoInRange(){
  if (!S) return false;
  var lim = echoLimitStage();
  if (lim <= 1) return false;
  var st = Math.floor(safeNum(S.stage, 1));
  return st >= 1 && st < lim;
}
function echoBossLike(){
  if (!B) return false;
  if (B.boss) return true;
  return B.kind === 'mid' || B.kind === 'boss';
}
/* 지금 이 틱이 2배속 대상인지 — 토글 ON · 80% 구간 안 · 보스/중간보스 아님 · 던전 아님 */
function echoSpeedOn(){
  if (!S || !B) return false;
  if (!echoInRange()) return false;
  if (!echoPrefOn()) return false;
  if (B.dungeon) return false;
  if (echoBossLike()) return false;
  return true;
}
/* 아레나 ⚡ 배지 토글 클릭 */
function echoToggleClick(){
  var now = echoSetPref(!echoPrefOn());
  if (typeof toast === 'function'){
    if (now) toast(echoInRange() && echoBossLike() ? '⚡ 메아리 2× ON — 보스전은 1배속' : '⚡ 메아리 2× ON');
    else toast('메아리 2× OFF · 정상 속도');
  }
  if (typeof echoSyncUi === 'function') echoSyncUi(true);
  return now;
}

function doRebirth(){
  if (!canRebirth()) return {ok:false, msg:'Stage ' + REBIRTH_MIN + ' 이상에서만 윤회할 수 있습니다'};
  if (B.dungeon) return {ok:false, msg:'던전 전투 중에는 윤회할 수 없습니다'};
  /* 🏅 v1.0.17b — 윤회 초기화 전에 통산 최고층을 먼저 갱신(이번 회차 maxStage 보존) */
  lifetimeMaxStageSync();
  var gain = rebirthMedalGain();
  var beforeRebirths = S.rebirths || 0;
  var beforeUnlocks = {};
  for (var ui = 0; ui < REBIRTH_UNLOCKS.length; ui++) beforeUnlocks[REBIRTH_UNLOCKS[ui].id] = hasUnlock(REBIRTH_UNLOCKS[ui].id);
  S.medals += gain;
  S.medalTotal = (S.medalTotal != null ? S.medalTotal : 0) + gain;
  S.rebirths = beforeRebirths + 1;
  /* 귀속 성물 소환 — 윤회마다 1종 추첨: 신규면 해금·장착, 보유 중이면 Lv+1 영구 강화 */
  var relicGain = grantSanctum(rollSanctum());
  /* 영구 귀속: 보유 영웅(보유·성급·중복)·성물·특성·훈장(보유·누적)·해금 특전·보석·모집권·영혼 파편·던전 Tier·최초 돌파 기록·설정.
     초기화: 모든 보유 영웅의 레벨(→1)·유물 6종 레벨(→0)·궁극기 3종 레벨(→1)·현재 스테이지(해금 시 시작 스테이지로)
     · 이번 회차 골드·기록(maxStage). */
  var heroLvReset = 0;
  ROLE_ORDER.forEach(function(role){
    if (heroSlotLv(role) !== 1) heroLvReset++;
  });
  S.slotLv = {tank:1, dealer:1, healer:1};   /* v1.0.15k — 윤회 시 슬롯 레벨 3개 모두 1로 초기화 */
  for (var hid in S.heroes.owned){
    if (!Object.prototype.hasOwnProperty.call(S.heroes.owned, hid)) continue;
    S.heroes.owned[hid].lv = 1;             /* 옛 구조 호환 필드도 1 로 정리 */
  }
  for (var ri = 0; ri < RELICS.length; ri++) S.relics[RELICS[ri].id] = 0;
  for (var ui2 = 0; ui2 < ULTS.length; ui2++) S.ults[ULTS[ui2].id] = 1;
  S.gold = safeStartGoldValue(fastStartGold());
  /* ⚡ v1.0.17 / v1.0.17b — 전생의 메아리 기준층: 직전 윤회 전 최고층을 윤회 시 1회 고정 저장(참고용).
     v1.0.17b 부터 2× 종료 층수는 통산 최고층(lifetimeMaxStage)의 80% 기준(echoPrevMax)이다. */
  var __echoPrev = Math.max(0, Math.floor(safeNum(S.maxStage, 0)));
  S.echoMaxStage = (__echoPrev > 1) ? Math.min(__echoPrev, ECHO_MAX_STAGE_CAP) : 0;
  S.stage = fastStartStage();
  S.maxStage = S.stage;
  S.hold = false; S.bossFail = 0;
  S.runMilestones = {};   /* v1.0.15c — 새 회차: 이미 돌파한 5·10·15… 재도달 시 골드만 다시 받도록 초기화 */
  B.cd = {shield:0, meteor:0, heal:0};
  B.dungeon = null;
  if (typeof resetBattleBuffs === 'function') resetBattleBuffs();
  buildUnits(true);
  startStage(S.stage);
  saveGame('rebirth');
  var newly = [];
  for (var i = 0; i < REBIRTH_UNLOCKS.length; i++){
    var nu = REBIRTH_UNLOCKS[i];
    if (!beforeUnlocks[nu.id] && hasUnlock(nu.id)) newly.push(nu);
  }
  /* 🏆 v1.0.17 후보 — 윤회 완료(윤회 횟수 증가) 직후 랭킹 기록 변경 알림 (45-rank.js · 웹 전용) */
  if (typeof rankRecordChanged === 'function' && S.rebirths > beforeRebirths) rankRecordChanged(S);
  return {ok:true, medals:gain, total:S.medals, startStage:S.stage, gold:S.gold, unlocked:newly, relic:relicGain, heroLvReset:heroLvReset};
}

/* ---- 스테이지 최초 돌파 마일스톤 보상 ----
   중간보스(5·15·25…)와 챕터 대보스(10·20·30…)를 밀 때마다 10연차 맛을 볼 수 있게 넉넉히 지급한다.
   · 순환 번호 c = floor((stage - 1) / 60)  (제1순환 Stage 1~60 → 0 · 제2순환 61~120 → 1 · 제3순환 121~180 → 2 …)
   · 중간보스(!isChapter) : 모집권 3 + c 장 + 보석 + 골드 (상한 없음)
   · 메인보스(isChapter) : 모집권 10 + 2c 장(고급 10연차) + 보석 + 골드 (상한 없음)
   · 60층 경계(60·120·180…) : 모집권 10 + 5 × (stage / 60) 장 (15·20·25…) — 위 값 대신 적용
   · 25스테이지 배수(25·50·75…)는 추가 모집권 +3장 · 보석 1.5배 */
function milestoneReward(stage){
  stage = Math.floor(stage);
  if (stage < 5 || stage % 5 !== 0) return null;
  var chapter = Math.floor(stage / 10);
  var isChapter = stage % 10 === 0;
  var gems = isChapter ? (60 + chapter * 12) : (12 + chapter * 4);   /* v1.1.0 — 챕터 대보스(10·20·30…) 보석 상향: 30+챕터×8 → 60+챕터×12 (중간보스·25배수 1.5배 수식은 현행 유지) */
  var gold = Math.ceil(enemyStats(stage).gold * (isChapter ? 100 : 60) * goldMul());
  /* v1.0.15n — 순환별 모집권 상향: 중간 3 + c · 메인 10 + 2c (c = 순환 인덱스, 상한 없음) */
  var cycleIdx = Math.floor((stage - 1) / 60);
  var tickets = isChapter ? (10 + 2 * cycleIdx) : (3 + cycleIdx);
  /* v1.0.15g — 60층 경계 보상: Stage 60(제2 순환) 15장 · Stage 120(제3 순환) 20장 (이후 60층마다 +5장 · 10 + 5 × stage/60) */
  if (isChapter && stage >= 60 && stage % 60 === 0) tickets = 10 + 5 * Math.floor(stage / 60);
  if (stage % 25 === 0){ tickets += 3; gems = Math.ceil(gems * 1.5); }
  return {stage:stage, kind:isChapter ? 'chapter' : 'mid', gems:gems, gold:gold, tickets:tickets, modal:isChapter};
}
/* v1.0.15c — 윤회 역체감 해결: 이미 최초 돌파한 마일스톤(5·10·15…)도 윤회 후 다시 도달하면
   골드 보상만 100% 재지급한다(보석·모집권은 최초 1회만 — 인플레/어뷰징 차단).
   회차 내 중복 수령은 S.runMilestones 로 막고 doRebirth() 에서 초기화한다. */
function claimMilestone(stage){
  stage = Math.floor(stage);
  var rw = milestoneReward(stage);
  if (!rw) return null;
  if (stage <= (S.mile || 0)){
    if (Math.floor(S.rebirths || 0) <= 0) return null;                 /* 0회차 재돌파는 기존처럼 지급 없음 */
    if (!S.runMilestones || typeof S.runMilestones !== 'object') S.runMilestones = {};
    if (S.runMilestones[stage]) return null;                           /* 이번 회차 이미 재수령 */
    S.runMilestones[stage] = 1;
    rw.gems = 0; rw.tickets = 0; rw.modal = false; rw.goldOnly = true;  /* 골드만 재지급 · 모달 없이 토스트 */
    S.gold += rw.gold; S.totalGold += rw.gold;
    return rw;
  }
  rw.gems = Math.ceil(rw.gems * gemMul());
  S.mile = stage;
  if (!S.runMilestones || typeof S.runMilestones !== 'object') S.runMilestones = {};
  S.runMilestones[stage] = 1;
  S.gems += rw.gems;
  S.gold += rw.gold; S.totalGold += rw.gold;
  S.tickets += rw.tickets;
  return rw;
}
function nextMilestoneStage(){ return (Math.floor((S.mile || 0) / 5) + 1) * 5; }

/* ===== v1.1.0 — 10층 단위 마일스톤 보석 상향 · 기존 유저 차액 1회 소급 =====
   챕터 대보스(isChapter, 10·20·30…) 보석만 30+챕터×8 → 60+챕터×12 로 올렸고(25배수 1.5배 유지 · 중간보스 현행 유지).
   기존 세이브가 이미 수행한 10층 단위 기록(mile 아래 10의 배수)의 구/신 보석 차액 합계를 최초 1회만 자동 지급한다.
   · 지급액: isChapter 건별 newGems - oldGems 합계(25배수 1.5배 반영 · gemMul 미적용 · 보석 상한 없음)
   · 완료 플래그 S.mileGemV110 은 지급과 같은 cg:stats 키에 저장되어 재접속·재로드 중복 지급을 막는다. */
function mileChapterGemsOld(stage){
  var chapter = Math.floor(stage / 10);
  var g = 30 + chapter * 8;
  if (stage % 25 === 0) g = Math.ceil(g * 1.5);
  return g;
}
function mileChapterGemsNew(stage){
  var chapter = Math.floor(stage / 10);
  var g = 60 + chapter * 12;
  if (stage % 25 === 0) g = Math.ceil(g * 1.5);
  return g;
}
function mileGemRetroDiff(mile){
  var total = 0, m = Math.floor(Math.max(0, safeNum(mile, 0))), s;
  for (s = 10; s <= m; s += 10) total += Math.max(0, mileChapterGemsNew(s) - mileChapterGemsOld(s));
  return total;
}
function applyMileGemV110Retro(){
  if (!S || S.mileGemV110) return 0;
  S.mileGemV110 = true;                         /* 차액이 없어도 재처리하지 않도록 이번 처리에서 플래그 고정 */
  var diff = mileGemRetroDiff(S.mile);
  if (diff > 0){
    S.gems += diff;
    S._mileGemRetro = diff;                    /* 세션 1회 토스트용(저장 안 함) */
    S._mileGemRetroMile = Math.floor(Math.max(0, safeNum(S.mile, 0)) / 10) * 10;
  }
  return diff;
}

/* ---- 던전 미니 전투: 보석 광산 · 황금 유적 ---- */
function dungeonReady(){ return nowMs() - (S.dungeonAt || 0) >= DUNGEON_CD; }
/* 보상은 10분 쿨타임 기준 — 기존 30분 보상의 35% (DUNGEON_REWARD_SCALE)
   · 황금 유적(골드): Tier 당 1.38배 복리 (DUNGEON_TIER_REWARD — 불변)
   · 보석 광산(보석): v1.0.7 Tier 선형 배율 1 + 0.72 × (Tier - 1) (기준값 × 배율, 황금 Tier와 분리) */
function dungeonGold(){
  /* 윤회 직후처럼 현재 스테이지가 내려가 있어도 직전 최고 스테이지의 60% 를 바닥으로 보장
     (예: 윤회 직후 Stage 1 이어도 maxStage 60 이면 36스테이지 기준 골드) */
  var effStage = Math.max(S.stage, Math.floor((S.maxStage || 0) * 0.6));
  return Math.ceil(enemyStats(effStage).gold * 300 * goldMul() * DUNGEON_REWARD_PCT / 100);
}
/* 황금 유적은 골드 전용 던전 — 보석 보상은 0.
   예전에 황금 유적이 주던 보석(dungeonGems)은 보석 광산 보상으로 합산한다. */
function dungeonGems(){ return Math.ceil((30 + Math.floor(S.stage / 10) * 10) * DUNGEON_REWARD_PCT / 100); }
function gemMineReady(){ return nowMs() - (S.gemMineAt || 0) >= GEM_MINE_CD; }
function gemMineGems(){ return Math.ceil((60 + Math.floor(S.maxStage / 5) * 16) * DUNGEON_REWARD_PCT / 100); }
/* v1.0.7 보석 광산 — 스테이지 비례 기본값(광산 + 황금 유적 보석 몫) × Tier 선형 배율.
   예전처럼 황금 Tier 배율을 따로 곱하지 않는다(이중 폭주 제거 · 황금 유적 골드 곡선은 불변). */
function gemMineRewardAtTier(tier){
  return Math.ceil((gemMineGems() + dungeonGems()) * gemMineTierMul(tier));
}
function gemMineRewardGems(){
  return gemMineRewardAtTier(dungeonTier('gem'));
}

/* ---- 던전 단계(Tier) ---- */
function dungeonTier(kind){ return (S.dgTier && S.dgTier[kind]) || 1; }        /* 최고 해금 Tier (불변 · 해금 조건 판정에 사용) */
/* v1.0.15b — 현재 선택된 입장 Tier (1 ~ 최고 해금 Tier). 카드의 < > 버튼으로 내리고 올린다. */
function dungeonSelTier(kind){
  var max = dungeonTier(kind);
  var v = (S && S.dgSelTier && S.dgSelTier[kind] != null) ? Math.floor(safeNum(S.dgSelTier[kind], max)) : max;
  return clamp(v, 1, max);
}
function dungeonSetSelTier(kind, tier){
  if (kind !== 'gem' && kind !== 'gold') return 0;
  var max = dungeonTier(kind);
  var v = clamp(Math.floor(safeNum(tier, max)), 1, max);
  if (!S.dgSelTier) S.dgSelTier = {gem: dungeonTier('gem'), gold: dungeonTier('gold')};
  if (S.dgSelTier[kind] !== v){ S.dgSelTier[kind] = v; scheduleSave('dungeon-tier'); }
  return v;
}
function dungeonTierRewardMul(tier){ return Math.pow(DUNGEON_TIER_REWARD, Math.max(0, tier - 1)); }        /* 황금 유적(골드) 보상 배율 — 불변 */
function gemMineTierMul(tier){ return 1 + GEM_MINE_TIER_GROW * Math.max(0, tier - 1); }                       /* 보석 광산(보석) 보상 배율 (선형) */
function dungeonTierHpMul(tier){ return Math.pow(DUNGEON_TIER_HP, Math.max(0, tier - 1)); }                  /* 던전 Tier HP 배율 — 황금 유적·보석 광산 공통 (v1.0.8) */
function dungeonTierLocked(tier){ return tier >= 2 && (S.rebirths || 0) < DUNGEON_TIER_REBIRTH; }
function dungeonGoldRewardAtTier(tier){ return Math.ceil(dungeonGold() * dungeonTierRewardMul(tier)); }
/* 카드 미리보기 · 입장은 선택 Tier(dungeonSelTier)를 따른다 */
function dungeonRewardPreview(kind){
  var tier = dungeonSelTier(kind);
  if (kind === 'gold') return {tier:tier, gold:dungeonGoldRewardAtTier(tier), gems:0};
  return {tier:tier, gold:0, gems:gemMineRewardAtTier(tier)};
}
/* 원정 카드의 다음 Tier 안내 문구 — 보석 광산은 금액·증가율, 황금 유적은 기존 1.38배 표기 */
function gemMineNextTierText(tier){
  return 'Tier ' + tier + ' 해금 · 보상 ' + fmtExact(gemMineRewardAtTier(tier)) + ' 보석 (+' +
    Math.round((gemMineTierMul(tier) / gemMineTierMul(Math.max(1, tier - 1)) - 1) * 100) + '%)';
}

/* ===== 7일 순환 출석체크 =====
   attDay 0~6 = 오늘 받을 차례(0=1일차 … 6=7일차), attLast = 마지막 수령 로컬 날짜('YYYY-MM-DD').
   7일차를 받으면 다음 날 1일차로 다시 순환한다. 1일차 보석(≥300)으로 첫 10연차를 시동한다. */
function todayStr(){
  var d = new Date();
  var m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}
function attendanceClaimedToday(){ return !!S && S.attLast === todayStr(); }
function attendancePendingToday(){ return !!S && S.attLast !== todayStr(); }
function attendanceDayIndex(){
  var n = Math.floor(safeNum(S && S.attDay, 0));
  return ((n % 7) + 7) % 7;
}
/* 7일차 전설/신화 확정 확률 — 신화 5%, 전설 95% */
var ATT_MYTHIC_RATE = 0.05;
/* 출석 보상 기준값 — 실제 내 던전 1판 보상 기준 (던전 Tier 배율·성물 배율 반영).
   보석은 gemMineRewardGems()(보석 광산 1판 보상), 골드는 dungeonRewardPreview('gold').gold(황금 유적 1판 보상).
   1·3·5·7일차 보석은 0.5 → 0.7 → 0.9 → 1.2배, 2·4·6일차 골드는 0.5 → 0.8 → 1.0배 —
   상한 캡 없이 최소 보장 + 순수 내 던전 1판 비례 우상향(던전 1판 안팎의 체감). */
function attendanceBaseGems(){
  return gemMineRewardGems();
}
function attendanceBaseGold(){
  return dungeonGoldRewardAtTier(dungeonTier('gold'));      /* v1.0.15b — 출석 보상 기준은 최고 해금 Tier (선택 Tier 에 흔들리지 않음) */
}
function attendanceRewardFor(dayIdx){
  var d = ((Math.floor(dayIdx || 0) % 7) + 7) % 7;
  var g = gemMineRewardGems();
  var dg = dungeonGoldRewardAtTier(dungeonTier('gold'));
  if (d === 0) return {gems: Math.max(300, Math.round(g * 0.5)), tickets: 0, gold: 0, legend: false};
  if (d === 1) return {gems: 0, tickets: 1, gold: Math.max(2000, Math.round(dg * 0.5)), legend: false};
  if (d === 2) return {gems: Math.max(350, Math.round(g * 0.7)), tickets: 0, gold: 0, legend: false};
  if (d === 3) return {gems: 0, tickets: 2, gold: Math.max(5000, Math.round(dg * 0.8)), legend: false};
  if (d === 4) return {gems: Math.max(400, Math.round(g * 0.9)), tickets: 0, gold: 0, legend: false};
  if (d === 5) return {gems: 0, tickets: 3, gold: Math.max(10000, Math.round(dg * 1.0)), legend: false};
  return {gems: Math.max(500, Math.round(g * 1.2)), tickets: 0, gold: 0, legend: true};
}
/* 7일차 전설/신화 랜덤 확정 1명 — 신화 5% / 전설 95% 풀에서 뽑아 grantHero(신규·중복 승급·만렙 영혼석 동일 규칙) */
function pickAttendanceLegendHero(){
  var grade = (Math.random() < ATT_MYTHIC_RATE) ? 4 : 3;
  var pool = HEROES.filter(function(h){ return h.grade === grade; });
  if (!pool.length) pool = HEROES.filter(function(h){ return h.grade === 3; });
  return pick(pool);
}
function claimAttendance(){
  if (!S) return {ok:false, msg:'게임 데이터가 없습니다'};
  if (attendanceClaimedToday()) return {ok:false, msg:'오늘은 이미 출석 보상을 받았습니다'};
  var dayIdx = attendanceDayIndex();
  var rw = attendanceRewardFor(dayIdx);
  var out = {ok:true, day: dayIdx + 1, dayIdx: dayIdx, gems: rw.gems, gold: rw.gold, tickets: rw.tickets, legend: null};
  if (rw.gems > 0) S.gems += rw.gems;
  if (rw.gold > 0) S.gold += rw.gold;
  if (rw.tickets > 0) S.tickets += rw.tickets;
  if (rw.legend){
    var hero = pickAttendanceLegendHero();
    var res = grantHero(hero.id);
    out.legend = {id: hero.id, name: hero.name, grade: hero.grade, gradeName: GRADE_NAME[hero.grade],
                  isNew: !!res.isNew, star: res.star || heroStar(hero.id), upgraded: !!res.upgraded, soul: res.soul || 0};
  }
  S.attDay = (dayIdx + 1) % 7;
  S.attLast = todayStr();
  saveGame('attendance');
  return out;
}

/* 던전 입장 — 일반 스테이지를 잠시 멈추고 제한시간 미니 전투를 시작한다.
   kind: 'gold'(황금 유적) | 'gem'(보석 광산) */
function startDungeon(kind){
  var def = DUNGEONS[kind];
  if (!def) return {ok:false, msg:'없는 던전입니다'};
  if (B.dungeon) return {ok:false, msg:'이미 던전 전투 중입니다'};
  if (B.wipeT > 0) return {ok:false, msg:'재정비 중에는 입장할 수 없습니다'};
  if (kind === 'gold'){
    if (!dungeonReady()) return {ok:false, msg:'아직 정비 중입니다 (' + hhmmss(DUNGEON_CD - (nowMs() - (S.dungeonAt || 0))) + ')'};
  } else {
    if (!gemMineReady()) return {ok:false, msg:'아직 정비 중입니다 (' + hhmmss(GEM_MINE_CD - (nowMs() - (S.gemMineAt || 0))) + ')'};
  }
  var tier = dungeonSelTier(kind);                       /* v1.0.15b — 실제 입장은 선택 Tier 로 */
  var rmul = kind === 'gem' ? gemMineTierMul(tier) : dungeonTierRewardMul(tier),
      hmul = dungeonTierHpMul(tier);                       /* v1.0.8 — 보석 광산도 황금 유적과 동일한 Tier HP 배율 1.20 (gem 분기 제거) */
  var full = kind === 'gold'
    ? {gold: dungeonGoldRewardAtTier(tier), gems: 0}
    : {gold: 0, gems: gemMineRewardAtTier(tier)};
  var time = DUNGEON_TIME;
  var dps = Math.max(1, partyDps());
  var hp = Math.ceil(dps * time * DUNGEON_HP_MUL * hmul);
  if (kind === 'gold') S.dungeonAt = nowMs(); else S.gemMineAt = nowMs();
  B.autoTapT = 0; B.autoTapSeq = 0;                       /* v1.0.7 던전 자동 지휘 강타 누적기·사운드 카운터 초기화 */
  B.dungeon = {kind:kind, tier:tier, t:time, maxT:time, maxHp:hp, full:full, rmul:rmul, hmul:hmul};
  B.enemy = {boss:true, kind:'dungeon', gold:0, hp:hp, info:def};
  B.maxHp = hp; B.hp = hp;
  B.atk = enemyStats(S.stage).atk * 0.75;
  B.interval = 2.1;
  B.at = 1.6;
  B.boss = true;
  B.enraged = false;
  B.bossMax = time; B.bossTimer = time;
  B.spawnT = 0;
  if (typeof resetMeter === 'function') resetMeter();
  if (typeof clearEnemyDebuffs === 'function') clearEnemyDebuffs();
  if (typeof renderEnemy === 'function') renderEnemy(true);
  saveGame('dungeon');
  if (typeof markPanelDirty === 'function') markPanelDirty();
  return {ok:true, started:true, kind:kind, tier:tier, time:time, hp:hp, full:full};
}
function runDungeon(){ return startDungeon('gold'); }
function runGemMine(){ return startDungeon('gem'); }

/* ---- 오프라인 방치 보상 계산 ---- */
function goldPerSecAt(stage){
  var es = enemyStats(stage);
  var dps = Math.max(1, partyDps());
  var killTime = clamp(es.hp / dps, 0.5, 30);
  return es.gold * goldMul() / (killTime + 0.4);
}
/* 오프라인 방치 상한 — 영원의 용병단(환생 100회) 해금 시 24시간 */
function offlineCapMs(){ return hasUnlock('eternal') ? 24 * 3600 * 1000 : OFFLINE_CAP; }
function offlineReward(savedAt){
  if (!savedAt) return null;
  var elapsed = clamp(nowMs() - savedAt, 0, offlineCapMs());
  if (elapsed < 60000) return null;
  var rate = goldPerSecAt(S.stage);
  /* v1.0.11 — 오픈베타 이벤트(OFFLINE_EVENT_ACTIVE) 기간에는 OFFLINE_EFFICIENCY = 1.0(100%), 종료(false) 시 0.80 복귀(v1.0.12). 대원정의 축복(환생 55회) ×2 는 그대로 유지 */
  var eff = (typeof OFFLINE_EFFICIENCY === 'number') ? OFFLINE_EFFICIENCY : 0.80;
  var gold = Math.floor(rate * (elapsed / 1000) * eff * (hasUnlock('grandbless') ? 2 : 1));
  if (gold < 1) return null;
  return {ms: elapsed, gold: gold, rate: rate, eff: eff, event: (typeof OFFLINE_EVENT_ACTIVE !== 'undefined') && !!OFFLINE_EVENT_ACTIVE};
}
function claimOffline(reward){
  if (!reward) return;
  S.gold += reward.gold;
  S.totalGold += reward.gold;
  saveGame('offline');
  S.prevSavedAt = nowMs();         /* 한 번 수령하면 다시 오프라인 보상이 중복 계산되지 않게 기준 시각을 갱신 */
}

/* ===== 세이브 슬롯 1 · 2 · 3 ===== */

/* 슬롯 요약 — 설정 창에서 "Stage 59 · 환생 7회" 또는 "빈 슬롯" 구분용 */
function slotSummary(n){
  var slot = slotId(n);
  var raw = null;
  try { raw = localStorage.getItem(slotKey(slot, 'stats')); } catch (e) {}
  if (!raw) return {exists:false, slot:slot, stage:0, maxStage:0, rebirths:0};
  var st = null;
  st = parseStoredSave(slotKey(slot, 'stats'), raw, { quiet: true });
  if (!st) return {exists:false, slot:slot, stage:0, maxStage:0, rebirths:0};
  var stage = Math.max(1, Math.floor(safeNum(st.stage, 1)));
  var maxStage = Math.max(1, Math.floor(safeNum(st.maxStage, stage)));
  var rebirths = Math.max(0, Math.floor(safeNum(st.rebirths, 0)));
  /* 활성 슬롯은 아직 저장 전인 최신 진행도(메모리 S)를 우선한다 */
  if (slot === activeSlot && S){
    stage = Math.max(1, Math.floor(safeNum(S.stage, stage)));
    maxStage = Math.max(1, Math.floor(safeNum(S.maxStage, maxStage)));
    rebirths = Math.max(0, Math.floor(safeNum(S.rebirths, rebirths)));
  }
  return {exists:true, slot:slot, stage:stage, maxStage:maxStage, rebirths:rebirths};
}

/* 본캐(슬롯 1)의 프롤로그 인트로 시청 여부 (참고용 · 슬롯 전환 인트로 차단에는 더 이상 쓰지 않는다) */
function mainSlotIntroSeen(){
  try {
    var raw = localStorage.getItem(slotKey(1, 'flags'));
    if (!raw) return false;
    var fl = parseStoredSave(slotKey(1, 'flags'), raw, { quiet: true });
    return !!(fl && (fl.introSeen === 1 || fl.introSeen === true));
  } catch (e) { return false; }
}

/* 로드/전환/불러오기 직후 — 전투 상태 초기화 + 유닛 재구성 + 스테이지 시작 + UI 전체 리렌더 */
function refreshAfterLoad(){
  B.cd = {shield:0, meteor:0, heal:0};
  B.wipeT = 0; B.spawnT = 0; B.tapCd = 0; B.guardT = 0; B.guardRed = 0;
  if (typeof resetMeter === 'function') resetMeter();
  if (typeof resetBattleBuffs === 'function') resetBattleBuffs();
  B.dungeon = null;
  B.lastDungeon = null;
  if (typeof _pendingOffline !== 'undefined') _pendingOffline = null;
  buildUnits(true);
  startStage(S.stage);
  if (typeof renderPartyArt === 'function') renderPartyArt();
  /* v1.0.15 — 불러오기·초기화 뒤에는 원정 탭 재사용 서명을 비워 다음 렌더에서 새로 그리게 한다 */
  if (typeof invalidateCampRender === 'function') invalidateCampRender();
  if (typeof renderTabs === 'function') renderTabs();
  if (typeof renderPanel === 'function') renderPanel();
  if (typeof updateHud === 'function') updateHud();
  if (typeof initGuide === 'function') initGuide();   /* v1.0.17b — 불러오기·초기화 뒤 cg:guided 상태에 맞춰 모집 탭 .pulse 동기화 */
  if (typeof bgmSyncBtn === 'function') bgmSyncBtn();
  if (typeof markPanelDirty === 'function') markPanelDirty();
}

/* 세이브 슬롯 전환 — 1슬롯 통합(2026-12-22) 이후 사용하지 않는다. API 호환용으로 슬롯 1 고정 응답만 돌려준다. */
function switchSaveSlot(n){
  return {ok:false, same:(parseInt(n, 10) === 1), slot:1, msg:'단일 세이브로 통합되었습니다 (슬롯 전환 없음)' };
}

/* 슬롯을 비운 뒤의 새 회차 상태 — 아직 저장 전(!loaded)이라 타이틀에 "새 회차" 로 표시된다 */
function freshSlotState(){
  var st = defaultState();
  st.prevSavedAt = st.lastSavedAt = nowMs();
  st.loaded = false;
  return st;
}

/* 세이브 삭제 — 1슬롯 통합(2026-12-22) 이후 메인 세이브(cg:*) 하나만 지운다. 예전 슬롯 2·3 원본과
   cg:legacy_slots_bak 백업은 자동으로 건드리지 않는다. */
function deleteSaveSlot(n){
  var slot = parseInt(n, 10);
  if (!(slot === 1 || slot === 2 || slot === 3)) return {ok:false, slot:activeSlot, msg:'잘못된 슬롯 번호입니다'};
  var existed = slotSummary(1).exists;
  var p = slotPrefix(1);
  try {
    for (var i = 0; i < SAVE_KEYS.length; i++) localStorage.removeItem(p + SAVE_KEYS[i]);
    localStorage.removeItem('cg:mailAutoDate');   /* v1.0.15k — 새 회차에서는 미수령 우편함이 출석보다 먼저 다시 자동 오픈되도록 */
    localStorage.removeItem('cg:guided');         /* v1.0.17 — 기록 초기화 시 첫 1분 모집 탭 가이드도 다시 표시 */
  } catch (e) {}
  _saveCache = {};
  S = freshSlotState();
  if (typeof refreshAfterLoad === 'function') refreshAfterLoad();
  return {ok:true, slot:1, existed:existed, wasActive:true, activeSlot:1, switchedTo:0, freshReset:true, msg:'세이브 데이터를 삭제했습니다. 새 회차로 시작합니다'};
}

/* ===== 세이브 코드 내보내기 / 불러오기 (CA1: + UTF-8 Base64 JSON) ===== */
var _B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function _utf8Bytes(str){
  var out = [];
  str = String(str);
  for (var i = 0; i < str.length; i++){
    var c = str.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length){
      var c2 = str.charCodeAt(i + 1);
      if (c2 >= 0xDC00 && c2 <= 0xDFFF){
        c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
function _b64Encode(bytes){
  var s = '';
  for (var i = 0; i < bytes.length; i += 3){
    var b0 = bytes[i];
    var has1 = (i + 1) < bytes.length, has2 = (i + 2) < bytes.length;
    var b1 = has1 ? bytes[i + 1] : 0, b2 = has2 ? bytes[i + 2] : 0;
    s += _B64_CHARS.charAt(b0 >> 2);
    s += _B64_CHARS.charAt(((b0 & 3) << 4) | (b1 >> 4));
    s += has1 ? _B64_CHARS.charAt(((b1 & 15) << 2) | (b2 >> 6)) : '=';
    s += has2 ? _B64_CHARS.charAt(b2 & 63) : '=';
  }
  return s;
}
function _b64Decode(str){
  var clean = String(str).replace(/\s+/g, '');
  if (!clean || clean.length % 4 !== 0) return null;
  var out = [];
  for (var i = 0; i < clean.length; i += 4){
    var ch0 = clean.charAt(i), ch1 = clean.charAt(i + 1), ch2 = clean.charAt(i + 2), ch3 = clean.charAt(i + 3);
    var c0 = _B64_CHARS.indexOf(ch0), c1 = _B64_CHARS.indexOf(ch1);
    var pad2 = ch2 === '=', pad3 = ch3 === '=';
    var c2 = pad2 ? 0 : _B64_CHARS.indexOf(ch2), c3 = pad3 ? 0 : _B64_CHARS.indexOf(ch3);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null;
    if ((pad2 || pad3) && i + 4 !== clean.length) return null;   /* '=' 는 마지막 4글자에만 */
    if (pad2 && !pad3) return null;
    out.push((c0 << 2) | (c1 >> 4));
    if (!pad2) out.push(((c1 & 15) << 4) | (c2 >> 2));
    if (!pad3) out.push(((c2 & 3) << 6) | c3);
  }
  return out;
}
function _utf8Decode(bytes){
  var s = '';
  for (var i = 0; i < bytes.length; ){
    var b = bytes[i];
    if (b < 0x80){ s += String.fromCharCode(b); i++; }
    else if (b >= 0xC2 && b < 0xE0){
      if (i + 1 >= bytes.length) return null;
      s += String.fromCharCode(((b & 31) << 6) | (bytes[i + 1] & 63)); i += 2;
    }
    else if (b >= 0xE0 && b < 0xF0){
      if (i + 2 >= bytes.length) return null;
      s += String.fromCharCode(((b & 15) << 12) | ((bytes[i + 1] & 63) << 6) | (bytes[i + 2] & 63)); i += 3;
    }
    else if (b >= 0xF0 && b < 0xF5){
      if (i + 3 >= bytes.length) return null;
      var cp = ((b & 7) << 18) | ((bytes[i + 1] & 63) << 12) | ((bytes[i + 2] & 63) << 6) | (bytes[i + 3] & 63);
      cp -= 0x10000;
      if (cp < 0 || cp > 0x10FFFF) return null;
      s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023)); i += 4;
    }
    else return null;
  }
  return s;
}

/* 현재 슬롯의 원본 저장 문자열 6키 — v1.0.16 저장 봉투(CA1:서명:Base64)는 평문 JSON 으로 풀어서 내보낸다.
   (세이브 코드(CA1:...) · 클라우드 동기화는 예전처럼 평문 JSON 6키를 품은 같은 형식 — 구버전과 호환)
   변조·손상된 항목은 내보내지 않는다. */
function currentSlotRaw(){
  var out = {};
  var p = slotPrefix(activeSlot);
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i];
    var raw = null;
    try { raw = localStorage.getItem(p + k); } catch (e) {}
    if (raw === null) continue;
    var dec = saveDecodeText(raw);
    if (dec.ok) out[k] = dec.text;
  }
  return out;
}

/* 세이브 코드 내보내기 — 현재 슬롯의 6키 JSON 을 UTF-8 안전 Base64(CA1:...) 로 인코딩 */
function exportSaveCode(){
  /* export 는 클라우드 동기화용 직렬화일 뿐 — saveGame('export') 가 S.lastSavedAt·meta.lastSavedAt 을 now 로 덮어쓰면
     오프라인 보상 판정(offlineReward)이 리셋되어 버린다(2026-12-21 버그 수정). 실제 마지막 활동 시각을 보존한다. */
  var keepAt = (S && Number(S.lastSavedAt)) ? Number(S.lastSavedAt) : 0;
  if (S) saveGame('export');
  if (S){
    if (keepAt){ S.lastSavedAt = keepAt; writeKey('meta', {lastSavedAt: keepAt, rebirths: S.rebirths, bestStage: S.maxStage}); }
    else { keepAt = Number(S.lastSavedAt) || nowMs(); }
  }
  var keys = currentSlotRaw();
  if (!keys.stats){
    /* 저장본이 아직 없으면 메모리 상태로 구성 */
    var g = stateGroups();
    for (var i = 0; i < SAVE_KEYS.length; i++) keys[SAVE_KEYS[i]] = JSON.stringify(g[SAVE_KEYS[i]]);
  }
  var payload = {v:1, slot:activeSlot, at:nowMs(), keys:keys};
  var code = SAVE_CODE_PREFIX + _b64Encode(_utf8Bytes(JSON.stringify(payload)));
  return {ok:true, code:code, slot:activeSlot};
}

/* 세이브 코드 검증 — 실패하면 저장소를 건드리지 않고 null + 오류 메시지 */
function parseSaveCode(code){
  if (typeof code !== 'string') return {ok:false, msg:'세이브 코드가 비어 있습니다'};
  var c = code.replace(/\s+/g, '');
  if (!c) return {ok:false, msg:'세이브 코드가 비어 있습니다'};
  /* 접두사 CA1: 은 대소문자를 가리지 않는다 (복사·붙여넣기 중 ca1: 로 바뀌어도 인식).
     뒤의 Base64 본문은 대소문자를 구분하므로 접두사 4글자만 판별하고 본문은 그대로 둔다. */
  if (c.slice(0, SAVE_CODE_PREFIX.length).toUpperCase() !== SAVE_CODE_PREFIX)
    return {ok:false, msg:'올바른 세이브 코드가 아닙니다 (CA1: 로 시작해야 합니다)'};
  var body = c.slice(SAVE_CODE_PREFIX.length);
  if (!body || body.length > 4000000) return {ok:false, msg:'세이브 코드가 올바르지 않습니다'};
  var bytes = _b64Decode(body);
  if (!bytes) return {ok:false, msg:'세이브 코드가 손상되었습니다 (Base64 형식 오류)'};
  var text = _utf8Decode(bytes);
  if (text === null) return {ok:false, msg:'세이브 코드가 손상되었습니다 (문자 인코딩 오류)'};
  var payload = null;
  try { payload = JSON.parse(text); } catch (e) { payload = null; }
  if (!payload || typeof payload !== 'object' || payload.v !== 1 || !payload.keys || typeof payload.keys !== 'object')
    return {ok:false, msg:'세이브 코드 형식이 올바르지 않습니다'};
  var keys = payload.keys;
  var clean = {};
  var count = 0;
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i];
    if (keys[k] === undefined || keys[k] === null) continue;
    if (typeof keys[k] !== 'string') return {ok:false, msg:'세이브 코드 형식이 올바르지 않습니다'};
    var obj = null;
    try { obj = JSON.parse(keys[k]); } catch (e) { obj = null; }
    if (!obj || typeof obj !== 'object' || (typeof Array.isArray === 'function' && Array.isArray(obj)))
      return {ok:false, msg:'세이브 코드 데이터가 손상되었습니다 (' + k + ')'};
    clean[k] = keys[k];
    count++;
  }
  if (!clean.stats) return {ok:false, msg:'세이브 코드에 게임 데이터가 없습니다'};
  return {ok:true, keys:clean, count:count, slot:payload.slot || 0, at:payload.at || 0};
}

/* 세이브 키(meta)에 기록된 실제 마지막 저장 시각 — 오프라인 보상 복원용 */
function saveKeysSavedAt(keys){
  try {
    if (keys && keys.meta){
      var m = JSON.parse(keys.meta);
      if (m && typeof m.lastSavedAt === 'number' && m.lastSavedAt > 0) return m.lastSavedAt;
    }
  } catch (e) {}
  return 0;
}
/* 세이브 코드 불러오기 — 검증 통과 시 현재 슬롯에 덮어쓰고 즉시 리로드.
   opts.preserveSavedAt=true(클라우드 자동 동기화)면 세이브에 기록된 실제 lastSavedAt 을 S.prevSavedAt 으로 복원해
   오프라인 보상(offlineReward)이 정상 계산되게 한다. 수동 불러오기 기본값은 지금처럼 now 리셋(치트 방지). */
function importSaveCode(code, opts){
  opts = opts || {};
  var parsed = parseSaveCode(code);
  if (!parsed.ok) return parsed;
  var p = slotPrefix(activeSlot);
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i];
    if (Object.prototype.hasOwnProperty.call(parsed.keys, k)){
      if (!writeRawStorage(p + k, parsed.keys[k])) return {ok:false, msg:'세이브 코드를 저장하지 못했습니다'};
    } else {
      try { localStorage.removeItem(p + k); } catch (e) {}
    }
  }
  _saveCache = {};
  loadGame();
  var keepAt = opts.preserveSavedAt ? saveKeysSavedAt(parsed.keys) : 0;
  S.prevSavedAt = keepAt || nowMs();
  S.lastSavedAt = nowMs();
  refreshAfterLoad();
  saveGame('import');
  if (keepAt) S.prevSavedAt = keepAt;              /* saveGame('import') 은 lastSavedAt 만 갱신 · prevSavedAt 은 원래 시각 유지 */
  return {ok:true, slot:activeSlot, stage:S.stage, prevSavedAt:S.prevSavedAt, msg:'세이브 코드를 불러왔습니다'};
}

/* ===== 3슬롯 번들 세이브 코드 (웹 클라우드 저장 전용 · 하위호환: 단일 CA1 코드도 그대로 읽는다) =====
   CA1: 코드의 payload 에 bundle:{v:1, activeSlot, slots:{'1':keys,'2':keys,'3':keys}} 를 덧붙인다.
   - 🔁 1슬롯 통합(2026-12-22) 이후로는 새로 bundle 을 만들지 않는다(단일 CA1 코드).
   - 예전 3슬롯 번들 코드를 받으면 가장 진행도가 높은 슬롯 1개를 자동 추출해 메인 세이브로 복원하고,
     나머지 슬롯 원본은 cg:legacy_slots_bak 에 안전 보관한다. */
function _bundleCleanKeys(ks){
  if (!ks || typeof ks !== 'object' || typeof ks.stats !== 'string') return null;
  var clean = {}, cnt = 0;
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i];
    if (ks[k] === undefined || ks[k] === null) continue;
    if (typeof ks[k] !== 'string') return null;
    var obj = null;
    try { obj = JSON.parse(ks[k]); } catch (e) { obj = null; }
    if (!obj || typeof obj !== 'object' || (typeof Array.isArray === 'function' && Array.isArray(obj))) return null;
    clean[k] = ks[k]; cnt++;
  }
  return clean.stats ? clean : null;
}
function parseSaveBundle(code){
  var parsed = parseSaveCode(code);
  if (!parsed.ok) return parsed;
  var c = String(code).replace(/\s+/g, '');
  var payload = null;
  try { payload = JSON.parse(_utf8Decode(_b64Decode(c.slice(SAVE_CODE_PREFIX.length)))); } catch (e) { payload = null; }
  var bundle = (payload && payload.bundle && typeof payload.bundle === 'object' && payload.bundle.slots && typeof payload.bundle.slots === 'object') ? payload.bundle : null;
  var slots = {};
  if (bundle){
    for (var n = 1; n <= 3; n++){
      var ks = bundle.slots[String(n)] || bundle.slots[n];
      var clean = _bundleCleanKeys(ks);
      if (clean) slots[n] = clean;
    }
  }
  var hasBundle = !!bundle && Object.keys(slots).length > 0;
  return { ok:true, single:parsed, hasBundle:hasBundle, slots:slots,
           activeSlot: bundle ? (parseInt(bundle.activeSlot, 10) || 0) : 0 };
}
/* 3슬롯 번들 코드 불러오기 — 번들이면 슬롯 1·2·3 중 진행도가 가장 높은 슬롯을 추출해 메인 세이브(cg:*)로 복원한다.
   (1슬롯 통합 이후 하위호환용 · 나머지 슬롯 원본은 cg:legacy_slots_bak 에 보관)
   단일 CA1 코드(번들 없음)는 기존 importSaveCode 와 100% 동일하게 동작한다. */
function importSaveBundle(code, opts){
  opts = opts || {};
  var pb = parseSaveBundle(code);
  if (!pb.ok) return pb;
  if (!pb.hasBundle) return importSaveCode(code, opts);
  /* 번들 슬롯 중 최고 진행 슬롯 선택 (maxStage → rebirths → gems → lastSavedAt) */
  var cands = [];
  for (var n = 1; n <= 3; n++){
    var ks = pb.slots[n];
    if (!ks) continue;
    var stb = null, mb = null;
    try { stb = JSON.parse(ks.stats); } catch (e) { stb = null; }
    if (!stb || typeof stb !== 'object') continue;
    try { if (ks.meta) mb = JSON.parse(ks.meta); } catch (e) { mb = null; }
    cands.push({ slot:n, keys:ks,
      maxStage: Math.max(1, Math.floor(safeNum(stb.maxStage, safeNum(stb.stage, 1)))),
      rebirths: Math.max(0, Math.floor(safeNum(stb.rebirths, 0))),
      gems: Math.max(0, Math.floor(safeNum(stb.gems, 0))),
      lastSavedAt: (mb && Number(mb.lastSavedAt)) || 0 });
  }
  if (!cands.length) return {ok:false, msg:'세이브 코드에 게임 데이터가 없습니다'};
  cands.sort(compareLegacySlot);
  var best = cands[0];
  /* 남은 슬롯 원본은 안전 백업 키에 보관만 (기존 백업이 있으면 덮지 않는다) */
  try {
    if (!localStorage.getItem(LEGACY_SLOTS_BAK_KEY)){
      var bk = { v:1, at: nowMs(), activeSlot: pb.activeSlot || best.slot, slots:{} };
      for (var bn = 1; bn <= 3; bn++){ if (pb.slots[bn]) bk.slots[String(bn)] = pb.slots[bn]; }
      writeRawStorage(LEGACY_SLOTS_BAK_KEY, JSON.stringify(bk));
    }
  } catch (e) {}
  /* 메인 세이브(슬롯 1 = cg:*)에 최고 진행 슬롯 기록 */
  var p = slotPrefix(1);
  for (var i = 0; i < SAVE_KEYS.length; i++){
    var k = SAVE_KEYS[i];
    if (Object.prototype.hasOwnProperty.call(best.keys, k)){
      if (!writeRawStorage(p + k, best.keys[k])) return {ok:false, msg:'세이브 코드를 저장하지 못했습니다'};
    } else {
      try { localStorage.removeItem(p + k); } catch (e) {}
    }
  }
  _saveCache = {};
  activeSlot = 1;
  loadGame();
  var keepAt = opts.preserveSavedAt ? saveKeysSavedAt(best.keys) : 0;
  S.prevSavedAt = keepAt || nowMs();
  S.lastSavedAt = nowMs();
  refreshAfterLoad();
  saveGame('import');
  if (keepAt) S.prevSavedAt = keepAt;              /* saveGame('import') 은 lastSavedAt 만 갱신 · prevSavedAt 은 원래 시각 유지 */
  return {ok:true, slot:1, fromSlot:best.slot, stage:S.stage, bundle:true, slots:cands.map(function(c){ return c.slot; }), prevSavedAt:S.prevSavedAt, msg:'세이브 코드(3슬롯)에서 최고 진행 슬롯을 복원했습니다'};
}

/* 클립보드 복사 시도 — 모바일 웹뷰/iPhone 은 거부되므로 실패하면 false (모달의 텍스트 박스로 복사 안내) */
function copyTextClipboard(text){
  try {
    if (typeof navigator !== 'undefined' && navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function'){
      var p = navigator.clipboard.writeText(String(text));
      if (p && typeof p.then === 'function'){
        p.then(function(){
          _saveUi.exportCopied = true; _saveUi.exportMsg = '클립보드에 복사했습니다';
          if (typeof refreshSettingsModal === 'function') refreshSettingsModal();
          if (typeof toast === 'function') toast('세이브 코드를 복사했습니다');
        }, function(){
          _saveUi.exportCopied = false; _saveUi.exportMsg = '아래 코드를 길게 눌러 복사하십시오';
          if (typeof refreshSettingsModal === 'function') refreshSettingsModal();
        });
        return true;
      }
      if (!p){ _saveUi.exportCopied = true; _saveUi.exportMsg = '클립보드에 복사했습니다'; return true; }
      return true;
    }
  } catch (e) {}
  return false;
}

/* HTML 텍스트 이스케이프 (세이브 코드·메시지 표시용) */
function escHtmlText(s){
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
