/* ===== 20-art : 용병 · 몬스터 고퀄 일러스트 (assets/*.png) ===== */
/* 각 용병/몬스터 데이터의 art 경로를 그대로 <img> 로 그린다.
   이미지는 흰 배경을 지워 320x320 투명 PNG 로 가공해 두었다(process_assets.py). */

function heroArtSrc(hero){
  if (!hero || !hero.art) return '';
  return hero.art;
}

/* 아레나 아군 유닛 — 살아 움직이는 일러스트 (디코딩은 비동기로 분산) */
function heroArt(hero, lazy){
  var src = heroArtSrc(hero);
  if (!src) return '';
  return '<img class="hero-img" src="' + src + '" alt="" draggable="false"' + (lazy ? ' loading="lazy"' : '') + ' decoding="async">';
}

/* 파티 탭 슬롯 · 용병 카드 썸네일 — 화면 밖 카드가 많으므로 지연 로딩 + 비동기 디코딩 */
function heroThumb(hero, cls, lazy){
  var src = heroArtSrc(hero);
  if (!src) return '';
  return '<span class="' + cls + '"><img src="' + src + '" alt="" draggable="false"' + (lazy === false ? '' : ' loading="lazy"') + ' decoding="async"></span>';
}

/* ---- 몬스터 · 보스 ---- */
var ENEMY_ART = {};
MOBS.forEach(function(m){ if (m.art) ENEMY_ART[m.id] = m.art; });
BOSSES.forEach(function(b){ if (b.art) ENEMY_ART[b.id] = b.art; });

function enemyArtSrc(id){
  return ENEMY_ART[id] || ENEMY_ART.gob || 'assets/mob_goblin.png';
}

function enemyArt(id, boss){
  var src = enemyArtSrc(id);
  return '<img class="enemy-img' + (boss ? ' boss-img' : '') + '" src="' + src + '" alt="" draggable="false">';
}

function enemyLabel(stage){
  return stageEnemyInfo(stage).name;
}
function enemyArtId(stage){
  return stageEnemyInfo(stage).artId;
}
/* 던전 타겟(거대 보석 광맥 / 황금 미믹 보스) — 전용 일러스트 */
function dungeonArtSrc(kind){
  var d = DUNGEONS[kind];
  return d ? d.art : '';
}

/* ---- 뀀속 상물(Sanctum) 10종 엠블램 SVG 아이콘 ----
   상물 id 별로 어울리는 색·문양의 엠블램을 그린다. (인장·나침반·수정·성배·구술·주사위·투구·심장·왕관) */
var SANCTUM_ICONS = {
  bloodseal: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l10 3.5v8.2c0 6.4-4 10.6-10 13.3-6-2.7-10-6.9-10-13.3V6.5Z" fill="#4a1018" stroke="#ff5b6e" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 8.5c2.6 3 4.2 5.2 4.2 7.6a4.2 4.2 0 0 1-8.4 0c0-2.4 1.6-4.6 4.2-7.6Z" fill="#ff5b6e"/><path d="M14.4 16.3a1.7 1.7 0 0 0 1 1.9" stroke="#ffd0d6" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>',
  aegis: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l11 3.6v8.4c0 6.6-4.5 11-11 13.5C9.5 26 5 21.6 5 15V6.6Z" fill="#173a5c" stroke="#7fb8ff" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 6.4l7.8 2.6v6c0 4.6-3 7.8-7.8 10-4.8-2.2-7.8-5.4-7.8-10v-6Z" fill="#245b8f"/><path d="M16 9.5v11M11.5 14.5h9" stroke="#bfe1ff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  compass: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="#3a2a12" stroke="#f2c14e" stroke-width="2"/><circle cx="16" cy="16" r="9" fill="#12151f" stroke="#f2c14e" stroke-width="1"/><path d="M16 7.5l2.6 8.5h-5.2Z" fill="#ffd76a"/><path d="M16 24.5l-2.6-8.5h5.2Z" fill="#ff5b6e"/><circle cx="16" cy="16" r="1.5" fill="#fff3c4"/><path d="M16 2.6v1.8M16 27.6v1.8M2.6 16h1.8M27.6 16h1.8" stroke="#ffe08e" stroke-width="1.5" stroke-linecap="round"/></svg>',
  scholar: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.8l9.5 6.4-2 13.4L16 29.2l-7.5-6.6-2-13.4Z" fill="#3a2a6e" stroke="#b47cff" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 5.2l6.6 5.8-2.2 11.4L16 25.8Z" fill="#7c5cff"/><path d="M16 5.2l-6.6 5.8 2.2 11.4L16 25.8Z" fill="#5aa9ff"/><path d="M16 2.8v23M7 9.2l9 6.4 9-6.4" stroke="#d9c8ff" stroke-width="1.1" fill="none" opacity=".8"/></svg>',
  chalice: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 4h14l-1.4 8.2c-.8 4-3.3 6-6.1 6s-5.3-2-6.1-6Z" fill="#f2c14e" stroke="#fff3c4" stroke-width="1.4" stroke-linejoin="round"/><path d="M10.2 6.2h2.6l-.5 5.2c-.3 2.5-.9 4.1-1.9 5.2-1.4-1.4-1.7-3.4-2-5.8Z" fill="#ffe08e" opacity=".85"/><path d="M16 18.2v5.4" stroke="#ffe08e" stroke-width="2.2" stroke-linecap="round"/><path d="M10.5 28.5c0-2.5 2.2-3.7 5.5-3.7s5.5 1.2 5.5 3.7Z" fill="#d99a2b" stroke="#ffe08e" stroke-width="1.3" stroke-linejoin="round"/><circle cx="16" cy="11" r="2.3" fill="#5ee1e8"/><path d="M14.9 10.2a1.1 1.1 0 0 0 .9 1.4" stroke="#e6ffff" stroke-width="1" fill="none" stroke-linecap="round"/></svg>',
  orb: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="14" r="9.5" fill="#3b1f7a" stroke="#8de0ff" stroke-width="1.6"/><circle cx="16" cy="14" r="6.6" fill="#6a3df0"/><path d="M11.5 11.2c1.2-1.8 3-2.9 5-3.2" stroke="#d9f4ff" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="20.8" cy="16.8" r="1.2" fill="#e6f8ff"/><path d="M7.5 22.5c1.5 3.2 4.7 5.3 8.5 5.3s7-2.1 8.5-5.3" stroke="#f2c14e" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 28.2l-2.3-2.4h4.6Z" fill="#f2c14e"/></svg>',
  dice: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="5" width="22" height="22" rx="5" fill="#f2c14e" stroke="#fff3c4" stroke-width="1.5"/><rect x="7.4" y="7.4" width="17.2" height="17.2" rx="3.2" fill="#ffe08e" opacity=".55"/><circle cx="11" cy="11" r="2" fill="#3a2a12"/><circle cx="21" cy="11" r="2" fill="#3a2a12"/><circle cx="16" cy="16" r="2" fill="#b3263a"/><circle cx="11" cy="21" r="2" fill="#3a2a12"/><circle cx="21" cy="21" r="2" fill="#3a2a12"/></svg>',
  helm: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 17c0-6.5 4.4-11 10-11s10 4.5 10 11v8H6Z" fill="#456384" stroke="#bfe1ff" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 3.5c3.4 1 5.4 3 6 5.4l-3.6 1.4c-.4-1.6-1.2-2.8-2.4-3.6Z" fill="#ff5b6e"/><path d="M9.5 17.5h13v4.4h-13Z" fill="#0c0e14"/><path d="M11.6 17.5v4.4M16 17.5v4.4M20.4 17.5v4.4" stroke="#bfe1ff" stroke-width="1.2"/><path d="M16 6.5v9.5M11 24.8v1.4M21 24.8v1.4" stroke="#dcefff" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg>',
  heart: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 28.5S4.5 21 4.5 12.4A6.2 6.2 0 0 1 16 9.2a6.2 6.2 0 0 1 11.5 3.2C27.5 21 16 28.5 16 28.5Z" fill="#3a1038" stroke="#b48cff" stroke-width="1.6" stroke-linejoin="round"/><path d="M15.5 11.5v11M11 17h9" stroke="#ff8a9a" stroke-width="1.2" stroke-linecap="round" opacity=".7"/><circle cx="16" cy="17" r="2.4" fill="#ff5b6e"/><path d="M16 24.5s-6.2-4.2-7.8-9.6c1.7-.7 3.9-.3 5.4 1.2M16 13.6c2.3-1.5 5-1 6.6.8.2 2.5-1.4 4.9-3.6 6.6" stroke="#c9a8ff" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>',
  crown: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4.5 23.5L6 10l6 5.8L16 6l4 9.8 6-5.8 1.5 13.5Z" fill="#f2c14e" stroke="#fff3c4" stroke-width="1.5" stroke-linejoin="round"/><path d="M5.8 20.2h20.4l.3 2.6H5.5Z" fill="#d99a2b"/><circle cx="16" cy="16.4" r="2" fill="#ff5b6e"/><circle cx="9.6" cy="18.2" r="1.4" fill="#5aa9ff"/><circle cx="22.4" cy="18.2" r="1.4" fill="#5ee1e8"/><path d="M6 9.2l1.6 1.6M26 9.2l-1.6 1.6M16 5.2v2.4" stroke="#ffe08e" stroke-width="1.5" stroke-linecap="round"/></svg>'
};
function sanctumIcon(id){
  return SANCTUM_ICONS[id] || SANCTUM_ICONS.aegis;
}

/* 「붉은 달의 눈」 엠블럼 — 카드 뒷면(card_back.png) 중앙의 붉은 달 눈을 원형 크롭한 고퀄 아이콘
   (6챕터 스토리 카드 · Stage 60 대보스 돌파 카드 · 관측 의회) */
var COUNCIL_EYE_SVG = '<img class="council-eye-img" src="assets/gui/moon_eye_icon.webp" alt="" aria-hidden="true" draggable="false">';
/* 제2 순환 진입(Stage 61…) 카드 — 어두운 심연의 거대 첨탑 꼭대기에서 붉은 달의 눈이 내려다보는 일러스트 */
var CYCLE_TOWER_EYE_IMG = '<img class="cycle-eye-img" src="assets/gui/cycle2_tower_eye.webp" alt="" aria-hidden="true" draggable="false">';
function councilEyeHtml(cls){
  return '<div class="council-eye' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + COUNCIL_EYE_SVG + '</div>';
}
