/* ===== 05-util : 숫자 · 문자열 도우미 ===== */
function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
function rnd(){ return Math.random(); }
function randBetween(a, b){ return a + (b - a) * Math.random(); }
function pick(arr){ return arr[Math.floor(Math.random() * arr.length)]; }

/* 숫자 단위: 기본 한글(만·억·조·경·해·자…극) / 설정에서 영문(A·B·C) 선택 · cg:numunit */
var NUM_UNIT_KEY = 'cg:numunit';
var _numUnit = 'ko';
function loadNumUnitPref(){ try { _numUnit = (localStorage.getItem(NUM_UNIT_KEY) === 'en') ? 'en' : 'ko'; } catch (e) { _numUnit = 'ko'; } return _numUnit; }
function numUnitPref(){ return _numUnit === 'ko' ? 'ko' : 'en'; }
function setNumUnitPref(v){ _numUnit = (v === 'ko') ? 'ko' : 'en'; try { if (typeof writeRawStorage === 'function') writeRawStorage(NUM_UNIT_KEY, _numUnit); } catch (e) {} return _numUnit; }
function alphaUnitLabel(idx){
  var n = Math.max(1, Math.floor(idx)), s = '';
  while (n > 0){ var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function _trimNum(s){ return String(s).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1'); }
function fmtAlpha(n){
  if (n < 1000) return String(Math.floor(n));
  var idx = Math.floor(Math.log(n) / Math.log(1000));
  if (!isFinite(idx) || idx < 1) idx = 1;
  var pow = Math.pow(1000, idx);
  while (idx < 102 && n >= pow * 1000){ idx++; pow *= 1000; }
  while (idx > 1 && n < pow){ idx--; pow /= 1000; }
  var v = n / pow;
  if (v >= 999.5 && idx < 102){ idx++; pow *= 1000; v = n / pow; }
  var s = v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2));
  s = _trimNum(s);
  if (parseFloat(s) >= 1000 && idx < 102){ idx++; v = n / Math.pow(1000, idx); s = _trimNum(v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2))); }
  return s + alphaUnitLabel(idx);
}
/* v1.0.15p — 극 중첩 축약: 극이 2회 이상 연속되면 '극×2' · '극×3' · '극×10' 형태로 표기
   (472자극극극 → 472자극×3 · 1만조극극 → 1만조극×2 · 극 1회 1673조극 → 그대로 유지) */
function _fmtKoreanRaw(n){
  if (n < 10000) return String(Math.floor(n));
  var units = [[1e48, '극'], [1e44, '재'], [1e40, '정'], [1e36, '간'], [1e32, '구'], [1e28, '양'],
               [1e24, '자'], [1e20, '해'], [1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
  for (var i = 0; i < units.length; i++){
    if (n >= units[i][0]){
      var v = n / units[i][0];
      if (v >= 10000) return _fmtKoreanRaw(v) + units[i][1];
      var s = _trimNum(v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2)));
      if (parseFloat(s) >= 10000) return _fmtKoreanRaw(parseFloat(s)) + units[i][1];
      return s + units[i][1];
    }
  }
  return String(Math.floor(n));
}
function _fmtKoreanCondense(out){
  out = String(out);
  var m = /극{2,}$/.exec(out);
  if (m) out = out.slice(0, out.length - m[0].length) + '극×' + m[0].length;
  return out;
}
function fmtKorean(n){
  return _fmtKoreanCondense(_fmtKoreanRaw(n));
}
function fmt(n){
  if (!isFinite(n)) return '∞';
  var neg = n < 0; if (neg) n = -n;
  var out = (_numUnit === 'ko') ? fmtKorean(n) : fmtAlpha(n);
  return (neg ? '-' : '') + out;
}
function fmtShort(n){
  n = Math.max(0, n);
  if (n < (_numUnit === 'ko' ? 10000 : 1000)) return String(Math.ceil(n));
  return fmt(n);
}
/* 소형 재화(보석·모집권·영혼 파편) 전용 표기 — 업계 표준 숫자 표기 (v1.0.8)
   · n < 100000 (10만 미만): 단위 변환 없이 쉼표 숫자 (2,710 · 57,100 · 1,250)
   · n >= 100000 (10만 이상): 기존 fmt(n) 단위 표기 (A·B·C 또는 한글 단위) — HUD 폭 넘침 방지
   · 골드·HP·데미지는 기존 fmt(n) 그대로 사용한다. */
function fmtExact(n){
  if (!isFinite(n)) return '∞';
  if (n > -100000 && n < 100000){
    var neg = n < 0; var v = Math.floor(Math.abs(n));
    var s = String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  return fmt(n);
}
/* 골드 금액 표기 — 영문 숫자 단위의 'G'(1000^7 = 10^21)와 골드 약자 'G'가 겹쳐 '13.5GG'·'438GG'·'140HG'처럼 보이던 문제(2026-12-22 실기기 IMG_7936·IMG_7938) 정리.
   → 숫자 뒤에 골드 'G'를 붙이지 않고, HUD 골드(코인 아이콘 + 44.4G)와 같은 규칙으로 동전 표시(🪙)를 앞에 붙인다.
   → '13.5G'(단위) 골드 = '🪙13.5G' · 28 골드 = '🪙28' · 한글 단위 '13.5해' 골드 = '🪙13.5해' */
/* 골드 표시 — 상단 HUD(#goldVal 앞)의 커스텀 금화 아이콘(assets/gui/ic_coin_s.webp)과 같은 .gcoin 스팬을 앞에 붙인다.
   OS 기본 🪙 이모지 대신 게임 GUI와 톤이 맞는 금화 아이콘을 쓴다(HTML 자리 전용). 순수 텍스트(toast·메시지)에는 fmtGoldText(). */
function fmtGold(n){ return '<span class="gcoin" role="img" aria-label="골드"></span>' + fmt(n); }
function fmtGoldText(n){ return fmt(n); }
function pctText(v){ return Math.round(v * 1000) / 10 + '%'; }
/* 별 표시는 항상 5개 슬롯 기준.
   ★1~5: 노란 별(금빛) star개 + 빈 별 5-star개
   ★6~10(초월): 붉은 별(star-5)개 + 노란 별(10-star)개  (★6=붉 1+노 4, ★8=붉 3+노 2, ★10=붉 5) */
function starStr(star){
  var s = ''; for (var i = 0; i < star; i++) s += '★';
  while (star < 5 && s.length < 5) s += '☆';
  return s;
}
function starHtml(star){
  var out = '';
  var s = Math.max(1, Math.min(10, Math.floor(star || 1)));
  if (s <= 5){
    for (var i = 0; i < s; i++) out += '<b class="sg">★</b>';
    for (var k = s; k < 5; k++) out += '<b class="se">☆</b>';
  } else {
    var red = s - 5, gold = 10 - s;
    for (var j = 0; j < red; j++) out += '<b class="sr">★</b>';
    for (var g = 0; g < gold; g++) out += '<b class="sg">★</b>';
  }
  return '<span class="stars">' + out + '</span>';
}
function hhmmss(ms){
  var t = Math.max(0, Math.floor(ms / 1000));
  var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  var mm = (m < 10 ? '0' : '') + m, ss = (s < 10 ? '0' : '') + s;
  return h > 0 ? (h + ':' + mm + ':' + ss) : (m + ':' + ss);
}
function durationText(ms){
  var t = Math.max(0, Math.floor(ms / 1000));
  var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  if (h > 0) return h + '시간 ' + m + '분';
  if (m > 0) return m + '분';
  return Math.max(1, Math.floor(t)) + '초';
}
function cdText(ms){
  var t = Math.max(0, Math.round(ms / 1000));
  var m = Math.floor(t / 60), s = t % 60;
  if (s === 0) return m + '분';
  if (m === 0) return s + '초';
  return m + '분 ' + s + '초';
}
function nowMs(){ return Date.now(); }
function safeNum(v, d){ var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : d; }
loadNumUnitPref();
