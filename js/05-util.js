/* ===== 05-util : 숫자 · 문자열 도우미 ===== */
function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
function rnd(){ return Math.random(); }
function randBetween(a, b){ return a + (b - a) * Math.random(); }
function pick(arr){ return arr[Math.floor(Math.random() * arr.length)]; }

/* 한국식 단위: 만 / 억 / 조 / 경 */
function fmt(n){
  if (!isFinite(n)) return '∞';
  var neg = n < 0; if (neg) n = -n;
  var out;
  if (n < 10000) out = String(Math.floor(n));
  else {
    var units = [[1e48, '극'], [1e44, '재'], [1e40, '정'], [1e36, '간'], [1e32, '구'], [1e28, '양'],
                 [1e24, '자'], [1e20, '해'], [1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
    out = String(Math.floor(n));
    for (var i = 0; i < units.length; i++){
      if (n >= units[i][0]){
        var v = n / units[i][0];
        var s = v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2));
        s = s.replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1');
        out = s + units[i][1];
        break;
      }
    }
  }
  return (neg ? '-' : '') + out;
}
function fmtShort(n){
  n = Math.max(0, n);
  if (n < 10000) return String(Math.ceil(n));
  return fmt(n);
}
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
