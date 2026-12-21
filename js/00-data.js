/* ===== 00-data : 등급 · 용병 · 적 · 지역 · 시너지 데이터 ===== */
/* 등급(레어도)별 기본 스탯 배율 — 등급 간 격차를 크게 벌린다 (일반 1.0 → 신화 10.0) */
var GRADE_MUL  = [1.0, 1.8, 3.2, 5.6, 10.0];
/* 레벨업 성장에도 등급 보너스를 반영 (기본 성장 1.145 + 등급별 가산) */
var GRADE_GROW = [0, 0.005, 0.010, 0.016, 0.024];
var GRADE_NAME = ['일반', '희귀', '영웅', '전설', '신화'];
var GRADE_CLS  = ['g0', 'g1', 'g2', 'g3', 'g4'];
var GRADE_COLOR= ['#9aa7bd', '#5aa9ff', '#b47cff', '#f2c14e', '#ff5b6e'];
/* 골드 모집 확률(%) */
var RATE_GOLD  = [0.60, 0.28, 0.095, 0.022, 0.003];
/* 보석 모집 확률(%) — 상위 등급이 더 잘 나온다 */
var RATE_GEM   = [0.36, 0.44, 0.14, 0.052, 0.008];
/* 🎯 고급 모집 천장 — 보석·모집권 고급 모집 100회째 1회는 전설 90% · 신화 10%로 100% 확정 지급 */
var PITY_MAX   = 100;
var RATE_PITY  = [0, 0, 0, 0.90, 0.10];

var ROLE = {
  tank:   {name:'탱커',  atkI:1.30, lbl:'전위'},
  dealer: {name:'딜러',  atkI:0.90, lbl:'중위'},
  healer: {name:'힐러',  atkI:1.40, lbl:'후위'}
};
var ROLE_ORDER = ['tank', 'dealer', 'healer'];

var TAGS = {
  fire:   {name:'화염', color:'#ff9c72'},
  guard:  {name:'철벽', color:'#8fc6ff'},
  holy:   {name:'신성', color:'#ffe08e'},
  shadow: {name:'암흑', color:'#b48cff'},
  arcane: {name:'비전', color:'#8de0ff'}
};

var HEROES = [
  {id:'t1', name:'강철기사',        role:'tank',   grade:0, tag:'guard',  atk:4.4,  hp:140, desc:'성벽처럼 앞을 막는 전위', art:'assets/hero_tank_knight.png',
   origin:'강철의 변경 왕국 발가르', summon:'소환 기록 · 윤회 112회차 — 성벽이 무너지던 밤',
   lore:'변경의 낡은 성벽을 지키던 이름 없는 기사. 성문이 뚫리고 동료들이 쓰러지던 그 밤, 하늘에 붉은 달이 떠오르더니 발밑의 흙이 통째로 투기장으로 바뀌었다. 왕국이 아직 있는지조차 알지 못한 채, 그는 여기서도 누군가의 앞을 막아선다.',
   quote:'내 방패는… 여기서도 누군가는 지켜야 한다.'},
  {id:'t2', name:'수호기사 로웬',   role:'tank',   grade:1, tag:'guard',  atk:4.9,  hp:152, desc:'방패 하나로 동료를 지킨다', art:'assets/hero_t2_rowen.png',
   origin:'성벽 도시 테르모', summon:'소환 기록 · 윤회 87회차 — 도시의 자정 종이 울린 뒤',
   lore:'성벽 도시 테르모의 호위 기사단의 마지막 생존자. 도시를 덮친 재앙 속에서 자기 이름을 부르는 동료를 지키지 못했고, 붉은 달이 그를 대신 불러들였다. 이곳의 윤회에서 만난 얼굴들은 매번 같은 이름으로 사라지지만, 그는 매번 다시 맹세한다.',
   quote:'맹세는 죽어도 남는다. 그래서 난 아직 여기 서 있다.'},
  {id:'t3', name:'철벽의 발렌',     role:'tank',   grade:2, tag:'guard',  atk:5.4,  hp:168, desc:'한 발자국도 물러서지 않는다', art:'assets/hero_t3_valen.png',
   origin:'철의 요새 카르둔', summon:'소환 기록 · 윤회 59회차 — 요새가 함락된 지 3일째',
   lore:'철의 요새 카르둔이 함락된 뒤에도 홀로 성문을 지키던 무인. 문 너머로 들어온 적이 아니라, 등 뒤에서 열린 붉은 달이 그를 삼켰다. 이미 수십 번 같은 하루를 반복했으나 그는 한 번도 자리를 뜬 적이 없다.',
   quote:'한 발짝도? 여기서 물러서던 놈들은 전부 같은 곳으로 돌아갔다.'},
  {id:'t4', name:'흑철갑 콘라드',   role:'tank',   grade:3, tag:'shadow', atk:6.1,  hp:186, desc:'어둠을 두른 갑옷으로 버틴다', art:'assets/hero_tank_dark.png',
   origin:'저주받은 흑요석 광산 크라그', summon:'소환 기록 · 윤회 44회차 — 갱도를 메운 어둠이 붉게 빛난 순간',
   lore:'저주받은 흑요석 광산 크라그를 어깨에 진 채 살아남은 갑옷 병. 갱도 깊은 곳에서 거울처럼 빛난 붉은 달이 그를 끌고 갔다. 어둠은 그에게 무서운 것이 아니라 익숙한 것이었고, 이 투기장에서 처음으로 그 어둠이 무기가 되었다.',
   quote:'어둠 속에서만 친구를 만났다. 적을 부를 때도 그래.'},
  {id:'t5', name:'성기사 오르텐',   role:'tank',   grade:4, tag:'holy',   atk:6.9,  hp:212, desc:'성광이 깃든 방패를 든다', art:'assets/hero_tank_paladin.png',
   origin:'빛의 대성당 알케시온', summon:'소환 기록 · 윤회 12회차 — 대성당의 종이 붉게 울린 밤',
   lore:'빛의 대성당 알케시온을 지키던 성광의 수호기사. 대성당의 종이 봉헌의 종소리가 아니라 경고처럼 울린 순간, 그는 성광째로 붉은 달 아래로 떨어졌다. 이곳에서 신은 아무리 기도해도 대답하지 않지만, 그는 자신이 지닌 빛으로 파티 전체를 감싸는 방벽을 세운다.',
   quote:'이 빛은 신의 것이 아니다. 적어도 이제는, 빼앗기지 않겠다.'},
  {id:'t6', name:'화염 방패병 쿠르트', role:'tank', grade:0, tag:'fire',   atk:4.3,  hp:138, desc:'횃불을 든 신참 방패병', art:'assets/hero_t6_kurt.png',
   origin:'용광로 도시 무르하', summon:'소환 기록 · 윤회 128회차 — 대장간의 풀무가 꺼진 날',
   lore:'용광로 도시 무르하의 대장간에서 갓 배치된 신참 방패병. 횃불을 떨어뜨릴까 봐 인상만 잔뜩 쓴 채 걷다가, 고개를 들었더니 달이 붉었고 발밑은 이미 투기장이었다. 겁이 많지만 횃불만큼은 아직 꺼뜨리지 않았다.',
   quote:'어… 여기도 불이 많네. 형들, 여기 어디요?'},
  {id:'t7', name:'수정갑 도른',     role:'tank',   grade:2, tag:'arcane', atk:5.5,  hp:170, desc:'수정 갑옷에 마력을 흘린다', art:'assets/hero_t7_dorn.png',
   origin:'수정 공예국 글리센', summon:'소환 기록 · 윤회 71회차 — 수정 거울에 붉은 눈동자가 비친 뒤',
   lore:'수정 공예국 글리센의 장인. 자신이 벼린 수정 갑옷의 표면에 붉은 달의 형상이 비치자, 그 시선이 그를 데려갔다. 수정의 마력을 다루는 솜씨는 여기서도 통하지만, 이 투기장의 수정은 어쩐지 계속 그를 관찰하고 있다.',
   quote:'반짝이면 전부 마력이 도는 게 아니야. 이건… 감시당하는 느낌인데.'},
  {id:'t8', name:'광휘의 탈린',     role:'tank',   grade:4, tag:'holy',   atk:7.1,  hp:215, desc:'빛의 갑옷으로 전선을 붙든다', art:'assets/hero_t8_talin.png',
   origin:'천공 기사단 세라핌', summon:'소환 기록 · 윤회 9회차 — 하늘을 가르던 날개가 꺾이기 직전',
   lore:'구름 위를 날며 하늘을 지키던 천공 기사단의 장교. 거대한 붉은 눈이 하늘을 덮자 일대의 날개들이 힘을 잃고 그 역시 아래로 떨어졌다. 꺾인 날개는 이곳에서 빛의 갑옷이 되었고, 그를 향한 모든 적의 손길은 빛의 날갯짝에 베여 심판받는다.',
   quote:'빛의 날개는 꺾이지 않았다. 이제 심판은 내 몫이다.'},

  {id:'d1', name:'화염궁수 에드',   role:'dealer', grade:0, tag:'fire',   atk:7.2,  hp:72,  desc:'불붙은 화살을 쏘아댄다', art:'assets/hero_dps_ranger.png',
   origin:'사냥꾼의 변경 로트마르', summon:'소환 기록 · 윤회 133회차 — 불화살을 쏘자 표적이 붉은 달로 바뀐 순간',
   lore:'사냥꾼의 변경 로트마르에서 불화살로 숲을 지키던 궁수. 어둠 속 짐승을 겨누고 활시위를 놓았는데, 화살이 꽂힌 곳은 짐승이 아니라 밤하늘의 붉은 달이었다. 그가 눈을 깜빡인 사이 활시위는 이미 투기장의 공기를 겨누고 있었다.',
   quote:'달이 있으면 쏜다. 그런데 저 달은… 눈이 마주쳐.'},
  {id:'d2', name:'암살자 벨',       role:'dealer', grade:1, tag:'shadow', atk:7.9,  hp:78,  desc:'그림자에서 급소를 노린다', art:'assets/hero_dps_assassin.png',
   origin:'자정의 암시장 도시 녹스포트', summon:'소환 기록 · 윤회 96회차 — 의뢰인의 붉은 눈동자를 마주친 순간',
   lore:'자정의 암시장 도시 녹스포트에서 소문으로만 떠도는 암살자. 마지막 의뢰를 마치고 값을 받으러 갔더니 의뢰인의 얼굴은 없고 붉은 눈동자만 어둠에 떠 있었다. 그 빛을 좇아 걷다 보니, 어느새 이곳의 그림자 속에 서 있었다.',
   quote:'의뢰는 이미 끝났어. 막을 내리려면… 너희가 내 이름을 물어야 해.'},
  {id:'d3', name:'대마법사 아카샤', role:'dealer', grade:2, tag:'arcane', atk:8.7,  hp:86,  desc:'비전 폭발을 일으킨다', art:'assets/hero_dps_mage.png',
   origin:'잊힌 비전 탑 아르카나스', summon:'소환 기록 · 윤회 38회차 — 탑의 최상층이 붕괴하던 순간',
   lore:'잊힌 비전 탑 아르카나스의 마지막 수석 마법사. 탑의 심장에 봉인된 문을 열려던 찰나, 문 너머에서 붉은 달이 그녀를 받아쳤다. 탑에서 익힌 비전 마법은 여전히 강력하지만, 이곳의 모든 문은 밖으로 나가는 길을 숨기고 있다.',
   quote:'비전은 닫힌 문을 연다. 그런데 이 문은… 밖으로 나가는 길이 없어.'},
  {id:'d4', name:'화염창 기사 리아',role:'dealer', grade:3, tag:'fire',   atk:9.6,  hp:94,  desc:'불꽃 창을 던져 꿰뚫는다', art:'assets/hero_d4_lia.png',
   origin:'성화 기사국 카엘룸', summon:'소환 기록 · 윤회 33회차 — 국경의 화재를 진압하던 밤',
   lore:'성화 기사국 카엘룸의 불꽃 창 기사. 국경을 삼키던 대화재를 진압하던 중, 물을 뿌려도 꺼지지 않는 붉은 불꽃이 하늘에서 쏟아졌다. 창으로 그 불꽃을 꿰뚫으려 한 순간 그녀는 투기장에 떨어져 있었다. 꺼진 불은 언제든 다시 지핀다.',
   quote:'꺼진 불은 다시 지펴. 저 달이 빼앗아 가기 전에는.'},
  {id:'d5', name:'암혈검사 카인',   role:'dealer', grade:4, tag:'shadow', atk:11.0, hp:104, desc:'피를 마시는 검을 휘두른다', art:'assets/hero_d5_kain.png',
   origin:'피의 검투장 루비아', summon:'소환 기록 · 윤회 4회차 — 검투장의 관중석이 붉은 눈으로 가득 찬 밤',
   lore:'피의 검투장 루비아에서 목숨을 걸고 싸워 온 검투사. 언제나 관중석 가장 높은 곳에 붉은 눈이 하나 떠 있어 그를 지켜보았는데, 마지막 경기가 끝난 밤 그 눈이 그를 경기장째로 삼켰다. 이곳에서 그는 잃은 피만큼 더 사나워지는 법을 몸으로 안다.',
   quote:'피는 값을 매긴다. 이 검은… 내가 잃은 만큼 되돌려줄 거야.'},
  {id:'d6', name:'성화 궁수 린',    role:'dealer', grade:1, tag:'holy',   atk:7.8,  hp:76,  desc:'성화를 입힌 화살을 쏜다', art:'assets/hero_d6_rin.png',
   origin:'시온의 성화 사원', summon:'소환 기록 · 윤회 104회차 — 사원의 성화가 꺼진 새벽',
   lore:'시온의 성화 사원에서 성화를 지키던 궁수. 새벽 기도 중 사원의 성화가 모두 꺼지고, 그 자리에 붉은 달이 걸렸다. 성화는 꺼졌어도 그녀의 활과 신념은 꺼지지 않았고, 화살 끝에는 여전히 작은 성화가 맺힌다.',
   quote:'성화는 꺼졌지만 활은 꺼지지 않았어.'},
  {id:'d7', name:'철벽궁 카일',     role:'dealer', grade:2, tag:'guard',  atk:8.8,  hp:87,  desc:'중갑을 뚫는 강궁을 당긴다', art:'assets/hero_d7_kyle.png',
   origin:'중갑 요새국 디르발드', summon:'소환 기록 · 윤회 62회차 — 마지막 화살을 쏘던 순간',
   lore:'중갑 요새국 디르발드의 강궁병. 성문을 뚫고 들어오는 적장을 향해 마지막 화살을 쏘려던 순간, 시위가 풀리지 않은 채 그가 투기장으로 옮겨졌다. 이곳에서 그는 중갑의 괴물들을 꿰뚫기 위해 매번 같은 시위를 다시 당긴다.',
   quote:'한 발로 성문을 뚫는다고? 여기선… 저 괴물의 적안의 서기관 기록을 뚫어야 해.'},
  {id:'d8', name:'비전창 유리',     role:'dealer', grade:3, tag:'arcane', atk:9.7,  hp:95,  desc:'비전 창을 던져 꿰뚫는다', art:'assets/hero_d8_yuri.png',
   origin:'창의 별 이슈탈', summon:'소환 기록 · 윤회 27회차 — 별의 창이 빛을 잃은 밤',
   lore:'창의 별 이슈탈의 유성 기사. 하늘에서 가장 밝은 별을 창 끝에 담는 기사단에 속했으나, 어느 밤 별이 붉게 물들며 창이 빛을 잃었다. 그녀는 떨어진 별을 쫓아 붉은 달 아래로 떨어졌고, 잃어버린 빛 대신 비전의 창을 다시 벼렸다.',
   quote:'창이 별을 가리키던 시절은 끝났다. 지금은 이 달만 가리키네.'},
  {id:'d9', name:'심연술사 녹스',   role:'dealer', grade:4, tag:'shadow', atk:11.2, hp:105, desc:'어둠으로 적의 그림자를 끊는다', art:'assets/hero_d9_nox.png',
   origin:'심연의 관측탑 녹티스', summon:'소환 기록 · 윤회 1회차 — 그가 추적하던 붉은 눈이 먼저 그를 찾아온 날',
   lore:'심연의 관측탑 녹티스에서 금서를 뒤지며 세계 뒤의 눈을 추적하던 술사. 그는 모든 차원의 기록이 한 곳으로 흘러 들어가는 것을 알아낸 참이었다. 하지만 그가 추적하던 "붉은 눈"이 먼저 그를 찾아왔고, 첫 번째 윤회의 시작점에 그를 묶어 두었다. 공허는 전부 삼키며, 그의 저주 스택은 적 위에 쌓인다.',
   quote:'공허는 전부 삼킨다. 저 의회도… 언젠가 이 구덩이에 빠질 거야.'},

  {id:'h1', name:'견습 사제 토니',  role:'healer', grade:0, tag:'holy',   atk:3.4,  hp:84,  desc:'아직 어설픈 치유 기도', art:'assets/hero_heal_priest.png',
   origin:'시골 수도원 아르밀', summon:'소환 기록 · 윤회 140회차 — 저녁 빵을 사러 나간 길',
   lore:'시골 수도원 아르밀의 견습 사제. 저녁 빵을 사러 마을 밖 빵집으로 향하던 길에, 하늘이 붉어지더니 수도원 대신 투기장이 펼쳐졌다. 치유 기도는 아직 어설퍼서 상처가 반만 아물기도 하지만, 그는 지금도 빵집이 어디 있는지 진지하게 고민한다.',
   quote:'치유 기도요? 해 볼게요… 근데 여기 빵 집은 어디 있죠?'},
  {id:'h2', name:'화염 무녀 루미나',role:'healer', grade:1, tag:'fire',   atk:3.8,  hp:92,  desc:'불꽃 온기를 나눠 준다', art:'assets/hero_h2_lumina.png',
   origin:'불씨 신전 히노와', summon:'소환 기록 · 윤회 91회차 — 봉화 의식의 불꽃이 붉게 타오른 밤',
   lore:'불씨 신전 히노와에서 제단의 불을 섬기던 무녀. 봉화 의식을 올리던 밤, 신전의 불꽃이 주홍빛으로 변하며 그녀를 붉은 달 아래로 옮겨 놓았다. 이곳의 불은 태우는 불이지만, 그녀는 그 불로 동료의 상처를 덥히고 힘을 북돋운다.',
   quote:'불꽃은 따뜻함이야. 저 달처럼 태우는 불이 아니라.'},
  {id:'h3', name:'철벽 치유사 미르',role:'healer', grade:2, tag:'guard',  atk:4.2,  hp:100, desc:'야전에서 상처를 봉합한다', art:'assets/hero_heal_druid.png',
   origin:'야전 병원 요새 그리모어', summon:'소환 기록 · 윤회 67회차 — 부상병을 옮기던 어느 밤',
   lore:'야전 병원 요새 그리모어에서 부상병의 상처를 봉합하던 야전 치유사. 들것을 옮기던 밤, 요새의 등불이 붉게 꺼지며 그가 병원째로 투기장에 떨어졌다. 그는 상처를 봉합할 수 있지만, 이곳의 반복되는 하루만큼은 봉합할 수 없다는 것을 이미 알고 있다.',
   quote:'상처는 봉합할 수 있어. 하지만 이 윤회는… 상처가 아니라 감옥이야.'},
  {id:'h4', name:'달빛 무녀 하루',  role:'healer', grade:3, tag:'arcane', atk:4.6,  hp:110, desc:'달빛으로 상처를 감싼다', art:'assets/hero_h4_haru.png',
   origin:'동양의 달빛 사원 월화궁', summon:'소환 기록 · 윤회 21회차 — 푸른 달이 붉게 물들어 뜬 밤',
   lore:'동양의 달빛 사원 월화궁에서 달빛으로 상처를 감싸던 무녀. 그녀가 섬기던 푸른 달이 그날 밤 핏빛으로 물들어 뜨더니, 제단 위에서 열린 붉은 달이 그녀를 배틀월드로 강제 소환했다. 같은 달이지만 다른 눈빛을 한 이 하늘 아래에서도, 그녀의 달빛 파동은 여전히 동료를 감싼다.',
   quote:'내 달은 푸르렀어. 이 달은… 누군가의 눈을 빌린 것처럼 붉어.'},
  {id:'h5', name:'빛의 대현자 솔렘',role:'healer', grade:4, tag:'holy',   atk:5.1,  hp:122, desc:'팀 전체를 되살리는 빛', art:'assets/hero_heal_archangel.png',
   origin:'빛의 성좌 아우렐', summon:'소환 기록 · 윤회 7회차 — 성좌의 별이 하나 꺼진 직후',
   lore:'빛의 성좌 아우렐에서 죽어 가는 이들의 빛을 되돌리던 대현자. 죽음마저 거스르는 그의 빛을 관측 의회가 눈여겨보았고, 성좌의 별 하나가 꺼지는 순간 그를 투기장의 제물로 불러들였다. 이곳에서 동료가 치명상에 몰릴 때마다, 그는 하늘에서 빛기둥을 내려 한 번의 죽음을 막아낸다.',
   quote:'죽음은 끝이 아니다. 여기서는… 끝이 없을 뿐.'},
  {id:'h6', name:'횃불 약초지기 네리',role:'healer', grade:0, tag:'fire', atk:3.3,  hp:82,  desc:'약초와 횃불로 버틴다', art:'assets/hero_h6_neri.png',
   origin:'산촌 약초밭 아카네', summon:'소환 기록 · 윤회 119회차 — 약초를 캐다 고개를 들었을 때',
   lore:'산촌 약초밭 아카네에서 약초를 캐고 횃불을 들고 다니던 소녀. 희귀한 약초를 찾아 깊은 산에 들어갔다가 고개를 들었더니, 산은 없고 붉은 달 아래 투기장이 있었다. 이곳에는 그녀가 알던 약초가 자라지 않지만, 그녀는 오늘도 약초를 찾아 헤맨다.',
   quote:'이 풀… 여기선 안 자라나 봐. 그래도 찾아볼게.'},
  {id:'h7', name:'암막 순례자 안나',role:'healer', grade:1, tag:'shadow', atk:3.7,  hp:90,  desc:'어둠 속에서도 손을 놓지 않는다', art:'assets/hero_h7_anna.png',
   origin:'회색 순례길 녹턴', summon:'소환 기록 · 윤회 78회차 — 순례길의 등불이 전부 꺼진 밤',
   lore:'회색 순례길 녹턴을 걷는 순례자. 어둠이 내려앉아도 동행자의 손을 절대 놓지 않기로 한 이였다. 순례길의 등불이 모두 꺼진 밤, 어둠 속에서 붉은 눈이 깜빡이더니 그녀가 투기장에 서 있었다. 이곳에서도 그녀는 어둠의 속삭임으로 동료의 손을 붙잡는다.',
   quote:'어두워도 손은 잡을 수 있어. 내가 놓지 않을게.'},
  {id:'h8', name:'서리 무녀 아린',  role:'healer', grade:3, tag:'arcane', atk:4.7,  hp:112, desc:'서리 수정으로 상처를 덮는다', art:'assets/hero_h8_arin.png',
   origin:'얼어붙은 북방 신전 스바르트', summon:'소환 기록 · 윤회 16회차 — 신전의 제단이 얼음에 갇힌 뒤',
   lore:'얼어붙은 북방 신전 스바르트에서 서리 수정으로 상처를 덮던 무녀. 신전이 통째로 얼음에 갇힌 뒤에도 홀로 제단을 지키고 있었으나, 제단 위의 얼음을 뚫고 붉은 달이 떠오르며 그녀를 데려갔다. 이곳에서 그녀가 부리는 서리 파동은 적을 얼리고, 동료의 상처를 덮는다.',
   quote:'서리로 덮으면 상처는 아물어. 마음은… 얼어붙을 뿐이지만.'}
];
var HERO_BY_ID = {};
HEROES.forEach(function(h){ HERO_BY_ID[h.id] = h; });

/* ⚔ v11 — 영웅별 무기·스킬 성격 전용 VFX 라우팅 전수 재정리 (2026-12-21)
   · hammer : 망치·대검·지면 강타 (t1 강철기사 · t3 철벽의 발렌) — 적 위치 vfx_hammer 지면 충격, 투사체 없음
   · claw   : 암살·혈검·심연 할퀴기 (t4 · d2 · d5 · d9) — 적 위치 vfx_claw 3줄기, 투사체 없음
   · holy   : 성광 근접 탱커 (t5 성기사 오르텐 · t8 광휘의 탈린) — 적 위치 vfx_holy_ray 빛기둥, 투사체 없음
   · arrow  : 활 영웅 (d1 에드 · d6 린 · d7 카일 · h8 아린) — 영웅→적 vfx_arrow 화살(구체 금지)
   · spear  : 창병 (d4 리아) — 적 바로 앞에서 vfx_arrow 창이 찌르듯 꽂힘, 원거리 구체 금지
   · orb    : 마법사·사제 (d3 아카샤 · d8 유리 · h1 토니 · h2 루미나 · h3 미르 · h4 하루 · h5 솔렘 · h6 네리 · h7 안나)
              — 영웅→적 속성 마력 구체/오브(proj) + 착탄 시 속성 폭발(fxcElemEffect)
   · 값 없음: 일반 검·도끼 근접 (t2 · t6 · t7) — 적 위치 vfx_slash 교차 참격 */
var HERO_VFX = {
  t1:'hammer', t3:'hammer', t4:'claw', t5:'holy', t8:'holy',
  d1:'arrow', d2:'claw', d3:'orb', d4:'spear', d5:'claw', d6:'arrow', d7:'arrow', d8:'orb', d9:'claw',
  h1:'orb', h2:'orb', h3:'orb', h4:'orb', h5:'orb', h6:'orb', h7:'orb', h8:'arrow'
};
/* v11 이전(v9) 라우팅 기록 (롤백 참고용): arrow=[d1,d4,d6,d7,d8,h8] · holy=[t5,t8,h1,h5] · claw=[t4,d2,d5,d9,h7] · hammer=[t1,t3] */

/* 스테이지 구간별 몬스터 — 10스테이지 챕터 6개, 배경·보스와 1:1 테마 세트 */
var MOBS = [
  {id:'gob',    name:'고블린 정찰병',  art:'assets/mob_goblin.png'},     /* 1챕터 · 숲 폐허 */
  {id:'skel',   name:'해골 병사',      art:'assets/mob_skeleton.png'},   /* 2챕터 · 고딕 성채 */
  {id:'frost',  name:'서리 야수',      art:'assets/mob_frost.png'},      /* 3챕터 · 설산 유적 */
  {id:'mummy',  name:'사막 미라 전사', art:'assets/mob_mummy.png'},      /* 4챕터 · 사막 사원 */
  {id:'golem',  name:'용암 골렘',      art:'assets/mob_golem.png'},      /* 5챕터 · 용암 마왕성 */
  {id:'void',   name:'공허 마귀',      art:'assets/mob_void.png'},       /* 6챕터 · 심연 제단 */
  {id:'orcE',   name:'오크 전투대장',  art:'assets/mob_orc_elite.png'},     /* 1·2챕터 정예 · 1챕터 중간보스 */
  {id:'iceS',   name:'빙결 정령',      art:'assets/mob_ice_spirit.png'},    /* 3챕터 정예 · 설산 포식자 */
  {id:'scorp',  name:'사막 전갈 괴수', art:'assets/mob_sand_scorpion.png'}, /* 4챕터 정예 */
  {id:'vEye',   name:'공허 감시자',    art:'assets/mob_void_eye.png'},      /* 6챕터 정예 */
  {id:'wolf',   name:'이끼 늑대 마수', art:'assets/mob_forest_wolf.png'},   /* 1챕터 · 숲 폐허 신규 일반 몹 */
  {id:'gargoyle', name:'저주받은 석상 가고일', art:'assets/mob_gargoyle.png'}, /* 2챕터 · 안개 성채 신규 일반 몹 */
  {id:'yeti',   name:'서리 빙결 예티', art:'assets/mob_snow_stalker.png'},  /* 3챕터 · 서리 설산 신규 일반 몹 */
  {id:'scarab', name:'황금 스카라베 병사', art:'assets/mob_scarab_guard.png'}, /* 4챕터 · 황혼의 사원 신규 일반 몹 */
  {id:'imp',    name:'용암 화염 임프',  art:'assets/mob_lava_imp.png'},      /* 5챕터 · 용암 마왕성 신규 일반 몹 */
  {id:'cultist', name:'심연의 광신도',  art:'assets/mob_abyss_cultist.png'},  /* 6챕터 · 심연의 제단 신규 일반 몹 */
  /* --- 2차 신규 몹 14종 (챕터별 테마 100% 일치용, 인덱스 16~29) --- */
  {id:'gobArch',  name:'숲 고블린 궁수',          art:'assets/mob_goblin_archer.png'},     /* 16 · 1챕터 */
  {id:'orcBers',  name:'흉포한 숲 오크 광전사',    art:'assets/mob_orc_berserker.png'},     /* 17 · 1챕터 정예 */
  {id:'chHound',  name:'안개 성채의 저주받은 사냥개', art:'assets/mob_castle_hound.png'},  /* 18 · 2챕터 */
  {id:'phArmor',  name:'유령 갑옷 병사',          art:'assets/mob_phantom_armor.png'},     /* 19 · 2챕터 */
  {id:'garWard',  name:'성채의 강철 가고일 파수꾼', art:'assets/mob_gargoyle_warden.png'},  /* 20 · 2챕터 정예 */
  {id:'frostImp', name:'서리 눈보라 정령',        art:'assets/mob_frost_imp.png'},         /* 21 · 3챕터 */
  {id:'frKnight', name:'얼어붙은 설산 수호기사',    art:'assets/mob_frost_knight.png'},      /* 22 · 3챕터 중간보스 */
  {id:'sdWraith', name:'황혼의 모래 망령',        art:'assets/mob_sand_wraith.png'},       /* 23 · 4챕터 */
  {id:'anPriest', name:'타락한 아누비스 대신관',   art:'assets/mob_anubis_priest.png'},     /* 24 · 4챕터 중간보스 */
  {id:'magma',    name:'불타는 용암 마그마괴',     art:'assets/mob_lava_slime.png'},        /* 25 · 5챕터 */
  {id:'hellhd',   name:'마왕성의 화염 지옥견',     art:'assets/mob_hellhound.png'},         /* 26 · 5챕터 */
  {id:'wyvGuard', name:'용암 비룡 근위장',        art:'assets/mob_wyvern_guard.png'},      /* 27 · 5챕터 중간보스 */
  {id:'abShadow', name:'심연의 그림자 추적자',     art:'assets/mob_abyss_shadow.png'},      /* 28 · 6챕터 */
  {id:'abPriest', name:'적안의 심연 대사제',       art:'assets/mob_abyss_archpriest.png'}   /* 29 · 6챕터 중간보스 */
];
var BOSSES = [
  {id:'orcC',   name:'오크 족장',           art:'assets/boss_orc.png'},
  {id:'skelL',  name:'해골 군주',           art:'assets/boss_lich.png'},
  {id:'frostK', name:'혹한의 서리 거인',    art:'assets/boss_frostgiant.png'},
  {id:'anubis', name:'황금 아누비스 수호자', art:'assets/boss_anubis.png'},
  {id:'dragon', name:'화염 드래곤',         art:'assets/boss_dragon.png'},
  {id:'demon',  name:'심연의 마왕',         art:'assets/boss_demonlord.png'}
];
var REGIONS = ['속삭이는 숲 폐허', '안개 성채', '서리 설산', '황혼의 사원', '용암 마왕성', '심연의 제단'];

/* ---- 세계관 : 붉은 달에 갇힌 차원 투기장(배틀월드) × 비밀 흑막 「붉은 눈의 관측 의회」 ---- */
var WORLDVIEW = {
  title: '붉은 달에 갇힌 차원 투기장',
  sub: '배틀월드 · 붉은 눈의 관측 의회',
  prologue: [
    '붉은 달이 뜨는 밤, 여러 차원의 문이 한꺼번에 열린다. 멸망한 기계 왕국에서, 얼어붙은 북방 신전에서, 피의 검투장과 달빛 사원에서 — 각자의 세계를 살아가던 용사들이 하늘에 걸린 거대한 붉은 눈동자에게 붙잡혀 이곳 \'배틀월드\'로 강제 소환된다.',
    '이곳은 끝나지 않는 투기장이다. 속삭이는 숲 폐허에서 시작해 성채와 설산을 지나 심연의 제단에 이르러도, 끝의 문을 넘으면 모든 기억이 봉인된 채 다시 첫 걸음으로 되돌아간다. 소환된 영혼들은 그것을 \'원정 윤회\'라 부르며, 되감기는 모래시계 속에서 끝없는 순환을 견딘다.',
    '소환된 영혼들은 싸우고, 쓰러지고, 다시 깨어난다. 하루가 되감길 때마다 그들의 투지는 조금씩 깎여 나가고, 깎여 나간 그 무언가는 붉은 달 뒤의 누군가에게로 흘러 들어간다. 꿈은 없고, 탈출구도 없으며, 끝은 처음으로 돌아갈 뿐이다.'
  ],
  council: {
    name: '붉은 눈의 관측 의회',
    tagline: '모든 투기장과 윤회의 고리를 뒤에서 통제·관측하며 소환된 영혼의 혼을 수확하는 거대한 비밀 결사',
    intro: '붉은 달은 하늘이 아니라 거대한 눈알이다. 그 눈동자가 열리고 닫히는 주기마다 되감기는 모래시계가 한 번씩 뒤집히고, 의회는 적안의 서기관들이 적어 올린 기록 너머에서 그 수확을 헤아린다. 차원을 멸망시킨 것도, 마왕을 세운 것도 모두 이 의회의 피의 맹약 위에 있었다.',
    secrets: [
      {title: '관측', text: '의회는 13개의 붉은 눈으로 모든 차원의 투기장을 동시에 지켜본다. 소환된 영혼의 분노·절망·투지가 윤회의 고리를 돌며 정제되어 붉은 달의 혼으로 수확된다.'},
      {title: '원정 윤회', text: '이곳에서 \'원정 윤회\'라 불리는 순환조차 의회가 정한 피의 의식이다. 되감기는 모래시계가 뒤집히는 순간, 의회는 그 윤회의 수확을 거두고 다음 윤회의 모래알을 미리 세어 둔다.'},
      {title: '관리자', text: '심연의 마왕은 의회가 세워 둔 꼭두각시 관리자에 불과하다. 마왕이 쓰러지는 것조차 피의 맹약 안에 적혀 있으며, 쓰러진 뒤에는 다음 윤회를 이끌 관리자가 다시 세워진다.'},
      {title: '불온한 기록', text: '첫 번째 윤회에서 심연의 관측탑의 술사 한 명이 붉은 눈을 추적해 들어왔다. 의회는 그를 표적 1호로 적어 두었고, 이후 모든 윤회에서 그가 무언가를 쌓아 올리고 있다는 적안의 서기관 기록이 남아 있다.'}
    ]
  },
  regions: [
    {name: '속삭이는 숲 폐허', sub: '제1 구역', record: '적안의 서기관 기록 1-001 · 윤회 4,120번째. 폐허의 나무들은 쓰러진 용병의 이름을 속삭인다. 고블린 정찰병은 원래 이 숲의 주민이었으나 4,000번 넘게 같은 하루를 살아내며 이름을 잊었다. 수확량 양호.'},
    {name: '안개 성채', sub: '제2 구역', record: '적안의 서기관 기록 2-014 · 윤회 3,880번째. 성채의 안개는 소환된 영혼들의 기억을 빨아들여 마력으로 정제한다. 해골 군주는 의회가 세운 첫 번째 구역 관리자이며, 그가 쓰러질 때마다 안개가 다시 그의 뼈를 맞춰 놓는다.'},
    {name: '서리 설산', sub: '제3 구역', record: '적안의 서기관 기록 3-027 · 윤회 3,410번째. 설산의 시간은 얼어붙어 있다. 빙결 정령들은 윤회에서 벗어나려던 영혼들이 얼어붙은 잔해이며, 서리 거인은 그 잔해를 지키는 파수꾼이다. 벗어난 영혼 없음.'},
    {name: '황혼의 사원', sub: '제4 구역', record: '적안의 서기관 기록 4-008 · 윤회 2,960번째. 황금 아누비스는 의회가 세운 저울지기다. 사원의 저울은 용병의 생명과 윤회의 잔향을 함께 달아 매번 수확 장부를 붉은 달 너머로 올려 보낸다.'},
    {name: '용암 마왕성', sub: '제5 구역', record: '적안의 서기관 기록 5-002 · 윤회 2,500번째. 화염 드래곤은 매 윤회마다 죽고 다시 태어나며 용병들의 검과 창에 남는 자취를 적어 둔다. 마왕성의 불길은 모래시계가 뒤집힐 때마다 더 거세지고, 의회는 이를 수확의 탄식이라 불렀다.'},
    {name: '심연의 제단', sub: '제6 구역', record: '적안의 서기관 기록 6-000 · 최종 구역. 심연의 마왕은 의회가 피의 맹약으로 세운 꼭두각시 관리자다. 관리자가 쓰러지는 순간 이번 윤회의 모든 기록이 봉인되고, 의회는 조용히 되감기는 모래시계를 다시 뒤집는다. 벗어난 영혼은 아직 없다.'}
  ],
  epilogue: '그래도 소환된 영혼들은 다시 일어선다. 윤회가 되감길수록 의회의 수확은 무거워지고, 열세 개의 붉은 눈 가운데 하나가 유난히 깜빡이기 시작했다. — 적안의 서기관 기록은 계속된다.',
  /* 최초 1회 인트로 연출 3줄 (순차 페이드인) */
  intro: [
    '붉은 달이 하늘을 삼켰다.',
    '차원을 잃고 소환된 영혼들이여, 이곳은 끝나지 않는 배틀월드.',
    '되감기는 모래시계 끝에서, 붉은 눈이 그대들을 내려다본다.'
  ],
  /* 새 챕터(10스테이지 단위) 첫 진입 시 띄우는 적안의 서기관 기록 한 줄 */
  records: [
    '적안의 서기관 기록 — 속삭이는 숲 폐허, 되감기는 모래시계가 다시 돌기 시작한다.',
    '적안의 서기관 기록 — 안개 성채, 기억을 빨아먹는 안개가 깔린다.',
    '적안의 서기관 기록 — 서리 설산, 시간이 얼어붙은 땅에 발을 들였다.',
    '적안의 서기관 기록 — 황혼의 사원, 저울이 영혼의 무게를 재기 시작한다.',
    '적안의 서기관 기록 — 용암 마왕성, 불꽃이 쓴 자취가 기록된다.',
    '적안의 서기관 기록 — 심연의 제단, 꼭두각시 마왕이 기다린다.'
  ],
  /* 새 챕터(10스테이지 단위: Stage 1·11·21·31·41·51) 첫 진입 스토리 팝업 — 6개 구역 순환 */
  chapters: [
    {name: '속삭이는 숲 폐허', sub: '제1 구역',
     lines: [
       '적안의 서기관 기록 1-001 · 윤회 4,120번째.',
       '폐허의 나무들은 쓰러진 용병의 이름을 속삭인다. 고블린 정찰병은 원래 이 숲의 주민이었으나, 4,000번 넘게 같은 하루를 살아내며 제 이름조차 잊었다.',
       '붉은 달이 다시 떠오르고 되감기는 모래시계가 첫 번째 구역을 집어삼킨다. 수확량 양호.'
     ]},
    {name: '안개 성채', sub: '제2 구역',
     lines: [
       '적안의 서기관 기록 2-014 · 윤회 3,880번째.',
       '성채의 안개는 소환된 영혼들의 기억을 빨아들여 마력으로 정제한다. 해골 군주는 의회가 세운 첫 번째 구역 관리자이며, 그가 쓰러질 때마다 안개가 다시 그의 뼈를 맞춰 놓는다.',
       '안개 너머에서 낡은 종소리가 울린다. 이곳에 발을 들인 자의 이름은 이미 기록되어 있다.'
     ]},
    {name: '서리 설산', sub: '제3 구역',
     lines: [
       '적안의 서기관 기록 3-027 · 윤회 3,410번째.',
       '설산의 시간은 얼어붙어 있다. 빙결 정령들은 윤회에서 벗어나려던 영혼들이 얼어붙은 잔해이며, 서리 거인은 그 잔해를 지키는 파수꾼이다.',
       '숨을 내쉴 때마다 하얗게 굳어 가는 기억. 벗어난 영혼 없음.'
     ]},
    {name: '황혼의 사원', sub: '제4 구역',
     lines: [
       '적안의 서기관 기록 4-008 · 윤회 2,960번째.',
       '황금 아누비스는 의회가 세운 저울지기다. 사원의 저울은 용병의 생명과 윤회의 잔향을 함께 달아 매번 수확 장부를 붉은 달 너머로 올려 보낸다.',
       '모래가 흐르는 소리와 함께 저울이 기운다. 오늘의 수확은… 형편없이 가볍다.'
     ]},
    {name: '용암 마왕성', sub: '제5 구역',
     lines: [
       '적안의 서기관 기록 5-002 · 윤회 2,500번째.',
       '화염 드래곤은 매 윤회마다 죽고 다시 태어나며 용병들의 검과 창에 남는 자취를 적어 둔다. 마왕성의 불길은 모래시계가 뒤집힐 때마다 더 거세진다.',
       '의회는 이 불길을 두고 수확의 탄식이라 불렀다. 재는 다시 불씨가 되어 그대들을 기다린다.'
     ]},
    {name: '심연의 제단', sub: '제6 구역',
     lines: [
       '적안의 서기관 기록 6-000 · 최종 구역.',
       '심연의 마왕은 의회가 피의 맹약으로 세운 꼭두각시 관리자다. 관리자가 쓰러지는 순간 이번 윤회의 모든 기록이 봉인되고, 의회는 조용히 되감기는 모래시계를 다시 뒤집는다.',
       '열세 개의 붉은 눈 가운데 하나가 유난히 깜빡인다. 벗어난 영혼은 아직 없다.'
     ]}
  ]
};

/* 10스테이지 단위 챕터 — 한 챕터 안에서 일반 몹 / 정예 몹 / 5스테이지 중간보스 / 10스테이지 챕터 대보스를 만난다.
   [이름, 아트 인덱스] — 일반·정예는 MOBS 인덱스, 중간보스·대보스는 BOSSES 인덱스.
   중간보스 항목에 세 번째 값 'mob' 을 주면 BOSSES 대신 MOBS 인덱스를 쓴다 (오크 전투대장 등). */
var CHAPTERS = [
  /* 챕터별 6종 로스터: [N-1 normals[0](r=1), N-2 normals[1](r=2), N-3 normals[2](r=6), N-4 elites[1](r=4) 정예, N-5 mid(r=5), N-6 boss(r=10)]
     elites[r=3,4,7,8,9] 은 모두 그 챕터의 몹 아트로만 채운다 (다른 챕터 아트 금지). */
  { region:'속삭이는 숲 폐허',
    normals:[['고블린 정찰병',0], ['숲 고블린 궁수',16], ['이끼 늑대 마수',10]],
    elites:[['우두머리 고블린 정찰병',0], ['흉포한 숲 오크 광전사',17], ['덫을 놓는 숲 고블린 궁수',16], ['흉포한 이끼 늑대 마수',10], ['오크 광전사',17]],
    mid:['오크 전투대장',6,'mob'], boss:['오크 족장',0] },
  { region:'안개 성채',
    normals:[['안개 성채의 저주받은 사냥개',18], ['유령 갑옷 병사',19], ['저주받은 석상 가고일',11]],
    elites:[['굶주린 성채 사냥개',18], ['성채의 강철 가고일 파수꾼',20], ['성채의 가고일 파수꾼',11], ['망령 깃든 유령 갑옷 기사',19], ['사슬 군주 성채 사냥개',18]],
    mid:['해골 기사단장',1,'mob'], boss:['해골 군주',1] },
  { region:'서리 설산',
    normals:[['서리 빙결 예티',12], ['서리 눈보라 정령',21], ['서리 야수',2]],
    elites:[['설원의 예티 추적자',12], ['빙결 정령',7], ['거대 서리 야수',2], ['혹한의 눈보라 정령',21], ['빙결의 예티 대장',12]],
    mid:['얼어붙은 설산 수호기사',22,'mob'], boss:['혹한의 서리 거인',2] },
  { region:'황혼의 사원',
    normals:[['사막 미라 전사',3], ['황혼의 모래 망령',23], ['황금 스카라베 병사',13]],
    elites:[['무덤의 미라 왕',3], ['사막 전갈 괴수',8], ['황금 스카라베 근위병',13], ['모래 폭풍 망령',23], ['봉인된 미라 전사',3]],
    mid:['타락한 아누비스 대신관',24,'mob'], boss:['황금 아누비스 수호자',3] },
  { region:'용암 마왕성',
    normals:[['불타는 용암 마그마괴',25], ['마왕성의 화염 지옥견',26], ['용암 화염 임프',14]],
    elites:[['끓어오르는 마그마괴',25], ['용암 골렘',4], ['불을 뿜는 화염 임프',14], ['마왕성의 지옥견 우두머리',26], ['폭발 직전의 용암 골렘',4]],
    mid:['용암 비룡 근위장',27,'mob'], boss:['화염 드래곤',4] },
  { region:'심연의 제단',
    normals:[['공허 마귀',5], ['심연의 그림자 추적자',28], ['심연의 광신도',15]],
    elites:[['심연의 감시자',5], ['공허 감시자',9], ['광기에 물든 심연 광신도',15], ['심연의 그림자 암살자',28], ['심연의 추적자 대장',28]],
    mid:['적안의 심연 대사제',29,'mob'], boss:['심연의 마왕',5] }
];
var ELITE_R_IDX = {3:0, 4:1, 7:2, 8:3, 9:4};
/* 스테이지 종류별 배율 — 일반 / 정예 / 중간보스 / 챕터 대보스
   ※ 챕터 대보스(boss)의 공격력 배율은 enemyStats 가 ENEMY.bossAtk 를 사용한다 (KIND.boss.atk 는 참고용 기본값). */
var KIND = {
  normal: {hp:1.0, atk:1.0,  gold:1.0, interval:1.0},
  elite:  {hp:2.2, atk:1.30, gold:2.4, interval:0.92},
  mid:    {hp:3.0, atk:1.55, gold:4.2, interval:0.95},
  boss:   {hp:5.0, atk:1.90, gold:6.5, interval:1.0}
};
/* 일반 잡몹 HP 배율(2026-12-21) — 보스·중간보스·정예의 최종 HP 는 그대로 두고
   일반 몹(kind === 'normal') HP 만 기존 대비 ×0.70 (30% 감량). 방치 사냥이 루즈하다는 피드백 반영.
   골드 보상(gold)은 변경 없음 — 더 빨리 잡는 만큼 체감 템포만 빨라진다. */
var NORMAL_HP_MUL = 0.70;
/* 던전(미니 전투) — 타겟 전용 일러스트 (보석 광맥 · 황금 미믹 보스) */
var DUNGEONS = {
  gem:  {kind:'gem',  name:'보석 광산', target:'거대 보석 광맥', art:'assets/dungeon_gem_vein.png', color:'#5ee1e8', cls:'dg-gem'},
  gold: {kind:'gold', name:'황금 유적', target:'황금 미믹 보스',  art:'assets/dungeon_gold_mimic.png', color:'#f2c14e', cls:'dg-gold'}
};
var DUNGEON_TIME = 13;            /* 던전 전투 제한 시간(초) */
var DUNGEON_HP_MUL = 1.30;        /* 제한시간 동안의 기대 딜량 대비 타겟 HP */
var DUNGEON_TIER_REWARD = 1.38;   /* 황금 유적 Tier 당 보상 배율 (누적) — 1.38 (직전 1.30 은 너무 짜다는 피드백으로 상향) */
var GEM_MINE_TIER_REWARD = 1.35;  /* 보석 광산 Tier 당 보상 배율 (누적) — 1.38 → 1.35 로 살짝만 완화 (Tier 14 약 75% 수준) */
var DUNGEON_TIER_HP = 1.20;       /* 던전 Tier 당 타겟 HP 배율 (누적) — 1.40 → 1.20 */
var DUNGEON_TIER_REBIRTH = 1;     /* Tier 2+ 해금에 필요한 환생 횟수 */

/* 파티 시너지 — 같은 태그 용병을 2명/3명 편성하면 발동 */
var SYNS = [
  {id:'fire',   name:'화염의 맹세', tag:'fire',   color:'#ff8a5c', need:[2,3],
   tiers:[{atk:0.15}, {atk:0.36}], desc:'파티 공격력 +15% / +36%'},
  {id:'guard',  name:'철벽 진형',   tag:'guard',  color:'#7fb8ff', need:[2,3],
   tiers:[{dr:0.12}, {dr:0.25}],  desc:'받는 피해 -12% / -25%'},
  {id:'holy',   name:'신성한 빛',   tag:'holy',   color:'#ffd97a', need:[2,3],
   tiers:[{heal:0.30, hp:0.08}, {heal:0.65, hp:0.18}], desc:'치유량 +30%, 체력 +8% / +65%, +18%'},
  {id:'shadow', name:'암흑 계약',   tag:'shadow', color:'#b48cff', need:[2,3],
   tiers:[{crit:0.10}, {crit:0.26}], desc:'치명타 확률 +10% / +26%'},
  {id:'arcane', name:'비전 공명',   tag:'arcane', color:'#8de0ff', need:[2,3],
   tiers:[{cd:0.10}, {cd:0.24}], desc:'궁극기 쿨타임 -10% / -24%'}
];

/* 상위 등급 시너지 — 일반·희귀는 제외, 전설·신화만.
   같은 상위 등급 3명 전원 편성 시에만 발동한다(2명 조건 없음).
   이미 높은 GRADE_MUL 위에 얹히는 보너스라 공격력 +20~25% 수준으로 조절. */
var GRADE_SYNS = [
  {id:'legend3', icon:'👑', name:'전설의 결속', kind:'grade', grade:3, need:[3], color:'#f2c14e',
   tiers:[{atk:0.25, hp:0.10}], desc:'전설 3명 전원 편성 — 파티 공격력 +25%, 체력 +10%'},
  {id:'myth3',   icon:'🌌', name:'신화의 강림', kind:'grade', grade:4, need:[3], color:'#ff5b6e',
   tiers:[{atk:0.20, cdmg:0.20}], desc:'신화 3명 전원 편성 — 파티 공격력 +20%, 치명타 피해 +20%'}
];

/* 영웅별 인연 시너지 8종 — 출신 차원·배경 스토리·역할을 바탕으로 묶은 2~3인 조합.
   · 파티는 탱커 1 · 딜러 1 · 힐러 1 이므로 인연마다 반드시 서로 다른 역할군 영웅으로만 구성한다.
   · 같은 속성(tag) 영웅끼리 묶으면 기존 속성 시너지와 겹쳐 조합 다양성이 죽으므로,
     인연마다 모든 영웅의 속성이 서로 다르게 묶는다.
   · 배율은 기존 속성 시너지·등급 시너지와 중첩되어도 난이도 곡선을 해치지 않는 보조 수준. */
var HERO_SYNS = [
  {id:'lightdark', icon:'⚔️', name:'빛과 그림자의 계약', kind:'bond', heroes:['t5','d5'], color:'#ffc2c7',
   tiers:[{atk:0.08, cdmg:0.10}], desc:'파티 공격력 +8%, 치명타 피해 +10%'},
  {id:'skyabyss', icon:'🌠', name:'천공과 심연의 눈', kind:'bond', heroes:['t8','d9'], color:'#c9a8ff',
   tiers:[{atk:0.08, crit:0.04}], desc:'파티 공격력 +8%, 치명타 확률 +4%'},
  {id:'redmoon', icon:'<img class="syn-ic-img" src="assets/gui/moon_eye_icon.webp" alt="">', name:'달에 빼앗긴 자들의 맹세', kind:'bond', heroes:['t4','d4','h4'], color:'#ff8a96',
   tiers:[{atk:0.10, cd:0.06}], desc:'파티 공격력 +10%, 궁극기 쿨타임 -6%'},
  {id:'firesnow', icon:'🔥', name:'불과 서리의 위로', kind:'bond', heroes:['d4','h8'], color:'#8de0ff',
   tiers:[{heal:0.15, cdmg:0.10}], desc:'치유량 +15%, 치명타 피해 +10%'},
  {id:'flame', icon:'🕯️', name:'꺼지지 않는 불씨', kind:'bond', heroes:['d6','h2'], color:'#ffb04a',
   tiers:[{heal:0.12, atk:0.06}], desc:'치유량 +12%, 파티 공격력 +6%'},
  {id:'vow', icon:'🤝', name:'놓지 않는 맹세', kind:'bond', heroes:['t2','h7'], color:'#a8c4ff',
   tiers:[{dr:0.04, hp:0.08}], desc:'받는 피해 -4%, 파티 체력 +8%'},
  {id:'novice', icon:'🧭', name:'길 잃은 신참들', kind:'bond', heroes:['d1','h1'], color:'#9fe0a8',
   tiers:[{atk:0.06, hp:0.06}], desc:'파티 공격력 +6%, 체력 +6%'},
  {id:'prison', icon:'🔍', name:'감옥을 꿰뚫은 자들', kind:'bond', heroes:['t7','d9','h3'], color:'#ffe08e',
   tiers:[{atk:0.08, crit:0.04}], desc:'파티 공격력 +8%, 치명타 확률 +4%'}
];

/* 단일(5) + 상위 등급(2) + 영웅 인연(8) 전체 시너지 목록 — synSum · activeSyns 계산용 */
var ALL_SYNS = SYNS.concat(GRADE_SYNS, HERO_SYNS);

/* 파티 궁극기 */
var ULTS = [
  {id:'shield', name:'방패 돌진', color:'#7fb8ff', cd:14, dmg:2.4, dmgPer:0.30, healPct:0, cost:220, costG:1.45,
   desc:'적을 들이받아 파티 공격력 240% 피해. 5초간 받는 피해 40% 감소.'},
  {id:'meteor', name:'유성 낙하', color:'#ff8a45', cd:18, dmg:5.0, dmgPer:0.32, healPct:0, cost:260, costG:1.45,
   desc:'유성을 떨어뜨려 파티 공격력 500% 피해.'},
  {id:'heal',   name:'전체 치유', color:'#6fe08e', cd:20, dmg:0, dmgPer:0, healPct:0.30, healPer:0.06, cost:200, costG:1.45,
   desc:'모든 용병 체력 30% 회복(궁극기 레벨당 +6%p), 쓰러진 용병 1명 부활.'}
];
var ULT_BY_ID = {};
ULTS.forEach(function(u){ ULT_BY_ID[u.id] = u; });

/* 유물 — 파티 전체 배율.
   · 상한 없음(maxLv:Infinity) 4종: 전투의 룬(공격력) · 생명의 성수(체력) · 피의 성배(치명타 피해) · 황금 인장(골드 획득)
     → MAX 뱃지/잠금 없이 골드가 되는 대로 무한 단련. MAX 버튼은 현재 골드로 살 수 있는 최대치 구매.
   · 상한(cap) 유지 2종: 철벽의 방패(받는 피해 감소) · 예리한 송곳니(치명타 확률)
     → Lv300 구간, per = cap/300 (0.2%/Lv), 비용 성장률 grow 1.088 — 고레벨대(200+) 억~조 단위의 대량 골드 소모처.
     → MAX(300)에서 각각 cap 60% 에 정확히 도달한다. */
var RELICS = [
  {id:'atk',  name:'전투의 룬',    stat:'파티 공격력', per:0.09, base:70,  grow:1.27,  kind:'pct',  maxLv:Infinity},
  {id:'hp',   name:'생명의 성수',  stat:'파티 체력',   per:0.08, base:85,  grow:1.26,  kind:'pct',  maxLv:Infinity},
  {id:'def',  name:'철벽의 방패',  stat:'받는 피해 감소', per:0.002, base:130, grow:1.088, kind:'dr',   cap:0.60, maxLv:300},
  {id:'crit', name:'예리한 송곳니',stat:'치명타 확률', per:0.002, base:160, grow:1.088, kind:'crit', cap:0.60, maxLv:300},
  {id:'cdmg', name:'피의 성배',    stat:'치명타 피해', per:0.08, base:160, grow:1.31,  kind:'cdmg', maxLv:Infinity},
  {id:'gold', name:'황금 인장',    stat:'골드 획득',   per:0.10, base:110, grow:1.28,  kind:'pct',  maxLv:Infinity}
];
var CRIT_TOTAL_CAP = 0.75;         /* 치명타 확률 종합 상한 (기본 5% + 유물 최대 60% + 단일 시너지 26% + 등급·인연 8% → 최종 75% 상한 유지) */
var RELIC_BY_ID = {};
RELICS.forEach(function(r){ RELIC_BY_ID[r.id] = r; });

/* 전투 밸런스 상수 — 0환생 기준 Stage 25~35 부근에서 첫 벽이 느껴지고,
   첫 환생(성물·훈장) 이후 40~60+로 다시 치고 나가는 성장 곡선 (sim_balance.py 검증).
   기존: hp 26/1.46 · atk 2.2/1.34 → 등급 배율 상향 후 몹 스탯이 너무 약해 Stage 60~80까지
   쉽게 밀리던 문제를 HP·공격력 성장률 동시 상향으로 보정.
   전멸 긴장감 패치(2026-12-20): 적 HP 성장(1.59) 대비 공격력 성장(1.39)이 너무 낮아
   탱커·힐러가 죽지 않고 보스 시간 초과만 나던 문제를 atkG 1.49 · 보스 atk 배율 2.2 · 후반 lateAtkG 1.070 으로 보정.
   적 공격력 2차 상향 패치(2026-12-20, 유저 피드백 "극초반도 레벨업 좀 하면 안 아프고, 후반에도 크게 아픈 거 모르겠다"):
   적 HP(hp·hpG·lateHpG)와 영웅 스탯/공격력은 그대로 두고 공격력만 atk 2.9→4.2 · atkG 1.49→1.515 ·
   bossAtk 2.2→2.4 · lateAtkG 1.070→1.080 으로 한 단계 더 상향 (Stage 100 기준 기존 대비 약 15.7배).
   → 스펙 업 없이 무리하게 올라가면 일반·정예·중간보스·보스전에서 탱커가 쓰러지고 전멸도 난다.
   → 0환생 첫 벽 Stage 34, Stage 60 은 환생 7회 전후로 돌파 가능 (sim_balance.py · sim_wipe.py 검증).
   적 공격력 시작값 완화(2026-12-20, 유저 제보 "처음 시작하는 캐릭터가 스테이지 20을 못깨네"):
   atk 4.2→3.1 — 시작 보석 0개(출석 보상 전 기본 3인) 새 회차가 Stage 20 보스를 넘기도록 시작값만 낮추고
   atkG 1.515 · lateAtkG 1.080 · bossAtk 2.4 는 그대로 둬 Stage 30~35 첫 벽과 Stage 60+ 긴장감은 유지.
   후반 난이도 미세조정(2026-12-21, 유저 피드백 "초반 난이도가 확실히 어려운 편이네 / 뒤로가면 너무 쉽고"):
   atk 3.1 · atkG 1.515 는 그대로 두고 Stage 30 이후 추가 성장 계수 lateAtkG 만 1.080→1.095 로 살짝 상향
   → 뒤로 갈수록 너무 쉬워지지 않게 Stage 40~100+ 전멸/긴장감 유지 (sim_balance.py · sim_wipe.py 검증).
   초반 체감 난이도 완화(2026-12-21, 유저 피드백 "처음부터 키우는중인데 난이도가 별로 차이가 안나는듯한 느낌이 살짝듬"):
   atk 3.1→2.4 — Stage 1~25 초반 구간이 확실히 스무스하게 밀리도록 시작값만 낮추고
   atkG 1.515 · lateAtkG 1.095 · bossAtk 2.4 는 그대로 둬 Stage 30~35 첫 벽과 Stage 30+ 후반 긴장감은 유지 (sim_balance.py OK · sim_wipe.py 검증).
   ⚖️ v10 초반~3윤회 밸런스 대개편(2026-12-21, 유저 피드백 "적 데미지가 초반에 너무 쎄게 들어옴 / 윤회를 3회했는데도 20스테이지에서 전멸"):
   적 HP(hp 44 · hpG 1.59 · lateHpG 1.100)와 영웅 스탯/공격력, atk 2.4 · bossAtk 2.4 · lateFrom 30 은 그대로 두고
   공격력 "성장률"만 atkG 1.515→1.36 (초반 완만) · lateAtkG 1.095→1.32 (Stage 30 이후 가속) 로 이중 곡선 재설계.
   → 적 공격력 배율(기존 대비): Stage 10 ×0.38 · 20 ×0.13(15,426→1,985) · 30 ×0.044 · 40 ×0.096 · 50 ×0.21 · 60 ×0.47 · 70 ×1.03 · 80 ×2.26.
   → 0~3윤회 Stage 1~25 전멸 0 (레벨업만 꾸준히 눌러도 스무스) · 0환생 첫 벽은 Stage 34 그대로 (DPS 시간초과 벽).
   → 3윤회 유저는 Stage 20 전멸 0% · Stage 50+ 까지 거침없이 진행, Stage 30~60+ 구간은 스펙이 모자랄 때만
     보스 40초 광폭화(×2.5)와 함께 시간초과/전멸의 긴장감이 살아남 (sim_balance.py OK · sim_wipe.py 검증).
   ⚔ 일반 잡몹 HP -30% · 적 공격력 성장률 미세 상향(2026-12-21, 유저 피드백 "방치게임은 터치를 안 하니 너무 루즈해서 몹 피통도 너무 많고 / 이젠 또 너무 안죽긴함"):
   일반 몹(kind==='normal') HP 만 NORMAL_HP_MUL ×0.70 (정예·중간보스·대보스 HP 는 100% 동일),
   골드 보상은 그대로 두고 공격력 성장률만 atkG 1.36→1.41 (0~3윤회 Stage 1~15 억까 전멸 없이 중반 긴장감 유지, sim_balance.py · sim_wipe.py 검증).
   🪙 일반 스테이지 기본 골드 수급 상향(2026-12-21, 유저 피드백 "애초에 스테이지에서 나오는 골드가 너무 작은거 아냐 초반에?"):
   ENEMY.gold 16→28(+75%) · goldG 1.30→1.33 — Stage 20 기준 기존 대비 약 2.7배 · Stage 30 약 3.4배.
   Stage 30+ 는 lateGoldG 0.94 감쇠(기준 곡선 16·1.30 아래로는 안 내려감) → Stage 40 약 2.3배 · Stage 50 약 1.6배 · Stage 60 약 1.05배 · Stage 65+ 기존과 동일.
   황금 유적(dungeonGold)·윤회 시작 골드(fastStartGold)·오프라인 보상(goldPerSecAt)도 enemyStats().gold 를 쓰므로 함께 보강된다. */
var ENEMY = {
  hp:44, hpG:1.59, bossHp:5.0,
  atk:2.4, atkG:1.41, bossAtk:2.4,
  gold:28, goldG:1.33, bossGold:6.5,
  /* 골드 후반 감쇠 — gold(28)·goldG(1.33) 상향분이 Stage 60+ 초후반에 복리로 폭주하지 않도록
     Stage lateGoldFrom(30)+ 부터 매 스테이지 lateGoldG(0.94) 를 곱해 끌어내린다.
     단, 상향 전 기준 곡선(goldFloor 16 · goldFloorG 1.30) 아래로는 내려가지 않는다
     (Stage 65 부근부터는 기존 골드와 동일 — 초후반 경제·밸런스 불변, sim_balance.py 검증). */
  lateGoldFrom: 30, lateGoldG: 0.94, goldFloor: 16, goldFloorG: 1.30,
  interval:1.6, bossInterval:1.45,
  bossTime:60, midTime:45,
  /* Stage 30 이후 후반 성장 가속 — 골드 수급 상향(×2.8) · 원소 연계/등급 연타 · 고유 스킬 진화 딜 증가를 상쇄하는 추가 성장 계수.
     Stage 40 ×2.6 / Stage 50 ×6.7 / Stage 60 ×17.4 HP (ATK ×1.32^10/20/30 = ×16.1 / ×259 / ×4,175) —
     Stage 60 심연의 마왕 = 환생 6~8회 전후 + 성물·특성·성급·유물을 꾸준히 키워야 도달하는 1부 최종 관문 (sim_balance.py 검증). */
  lateFrom: 30, lateHpG: 1.100, lateAtkG: 1.32,
  /* v11 — Stage 90+(제2 순환 후반) 초후반 완만 곡선: ultraFrom 이후 lateHpG·lateAtkG 에 곱해지는 3차 성장 계수.
     적용 성장률 — Stage 90+: HP ×1.59×1.10×0.75=×1.3125 · ATK ×1.36×1.32×0.76=×1.3645 / 스테이지
     (기존 ×1.749 · ×1.795 → 영웅 레벨·유물 장기 성장률 ~×1.34 보다 공격력만 약간 높게 두어 지속적인 스펙 싸움).
     Stage 1~90 은 v10 곡선 그대로: 0환생 첫 벽 34 · Stage 60 관문 · 13윤회 풀초월 등반 경로 불변. */
  ultraFrom: 90, ultraHpG: 0.75, ultraAtkG: 0.76
};
var STAT_G = 1.145;         /* 레벨당 스탯 (등급 가산은 GRADE_GROW) */
var STAR_ATK = 0.28, STAR_HP = 0.34;             /* ★1~★5 일반 별 승급 배율 */
var STAR_TRANS_ATK = 0.32, STAR_TRANS_HP = 0.38; /* ★6~★10 붉은 별 초월 배율 */
var STAR_MAX = 10;
var LV_COST_BASE = 18, LV_COST_G = 1.16, LV_MAX = 999;
/* star -> star+1 에 필요한 중복 수 (★5→★6부터는 붉은 별 초월 각성) */
var STAR_NEED = [0, 1, 2, 3, 5, 3, 5, 8, 12, 20];
var SOUL_PER_DUP = 10;             /* ★10(최대) 중복 → 그 영웅 등급의 영혼 파편 +10 */
var SOUL_TO_DUP = 10;              /* 같은 등급 영혼 파편 10개 → 그 등급 용병 중복 +1 */
var SOUL_GRADES = 5;               /* 등급별 영혼 파편 칸: 0=일반 1=희귀 2=영웅 3=전설 4=신화 */
var TAP_MUL = 2.1;                 /* 지휘 강타 배율 */
var REBIRTH_MIN = 30;              /* 윤회 최소 스테이지 */
var DUNGEON_CD = 10 * 60 * 1000;      /* 황금 유적 쿨타임 10분 */
var GEM_MINE_CD = 10 * 60 * 1000;     /* 보석 광산 쿨타임 10분 */
var DUNGEON_REWARD_SCALE = 0.35;      /* 30분 기준 100% → 10분 쿨타임: 1회 보상은 기존 30분 보상의 35% (시간당 ≈ 기존의 105%) */
var DUNGEON_REWARD_PCT = 35;          /* 정수 퍼센트 계산용 (부동소수점 오차 방지) */
var FREE_PULL_CD = 5 * 60 * 1000;  /* 무료 모집 쿨타임 5분 */
var OFFLINE_CAP = 12 * 3600 * 1000;/* 오프라인 최대 12시간 */
var SAVE_PREFIX = 'cg:';

/* ===== v1.5 운영 — 공지 · 업데이트 노트 / 건의 · 버그 제보 / 개인정보처리방침 =====
   · PATCH_NOTE_VER 이 바뀌면 ⚙️ 설정 버튼과 📜 공지 · 업데이트 노트 버튼에 NEW 룬 젬(◆)이 다시 켜진다.
   · 한 번 열어보면 localStorage 'cg:newsSeen' 에 이 버전이 기록되어 NEW 표시가 사라진다(슬롯 공용). */
var PATCH_NOTE_VER = 'v1.5';
var PATCH_NOTE_SEEN_KEY = 'cg:newsSeen';
var BUG_REPORT_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSc7d5fZm0f9OLauH125fcuOD3-6GCq1CsxzMWdq-7FyGn3HVw/viewform';
var PRIVACY_UPDATED = '2026-12-21';
var SAVE_BACKUP_TIP = '브라우저 방문 기록/캐시를 지우면 로컬 저장 데이터가 사라질 수 있으니 주기적으로 세이브 코드를 백업해 주세요.';
var HOME_SCREEN_TIP = '📱 아이폰 사파리: 공유 → 홈 화면에 추가 / 안드로이드 크롬: 메뉴 → 홈 화면에 추가로 앱처럼 실행 가능';

/* 📢 공지사항 — 📜 공지 · 업데이트 노트 모달 상단 */
var NEWS_NOTICES = [
  {icon:'🛡️', title:'크림슨 아레나: 무한 윤회에 오신 것을 환영합니다',
   lines:[
     '붉은 달 아래, 끝없는 윤회의 투기장입니다. 탱커·딜러·힐러 3인 파티가 자동으로 싸우고, 화면을 탭하면 지휘 강타로 추가 피해를 줍니다.',
     '처음이시라면 ⚙️ 설정 → ❓ 초보자 도움말에서 전투·모집·시너지·던전·윤회의 기본을 확인해 보세요.'
   ]},
  {icon:'💾', title:'세이브 백업 · 홈 화면 추가 안내',
   lines:[SAVE_BACKUP_TIP, HOME_SCREEN_TIP]},
  {icon:'💬', title:'건의 · 버그 제보',
   lines:[
     '겪으신 버그나 바라는 점은 ⚙️ 설정 → 💬 건의 · 버그 제보로 보내 주세요. 로그인 없이 누구나 응답할 수 있습니다.'
   ]}
];

/* 🛠️ 최근 패치노트 — 최신 순. 새 버전이 나오면 맨 위에 추가하고 PATCH_NOTE_VER 을 올린다. */
var PATCH_NOTES = [
  {ver:'v1.5', date:'2026-12-21', title:'운영 기능 추가 · 초반 성장 완급 조정', items:[
     '📜 공지 · 업데이트 노트 / 💬 건의 · 버그 제보 / 📄 개인정보처리방침 추가',
     '💾 세이브 코드 백업 · 홈 화면에 추가 안내 보강',
     '초반·중반 스테이지 기본 골드 상향 (Stage 20 약 ×2.7 · Stage 30 약 ×3.4, Stage 65 이후는 기존과 동일)',
     '일반 잡몹 HP 30% 감량 (정예·보스 HP 유지)',
     '윤회 시작 골드·성장 곡선 보정 — 1회 윤회 후 Stage 20 구간 정체 완화'
  ]},
  {ver:'v1.4', date:'2026-12-20', title:'다크 판타지 GUI · 전투 VFX · 효과음 개편', items:[
     '타이틀 키아트 v2 · 붉은 달의 눈 메달 · 다크 판타지 GUI 리뉴얼',
     '무기별 VFX와 타격 효과음 개편 (검·활·망치·마법·신성·발톱 궤적 + CC0 효과음 23종)',
     '8종 VFX 텍스처 캔버스 이펙트 엔진 · 레벨업 적응형 +N 버튼',
     'PIP 딜미터기 — 평균 DPS와 실시간 DPS 분리 표시'
  ]},
  {ver:'v1.3', date:'2026-12-20', title:'던전 10분 개편', items:[
     '보석 광산 · 황금 유적 쿨타임을 10분으로 단축, 1회 보상은 30분 기준의 35% (시간당 보상 향상)',
     'Tier 당 보상 배율 1.38 · 타겟 HP 배율 1.20',
     '13초 미니 전투 — 제한시간 안에 처치하면 전액 보상과 함께 다음 Tier 해금'
  ]},
  {ver:'v1.2', date:'2026-12-20', title:'보스 광폭화 · 적 공격력 밸런스', items:[
     '모든 중간보스·대보스가 전투 시작 40초 경과 시 광폭화 (공격력 ×2.5, 던전 제외)',
     '적 공격력 곡선 개편 — 시간초과보다 실제 전멸의 긴장감이 살아나도록 조정',
     '적 HP와 영웅 공격력은 유지하고 적 공격력만 조정'
  ]},
  {ver:'v1.1', date:'2026-12-20', title:'시즌2 Phase 1 — 수집 · 성장 개편', items:[
     '10연차 카드깡 연출 (순차 뒤집기 · 전체 스킵 · 자동 연속 뽑기)',
     '등급별 영혼 파편 5종 분리 · 7일 순환 출석체크 · 100회 천장 (전설 90% · 신화 10%)',
     '6챕터 몹 로스터 개편 · 3축 15종 파티 시너지 · 붉은 달의 눈 카드 뒷면'
  ]}
];

/* ---- 윤회 해금 — 윤회 횟수에 따라 영구 특전이 열린다 (장기 텀: 1 → 3 → 7 → 12 → 20 → 35 → 55 → 80 → 100회) ---- */
var REBIRTH_UNLOCKS = [
  {need:1,   id:'fast',        name:'쾌속 스타트',   desc:'윤회 시 Stage 3에서 시작 · 초기 골드 지원 · 던전 Tier 2+ 개방'},
  {need:3,   id:'talents',     name:'원정 특성',     desc:'훈장으로 영구 특성(공격력 · 체력 · 골드 · 모집 할인 · 치명타 피해)을 찍는다'},
  {need:7,   id:'transcend',   name:'초월 각성',     desc:'★6~★10 붉은 별 초월 각성 해금 · 보스·중간보스·던전 피해 +15%'},
  {need:12,  id:'talent2',     name:'특성 단련',     desc:'원정 특성 최대 레벨 +10 · 윤회 시작 스테이지 +5 (Stage 8)'},
  {need:20,  id:'sanctumbless',name:'성물 소환 축복', desc:'윤회 시 귀속 성물의 영웅·전설 등급 확률 대폭 UP (희귀/영웅/전설 62·30·8% → 24·52·24%)'},
  {need:35,  id:'bosshunter',  name:'보스 사냥꾼',   desc:'보스·중간보스·던전 타겟 피해 +35% (초월 각성 +15%와 합산 +50%)'},
  {need:55,  id:'grandbless',  name:'대원정의 축복', desc:'오프라인·방치 보상 ×2 · 윤회 훈장 획득 +30%'},
  {need:80,  id:'immortal',    name:'불멸의 용병왕', desc:'전체 스탯 영구 +50% (공격력·체력·골드 획득 ×1.5 · 치명타 피해 +50%)'},
  {need:100, id:'eternal',     name:'영원의 용병단', desc:'불멸의 가호 한층 더 — 전체 스탯 +50% 추가 (공격력·체력·골드 획득 ×2 · 치명타 피해 +100%) · 오프라인 방치 최대 24시간'}
];
/* 귀속 성물 소환 — 윤회할 때마다 희귀/영웅/전설 등급 풀에서 1종을 뽑는다.
   신규면 해금·장착, 이미 보유 중이면 Lv+1 로 영구 강화된다. 옛 저장은 rebirths 로 소급 지급. */
var SANCTUM_RARITIES = {
  rare:   {name:'희귀', color:'#5aa9ff', weight:62, blessWeight:24},
  hero:   {name:'영웅', color:'#b47cff', weight:30, blessWeight:52},
  legend: {name:'전설', color:'#f2c14e', weight:8,  blessWeight:24}
};
var SANCTUM_POOL = [
  {id:'bloodseal', name:'혈맹의 인장',   rarity:'rare',   desc:'전체 공격력 +15% (Lv당 +3%)', atk:0.15, atkStep:0.03},
  {id:'aegis',     name:'수호의 인장',   rarity:'rare',   desc:'전체 체력 +18% (Lv당 +4%)', hp:0.18, hpStep:0.04},
  {id:'compass',   name:'황금 나침반',   rarity:'rare',   desc:'골드 획득 +15% (Lv당 +3%)', gold:0.15, goldStep:0.03},
  {id:'scholar',   name:'학자의 수정',   rarity:'rare',   desc:'치명타 피해 +15% (Lv당 +4%)', cdmg:0.15, cdmgStep:0.04},
  {id:'chalice',   name:'불멸의 성배',   rarity:'hero',   desc:'전체 체력 +25% (Lv당 +5%) · 보석 획득 +8% (Lv당 +2%)', hp:0.25, hpStep:0.05, gem:0.08, gemStep:0.02},
  {id:'orb',       name:'비전의 구슬',   rarity:'hero',   desc:'전체 공격력 +25% (Lv당 +5%)', atk:0.25, atkStep:0.05},
  {id:'dice',      name:'행운의 주사위', rarity:'hero',   desc:'골드 획득 +25% (Lv당 +5%)', gold:0.25, goldStep:0.05},
  {id:'helm',      name:'용맹의 투구',   rarity:'hero',   desc:'치명타 확률 +8% (Lv당 +2%)', crit:0.08, critStep:0.02},
  {id:'heart',     name:'심연의 심장',   rarity:'legend', desc:'전체 공격력 +40% (Lv당 +8%) · 치명타 피해 +20% (Lv당 +4%)', atk:0.40, atkStep:0.08, cdmg:0.20, cdmgStep:0.04},
  {id:'crown',     name:'용병왕의 왕관', rarity:'legend', desc:'전 스탯 +20% (Lv당 +4%): 공격력·체력·골드·치명타 피해', atk:0.20, atkStep:0.04, hp:0.20, hpStep:0.04, gold:0.20, goldStep:0.04, cdmg:0.20, cdmgStep:0.04}
];
var SANCTUM_BY_ID = {};
SANCTUM_POOL.forEach(function(s){ SANCTUM_BY_ID[s.id] = s; });
/* 옛 저장 소급 지급 순서 — 희귀 → 영웅 → 전설을 고루 섞는다 */
var SANCTUM_RETRO_ORDER = [0, 4, 8, 1, 5, 9, 2, 6, 3, 7];
/* 원정 특성 — 훈장으로 영구 강화 (환생 3회 해금) */
var TALENTS = [
  {id:'atk',  name:'훈장의 검',  stat:'파티 공격력',   per:0.05, base:1, grow:1.60, maxLv:20},
  {id:'hp',   name:'강철의 의지',stat:'파티 체력',     per:0.06, base:1, grow:1.60, maxLv:20},
  {id:'gold', name:'황금의 길',  stat:'골드 획득',     per:0.08, base:1, grow:1.60, maxLv:20},
  {id:'pull', name:'모집의 인연',stat:'모집 비용 감소',per:0.03, base:2, grow:1.70, maxLv:15, cap:0.45},
  {id:'crit', name:'냉철한 눈',  stat:'치명타 피해',   per:0.06, base:2, grow:1.70, maxLv:15}
];
var TALENT_BY_ID = {};
TALENTS.forEach(function(t){ TALENT_BY_ID[t.id] = t; });
