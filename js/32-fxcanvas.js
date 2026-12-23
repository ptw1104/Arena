/* ===== 32-fxcanvas : 전용 <canvas id="fxCanvas"> 2D 스킬·궁극기 이펙트 엔진 =====
   · #arena 안쪽 투명 레이어(z-index 6, pointer-events:none) — 유닛(.arena-stage z 5) 위,
     HUD(.arena-top z 7) · DOM 텍스트(.fx z 8) · 딜미터기(#dpsPip z 9) 아래.
   · globalCompositeOperation = 'lighter' + 다층 글로우(외곽 속성빛 + 흰색 코어)로 가볍게 60fps.
   · 액티브 파티클/궤적/마법진이 1개 이상일 때만 requestAnimationFrame 루프,
     0개가 되면 즉시 루프를 정지해 iOS WKWebView 메모리·배터리 누수를 막는다.
   · CSS 필터 미사용 · 그림판 선(lineTo/arc/stroke) 미사용 — 8종 VFX 텍스처 스프라이트(fxcSprite)와
     부드러운 빛망울(fxcGlowDot)·그라디언트 글로우 링(fxcSoftRing)만으로 그린다. */

var FXC = {
  canvas: null, ctx: null, dpr: 1, w: 0, h: 0,
  items: [], running: false, idle: true, raf: 0, lastTs: 0,
  limit: 180, inited: false, ro: null,
  _arrived: [], _skips: 0, _frames: 0
};
/* ===== v12 발열 최적화 =====
   · FXC_FRAME_MS: 30fps 프레임 게이트 — 60fps rAF 를 매 프레임 그리지 않고 ~33ms 간격으로만 렌더 (GPU 부하 절반)
   · FXC_MAX_DPR: Retina 3x 캔버스 과부하 방지 — 해상도 배율을 1.5 로 제한
   · Idle Sleep: 그릴 이펙트가 0개면 clearRect 1회 후 rAF 예약을 멈추고 새 이펙트 추가 시에만 깨어남
   · FXC.limit: 동시 이펙트 상한 240 → 180 으로 축소 */
var FXC_FRAME_MS = 33;
var FXC_MAX_DPR = 1.5;

/* 6대 속성 테마 팔레트 — fire 적황염 · ice 빙청백 · thunder 뇌전금청
   earth 대지금록 · dark 심연크림슨보라 · light 성광백금 */
var FXC_PALETTE = {
  fire:    { core:'#fff6d6', main:'#ff9a3c', edge:'#ff4a14', glow:'#ffd76a' },
  ice:     { core:'#ffffff', main:'#8de0ff', edge:'#3a86d8', glow:'#c9f2ff' },
  thunder: { core:'#ffffff', main:'#ffe66d', edge:'#58b8ff', glow:'#fff3b0' },
  earth:   { core:'#fff3c4', main:'#9be06a', edge:'#3f8f3a', glow:'#d0ff9a' },
  dark:    { core:'#f3dcff', main:'#9a5cff', edge:'#e23b4e', glow:'#b48cff' },
  light:   { core:'#ffffff', main:'#ffe08e', edge:'#fff3c4', glow:'#ffe9a8' }
};
var FXC_ELEM_BY_TAG = { fire:'fire', arcane:'ice', guard:'earth', shadow:'dark', holy:'light' };
var FXC_ELEM_BY_COLOR = {
  '#ff8a45':'fire', '#ff7a35':'fire', '#ff9c40':'fire', '#ff9c72':'fire', '#ffb04a':'fire',
  '#ff5b6e':'dark', '#ff3b52':'dark',
  '#8de0ff':'ice', '#bfe1ff':'ice', '#9fe8ff':'ice',
  '#ffe66d':'thunder', '#fff3b0':'thunder',
  '#6fe08e':'light', '#8ff0b0':'light', '#b8ffcb':'light', '#ffe08e':'light', '#ffe9a8':'light', '#fff3c4':'light',
  '#b48cff':'dark', '#b47cff':'dark', '#c9a8ff':'dark',
  '#7fb8ff':'earth', '#8fc6ff':'earth'
};
/* v11 — 근접 참격/창 계열: 암살 벨(d2) · 창병 리아(d4, spear) · 암혈검사 카인(d5) · 비전창 유리(d8, spear)
   (d4 는 v9 에서 원거리 arrow 였으나 v11 에서 적 바로 앞 창 찌르기(spear) 근접으로 되돌렸고, d8 도 v1.0.15k 에서 orb → spear 로 변경) */
var FXC_MELEE_IDS = { d2:1, d4:1, d5:1, d8:1 };

/* ---- 고퀄 VFX 텍스처 스프라이트 12종 (gui/vfx_*.webp → 외부 assets/gui/*.webp) ----
   · v1.0.12 — 웹 배포는 CSS mix-blend-mode:screen 제거(source-over 캔버스)에 맞춰 build_web.py 가 vfx_alpha/ 의
     RGBA(alpha=휘도) 텍스처로 덮어쓴다. 검정 배경은 alpha 0 이라 'lighter' 합성에서 발광부만 남고 검정 박스가 보이지 않는다.
   · 이미지 프리로드 후 회전·확대·알파 페이드 스프라이트로 직접 그리고,
     이미지가 없는 환경(테스트·초기 디코드 전)은 빛망울(fxcGlowDot) 폴백으로 그린다.
   · v9 추가 4종: arrow(궁수·창병 화살/빛창) · hammer(망치·대검 대지 충격파) ·
     holy_ray(천상의 빛기둥) · claw(심연·혈검 3줄기 할퀴기). */
var FXC_TEX_SRC = {
  slash:'assets/gui/vfx_slash.webp', fire:'assets/gui/vfx_fire.webp', ice:'assets/gui/vfx_ice.webp',
  thunder:'assets/gui/vfx_thunder.webp', heal:'assets/gui/vfx_heal_rune.webp', dark:'assets/gui/vfx_dark.webp',
  meteor:'assets/gui/vfx_meteor.webp', shield:'assets/gui/vfx_shield.webp',
  arrow:'assets/gui/vfx_arrow.webp', hammer:'assets/gui/vfx_hammer.webp',
  holy_ray:'assets/gui/vfx_holy_ray.webp', claw:'assets/gui/vfx_claw.webp'
};
var FXC_TEX = {};
var FXC_TEX_STARTED = false;
function fxcPreloadTextures(){
  if (FXC_TEX_STARTED) return;
  FXC_TEX_STARTED = true;
  if (typeof Image === 'undefined') return;
  for (var k in FXC_TEX_SRC){
    if (!Object.prototype.hasOwnProperty.call(FXC_TEX_SRC, k)) continue;
    try {
      var im = new Image();
      im.decoding = 'async';
      im.src = FXC_TEX_SRC[k];
      FXC_TEX[k] = im;
    } catch (e) {}
  }
}
function fxcTex(name){
  var im = FXC_TEX[name];
  if (!im) return null;
  if (im.complete === false) return null;
  var w = im.naturalWidth || im.width || 0;
  return (w > 0) ? im : null;
}
function fxcElemTex(elem){
  if (elem === 'fire') return 'fire';
  if (elem === 'ice') return 'ice';
  if (elem === 'thunder') return 'thunder';
  if (elem === 'dark') return 'dark';
  if (elem === 'light') return 'heal';
  if (elem === 'slash') return 'slash';
  return null;
}
/* 회전·확대·알파 페이드 스프라이트 — ctx 는 이미 'lighter' 합성모드 */
function fxcSprite(ctx, name, x, y, w, h, rot, alpha, sx, sy){
  var im = fxcTex(name);
  if (!im || !ctx || typeof ctx.drawImage !== 'function') return false;
  if (!(alpha > 0) || !(w > 0) || !(h > 0)) return false;
  ctx.save();
  ctx.globalAlpha = fxcClamp01(alpha);
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(sx || 1, sy || 1);
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
  return true;
}
/* 페이드 커브: 빠르게 나타나 길게 사라짐 */
function fxcFade(p, inEnd, pow){
  if (p < inEnd) return fxcClamp01(p / inEnd);
  return Math.pow(fxcClamp01(1 - (p - inEnd) / (1 - inEnd)), pow || 1.15);
}

/* ---- 수학 · 색 유틸 ---- */
function fxcClamp01(v){ return v < 0 ? 0 : (v > 1 ? 1 : v); }
function fxcEaseOut(p){ var q = 1 - fxcClamp01(p); return 1 - q * q * q; }
function fxcRnd(seed, i){
  var x = Math.sin((seed || 1) * 12.9898 + (i || 0) * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
function fxcRgb(hex){
  var h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  var n = parseInt(h, 16);
  if (isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
var FXC_RGBA_CACHE = {};   /* v12 — 매 프레임 rgba() 문자열 할당 제거 */
function fxcRgba(hex, a){
  a = fxcClamp01(a);
  var ck = String(hex) + '|' + Math.round(a * 1000);
  var hit = FXC_RGBA_CACHE[ck];
  if (hit) return hit;
  var c = fxcRgb(hex);
  var s = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
  FXC_RGBA_CACHE[ck] = s;
  return s;
}
function fxcElemByColor(col){
  if (!col) return null;
  return FXC_ELEM_BY_COLOR[String(col).toLowerCase()] || null;
}
var FXC_THEME_CACHE = {};
function fxcTheme(key){
  var s = key ? String(key).toLowerCase() : '';
  var hit = FXC_THEME_CACHE[s];
  if (hit) return hit;
  var th;
  /* 크림슨 계열(피격·흡혈·적 공격)은 보라가 아닌 붉은 계열 팔레트로 */
  if (s === '#ff5b6e' || s === '#ff3b52' || s === '#ff6b7a'){
    th = { core:'#ffffff', main:'#ff5b6e', edge:'#7d1b28', glow:'#ff8a9a' };
  } else if (key && FXC_PALETTE[key]){
    th = FXC_PALETTE[key];
  } else {
    var e = fxcElemByColor(key);
    if (e) th = FXC_PALETTE[e];
    else {
      var c = key || '#ffd76a';
      th = { core:'#ffffff', main:c, edge:c, glow:c };
    }
  }
  FXC_THEME_CACHE[s] = th;
  return th;
}
function fxcElemOfHero(h){
  if (!h) return 'light';
  return FXC_ELEM_BY_TAG[h.tag] || 'light';
}
function fxcElemOfSkill(sk, h, col){
  var t = sk && sk.type;
  if (t === 'chain') return 'thunder';
  if (t === 'frost') return 'ice';
  if (t === 'storm') return 'fire';
  if (t === 'drain' || t === 'stun') return 'dark';
  if (t === 'heal_low' || t === 'heal_all' || t === 'aegis') return 'light';
  if (t === 'buff_atk' || t === 'buff_as'){
    if (h && (h.tag === 'fire' || h.tag === 'shadow')) return fxcElemOfHero(h);
    return 'light';
  }
  var e = fxcElemByColor(col);
  if (e) return e;
  return fxcElemOfHero(h);
}
function fxcIsMelee(role, h){
  if (h && typeof HERO_VFX !== 'undefined'){
    var vk = HERO_VFX[h.id];
    if (vk === 'arrow' || vk === 'orb') return false;   /* 활·마법 구체는 원거리 */
    if (vk === 'spear') return true;                     /* 창병은 근접 찌르기 */
  }
  if (role === 'tank') return true;
  if (role === 'healer') return false;
  return !!(h && FXC_MELEE_IDS[h.id]);
}
/* 영웅 id → 전용 VFX 라우팅 키 ('arrow' | 'spear' | 'orb' | 'hammer' | 'holy' | 'claw' | '') */
function heroVfxKind(u){
  var h = (u && u.id) ? fxcHeroInfo(u) : u;
  var id = (h && h.id) || (u && u.id) || '';
  if (!id || typeof HERO_VFX === 'undefined') return '';
  return HERO_VFX[id] || '';
}
function fxcHeroInfo(u){
  var h = null;
  if (u && u.id && typeof HERO_BY_ID !== 'undefined' && HERO_BY_ID[u.id]) h = HERO_BY_ID[u.id];
  if (!h) h = { id:(u && u.id) || '', role:(u && u.role) || 'tank', tag:'guard', grade:0 };
  return h;
}

/* ---- 캔버스 초기화 · DPR 해상도 대응 (최대 2) ---- */
function fxcEnabledAll(){
  return (typeof fxEnabled === 'function') ? fxEnabled() : true;
}
/* 궁극기 대형 연출 전용 옵션 — S.fx(스킬 이펙트) + S.ultFx(궁극기 이펙트) 둘 다 존중 */
function fxcUltEnabled(){
  if (typeof fxEnabled === 'function' && !fxEnabled()) return false;
  if (typeof S !== 'undefined' && S && S.ultFx === false) return false;
  return true;
}
function fxcCssSize(){
  var c = FXC.canvas;
  if (c){
    var w = c.clientWidth, h = c.clientHeight;
    if (!(w > 0 && h > 0) && typeof c.getBoundingClientRect === 'function'){
      try { var r = c.getBoundingClientRect(); var zz = (typeof pcScaleEffective === 'function') ? pcScaleEffective() : 1; if (!(zz > 0)) zz = 1; w = r.width / zz; h = r.height / zz; } catch(e){}
    }
    if (w > 0 && h > 0) return { w: w, h: h };
  }
  var a = null;
  try { a = document.getElementById('arena'); } catch(e){}
  if (a){
    var aw = a.clientWidth, ah = a.clientHeight;
    if (!(aw > 0 && ah > 0) && typeof a.getBoundingClientRect === 'function'){
      try { var ar = a.getBoundingClientRect(); aw = ar.width; ah = ar.height; } catch(e){}
    }
    if (aw > 0 && ah > 0) return { w: aw, h: ah };
  }
  return { w: 360, h: 240 };
}
function fxcPixelRatio(){
  var r = 1;
  if (typeof window !== 'undefined' && window && window.devicePixelRatio) r = window.devicePixelRatio;
  if (!(r > 0)) r = 1;
  /* v12 — Retina 3x 과부하 방지: 최대 1.5 배율
     🍎 iOS 저전력 가드 — 캔버스 픽셀 수를 줄여 가산 합성 GPU 메모리 급증 완화 (최대 1.25) */
  var cap = (FXC.lowPower ? Math.min(FXC_MAX_DPR, 1.25) : FXC_MAX_DPR);
  return Math.min(cap, Math.max(1, r));
}
function fxcResize(){
  var c = FXC.canvas, ctx = FXC.ctx;
  if (!c || !ctx) return false;
  var size = fxcCssSize();
  var dpr = fxcPixelRatio();
  FXC.w = size.w; FXC.h = size.h; FXC.dpr = dpr;
  var pw = Math.max(1, Math.round(size.w * dpr));
  var ph = Math.max(1, Math.round(size.h * dpr));
  if (c.width !== pw) c.width = pw;
  if (c.height !== ph) c.height = ph;
  if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return true;
}
function fxcBind(){
  var c = null;
  try { c = document.getElementById('fxCanvas'); } catch(e){}
  if (!c || typeof c.getContext !== 'function'){ FXC.canvas = c || null; FXC.ctx = null; return false; }
  FXC.canvas = c;
  try { FXC.ctx = c.getContext('2d') || null; } catch(e){ FXC.ctx = null; }
  if (!FXC.ctx) return false;
  fxcResize();
  if (typeof window !== 'undefined' && window.addEventListener){
    try { window.addEventListener('resize', fxcResize); } catch(e){}
    try { window.addEventListener('orientationchange', fxcResize); } catch(e){}
  }
  if (typeof ResizeObserver !== 'undefined'){
    try {
      FXC.ro = new ResizeObserver(function(){ fxcResize(); });
      var a = null;
      try { a = document.getElementById('arena'); } catch(e){}
      FXC.ro.observe(a || c);
    } catch(e){ FXC.ro = null; }
  }
  return true;
}
function fxcInit(){
  if (FXC.ctx) return true;
  if (FXC.inited) return false;
  FXC.inited = true;
  fxcLowPowerSetup();
  var ok = fxcBind();
  if (ok) fxcPreloadTextures();
  return ok;
}

/* ===== 🍎 iOS GPU 오버드로우 가드 (2026-12-22 실기기 핫픽스) =====
   같은 순간에 궁극기(성광 폭발·심판) + 스킬(흡혈 베기·천상의 빛기둥) + 다수 파티클이
   'lighter' 가산 합성으로 겹치면, iOS WKWebView 는 캔버스 한 프레임의 가산 블렌딩 면적이 커질 때
   GPU 메모리가 급증해 프로세스가 강제 종료(리로드)된다 — Stage 144 실기기 43초 기록.
   → iOS·모바일(저사양) 에서는 ① 동시 이펙트 상한·프레임당 그리기 예산을 낮추고
     ② 한 번에 그리는 'heavy'(대형 텍스처/마법진) 이펙트 수를 2개로 제한하고
     ③ 캔버스 해상도(DPR)도 1.25 로 제한한다. PC·데스크톱은 기존 그대로.
   🍎 v1.0.7 추가 다이어트 (11:14:27 Stage 179 · 11:37:50 Stage 150 iOS 18.7 PWA 강제 리로드 대응):
     · 동시 이펙트 96→56 · 그리기 예산 110→80 · heavy 3→2 · 같은 종류 heavy 교체
     · 광휘 폭발(lightRune·holyRay) · 흡혈 베기(clawRake·darkSlash) · 방패 돌진(shieldRush·ultCircle)의
       텍스처 겹침을 1장으로 줄이고 라디얼 그라데이션(빛망울·링)은 'lighter' 대신 source-over 로 그린다
     · 35-skills/40-ui 의 중복 속성 폭발(fxNova·fxDrain·fxBloodStorm) 을 iOS 에서 생략 */
function fxcLowPower(){
  try {
    if (typeof navigator === 'undefined') return false;
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    if (navigator.standalone === true && /Macintosh/.test(ua)) return true;
    if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) return true;
    if (/Android/.test(ua) && (navigator.maxTouchPoints || 0) > 0) return true;   /* 안드로이드 폼 — 같은 GPU 부담 */
  } catch (e) {}
  return false;   /* PC·데스크톱은 기존 그대로 (brief: iOS/모바일만 보강) */
}
function fxcLowPowerSetup(){
  if (FXC._lowPowerSet) return FXC.lowPower;
  FXC._lowPowerSet = true;
  FXC.lowPower = fxcLowPower();
  if (FXC.lowPower){
    /* v1.0.12 — 저전력 모드 표식을 html 에 남긴다: style.css 의 html.low-power 규칙이 bloodmoon::after·heroAura·
       보스/광폭화 오라·혈월 고리 같은 무한 대형 합성 레이어를 정적 opacity 로 경량화한다(진단 P2-9). */
    try { if (typeof document !== 'undefined' && document.documentElement) document.documentElement.classList.add('low-power'); } catch (e) {}
    /* 🍎 v1.0.7 iOS GPU 추가 다이어트 — 11:14:27 실기기 튕김(/err · Stage 179 · 윤회 20) 대응
       동시 이펙트 96 → 56 · 프레임당 그리기 예산 110 → 80 · heavy 동시 3 → 2
       (PC·데스크톱은 기존 그대로 유지) */
    FXC.limit = 56;          /* 동시 이펙트 180 → 96 → 56 */
    FXC.drawBudget = 80;     /* 프레임당 그리기 예산 */
    FXC.heavyCap = 2;        /* 동시 heavy(대형) 이펙트 2개 */
  } else {
    FXC.drawBudget = 260;
    FXC.heavyCap = 8;
  }
  return FXC.lowPower;
}
/* heavy 판정 — 대형 텍스처·다층 마법진·거대 링 계열 */
var FXC_HEAVY_KINDS = { holyRay:1, hammer:1, clawRake:1, ultCircle:1, meteorImpact:1, meteor:1, shieldDome:1, lightRune:1, darkSlash:1 };
function fxcHeavyCount(){
  var n = 0;
  for (var i = 0; i < FXC.items.length; i++){ if (FXC_HEAVY_KINDS[FXC.items[i].kind]) n++; }
  return n;
}
function fxcDropOneHeavy(){
  for (var i = 0; i < FXC.items.length; i++){
    if (FXC_HEAVY_KINDS[FXC.items[i].kind]){ FXC.items.splice(i, 1); return true; }
  }
  return false;
}

/* ---- 아레나 상대 좌표 (DOM 실제 좌표 우선, 실패 시 기존 % 좌표 폴백) ---- */
function fxcPosForRole(role){
  var el = null;
  try {
    if (role === 'enemy') el = document.getElementById('enemyBox');
    else if (role === 'tank') el = document.getElementById('artTank') || document.getElementById('unitTank');
    else if (role === 'dealer') el = document.getElementById('artDealer') || document.getElementById('unitDealer');
    else if (role === 'healer') el = document.getElementById('artHealer') || document.getElementById('unitHealer');
  } catch(e){}
  var c = FXC.canvas;
  if (el && c && typeof el.getBoundingClientRect === 'function' && typeof c.getBoundingClientRect === 'function'){
    try {
      var cr = c.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (cr && r && cr.width > 0 && r.width > 0){
        /* 🖥 PC 배율 — CSS zoom 이 걸린 #app 안에서는 getBoundingClientRect 가 화면 기준(확대된) 픽셀로 돌아온다.
           캔버스 내부 좌표계는 layout px(clientWidth 기준 · FXC.w)이므로 두 좌표계의 차이를 scale 로 나눠 맞춘다.
           scale = 화면 rect 폭 ÷ layout 폭 — 이렇게 해야 배율 1.15~2.2 어느 값에서도 이펙트·투사체·피격이 정확히 유닛 위에 그려진다. */
        var lw = c.clientWidth || cr.width;
        var sc = (lw > 0) ? (cr.width / lw) : 1;
        if (!(sc > 0.01) || !isFinite(sc)) sc = 1;
        var dx = (r.left + r.width / 2 - cr.left) / sc;
        if (role === 'enemy') return { x: dx, y: (r.top + r.height * 0.52 - cr.top) / sc };
        /* 아군은 유닛 본체(.unit-art) 발밑 중앙 — 시전 링·참격이 실제 발 위치에 그려진다 */
        return { x: dx, y: (r.bottom - cr.top - r.height * 0.05) / sc };
      }
    } catch(e){}
  }
  var size = { w: FXC.w || fxcCssSize().w, h: FXC.h || fxcCssSize().h };
  var p;
  if (role === 'enemy') p = (typeof enemyPos === 'function') ? enemyPos() : { x: 78, y: 52 };
  else p = (typeof unitPos === 'function') ? unitPos(role) : { x: 30, y: 60 };
  return {
    x: p.x / 100 * size.w,
    y: (role === 'enemy' ? p.y + 10 : p.y + 16) / 100 * size.h
  };
}

/* ---- 아이템 추가 · rAF 루프 (액티브 0개 시 즉시 정지) ---- */
function fxcAdd(it){
  if (!it || !it.kind) return null;
  if (!fxcInit()) return null;
  if (!fxcEnabledAll()) return null;
  /* 🍎 v1.0.7 iOS: heavy 동시 2개 제한 — 같은 종류의 이전 heavy 는 먼저 교체하고(겹침 방지),
     상한에 닿으면 가장 오래된 heavy 를 내보낸 뒤 새 것을 넣는다 */
  if (FXC.lowPower && FXC_HEAVY_KINDS[it.kind]){
    for (var hk = FXC.items.length - 1; hk >= 0; hk--){
      if (FXC.items[hk].kind === it.kind){ FXC.items.splice(hk, 1); break; }
    }
    if (fxcHeavyCount() >= (FXC.heavyCap || 2)) fxcDropOneHeavy();
  }
  if (FXC.items.length >= FXC.limit){
    for (var i = 0; i < FXC.items.length; i++){
      if (FXC.items[i].kind === 'vignette'){ FXC.items.splice(i, 1); break; }
    }
    if (FXC.items.length >= FXC.limit) FXC.items.shift();
  }
  it.t = -(it.delay || 0);
  if (!(it.dur > 0)) it.dur = 0.4;
  it.started = false;
  /* v12 — 팔레트를 아이템 생성 시 1회만 계산해 매 프레임 fxcTheme 호출/할당 제거 */
  if (!it.pal) it.pal = fxcTheme(it.color || it.elem);
  FXC.items.push(it);
  fxcStart();
  return it;
}
function fxcStart(){
  if (FXC.running) return;
  if (!FXC.items.length) return;
  FXC.running = true;
  FXC.idle = false;
  FXC.lastTs = 0;
  FXC._skips = 0;
  FXC._first = true;
  if (typeof requestAnimationFrame === 'function') FXC.raf = requestAnimationFrame(fxcFrame);
}
/* Idle Sleep — 그릴 이펙트가 0개면 clearRect 1회 후 rAF 예약을 멈춘다. 새 이펙트가 fxcAdd → fxcStart 로 깨운다. */
function fxcSleep(){
  FXC.running = false;
  FXC.raf = 0;
  FXC.idle = true;
  FXC._skips = 0;
  fxcClear();
}
function fxcFrame(ts){
  if (!FXC.running) return;
  if (!FXC.items.length){ fxcSleep(); return; }
  /* 첫 프레임은 바로 그린다 (v12 이전과 동일한 dt=0.016 동작 유지) */
  if (FXC._first){
    FXC._first = false;
    FXC.lastTs = ts;
    FXC._frames = (FXC._frames || 0) + 1;
    fxcTick(0.016);
    if (FXC.running && FXC.items.length) FXC.raf = requestAnimationFrame(fxcFrame);
    return;
  }
  if (!FXC.lastTs) FXC.lastTs = ts;
  var elapsed = ts - FXC.lastTs;
  if (!(elapsed >= 0)) elapsed = 0;
  /* 30fps 프레임 게이트 — 다음 rAF 차례는 건너뛰고 그리지 않는다 (GPU 발열 절반) */
  if (elapsed < FXC_FRAME_MS - 1.5){
    FXC._skips = (FXC._skips || 0) + 1;
    if (FXC.running && FXC.items.length) FXC.raf = requestAnimationFrame(fxcFrame);
    return;
  }
  FXC.lastTs = ts;
  FXC._skips = 0;
  FXC._frames = (FXC._frames || 0) + 1;
  var dt = elapsed / 1000;
  if (!(dt > 0) || dt > 0.12) dt = 0.016;
  fxcTick(dt);
  /* 남은 이펙트가 있으면 다음 프레임을 예약, 0개가 되면 루프 종료 */
  if (FXC.running && FXC.items.length) FXC.raf = requestAnimationFrame(fxcFrame);
}
function fxcStop(){
  if (FXC.raf && typeof cancelAnimationFrame === 'function'){ try { cancelAnimationFrame(FXC.raf); } catch (e) {} }
  FXC.running = false; FXC.raf = 0; FXC.items = []; FXC.idle = true;
  fxcClear();
}
function fxcClear(){
  var ctx = FXC.ctx;
  if (!ctx) return;
  try { ctx.clearRect(0, 0, FXC.w || 360, FXC.h || 240); } catch(e){}
}
function fxcStep(it, dt){
  if (it.kind === 'particle'){
    it.vy += (it.g || 0) * dt;
    it.x += (it.vx || 0) * dt;
    it.y += (it.vy || 0) * dt;
  }
}
function fxcTick(dt){
  if (!(dt > 0)) dt = 0.016;
  var arr = FXC.items, i, it;
  var arrived = FXC._arrived || (FXC._arrived = []);   /* v12 — 매 프레임 배열 할당 제거 (재사용 버퍼) */
  arrived.length = 0;
  for (i = arr.length - 1; i >= 0; i--){
    it = arr[i];
    it.t += dt;
    if (it.t >= 0 && !it.started) it.started = true;
    if (it.t >= it.dur){
      arrived.push(it);
      arr.splice(i, 1);
    } else if (it.t >= 0){
      fxcStep(it, dt);
    }
  }
  for (i = 0; i < arrived.length; i++) fxcArrive(arrived[i]);
  arrived.length = 0;
  FXC._drawn = 0;
  fxcDrawAll();
  if (!FXC.items.length) fxcSleep();
}

/* ---- 빛 헬퍼 (선·호 미사용) — 그라디언트 사각 채움 + 스프라이트만 사용 ---- */
/* 🍎 그라디언트 캐시 — 예전에는 빛망울/링 1회마다 createRadialGradient 를 새로 만들어(프레임당 수십~수백 개)
   iOS WKWebView 에서 GC·GPU 부담이 졌다. 팔레트 색·반지름 버킷 단위로 재사용한다. */
var FXC_GRAD_CACHE = {}, FXC_GRAD_CACHE_N = 0;
function fxcGradCacheKey(kind, r, c1, c2, c3){
  return kind + '|' + Math.max(1, Math.round(r / 4) * 4) + '|' + c1 + '|' + c2 + '|' + c3;
}
function fxcCachePut(key, g){
  if (FXC_GRAD_CACHE_N > 240){ FXC_GRAD_CACHE = {}; FXC_GRAD_CACHE_N = 0; }
  FXC_GRAD_CACHE[key] = g; FXC_GRAD_CACHE_N++;
}
/* 부드러운 빛망울 — 원형 그라디언트를 사각 채움(fillRect)으로 그린다 (경로·호·스트로크 미사용) */
function fxcGlowDot(ctx, x, y, r, pal, a){
  if (!(r > 0) || !(a > 0)) return;
  if (typeof ctx.createRadialGradient === 'function'){
    var e55 = fxcRgba(pal.edge, 0.55), e0 = fxcRgba(pal.edge, 0);
    var gk = fxcGradCacheKey('dot', r, pal.core, pal.main, pal.edge);
    var g = FXC_GRAD_CACHE[gk];
    if (!g){
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, r));
      if (g && g.addColorStop){
        g.addColorStop(0, pal.core);
        g.addColorStop(0.28, pal.main);
        g.addColorStop(0.62, e55);
        g.addColorStop(1, e0);
        fxcCachePut(gk, g);
      } else { g = null; }
    }
    if (g){
      ctx.save();
      /* 🍎 v1.0.7 iOS — 큰 라디얼 그라데이션 빛망울은 가산('lighter') 대신 source-over 로 그려
         가산 블렌딩 면적 급증(강제 리로드)을 막는다. PC 연출은 기존 그대로. */
      if (FXC.lowPower) ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = fxcClamp01(a);
      ctx.translate(x, y);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
      return;
    }
  }
  /* 그라디언트 미지원 환경 폴백 — 흐린 사각 빛무리 (호 미사용) */
  ctx.save();
  ctx.globalAlpha = fxcClamp01(a) * 0.4;
  ctx.fillStyle = pal.main;
  ctx.fillRect(x - r * 0.62, y - r * 0.62, r * 1.24, r * 1.24);
  ctx.restore();
}
/* 부드러운 글로우 링 — 호(arc)·스트로크 대신 원형(또는 지면 원근으로 납작한) 그라디언트 밴드 */
function fxcSoftRing(ctx, x, y, r, color, alpha, flat, thick){
  if (!(r > 0) || !(alpha > 0)) return;
  var bw = Math.max(0.12, thick == null ? 0.34 : thick);
  if (typeof ctx.createRadialGradient === 'function'){
    var rk = Math.max(1, Math.round(r / 4) * 4);
    var rk0 = Math.round(rk * (1 - bw) / 4) * 4;
    var gk = 'ring|' + rk + '|' + rk0 + '|' + color;
    var g = FXC_GRAD_CACHE[gk];
    if (!g){
      g = ctx.createRadialGradient(0, 0, Math.max(0, rk0), 0, 0, rk * 1.08);
      if (g && g.addColorStop){
        g.addColorStop(0, fxcRgba(color, 0));
        g.addColorStop(0.52, fxcRgba(color, 0.9));
        g.addColorStop(0.8, fxcRgba(color, 0.32));
        g.addColorStop(1, fxcRgba(color, 0));
        fxcCachePut(gk, g);
      } else { g = null; }
    }
    if (g){
      ctx.save();
      if (FXC.lowPower) ctx.globalCompositeOperation = 'source-over';   /* 🍎 v1.0.7 iOS — 발광 링도 비가산으로 */
      ctx.translate(x, y);
      if (flat) ctx.scale(1, flat);
      ctx.globalAlpha = fxcClamp01(alpha);
      ctx.fillStyle = g;
      var rr = 1.12 * Math.max(1, Math.round(r / 4) * 4) / r;
      ctx.fillRect(-r * rr, -r * rr, r * rr * 2, r * rr * 2);
      ctx.restore();
      return;
    }
  }
  ctx.save();
  ctx.translate(x, y);
  if (flat) ctx.scale(1, flat);
  ctx.globalAlpha = fxcClamp01(alpha) * 0.4;
  ctx.fillStyle = color;
  ctx.fillRect(-r * 0.94, -r * 0.94, r * 1.88, r * 1.88);
  ctx.restore();
}
/* 지면 시전/충격 링 — 지면 원근(0.42) 글로우 밴드 */
function fxcGroundRing(ctx, x, y, r, color, lw, alpha){
  fxcSoftRing(ctx, x, y, r, color, alpha, 0.42, 0.34);
}
/* 공중 글로우 링 */
function fxcAirRing(ctx, x, y, r, color, lw, alpha){
  fxcSoftRing(ctx, x, y, r, color, alpha, 0, 0.3);
}
/* 회전하는 룬 빛망울 링 — 선 눈금 대신 부드러운 빛점 n개를 원 위에 배치 */
function fxcDotRing(ctx, x, y, r, n, rot, size, pal, alpha, flat){
  if (!(r > 0) || !(n > 0) || !(alpha > 0)) return;
  var fy = flat || 1;
  for (var i = 0; i < n; i++){
    var ang = Math.PI * 2 * i / n + (rot || 0);
    fxcGlowDot(ctx, x + Math.cos(ang) * r, y + Math.sin(ang) * r * fy, size, pal, alpha);
  }
}
function fxcProjPoint(it, u){
  return {
    x: it.sx + (it.tx - it.sx) * u,
    y: it.sy + (it.ty - it.sy) * u - Math.sin(u * Math.PI) * (it.bend || 0)
  };
}

/* ---- 프레임 그리기 ---- */
function fxcDrawAll(){
  var ctx = FXC.ctx;
  if (!ctx) return;
  var arr = FXC.items, i, it;
  try {
    ctx.clearRect(0, 0, FXC.w || 360, FXC.h || 240);
    var budget = FXC.drawBudget || 260;
    var drawn = 0;
    for (i = 0; i < arr.length; i++){
      it = arr[i];
      if (it.t < 0) continue;
      if (it.kind === 'vignette'){ if (!FXC.lowPower) fxcDrawVignette(ctx, it); continue; }   /* 🍎 iOS: 전화면 비네트 생략 */
      if (drawn >= budget) continue;        /* 🍎 프레임당 그리기 예산 — 가산 합성 면적 폭증 방지 */
      drawn++;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fxcDrawItem(ctx, it);
      ctx.restore();
      FXC._drawn = (FXC._drawn || 0) + 1;
    }
  } catch(e){}
}
function fxcDrawVignette(ctx, it){
  var p = fxcClamp01(it.t / it.dur);
  var a = (it.power || 0.68) * (p < 0.18 ? p / 0.18 : 1) * Math.pow(1 - p, 1.15);
  if (!(a > 0)) return;
  var w = FXC.w || 360, h = FXC.h || 240;
  ctx.save();
  ctx.globalAlpha = 1;
  if (typeof ctx.createRadialGradient === 'function'){
    var g = ctx.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * 0.18, w * 0.5, h * 0.52, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(4,2,10,0)');
    g.addColorStop(0.55, 'rgba(4,2,10,' + (a * 0.35).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(0,0,0,' + a.toFixed(3) + ')');
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = 'rgba(0,0,0,' + (a * 0.6).toFixed(3) + ')';
  }
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function fxcDrawItem(ctx, it){
  var pal = it.pal || fxcTheme(it.color || it.elem);
  var p = fxcClamp01(it.t / it.dur);
  var e = fxcEaseOut(p);
  var a = 1 - p;
  var i, k;

  switch (it.kind){
    case 'castRing': {
      var R0 = it.r0 || 12, R1 = it.r1 || 34;
      var rr = R0 + (R1 - R0) * e;
      var la = a * (0.95 - 0.3 * p);
      if (FXC.lowPower){ fxcSoftRing(ctx, it.x, it.y, rr, pal.main, la * 0.8, 0.42, 0.34); break; }   /* 🍎 iOS: 링 1개만 */
      /* 지면 시전 링 — 호 대신 그라디언트 글로우 밴드 */
      fxcSoftRing(ctx, it.x, it.y, rr, pal.main, la, 0.42, 0.34);
      fxcSoftRing(ctx, it.x, it.y, rr * 0.68, pal.core, la * 0.75, 0.42, 0.24);
      /* 회전 룬 빛망울 8개 (선 눈금 제거) */
      fxcDotRing(ctx, it.x, it.y, rr * 0.84, 8, it.t * 3.2, Math.max(1.6, rr * 0.13), pal, la * 0.85, 0.42);
      fxcGlowDot(ctx, it.x, it.y - 4, rr * 1.15, pal, la * 0.5);
      break;
    }

    case 'slash': {
      var dx = it.tx - it.sx, dy = it.ty - it.sy;
      var dir = Math.atan2(dy, dx);
      var rot = it.rot || 0;
      var big = it.big || it.heavy;
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 참격 텍스처 1장만(교차 하이라이트·글로우 생략) + 약간 축소 */
        var Rp = Math.max(24, Math.min(FXC.w || 360, FXC.h || 240) * (big ? 0.22 : 0.18)) * (it.scale || 1);
        var spAp = fxcFade(p, 0.12, 1.2);
        var spSp = Rp * (big ? 1.62 : 1.40) * (0.62 + 0.5 * e);
        if (!fxcSprite(ctx, 'slash', it.tx - Math.cos(dir + rot) * Rp * 0.16, it.ty - Math.sin(dir + rot) * Rp * 0.16, spSp, spSp, dir + rot, spAp * 0.95, 1, rot < 0 ? -1 : 1))
          fxcGlowDot(ctx, it.tx, it.ty, Rp * 0.5, pal, spAp * 0.7);
        break;
      }
      var R = Math.max(24, Math.min(FXC.w || 360, FXC.h || 240) * (big ? 0.26 : 0.21)) * (it.scale || 1);
      /* 고퀄 참격 텍스처(vfx_slash) — 타겟 중심으로 큼직한 대각선 참격(rot ±40°) · 확대·페이드 */
      var spA = fxcFade(p, 0.12, 1.2);
      var spS = R * (big ? 1.83 : 1.57) * (0.62 + 0.55 * e);
      if (fxcSprite(ctx, 'slash', it.tx - Math.cos(dir + rot) * R * 0.16, it.ty - Math.sin(dir + rot) * R * 0.16,
                    spS, spS, dir + rot, spA * (big ? 1 : 0.96), 1, rot < 0 ? -1 : 1)){
        /* 날카로운 칼날 궤적 — 같은 참격을 살짝 교차시켜 가는 하이라이트를 겹친다 */
        fxcSprite(ctx, 'slash', it.tx - Math.cos(dir + rot) * R * 0.16, it.ty - Math.sin(dir + rot) * R * 0.16,
                  spS * 0.9, spS * 0.9, dir + rot * 0.82, spA * 0.55, 1, rot < 0 ? 1 : -1);
        fxcGlowDot(ctx, it.tx, it.ty, R * (0.34 + 0.22 * e), pal, spA * 0.3);
        break;
      }
      /* 스프라이트 미로드 폴백 — 참격 아크를 따라 빛망울을 연속 배치 (선·호 미사용) */
      var cx = it.tx - Math.cos(dir + rot) * R * 0.50;
      var cy = it.ty - Math.sin(dir + rot) * R * 0.50;
      var a0 = dir + rot - 0.95;
      for (k = 0; k <= 10; k++){
        var uq = k / 10;
        var aq = a0 + 1.9 * e * uq;
        var fadeQ = Math.sin(uq * Math.PI);
        fxcGlowDot(ctx, cx + Math.cos(aq) * R, cy + Math.sin(aq) * R, R * (0.16 + 0.2 * fadeQ) * (big ? 1.25 : 1), pal, a * (0.3 + 0.6 * fadeQ));
      }
      fxcGlowDot(ctx, cx + Math.cos(a0 + 1.9 * e) * R, cy + Math.sin(a0 + 1.9 * e) * R, big ? 18 : 12, pal, a * 0.95);
      break;
    }

    case 'proj': {
      var cur = fxcProjPoint(it, e);
      var trN = it.trail || 10;
      if (FXC.lowPower) trN = Math.min(trN, 3);   /* 🍎 v1.0.7 iOS — 꼬리 스프라이트 12 → 3 */
      var sz = (it.size || 7);
      var style = it.style || 'orb';
      var mdx = it.tx - it.sx, mdy = it.ty - it.sy;
      var mrot = (mdx || mdy) ? (Math.atan2(-mdy, -mdx) + Math.PI / 4) : -0.26;

      /* ☄ 유성 궤적 — vfx_fire 불꽃 꼬리 + vfx_meteor 본체를 궤적을 따라 크기·알파 페이드로 연속 배치 */
      if (style === 'meteor'){
        var mtr = FXC.lowPower ? 3 : 15;   /* 🍎 iOS: 유성 꼬리 15 → 3 */
        var msz = sz * 1.35;
        for (k = mtr; k >= 1; k--){
          var um = e - k * 0.048;
          if (um < 0) continue;
          var qm = fxcProjPoint(it, um);
          var tm = k / (mtr + 1);
          var sm = msz * (7.0 - 4.4 * tm);
          var mfa = a * (0.86 - 0.64 * tm);
          if (!fxcSprite(ctx, 'fire', qm.x, qm.y, sm, sm, it.t * 1.6 + (k % 2 ? 0.25 : -0.25), mfa))
            fxcGlowDot(ctx, qm.x, qm.y, msz * (2.4 - 1.5 * tm), pal, mfa * 0.9);
        }
        if (!fxcSprite(ctx, 'meteor', cur.x, cur.y, msz * 8.2, msz * 8.2, mrot, a * 0.98))
          fxcGlowDot(ctx, cur.x, cur.y, msz * 3.6, pal, a * 0.95);
        fxcGlowDot(ctx, cur.x, cur.y, msz * 3.2, pal, a * 0.85);
        for (k = 0; k < 3; k++){
          var mox = (fxcRnd(it.sy + k, it.t * 8 + k) - 0.5) * msz * 2.4;
          var moy = -k * msz * 0.7;
          fxcGlowDot(ctx, cur.x + mox, cur.y + moy, msz * (1.5 - k * 0.25), pal, a * (0.8 - k * 0.2));
        }
        break;
      }

      /* 🔮 v11 마법사·사제 마력 구체(it.orb / orb·bolt) — 둥근 속성 마력탄:
         속성 텍스처 몸체 + 밝은 코어 + 빛망울 꼬리 + 소용돌이 글로우 링 (창날/구체 아님) */
      if (it.orb || style === 'orb' || style === 'bolt'){
        var obody2 = fxcElemTex(it.elem);
        for (k = trN; k >= 1; k--){
          var uo = e - k * 0.032;
          if (uo < 0) continue;
          var qo = fxcProjPoint(it, uo);
          var tor = 1 - k / (trN + 1);
          fxcGlowDot(ctx, qo.x, qo.y, Math.max(1.2, sz * (0.55 + 0.75 * tor) * tor), pal, a * tor * 0.6);
          if (obody2 && k % 3 === 0) fxcSprite(ctx, obody2, qo.x, qo.y, sz * (2.0 + 2.2 * tor), sz * (2.0 + 2.2 * tor), it.t * 1.6 + k, a * tor * 0.45);
        }
        fxcSoftRing(ctx, cur.x, cur.y, sz * (2.0 + 0.5 * Math.sin(it.t * 18)), pal.glow, a * 0.6, 0, 0.34);
        if (obody2) fxcSprite(ctx, obody2, cur.x, cur.y, sz * 4.6, sz * 4.6, it.t * 2.2, a * 0.95);
        fxcGlowDot(ctx, cur.x, cur.y, sz * 2.6, pal, a * 0.92);
        fxcGlowDot(ctx, cur.x, cur.y, sz * 1.15, { core:'#ffffff', main: pal.core, edge: pal.main, glow: pal.core }, a * 0.96);
        break;
      }
      if (style === 'enemy') pal = { core:'#ffd0d0', main:'#ff3b52', edge:'#7d1b28', glow:'#ff6b7a' };
      /* 진행 방향(회전각) — 창·화살·속성 투사체 모두 이 방향으로 길게 뻗는다 */
      var qPrev = fxcProjPoint(it, Math.max(0, e - 0.05));
      var pang = (cur.x === qPrev.x && cur.y === qPrev.y) ? 0 : Math.atan2(cur.y - qPrev.y, cur.x - qPrev.x);
      /* 🏹 v9 화살·빛창 투사체 — vfx_arrow 를 진행 방향으로 회전 정렬해 꽂는다.
         (원본 텍스처의 화살촉이 오른쪽 위 45° → +π/4 보정. 회전각 pang + Math.PI / 4)
         꼬리 궤적은 같은 화살을 작게·흐리게 뒤에 깔아 진행 방향을 선명하게 보여준다. */
      if (style === 'arrow'){
        var aW = sz * (it.heavy ? 7.8 : 6.8);
        var aRot = pang + Math.PI / 4;
        /* 🔱 v1.0.15m — 창(spear) 긁는 느낌 강화: 궤적 뒤로 길게 늘인 vfx_slash 빛줄기(잔상)를 한 겹 깔고
           창끝에 빗겨 교차하는 짧은 호 참격을 얹어, 찌르기보다 ‘쓸고 지나가는’ 타격감을 준다. */
        if (it.spear){
          var spW2 = sz * 2.9 * 2.9, spH2 = sz * 2.9 * 0.44;
          var spN = FXC.lowPower ? 3 : (trN + 2);
          for (k = spN; k >= 1; k--){
            var us = e - k * (FXC.lowPower ? 0.05 : 0.034);
            if (us < 0) continue;
            var qs = fxcProjPoint(it, us);
            var ts = 1 - k / (spN + 1.5);
            if (!fxcSprite(ctx, 'slash', qs.x, qs.y, spW2 * (0.45 + 0.55 * ts), spH2 * (0.5 + 0.5 * ts), pang, a * ts * 0.64))
              fxcGlowDot(ctx, qs.x, qs.y, Math.max(1.2, sz * ts * 1.8), pal, a * ts * 0.55);
          }
          if (!fxcSprite(ctx, 'slash', cur.x, cur.y, sz * 2.9 * 1.35, sz * 2.9 * 1.35, pang + 1.15, a * 0.72))
            fxcGlowDot(ctx, cur.x, cur.y, sz * 1.6, pal, a * 0.6);
        }
        for (k = trN; k >= 1; k--){
          var ua = e - k * 0.030;
          if (ua < 0) continue;
          var qa = fxcProjPoint(it, ua);
          var atr = 1 - k / (trN + 1);
          var ats = aW * (0.5 + 0.34 * atr);
          if (!fxcSprite(ctx, 'arrow', qa.x, qa.y, ats, ats, aRot, a * atr * 0.36))
            fxcGlowDot(ctx, qa.x, qa.y, Math.max(1.2, sz * atr * 1.5), pal, a * atr * 0.5);
        }
        var ahs = aW * (0.84 + 0.18 * e);
        if (!fxcSprite(ctx, 'arrow', cur.x, cur.y, ahs, ahs, aRot, a * 0.98))
          fxcGlowDot(ctx, cur.x, cur.y, sz * 1.8, pal, a * 0.9);
        fxcGlowDot(ctx, cur.x, cur.y, sz * 0.68, { core:'#ffffff', main: pal.core, edge: pal.main, glow: pal.core }, a * 0.82);
        break;
      }
      /* vfx_slash 를 진행 방향으로 길게 늘인 창날 — w × 2.2, h × 0.42 (기준 sz×2.9 정사각형 대비) */
      var spearW = (sz * 2.9) * 2.2, spearH = (sz * 2.9) * 0.42;
      var blade = (style !== 'enemy' && style !== 'beam');
      /* 궤적 — 창/화살/속성탄은 같은 참격을 뒤로 길게 늘어뜨리고, 그 외에는 빛망울 */
      for (k = trN; k >= 1; k--){
        var u2 = e - k * 0.030;
        if (u2 < 0) continue;
        var q0 = fxcProjPoint(it, u2);
        var tr = 1 - k / (trN + 1);
        var ta = a * tr;
        if (blade){
          var tw2 = spearW * (0.5 + 0.5 * tr), th2 = spearH * (0.5 + 0.5 * tr);
          if (!fxcSprite(ctx, 'slash', q0.x, q0.y, tw2, th2, pang, ta * 0.55))
            fxcGlowDot(ctx, q0.x, q0.y, Math.max(1.2, sz * tr * 1.5), pal, ta * 0.5);
        } else {
          fxcGlowDot(ctx, q0.x, q0.y, Math.max(1.2, sz * tr * 1.5), pal, ta * 0.62);
        }
      }
      /* 속성별 몸체 텍스처 — 구체 대신 속성 텍스처가 회전하며 날아간다 */
      if (style === 'ice') fxcSprite(ctx, 'ice', cur.x, cur.y, sz * 5.8, sz * 5.8, it.t * 2.4, a * 0.9);
      else if (style === 'dark') fxcSprite(ctx, 'dark', cur.x, cur.y, sz * 4.2, sz * 4.2, it.t * 1.8, a * 0.85);
      else if (style === 'fire') fxcSprite(ctx, 'fire', cur.x, cur.y, sz * 6.2, sz * 6.2, it.t * 2.0, a * 0.9);
      /* 빛 줄기(beam) — 시전자 → 현재 위치 사이에 빛망울 연속 배치 */
      if (style === 'beam'){
        for (k = 0; k <= 7; k++){
          var ub = (k + (it.t * 9 % 1)) / 8;
          if (ub > 1) continue;
          fxcGlowDot(ctx, it.sx + (cur.x - it.sx) * ub, it.sy + (cur.y - it.sy) * ub, sz * (1.5 - ub * 0.6), pal, a * 0.62);
        }
      }
      /* 투사체 머리 — 적 공격은 기존 붉은 타격선 */
      if (style === 'enemy'){
        fxcGlowDot(ctx, cur.x, cur.y, sz * 2.6, pal, a * 0.95);
        fxcGlowDot(ctx, cur.x, cur.y, sz * 1.0, { core:'#ffffff', main:'#ffb0b0', edge:'#ff3b52', glow:'#ff6b7a' }, a * 0.95);
        for (k = 1; k <= 4; k++){
          fxcGlowDot(ctx, cur.x - (cur.x - it.sx) * 0.06 * k, cur.y - (cur.y - it.sy) * 0.06 * k, sz * (1.6 - k * 0.25), pal, a * (0.55 - k * 0.1));
        }
        break;
      }
      if (blade){
        /* 원거리 창/화살 — 둥근 구체 대신 길게 늘인 vfx_slash 창날이 날아가 꽂힌다 */
        if (!fxcSprite(ctx, 'slash', cur.x, cur.y, spearW, spearH, pang, a * 0.96))
          fxcGlowDot(ctx, cur.x, cur.y, sz * 1.8, pal, a * 0.9);
        fxcGlowDot(ctx, cur.x, cur.y, sz * 0.62, { core:'#ffffff', main: pal.core, edge: pal.main, glow: pal.core }, a * 0.8);
        if (it.elem === 'fire' || style === 'fire'){
          for (k = 0; k < 2; k++){
            var ox = (fxcRnd(it.sy + k, it.t * 8 + k) - 0.5) * sz * 1.8;
            var oy = -k * sz * 0.6;
            fxcGlowDot(ctx, cur.x + ox, cur.y + oy, sz * (0.9 - k * 0.2), pal, a * (0.6 - k * 0.2));
          }
        }
      } else {
        /* 빛 줄기(beam) 머리 — 글로우 + 밝은 코어 */
        fxcGlowDot(ctx, cur.x, cur.y, sz * 2.0, pal, a * 0.85);
        fxcGlowDot(ctx, cur.x, cur.y, sz * 0.9, { core:'#ffffff', main: pal.core, edge: pal.main, glow: pal.core }, a * 0.9);
      }
      break;
    }

    case 'hammerSlam': {
      /* 🔨 v9 대지 충격파 — vfx_hammer 균열·충격파 링을 적 발밑에 묵직하게 터뜨린다 */
      var hsR = Math.max(34, Math.min(FXC.w || 360, FXC.h || 240) * 0.26) * (it.scale || 1) * (it.heavy ? 1.1 : 1);
      var hsA = fxcFade(p, 0.10, 1.25);
      var hsS = hsR * (1.55 + 0.95 * e);
      if (!fxcSprite(ctx, 'hammer', it.x, it.y + 4, hsS, hsS, (it.seed || 0) * 0.12, hsA * 0.98, 1, 0.86)){
        /* 스프라이트 미로드 폴백 — 지면 충격 링 + 코어 빛망울 */
        fxcSoftRing(ctx, it.x, it.y, hsR * (0.5 + 0.9 * e), pal.main, hsA * 0.95, 0.44, 0.36);
        fxcGlowDot(ctx, it.x, it.y, hsR * (0.4 + 0.4 * e), pal, hsA * 0.85);
      }
      fxcSoftRing(ctx, it.x, it.y + 6, hsR * (0.55 + 0.85 * e), pal.main, hsA * 0.72, 0.44, 0.32);
      fxcGlowDot(ctx, it.x, it.y, hsR * 0.46 * (1 - p * 0.5), { core:'#ffffff', main: pal.glow, edge: pal.main, glow: pal.glow }, hsA * 0.85);
      break;
    }

    case 'holyRay': {
      /* ✨ v9 천상의 빛기둥 — 화면 위쪽 하늘에서 적 위치까지 수직으로 내리꽂는 vfx_holy_ray */
      var hrA = fxcFade(p, 0.12, 1.1) * (it.alpha == null ? 1 : it.alpha);
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 빛기둥 텍스처 1장을 0.72배로만 (글로우·링·폴백 빛망울 생략) */
        var hrHlp = Math.max(80, (it.y + 16) * (it.scale || 1) * 0.9);
        fxcSprite(ctx, 'holy_ray', it.x, it.y + 10 - hrHlp / 2, Math.max(44, hrHlp * 0.52), hrHlp, 0, hrA * 0.9);
        break;
      }
      var hrGrow = Math.min(1, p / 0.22);
      var hrH = Math.max(80, (it.y + 16) * (it.scale || 1) * (0.68 + 0.32 * hrGrow));
      var hrW = Math.max(54, hrH * 0.6) * (0.82 + 0.18 * e);
      var hrCy = it.y + 10 - hrH / 2;
      if (!fxcSprite(ctx, 'holy_ray', it.x, hrCy, hrW, hrH, 0, hrA * 0.98)){
        /* 스프라이트 미로드 폴백 — 세로 그라디언트 빛기둥(선·호 미사용) */
        ctx.save();
        ctx.globalAlpha = hrA * 0.55;
        if (typeof ctx.createLinearGradient === 'function'){
          var hg2 = ctx.createLinearGradient(0, it.y, 0, it.y - hrH);
          hg2.addColorStop(0, fxcRgba(pal.main, 0.95));
          hg2.addColorStop(0.6, fxcRgba(pal.glow, 0.4));
          hg2.addColorStop(1, fxcRgba(pal.core, 0));
          ctx.fillStyle = hg2;
        } else ctx.fillStyle = pal.glow;
        ctx.fillRect(it.x - hrW * 0.22, it.y - hrH, hrW * 0.44, hrH);
        ctx.restore();
        for (k = 0; k < 5; k++){
          var hk = k / 4;
          fxcGlowDot(ctx, it.x, it.y - hrH * hk * 0.8, hrW * (0.3 - hk * 0.16), pal, hrA * (0.8 - hk * 0.5));
        }
      }
      fxcGlowDot(ctx, it.x, it.y, 34 * (it.scale || 1) * (0.7 + 0.4 * e), pal, hrA * 0.78);
      fxcSoftRing(ctx, it.x, it.y + 6, 34 * (it.scale || 1) * (0.6 + 0.6 * e), pal.main, hrA * 0.65, 0.42, 0.3);
      break;
    }

    case 'clawRake': {
      /* 🐾 v9 할퀴기 참격 — vfx_claw 3줄기 진홍/자줏빛 손톱이 적을 베고 지나간다 */
      /* v1.0.15k — 240px 아레나 대비 너무 컸던 할퀴기 크기 축소(0.25 → 0.16, 최소 34 → 24) */
      var crR = Math.max(24, Math.min(FXC.w || 360, FXC.h || 240) * 0.16) * (it.scale || 1) * (it.heavy ? 1.12 : 1);
      var crA = fxcFade(p, 0.08, 1.15);
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 흡혈 베기: 할퀴기 텍스처 1장만(이중 겹침·코어 글로우 생략) · 0.8배 */
        var crSp = crR * (1.9 + 0.45 * e);
        if (!fxcSprite(ctx, 'claw', it.x + (e - 0.5) * 10, it.y, crSp, crSp, (it.rot || 0) + (e - 0.5) * 0.22, crA * 0.95))
          fxcGlowDot(ctx, it.x, it.y, crR * 0.4, pal, crA * 0.7);
        break;
      }
      var crS = crR * (2.5 + 0.7 * e);
      var crRot = (it.rot || 0) + (e - 0.5) * 0.22;
      var crX = it.x + (e - 0.5) * 14;
      if (!fxcSprite(ctx, 'claw', crX, it.y, crS, crS, crRot, crA * 0.98)){
        /* 스프라이트 미로드 폴백 — 3줄기 빛망울 사선 */
        for (k = 0; k < 3; k++){
          var ck = k - 1;
          fxcGlowDot(ctx, it.x + ck * crR * 0.42, it.y + ck * crR * 0.16, crR * (0.34 - Math.abs(ck) * 0.08), pal, crA * 0.9);
        }
      }
      fxcSprite(ctx, 'claw', crX, it.y, crS * 0.86, crS * 0.86, crRot * 0.9, crA * 0.55);
      fxcGlowDot(ctx, it.x, it.y, crR * 0.55 * (1 - p * 0.4), { core:'#ffffff', main:'#ff8a9a', edge:'#ff5b6e', glow:'#ffb3bd' }, crA * 0.65);
      break;
    }

    case 'hitFlash': {
      var fr = (it.r || 36) * (0.75 + 0.55 * e) * (it.scale || 1);
      var fpal = it.white ? { core:'#ffffff', main:'#ffffff', edge: pal.main, glow:'#ffffff' } : pal;
      if (FXC.lowPower){
        /* 🍎 iOS — 속성 텍스처 1장(1.8배)만, 참격 조각·글로우 생략 */
        var ftexP = fxcElemTex(it.elem);
        if (!(ftexP && fxcSprite(ctx, ftexP, it.x, it.y, fr * 1.8, fr * 1.8, 0.4 + e * 1.5, a * 0.84)))
          fxcGlowDot(ctx, it.x, it.y, fr * 0.6, fpal, a * 0.85);
        break;
      }
      /* 속성 텍스처 본체가 적 위에서 선명하게 회전·확대되며 터진다 (빛망울 비중 축소) */
      var ftex = fxcElemTex(it.elem);
      var ftb = ftex ? fxcSprite(ctx, ftex, it.x, it.y, fr * 2.7, fr * 2.7, 0.4 + e * 1.5, a * 0.88, 1, 1) : false;
      if (!ftb){
        fxcGlowDot(ctx, it.x, it.y, fr, fpal, a * 0.95);
        fxcGlowDot(ctx, it.x, it.y, fr * (0.42 + 0.22 * e), { core:'#ffffff', main: fpal.glow, edge: fpal.main, glow:'#ffffff' }, a * 0.95);
      } else {
        fxcGlowDot(ctx, it.x, it.y, fr * (0.3 + 0.14 * e), { core:'#ffffff', main: fpal.glow, edge: fpal.main, glow:'#ffffff' }, a * 0.68);
      }
      /* 참격 섬광 — 십자선 제거, vfx_slash 조각을 회전·펼침 (미로드 시 빛망울) */
      var fsz = fr * 2.2 * (0.55 + 0.5 * e);
      if (!fxcSprite(ctx, 'slash', it.x, it.y, fsz, fsz, 0.7 + e * 0.5, a * 0.72, 1, -1))
        fxcGlowDot(ctx, it.x, it.y, fr * 0.8 * e, fpal, a * 0.7);
      break;
    }

    case 'hitSpark': {
      var n = it.n || 9;
      var sr = (it.r || 28) * (it.scale || 1);
      var seed = it.seed || 1;
      if (FXC.lowPower){
        /* 🍎 iOS — 스파크 4개까지 + 코어 빛망울만 (참격 조각·충격 링 생략) */
        fxcGlowDot(ctx, it.x, it.y, sr * (0.5 + 0.4 * p), pal, a * 0.8);
        var nL = Math.min(4, n);
        for (k = 0; k < nL; k++){
          var saL = Math.PI * 2 * k / nL + seed;
          var slL = sr * (0.5 + 0.7 * e);
          fxcGlowDot(ctx, it.x + Math.cos(saL) * slL, it.y + Math.sin(saL) * slL, sr * 0.22, pal, a * 0.85);
        }
        break;
      }
      fxcGlowDot(ctx, it.x, it.y, sr * (0.55 + 0.5 * p), pal, a * 0.9);
      /* 방사형 불똥 — 뾰족한 선 대신 작은 빛망울들이 바깥으로 흩어지며 사라진다 */
      for (k = 0; k < n; k++){
        var sa = Math.PI * 2 * k / n + seed;
        var sl = sr * (0.55 + 0.8 * e) * (0.72 + 0.55 * fxcRnd(seed, k));
        var sr2 = sr * (0.15 + 0.16 * fxcRnd(seed + 3, k));
        fxcGlowDot(ctx, it.x + Math.cos(sa) * sl, it.y + Math.sin(sa) * sl, sr2, pal, a * 0.95);
        fxcGlowDot(ctx, it.x + Math.cos(sa) * sl * 0.6, it.y + Math.sin(sa) * sl * 0.6, sr2 * 0.7, pal, a * 0.5);
      }
      /* 참격 스프라이트 조각으로 날카로움 보강 + 부드러운 충격 링 */
      var ssp = sr * 2.0 * (0.6 + 0.5 * e);
      fxcSprite(ctx, 'slash', it.x, it.y, ssp, ssp, seed + e * 0.9, a * 0.8, 1, 1);
      fxcSoftRing(ctx, it.x, it.y, sr * (0.35 + 0.85 * e), pal.main, a * 0.55, 0, 0.3);
      break;
    }

    case 'ring': {
      var r0 = it.r0 || 8, r1 = it.r1 || 40;
      var ur = r0 + (r1 - r0) * e;
      var rflat = it.ground ? 0.42 : 0;
      if (FXC.lowPower){ fxcSoftRing(ctx, it.x, it.y, ur, pal.main, a * 0.85, rflat, 0.34); break; }   /* 🍎 iOS: 1겹 링 */
      fxcSoftRing(ctx, it.x, it.y, ur, pal.main, a * 0.95, rflat, 0.34);
      fxcSoftRing(ctx, it.x, it.y, ur * 0.68, pal.core, a * 0.7, rflat, 0.24);
      break;
    }

    case 'particle': {
      var pa = 1 - p * p;
      var psize = (it.size || 2.4) * (1 - p * 0.4);
      if (FXC.lowPower){
        /* 🍎 iOS — 파티클당 빛망울 1개만 (코어 빛망울·꼬리·파편 스프라이트 생략) */
        fxcGlowDot(ctx, it.x, it.y, psize * 2.0, pal, pa * 0.85);
        break;
      }
      if (it.shape === 'shard'){
        /* 빙결 파편 — 다이아몬드 패스 대신 vfx_ice 스프라이트 조각을 회전·페이드 */
        var srot = (it.rot || 0) + it.t * (it.spin || 5);
        if (!fxcSprite(ctx, 'ice', it.x, it.y, psize * 7.5, psize * 7.5, srot, pa * 0.95))
          fxcGlowDot(ctx, it.x, it.y, psize * 2.4, pal, pa * 0.95);
      } else if (it.shape === 'spark'){
        /* 불똥 — 막대 선 대신 진행 방향으로 작은 빛망울 꼬리 */
        var vlen = Math.sqrt((it.vx || 0) * (it.vx || 0) + (it.vy || 0) * (it.vy || 0)) || 1;
        var ux = it.vx / vlen, uy = it.vy / vlen;
        fxcGlowDot(ctx, it.x, it.y, psize * 2.2, pal, pa * 0.95);
        fxcGlowDot(ctx, it.x - ux * psize * 1.6, it.y - uy * psize * 1.6, psize * 1.4, pal, pa * 0.55);
        fxcGlowDot(ctx, it.x - ux * psize * 3.0, it.y - uy * psize * 3.0, psize * 0.9, pal, pa * 0.3);
      } else {
        /* mote · ember · debris — 부드러운 빛망울 (+ 파편은 작은 스프라이트 조각이 회전) */
        fxcGlowDot(ctx, it.x, it.y, psize * 2.4, pal, pa * 0.95);
        fxcGlowDot(ctx, it.x, it.y, psize * 1.0, { core:'#ffffff', main: pal.core, edge: pal.main, glow: pal.core }, pa * 0.9);
        if (it.shape === 'debris') fxcSprite(ctx, 'slash', it.x, it.y, psize * 6.4, psize * 6.4, it.t * (it.spin || 4), pa * 0.62);
      }
      break;
    }

    case 'firePillar': {
      var fh = (it.h || 104) * (it.scale || 1);
      var fw = (it.w || 26) * (it.scale || 1);
      var grow = Math.min(1, p / 0.20);
      var hNow = fh * (0.35 + 0.65 * grow);
      /* 고퀄 화염 기둥 텍스처(vfx_fire) — 지면 기준으로 성장·페이드 */
      var fspH = fh * (0.72 + 0.55 * grow);
      var fspW = fspH * 1.04;
      if (!fxcSprite(ctx, 'fire', it.x + Math.sin(it.t * 11) * fw * 0.06, it.y - fspH * 0.45, fspW, fspH,
                     Math.sin(it.t * 8) * 0.02, a * 0.97)){
        /* 스프라이트 미로드 폴백 — 화염 빛망울을 층층이 쌓는다 (불꽃 패스 미사용) */
        for (k = 0; k < 6; k++){
          var fk = k / 5;
          fxcGlowDot(ctx, it.x + Math.sin(it.t * 9 + k) * fw * 0.18, it.y - hNow * (0.12 + fk * 0.78), fw * (1.25 - fk * 0.75), pal, a * (0.85 - fk * 0.5));
        }
      }
      fxcSoftRing(ctx, it.x, it.y, fw * (1.4 + 0.8 * e), pal.edge, a * 0.7, 0.42, 0.36);
      fxcGlowDot(ctx, it.x, it.y - hNow * 0.24, fw * 1.5, pal, a * 0.45);
      fxcGlowDot(ctx, it.x, it.y - hNow * 0.5, fw * 0.9, { core:'#ffffff', main: pal.glow, edge: pal.main, glow: pal.glow }, a * 0.35);
      break;
    }

    case 'iceRing': {
      var ir = (it.r || 36) * (it.scale || 1) * (0.75 + 0.35 * e);
      var rot = it.t * 2.8 * (it.dir || 1);
      /* 고퀄 서리 결정 폭발 텍스처(vfx_ice) */
      if (!fxcSprite(ctx, 'ice', it.x, it.y - 6, ir * 3.9, ir * 3.9, rot * 0.45, a * 0.97, 1, 0.9)){
        /* 스프라이트 미로드 폴백 — 육각 링 대신 빙결 빛망울 링 */
        fxcDotRing(ctx, it.x, it.y - 6, ir * 0.92, 10, rot, ir * 0.32, pal, a * 0.9, 0.46);
      }
      fxcSoftRing(ctx, it.x, it.y, ir * 1.05, pal.main, a * 0.7, 0.46, 0.3);
      fxcGlowDot(ctx, it.x, it.y - 8, ir * 0.9, pal, a * 0.45);
      break;
    }

    case 'thunder': {
      var tseed = it.seed || 1;
      var dxT = it.tx - it.sx, dyT = it.ty - it.sy;
      var lenT = Math.sqrt(dxT * dxT + dyT * dyT) || 1;
      /* 고퀄 번개 텍스처(vfx_thunder) — 낙하 지점 중심으로 확대·페이드 + 번쩍임 */
      var tsz = Math.max(124, lenT * 1.3) * (it.scale || 1) * (0.85 + 0.22 * e);
      var tflick = 0.72 + 0.28 * Math.abs(Math.sin(it.t * 46 + (it.seed || 0)));
      if (!fxcSprite(ctx, 'thunder', (it.sx + it.tx) / 2, (it.sy + it.ty) / 2 + 9, tsz, tsz, 0, a * tflick * 0.98)){
        /* 스프라이트 미로드 폴백 — 지그재그 선 대신 번개 경로를 따라 빛망울 연속 배치 */
        var nxT = -dyT / lenT, nyT = dxT / lenT;
        for (var ti = 0; ti <= 14; ti++){
          var tt = ti / 14;
          var jit = (ti === 0 || ti === 14) ? 0 : (fxcRnd(tseed, ti) - 0.5) * Math.min(40, lenT * 0.2);
          var txq = it.sx + dxT * tt + nxT * jit;
          var tyq = it.sy + dyT * tt + nyT * jit;
          fxcGlowDot(ctx, txq, tyq, 11 * (it.scale || 1) * (0.7 + 0.4 * tflick), { core:'#ffffff', main: pal.main, edge: pal.edge, glow: pal.glow }, a * tflick * 0.95);
          if (ti % 3 === 0) fxcGlowDot(ctx, txq + nxT * 16, tyq + nyT * 16, 6 * (it.scale || 1), pal, a * tflick * 0.6);
        }
      }
      /* 착탄 코어 플래시 + 충격 글로우 링 */
      fxcGlowDot(ctx, it.tx, it.ty, 30 * (0.6 + 0.6 * p) * (it.scale || 1), { core:'#ffffff', main: pal.main, edge: pal.edge, glow: pal.glow }, a * 0.9);
      fxcSoftRing(ctx, it.tx, it.ty, 26 * (0.6 + 0.8 * e) * (it.scale || 1), pal.main, a * 0.6, 0, 0.3);
      break;
    }

    case 'earthCrack': {
      var ecR = (it.r || 46) * (it.scale || 1) * (0.35 + 0.85 * e);
      fxcSoftRing(ctx, it.x, it.y, ecR, pal.main, a * 0.95, 0.44, 0.36);
      fxcSoftRing(ctx, it.x, it.y, ecR * 0.64, pal.glow, a * 0.7, 0.44, 0.26);
      var cseed = it.seed || 3;
      for (i = 0; i < 8; i++){
        var ca = Math.PI * 2 * i / 8 + cseed;
        /* 균열선 대신 방사형 빛망울 + 대지 파편 스프라이트 조각 */
        fxcGlowDot(ctx, it.x + Math.cos(ca) * ecR * 0.3, it.y + Math.sin(ca) * ecR * 0.3 * 0.44, ecR * 0.26, pal, a * 0.9);
        fxcGlowDot(ctx, it.x + Math.cos(ca) * ecR * 0.64, it.y + Math.sin(ca) * ecR * 0.64 * 0.44, ecR * 0.2, pal, a * 0.75);
        fxcGlowDot(ctx, it.x + Math.cos(ca) * ecR * 0.95, it.y + Math.sin(ca) * ecR * 0.95 * 0.44, ecR * 0.14, pal, a * 0.55);
        fxcSprite(ctx, 'slash', it.x + Math.cos(ca) * ecR * 0.6, it.y + Math.sin(ca) * ecR * 0.6 * 0.44 - ecR * 0.12 * e, ecR * 0.9, ecR * 0.9, ca + it.t * 2, a * 0.5, 1, 1);
      }
      fxcGlowDot(ctx, it.x, it.y - 6, ecR * 0.8, pal, a * 0.35);
      break;
    }

    case 'darkSlash': {
      var dsR = Math.max(30, Math.min(FXC.w || 360, FXC.h || 240) * 0.26) * (it.scale || 1);
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 심연 텍스처 1장(약 0.72배)만 (참격 조각·코어 글로우 생략) */
        var dsszL = dsR * 1.9 * (0.62 + 0.5 * e);
        if (!fxcSprite(ctx, 'dark', it.x, it.y, dsszL, dsszL, it.t * 1.4, a * 0.9))
          fxcGlowDot(ctx, it.x, it.y, dsR * 0.55, pal, a * 0.7);
        break;
      }
      /* 고퀄 심연 균열 폭발 텍스처(vfx_dark) */
      var dssz = dsR * 2.75 * (0.62 + 0.55 * e);
      if (!fxcSprite(ctx, 'dark', it.x, it.y, dssz, dssz, it.t * 1.4, a * 0.97)){
        /* 스프라이트 미로드 폴백 — 심연 빛망울을 사선으로 흩뿌린다 */
        for (k = 0; k < 9; k++){
          var ku = k / 8 - 0.5;
          fxcGlowDot(ctx, it.x + ku * dsR * 2, it.y - ku * dsR * 1.9, dsR * (0.42 - Math.abs(ku) * 0.3), pal, a * 0.9);
        }
      }
      /* 심연을 가르는 참격 스프라이트 조각 + 크림슨 코어 빛망울 */
      fxcSprite(ctx, 'slash', it.x, it.y, dsR * 2.6 * (0.62 + 0.55 * e), dsR * 2.6 * (0.62 + 0.55 * e), -0.6 + it.t * 0.6, a * 0.72, 1, -1);
      fxcGlowDot(ctx, it.x, it.y, dsR * 0.85, pal, a * 0.5);
      fxcGlowDot(ctx, it.x, it.y, dsR * 0.34, { core:'#ffffff', main:'#ff6b7a', edge:'#ff5b6e', glow:'#ffb3bd' }, a * 0.75);
      break;
    }

    case 'lightRune': {
      var lr = (it.r || 34) * (it.scale || 1) * (0.8 + 0.3 * e);
      var lrot = it.t * 1.9;
      var lA = (it.alpha == null ? 1 : it.alpha);
      var lsp = lr * 4.7 * (0.72 + 0.38 * e);
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 광휘 폭발의 성광 룬: 텍스처 1장을 0.62배로만
           (세로 그라디언트 기둥·글로우 링·빛망울 생략) */
        if (!fxcSprite(ctx, 'heal', it.x, it.y - lr * 0.12, lsp * 0.62, lsp * 0.62, lrot * 0.32, a * 0.9 * lA, 1, 0.84))
          fxcGlowDot(ctx, it.x, it.y, lr * 0.7, pal, a * 0.6 * lA);
        break;
      }
      /* 고퀄 성광 룬 마법진 텍스처(vfx_heal_rune) */
      if (!fxcSprite(ctx, 'heal', it.x, it.y - lr * 0.12, lsp, lsp, lrot * 0.32, a * 0.96 * lA)){
        /* 스프라이트 미로드 폴백 — 룬 원·눈금 선 대신 빛망울 링 */
        fxcDotRing(ctx, it.x, it.y, lr * 0.86, 10, lrot, lr * 0.3, pal, a * 0.85 * lA, 0.44);
      }
      /* 은은한 성광 기둥 (세로 그라디언트 사각 채움 — 선 미사용) */
      var lh2 = Math.min(FXC.h || 240, 240) * 0.6 * (it.scale || 1) * (0.5 + 0.5 * e);
      ctx.save();
      ctx.globalAlpha = a * 0.3 * lA;
      if (typeof ctx.createLinearGradient === 'function'){
        var lg2 = ctx.createLinearGradient(0, it.y, 0, it.y - lh2);
        lg2.addColorStop(0, fxcRgba(pal.main, 0.8));
        lg2.addColorStop(0.5, fxcRgba(pal.glow, 0.34));
        lg2.addColorStop(1, fxcRgba(pal.core, 0));
        ctx.fillStyle = lg2;
      } else ctx.fillStyle = pal.glow;
      ctx.fillRect(it.x - lr * 0.32, it.y - lh2, lr * 0.64, lh2);
      ctx.restore();
      fxcSoftRing(ctx, it.x, it.y, lr, pal.main, a * 0.75 * lA, 0.44, 0.3);
      fxcGlowDot(ctx, it.x, it.y - lh2 * 0.32, lr * 1.25, pal, a * 0.55 * lA);
      break;
    }

    case 'ultCircle': {
      /* 초대형 다층 마법진 — 속성/궁극기 VFX 텍스처 + 글로우 링 + 회전 빛망울 (호·오망성·눈금 선 제거) */
      var ucR = (it.r || 96) * (0.74 + 0.34 * e);
      var urot = it.t * (it.spin || 1.5);
      var utex = it.tex || fxcElemTex(it.elem);
      var uflat = it.flat === false ? 1 : 0.46;
      var uA = (it.alpha == null ? 1 : it.alpha);
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 방패 돌진·전체 치유·유성의 초대형 마법진:
           텍스처 1장(1.6배) + 링 1개만. 4중 소프트링·룬 빛망울 17개·조각 5개·글로우 생략 */
        if (utex) fxcSprite(ctx, utex, it.x, it.y - ucR * 0.05, ucR * 1.6, ucR * 1.6, urot * 0.25, a * 0.8 * uA, 1, it.flat === false ? 1 : 0.78);
        fxcSoftRing(ctx, it.x, it.y, ucR * 0.9, pal.main, a * 0.7 * uA, uflat, 0.3);
        break;
      }
      if (utex) fxcSprite(ctx, utex, it.x, it.y - ucR * 0.05, ucR * 2.45, ucR * 2.45, urot * 0.25, a * 0.88 * uA, 1, it.flat === false ? 1 : 0.78);
      fxcSoftRing(ctx, it.x, it.y, ucR, pal.edge, a * 0.6 * uA, uflat, 0.4);
      fxcSoftRing(ctx, it.x, it.y, ucR, pal.main, a * 0.9 * uA, uflat, 0.26);
      fxcSoftRing(ctx, it.x, it.y, ucR * 0.86, pal.core, a * 0.75 * uA, uflat, 0.2);
      fxcSoftRing(ctx, it.x, it.y, ucR * 0.56, pal.glow, a * 0.65 * uA, uflat, 0.26);
      /* 회전 룬 빛망울 12개 */
      fxcDotRing(ctx, it.x, it.y, ucR * 0.93, 12, -urot, Math.max(2, ucR * 0.05), pal, a * 0.95 * uA, uflat);
      /* 안쪽 역회전 빛망울 5개 + 속성 스프라이트 조각 5개 */
      fxcDotRing(ctx, it.x, it.y, ucR * 0.62, 5, urot * 1.7, Math.max(1.8, ucR * 0.042), pal, a * 0.85 * uA, uflat);
      if (utex){
        for (i = 0; i < 5; i++){
          var uu = Math.PI * 2 * i / 5 + urot * 1.2;
          fxcSprite(ctx, utex, it.x + Math.cos(uu) * ucR * 0.5, it.y + Math.sin(uu) * ucR * 0.5 * uflat, ucR * 0.42, ucR * 0.42, uu, a * 0.85 * uA, 1, 1);
        }
      }
      fxcGlowDot(ctx, it.x, it.y, ucR * 0.95, pal, a * 0.5 * uA);
      break;
    }

    case 'beam': {
      var mx = (it.sx + it.tx) / 2, my = (it.sy + it.ty) / 2 - (it.bend || 24);
      var bp2 = function(u){ var q = 1 - u; return { x: q * q * it.sx + 2 * q * u * mx + u * u * it.tx, y: q * q * it.sy + 2 * q * u * my + u * u * it.ty }; };
      var bA = (it.t < 0.06 ? 0.6 : a) * (it.alpha == null ? 1 : it.alpha);
      var btex = fxcElemTex(it.elem) || 'heal';
      var bsc = it.size ? (it.size / 10) : 1;
      if (FXC.lowPower){
        /* 🍎 iOS — 빛 줄기: 빛망울 5개만(스프라이트 조각·펄스·링 생략) */
        for (k = 0; k <= 4; k++){
          var ubL = k / 4, qbL = bp2(ubL);
          fxcGlowDot(ctx, qbL.x, qbL.y, 14 * bsc * (0.55 + 0.45 * a), pal, bA * 0.8);
        }
        break;
      }
      /* 빛 줄기 — 곡선 스트로크 대신 곡선을 따라 빛망울과 속성 스프라이트 조각을 연속 배치 */
      for (k = 0; k <= 9; k++){
        var ub = k / 9;
        var qb = bp2(ub);
        fxcGlowDot(ctx, qb.x, qb.y, (k % 2 === 0 ? 20 : 12) * bsc * (0.55 + 0.45 * a), pal, bA * 0.85);
        if (k % 3 === 1) fxcSprite(ctx, btex, qb.x, qb.y, 46 * bsc, 46 * bsc, it.t * 2 + k, bA * 0.8);
      }
      /* 빛 입자 펄스 */
      for (k = 0; k < 3; k++){
        var pu = (it.t * 2.1 + k * 0.33) % 1;
        var pp = bp2(pu);
        fxcGlowDot(ctx, pp.x, pp.y, 9 * bsc, pal, a * 0.9);
      }
      fxcSoftRing(ctx, it.tx, it.ty, 16 + 10 * e, pal.main, a * 0.6, 0, 0.3);
      fxcGlowDot(ctx, it.tx, it.ty, 18 * bsc, pal, a * 0.7);
      fxcGlowDot(ctx, it.sx, it.sy, 14 * bsc, pal, a * 0.6);
      break;
    }

    case 'shieldRush': {
      /* 🛡 v11 방패 돌진 — 거대한 황금·백금 성기사 방패(vfx_shield)가 적 진영을 향해 앞으로 힘차게 돌진.
         진행 궤적 뒤로 방패 잔상을 깔고, 방패 앞쪽으로 성광 충격파 링을 밀며 날아간다. */
      var sre = fxcEaseOut(p);
      var ux = it.sx + (it.tx - it.sx) * sre;
      var uy = it.sy + (it.ty - it.sy) * sre;
      var sdx = it.tx - it.sx, sdy = it.ty - it.sy;
      var slen = Math.sqrt(sdx * sdx + sdy * sdy) || 1;
      var sux = sdx / slen, suy = sdy / slen;
      var ss = it.size || Math.min(FXC.w || 360, FXC.h || 240) * 0.48;
      if (FXC.lowPower){
        /* 🍎 v1.0.7 iOS — 방패 돌진: 방패 텍스처 1장(0.7배)만 (잔상 5장·후광·충격파 링·스파크 생략) */
        var sszL = ss * (0.64 + 0.12 * sre);
        if (!fxcSprite(ctx, 'shield', ux, uy, sszL, sszL, 0, a * 0.95))
          fxcGlowDot(ctx, ux, uy, ss * 0.36, pal, a * 0.8);
        break;
      }
      /* 돌진 잔상 — 뒤쪽으로 갈수록 작고 흐리게 */
      for (k = 5; k >= 1; k--){
        var ub = sre - k * 0.085;
        if (ub < 0) continue;
        var bx = it.sx + (it.tx - it.sx) * ub;
        var by = it.sy + (it.ty - it.sy) * ub;
        var bf = 1 - k / 6;
        var bsz = ss * (0.70 + 0.22 * bf);
        if (!fxcSprite(ctx, 'shield', bx, by, bsz, bsz, 0, a * bf * 0.30))
          fxcGlowDot(ctx, bx, by, ss * 0.34 * bf, pal, a * bf * 0.5);
      }
      /* 방패 본체 — 돌진하며 살짝 커지고 성광을 뿜는다 */
      var ssz = ss * (0.88 + 0.16 * sre);
      if (!fxcSprite(ctx, 'shield', ux, uy, ssz, ssz, 0, a * 0.99))
        fxcGlowDot(ctx, ux, uy, ss * 0.5, pal, a * 0.92);
      /* 방패 앞면 성광 후광 + 전방 돌진 충격파 링 */
      fxcGlowDot(ctx, ux + sux * ss * 0.26, uy + suy * ss * 0.26, ss * 0.40, pal, a * 0.55);
      fxcSoftRing(ctx, ux + sux * ss * 0.30, uy + suy * ss * 0.30, ss * (0.34 + 0.12 * sre), pal.main, a * 0.6, 0, 0.3);
      /* 속도 스파크 — 방패 뒤로 금빛 빛망울이 흩날린다 */
      for (k = 0; k < 5; k++){
        var rf = fxcRnd(it.seed || 3, k);
        var off = (rf - 0.5) * ss * 0.46;
        fxcGlowDot(ctx, ux - sux * ss * (0.32 + k * 0.085) - suy * off, uy - suy * ss * (0.32 + k * 0.085) + sux * off,
                   ss * (0.10 - k * 0.014), { core:'#ffffff', main: pal.glow, edge: pal.main, glow: pal.glow }, a * (0.78 - k * 0.1));
      }
      break;
    }

    case 'tex': {
      /* 단일 텍스처 스프라이트 연출(궁극기 유성·방패 등) — 회전·확대·알파 페이드 */
      var tsc = 0.72 + 0.5 * e;
      var tw = (it.w || 120) * tsc;
      var th = (it.h || it.w || 120) * tsc;
      var ta = fxcFade(p, 0.16, 1.1) * (it.alpha || 1);
      var trot = (it.rot || 0) + (it.spin || 0) * it.t;
      if (!fxcSprite(ctx, it.tex, it.x + (it.dx || 0) * e, it.y + (it.dy || 0) * e, tw, th, trot, ta, 1, it.sy || 1)){
        fxcGlowDot(ctx, it.x, it.y, Math.max(tw, th) * 0.42, pal, ta * 0.8);
      }
      break;
    }

    case 'screenBurst': {
      if (FXC.lowPower) break;   /* 🍎 iOS: 전화면 라디얼 플래시 생략 */
      var sbx = FXC.w ? FXC.w * 0.5 : 180, sby = FXC.h ? FXC.h * 0.52 : 124;
      var sbr = Math.max(FXC.w || 360, FXC.h || 240) * (it.rFrac || 0.58) * (0.7 + 0.5 * e);
      fxcGlowDot(ctx, sbx, sby, sbr, pal, a * (it.power || 0.55));
      break;
    }
  }
}

/* ---- 도착 시 폭발/스파크 (투사체 착탄) ---- */
function fxcArrive(it){
  if (!it || !fxcEnabledAll()) return;
  if (it.kind === 'proj'){
    var pal = fxcTheme(it.color || it.elem);
    if (it.style === 'enemy'){
      fxcAdd({ kind:'ring', x: it.tx, y: it.ty, color: '#ff3b52', r0: 8, r1: 44, dur: 0.36, lw: 2.4 });
      return;
    }
    if (it.style === 'heal'){
      fxcAdd({ kind:'ring', x: it.tx, y: it.ty, elem: it.elem, color: it.color, r0: 8, r1: 34, dur: 0.42, ground: true, lw: 2.2 });
      fxcAdd({ kind:'tex', tex:'heal', x: it.tx, y: it.ty, w: 68, h: 68, dur: 0.34, alpha: 0.95, spin: 1.1 });
      return;
    }
    if (it.style === 'meteor'){
      /* ☄ 유성 착탄 — vfx_fire + vfx_meteor 폭발 스프라이트 + 화염 기둥/링 (선 도형 없음) */
      fxcElemEffect('fire', it.tx, it.ty, 1.35, 0, true);
      fxcAdd({ kind:'tex', tex:'fire', x: it.tx, y: it.ty + 4, w: 196, h: 196, dur: 0.52, alpha: 1, spin: 0.4 });
      fxcAdd({ kind:'tex', tex:'meteor', x: it.tx, y: it.ty, w: 176, h: 176, dur: 0.46, alpha: 0.95, rot: 0.4, spin: 1.1 });
      fxcAdd({ kind:'ring', x: it.tx, y: it.ty + 8, elem:'fire', color:'#ff7a35', r0: 14, r1: 78, dur: 0.46, ground: true, lw: 3.2 });
      fxcAdd({ kind:'hitSpark', x: it.tx, y: it.ty, elem: 'fire', color: '#ff8a3c', n: 14, r: 52, dur: 0.42, seed: Math.random() * 6 });
      fxcAdd({ kind:'hitFlash', x: it.tx, y: it.ty, elem: 'fire', color: '#ffb04a', r: 56, dur: 0.26, white: true });
      for (var mi = 0; mi < 8; mi++){
        var ma2 = Math.random() * Math.PI * 2;
        fxcAdd({
          kind:'particle', x: it.tx + Math.cos(ma2) * 10, y: it.ty + 2,
          vx: Math.cos(ma2) * (44 + Math.random() * 60), vy: Math.sin(ma2) * 26 - 26 - Math.random() * 44, g: 90,
          size: 2 + Math.random() * 2.2, color: mi % 2 ? '#ffd76a' : '#ff7a35', elem:'fire',
          shape: mi % 2 ? 'spark' : 'ember', dur: 0.5 + Math.random() * 0.28, delay: Math.random() * 0.08
        });
      }
      return;
    }
    /* ✨ v11 — 마법사/사제 평타 마력 구체(orb) 착탄: 속성 폭발(fxcElemEffect)이 그 자리에서 터진다 */
    if (it.orb){
      fxcElemEffect(it.elem, it.tx, it.ty, it.big ? 0.95 : 0.72, 0.02, !!it.crit);
      if (it.arriveRing) fxcAdd({ kind:'ring', x: it.tx, y: it.ty, elem: it.elem, color: it.color, r0: 6, r1: 40, dur: 0.34, lw: 2.4 });
      return;
    }
    fxcAdd({ kind:'hitSpark', x: it.tx, y: it.ty, elem: it.elem, color: it.color, n: it.heavy ? 11 : 8, r: it.big ? 40 : 28, dur: 0.34, seed: Math.random() * 6 });
    if (it.hitFlash !== false) fxcAdd({ kind:'hitFlash', x: it.tx, y: it.ty, elem: it.elem, color: it.color, r: it.big ? 46 : 34, dur: 0.2, white: !!it.crit });
    /* 착탄 시 해당 속성 텍스처(fire/ice/thunder/dark/heal)가 적 위에서 회전·확대되며 퍼진다 */
    if (it.style !== 'beam'){
      var etex = fxcElemTex(it.elem);
      if (etex){
        var esc = (it.big ? 1.12 : 0.9) * 76;
        fxcAdd({ kind:'tex', tex: etex, x: it.tx, y: it.ty, w: esc, h: esc, dur: 0.3, alpha: 0.95, spin: 1.5 });
      }
    }
    if (it.arriveRing) fxcAdd({ kind:'ring', x: it.tx, y: it.ty, elem: it.elem, color: it.color, r0: 6, r1: 38, dur: 0.32, lw: 2.2 });
  }
}

/* ---- 속성별 스킬 연출 (fire·ice·thunder·earth·dark·light) ---- */
function fxcElemEffect(elem, x, y, scale, delay, strong){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  elem = FXC_PALETTE[elem] ? elem : (fxcElemByColor(elem) || 'fire');
  scale = scale || 1;
  delay = delay || 0;
  var i;
  var lpK = FXC.lowPower ? 0.35 : 1;   /* 🍎 v1.0.7 iOS — 속성 폭발 파티클 수 35% 로 축소 (PC 그대로) */
  if (elem === 'fire'){
    /* 다층 화염 기둥 + 회전·확대 화염 텍스처 본체 + 상승 불씨 파티클 */
    fxcAdd({ kind:'firePillar', x: x, y: y + 12, elem:'fire', scale: scale, delay: delay, dur: strong ? 0.92 : 0.78, h: 98, w: 26 });
    fxcAdd({ kind:'tex', tex:'fire', x: x, y: y - 4, w: 172 * scale, h: 172 * scale, dur: 0.48, delay: delay, alpha: 0.96, spin: 0.6 });
    fxcAdd({ kind:'ring', x: x, y: y + 12, elem:'fire', color:'fire', r0: 12 * scale, r1: 58 * scale, dur: 0.52, ground: true, lw: 3, delay: delay });
    for (i = 0; i < Math.round(lpK * 12 * scale); i++){
      fxcAdd({
        kind:'particle', x: x + (Math.random() * 38 - 19) * scale, y: y + 8 - Math.random() * 12,
        vx: (Math.random() * 26 - 13), vy: -30 - Math.random() * 46, g: -14,
        size: 1.8 + Math.random() * 2.2, color: i % 3 === 0 ? '#ffd76a' : '#ff7a35', elem:'fire',
        shape: i % 2 ? 'spark' : 'ember', dur: 0.45 + Math.random() * 0.3, delay: delay + Math.random() * 0.12
      });
    }
    fxcAdd({ kind:'hitFlash', x: x, y: y, elem:'fire', color:'#ff9c40', r: 40 * scale, dur: 0.22, delay: delay, white: !!strong });
  } else if (elem === 'ice'){
    /* 회전 서리 결정 육각 링 + 빙결 파편 비산 + 성에 텍스처 본체 */
    fxcAdd({ kind:'iceRing', x: x, y: y + 14, elem:'ice', scale: scale, r: 38, dur: 0.84, delay: delay });
    fxcAdd({ kind:'tex', tex:'ice', x: x, y: y - 4, w: 160 * scale, h: 160 * scale, dur: 0.5, delay: delay, alpha: 0.95, spin: 0.9 });
    for (i = 0; i < Math.round(lpK * 13 * scale); i++){
      var ia2 = Math.PI * 2 * i / 13 + Math.random() * 0.3;
      var isp = 42 + Math.random() * 44;
      fxcAdd({
        kind:'particle', x: x + Math.cos(ia2) * 10, y: y + 2 + Math.sin(ia2) * 8,
        vx: Math.cos(ia2) * isp * 1.4, vy: Math.sin(ia2) * isp * 0.6 - 20, g: 46,
        size: 2.4 + Math.random() * 2.2, color: i % 2 ? '#c9f2ff' : '#8de0ff', elem:'ice',
        shape:'shard', rot: Math.random() * 3, spin: (Math.random() - 0.5) * 10,
        dur: 0.5 + Math.random() * 0.28, delay: delay + Math.random() * 0.08
      });
    }
    fxcAdd({ kind:'hitFlash', x: x, y: y, elem:'ice', color:'#8de0ff', r: 38 * scale, dur: 0.2, delay: delay, white: true });
  } else if (elem === 'thunder'){
    /* 다분기 지그재그 번개 궤적 + 코어 플래시 + 번개 텍스처 본체 */
    fxcAdd({ kind:'tex', tex:'thunder', x: x, y: y - 4, w: 132 * scale, h: 132 * scale, dur: 0.36, delay: delay, alpha: 0.95, spin: 1.1 });
    for (i = 0; i < 2; i++){
      fxcAdd({
        kind:'thunder', sx: x + (i ? 26 : -22) * scale, sy: -12, tx: x + (i ? 6 : -4), ty: y,
        elem:'thunder', color:'thunder', seed: Math.random() * 99, scale: scale,
        dur: 0.34 - i * 0.03, delay: delay + i * 0.07
      });
    }
    fxcAdd({ kind:'hitSpark', x: x, y: y, elem:'thunder', color:'#ffe66d', n: 11, r: 34 * scale, dur: 0.34, delay: delay, seed: Math.random() * 6 });
    fxcAdd({ kind:'ring', x: x, y: y + 10, elem:'thunder', color:'thunder', r0: 10, r1: 56 * scale, dur: 0.42, ground: true, lw: 2.6, delay: delay });
  } else if (elem === 'earth'){
    /* 대지 균열 충격파 링 + 파편 솟구침 */
    fxcAdd({ kind:'earthCrack', x: x, y: y + 14, elem:'earth', seed: Math.random() * 6, scale: scale, r: 48, dur: 0.64, delay: delay });
    for (i = 0; i < Math.round(lpK * 10 * scale); i++){
      var ea = Math.random() * Math.PI * 2;
      fxcAdd({
        kind:'particle', x: x + Math.cos(ea) * 12 * scale, y: y + 10,
        vx: Math.cos(ea) * 34, vy: -44 - Math.random() * 42, g: 150,
        size: 2.2 + Math.random() * 2.2, color: i % 2 ? '#9be06a' : '#fff3c4', elem:'earth',
        shape:'debris', spin: (Math.random() - 0.5) * 12, dur: 0.55 + Math.random() * 0.2, delay: delay + Math.random() * 0.05
      });
    }
  } else if (elem === 'dark'){
    /* 심연 공간 베기 + 심연 텍스처 본체 + 보라/크림슨 소용돌이 입자 */
    fxcAdd({ kind:'darkSlash', x: x, y: y, elem:'dark', scale: scale, dur: 0.56, delay: delay });
    fxcAdd({ kind:'tex', tex:'dark', x: x, y: y - 2, w: 124 * scale, h: 124 * scale, dur: 0.46, delay: delay, alpha: 0.94, spin: -0.8 });
    for (i = 0; i < Math.round(lpK * 12 * scale); i++){
      var da = Math.random() * Math.PI * 2;
      var dr = 18 + Math.random() * 26;
      fxcAdd({
        kind:'particle', x: x + Math.cos(da) * dr, y: y - 8 + Math.sin(da) * dr * 0.6,
        vx: -Math.cos(da) * 52 - Math.sin(da) * 22, vy: -Math.sin(da) * 34 + Math.cos(da) * 16, g: 0,
        size: 2 + Math.random() * 2.2, color: i % 2 ? '#b48cff' : '#ff5b6e', elem:'dark',
        shape:'mote', dur: 0.42 + Math.random() * 0.24, delay: delay
      });
    }
    fxcAdd({ kind:'ring', x: x, y: y, elem:'dark', color:'#b48cff', r0: 12, r1: 62 * scale, dur: 0.46, lw: 2.6, delay: delay });
  } else {
    /* 성광 회전 룬 마법진 + 성광 텍스처 본체 + 성광 기둥 + 치유 빛입자 상승 */
    fxcAdd({ kind:'lightRune', x: x, y: y + 12, elem:'light', scale: scale, r: 36, dur: 0.84, delay: delay });
    fxcAdd({ kind:'tex', tex:'heal', x: x, y: y - 4, w: 112 * scale, h: 112 * scale, dur: 0.52, delay: delay, alpha: 0.95, spin: 0.8 });
    for (i = 0; i < Math.round(lpK * 9 * scale); i++){
      fxcAdd({
        kind:'particle', x: x + (Math.random() * 40 - 20) * scale, y: y + 6 - Math.random() * 8,
        vx: (Math.random() * 12 - 6), vy: -26 - Math.random() * 34, g: -8,
        size: 1.8 + Math.random() * 2, color: i % 2 ? '#ffe9a8' : '#fff3c4', elem:'light',
        shape:'mote', dur: 0.55 + Math.random() * 0.26, delay: delay + Math.random() * 0.08
      });
    }
    fxcAdd({ kind:'hitFlash', x: x, y: y, elem:'light', color:'#ffe08e', r: 36 * scale, dur: 0.22, delay: delay, white: true });
  }
  return true;
}
function fxcElemBurst(elem, pos, scale, delay, strong){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var p = pos && typeof pos.x === 'number' ? pos : fxcPosForRole('enemy');
  return fxcElemEffect(elem, p.x, p.y, scale || 1, delay || 0, !!strong);
}
function fxcElemOnRole(elem, role, scale, delay, strong){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var p = fxcPosForRole(role || 'tank');
  return fxcElemEffect(elem, p.x, p.y, scale || 1, delay || 0, !!strong);
}

/* ---- v9 전용 VFX 라우팅 헬퍼: arrow · hammer · holy_ray · claw ---- */
/* 🔨 대지 충격파 — 적 발밑·몸통에 vfx_hammer 를 묵직하게 터뜨림 */
function fxcHammerAt(x, y, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var scale = opts.scale || 1;
  var delay = opts.delay || 0;
  var col = opts.color || '#ff9a3c';
  fxcAdd({ kind:'hammerSlam', x:x, y:y, elem:'earth', color:col, scale:scale, delay:delay, dur:0.46, heavy:!!opts.heavy, seed:Math.random() * 6 });
  fxcAdd({ kind:'ring', x:x, y:y + 6, elem:'earth', color:col, r0:10 * scale, r1:(opts.heavy ? 74 : 58) * scale, dur:0.44, ground:true, lw:3, delay:delay });
  var n = Math.round((opts.heavy ? 9 : 6) * scale);
  for (var i = 0; i < n; i++){
    var a = Math.random() * Math.PI * 2;
    var sp = (26 + Math.random() * 38) * scale;
    fxcAdd({
      kind:'particle', x:x + Math.cos(a) * 10 * scale, y:y, vx:Math.cos(a) * sp, vy:-34 - Math.random() * 40, g:150,
      size:2 + Math.random() * 2.2, color:i % 2 ? '#ffd76a' : '#c9813a', elem:'earth',
      shape:'debris', spin:(Math.random() - 0.5) * 12, dur:0.5 + Math.random() * 0.2, delay:delay + Math.random() * 0.05
    });
  }
  return true;
}
/* ✨ 천상의 빛기둥 — 하늘에서 수직으로 vfx_holy_ray 강림 */
function fxcHolyRayAt(x, y, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var scale = opts.scale || 1;
  var delay = opts.delay || 0;
  var col = opts.color || '#ffe08e';
  fxcAdd({ kind:'holyRay', x:x, y:y, elem:'light', color:col, scale:scale, delay:delay, dur:opts.dur || 0.58, alpha:opts.alpha == null ? 1 : opts.alpha });
  fxcAdd({ kind:'ring', x:x, y:y + 6, elem:'light', color:col, r0:8 * scale, r1:52 * scale, dur:0.5, ground:true, lw:2.8, delay:delay });
  var n = Math.round((FXC.lowPower ? 2 : 5) * scale);   /* 🍎 v1.0.7 iOS — 입자 5 → 2 */
  for (var i = 0; i < n; i++){
    fxcAdd({
      kind:'particle', x:x + (Math.random() * 30 - 15) * scale, y:y - 6 - Math.random() * 10,
      vx:(Math.random() * 10 - 5), vy:-26 - Math.random() * 30, g:-6,
      size:1.8 + Math.random() * 1.8, color:i % 2 ? '#ffe9a8' : '#fff6d6', elem:'light',
      shape:'mote', dur:0.55 + Math.random() * 0.22, delay:delay + Math.random() * 0.1
    });
  }
  return true;
}
/* 🐾 할퀴기 참격 — vfx_claw 3줄기 진홍/자줏빛 참격 */
function fxcClawAt(x, y, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var scale = opts.scale || 1;
  var delay = opts.delay || 0;
  var col = opts.color || '#ff5b6e';
  fxcAdd({ kind:'clawRake', x:x, y:y, elem:'dark', color:col, scale:scale, dur:opts.heavy ? 0.4 : 0.34, delay:delay, rot:(opts.idx || 0) % 2 ? -0.18 : 0.08, heavy:!!opts.heavy });
  fxcAdd({ kind:'hitSpark', x:x, y:y, elem:'dark', color:col, n:opts.heavy ? 10 : 7, r:30 * scale, dur:0.32, delay:delay + 0.04, seed:Math.random() * 6 });
  return true;
}
/* ---- 역할 기반 버스트 래퍼 (40-ui 라우팅용) ---- */
function fxcHammerBurst(role, color, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var p = fxcPosForRole(role || 'enemy');
  return fxcHammerAt(p.x, p.y + 2, { color:color || '#ffb04a', scale:opts.scale || 1, heavy:!!opts.heavy, delay:opts.delay || 0 });
}
function fxcClawBurst(color, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var dst = fxcPosForRole('enemy');
  return fxcClawAt(dst.x, dst.y - 4, { color:color || '#ff5b6e', scale:opts.scale || (opts.heavy ? 1.15 : 1), heavy:!!opts.heavy, delay:opts.delay || 0, idx:opts.idx || 0 });
}
function fxcHolyBurst(color, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var role = opts.role || 'enemy';
  var p = fxcPosForRole(role);
  return fxcHolyRayAt(p.x, p.y + (role === 'enemy' ? 2 : -4), { color:color || '#ffe08e', scale:opts.scale || (opts.heavy ? 1.2 : 1), delay:opts.delay || 0 });
}
function fxcArrowBurst(color, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var elem = fxcElemByColor(color) || opts.elem || 'light';
  var src = fxcPosForRole(opts.role || 'dealer');
  var dst = fxcPosForRole('enemy');
  fxcAdd({
    kind:'proj', style:'arrow', elem:elem, color:color || elem,
    sx:src.x, sy:src.y - 16, tx:dst.x + (opts.idx ? 5 : -3), ty:dst.y - 4,
    bend:-6, dur:0.2, delay:(opts.idx || 0) * 0.05, size:opts.heavy ? 8 : 6, trail:12, heavy:!!opts.heavy, hitFlash:false, arriveRing:true
  });
  return true;
}

/* ---- 고수준 전투 연동 ---- */
function fxcKnock(who){
  if (typeof fxEnabled === 'function' && !fxEnabled()) return;
  var el = null;
  try {
    if (who === 'enemy') el = document.getElementById('enemyWrap');
    else {
      var map = { tank:'unitTank', dealer:'unitDealer', healer:'unitHealer' };
      el = document.getElementById(map[who] || 'unitTank');
    }
  } catch(e){}
  if (!el || !el.classList) return;
  if (el.classList.contains('fxc-knock')) return;   /* v1.0.12 — 이미 움찔 중이면 스킵: void offsetWidth 강제 리플로우 제거 */
  el.classList.add('fxc-knock');
  if (typeof setTimeout === 'function'){
    setTimeout(function(){ if (el.classList) el.classList.remove('fxc-knock'); }, 150);
  }
}

/* 아군 평타 — 시전자 발밑 시전 링 + 무기·스킬 성격별 vfx 라우팅 (v11: arrow·spear·orb·hammer·holy·claw·slash)
   · 근접 검/도끼/망치/할퀴기/창은 적 위치(또는 적 바로 앞)에서만 이펙트가 터지고 원거리 구체를 던지지 않는다.
   · 활(arrow)은 영웅→적 vfx_arrow 화살, 마법사·사제(orb)는 영웅→적 속성 마력 구체(착탄 시 속성 폭발). */
function fxcHeroStrike(u, opts){
  if (!u || !fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var h = fxcHeroInfo(u);
  var role = u.role || h.role;
  var elem = opts.elem || fxcElemOfHero(h);
  if (opts.color){ var ec = fxcElemByColor(opts.color); if (ec) elem = ec; }
  var vfx = opts.vfx || heroVfxKind(h);
  var src = fxcPosForRole(role);
  var dst = fxcPosForRole('enemy');
  fxcAdd({ kind:'castRing', x: src.x, y: src.y, elem: elem, color: elem, r0: 12, r1: opts.crit ? 38 : 32, dur: 0.38, lw: 2.4 });
  /* 🏹 활 영웅(d1 에드 · d6 린 · d7 카일) — 영웅→적 vfx_arrow 화살만 날아가 꽂힌다 */
  if (vfx === 'arrow'){
    fxcAdd({
      kind:'proj', style:'arrow', elem: elem, color: elem === 'dark' ? '#b48cff' : elem,
      sx: src.x, sy: src.y - 34, tx: dst.x, ty: dst.y - 18,
      bend: -6, dur: 0.22, size: opts.crit ? 8 : 6, trail: 12,
      heavy: !!opts.crit, hitFlash: false, arriveRing: true
    });
    return true;
  }
  /* 🔱 창병(d4 리아) — 원거리 구체 대신 적 바로 앞에서 vfx_arrow 창이 찌르듯 돌진해 꽂힌다 */
  if (vfx === 'spear'){
    fxcAdd({
      kind:'proj', style:'arrow', elem: elem, color: elem === 'dark' ? '#b48cff' : elem,
      sx: Math.max(6, dst.x - 105), sy: dst.y - 20, tx: dst.x + 2, ty: dst.y - 18,
      bend: -3, dur: 0.25, size: opts.crit ? 13 : 11, trail: 6,
      heavy: !!opts.crit, hitFlash: false, arriveRing: true, spear: true
    });
    /* v1.0.15l — 착탄(0.25초) 무렵 짧은 스파크를 함께 터뜨려 창 찌르기 시인성 보정
       v1.0.15m — 긁힘 스파크를 조금 더 선명하게(n 6/9→8/11 · r 28→32) */
    fxcAdd({ kind:'hitSpark', x: dst.x, y: dst.y - 16, elem: elem, color: elem === 'dark' ? '#b48cff' : elem, n: opts.crit ? 11 : 8, r: 32, dur: 0.30, delay: 0.22, seed: Math.random() * 6 });
    return true;
  }
  /* 🔨 망치·대검·지면 강타 평타 — 적 발밑에 vfx_hammer 대지 충격파 */
  if (vfx === 'hammer'){
    fxcHammerAt(dst.x, dst.y + 2, { color: elem === 'fire' ? '#ff9a3c' : '#ffb04a', scale: opts.crit ? 1.12 : 1, heavy: !!opts.crit, delay: 0.03 });
    return true;
  }
  /* ✨ 성광 심판·빛기둥 평타 — 하늘에서 vfx_holy_ray 수직 강림 */
  if (vfx === 'holy'){
    fxcHolyRayAt(dst.x, dst.y + 2, { color:'#ffe08e', scale: opts.crit ? 1.12 : 0.96, delay: 0.04, dur: 0.5 });
    return true;
  }
  /* 🐾 claw 폴백 — 현재 사용 영웅 0명 (추후 짐승·발톱 신캐 대비). d2·d5·t4 는 기본 검 교차 참격(vfx_slash) */
  if (vfx === 'claw'){
    fxcClawAt(dst.x, dst.y - 4, { color: elem === 'dark' ? '#ff5b6e' : elem, scale: opts.crit ? 1.12 : 1, heavy: !!opts.crit, delay: 0.03 });
    return true;
  }
  /* 🔮 마법사·사제(d3·h1~h8) 평타 — 속성 마력 구체/오브가 날아가 착탄 시 속성 폭발(fxcArrive → fxcElemEffect) */
  if (vfx === 'orb'){
    var ostyle = (elem === 'fire') ? 'fire' : (elem === 'ice' ? 'ice' : (elem === 'dark' ? 'dark' : 'orb'));
    fxcAdd({
      kind:'proj', style: ostyle, elem: elem, color: elem === 'dark' ? '#b48cff' : elem,
      sx: src.x, sy: src.y - 34, tx: dst.x, ty: dst.y - 18,
      bend: -10, dur: 0.24, size: opts.crit ? 9 : 7, trail: 10,
      heavy: !!opts.crit, hitFlash: false, arriveRing: true, orb: true, big: !!opts.crit, crit: !!opts.crit
    });
    return true;
  }
  if (fxcIsMelee(role, h)){
    /* 근접 검/도끼 평타 — 적 위치 바로 위에서 큼직한 대각선 참격을 ±40°(±0.70rad)로 교차 */
    fxcAdd({
      kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4,
      elem: elem, color: elem === 'dark' ? '#ff5b6e' : elem, heavy: !!opts.crit,
      rot: -0.70, dur: 0.30
    });
    fxcAdd({
      kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4,
      elem: elem, color: elem === 'dark' ? '#ff5b6e' : elem, heavy: !!opts.crit,
      rot: 0.70, delay: 0.045, dur: 0.28
    });
  } else {
    var style = 'orb';
    if (role === 'healer') style = 'bolt';
    else if (h.tag === 'fire') style = 'fire';
    else if (h.tag === 'holy') style = 'bolt';
    else if (h.tag === 'shadow') style = 'dark';
    else if (h.tag === 'arcane') style = 'ice';
    else if (h.tag === 'guard') style = 'round';
    fxcAdd({
      kind:'proj', style: (style === 'round' ? 'orb' : style), elem: elem, color: elem,
      sx: src.x, sy: src.y - 34, tx: dst.x, ty: dst.y - 18,
      bend: -10, dur: 0.24, size: opts.crit ? 8 : 6, trail: 10,
      heavy: !!opts.crit, hitFlash: false, arriveRing: true, orb: true, big: !!opts.crit, crit: !!opts.crit
    });
  }
  return true;
}

/* 고유 스킬 시전 — 속성 테마 + 시전 링 + 무기·스킬 성격별 vfx 라우팅(arrow·hammer·holy·claw) + 대상 타격 폭발 */
function fxcHeroCast(u, sk, h, col){
  if (!u || !fxcInit() || !fxcEnabledAll()) return false;
  h = h || fxcHeroInfo(u);
  var role = u.role || h.role;
  var type = (sk && sk.type) || '';
  var elem = fxcElemOfSkill(sk, h, col);
  var grade = h.grade || 0;
  var big = grade >= 3;
  var vfx = heroVfxKind(h);
  var src = fxcPosForRole(role);
  var dst = fxcPosForRole('enemy');
  var i, tp;

  /* 시전자 발밑 순간 속성빛 시전 링 */
  fxcAdd({ kind:'castRing', x: src.x, y: src.y, elem: elem, color: elem, r0: 14, r1: big ? 50 : 40, dur: 0.46, lw: big ? 3.2 : 2.6 });

  /* 힐 · 가호 — 시전자 → 아군 치유 빔 + 빛 룬 + 상승 입자 */
  if (type === 'heal_low' || type === 'heal_all' || type === 'aegis'){
    var tgs = [];
    if (type === 'heal_low'){
      var low = (typeof lowestAlly === 'function') ? lowestAlly() : null;
      if (low) tgs.push(low.role);
      if (!tgs.length) tgs.push(role);
    } else {
      for (i = 0; i < ROLE_ORDER.length; i++) tgs.push(ROLE_ORDER[i]);
    }
    for (var t = 0; t < tgs.length; t++){
      tp = fxcPosForRole(tgs[t]);
      fxcAdd({ kind:'beam', sx: src.x, sy: src.y - 18, tx: tp.x, ty: tp.y - 14, color:'#ffe9a8', elem:'light', bend: 22, dur: 0.5 });
      fxcAdd({ kind:'lightRune', x: tp.x, y: tp.y, elem:'light', r: big ? 40 : 30, dur: 0.82, delay: 0.08 });
      fxcAdd({ kind:'ring', x: tp.x, y: tp.y, elem:'light', color:'#ffe9a8', r0: 8, r1: 36, dur: 0.48, ground: true, lw: 2.2 });
      /* ✨ 성광 계열 힐러(토니 h1·솔렘 h5) — 평타는 orb(마력 구체) 라우팅이지만 치유 스킬은 천상의 빛기둥(vfx_holy_ray) 동반 유지 */
      if (vfx === 'holy' || h.tag === 'holy') fxcHolyRayAt(tp.x, tp.y - 4, { color:'#ffe08e', scale: big ? 0.82 : 0.7, delay: 0.06, dur: 0.52, alpha: 0.82 });
      for (var m = 0; m < 3; m++){
        fxcAdd({
          kind:'particle', x: tp.x + (Math.random() * 22 - 11), y: tp.y - 6,
          vx: (Math.random() * 10 - 5), vy: -22 - Math.random() * 26, g: -6,
          size: 1.8 + Math.random() * 2, color: m % 2 ? '#ffe9a8' : '#b8ffcb', elem:'light',
          shape:'mote', dur: 0.66 + Math.random() * 0.2, delay: 0.06
        });
      }
    }
    if (type !== 'holy_guard') return true;
  }

  var melee = fxcIsMelee(role, h);

  if (type === 'chain'){
    /* 연쇄 번개 — 에너지탄 궤적 후 다분기 번개 낙하 */
    fxcAdd({ kind:'proj', style:'bolt', elem:'thunder', color:'#ffe66d', sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -8, dur: 0.18, size: 6, trail: 12, hitFlash: false });
    fxcElemEffect('thunder', dst.x, dst.y, big ? 1.15 : 1, 0.18);
  } else if (type === 'storm'){
    /* 화염 폭풍 — 화염 화살(궁수) / 창병(d4)은 화염 창(vfx_arrow)이 돌진해 꽂힘 / 마법사(orb)는 불덩이 구체 + 다층 화염 기둥 */
    if (vfx === 'arrow' || vfx === 'spear'){
      fxcAdd({ kind:'proj', style:'arrow', elem:'fire', color:'fire', sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -12, dur: 0.22, size: big ? 10 : 8, trail: 12, hitFlash: false, arriveRing: true });
    } else if (melee){
      fxcAdd({ kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4, elem:'fire', color:'fire', heavy: big, dur: 0.3 });
    } else {
      fxcAdd({ kind:'proj', style:'fire', elem:'fire', color:'fire', orb: (vfx === 'orb'), sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -14, dur: 0.24, size: 9, trail: 12, hitFlash: false });
    }
    fxcElemEffect('fire', dst.x, dst.y, big ? 1.25 : 1.05, 0.22);
  } else if (type === 'frost'){
    if (vfx === 'arrow'){
      fxcAdd({ kind:'proj', style:'arrow', elem:'ice', color:'#8de0ff', sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -10, dur: 0.22, size: big ? 9 : 7, trail: 12, hitFlash: false, arriveRing: true });
    } else {
      fxcAdd({ kind:'proj', style:'ice', elem:'ice', color:'ice', orb: (vfx === 'orb'), sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -12, dur: 0.24, size: 8, trail: 12, hitFlash: false });
    }
    fxcElemEffect('ice', dst.x, dst.y, big ? 1.2 : 1.05, 0.22);
  } else if (type === 'nova'){
    /* v11 — 활/창(arrow·spear)은 화살·창 투사체, 마법사(orb)는 속성 마력 구체,
       근접 탱커(t8 holy)는 투사체 없이 적 위치에서 바로 폭발한다. */
    if (vfx === 'arrow' || vfx === 'spear'){
      fxcAdd({ kind:'proj', style:'arrow', elem: elem, color: elem === 'dark' ? '#b48cff' : elem, sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -10, dur: 0.22, size: big ? 11 : 9, trail: 12, hitFlash: false, arriveRing: true });
    } else if (!melee){
      fxcAdd({ kind:'proj', style:'orb', elem: elem, color: elem, orb: true, big: big, sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -12, dur: 0.22, size: big ? 11 : 9, trail: 12, hitFlash: false });
    }
    fxcElemEffect(elem, dst.x, dst.y, big ? 1.4 : 1.15, 0.2);
    if (!FXC.lowPower) fxcAdd({ kind:'ring', x: dst.x, y: dst.y, elem: elem, color: elem, r0: 10, r1: big ? 84 : 62, dur: 0.5, ground: false, lw: 3, delay: 0.2 });   /* 🍎 iOS: 큰 공중 링 생략 */
    /* ✨ 광휘의 탈린(광휘 폭발) — 수직 천상의 빛기둥(vfx_holy_ray) */
    if (vfx === 'holy') fxcHolyRayAt(dst.x, dst.y + 2, { color:'#ffe08e', scale: big ? (FXC.lowPower ? 1.05 : 1.3) : (FXC.lowPower ? 0.9 : 1.1), delay: 0.08, dur: 0.6 });
  } else if (type === 'multi'){
    var hits = (sk && sk.hits) || 2;
    for (var k = 0; k < hits; k++){
      fxcAdd({
        kind:'proj', style:'arrow', elem: elem, color: elem,
        sx: src.x, sy: src.y - 16, tx: dst.x + (k ? 6 : -4), ty: dst.y - 4,
        bend: -8, dur: 0.22, delay: 0.08 * k, size: 6, trail: 12, hitFlash: false
      });
    }
    fxcElemEffect(elem, dst.x, dst.y, big ? 1.25 : 1, 0.24 + 0.08 * (hits - 1));
  } else if (type === 'pierce' || type === 'strike'){
    fxcAdd({ kind:'proj', style:'arrow', elem: elem, color: elem, sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -4, dur: 0.2, size: 7, trail: 14, hitFlash: false });
    fxcElemEffect(elem, dst.x, dst.y, big ? 1.3 : 1.05, 0.22);
  } else if (type === 'stun'){
    /* 🔮 심연술사 녹스(d9 · v1.0.15k orb) — 원거리 암흑 마력 구체(proj)가 날아가 착탄 시 심연 폭발·기절
       (구 claw 라우팅은 다른 영웅 폴백으로만 유지 — FXC_MELEE_IDS 에 d9 없음) */
    if (vfx !== 'claw') fxcAdd({ kind:'proj', style:'dark', elem:'dark', color:'#b48cff', orb:true, sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -10, dur: 0.24, size: 10, trail: 12, hitFlash: false });   /* d9(orb) 포함 — 원거리 암흑 구체 */
    fxcElemEffect('dark', dst.x, dst.y, big ? 1.35 : 1.1, 0.22);
    if (vfx === 'claw') fxcClawAt(dst.x, dst.y - 4, { color:'#b48cff', scale: big ? 1.25 : 1.05, heavy: true, delay: 0.02 });
  } else if (type === 'drain'){
    /* 🗡 암혈검사 카인(d5 · v1.0.15k slash) — 검 참격 + 심연 폭발 + 흡수 빔
       (구 claw 라우팅은 폴백으로 유지 · 🍎 v1.0.7 iOS: 할퀴기 1회로 간소화) */
    if (vfx === 'claw'){
      fxcClawAt(dst.x, dst.y - 4, { color:'#ff5b6e', scale: FXC.lowPower ? (big ? 1.15 : 1.0) : (big ? 1.35 : 1.15), heavy: true, delay: 0.03 });
      if (!FXC.lowPower) fxcClawAt(dst.x, dst.y - 4, { color:'#ff5b6e', scale: big ? 1.15 : 0.98, heavy: false, delay: 0.1, idx: 1 });
    } else {
      fxcAdd({ kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4, elem:'dark', color:'#ff5b6e', heavy: true, dur: 0.3 });
    }
    fxcElemEffect('dark', dst.x, dst.y, big ? 1.4 : 1.1, 0.08);
    fxcAdd({ kind:'beam', sx: dst.x, sy: dst.y - 8, tx: src.x, ty: src.y - 14, color:'#ff5b6e', elem:'dark', bend: -18, dur: 0.42, delay: 0.12 });
  } else if (type === 'buff_atk' || type === 'buff_as'){
    fxcAdd({ kind:'proj', style:'orb', elem: elem, color: elem, orb: true, sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -10, dur: 0.2, size: 8, trail: 10, hitFlash: false });
    fxcElemEffect(elem, dst.x, dst.y, 1.05, 0.2);
    for (var b = 0; b < ROLE_ORDER.length; b++){
      tp = fxcPosForRole(ROLE_ORDER[b]);
      fxcAdd({ kind:'ring', x: tp.x, y: tp.y, elem: elem, color: elem, r0: 8, r1: 32, dur: 0.5, ground: true, lw: 2.2, delay: 0.12 });
      for (var bb = 0; bb < 2; bb++){
        fxcAdd({
          kind:'particle', x: tp.x + (Math.random() * 16 - 8), y: tp.y - 4,
          vx: (Math.random() * 8 - 4), vy: -20 - Math.random() * 16, g: -4,
          size: 1.8 + Math.random() * 1.6, color: elem, elem: elem, shape:'mote', dur: 0.6, delay: 0.12
        });
      }
    }
    /* v11 — h2 루미나(화염)·h7 안나(암흑)는 orb(마력 구체) 라우팅. (claw 라우팅이면 할퀴기 종전 유지) */
    if (vfx === 'claw') fxcClawAt(dst.x, dst.y - 4, { color:'#b48cff', scale: 1.05, heavy: false, delay: 0.18 });
  } else if (melee){
    /* 🔨 망치·대검·지면 강타 / 🐾 할퀴기 / 기본 검·도끼 참격 교차(±40°) + 대상 타격 폭발 */
    if (vfx === 'hammer'){
      fxcHammerAt(dst.x, dst.y + 2, { color:'#ffb04a', scale: big ? 1.3 : 1.08, heavy: true, delay: 0.04 });
    } else if (vfx === 'claw'){
      fxcClawAt(dst.x, dst.y - 4, { color: elem === 'dark' ? '#ff5b6e' : elem, scale: big ? 1.25 : 1.05, heavy: true, delay: 0.04 });
    } else {
      fxcAdd({ kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4, elem: elem, color: elem === 'dark' ? '#ff5b6e' : elem, heavy: big, rot: -0.70, dur: 0.32 });
      fxcAdd({ kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4, elem: elem, color: elem === 'dark' ? '#ff5b6e' : elem, heavy: big, rot: 0.70, delay: 0.05, dur: 0.30 });
      if (type === 'crit_strike'){
        fxcAdd({ kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4, elem: elem, color:'#ff5b6e', heavy: true, rot: 0.35, delay: 0.09, dur: 0.3 });
      }
    }
    if (type === 'crit_strike' && vfx === 'claw'){
      fxcClawAt(dst.x, dst.y - 4, { color:'#ff5b6e', scale: big ? 1.1 : 0.95, heavy: false, delay: 0.1, idx: 1 });
    }
    if (type === 'holy_guard'){
      for (var q = 0; q < ROLE_ORDER.length; q++){
        tp = fxcPosForRole(ROLE_ORDER[q]);
        fxcAdd({ kind:'lightRune', x: tp.x, y: tp.y, elem:'light', r: 30, dur: 0.85, delay: 0.06 });
      }
      /* ✨ 성기사 오르텐 — 성광의 방패: 적 위로 천상의 빛기둥(vfx_holy_ray) */
      if (vfx === 'holy') fxcHolyRayAt(dst.x, dst.y + 2, { color:'#ffe08e', scale: big ? 1.25 : 1.05, delay: 0.06, dur: 0.6 });
    }
    fxcElemEffect(elem, dst.x, dst.y, big ? 1.25 : 1, 0.08);
  } else {
    /* 원거리 — 화살(arrow) 또는 빛꼬리 투사체/에너지탄 + 속성 폭발 */
    var pstyle = (vfx === 'arrow') ? 'arrow' : ((elem === 'light') ? 'bolt' : (elem === 'dark' ? 'dark' : (elem === 'fire' ? 'fire' : (elem === 'ice' ? 'ice' : 'orb'))));
    fxcAdd({ kind:'proj', style: pstyle, elem: elem, color: elem, orb: (vfx === 'orb'), big: big, sx: src.x, sy: src.y - 16, tx: dst.x, ty: dst.y - 4, bend: -10, dur: 0.22, size: pstyle === 'arrow' ? (big ? 9 : 7) : 8, trail: 12, hitFlash: false, arriveRing: pstyle === 'arrow' });
    fxcElemEffect(elem, dst.x, dst.y, big ? 1.25 : 1.05, 0.24);
    if (vfx === 'holy') fxcHolyRayAt(dst.x, dst.y + 2, { color:'#ffe08e', scale: big ? 1.2 : 1, delay: 0.1, dur: 0.55 });
  }
  return true;
}

/* 아군 피격 — 흰/붉은 피격 플래시 + 방사형 스파크 + 짧은 움찔/넉백 */
function fxcUnitHit(role){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var r = role || 'tank';
  var p = fxcPosForRole(r);
  fxcAdd({ kind:'hitFlash', x: p.x, y: p.y - 16, elem:'fire', color:'#ff5b6e', r: 40, dur: 0.22, white: false });
  fxcAdd({ kind:'hitSpark', x: p.x, y: p.y - 14, elem:'fire', color:'#ff6b7a', n: 9, r: 28, dur: 0.34, seed: Math.random() * 6 });
  fxcAdd({ kind:'ring', x: p.x, y: p.y - 10, elem:'fire', color:'#ff3b52', r0: 8, r1: 42, dur: 0.38, lw: 2.4 });
  fxcKnock(r);
  return true;
}

/* 적 피격 — 방사형 타격 스파크 + 순간 피격 플래시 + 넉백 */
function fxcEnemyHit(col, o){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  o = o || {};
  if (o.ult && typeof fxcUltEnabled === 'function' && !fxcUltEnabled()) return false;
  var p = fxcPosForRole('enemy');
  var c = col || '#ffd76a';
  var elem = fxcElemByColor(c) || null;
  fxcAdd({ kind:'hitFlash', x: p.x, y: p.y - 4, color: c, elem: elem, r: o.crit ? 48 : 36, dur: 0.2, white: !!o.crit });
  fxcAdd({ kind:'hitSpark', x: p.x, y: p.y - 2, color: c, elem: elem, n: o.crit ? 12 : 8, r: o.crit ? 36 : 26, dur: 0.34, seed: Math.random() * 6 });
  fxcKnock('enemy');
  return true;
}

/* 적 공격 — 적 → 피격 아군으로 어두운 붉은 타격선/충격파 + 아군 피격 플래시 */
function fxcEnemyAttack(role){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var r = role || 'tank';
  var e = fxcPosForRole('enemy');
  var t = fxcPosForRole(r);
  var bossy = (typeof B !== 'undefined' && B && (B.boss || B.enraged));
  fxcAdd({
    kind:'proj', style:'enemy', elem:'dark', color:'#ff3b52',
    sx: e.x, sy: e.y - 2, tx: t.x, ty: t.y - 12,
    bend: bossy ? 22 : 14, dur: bossy ? 0.22 : 0.18, size: bossy ? 11 : 8, trail: 12, arriveRing: true
  });
  fxcUnitHit(r);
  if (bossy){
    fxcAdd({ kind:'ring', x: e.x, y: e.y, elem:'fire', color:'#7d1b28', r0: 14, r1: 72, dur: 0.44, lw: 3 });
  }
  return true;
}

/* 지휘 강타(탭) — 적 위치 위에서만 번개 강타 + 교차 참격이 터진다.
   ⚡ v10 수정: 기존에는 탱커 발밑에 castRing(원형 빛)이 그려져 "지휘강타하면 탱커에서 빛이 남" 제보 →
   아군(탱커) 좌표 이펙트를 전부 제거하고 모든 텍스처·참격·충격 링을 적(enemy) 중심 좌표에만 그린다. */
function fxcTapStrike(crit, auto){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var dst = fxcPosForRole('enemy');
  if (auto){
    /* v1.0.7 자동 4.5타/초 — 번개 1장 + 교차 참격 1 + 스파크만 (3종 · 초당 13.5개 추가, heavy 아님) */
    fxcAdd({ kind:'tex', tex:'thunder', x: dst.x, y: dst.y - 10, w: 140, h: 140, dur: 0.30, alpha: 0.9, spin: (Math.random() < 0.5 ? 1.15 : -1.15) });
    fxcAdd({ kind:'slash', sx: dst.x - 36, sy: dst.y - 4, tx: dst.x, ty: dst.y - 4, elem:'light', color: (crit ? '#ffe9a8' : '#9ff3ff'), heavy: !!crit, big: true, rot: (Math.random() < 0.5 ? -0.72 : 0.72), dur: 0.26 });
    fxcAdd({ kind:'hitSpark', x: dst.x, y: dst.y - 2, elem:'light', color:'#ffe08e', n: crit ? 8 : 5, r: 34, dur: 0.30, seed: Math.random() * 6 });
    return true;
  }
  var big = crit ? 1.16 : 1;
  /* 적 위로 내리꽂는 번개(vfx_thunder) — 넓은 섬광 + 작은 후속 번개 */
  fxcAdd({ kind:'tex', tex:'thunder', x: dst.x, y: dst.y - 10, w: 168 * big, h: 168 * big, dur: 0.36, alpha: 0.98, spin: 1.15 });
  fxcAdd({ kind:'tex', tex:'thunder', x: dst.x + 4, y: dst.y - 6, w: 104 * big, h: 104 * big, dur: 0.3, alpha: 0.85, spin: -1.6, delay: 0.05 });
  /* 적 중심에서 교차하는 대각선 참격 2겹 (시작 좌표도 적 주변 — 아군 방향으로 뻗지 않는다) */
  fxcAdd({ kind:'slash', sx: dst.x - 40, sy: dst.y - 4, tx: dst.x, ty: dst.y - 4, elem:'light', color:'#9ff3ff', heavy: !!crit, big: true, rot: -0.72, dur: 0.32 });
  fxcAdd({ kind:'slash', sx: dst.x - 40, sy: dst.y - 4, tx: dst.x, ty: dst.y - 4, elem:'light', color:'#ffe9a8', heavy: !!crit, big: true, rot: 0.72, delay: 0.05, dur: 0.3 });
  /* 적 발밑 충격 링 + 섬광·파편 */
  fxcAdd({ kind:'ring', x: dst.x, y: dst.y + 8, elem:'light', color:'#ffe08e', r0: 12, r1: 64 * big, dur: 0.42, ground: true, lw: 3 });
  fxcAdd({ kind:'hitFlash', x: dst.x, y: dst.y - 4, elem:'light', color:'#ffe9a8', r: (crit ? 58 : 48) * big, dur: 0.22, white: !!crit });
  fxcAdd({ kind:'hitSpark', x: dst.x, y: dst.y - 2, elem:'light', color:'#ffe08e', n: crit ? 14 : 10, r: 42 * big, dur: 0.36, seed: Math.random() * 6 });
  return true;
}

/* 힐러 → 아군 치유 빔 */
function fxcHealBeam(fromRole, toRole, color){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var s = fxcPosForRole(fromRole || 'healer');
  var t = fxcPosForRole(toRole || fromRole || 'healer');
  var col = color || '#8ff0b0';
  var elem = fxcElemByColor(col) || 'light';
  fxcAdd({ kind:'beam', sx: s.x, sy: s.y - 16, tx: t.x, ty: t.y - 12, color: col, elem: elem, bend: 24, dur: 0.5 });
  fxcAdd({ kind:'ring', x: t.x, y: t.y, color: col, elem: elem, r0: 8, r1: 34, dur: 0.45, ground: true, lw: 2.2 });
  for (var i = 0; i < 4; i++){
    fxcAdd({
      kind:'particle', x: t.x + (Math.random() * 24 - 12), y: t.y - 4,
      vx: (Math.random() * 10 - 5), vy: -18 - Math.random() * 22, g: -4,
      size: 1.8 + Math.random() * 2, color: col, elem: elem, shape:'mote', dur: 0.6 + Math.random() * 0.2
    });
  }
  return true;
}

/* ---- 고유 스킬 이펙트 라우팅 헬퍼 (40-ui.js 래퍼 → 캔버스 텍스처) ---- */
/* 베기 궤적 — 시전자(기본 딜러) → 적 참격 텍스처(vfx_slash) 다중 + 강참격 폭발 */
function fxcSlashBurst(color, opts){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  opts = opts || {};
  var role = opts.role || 'dealer';
  var src = fxcPosForRole(role);
  var dst = fxcPosForRole('enemy');
  var elem = fxcElemByColor(color) || opts.elem || 'light';
  var col = (elem === 'dark' && color !== '#b48cff') ? '#ff5b6e' : (color || elem);
  var heavy = !!opts.heavy;
  var idx = opts.idx || 0;
  fxcAdd({ kind:'slash', sx: src.x, sy: src.y - 8, tx: dst.x, ty: dst.y - 4, elem: elem, color: col,
           heavy: heavy, rot: (idx % 2 ? 0.70 : -0.70), delay: idx * 0.04, dur: 0.3 });
  fxcAdd({ kind:'slash', sx: dst.x - 28, sy: dst.y - 24, tx: dst.x + 10, ty: dst.y + 10, elem: elem, color:'#ffe08e',
           heavy: heavy, rot: (idx % 2 ? -0.42 : 0.42), delay: 0.05 + idx * 0.04, dur: 0.25 });
  if (heavy) fxcElemEffect(elem, dst.x, dst.y, 1.2, 0.06);
  return true;
}
/* 성광 방패 — 아군 위치에 방패 텍스처(vfx_shield) + 빛 룬 링 */
function fxcShieldBurst(role, color, scale){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var s = scale || 1;
  var p = fxcPosForRole(role || 'tank');
  fxcAdd({ kind:'tex', tex:'shield', x: p.x, y: p.y - 18, w: 86 * s, h: 86 * s, dur: 0.7, alpha: 0.95, spin: 0.5 });
  fxcAdd({ kind:'ring', x: p.x, y: p.y, elem:'light', color: color || '#8fc6ff', r0: 12, r1: 46 * s, dur: 0.5, ground: true, lw: 2.6 });
  fxcAdd({ kind:'lightRune', x: p.x, y: p.y, elem:'light', r: 28 * s, dur: 0.7, alpha: 0.7 });
  return true;
}
/* 흡혈 — 적에게 3줄기 혈검 할퀴기(vfx_claw) + 심연 폭발 + 시전자로 흐르는 심연 빔 */
function fxcDrainFx(role, color){
  if (!fxcInit() || !fxcEnabledAll()) return false;
  var e = fxcPosForRole('enemy'), q = fxcPosForRole(role || 'dealer');
  var col = color || '#ff5b6e';
  fxcClawAt(e.x, e.y - 4, { color: col, scale: FXC.lowPower ? 1.0 : 1.18, heavy: true, delay: 0 });
  if (!FXC.lowPower){
    fxcClawAt(e.x, e.y - 4, { color: col, scale: 0.98, heavy: false, delay: 0.07, idx: 1 });
    fxcElemEffect('dark', e.x, e.y, 1.15, 0.06);
    fxcAdd({ kind:'beam', sx: e.x, sy: e.y - 8, tx: q.x, ty: q.y - 14, color: col, elem:'dark', bend: -18, dur: 0.42, delay: 0.1 });
  }
  return true;
}

/* ---- 궁극기 (S.ultFx !== false 존중) — 암전 비네트 + 초대형 마법진 + 입자 폭발 ---- */
var FXC_ULT_SHIELD_PAL = { core:'#ffffff', main:'#ffe08e', edge:'#5ee1e8', glow:'#bfe1ff' };
function fxcUltFx(id){
  if (!fxcUltEnabled()) return false;
  if (!fxcInit()) return false;
  /* 🍎 v1.0.7 iOS — 궁극기가 겹칠 때 이전 궁극기의 heavy(초대형 마법진·성광 기둥)를 먼저 걷어내
     'lighter' 가산 합성 면적이 두 배로 쌓이지 않게 한다 (PC 연출은 유지) */
  if (FXC.lowPower){
    for (var hu = FXC.items.length - 1; hu >= 0; hu--){
      if (FXC_HEAVY_KINDS[FXC.items[hu].kind]) FXC.items.splice(hu, 1);
    }
  }
  var w = FXC.w || 360, hHeight = FXC.h || 240;
  var enemy = fxcPosForRole('enemy');
  var tank = fxcPosForRole('tank');
  var i;
  /* 아레나 암전 비네트 플래시 (모든 궁극기 공통) */
  fxcAdd({ kind:'vignette', dur: 0.55, power: 0.72 });
  if (id === 'meteor'){
    /* 초대형 다층 화염 마법진 + 4연 유성 궤적 + 입자 폭발 */
    var mpal = FXC_PALETTE.fire;
    var mN = FXC.lowPower ? 7 : 18;   /* 🍎 iOS 궁극기 파티클 수 간소화 */
    fxcAdd({ kind:'ultCircle', x: enemy.x, y: enemy.y + 18, elem:'fire', r: Math.min(w, hHeight) * 0.46, dur: 1.25, spin: 1.3 });
    fxcAdd({ kind:'ultCircle', x: enemy.x, y: enemy.y + 18, elem:'fire', pal: { core:'#fff6d6', main:'#ffd76a', edge:'#ff4a14', glow:'#ffd76a' }, r: Math.min(w, hHeight) * 0.32, dur: 1.05, spin: -2.0, delay: 0.06 });
    var spots = [ { x:-16, y:-14 }, { x:12, y:-10 }, { x:-6, y:8 }, { x:14, y:6 } ];
    for (i = 0; i < 4; i++){
      /* ☄ 유성 낙하 방향 — 왼쪽 위 하늘(sx < tx)에서 오른쪽 아래 적으로 떨어진다 */
      fxcAdd({
        kind:'proj', style:'meteor', elem:'fire', color:'fire',
        sx: -54 + i * 6, sy: -50 + i * 8, tx: enemy.x + spots[i].x, ty: enemy.y + spots[i].y,
        bend: 16, dur: 0.42, delay: 0.05 + i * 0.10, size: 15 - i, trail: 18, big: true
      });
    }
    fxcAdd({ kind:'ring', x: enemy.x, y: enemy.y + 12, elem:'fire', color:'#ff7a35', r0: 18, r1: Math.min(w, hHeight) * 0.62, dur: 0.62, ground: true, lw: 4, delay: 0.5 });
    if (!FXC.lowPower) fxcAdd({ kind:'screenBurst', elem:'fire', color:'#ff9c40', dur: 0.36, delay: 0.48, power: 0.42 });
    /* 궁극기 전면 텍스처 — 유성(vfx_meteor) 낙하 + 착탄 화염 폭발(vfx_fire) */
    fxcAdd({ kind:'tex', tex:'meteor', x: enemy.x - 4, y: enemy.y - 2, w: Math.min(w, hHeight) * 0.84, dur: 0.64, delay: 0.44, alpha: 1, rot: -1.81, spin: 0.3 });
    fxcAdd({ kind:'tex', tex:'fire', x: enemy.x, y: enemy.y + 14, w: Math.min(w, hHeight) * 1.1, dur: 0.94, delay: 0.48, alpha: 1 });
    for (i = 0; i < mN; i++){
      var ma = Math.random() * Math.PI * 2;
      fxcAdd({
        kind:'particle', x: enemy.x + Math.cos(ma) * 14, y: enemy.y + 4,
        vx: Math.cos(ma) * (46 + Math.random() * 70), vy: Math.sin(ma) * 28 - 30 - Math.random() * 54, g: 96,
        size: 2 + Math.random() * 2.6, color: i % 2 ? '#ffd76a' : '#ff7a35', elem:'fire',
        shape: i % 2 ? 'spark' : 'ember', dur: 0.55 + Math.random() * 0.3, delay: 0.5 + Math.random() * 0.12
      });
    }
    return true;
  }
  if (id === 'shield'){
    /* 🛡 v11 방패 돌진 이펙트 재제작 — "방패 느낌이 전혀 없음" 피드백 반영:
       ① 아군 탱커 발밑 룬 마법진 + 성광 충전(막 켜지는 방패 예고)
       ② 거대한 황금·백금 성기사 방패(vfx_shield)가 적 진영을 향해 앞으로 힘차게 돌진
          — 진행 방향으로 방패 잔상·속도 스파크·전방 돌진 충격파 링을 밀며 날아간다.
       ③ 적 진영 도착 — 방패 형상 충격파(확대되는 vfx_shield 2겹) + 룬 링(vfx_heal_rune)이 번쩍 터지고
          성광 폭발·파편이 사방으로 뻗는다. (초대형 참격·빔은 제거해 방패가 주인공이 된다) */
    var M = Math.min(w, hHeight);
    /* ① 탱커 쪽 — 룬 링 + 성광 충전 링 */
    fxcAdd({ kind:'ring', x: tank.x, y: tank.y + 8, elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#8de8f0', r0: 14, r1: M * 0.42, dur: 0.34, ground: true, lw: 3.4 });
    fxcAdd({ kind:'ultCircle', x: tank.x, y: tank.y + 8, elem:'light', tex:'heal', pal: FXC_ULT_SHIELD_PAL, flat: true, r: M * 0.27, dur: 0.36, spin: 2.6, alpha: 0.9 });
    if (!FXC.lowPower) fxcAdd({ kind:'hitFlash', x: tank.x, y: tank.y - 20, elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#ffe08e', r: 34, dur: 0.2, delay: 0.06, white: true });
    /* ② 거대 방패 돌진 — 탱커 → 적 진영 (vfx_shield 본체 + 잔상 + 전방 충격파 링) */
    var hitT = 0.42;
    fxcAdd({ kind:'shieldRush', sx: tank.x, sy: tank.y - 20, tx: enemy.x, ty: enemy.y - 6,
             elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#ffe08e', size: M * 0.52, dur: 0.30, delay: 0.10, seed: Math.random() * 6 });
    /* 돌진 예고 — 탱커에서 적까지 은은한 성광 궤적 링이 먼저 쓸고 간다 */
    if (!FXC.lowPower) fxcAdd({ kind:'proj', style:'beam', elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#bfe1ff', sx: tank.x, sy: tank.y - 20, tx: enemy.x, ty: enemy.y - 6, bend: -8, dur: 0.18, delay: 0.10, size: 8, trail: 8, hitFlash: false });
    /* ③ 적 진영 — 방패 형상 충격파(확대 방패 2겹) + 룬 링 + 폭발 */
    fxcAdd({ kind:'tex', tex:'shield', x: enemy.x, y: enemy.y - 6, w: M * (FXC.lowPower ? 1.05 : 1.46), h: M * (FXC.lowPower ? 1.05 : 1.46), dur: 0.48, delay: hitT, alpha: 1, rot: 0, spin: 0.16 });
    if (!FXC.lowPower) fxcAdd({ kind:'tex', tex:'shield', x: enemy.x, y: enemy.y - 4, w: M * 0.90, h: M * 0.90, dur: 0.54, delay: hitT + 0.03, alpha: 0.94, rot: 0.06, spin: 0.24 });
    fxcAdd({ kind:'ultCircle', x: enemy.x, y: enemy.y + 12, elem:'light', tex:'heal', pal: FXC_ULT_SHIELD_PAL, flat: true, r: M * 0.46, dur: 0.68, delay: hitT, spin: -2.2 });
    fxcAdd({ kind:'ring', x: enemy.x, y: enemy.y + 8, elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#8de8f0', r0: 18, r1: M * 0.66, dur: 0.58, ground: true, lw: 4, delay: hitT });
    if (!FXC.lowPower) fxcAdd({ kind:'ring', x: enemy.x, y: enemy.y, elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#ffe08e', r0: 18, r1: M * 0.56, dur: 0.52, lw: 3.4, delay: hitT + 0.02 });
    fxcAdd({ kind:'hitSpark', x: enemy.x, y: enemy.y - 2, elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#ffe08e', n: 16, r: 62, dur: 0.46, delay: hitT + 0.01, seed: Math.random() * 6 });
    if (!FXC.lowPower) fxcAdd({ kind:'hitFlash', x: enemy.x, y: enemy.y, elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#ffe08e', r: 70, dur: 0.3, delay: hitT + 0.01, white: true });
    if (!FXC.lowPower) fxcAdd({ kind:'screenBurst', elem:'light', pal: FXC_ULT_SHIELD_PAL, color:'#ffe08e', dur: 0.36, delay: hitT, power: 0.45 });
    var sN = FXC.lowPower ? 4 : 18;   /* 🍎 iOS 궁극기 파티클 수 간소화 */
    for (i = 0; i < sN; i++){
      var sa2 = Math.random() * Math.PI * 2;
      fxcAdd({
        kind:'particle', x: enemy.x + Math.cos(sa2) * 12, y: enemy.y + 2,
        vx: Math.cos(sa2) * (50 + Math.random() * 76), vy: Math.sin(sa2) * 32 - 18 - Math.random() * 44, g: 60,
        size: 2 + Math.random() * 2.4, color: i % 2 ? '#ffe08e' : '#bfe1ff', elem:'light',
        shape: i % 3 === 0 ? 'spark' : 'mote', dur: 0.5 + Math.random() * 0.3, delay: hitT + Math.random() * 0.08
      });
    }
    return true;
  }
  if (id === 'heal'){
    /* 파티 전체 초대형 성광 룬 마법진 + 성광 기둥 + 치유 빛입자 상승 */
    var hpal = { core:'#ffffff', main:'#9bffc4', edge:'#ffe9a8', glow:'#c8ffe0' };
    var cx = (fxcPosForRole('healer').x + fxcPosForRole('tank').x) / 2;
    var cy = (fxcPosForRole('dealer').y + fxcPosForRole('tank').y) / 2 + 4;
    fxcAdd({ kind:'ultCircle', x: cx, y: cy, elem:'light', tex:'heal', pal: hpal, r: Math.min(w, hHeight) * 0.46, dur: 1.25, spin: 1.4, alpha: 0.34 });
    if (!FXC.lowPower) fxcAdd({ kind:'ultCircle', x: cx, y: cy, elem:'light', tex:'heal', pal: { core:'#ffffff', main:'#ffe9a8', edge:'#6fe08e', glow:'#ffe9a8' }, r: Math.min(w, hHeight) * 0.32, dur: 1.05, spin: -2.0, delay: 0.05, alpha: 0.3 });
    if (!FXC.lowPower) fxcAdd({ kind:'tex', tex:'heal', x: cx, y: cy - 4, w: Math.min(w, hHeight) * 0.82, dur: 1.02, delay: 0.04, alpha: 0.32 });
    var hsrc = fxcPosForRole('healer');
    for (i = 0; i < ROLE_ORDER.length; i++){
      var u2 = fxcPosForRole(ROLE_ORDER[i]);
      var hcol = ROLE_ORDER[i] === 'dealer' ? '#ffe9a8' : '#c8ffe0';
      if (ROLE_ORDER[i] !== 'healer' && !FXC.lowPower){
        fxcAdd({ kind:'beam', sx: hsrc.x, sy: hsrc.y - 18, tx: u2.x, ty: u2.y - 14, color: hcol, elem:'light', bend: 26, dur: 0.6, alpha: 0.6 });
      }
      fxcAdd({ kind:'lightRune', x: u2.x, y: u2.y, elem:'light', pal: hpal, r: 32, dur: 0.92, delay: 0.08, alpha: 0.6 });
      if (!FXC.lowPower) fxcAdd({ kind:'ring', x: u2.x, y: u2.y, elem:'light', pal: hpal, color: hcol, r0: 12, r1: 52, dur: 0.6, ground: true, lw: 2.8, delay: 0.05 });
      var hN = FXC.lowPower ? 2 : 7;   /* 🍎 iOS 궁극기 파티클 수 간소화 */
      for (var m2 = 0; m2 < hN; m2++){
        fxcAdd({
          kind:'particle', x: u2.x + (Math.random() * 30 - 15), y: u2.y - 4 - Math.random() * 8,
          vx: (Math.random() * 14 - 7), vy: -34 - Math.random() * 42, g: -10,
          size: 2 + Math.random() * 2.2, color: m2 % 2 ? '#ffe9a8' : '#c8ffe0', elem:'light',
          shape:'mote', dur: 0.72 + Math.random() * 0.3, delay: 0.06 + Math.random() * 0.14
        });
      }
    }
    if (!FXC.lowPower) fxcAdd({ kind:'screenBurst', elem:'light', pal: hpal, color:'#ffe9a8', dur: 0.42, delay: 0.05, power: 0.08 });
    return true;
  }
  return false;
}
