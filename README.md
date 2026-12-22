# 크림슨 아레나: 무한 윤회 — 범용 웹 배포 패키지

붉은 달 아래, 끝없는 윤회의 투기장. 방치형 다크 판타지 RPG **크림슨 아레나: 무한 윤회**의
순수 정적 웹 배포본입니다. 서버·빌드 도구 없이 아무 정적 호스팅(GitHub Pages, Cloudflare Pages,
Netlify, S3 등)에 폴더째 올리면 그대로 동작합니다. iPhone 사파리 "홈 화면에 추가"(PWA)와
추후 AdMob/Unity Ads 네이티브 래핑까지 염두에 두고 구성했습니다.

> 이 저장소는 **외부 웹 배포 전용 순수 정적 웹 버전**입니다. 광고 없는 앱(미니앱) 버전과는 별도 구성이며,
> 세이브는 방문자 브라우저의 `localStorage` 에만 저장됩니다. (서버에 아무것도 보관하지 않습니다)

---

## 1. 폴더 구조

```
crimson-arena-web-dist/
├─ index.html               # 게임 진입 페이지 (PWA 메타 · manifest · style.css · js/*.js 로드)
├─ guide.html               # 📖 공략 가이드 (초보자·윤회·제2 순환·100회 천장·영혼 파편)
├─ heroes.html              # ⚔️ 영웅 도감 (25명 데이터 + 3축 시너지 15종 + 추천 조합)
├─ updates.html             # 📜 공지사항 · 이벤트 · 패치노트 v1.0.1~v1.0.15bb · 시즌2 로드맵 · 건의·버그 제보
├─ privacy.html             # 📄 개인정보처리방침 (localStorage 원칙 · Google AdSense 쿠키 안내)
├─ site.css                 # 위 정적 페이지 4종 공용 다크 판타지 테마 (게임 style.css와 분리)
├─ robots.txt · sitemap.xml # 검색엔진용 (사이트맵 5개 URL: index + 콘텐츠 4종)
├─ ads.txt                  # Google AdSense 게시자 승인 (pub-1456491177559049)
├─ _redirects               # Cloudflare Pages: .html 주소를 308 없이 200 서빙
├─ style.css                # 게임 스타일 + 광고 슬롯 스타일 (ads.css · pwa.css 포함)
├─ manifest.webmanifest     # PWA 매니페스트 (이름 · standalone · 테마 #0c0b10 · 아이콘)
├─ js/
│  ├─ 00-data.js … 45-sfx.js # 게임 본체 (기존 빌드 조각 그대로)
│  ├─ 48-ads.js             # ★ 광고: CA_AD_BRIDGE · 보상형 3종 · 하단 배너 · AD_CONFIG
│  ├─ 49-pwa.js             # 📲 앱처럼 홈 화면에 추가: beforeinstallprompt · 설정 버튼 · 수동 설치 안내 오버레이
│  ├─ 50-panels.js          # (광고 버튼 2곳: 던전 카드 · 용병 모집 카드)
│  ├─ 60-events.js          # (광고 버튼 1곳: 오프라인 보상 모달 + 광고 액션 처리)
│  └─ 90-boot.js
├─ assets/                  # 이미지 · 오디오 · 폰트 · GUI WebP (data URI 인라인 없음)
│  ├─ gui/*.webp            # HUD 아이콘 · VFX 텍스처 · GUI 장식 (전부 외부 파일)
│  ├─ apple-touch-icon.png  # 180×180 (홈 화면 아이콘)
│  ├─ icon-192.png / icon-512.png / favicon-32.png
│  └─ fonts/Cinzel-sub.ttf
└─ README.md
```

- **정적 콘텐츠 페이지 4종**은 AdSense 심사용 ‘콘텐츠 부족(Low value content)’ 대응 자료입니다.
  소스는 `work/crimson-arena-web-build/pages/`(＋생성기 `gen_pages.py`, 게임 데이터 `page_data.json`),
  빌드 시 `build_web.py`가 루트로 복사합니다. 각 페이지 상·하단에 공용 내비게이션
  (`🎮 게임 플레이` · `📖 공략 가이드` · `⚔️ 영웅 도감` · `📜 패치노트` · `📄 개인정보처리방침`)이 있고,
  게임 `⚙️ 설정` 모달 하단에서도 네 페이지로 새 탭 이동할 수 있습니다.
  - `index.html` `<head>`: description · canonical · OpenGraph · Twitter · JSON-LD(VideoGame)
  - `index.html` · 콘텐츠 페이지 `<head>`: `<meta name="google-adsense-account" content="ca-pub-1456491177559049">` (AdSense 소유권 확인)
  - `index.html` `<noscript>`: 게임 요약 + 콘텐츠 페이지 4종 링크

- **저장**: 순수 브라우저 `localStorage` (`cg:*` 키)만 사용합니다. 피클 `miniAppStorage` 는
  전혀 필요 없고, 슬롯 1·2·3 / 세이브 코드 내보내기·불러오기 / BGM·효과음 설정(`cg:audio`)이
  그대로 동작합니다.
- **외부 의존성 0**: 폰트·이미지·사운드가 모두 `assets/` 안에 있어 오프라인에서도 열립니다.
  (AdSense/AdFit 배너를 켤 때만 해당 광고 스크립트가 외부에서 로드됩니다.)

### 로컬에서 바로 확인하기

```bash
cd crimson-arena-web-dist
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000/  (폰에서는 같은 Wi-Fi의 PC IP로 접속)
```

### GitHub Pages 배포

1. 이 폴더의 **내용물만** 리포지토리 루트에 올립니다(공개 배포 리포: `ptw1104/Arena`, `main` 브랜치).
2. GitHub → Settings → Pages → Build and deployment → Source: **Deploy from a branch** →
   Branch: `main` / `/ (root)` → Save.
3. 1~2분 뒤 `https://ptw1104.github.io/Arena/` 접속.

### iPhone 사파리 "홈 화면에 추가"

Safari로 사이트를 연 뒤 **공유 → 홈 화면에 추가**. 이때:
- 앱 이름 **크림슨 아레나: 무한 윤회**, `display: standalone`, 다크 테마 `#0c0b10`
- 아이콘 `assets/apple-touch-icon.png` (180×180)
- 상태바 `black-translucent` + `viewport-fit=cover` (노치·홈 인디케이터 대응)

### 📲 인게임 설정 → "앱처럼 홈 화면에 추가" 버튼 (`js/49-pwa.js`)

⚙️ 설정 모달의 `📦 세이브 코드 백업` 영역 바로 아래에 **`📲 앱처럼 홈 화면에 추가`** 버튼이 있습니다.
- **홈 화면 앱(standalone)으로 실행 중**이면 버튼 대신 `✅ 이미 홈 화면 앱으로 실행 중입니다` 상태를 보여 줍니다.
- **안드로이드·데스크톱 크롬** 등 `beforeinstallprompt` 를 지원하는 브라우저: 페이지 로드 시 설치 이벤트를
  잡아 두었다가(`window._caInstallPrompt`) 버튼 클릭 시 브라우저 네이티브 설치 팝업을 한 번에 띄웁니다
  (1회성 이벤트라 사용 후 `null` 처리).
- **아이폰 사파리 등** 네이티브 팝업이 없는 브라우저: 다크 판타지 톤 안내 오버레이가 열립니다 —
  iOS 사파리 `공유 ⬆️ → 홈 화면에 추가 → 추가` 3단계, iOS Chrome 등 타 브라우저 `메뉴(⋯/⋮) → 홈 화면에 추가 / 앱 설치`,
  안드로이드 `메뉴(⋮) → 홈 화면에 추가 → 설치`, PC `주소창 설치 아이콘 또는 메뉴 → 앱 설치` 를 기기에 맞게 안내합니다.
- 이 파일과 `pwa.css` 는 외부 웹 배포 전용이며 피클 정식 미니앱 빌드(`work/mercenary-idle-game-build`)에는 포함되지 않습니다.

---

## 2. 광고 시스템

**전면(Interstitial) 강제 광고는 없습니다.** 사용자가 직접 눌러야 시작되는 베타 무료 보상 3종과
하단 슬림 배너 1개뿐입니다.

| 배치 | placement | 트리거 | 보상 | 일일 제한 |
|---|---|---|---|---|
| ① 던전 즉시 입장 | `dungeon_instant` | 원정 → 전투·던전, 보석 광산/황금 유적이 10분 쿨타임 중일 때 `⏳ 즉시 입장 (15초)` 버튼 | 쿨타임 무시하고 13초 던전 미니 전투 즉시 시작 | **하루 5회** (두 던전 합산, 자정 초기화) |
| ② 오프라인 방치 보상 2배 | `offline_double` | 오프라인 보상 수령 모달의 `⏳ 2배 받기 (15초)` 버튼 | 방치 골드 2배 지급 | 제한 없음 |
| ③ 보너스 고급 모집 1회 | `bonus_pull` | 파티 탭 용병 모집 영역의 `⏳ 무료 1회 (15초)` 버튼 | 보석 비용 0원 고급 모집 1회 (고급 확률 + 100회 천장 카운트 반영) | **하루 3회** (자정 초기화) |

- 일일 횟수는 `localStorage 'cg:ads:v1'` 에 `{ date:'YYYY-MM-DD', dungeon, pull }` 로 저장되며
  날짜가 바뀌면(자정) 자동 초기화됩니다.
- 15초 대기를 건너뛰거나 닫으면(`rewarded:false`) **보상은 지급되지 않고 횟수도 차감되지 않습니다**.
- **베타 무료 보상 대기 모달** (`AD_CONFIG.rewarded.mockSeconds = 15`): 실제 광고 네트워크를 연동하기
  전까지는 가짜 광고 UI 대신 `베타 무료 보상 대기 중…` 모달에서 15초 카운트다운 후 [보상 받기]가 열립니다.
  문구는 `실제 광고 연동 전까지 15초 대기 후 보상을 받을 수 있습니다.` 이며 AdSense 심사에서 광고 UI로
  오인되지 않게 '베타' 문구로 표기합니다. 실제 광고가 붙으면 `CA_AD_BRIDGE` 만 교체하면 됩니다.
- 끄기: `js/48-ads.js` 의 `AD_CONFIG.rewarded.enabled = false` 한 곳만 바꾸면 3개 버튼이 모두 숨겨지고
  `CA_AD_BRIDGE.showRewarded()` 도 `{ rewarded:false, reason:'disabled' }` 로 보상 지급을 차단합니다.

### 2-1. `CA_AD_BRIDGE` — AdMob 앱 래핑 시 한 메서드만 교체

`js/48-ads.js` 가 모든 보상 지급을 `window.CA_AD_BRIDGE.showRewarded(placement)` 하나를 통해서만
요청합니다. 네이티브 앱(Android WebView / iOS WKWebView + AdMob, Unity Ads 등)에서는
**페이지가 뜨기 전(또는 `js/48-ads.js` 실행 전)에** 아래처럼 브릿지 하나만 교체하면 됩니다.

```js
// 네이티브 쪽에서 주입하는 스크립트 예시
window.CA_AD_BRIDGE = {
  // placement: 'dungeon_instant' | 'offline_double' | 'bonus_pull'
  showRewarded: function (placement) {
    return new Promise(function (resolve) {
      // Android: window.AndroidAds.showRewarded(placement, cbId)
      // iOS    : window.webkit.messageHandlers.ads.postMessage({ placement, cbId })
      // 네이티브가 광고를 띄우고, 결과를 아래 콜백으로 돌려주게 연결:
      window.__onAdResult = function (rewarded) {
        // 끝까지 시청 → { rewarded:true } / 중도 닫기 → { rewarded:false, skipped:true }
        if (rewarded) resolve({ rewarded: true });
        else resolve({ rewarded: false, skipped: true });
      };
    });
  }
};
```

- 반환값은 `Promise<{ rewarded: boolean }>` 또는 `{ rewarded: boolean }` 둘 다 허용됩니다.
- `{ rewarded: true }` 일 때만 게임 쪽에서 실제 보상 지급 + 일일 횟수 차감을 수행합니다.
- 네이티브 광고 SDK가 아직 준비 안 됐으면 아무것도 하지 않고 `{ rewarded:false }` 를 돌려주면 됩니다.
- 배너를 네이티브 뷰로 대체하고 싶으면 `AD_CONFIG.banner.enabled = false` 로 웹 배너를 끄세요.

### 2-2. 하단 고정 슬림 배너 (`#adBottomBanner`, 320×50)

- 화면 맨 아래(홈 인디케이터 safe-area 위)에 고정된 `320×50px` 컨테이너입니다.
- 배너가 켜져 있으면 `#panel` 과 `.toast` 에 아래 여백(62px)을 자동으로 더해
  **탭바·유물/원정 강화 버튼·모달을 절대 가리지 않습니다.** (`html.has-ad-banner` 규칙, `style.css`)
- 배너 설정은 `js/48-ads.js` 맨 위의 **`AD_CONFIG.banner` 한 곳**만 고치면 됩니다.

```js
var AD_CONFIG = {
  banner: {
    enabled: true,                 // false → 배너 완전히 숨김
    provider: 'placeholder',       // 'placeholder' | 'adsense' | 'adfit' | 'none'
    adsense: { client: '', slot: '' },   // Google AdSense
    adfit:   { unit: '' },               // Kakao AdFit
    width: 320, height: 50
  },
  rewarded: {
    enabled: true,           // 베타 무료 보상 3종 마스터 스위치 (false → 버튼 숨김 + 지급 차단)
    mockSeconds: 15,         // 베타 무료 보상 대기 시간(초)
    dungeonDailyLimit: 5,
    bonusPullDailyLimit: 3
  }
};
```

- 런타임 토글: `AD_CONFIG.rewarded.enabled = false; markPanelDirty(); updateHud();` (켜기는 `true`)

#### Google AdSense (`<ins>` 코드는 여기 한 곳만)

```js
banner: {
  enabled: true, provider: 'adsense',
  adsense: { client: 'ca-pub-1234567890123456', slot: '1234567890' },
  adfit: { unit: '' }
}
```

`48-ads.js` 가 아래 코드를 `#adBottomBanner` 안에 자동으로 넣고 스크립트도 1회 로드합니다.

```html
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456" crossorigin="anonymous"></script>
<ins class="adsbygoogle" style="display:inline-block;width:320px;height:50px"
     data-ad-client="ca-pub-1234567890123456" data-ad-slot="1234567890"></ins>
<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
```

> AdSense 반응형/고정 배너는 사이트 검토·ads.txt 등 계정 설정이 선행돼야 실제 광고가 나옵니다.
> 사이트 소유 확인용 `ads.txt` 는 리포지토리 루트에 두면 됩니다.

#### Kakao AdFit

```js
banner: {
  enabled: true, provider: 'adfit',
  adsense: { client: '', slot: '' },
  adfit: { unit: 'DAN-xxxxxxxxxxxx' }
}
```

자동 주입되는 코드:

```html
<ins class="kakao_ad_area" style="display:none;width:320px;height:50px"
     data-ad-unit="DAN-xxxxxxxxxxxx" data-ad-width="320" data-ad-height="50"></ins>
<script src="//t1.daumcdn.net/kas/static/ba.min.js" async></script>
```

#### 배너 끄기 / 자리표시

- `provider: 'placeholder'` (기본값): 다크 판타지 톤의 자리표시가 320×50 자리에 그대로 보입니다.
- `enabled: false` 또는 `provider: 'none'`: 배너를 숨기고 하단 여백도 원래대로 돌립니다.
- 런타임 토글: `AD_CONFIG.banner.enabled = false; CA_ADS.renderBanner();`

---

## 3. 동작 확인 체크리스트

- [ ] 첫 화면(타이틀) → `전투 입장/이어하기` → 본 게임 진입
- [ ] 저장 후 새로고침해도 진행도 유지 (`localStorage cg:*`) · 슬롯 1·2·3 전환/삭제
- [ ] 베타 무료 보상 3종 (`AD_CONFIG.rewarded.enabled === true`, `mockSeconds === 15`):
      `⏳ 즉시 입장 (15초)` · `⏳ 2배 받기 (15초)` · `⏳ 무료 1회 (15초)` 버튼 3곳 표시
- [ ] 버튼 클릭 → `베타 무료 보상 대기 중…` 모달 · `실제 광고 연동 전까지 15초 대기 후 보상을 받을 수 있습니다.` ·
      15초 카운트다운 후 [보상 받기] 활성화 → 보상 지급 / 시작 직후 [건너뛰기] → 미지급 · 횟수 미차감
- [ ] 원정 → 전투·던전: 쿨타임 중 `⏳ 즉시 입장 (15초)` → 15초 대기 → [보상 받기] → 던전 시작
- [ ] 오프라인 보상 모달: `⏳ 2배 받기 (15초)` → 골드 2배 지급 / [건너뛰기] → 미지급
- [ ] 파티 탭: `⏳ 무료 1회 (15초)` → 15초 대기 → 고급 모집 1회 결과(보석 차감 0 · 비용 표기 `베타 무료 보상`)
- [ ] 하단 320×50 배너가 탭바·각 탭의 마지막 강화 버튼을 가리지 않음
- [ ] 콘솔 에러 0 · 404 없음

---

## 4. 참고

- 이 패키지는 게임 빌드 소스에서 웹 패키지 빌드 스크립트(`build_web.py`)로 생성됩니다.
  게임 본체가 갱신되면 스크립트를 다시 돌려 이 폴더 구조 그대로 재빌드한 뒤 `main` 에 푸시하면 됩니다.
- 광고 정책: 보상형은 반드시 사용자가 버튼을 눌렀을 때만 표시하며, 강제 전면 광고·자동 재생
  광고는 넣지 않았습니다.
