/* ===== 49-pwa : 📲 앱처럼 홈 화면에 추가 (PWA 설치 버튼 · 수동 설치 안내) =====
   · 외부 웹 배포(work/crimson-arena-web-build)에만 들어가는 웹 전용 조각.
     피클 정식 미니앱 빌드(work/mercenary-idle-game-build)에는 포함되지 않는다.
   · ⚙️ 설정 모달의 [📲 앱처럼 홈 화면에 추가] 버튼(data-act="installApp")이
       1) beforeinstallprompt 이벤트를 잡아 둔 브라우저(안드로이드·데스크톱 크롬 등)에서는
          브라우저 네이티브 설치 팝업(window._caInstallPrompt.prompt())을 띄우고,
       2) 아이폰 사파리 등 네이티브 팝업이 없는 브라우저에서는
          다크 판타지 톤 수동 설치 안내 오버레이(#caInstallGuide)를 띄운다.
   · 이미 홈 화면 앱(standalone)으로 실행 중이면 설정 모달에
     "✅ 이미 홈 화면 앱으로 실행 중입니다" 상태를 보여 준다. */

window._caInstallPrompt = null;   /* beforeinstallprompt 로 잡아 둔 1회성 설치 이벤트 */
window._caAppInstalled = false;   /* 이 페이지 세션에서 appinstalled 가 불렸는지 */

/* ---- 실행 환경 판별 ---- */
function caPwaIsStandalone(){
  try {
    if (window.navigator && window.navigator.standalone === true) return true;   /* iOS 홈 화면 앱 */
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) {}
  return false;
}
/* CSS(`html.is-standalone`)가 iOS 홈 화면 앱의 하단 홈 인디케이터 영역 레이아웃을 다룰 수 있게 클래스를 심는다 (2026-12-22) */
(function(){
  try {
    var apply = function(){ try { document.documentElement.classList.toggle('is-standalone', caPwaIsStandalone()); } catch (e) {} };
    apply();
    if (window.matchMedia){
      var mq = window.matchMedia('(display-mode: standalone)');
      if (mq && mq.addEventListener) mq.addEventListener('change', apply);
      if (mq && mq.addListener) mq.addListener(apply);
    }
  } catch (e) {}
})();
function caPwaIsIOS(){
  var nav = window.navigator || {};
  var ua = nav.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  return nav.platform === 'MacIntel' && nav.maxTouchPoints > 1;   /* iPadOS 13+ 데스크톱 UA */
}
function caPwaIsAndroid(){
  return /Android/i.test((window.navigator && window.navigator.userAgent) || '');
}
function caPwaIsInApp(){
  var ua = (window.navigator && window.navigator.userAgent) || '';
  return /KAKAOTALK|NAVER\(inapp|DaumApps|Instagram|FBAN|FBAV|Line\//i.test(ua);
}
/* 'ios-safari' | 'ios-other' | 'android' | 'desktop' */
function caPwaPlatform(){
  var ua = (window.navigator && window.navigator.userAgent) || '';
  if (caPwaIsIOS()){
    if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua)) return 'ios-other';
    return 'ios-safari';
  }
  if (caPwaIsAndroid()) return 'android';
  return 'desktop';
}

/* ---- 수동 설치 안내 문구 (플랫폼별 3단계) ---- */
var CA_PWA_GUIDE = {
  'ios-safari': {
    label: '아이폰 · 아이패드 사파리',
    steps: [
      '사파리 <b>공유 버튼</b> <span class="ca-ig-key">⬆️</span> 을 누릅니다<small>사파리 하단 가운데(아이패드는 오른쪽 위)에 있습니다</small>',
      '나타난 메뉴를 아래로 스크롤해 <b>「홈 화면에 추가」</b>를 탭합니다',
      '오른쪽 위 <b>「추가」</b>를 누르면 홈 화면에 <b>크림슨 아레나</b> 아이콘이 생깁니다'
    ],
    note: '홈 화면 아이콘으로 열면 주소창 없이 전체 화면 앱처럼 실행됩니다. 세이브는 지금 기기 안에 그대로 유지됩니다.'
  },
  'ios-other': {
    label: '아이폰 · 아이패드 (사파리 외 브라우저)',
    steps: [
      '브라우저 <b>메뉴 버튼</b>(⋯ 또는 ⋮)을 누릅니다',
      '메뉴에서 <b>「홈 화면에 추가」</b> 또는 <b>「앱 설치」</b>를 탭합니다',
      '오른쪽 위 <b>「추가」</b>를 누르면 홈 화면에 <b>크림슨 아레나</b> 아이콘이 생깁니다'
    ],
    note: '메뉴에 항목이 없다면 사파리로 이 주소를 열어 공유 버튼 → 「홈 화면에 추가」를 이용하십시오.'
  },
  'android': {
    label: '안드로이드 크롬',
    steps: [
      '크롬 오른쪽 위 <b>메뉴(⋮)</b>를 누릅니다',
      '<b>「홈 화면에 추가」</b> → <b>「설치」</b>(또는 「앱 설치」)를 탭합니다',
      '팝업에서 <b>「설치」</b>를 누르면 홈 화면에 추가되고 앱처럼 실행됩니다'
    ],
    note: '삼성 인터넷은 하단 메뉴(☰) → 「현재 페이지 추가」 → 「홈 화면」에서도 추가할 수 있습니다.'
  },
  'desktop': {
    label: 'PC 브라우저 (크롬 · 엣지 등)',
    steps: [
      '주소창 오른쪽의 <b>설치 아이콘</b>(모니터 ⤓ / ⊕ 모양)을 누릅니다',
      '보이지 않으면 브라우저 오른쪽 위 <b>메뉴(⋮ 또는 ⋯)</b> → <b>「크림슨 아레나 설치…」</b> 또는 <b>「앱 설치」</b>를 누릅니다',
      '설치를 누르면 바탕화면과 앱 목록에 추가되어 독립된 앱 창으로 열립니다'
    ],
    note: '이 브라우저가 설치 팝업을 지원하지 않는다면 모바일(사파리·크롬)에서 공유/메뉴 → 「홈 화면에 추가」를 이용하십시오.'
  }
};

function caPwaGuideHtml(){
  var plat = caPwaPlatform();
  var inapp = caPwaIsInApp();
  var g = CA_PWA_GUIDE[plat] || CA_PWA_GUIDE.desktop;
  var h = '';
  h += '<div class="ca-ig-top">'
    + '<span class="ca-ig-crest"><img src="assets/gui/moon_eye_icon.webp" alt="" aria-hidden="true" draggable="false"></span>'
    + '<h2 id="caInstallGuideTitle">📲 앱처럼 홈 화면에 추가</h2>'
    + '<p class="ca-ig-sub">크림슨 아레나를 홈 화면 아이콘으로 만들어 주소창 없는 전체 화면 앱처럼 실행하십시오.</p>'
    + '</div>';
  if (inapp){
    h += '<div class="ca-ig-warn">지금은 앱 안의 내장 브라우저로 보고 있습니다. 먼저 오른쪽 위(또는 아래) 메뉴에서 '
      + '<b>「' + (caPwaIsIOS() ? 'Safari로 열기' : '브라우저(크롬 등)로 열기') + '」</b>를 누른 뒤 아래 순서대로 진행하십시오.</div>';
  }
  h += '<div class="ca-ig-plat"><span>기기별 안내</span><b>' + g.label + '</b></div>';
  h += '<ol class="ca-ig-steps">';
  for (var i = 0; i < g.steps.length; i++){
    h += '<li><span class="ca-ig-num">' + (i + 1) + '</span><span class="ca-ig-step-txt">' + g.steps[i] + '</span></li>';
  }
  h += '</ol>';
  if (g.note) h += '<p class="ca-ig-note">' + g.note + '</p>';
  h += '<div class="ca-ig-btns"><button class="btn gold ca-ig-ok" type="button" data-ca-ig-close="1">확인</button></div>';
  return h;
}

/* ---- 수동 설치 안내 오버레이 (#caInstallGuide · z-index 245 > 모달 120 · 토스트 130) ---- */
var _caPwaGuideKeyBound = false;
function caPwaGuideKey(e){
  if (e && (e.key === 'Escape' || e.key === 'Esc' || e.keyCode === 27)) caPwaHideInstallGuide();
}
function caPwaInstallGuideOpen(){
  return !!document.getElementById('caInstallGuide');
}
function caPwaHideInstallGuide(){
  var el = document.getElementById('caInstallGuide');
  if (el && el.parentNode) el.parentNode.removeChild(el);
  if (typeof document !== 'undefined' && _caPwaGuideKeyBound){
    document.removeEventListener('keydown', caPwaGuideKey);
    _caPwaGuideKeyBound = false;
  }
  return true;
}
function caPwaShowInstallGuide(){
  if (typeof document === 'undefined' || !document.body) return null;
  caPwaHideInstallGuide();
  var ov = document.createElement('div');
  ov.id = 'caInstallGuide';
  ov.className = 'ca-install-overlay';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-labelledby', 'caInstallGuideTitle');
  ov.innerHTML = '<div class="ca-install-box">' + caPwaGuideHtml() + '</div>';
  ov.addEventListener('click', function(e){
    var t = e.target;
    if (t === ov) { caPwaHideInstallGuide(); return; }
    var n = t, guard = 0;
    while (n && n !== ov && guard < 6){
      if (n.getAttribute && n.getAttribute('data-ca-ig-close')) { caPwaHideInstallGuide(); return; }
      n = n.parentNode; guard++;
    }
  });
  document.body.appendChild(ov);
  document.addEventListener('keydown', caPwaGuideKey);
  _caPwaGuideKeyBound = true;
  var ok = ov.querySelector ? ov.querySelector('.ca-ig-ok') : null;
  if (ok && ok.focus){ try { ok.focus(); } catch (e2) {} }
  return ov;
}

/* ---- ⚙️ 설정 모달 [📲 앱처럼 홈 화면에 추가] 섹션 ---- */
function caPwaInstallSectionInnerHtml(){
  if (caPwaIsStandalone()){
    return '<div class="set-install-status" role="status"><b>✅ 이미 홈 화면 앱으로 실행 중입니다</b>'
      + '<span>크림슨 아레나가 홈 화면 앱(전체 화면)으로 실행되고 있습니다.</span></div>';
  }
  if (window._caAppInstalled){
    return '<div class="set-install-status" role="status"><b>✅ 홈 화면에 추가가 완료되었습니다</b>'
      + '<span>홈 화면의 크림슨 아레나 아이콘을 눌러 앱처럼 실행하십시오.</span></div>';
  }
  var ready = !!window._caInstallPrompt;
  return '<button class="btn set-install-btn" id="setInstallBtn" type="button" data-act="installApp" aria-label="앱처럼 홈 화면에 추가">'
    + '<span class="set-install-ico" aria-hidden="true">📲</span>'
    + '<span class="set-install-txt"><b>앱처럼 홈 화면에 추가</b><small>'
    + (ready ? '한 번 누르면 브라우저 설치 창이 열립니다' : '홈 화면에 아이콘을 만들어 전체 화면 앱처럼 실행 · 누르면 방법을 안내합니다')
    + '</small></span></button>';
}
function caPwaInstallSectionHtml(){
  return '<div class="set-install" id="setInstall">' + caPwaInstallSectionInnerHtml() + '</div>';
}
/* 설정 모달이 열려 있는 동안 상태만 조용히 갈아 끼운다(스크롤 위치 유지) */
function caPwaSyncSettingsSection(){
  var host = document.getElementById('setInstall');
  if (!host) return false;
  host.innerHTML = caPwaInstallSectionInnerHtml();
  return true;
}

/* ---- 버튼 클릭 동작 ---- */
function caPwaInstallClick(){
  if (caPwaIsStandalone()){
    if (typeof toast === 'function') toast('✅ 이미 홈 화면 앱으로 실행 중입니다');
    return 'standalone';
  }
  if (window._caAppInstalled){
    if (typeof toast === 'function') toast('✅ 이미 홈 화면에 추가되었습니다');
    return 'installed';
  }
  var ev = window._caInstallPrompt;
  if (ev && typeof ev.prompt === 'function'){
    var outcome = null;
    try {
      ev.prompt();                    /* 브라우저 네이티브 설치 팝업 */
      window._caInstallPrompt = null; /* 1회성 이벤트 — 다시 쓰면 InvalidStateError */
    } catch (err){
      window._caInstallPrompt = null;
      caPwaShowInstallGuide();
      return 'guide';
    }
    var choice = ev.userChoice;
    if (choice && typeof choice.then === 'function'){
      choice.then(function(res){
        outcome = res && res.outcome;
        if (outcome === 'accepted'){
          if (typeof toast === 'function') toast('📲 홈 화면에 추가를 시작합니다…');
        } else if (outcome === 'dismissed'){
          if (typeof toast === 'function') toast('설치를 취소했습니다 — 언제든 ⚙️ 설정에서 다시 추가할 수 있습니다');
        }
        caPwaSyncSettingsSection();
      }).catch(function(){ caPwaSyncSettingsSection(); });
    } else {
      caPwaSyncSettingsSection();
    }
    return 'prompt';
  }
  caPwaShowInstallGuide();
  return 'guide';
}

/* ---- PWA 설치 이벤트 캡처 ---- */
if (typeof window !== 'undefined' && window.addEventListener){
  window.addEventListener('beforeinstallprompt', function(e){
    try { e.preventDefault(); } catch (err) {}
    window._caInstallPrompt = e;
    caPwaSyncSettingsSection();
  });
  window.addEventListener('appinstalled', function(){
    window._caInstallPrompt = null;
    window._caAppInstalled = true;
    if (typeof toast === 'function') toast('📲 홈 화면에 추가되었습니다');
    caPwaSyncSettingsSection();
  });
}

/* 테스트/디버그용 공개 API */
window.CA_PWA = {
  isStandalone: caPwaIsStandalone,
  platform: caPwaPlatform,
  isIOS: caPwaIsIOS,
  isAndroid: caPwaIsAndroid,
  isInApp: caPwaIsInApp,
  sectionHtml: caPwaInstallSectionHtml,
  click: caPwaInstallClick,
  showGuide: caPwaShowInstallGuide,
  hideGuide: caPwaHideInstallGuide,
  guideOpen: caPwaInstallGuideOpen,
  guideHtml: caPwaGuideHtml
};
