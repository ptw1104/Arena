/* ===== 00-data : 등급 · 용병 · 적 · 지역 · 시너지 데이터 ===== */
/* 등급(레어도)별 기본 스탯 배율 — 등급 간 격차를 크게 벌린다 (일반 1.0 → 신화 10.0) */
var GRADE_MUL  = [1.0, 1.8, 3.2, 5.6, 10.0];
/* 레벨업 성장에도 등급 보너스를 반영 (기본 성장 1.145 + 등급별 가산) */
var GRADE_GROW = [0, 0.005, 0.010, 0.016, 0.024];
var GRADE_NAME = ['일반', '희귀', '영웅', '전설', '신화'];
var GRADE_CLS  = ['g0', 'g1', 'g2', 'g3', 'g4'];
var GRADE_COLOR= ['#9aa7bd', '#5aa9ff', '#b47cff', '#f2c14e', '#ff5b6e'];
/* 골드 모집 확률(%) — 일반 68% · 희귀 24% · 영웅 7.45% · 전설 0.5% · 신화 0.05% (로또급 실낱 신화) */
var RATE_GOLD  = [0.68, 0.24, 0.0745, 0.005, 0.0005];
/* 보석 모집 확률(%) — 상위 등급이 더 잘 나온다 */
var RATE_GEM   = [0.36, 0.44, 0.14, 0.052, 0.008];
/* 🎯 고급 모집 천장 — 보석·모집권 고급 모집 100회째 1회는 전설 90% · 신화 10%로 100% 확정 지급 (일반 골드 모집은 천장 미적용) */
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
   · hammer : 망치·철퇴·지면 강타 (t3 철벽의 발렌) — 적 위치 vfx_hammer 지면 충격, 투사체 없음
   · claw   : (현재 사용 영웅 0명 — 추후 짐승·발톱 신캐 대비 폴백) 적 위치 vfx_claw 3줄기 할퀴기, 투사체 없음
   · holy   : 성광 근접 탱커 (t5 성기사 오르텐 · t8 광휘의 탈린) — 적 위치 vfx_holy_ray 빛기둥, 투사체 없음
   · arrow  : 활 영웅 (d1 에드 · d6 린 · d7 카일) — 영웅→적 vfx_arrow 화살(구체 금지)
   · spear  : 창병 (d4 리아 · d8 비전창 유리) — 적 바로 앞(또는 원거리)에서 vfx_arrow 창이 찌르듯 꽂힘, 원거리 구체 금지
   · orb    : 마법사·사제·심연술사 (d3 아카샤 · d9 심연술사 녹스 · h1 토니 · h2 루미나 · h3 미르 · h4 하루 · h5 솔렘 · h6 네리 · h7 안나 · h8 아린)
              — 영웅→적 속성 마력 구체/오브(proj) + 착탄 시 속성 폭발(fxcElemEffect)
   · 값 없음(기본 검 참격): 일반 검·대검 근접 (t1 강철기사 · t2 · t4 흑철갑 콘라드 · t6 · t7 · d2 암살자 벨 · d5 암혈검사 카인) — 적 위치 vfx_slash 교차 참격 */
var HERO_VFX = {
  t3:'hammer', t5:'holy', t8:'holy',   /* v1.0.15k — t1 강철기사·t4 콘라드: claw/hammer 제거 → 기본 검 참격(vfx_slash) · t8 탈린은 holy 유지(태완님 최종 확정) */
  d1:'arrow', d3:'orb', d4:'spear', d6:'arrow', d7:'arrow', d8:'spear', d9:'orb',   /* v1.0.15k — d9 녹스: claw → orb · d8 유리: orb → spear(비전창) · d2 벨 · d5 카인: claw 제거 → 기본 검 교차 참격(vfx_slash) */
  h1:'orb', h2:'orb', h3:'orb', h4:'orb', h5:'orb', h6:'orb', h7:'orb', h8:'orb'   /* v1.0.15k — h8 서리 무녀 아린: arrow → orb (서리 마력 구체 + 속성 폭발) */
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
  gem:  {kind:'gem',  name:'보석 광산', target:'거대 보석 광맥', art:'assets/dungeon_gem_vein.png', bg:'assets/bg_dungeon_gem.jpg',  color:'#5ee1e8', cls:'dg-gem'},
  gold: {kind:'gold', name:'황금 유적', target:'황금 미믹 보스',  art:'assets/dungeon_gold_mimic.png', bg:'assets/bg_dungeon_gold.jpg', color:'#f2c14e', cls:'dg-gold'}
};
var DUNGEON_TIME = 13;            /* 던전 전투 제한 시간(초) */
var DUNGEON_HP_MUL = 1.30;        /* 제한시간 동안의 기대 딜량 대비 타겟 HP */
var DUNGEON_TIER_REWARD = 1.38;   /* 황금 유적 Tier 당 보상 배율 (누적) — 1.38 (건드리지 않음! 황금 유적 전용) */
var GEM_MINE_TIER_GROW = 0.72;    /* v1.0.7 보석 광산 — Tier 당 보상 증가율(선형): 배율 = 1 + 0.72 × (Tier - 1). 황금 유적(1.38 지수)과 분리 */
var DUNGEON_TIER_HP = 1.20;       /* 던전 Tier 당 타겟 HP 배율 (누적) — 황금 유적·보석 광산 공통 (v1.0.8: 보석 광산도 동일 1.20 적용) */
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
var RELIC_LATE_FROM = 300;
var RELICS = [
  {id:'atk',  name:'전투의 룬',    stat:'파티 공격력', per:0.09, base:70,  grow:1.27,  kind:'pct',  maxLv:Infinity, latePer:0.045, lateGrow:1.32},
  {id:'hp',   name:'생명의 성수',  stat:'파티 체력',   per:0.08, base:85,  grow:1.26,  kind:'pct',  maxLv:Infinity, latePer:0.04,  lateGrow:1.31},
  /* ✨ 각성(2026-12-21): def·crit 는 Lv 300 까지 기본 상한(받피감 60% · 치확 60% 캡 유지), Lv 301+ 는 각성 구간.
     각성 1레벨당 def = 파티 체력 +2% · crit = 치명타 피해 +2.5% (기본 스탯 캡은 그대로) · 비용 성장률 1.20 */
  {id:'def',  name:'철벽의 방패',  stat:'받는 피해 감소', per:0.002, base:130, grow:1.088, kind:'dr',   cap:0.60, maxLv:300, awaken:{stat:'파티 체력', per:0.02, grow:1.20, label:'파티 체력 +2%', short:'체력 +2%'}},
  {id:'crit', name:'예리한 송곳니',stat:'치명타 확률', per:0.002, base:160, grow:1.088, kind:'crit', cap:0.60, maxLv:300, awaken:{stat:'치명타 피해', per:0.025, grow:1.20, label:'치명타 피해 +2.5%', short:'치피 +2.5%'}},
  {id:'cdmg', name:'피의 성배',    stat:'치명타 피해', per:0.08, base:160, grow:1.31,  kind:'cdmg', maxLv:Infinity, latePer:0.04,  lateGrow:1.36},
  {id:'gold', name:'황금 인장',    stat:'골드 획득',   per:0.10, base:110, grow:1.28,  kind:'pct',  maxLv:Infinity, latePer:0.05,  lateGrow:1.33}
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
  gold:20, goldG:1.30, bossGold:6.5,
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
  /* ⚖️ 제2 순환 밸런스 패치(2026-12-21 밤, 유저 실기기 Stage 85·92 제보):
     기존 lateAtkG 1.32 는 atkG 1.41 과 곱해져 Stage 30~89 구간에서 매 층 1.8612배로 폭주 →
     Stage 92 일반 몹 공격력 15.7해(1.57e21)가 Lv 225 ★10 풀초월 탱커(체력 3.41해)를 한 방에 쓰러뜨렸다.
     → 공격력 3차 완만 곡선을 Stage 60(제2 순환 진입)부터 적용(ultraAtkFrom 60 · ultraAtkG 0.90):
        Stage 60 까지의 성장률(1.8612배/층)은 그대로 두고, Stage 61+ 부터 ×1.675/층으로 꺾어
        Stage 85 중간보스 0.043해 · Stage 90 대보스 0.80해 · Stage 92 일반 0.93해 수준으로 진정.
     적 HP 성장률도 lateHpG 1.100→1.085 로 살짝 꺾어(Stage 60 보스 HP ×0.658) 공격력 완화와 균형을 맞춘다.
     → sim_balance.py --minutes 900 --seed 2 OK (Stage 60 첫 돌파 환생 8회 · 431분 · 최고 Stage 68). */
  lateFrom: 30, lateHpG: 1.085, lateAtkG: 1.32,
  /* 초반 완화(2026-12-21, 유저 피드백 "초반 1~30은 시원하게 뚫려서 첫 윤회 맛을 바로 봐야 한다"):
     Stage 1~earlyHold(24) 구간의 적 HP·공격력에 earlyMul 배율을 일정하게 적용하고,
     earlyHold~earlyEnd(35) 구간에서 선형으로 1배까지 되돌려 Stage 35 이후 중·후반 곡선은 기존과 100% 동일하다. */
  earlyMul: 0.85, earlyHold: 24, earlyEnd: 35,
  /* v11 — Stage 90+(제2 순환 후반) HP 초후반 완만 곡선: ultraFrom 이후 lateHpG 에 곱해지는 3차 성장 계수(×0.75).
     공격력은 위 제2 순환 패치로 Stage 60 부터 ultraAtkFrom·ultraAtkG 곡선을 따로 적용한다. */
  /* ⚖️ 제2 순환 후반 추가 완화(2026-12-21 밤, Stage 104 용암 골렘·정예 평타에 -247해 한방 위험 제보):
     ultraAtkG 0.90(층당 ×1.675)에서도 Stage 100+ 정예가 Lv228 풀초월 탱커(체력 17.4해)를 원콤 → 0.80(층당 ×1.489)으로 추가 완화.
     Stage 1~60 밸런스(첫 벽 34 · Stage 60 관문)는 그대로이고, Stage 61+ 적 공격력만 추가로 꺾인다. */
  /* v16 1~240 밸런스: ultraHpG 0.78 (아래 90+ HP ×1.345/층) · deepAtkG 0.89 (105+ ×1.325/층) · cycleBossHpMul 30 (120·180·240…) */
  /* ⚖️ v1.0.15g 전 구간 밸런스 A안 (2026-12-23) — v1.0.15h 에서 아래 단일 곡선으로 대체됨(역사 기록).
     · ultraFrom 70 · ultraHpG 0.7738 · deepAtkFrom 105 · deepAtkG 0.8832 → 61~70(×1.725) · 70~105(×1.335) · 105+(ATK ×1.315)
       구간 쪼개기가 70~89 급벽은 없앴지만 60+ 출발선을 통째로 낮춰 고스펙이 1시간 반 만에 Stage 370 까지 폭주했다. */
  /* ⚖️ v1.0.15h 단일 균등 곡선 (2026-12-23 긴급):
     Stage 1~60(첫 벽 34 · Stage 60 1부 관문)은 100% 그대로 두고, Stage 61 부터 끝까지 "단 하나의 상수 기울기"로만 이어진다.
     구간별 땜빵 상수(ultraFrom 70 · ultraHpG · deepAtkFrom 105 · deepAtkG)는 전부 제거하고 60 한 곳으로 통합.
     · ultraFrom 60 · ultraHpG 0.8347100252 : 61+ 층당 HP = 1.59 × 1.085 × 0.8347100252 = ×1.44/층 (10층 ×38.34 · 100층 ×6.51e15)
     · ultraAtkFrom 60 · ultraAtkG 0.7575757576 : 61+ 층당 ATK = 1.41 × 1.32 × 0.7575757576 = ×1.41/층 (10층 ×31.20 · 100층 ×9.15e14)
     · cycleBossFrom 120 · cycleBossHpMul 30 만 예외 유지 (120·180·240… 60층 주기 순환 보스 관문)
     · QuickJS 실게임 시뮬(work/_v1015h_sim.py): 신규 24h 최고 Stage 153~174(240 미도달) · 고스펙(태완님 ★10·윤회 27회) 84분 최고 Stage 239(기존 559) */
  ultraFrom: 60, ultraHpG: 0.8347100252, ultraAtkFrom: 60, ultraAtkG: 0.7575757576,
  cycleBossFrom: 120, cycleBossHpMul: 30
};
/* fastStartGold 상한 — 스테이지 240 · 윤회 ×5 · 총합 1e25 */
var FAST_START_MAX_STAGE = 240, FAST_START_RB_MUL_CAP = 5, FAST_START_GOLD_CAP = 1e25;
/* ⚖️ v1.0.17 — 210층+ 윤회 시작 골드 동적 상한 (전원 합의 #344)
   · 209층 이하(및 210층)는 기존 공식·1e25 캡과 100% 동일 — cap 적용 직전 값 ceil(stageGold × 0.5 × rbMul) 기준.
   · 210층부터는 1e25 에서 시작해 층당 FAST_START_DYN_GROW 배씩 완만히 오르는 상한으로 교체(무제한 지수 해제 아님).
     cap(ms) = 1e25 × 1.05^max(0, ms - 210)  ·  JS 안전 상한 1e100
     210층 1e25 · 240층 ≈ 4.32e25 · 300층 ≈ 8.05e26 · 537층 ≈ 8.42e31
   · 시작 골드 = min(ceil(stageGold × 0.5 × rbMul), cap(ms)) — 최고층이 오르면 시작 골드도 줄지 않는다(단조 비감소). */
var FAST_START_DYN_FROM = 210, FAST_START_DYN_GROW = 1.05, FAST_START_SAFE_MAX = 1e100;
var FAST_START_STAGE_SAFE = 1000;   /* baseEnemyGold 오버플로 방지용 계산 상한 (1000층 금도 ≈ 1e115 → cap 이 먼저 걸린다) */
/* ⚡ v1.0.17 — 전생의 메아리(메아리 2× 가속): 윤회 직후 직전 최고층 80% 미만 일반층에서만 전투 2배속 */
var ECHO_SPEED_MUL = 2, ECHO_END_PCT = 0.8, ECHO_PREF_KEY = 'cg:echo2x';
var ECHO_MAX_STAGE_CAP = 99999;
/* 🏅 v1.0.17b — 통산 최고층(lifetimeMaxStage): 회차(윤회)와 무관한 최고 기록(0~99999 정규화).
   · 시작 골드(fastStartGold): max(이번 회차 기준, 통산 최고층 기준 × 50% 하한) — 실수로 낮은 층에서 윤회해도 절반은 보장.
   · 전생의 메아리(echoPrevMax): 통산 최고층의 80% 층수(floor(lifetime × 0.8))까지 2× 유지.
   · 표시·랭킹 보호·"이전 최고층보다 낮은 층에서 윤회" 경고에도 사용. */
var LIFETIME_MAX_STAGE_CAP = 99999;
var STAT_G = 1.145;         /* 레벨당 스탯 (등급 가산은 GRADE_GROW) */
var STAR_ATK = 0.28, STAR_HP = 0.34;             /* ★1~★5 일반 별 승급 배율 */
var STAR_TRANS_ATK = 0.32, STAR_TRANS_HP = 0.38; /* ★6~★10 붉은 별 초월 배율 */
var STAR_MAX = 10;
/* v1.1.0b — 영웅 레벨 상한 LV_MAX = 9999 · Lv1000+ 는 비용 성장률이 1.16 → 1.035 로 점진 완화되는 소프트캡(0.1% 단위 없음 · 골드/비용 Infinity·NaN 가드 유지)
   · 2000 초과 구간은 heroLevelScale() 이 성장률 1.002 로 완만하게 이어받아 스탯 Infinity 를 막는다(지피티 v1.1.0b 수정안).
   · 비용 안전 상한 1e250 · 지갑 골드 안전 상한 WALLET_GOLD_SAFE_MAX(윤회 시작골드 상한 FAST_START_SAFE_MAX=1e100 은 그대로 유지). */
var LV_COST_BASE = 18, LV_COST_G = 1.16, LV_MAX = 9999;
var LV_SOFT_FROM = 1000, LV_SOFT_FLOOR = 1.035, LV_SOFT_TAU = 200;
var LV_COST_SAFE_MAX = 1e250;   /* v1.1.0b — 레벨 비용 합산 안전 상한(Lv9999 총 강화비용 약 1.67e212 < 1e250) */
var WALLET_GOLD_SAFE_MAX = 1e250;   /* v1.1.0b — goldSafeAdd 최종 상한(보유 골드 지갑). 윤회 시작골드 상한(FAST_START_SAFE_MAX)과 별개 */
var LV_LEVEL_SCALE_SOFT_FROM = 2000;   /* v1.1.0b — 이 레벨까지는 heroLvGrow(등급 성장률) 그대로, 이후는 1.002/레벨 */
var LV_LEVEL_SCALE_LATE = 1.002;
/* star -> star+1 에 필요한 중복 수 (★5→★6부터는 붉은 별 초월 각성) */
var STAR_NEED = [0, 1, 2, 3, 5, 3, 5, 8, 12, 20];
var SOUL_PER_DUP = 10;             /* ★10(최대) 중복 → 그 영웅 등급의 영혼 파편 +10 */
var SOUL_TO_DUP = 10;              /* 같은 등급 영혼 파편 10개 → 그 등급 용병 중복 +1 */
var SOUL_GRADES = 5;               /* 등급별 영혼 파편 칸: 0=일반 1=희귀 2=영웅 3=전설 4=신화 */
var TAP_MUL = 2.1;                 /* 지휘 강타 배율 */
var REBIRTH_MIN = 30;              /* 윤회 최소 스테이지 */
var DUNGEON_CD = 10 * 60 * 1000;      /* 황금 유적 쿨타임 10분 */
var GEM_MINE_CD = 10 * 60 * 1000;     /* 보석 광산 쿨타임 10분 */
var DUNGEON_AUTO_TAP_CD = 0.2222;     /* v1.0.7 던전 자동 지휘 강타 간격(초) — 초당 4.5타 (13초 → 58타) */
var DUNGEON_REWARD_SCALE = 0.35;      /* 30분 기준 100% → 10분 쿨타임: 1회 보상은 기존 30분 보상의 35% (시간당 ≈ 기존의 105%) */
var DUNGEON_REWARD_PCT = 35;          /* 정수 퍼센트 계산용 (부동소수점 오차 방지) */
var FREE_PULL_CD = 5 * 60 * 1000;  /* 무료 모집 쿨타임 5분 */
var OFFLINE_CAP = 12 * 3600 * 1000;/* 오프라인 최대 12시간 */
/* v1.0.11 — 오픈베타 한시 이벤트: 오프라인 방치 보상 100% (한 줄 스위치).
   v1.0.12 — 이벤트 종료 후 복귀 기본값 0.75 → 0.80.
   OFFLINE_EVENT_ACTIVE 를 false 로 바꾸면 평소 효율(OFFLINE_EFFICIENCY_BASE 0.80)로 즉시 복귀한다. */
var OFFLINE_EVENT_ACTIVE = true;
var OFFLINE_EFFICIENCY_BASE = 0.80;
var OFFLINE_EFFICIENCY = OFFLINE_EVENT_ACTIVE ? 1.0 : OFFLINE_EFFICIENCY_BASE;   /* v1.0.9 75% → v1.0.11 이벤트 100% → v1.0.12 이벤트 종료 후 80% */
var OFFLINE_MODAL_MIN_MS = 5 * 60 * 1000; /* v1.0.9 오프라인 보상 팝업 최소 시간 5분 — 1~5분 미만은 팝업 없이 조용히 자동 지급 + 토스트 */
var SAVE_PREFIX = 'cg:';

/* ===== v1.0.5 운영 — 공지 · 업데이트 노트 / 건의 · 버그 제보 / 개인정보처리방침 =====
   · PATCH_NOTE_VER 이 바뀌면 ⚙️ 설정 버튼과 📜 공지 · 업데이트 노트 버튼에 NEW 룬 젬(◆)이 다시 켜진다.
   · 한 번 열어보면 localStorage 'cg:newsSeen' 에 이 버전이 기록되어 NEW 표시가 사라진다(슬롯 공용). */
var PATCH_NOTE_VER = 'v1.1.0c';
var PATCH_NOTE_SEEN_KEY = 'cg:newsSeen';
var EVENT_NOTE_SEEN_KEY = 'cg:eventSeen';   /* v1.0.11 — 🎉 이벤트 탭 NEW 점 읽음 기록 (패치노트와 같은 패턴 · 슬롯 공용) */
var BUG_REPORT_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSc7d5fZm0f9OLauH125fcuOD3-6GCq1CsxzMWdq-7FyGn3HVw/viewform';
var PRIVACY_UPDATED = '2026-12-24';
var SAVE_BACKUP_TIP = '브라우저 방문 기록/캐시를 지우면 로컬 저장 데이터가 사라질 수 있으니 주기적으로 세이브 코드를 백업해 주십시오.';
var HOME_SCREEN_TIP = '📱 아이폰 사파리: 공유 → 홈 화면에 추가 / 안드로이드 크롬: 메뉴 → 홈 화면에 추가로 앱처럼 실행 가능';

/* 📢 공지사항 — 📜 공지 · 업데이트 노트 모달 상단 */
var NEWS_NOTICES = [
  {icon:'💾', title:'단일 세이브 통합 안내',
   lines:[
     '클라우드 저장·오프라인 보상 안정화를 위해 단일 세이브로 통합했습니다.',
     '기존 여러 슬롯 중 가장 많이 진행한 슬롯이 자동으로 유지됩니다.'
   ]},
  {icon:'🚫', title:'현질·과금 유도 없는 순수 방치형 RPG',
   lines:[
     '유료 패키지나 과금 유도가 전혀 없는, 오직 플레이와 성장의 재미에 집중한 부담 없는 게임입니다.',
     '출퇴근길이나 쉬는 시간에 가볍게 켜 두고 즐겨 주십시오!'
   ]},
  {icon:'🛡️', title:'크림슨 아레나: 무한 윤회에 오신 것을 환영합니다',
   lines:[
     '붉은 달 아래, 끝없는 윤회의 투기장입니다. 탱커·딜러·힐러 3인 파티가 자동으로 싸우고, 화면을 탭하면 지휘 강타로 추가 피해를 줍니다.',
     '처음이시라면 ⚙️ 설정 → ❓ 초보자 도움말에서 전투·모집·시너지·던전·윤회의 기본을 확인하십시오.'
   ]},
  {icon:'🧪', title:'오픈 베타 운영 안내',
   lines:[
     '현재 오픈 베타(Open Beta) 기간으로 밸런스와 콘텐츠를 계속 다듬고 있습니다.',
     '베타 기간 중 세이브 데이터는 계속 유지되지만, 브라우저 캐시 삭제에 대비해 세이브 코드 백업을 권장드립니다.'
   ]},
  {icon:'🔮', title:'앞으로의 업데이트 예정 (시즌2 로드맵)',
   lines:[
     '😈 보스 패턴 다양화 & 💰 돌발 황금 고블린 — 보호막·광역기 등 신규 보스 기믹과 사냥 중 깜짝 출현하는 보너스 황금 고블린',
     '📅 무피로도 일일 미션 · 일일 던전 — 플레이 중 자동 달성되는 일일 미션과 최대 3회 누적되는 일일 보스전',
     '🏆 업적 & 칭호 / 🏰 벤치 용병 원정 파견 — 대표 칭호 시스템과 주력 3인 외 남는 용병들을 보내 재화를 캐오는 원정 파견',
     '🗼 무한의 탑 & 🔮 영웅 전용 각인 — 층별 도전 콘텐츠 \'무한의 탑\'과 최후반부 3줄 옵션 리롤·잠금 각인 시스템'
   ]},
  {icon:'💾', title:'세이브 백업 · 홈 화면 추가 안내',
   lines:[SAVE_BACKUP_TIP, HOME_SCREEN_TIP]},
  {icon:'💬', title:'건의 · 버그 제보',
   lines:[
     '겪으신 버그나 바라는 점은 ⚙️ 설정 → 💬 건의 · 버그 제보로 보내 주십시오. 로그인 없이 누구나 응답할 수 있습니다.'
   ]}
];

/* 🎉 진행 중 이벤트 — v1.0.11 [공지 | 이벤트 | 패치노트] 3탭의 '이벤트' 탭 소스 (최신 순).
   · id 가 EVENT_NOTE_VER 이 되고, 사용자가 이벤트 탭을 한 번 열면 localStorage 'cg:eventSeen' 에 기록되어 NEW 점이 사라진다.
   · 위에 새 이벤트를 추가하면(최신 id 변경) 이벤트 탭 NEW 점이 다시 켜진다. */
var EVENT_NOTES = [
  {id:'evt-openbeta-offline100', date:'2026-12-22', tag:'한시적 이벤트', icon:'🎉',
   title:'오픈베타 기념 오프라인 방치 보상 100% 이벤트 (한시적)',
   lines:[
     '오픈베타를 기념해 기간 한정으로 오프라인 방치 보상 효율을 평소 80% → 100% 로 올려 적용 중입니다.',
     '자리를 비운 동안 최대 12시간(영원의 용병단 해금 시 24시간)까지 100% 효율로 골드가 쌓입니다. 5분 미만의 짧은 방치(1~5분)도 100% 자동 지급됩니다.',
     '5분 이상 자리 비우고 돌아오면 오프라인 보상 수령 창에 이벤트 배지가 함께 표시됩니다.',
     '한시적 이벤트로, 종료되면 평소 효율(80%)로 자동 전환되며 종료 전 공지로 다시 안내합니다.'
   ]}
];
var EVENT_NOTE_VER = EVENT_NOTES[0].id;

/* 🛠️ 최근 패치노트 — 최신 순. 새 버전이 나오면 맨 위에 추가하고 PATCH_NOTE_VER 을 올린다.
   단일 소스: 인게임 [공지 | 이벤트 | 패치노트] 모달과 웹 updates.html 모두 이 배열을 읽는다.
   detail 은 updates.html 의 '📝 자세히 보기' 문단 전용(인게임 탭에서는 표시하지 않음). */
var PATCH_NOTES = [
  {ver:'v1.1.0c', date:'2026-12-25', title:'전설 잠재능력 · 강화·모집 UX 개선', items:[
     '🔮 잠재능력 최고 등급은 전설(노랑, 1%)입니다. 영웅별 리롤 100회차에 전설 1줄을 보장합니다. 잠금하지 않은 전설을 다시 리롤할 때는 확인합니다',
     '🔒 리롤 결과는 즉시 적용되며, 기존 잠금과 수치를 유지합니다. 이전 버전에서 결제한 미확정 리롤은 한 번만 기존 방식으로 선택합니다',
     '⚒ 고정 +10/+50 강화는 남은 가능 레벨보다 크면 비활성화합니다. +1·적응형·MAX는 기존대로 제공합니다',
     '🎟 고급 모집은 모집권을 우선 사용합니다. 무료·광고 / 1회·10회 / 자동 연속을 세 줄로 정리합니다',
     '💎 광산 결과 보상과 던전 남은 시간 표기를 개선합니다',
     '🎁 별도 최초 돌파 보상창을 토스트로 변경합니다. 1~6챕터 스토리 및 순환 카드는 유지합니다'
  ]},
  {ver:'v1.1.0b', date:'2026-12-25', title:'영웅 Lv9999 상한 · 잠재능력·궁극기·보석 광산 표기 폴리싱 7건', items:[
     '📈 영웅 레벨 상한 9,999 — Lv2000 이후는 성장률을 완만하게 이어가 전투력·적 HP·유물 곱연산에 Infinity·NaN 이 생기지 않습니다. Lv9998→9999 강화까지 실제로 구매할 수 있습니다',
     '🔮 잠재능력 폴리싱 — 영웅 상세 모달 상단 [잠재] 바로가기 버튼 · 리롤 직후 토스트가 [기존 유지]·[새 옵션 적용] 버튼을 가리지 않도록 상단 이동+터치 통과 · 비교 화면 등급 배지 한 줄 정렬',
     '🛡 궁극기 하단 설명 — 방패 돌진·유성 낙하 위력이 현재 레벨에 맞춰 바뀝니다 (방패 돌진 Lv2 270%) · 전체 치유는 실제 치유 수치를 그대로 씁니다',
     '💎 보석 광산 보상 내역 — 결과 창에 기본 보상 · 추가 보상(성물 보석 획득 +N%) · 총 지급량을 각각 표시합니다 (지급은 1회)',
     '🎁 우편함 응답 예외(mail_bad) 콘솔 오류 수정',
     '🎨 PC 에서만 다크·골드 스크롤바 적용(모바일 스크롤 그대로) · 설정 숫자 표기 줄바꿈 정리 · 남은 요체 문구를 습니다/합니까체로 통일 (소개글 Q&A 제외)',
     '🛠 기존 레이아웃 · iOS standalone 세이프존 · 광고 배너 틀 무변경'
  ],
   detail:'v1.1.0b 는 v1.1.0 데브 검증에서 나온 7건을 다듬은 패치입니다. ① LV_MAX 를 9999 로 올리고 Lv2000 이후 성장률을 1.002/레벨로 완만하게 이어 heroLevelScale() 이 공격력·체력·전투력·총 스탯에 쓰입니다. ② 55-mail.js _fetchMail() 마지막 .catch 로 mail_bad 예외를 처리해 콘솔 오류를 없앴습니다. ③ 궁극기 하단 설명의 위력·치유 수치를 상단 위력 표시와 같은 현재 레벨 공식으로 바꿉니다. ④ 잠재능력 토스트는 pointer-events:none 이며 영웅 상세 모달이 열려 있으면 상단에 뜹니다. ⑤ 보석 광산 결과에 기본 보상·추가 보상(성물 gemMul)·총 지급량을 표시합니다. ⑥ PC(마우스)에서만 다크·골드 스크롤바를 적용합니다. ⑦ 설정 숫자 표기 줄바꿈을 정리하고 남은 요체 문구를 습니다/합니까체로 통일했습니다(소개글 Q&A 는 그대로).'},
  {ver:'v1.1.0', date:'2026-12-25', title:'영웅 잠재능력 3슬롯 · 받피감 곱연산 · Lv999 상한 해제 · 10층 단위 마일스톤 보석 상향(기존 기록 차액 1회 소급)', items:[
     '✨ 영웅 잠재능력 3슬롯 — 영웅 상세 모달에서 공통 2줄 + 역할 전용 1줄을 리롤합니다. 등급은 일반·희귀·영웅·신화 4단계(65·25·9·1%), 같은 옵션은 중복으로 나오지 않습니다',
     '🔒 잠금과 선택 — 마음에 드는 줄은 잠그고 나머지만 리롤합니다. 0줄 50 · 1줄 150 · 2줄 450 보석(잠긴 최고 등급이 영웅이면 ×1.5 · 신화 ×2 → 신화 1줄 300 · 2줄 900). 3줄 잠금은 리롤 불가',
     '🎯 천장 50회 — 새로 돌린 줄에 영웅 이상이 50회 연속 나오지 않으면 50회차 마지막 미잠금 줄을 영웅 90% · 신화 10%로 보장합니다. 리롤 후 기존 유지 / 새 옵션 적용을 직접 고르며, 기존 유지를 골라도 비용·천장은 그대로 적용됩니다',
     '💥 옵션 15종(치명타 확률 제외) — 공격력 · 치명타 피해 · 공격 속도 · 모든 몬스터 피해 · 메아리 구간 피해(공통) / 딜러: 보스 피해 · 일반·정예 피해 · 스킬 피해 · 스킬 쿨감 / 탱커: 최대 체력 · 받는 피해 감소 · 보호막 강화 · 피격 반격 / 힐러: 치유량 · 버프 지속 · 스킬 쿨감 · 받는 피해 감소. 받는 피해 감소는 기존 유물 경감(60% 캡) 뒤 곱연산입니다(60% + 10% → 64%)',
     '📈 영웅 Lv999 상한 해제 — Lv1000+ 구간은 비용 상승률이 1.16배에서 1.035배까지 점진 완화되는 소프트캡으로 계속 강화할 수 있습니다 (하드 상한 Lv2000)',
     '💎 10층 단위 마일스톤 보석 상향 — 챕터 대보스 보석 30+챕터×8 → 60+챕터×12 (25배수 1.5배 유지). 이미 받은 10층 단위 기록은 차액을 최초 1회 자동 지급합니다',
     '🛠 UI 문구 다크 판타지 단정형 통일 · 기존 레이아웃 · iOS standalone 세이프존 · 광고 배너 틀 무변경'
  ],
   detail:'① 잠재능력: 영웅마다 3슬롯(공통 2 + 역할 1). 등급 확률 일반 65% · 희귀 25% · 영웅 9% · 신화 1%, 수치는 0.1% 단위입니다. 잠금 비용은 50 × (0줄 1 · 1줄 3 · 2줄 9) × (잠긴 줄 최고 등급: 일반·희귀 1 · 영웅 1.5 · 신화 2)이며 3줄을 모두 잠그면 리롤할 수 없습니다. 천장은 50회로, 새로 돌린 줄에 영웅 이상이 없으면 카운트가 오르고 50회차 마지막 미잠금 줄을 영웅 90% · 신화 10%로 보장합니다(잠긴 줄은 천장 판정 제외, 기존 유지를 골라도 비용·천장 적용). 리롤 결과는 기존 유지 / 새 옵션 적용 중 선택하며 비용은 리롤 시점에 차감됩니다. 옵션은 공격력·치명타 피해·공격 속도·모든 몬스터 피해·메아리 구간 피해(공통) / 보스 피해·일반·정예 피해·스킬 피해·스킬 쿨감(딜러) / 최대 체력·받는 피해 감소·보호막 강화·피격 반격(탱커) / 치유량·버프 지속·스킬 쿨감·받는 피해 감소(힐러) 15종이고, 치명타 확률은 최종 상한 75% 때문에 제외했습니다. 지원형(힐러) 공통 풀에서는 회복에 치명타·피해 판정이 없는 치명타 피해와 메아리 구간 피해를 뺍니다. 받는 피해 감소는 기존 유물·시너지 경감 뒤에 곱연산으로 적용됩니다(기존 60% + 잠재 10% → 남는 피해 40%의 90% = 최종 64%). ② 레벨 상한: Lv999 제한을 풀고 Lv1000부터 비용 성장률이 1.16배에서 점진적으로 1.035배에 수렴하는 소프트캡(하드 상한 Lv2000)을 적용했습니다. ③ 마일스톤: 챕터 대보스(10·20·30…) 보석을 30+챕터×8에서 60+챕터×12로 올렸고(25배수 1.5배 유지), 기존 세이브가 이미 받은 10층 단위 기록의 구/신 차액 합계를 최초 1회 자동 지급한 뒤 플래그(mileGemV110)로 재지급을 막습니다.'},
  {ver:'v1.0.17', date:'2026-12-25', title:'210층+ 윤회 시작 골드 동적 상한 · 전생의 메아리(메아리 2×) 가속 · TOP 20 랭킹', items:[
     '⚖ 윤회 시작 골드 210층+ 동적 상한 — 209층 이하(기존 1e25 캡 구간)는 100% 그대로, 210층부터는 직전 최고층에 따라 1e25에서 완만히 오르는 상한(층당 ×1.05)이 적용됩니다. 240 · 537층이 같은 출발선을 받던 문제를 해결합니다',
     '⚡ 전생의 메아리(메아리 2×) 가속 토글 — 윤회 직후 통산 최고층의 80% 미만 구간에서 일반층 전투 속도 · 층 전환 대기만 2배속. 아레나 상단 ⚡ 배지로 ON/OFF 할 수 있고 80%에 닿으면 자동 종료됩니다 (보스 · 중간보스 · 던전은 1배속 · 보상 100% 동일 · 스킬 쿨다운 · 오프라인 보상은 실제 시간 그대로)',
     '🏆 TOP 20 랭킹 — 헤더 🏆 버튼에서 내 순위와 TOP 20을 확인하고 랭킹 닉네임을 바꿀 수 있습니다',
     '🏅 통산 최고층 기록 — 실수로 이전 최고층보다 낮은 층에서 윤회해도 시작 골드는 통산 최고층 기준의 50% 하한이 보장되고, 전생의 메아리 2×도 통산 최고층의 80% 층수까지 유지됩니다',
     '⚠️ 실수 윤회 경고 — 이전 최고층보다 낮은 층에서 윤회하면 확인 창에 「이전 최고층(X층)보다 낮아 시작 골드가 줄어듭니다」 경고가 표시됩니다',
     '⚡ 고액 골드 [+N] 대량 강화 무반응 수정 — 버튼에 표시된 +N·비용과 실제 상승 레벨이 100% 일치합니다 (견적·구매가 같은 quoteLevels 견적을 사용 · 골드 부족 시 토스트 안내)',
     '📱 iOS 홈 화면(PWA) 하단 빈 공간 수정 · 🔁 기록 초기화 시 모집 탭 첫 1분 가이드 강조 다시 표시',
     '✨ 첫 1분 동선 가이드(모집 탭 강조) · 윤회 준비 펄스 강조가 추가되었습니다'
  ],
   detail:'⓪ 통산 최고층(lifetimeMaxStage) 도입: 윤회로 회차 최고층이 낮아져도 시작 골드는 max(이번 회차 기준, 통산 최고층 기준 × 50% 하한) 으로 계산하고, 전생의 메아리 2× 종료 층수도 통산 최고층의 80%(floor) 기준으로 유지합니다. 이전 최고층보다 낮은 층에서 윤회하면 확인 창에 경고가 표시됩니다. ⓐ 고액 골드 [+N] 적응형 대량 강화는 견적·구매가 같은 quoteLevels(id, budget, maxN) 견적을 공유해 표시 N 과 실제 상승이 100% 일치하며, 골드가 부족하면 토스트로 안내합니다. ⓑ iOS 홈 화면(standalone) 하단 빈 공간을 배너 띠 높이에 맞춰 수정했고, 기록 초기화 시 모집 탭 첫 1분 가이드(cg:guided)를 지워 다시 표시합니다. ① 윤회 시작 골드: fastStartGold() 의 상한을 209층 이하(및 210층)는 기존 1e25 그대로 두고, 211층부터는 1e25 × 1.05^(최고층 - 210) 로 완만히 올립니다(cap 적용 직전 값 ceil(stageGold × 0.5 × rbMul) 과 비교해 작은 쪽을 사용). 무제한 지수 해제가 아니며 결과는 Number.isFinite 검사와 JS 안전 상한 1e100 으로 보호합니다. ② 전생의 메아리: 윤회할 때 직전 최고층을 S.echoMaxStage 에 1회 고정 저장하고, 현재 층이 floor(직전 최고층 × 0.8) 미만인 일반층에서 적 · 아군의 이동 · 공격 타이머와 층 전환 대기(spawnT)만 2배속합니다. 보스 · 중간보스 · 던전은 1배속, 스킬 쿨다운 · 궁극기 · 보스 제한시간 · DPS 미터 · 오프라인 보상은 실제 시간 그대로이며 층별 보상 · 처치 · 마일스톤은 기존과 동일하게 1회씩 처리됩니다. 토글 상태는 localStorage cg:echo2x 에 유지됩니다.'},
  {ver:'v1.0.16', date:'2026-12-24', title:'지휘강타 수동 탭 +30% 확대 · 접속 통계 KV 쓰기 1시간 절감 · 세이브 변조 방지 인코딩', items:[
     '⚔ 지휘강타 수동 탭 이펙트 +30% 확대 — 185×104px → 240×135px (던전 자동 초당 4.5타는 142×80px 그대로)',
     '📉 접속 통계 KV 쓰기 절감 — 접속 핑을 5분 → 1시간(3600초)마다로 줄여 Cloudflare KV 쓰기 한도를 아낍니다. 통계의 “지금 접속”은 “최근 활동(최근 1시간)” 기준으로 표시됩니다',
     '🔐 세이브 가벼운 변조 방지 — 로컬 세이브를 서명(체크섬) + Base64 인코딩으로 저장해 F12로 숫자만 고치는 단순 조작을 막습니다. 기존 평문 세이브는 그대로 불러오고 다음 저장 때 자동 전환되며, 변조가 감지되면 경고로 안내합니다',
     '💾 클라우드 저장 · 세이브 코드 내보내기/불러오기 · 기록 초기화 모두 기존 형식과 호환됩니다'
  ],
   detail:'① 지휘강타(화면 탭) 이펙트: 수동 탭의 전용 삼각 쐐기 크기를 기존 185×104px에서 +30% 키운 240×135px(치명타 시 1.12배)로 바꿨습니다. 던전 자동 지휘강타(초당 4.5타)는 142×80px 그대로입니다. ② Cloudflare KV 쓰기 절감: 접속 통계 /ping 이 같은 방문자의 st:on 키를 다시 쓰는 최소 간격을 4분에서 60분(3600000ms)으로, TTL도 5분(300초)에서 60분(3600초)으로 늘리고, 클라이언트 핑 간격도 5분에서 1시간(3600000ms · 최소 간격 30분)으로 줄였습니다. 실시간 쓰기량이 크게 줄어들고 통계의 online 값은 “최근 1시간 이내 활동한 고유 방문자”를 뜻합니다. ③ 세이브 변조 방지: 각 세이브 키(cg:stats·heroes·relics·ults·flags·meta)의 평문 JSON을 “CA1:<서명 16자>:<UTF-8 Base64>” 봉투로 저장합니다. 서명은 앱 소금과 본문을 FNV-1a·djb2 두 해시로 섞어 만들며, 기존 평문 JSON 세이브는 그대로 불러오고 다음 저장 때 자동으로 인코딩 형식으로 이전됩니다. CA1: 봉투의 서명·디코딩이 맞지 않으면 변조·손상으로 보고 경고 토스트를 띄운 뒤 해당 항목을 건너뛰며, 원본은 cg:tamperBackup에 보관합니다. 세이브 코드 내보내기/불러오기와 클라우드 동기화용 CA1: 코드는 기존처럼 평문 JSON 6키를 품은 같은 형식으로, 구버전과 100% 호환됩니다.'},
  {ver:'v1.0.15p', date:'2026-12-24', title:'극 중첩 축약(극×2 · 극×3 · 극×10) 적용 · 익명 플레이 요약 통계 수집 시작', items:[
     '🔢 큰 숫자 단위 중첩 축약 — 극이 2번 이상 겹치면 472자극×3 · 1만조극×2 · 극×10 처럼 「극×N」으로 표시합니다 (극 1회는 기존처럼 극 그대로)',
     '📊 익명 플레이 요약 통계 — 화면을 나가거나 백그라운드로 갈 때 개인정보 없이 최고 Stage · 윤회 · 누적 플레이 시간 · 총 뽑기 수 · 유입 환경 · 기본 행동 여부(레벨업 · 우편 · 뽑기 · 던전 · 윤회)만 익명으로 기록합니다 (하루 1회 · 30분 이상 플레이한 날은 1회 더)',
     '🔒 개인정보 0 — 이메일 · 계정 · 세이브 내용 · 토큰은 보내지 않으며, 로컬(localhost) · 자동화 테스트 환경에서는 전송하지 않습니다',
     '📄 개인정보처리방침에 익명 플레이 요약 통계 항목을 추가했습니다'
  ],
   detail:'① 숫자 단위 표기: 1e48 단위 「극」이 여러 번 중첩되면 지금까지는 472자극극극처럼 「극」이 반복됐는데, 이제 극이 2회 이상 겹칠 때 극×2 · 극×3 · 극×10 처럼 횟수로 축약해 표시합니다(극 1회는 그대로 「극」). 예: 472자극극극 → 472자극×3, 1만조극극 → 1만조극×2. ② 익명 플레이 요약 통계: 게임 개선을 위한 최소한의 지표로, 기기마다 무작위로 만든 익명 ID(cg:uid)에 firstDay · lastDay · playMin(누적 플레이 분) · bestStage · rebirth · pulls(총 뽑기 수) · env(ios-safari / ios-insta / ios-kakao / ios-pwa / android / pc) · did(레벨업 · 우편 · 뽑기 · 던전 · 윤회 여부) · ver 만 Cloudflare Workers·KV에 저장합니다(키 u:{uid} · 30일 만료). 화면을 나가거나 백그라운드로 갈 때(pagehide / visibilitychange) navigator.sendBeacon 으로 1회 전송하며, localStorage 날짜 기록으로 하루 최대 1회, 30분 이상 플레이한 날은 당일 1회를 더해 하루 최대 2회까지만 보냅니다. 서버에서는 playMin · bestStage · rebirth · pulls 를 더 큰 값으로만 갱신합니다. 이메일 · IP · 토큰 · 세이브 내용은 보내지 않으며, 로컬(localhost·127.0.0.1)과 자동화 테스트 환경에서는 전송하지 않습니다.'},
  {ver:'v1.0.15o', date:'2026-12-23', title:'지휘강타 전용 이펙트(붉은·금빛 삼각 쐐기) 적용 · 망치 평타·스킬 크기 균형 보정', items:[
     '⚔ 지휘강타 전용 이펙트(vfx_tap.webp) 적용 — 붉은·금빛 삼각 쐐기와 삼각 충격파 링이 적 위에 내리꽂힙니다',
     '🖐 수동 지휘강타 — 화면을 가리지 않는 적당한 크기(가로 185 · 세로 104px, 크리티컬 시 1.12배) + 적 발밑 황금·붉은 충격 링 · 소량 스파크(크리티컬 시에만 짧은 섬광)',
     '⏱ 던전 자동 지휘강타(초당 4.5타) — 더 얌전하고 가볍게(142×80px · 불투명도 0.78) + 소량 스파크만',
     '🧹 기존 번개(vfx_thunder) · 교차 참격(vfx_slash) 중복 연출 제거 — 모든 좌표는 적(enemy) 중심',
     '🔨 망치 평타·스킬 크기 균형 보정(hsR 0.26 복구 · 스킬 배율 1.05/0.95)'
  ],
   detail:'지휘강타(화면 탭) 전용 이펙트를 새로 만들었습니다. 붉은·금빛 삼각 쐐기가 적 위에 내리꽂히고 발밑에 삼각 충격파 링이 퍼지는 vfx_tap.webp(512×288)입니다. 그동안 지휘강타에는 번개(vfx_thunder)와 교차 참격(vfx_slash)이 겹쳐 쓰였는데, 이번에 두 텍스처를 모두 빼고 전용 쐐기 하나로 깔끔하게 바꿨습니다. 수동 지휘강타는 화면을 가리지 않도록 가로 185px · 세로 104px(치명타 시 1.12배)에 적 발밑 가벼운 황금·붉은 충격 링과 소량의 스파크, 치명타 시에만 짧은 섬광을 더합니다. 던전 자동 지휘강타(초당 4.5타)는 더 얌전하게 가로 142px · 세로 80px · 불투명도 0.78로 소량 스파크만 표시해 화면이 지저분해지지 않습니다. 이펙트 좌표는 모두 적(enemy) 중심이며 아군(탱커) 쪽 좌표에는 아무것도 그리지 않습니다. 함께 망치 대지 충격파의 기본 계수(hsR)를 0.21 → 0.26으로 되돌려 평타가 너무 작아지지 않게 하고, 스킬 호출부(fxcHammerAt)의 배율만 big 1.3 → 1.05 · 일반 1.08 → 0.95로 낮춰 평타와 스킬 크기 균형을 맞췄습니다.'},
  {ver:'v1.0.15n', date:'2026-12-23', title:'순환별 중간·메인보스 모집권 보상 상향 — 중간 3+c / 메인 10+2c (상한 없음) · 망치 이펙트 20% 축소', items:[
     '🎁 순환별 중간보스 모집권 — 순환 번호 c = floor((stage - 1) / 60) 기준 중간보스 모집권 3 + c장 (제1순환 3장 · 제2순환 4장 · 제3순환 5장 … 상한 없음)',
     '🎁 순환별 메인보스 모집권 — 메인보스 모집권 10 + 2c장 (제1순환 10장 · 제2순환 12장 · 제3순환 14장 … 상한 없음)',
     '🏰 60층 경계 보상 유지 — Stage 60 · 120 · 180 … 은 기존대로 15 · 20 · 25장 (10 + 5 × stage / 60)',
     '✨ 25스테이지 배수 보너스 유지 — 25 · 50 · 75 … 는 추가 모집권 +3장 · 보석 1.5배 그대로 (보석·골드·최초 돌파 1회 한정 정책 변경 없음)',
     '🔨 망치 이펙트 20% 축소 — 대지 충격파 계수(hammerSlam hsR)를 0.26 → 0.21로 더 줄였습니다'
  ],
   detail:'중간보스·메인보스 돌파 모집권을 순환이 올라갈수록 계속 커지게 바꿨습니다. 순환 번호 c = floor((stage - 1) / 60)로 제1순환(Stage 1~60)은 c=0, 제2순환(61~120)은 c=1, 제3순환(121~180)은 c=2 … 입니다. 중간보스는 3 + c장(3·4·5·6…), 메인보스는 10 + 2c장(10·12·14·16…)으로 상한이 없습니다. Stage 60·120·180·240·300…처럼 60의 배수인 경계 층은 기존의 10 + 5 × (stage / 60) 공식을 그대로 써서 15·20·25·30·35…장이 되며, 25의 배수(25·50·75…)에는 기존처럼 모집권 +3장과 보석 1.5배가 더해집니다(60의 배수이면서 25의 배수인 300·600…층은 경계 보상에 +3이 더해집니다). 보석·골드 공식과 최초 돌파 1회 한정 · 윤회 후 돌파 골드만 재지급 정책은 바뀌지 않았습니다. 함께 망치 대지 충격파(hammerSlam) 크기 계수를 0.26 → 0.21로 20% 더 줄였습니다.'},
  {ver:'v1.0.15m', date:'2026-12-23', title:'적응형 [+N] 버튼 실시간 갱신 핫픽스 · 망치 임상복귀 · 검 참격 15% 추가 축소 · 창 긁는 느낌 강화', items:[
     '⚡ 파티·스킬·유물 [+N] 버튼이 골드 변화에 실시간 반응 — 클릭 없이 골드만 올라도 버튼의 +N 숫자·비용·data-step·활성 상태·🟡 옐로우닷이 0.25초마다 자동으로 갱신됩니다',
     '🟡 버튼 옆 🟡 옐로우닷(span.dot.upg-dot) 유지 — 숫자·비용만 바꾸고 옐로우닷은 지우지 않습니다',
     '📈 파티 MAX 버튼의 +kA 표기 · 영웅 상세창의 Lv+N 도 같은 주기로 갱신됩니다',
     '🔨 망치 원상복귀 — 너무 커졌던 망치 대지 충격파 크기를 0.30 → 0.26으로 되돌렸습니다',
     '⚔ 검 참격 15% 추가 축소 — 겸 참격이 여전히 조금 커서 v1.0.15l 값에서 약 15% 더 줄였습니다 (일반 1.85 → 1.57 · 크리 2.15 → 1.83 · iOS 저전력 1.65 → 1.40 · 1.90 → 1.62)',
     '🔱 창 긁는 느낌 강화 — 창 찌르기 궤적에 길게 늘인 슬래시 빛줄기 잔상과 창끝 교차 호 참격을 얹고, 착탄 긁힘 스파크를 조금 더 선명하게 키웠습니다'
  ],
   detail:'v1.0.15l에서 [+N] 숫자를 1/N 균등 예산 반응형으로 되돌렸지만, 매 틱 도는 syncUpgradeCardDots() 가 🟡 옐로우닷(.has-gdot)만 토글하고 버튼 숫자·비용·data-step·잠금 상태를 다시 쓰지 않아, 가만히 있을 때 골드가 올라도 [+N] 버튼 숫자가 멈춰 있었습니다. 이제 syncUpgradeCardDots() 가 스킬(ultBA-) · 유물(rlBA-) · 파티 출전(psBA-) 버튼마다 adaptiveBtnStep(kind, id) → costTotal → patchCostBtn(cost·step·locked·숫자·비용) 을 수행하고, 🟡 옐로우닷(.has-gdot)도 같은 step 값으로 한 번에 판정합니다. 버튼 안의 <span class="dot upg-dot"> 은 patchCostBtn 이 건드리지 않아 그대로 살아 있습니다. 파티 MAX 버튼(psBM-)의 +kA 표기와 영웅 상세창이 열려 있을 때의 hmBA- (Lv+N) 도 같은 주기로 갱신되며, updateHud() 가 매 틱(약 0.09초) 부르므로 250ms 스로틀(초당 4회)로 가볍게 돕니다. 클릭 시에는 갱신된 data-step 만큼 정확히 레벨이 오릅니다. 이와 함께 실기기 피드백 3건을 반영했습니다. ① 망치 대지 충격파 크기를 0.30 → 0.26으로 원복했습니다(망치가 너무 커졌다는 의견). ② 검 참격(vfx_slash)은 일반 1.85 → 1.57배(크리 2.15 → 1.83배), iOS 저전력 1.65 → 1.40배(크리 1.90 → 1.62배)로 v1.0.15l 값에서 약 15% 더 줄였습니다. ③ 창 찌르기(d4 리아·d8 유리)는 궤적 뒤로 2.9배 길게 늘인 vfx_slash 빛줄기 잔상(spN 장)과 창끝에 빗겨 교차하는 짧은 호 참격을 더해 긁는 타격감을 살폈고, 착탄 긁힘 스파크는 개수 6/9 → 8/11 · 반경 28 → 32 · 지속 0.28 → 0.30으로 조금 더 선명하게 했습니다.'},
  {ver:'v1.0.15l', date:'2026-12-23', title:'STAGE ▾ 화살표 확대 · 영웅 상세창 [레벨 초기화] 제거 · 적응형 [+N] 반응형 복구 + 🟡 옐로우닷 15% 분리 · 평타 이펙트·투사체 높이 보정', items:[
     '▾ 상단 STAGE 배지 화살표 확대 — 9px → 15px로 키우고 숫자 옆 여백·투명도를 보정해 PC·모바일 모두 드롭다운 버튼임이 한눈에 보입니다',
     '🗑 영웅 상세창 [레벨 초기화] 버튼 제거 — 슬롯 레벨 승계 이후에는 벤치 영웅 상세창에서 눌러도 해당 역할 슬롯 전체가 Lv 1로 초기화되는 함정이어서 버튼을 없앴습니다',
     '⚡ 적응형 [+N] 버튼 반응형 복구 + 🟡 옐로우닷 분리 — [+N] 버튼 숫자를 다시 1/N 균등 강화 예산으로 지금 골드에서 살 수 있는 최대 개수로 복구하고, 클릭 시 버튼에 찍힌 data-step 만큼 정확히 적용되도록 유지했습니다. 🟡 옐로우닷은 반응형 N 이 현재 레벨의 15%(최소 5·최대 10) 이상일 때만 켜집니다 (남은 레벨이 그보다 적으면 남은 레벨을 전부 살 수 있을 때). 초월 자동 승급 빨간 점은 그대로입니다',
     '⚔ 평타 이펙트 크기·시인성 보정 — 검 참격(vfx_slash) 크기를 약 68%로 줄이고, 화염·서리 마력 구체와 착탄 폭발은 키웠습니다. 망치 충격파도 조금 키우고, 창 찌르기(d4 리아·d8 유리)는 사거리·지속·크기를 늘리고 착탄 시 짧은 스파크를 추가했습니다',
     '🏹 원거리 투사체 발사·착탄 높이 상향 — 화살(arrow)·창(spear)·마력 구체(orb) 모두 영웅 발사 높이와 착탄 높이를 위로 올려 적의 몸통 쪽에 맞도록 보정했습니다'
  ],
   detail:'① 상단 STAGE 배지 옆 ▾ 화살표를 9px에서 15px로 키우고 왼쪽 여백을 -2px에서 1px로 조정해 숫자(52·179 등) 바로 옆에 바짝 붙어도 드롭다운임이 한눈에 보이게 했습니다(투명도 0.92 → 1). ② 영웅 상세창의 [레벨 초기화] 버튼을 제거했습니다. v1.0.15k 슬롯 레벨 승계 이후에는 벤치 영웅의 상세창에서 이 버튼을 누르면 해당 역할 슬롯 전체가 Lv 1로 초기화되는 함정이었기 때문입니다(환급 함수 자체는 남겨 두지만 UI에서는 완전히 빠집니다). ③ 적응형 [+N] 버튼을 다시 1/N 균등 강화 예산(스킬 1/3 · 유물 1/6)으로 지금 골드에서 살 수 있는 최대 개수로 복구했습니다. v1.0.15k에서 15% 고정(최소 +5·최대 +10)으로 묶여 골드가 넘쳐도 +10에 머물던 버튼이 이제 골드 양에 따라 실시간 반응형으로 움직이며, 클릭 시에는 버튼에 찍힌 data-step 만큼 정확히 레벨이 오릅니다(표기·적용량 100% 동일). 🟡 옐로우닷(.has-gdot) 판정만 분리해, 반응형 N 이 현재 레벨의 15%(최소 5·최대 10 = upgDotStep) 이상일 때만 켜지도록 했습니다. 남은 레벨이 15% 스텝보다 적으면 남은 레벨을 전부 살 수 있을 때(step >= remain && remain >= 1) 켜집니다. 초월 자동 승급 빨간 점(deploySubDotReady·canStarUp)은 건드리지 않았습니다. ④ 평타 이펙트를 보정했습니다. 검 참격(vfx_slash)은 일반 3.15/2.75 → 2.15/1.85배, iOS 저전력 2.7/2.3 → 1.9/1.65배로 축소해 화면을 덮지 않게 했고, 화염 마력 구체는 4.8 → 6.2배·착탄 폭발 136 → 172px, 서리 구체는 4.2 → 5.8배·착탄 폭발 122 → 160px로 확대해 시인성을 올렸습니다. 망치 대지 충격파는 0.26 → 0.30, 창 찌르기(d4 리아·d8 유리)는 출발 거리 48 → 105px·지속 0.13 → 0.25초·크기 9/7 → 13/11(치명타/일반)로 키우고 착탄(0.22초 지연) 시 짧은 스파크를 함께 터뜨립니다. ⑤ 화살(arrow)·창(spear)·마력 구체(orb) 평타 투사체의 발사 높이를 16px → 34px, 착탄 높이를 4px → 18px로 올렸습니다(창은 출발 6px → 20px).'},
  {ver:'v1.0.15k', date:'2026-12-23', title:'STAGE 배지 파밍 표시 · 강화·파티 [+N] 🟡 옐로우닷 기준 통일 · 슬롯 레벨 승계 · 유물 총합/뽑기 카드/DPS 문구 수정', items:[
     '🧭 상단 STAGE 배지 파밍/드롭다운 표시 — 자동 진행 중 STAGE {n} ▾ · 안전 파밍 중 🛡️ STAGE {n} ▾ · 고정 파밍 중 📍 STAGE {n} ▾ (새 버튼 없이 기존 배지 텍스트만 개선)',
     '🟡 강화·파티 [+N] 버튼과 옐로우닷 기준 통일 — [+N] 버튼 숫자 자체가 자기 레벨의 15%(최소 +5 · 최대 +10) 스텝이고, 그 N 을 지금 골드로 살 수 있을 때만 🟡 옐로우닷이 켜집니다. 강화(스킬·유물)·파티(탭·출전·영웅 카드)의 골드 강화는 모두 옐로우닷으로 전환하고 초월 자동 승급 빨간 점은 그대로 둡니다',
     '📬 기록 초기화 시 우편함 자동 오픈 날짜(cg:mailAutoDate)도 함께 삭제 — 초기화 직후 다시 들어오면 미수령 우편함이 출석체크보다 먼저 다시 자동으로 열립니다',
     '📊 DPS 측정기 헤더 문구 수정 — 「평균 · 3초」를 실제 계산(8초 이동평균)에 맞게 「평균 · 8초」로 고쳤습니다. 왼쪽 평균(스테이지 시작부터 누적) · 오른쪽 실시간(최근 8초) 라벨과 위치를 정리했습니다',
     '🔮 유물 총합 수치 어긋남 수정 — 체력에 철벽의 방패 각성 레벨이 정상 반영되고, 치피도 다른 5개 항목처럼 유물 자체 보너스(+%) 기준으로 통일했습니다',
     '🎴 뽑기·천장 카드 이미지 순간 빈칸 수정 — 카드 앞면 이미지의 loading="lazy"를 제거해 카드 뒤집기·천장 연출 때 이미지가 늦게 떠 빈칸으로 보이던 현상을 없앴습니다',
     '⚡ 적응형 [+N] 표기와 실제 레벨업 수량 100% 일치 — 버튼에 찍힌 data-step 을 우선 적용해 클릭 순간 +N 과 실제 상승 레벨 수가 1레벨씩 어긋나던 문제를 고쳤습니다',
     '🎖️ 슬롯 레벨 승계 — 영웅 고유 레벨 대신 탱커·딜러·힐러 3개 역할 슬롯이 레벨을 공유합니다. 새 영웅을 뽑아 편성·교체해도 즉시 현재 슬롯 레벨 그대로 실전 투입할 수 있고, 기존 세이브는 역할별 보유 영웅의 최고 레벨로 안전하게 이전됩니다 (윤회·기록 초기화 시 3슬롯 모두 Lv 1로 리셋)',
     '✍️ 적응형 강화 골드 부족 안내 문구를 깔끔하게 정리 — 「골드가 부족합니다 (균등 강화 예산 부족 · 필요 …)」로 표시됩니다',
     '🛡️ STAGE 파밍 방식 전환 버그 수정 — 보스 실패 기록이 없는 상태에서 [안전 파밍] ↔ [이전 층 고정] 을 번갈아 눌러도 스테이지가 1층씩 계속 내려가던 문제를 고쳤습니다',
     '🏹 서리 무녀 아린(h8) · 🔮 심연술사 녹스(d9) 평타 VFX 수정 — 아린은 화살(arrow) 대신 서리 마력 구체(orb), 녹스는 근접 할퀴기(claw) 대신 원거리 암흑 마력 구체(orb)와 심연 폭발로 나가게 고쳤습니다',
     '🐾 할퀴기(clawRake) 이펙트 크기 축소 — 240px 아레나 대비 너무 크던 할퀴기 연출을 약 64% 크기로 줄였습니다',
     '⚔ 강철기사(t1)·흑철갑 콘라드(t4)·암살자 벨(d2)·암혈검사 카인(d5) 평타 VFX 수정 — 망치/할퀴기 대신 검 캐릭터에 맞는 교차 참격(vfx_slash)으로 변경 (현재 claw 사용 영웅 0명) · 🗡 비전창 유리(d8)는 마력 구체 대신 비전창(spear)으로 변경'
  ],
   detail:'① 상단 STAGE 배지가 눌리는 버튼임을 알 수 있게 ▾ 를 붙이고, 파밍 상태에 따라 안전 파밍은 🛡️ · 이전 층 고정 파밍은 📍 아이콘을 함께 보여 줍니다. ② 강화(스킬·유물)·파티 영웅 카드의 [+N] 버튼 숫자가 곧 자기 레벨의 15%(최소 +5 · 최대 +10) 스텝이 되고, 그 버튼에 보이는 +N 을 지금 골드로 살 수 있을 때만 🟡 옐로우닷(탭·서브탭·카드 버튼)이 켜집니다. 버튼을 누르면 버튼에 찍힌 data-step 수만큼 정확히 적용되어 표기와 실제 상승량이 100% 일치합니다. 초월 자동 승급의 빨간 점과 2색 동시 표시 규칙은 그대로입니다. ③ [기록 초기화] 를 누르면 우편함 하루 1회 자동 오픈 기록(cg:mailAutoDate)도 함께 지워져, 초기화 직후 재진입 시 미수령 우편함이 출석보다 먼저 다시 열립니다. ④ DPS 측정기 헤더를 실제 8초 이동평균 계산에 맞게 「평균 · 8초」로 고치고, 왼쪽 평균(스테이지 시작부터 누적)과 오른쪽 실시간(최근 8초)의 라벨·바인딩을 확인했습니다. ⑤ 유물 총합의 체력 계산이 철벽의 방패 각성 레벨을 정상 반영하도록 고치고(기존에는 없는 hp 각성 레벨을 참조해 각성 체력이 빠짐), 치피만 최종 배율(×N.NN)로 표시되던 것을 다른 5개처럼 유물 자체 보너스(+%) 기준으로 통일했습니다. ⑥ 뽑기 카드 앞면 이미지의 지연 로딩을 제거해 카드 뒤집기·천장 연출 순간의 빈칸을 없앴습니다. STAGE 배지에서 [안전 파밍] ↔ [이전 층 고정] 을 반복 전환할 때 보스 실패 기록이 없으면 매번 한 층씩 내려가던 버그도 함께 고쳤습니다. ⑦ 영웅 레벨을 역할 슬롯(탱커·딜러·힐러) 3개에 저장하는 슬롯 레벨 승계로 전환했습니다. 새 영웅을 얻어 교체해도 즉시 같은 슬롯 레벨로 싸우고, 기존 세이브는 역할별 보유 영웅 최고 레벨로 안전 마이그레이션되며, 윤회·기록 초기화 시 세 슬롯 모두 Lv 1로 초기화됩니다. 전투 스탯·전투력·총 스탯·파티 카드·보유 영웅·영웅 상세·레벨업 비용이 모두 슬롯 레벨을 따릅니다.'},
  {ver:'v1.0.15j', date:'2026-12-23', title:'첫 5분 온보딩 3종 — 프롤로그 중 전투 일시정지 · 미수령 우편함 먼저 자동 오픈 · 숫자 단위 기본 한글(만·억·조…)', items:[
     '⏸ 프롤로그 중 전투 일시정지 — 최초 진입 프롤로그(인트로)가 열려 있는 동안 영웅·적 공격 타이머, 스킬, 적 스폰, 보스 타이머가 멈추고 [⚔ 전장으로]로 닫으면 즉시 전투가 재개됩니다',
     '🎁 미수령 우편함 먼저 자동 오픈(하루 1회) — 게임에 들어갔을 때 받을 우편이 있으면 출석체크보다 먼저 우편함 모달이 자동으로 열리고, 닫으면(수령 포함) 오늘 출석체크 팝업이 이어서 뜹니다',
     '🔢 숫자 단위 기본값을 한글(만·억·조·경·해·자…극)로 변경 — 설정에서 영문(A·B·C …)을 직접 골라 저장해 둔 경우에는 그대로 영문이 유지됩니다'
  ],
   detail:'첫 5분 온보딩을 다듬었습니다. ① 최초 진입 프롤로그(인트로)가 화면에 떠 있는 동안에는 그 뒤의 전투 루프가 멈춥니다. 영웅·적 공격 타이머, 스킬 쿨타임, 적 스폰, 보스 제한시간이 모두 멈춰 있어 프롤로그를 읽는 사이에 전투가 흘러가지 않고, [⚔ 전장으로]를 누르면 즉시 정상 전투가 재개됩니다. ② 게임에 들어갔을 때 받을 우편이 남아 있으면 출석체크 팝업보다 먼저 우편함 모달이 자동으로 열립니다. 이 자동 오픈은 하루 1회이며(cg:mailAutoDate), 우편함을 닫거나 [모두 받기]로 수령한 뒤 닫으면 오늘 아직 안 받은 출석체크 팝업이 이어서 뜹니다. 이미 오늘 자동으로 열었거나 미수령 우편이 없으면 예전처럼 출석체크만 진행됩니다. ③ 숫자 단위 기본값이 한글(만·억·조·경·해·자…극)로 바뀌었습니다. 설정에서 영문(A·B·C … Z·AA)을 직접 고른 경우에는 그 선택이 그대로 유지됩니다.'},
  {ver:'v1.0.15i', date:'2026-12-23', title:'설정 → 데이터 [🗑️ 기록 초기화] 버튼 복구 · 1슬롯 통합 확인 모달 문구 정리', items:[
     '🗑️ [기록 초기화] 버튼 복구 — ⚙️ 설정 → [데이터] 탭의 📦 세이브 코드 백업 아래에 [🗑️ 기록 초기화] 버튼이 다시 표시됩니다 (1슬롯 통합 때 사라졌던 초기화 진입점)',
     '📝 확인 모달 문구 정리 — 예전 슬롯 1·2·3 안내를 1슬롯 구조에 맞게 「이 기기의 모든 용병 · 유물 · 훈장 기록이 사라지며 되돌릴 수 없습니다」로 바꾸고, Google 클라우드 연동 중이면 [🗑️ 클라우드 데이터 삭제]도 함께 진행해야 완전히 새로 시작된다는 안내를 넣었습니다 (BGM·효과음 설정은 유지)'
  ],
   detail:'⚙️ 설정 → [데이터] 탭의 📦 세이브 코드 백업 섹션 아래에 [🗑️ 기록 초기화] 버튼을 복구했습니다. 1슬롯 통합 이후 사라져 있던 초기화 진입점이며, 누르면 확인 모달이 열리고 [초기화]를 눌러야 실제로 지워집니다. 확인 모달은 예전 슬롯 1(본캐)·슬롯 2·3 안내 대신 「이 기기의 모든 용병 · 유물 · 훈장 기록이 사라지며 되돌릴 수 없습니다.」로 안내하고, Google 클라우드 연동 중이면 [🗑️ 클라우드 데이터 삭제]도 함께 진행해야 완전히 새로 시작된다는 점을 덧붙였습니다. BGM·효과음 설정은 슬롯과 별도의 공용 설정(cg:audio)이라 초기화 뒤에도 유지됩니다.'},
  {ver:'v1.0.15h', date:'2026-12-23', title:'Stage 60+ 단일 균등 곡선(구간 쪼개기 삭제) · 뽑기 화면 전투음 음소거 · BGM 덕킹 · 총 스탯 버튼 정리', items:[
     '⚖️ Stage 60+ 단일 균등 곡선 — Stage 1~60은 기존 밸런스 그대로 두고, 61층부터는 끝까지 하나의 성장 기울기(적 HP ×1.44/층 · 공격력 ×1.41/층)로만 이어집니다. 70층·105층 구간별 보정 상수를 전부 없애 80~90층 급벽도, 후반 폭주도 없습니다 (120·180·240 순환 보스 HP ×30 관문은 유지)',
     '🔇 뽑기 결과 화면 전투 소리 음소거 — 모집 결과 창(1뽑·10연차)이 열려 있는 동안 칼질·피격·폭발·스킬·궁극기·전멸 등 전투 효과음이 100% 꺼집니다. 뽑기 셔플·카드 뒤집기·하프·트럼펫·신화 오케스트라와 버튼 클릭음은 그대로 나고, 창을 닫으면 바로 복구됩니다',
     '🎵 뽑기 화면 BGM 덕킹 — 뽑기 결과 창이 열려 있는 동안 배경음악 볼륨이 30%로 낮아집니다 (새 음원 없이 기존 곡 볼륨만 내림)',
     '📊 [파티] 총 스탯 버튼 정리 — 하단 [📊 총 스탯] 버튼 앞에 잘못 끼어 있던 화살표 아이콘을 제거했습니다'
  ],
   detail:'Stage 1~60 밸런스(첫 벽 34 · Stage 60 1부 관문)는 그대로 두고, Stage 61층부터는 구간별 보정 상수(70층·105층)를 전부 없앴습니다. 61층부터 적 HP는 매 층 정확히 ×1.44, 공격력은 ×1.41의 단일 기울기로 끝까지 이어지며, 120·180·240층처럼 60층마다 등장하는 순환 보스의 HP ×30 관문만 그대로 남습니다. 뽑기 결과 창(1뽑·10연차)이 열려 있는 동안에는 전투 효과음(타격·치명타·스킬·궁극기·보스 광폭화·아군 쓰러짐·전멸·돌파음)이 재생되지 않고 이미 울리던 전투음도 즉시 끊기며, 뽑기 셔플·카드 뒤집기·하프·트럼펫·신화 오케스트라 등 뽑기 소리와 버튼·탭 클릭음은 그대로 납니다. 같은 시간 동안 배경음악은 평소 마스터 게인의 30%로 덕킹되고, 창을 닫으면 즉시 전투 효과음과 배경음악이 원래대로 돌아옵니다. 마지막으로 [파티] 탭 하단의 [📊 총 스탯] 버튼 글자 앞에 잘못 들어가 있던 화살표 아이콘을 정리했습니다.'},
  {ver:'v1.0.15g', date:'2026-12-23', title:'전 구간 밸런스 A안(70+ 스무스 상승) · 자동 안전 파밍(하이브리드) · 강화 15% 알림 점 · 2색 점 동시 표시 · 던전 카운트 실시간 · DPS 평균 확대 · 윤회 특전 안내 · 순환 첫 돌파 보상', items:[
     '⚖️ 전 구간 밸런스 A안 — Stage 1~60(첫 벽 34 · Stage 60 1부 관문)은 그대로 두고, 70층부터 적 HP 성장률을 ×1.335/층 · 105층부터 적 공격력 성장률을 ×1.315/층으로 완만하게 펴서 60~89층의 급벽을 없앴습니다 (120·180·240 순환 보스 HP ×30 게이트는 유지)',
     '🛡 자동 안전 파밍(하이브리드) — 전멸·보스 실패로 더 못 밀 때 자동으로 안전하게 잡히는 가장 높은 층으로 이동해 골드를 꾸준히 모읍니다. 상단 STAGE 배지를 누르면 [안전 파밍 / 이전 층 고정 / 최고 층 도전]을 바로 전환합니다',
     '🔴 [강화] 빨간 점 15% 연동 — 각 스킬·유물 레벨의 15%(최소 +5 · 최대 +10)를 지금 골드로 올릴 수 있으면 빨간 점이 켜지고, 해당 카드의 강화 버튼에도 작은 빨간 점이 함께 붙습니다',
     '🔴🟡 2색 알림 점 동시 표시 — 모집·파티·원정·강화 탭에 빨간 점(할 일)과 금색 점(쿨타임 완료) 룰을 통일하고, 두 조건이 모두 맞으면 덮어쓰지 않고 나란히 표시합니다',
     '⛏ 던전 즉시 입장 횟수 실시간 갱신 — 광고 시청 직후 보석 광산·황금 유적의 [오늘 X / 5회 사용] 문구가 바로 바뀝니다',
     '📊 DPS 측정기 평균 창 확대 — 실시간 창을 3초에서 8초 이동 평균으로 늘려 수치 널뛰기를 줄였습니다',
     '💰 보스 재도달 토스트에 보석 표시 — 윤회 후 다시 돌파한 보스에서 실제 지급되는 보석(+)을 토스트에 함께 표시합니다',
     '🔄 윤회 확인 창 특전 안내 — 현재 훈장 보너스(공격 +20% · 골드 +15% / 개당), 돌파 골드 재지급, 이번 윤회로 해금되는 특전과 다음 순환 특전을 한눈에 보여 줍니다',
     '🎁 제2·제3 순환 첫 돌파 보상 상향 — Stage 60(제2 순환) 첫 돌파 모집권 15장 · Stage 120(제3 순환) 첫 돌파 모집권 20장 (이후 60층마다 +5장)'
  ],
   detail:'Stage 1~60 밸런스는 그대로 두고 70층부터 적 HP 성장률을 층당 ×1.335로, 105층부터 적 공격력 성장률을 층당 ×1.315로 완만하게 펴서 60~89층의 급벽을 없앴습니다. 120·180·240층 순환 보스의 HP ×30 게이트는 그대로라 최종 도달 속도는 유지됩니다. 전멸·보스 실패로 막히면 자동으로 안전하게 잡히는 가장 높은 층으로 이동해 안정적으로 파밍하고, 상단 STAGE 배지를 눌러 안전 파밍 · 이전 층 고정 · 최고 층 도전을 바로 바꿀 수 있습니다. [강화] 빨간 점은 각 스킬·유물의 지금 레벨 × 15%(최소 +5 · 최대 +10)를 현재 골드로 올릴 수 있을 때만 켜지며, 해당 카드의 강화 버튼에도 작은 빨간 점이 붙습니다. 빨간 점과 금색 점은 조건이 둘 다 맞으면 겹치지 않고 나란히 표시됩니다. 던전 즉시 입장의 [오늘 X / 5회 사용] 문구는 광고 시청 직후 바로 갱신됩니다. PIP DPS 측정기의 실시간 평균 창은 8초로 늘려 수치 널뛰기를 줄였고, 윤회 후 보스 재도달 토스트에는 실제 지급된 보석이 함께 표시됩니다. 윤회 확인 창에서는 현재 훈장 보너스, 돌파 골드 재지급, 이번 윤회로 해금되는 특전과 다음 특전을 안내합니다. Stage 60(제2 순환 진입) 첫 돌파 모집권은 15장, Stage 120(제3 순환 진입)은 20장으로 올렸습니다(이후 60층마다 5장씩 추가).'},
  {ver:'v1.0.15f', date:'2026-12-22', title:'우편함 오픈 기념 모집권 50장 · 뽑기 사운드 연출 완성 · 던전 시작 쿨타임 0 · 알림 점 톤 정리', items:[
     '🎁 오픈 베타 기념 우편함 신설 — 상단 🎁 버튼에서 오픈 기념 영웅 모집권 50장을 받습니다 (2027-01-31까지 · 한 번만 수령 · 윤회해도 수령 기록 유지)',
     '🎴 1뽑·10연차 뽑기 사운드 연출 완성 — 1뽑은 카드가 뒤집히는 순간 등급별 소리 한 번(일반·희귀는 새 카드 뒤집기음, 영웅 하프, 전설 트럼펫, 신화 오케스트라), 10연차는 카드 셔플 뒤 영웅 이상만 울리고 높은 등급이 나오면 이전 소리가 겹치지 않고 부드럽게 바뀝니다',
     '🔊 버튼 효과음 볼륨 UP — 클릭·선택·거부·탭 전환·강화·레벨업 버튼 소리를 더 또렷하게 키웠습니다 (전투 타격·스킬·뽑기 팡파레·전멸 소리는 그대로)',
     '⛏ 던전 시작 쿨타임 0 — 새 게임을 시작하자마자 황금 유적·보석 광산을 기다림 없이 바로 1판 체험할 수 있습니다',
     '🔴 2색 알림 점 톤 정리 — 빨간 점은 주황·노랑을 걷어낸 맑은 루비빛, 금색 점은 더 맑고 쨍한 샴페인 골드로 두 색이 또렷하게 구분됩니다'
  ],
   detail:'상단 헤더에 🎁 우편함을 새로 열었습니다. 오픈 베타를 기념해 영웅 모집권 50장을 우편으로 보내 드리며, 2027년 1월 31일까지 한 번만 받을 수 있습니다. 수령 기록은 윤회를 해도, Google 클라우드 저장을 켜도 그대로 유지됩니다. 앞으로 우편 보상은 서버 재배포 없이 추가할 수 있게 만들어 두었습니다. 뽑기 사운드는 1뽑과 10연차를 나눴습니다. 1뽑은 결과 창이 열릴 때 소리가 나지 않고, 카드가 앞면으로 뒤집히는 순간 등급에 맞는 소리 하나만 울립니다 — 일반·희귀는 새로 넣은 카드 뒤집기음, 영웅은 하프, 전설은 트럼펫, 신화는 오케스트라 팡파르입니다. 10연차는 창이 열릴 때 카드 셔플 소리가 먼저 나고, 카드가 하나씩 뒤집힐 때 일반·희귀는 조용히 지나가며 영웅 이상만 소리가 납니다. 신화 팡파르가 울리는 중에는 전설·영웅 소리가 겹치거나 끊지 않고 무시되고, 더 높은 등급이 나오면 이전 소리만 0.05초 부드럽게 줄이며 새 소리로 바꿉니다. 버튼 소리(클릭·선택·거부·탭 전환·강화·레벨업)는 볼륨을 한 단계 키워 누른 느낌이 더 분명해졌습니다. 새 게임을 시작하면 황금 유적과 보석 광산의 시작 쿨타임이 0이라 바로 1판씩 들어갈 수 있습니다. 빨간·금색 알림 점은 주황·노랑 배색을 정리해 맑은 루비빛과 샴페인 골드로 서로 더 또렷하게 구분됩니다.'},
  {ver:'v1.0.15e', date:'2026-12-22', title:'뽑기 등급별 사운드 전면 개편 · 탭 전환음 · 전멸 종소리 · 픽업 버튼음', items:[
     '🎁 뽑기 등급별 효과음 4단 개편 — 일반·희귀는 카드 셔플, 영웅은 하프 글리산도(볼륨을 낮춰 다른 등급과 균형을 맞춤), 전설은 트럼펫 팡파르, 신화는 오케스트라 승전 팡파르 풀버전(10초)으로 등급이 소리만으로 구분됩니다. 신화 카드가 뒤집힐 때 겹치던 소리는 없앴습니다',
     '👆 하단 탭·서브탭 전환음 추가 — 메인 탭과 서브탭을 누를 때마다 짧고 경쾌한 탭 클릭음이 울립니다',
     '🔔 파티 전멸 종소리 추가 — 파티가 전멸하는 순간 9.7초의 웅장한 종소리가 울려 위기를 알립니다',
     '✨ 강화·레벨업 버튼음 교체 — 0.22초 ‘찰랑!’ 버튼음 대신 0.4초 픽업음(「Item Pickup Sound Effect」 원본)으로 두 버튼을 통일했습니다'
  ],
   detail:'뽑기 효과음을 등급별 4단 계단으로 새로 맞췄습니다. 일반·희귀는 카드가 섞이는 셔플 소리, 영웅은 하프가 훑고 내려가는 글리산도 소리(다른 등급과 균형을 맞추기 위해 볼륨을 낮춘 상태), 전설은 트럼펫 팡파르, 신화는 오케스트라 승전 팡파르를 앞 무음만 잘라낸 풀버전(약 10초)으로 듣게 됩니다. 신화 카드가 뒤집히는 순간 따로 울리던 효과음은 없애서, 창을 열 때 오케스트라 팡파르 한 번만 깔끔하게 울립니다. 또 하단 메인 탭과 서브탭을 누를 때 짧은 탭 전환음이 새로 붙었고, 파티가 전멸할 때는 9.7초짜리 긴 종소리(「Colossal Bell Stinger」 원본)가 울립니다. 강화·레벨업 버튼음은 0.4초 픽업음(「Item Pickup Sound Effect」 원본)으로 통일했습니다. 모든 새 소리는 합성 없이 원본 한 가지 음원을 그대로 다듬어(앞뒤 무음 트림 + 볼륨 정규화 · 클리핑 0) 넣었습니다.'},
  {ver:'v1.0.15d', date:'2026-12-22', title:'전설 등장 · 아군 쓰러짐 전용 효과음 — 브라스 팡파르 · 낙하 충격음', items:[
     '🎺 전설 등장 효과음 교체 — 전설 영웅이 나올 때 울리는 팡파르를 합성음 대신 트럼펫·브라스가 힘차게 울려 퍼지는 「Success Fanfare Trumpets」 원본 음원으로 바꿨습니다 (합성·믹싱 없이 원본 그대로 · 3.6초)',
     '⬇️ 아군 쓰러짐 전용 효과음 추가 — 전투에서 탱커·딜러·힐러가 쓰러지는 순간 묵직한 낙하 충격음이 울려 위태로운 순간을 소리로 바로 알 수 있습니다 (0.25초 쿨다운으로 연타 방지)'
  ],
   detail:'전설 영웅이 등장할 때의 팡파르를 합성음에서 Pixabay의 「Success Fanfare Trumpets」 원본 음원으로 교체했습니다. 합성이나 레이어 추가 없이 원본 그대로에 음량만 맞춘 브라스 팡파르라 전설을 뽑았을 때의 기대감이 한층 커집니다. 또 탱커·딜러·힐러가 전투에서 쓰러질 때 전용 효과음(「Character Fall Impact」 원본)이 울려, 부분 전멸로 이어질 수 있는 급한 순간을 소리만 듣고도 알 수 있습니다. 효과음 스프라이트는 슬롯 사이 무음 간격을 0.15초로 넓혀 겹치지 않게 정리했고, 강화·레벨업 ‘찰랑!’ 버튼음을 비롯한 다른 효과음은 그대로입니다.'},
  {ver:'v1.0.15c', date:'2026-12-22', title:'윤회 역체감 해결 — 돌파 골드 재지급 · 훈장 효율 상향 · 짧은 강화음 · 강화 알림 점 +10', items:[
     '⚖️ 윤회 후 역체감 해결 — 윤회 훈장 1개당 효율을 공격력 +12% → +20%, 골드 +8% → +15%로 올리고, 이미 돌파한 5·10·15… 스테이지를 윤회 후 다시 돌파하면 돌파 골드 보상을 100% 다시 받습니다 (보석·모집권은 최초 1회만)',
     '💰 재도달 토스트 — 윤회 후 다시 도달한 돌파 보상은 챕터 대보스여도 모달 없이 “💰 Stage N 돌파 골드 +…” 한 줄 토스트로 가볍게 받습니다',
     '🔔 [강화] 빨간 점 조건 변경 — 지금 보유 골드로 [+10] 강화를 한 번에 올릴 수 있는 스킬·유물이 있을 때만 빨간 점이 켜집니다 (영웅 1레벨업 비용 비교 제거)',
     '🎵 강화·레벨업 버튼음 교체 — 쨍한 고음 차임 대신 가볍고 경쾌한 코인/보석 ‘찰랑!’ 버튼음(0.22초)으로 바꿔 연타해도 귀가 편합니다',
     '⛏ 던전 즉시 입장 횟수 분리 — 보석 광산·황금 유적의 즉시 입장 광고 횟수를 각각 하루 5회로 따로 셉니다 (카드마다 오늘 N / 5회 사용 · 빨간 점도 각자)'
  ],
   detail:'윤회 직후 0회차보다 성장이 느껴지던 역체감을 고쳤습니다. 누적 훈장 1개당 영구 배율을 공격력 +20%·골드 +15%로 상향해 Stage 30 첫 윤회(훈장 4개)만으로 공격력 ×1.80·골드 ×1.60이 붙습니다. 또 윤회로 회차가 되감긴 뒤 이미 최초 돌파했던 5·10·15… 스테이지에 다시 도달하면 돌파 골드(일반 몹 60마리분·챕터 대보스 100마리분 × 골드 배율)를 회차마다 100% 다시 지급합니다(보석·모집권은 최초 1회만, 회차 내 중복 수령 방지). 재도달 보상은 챕터 대보스라도 모달 없이 한 줄 토스트로 표시됩니다. [강화] 탭과 스킬·유물 서브탭의 빨간 점은 영웅 1레벨업 비용 비교 대신, 현재 골드로 [+10] 강화를 한 번에 살 수 있는 항목이 있을 때만 켜집니다. 강화·레벨업 효과음은 0.55초짜리 고음 크리스탈 차임(‘띠리링’)에서 가볍고 경쾌한 코인/보석 ‘찰랑!’ 버튼음(0.22초)으로 바꿔 연타해도 귀가 편하고 버튼을 누른 느낌이 나도록 했습니다. 던전 즉시 입장 보상 횟수는 보석 광산과 황금 유적이 각각 하루 5회로 분리되어, 한쪽을 다 써도 다른 쪽 즉시 입장은 그대로 남습니다(빨간 점·버튼 표시도 카드별로 따릅니다).'},
  {ver:'v1.0.15b', date:'2026-12-22', title:'던전 티어 선택 · 총 스탯 · 강화 사운드 통일 · 2색 알림 점 · 무료 모집 즉시 지급', items:[
     '⚔ 던전 티어 선택 — 보석 광산·황금 유적 카드의 Tier 옆 < > 버튼으로 낮은·높은 티어를 골라 입장합니다. 보상 미리보기와 실제 입장 티어가 함께 바뀌고, 최고 티어를 깼을 때만 다음 Tier가 해금됩니다',
     '📊 [파티 → 출전] 총 스탯 — 최종 공격력·체력·DPS·골드 배율·치명타·공격 속도·방치 효율과 출처별 + / × 내역을 한눈에 보여 주는 모달을 추가했습니다',
     '🔔 2색 알림 점 — 빨간 점(할 일: 광고 모집·원정 특성·즉시 입장·싼 강화)과 금색 점(쿨타임 준비: 무료 모집·보석 광산·황금 유적)을 구분했습니다',
     '🎁 무료 모집 즉시 지급 — 5분마다 무료 모집을 누르면 결과 창 없이 토스트로 바로 받고, 등급 색과 전설·신화 전용 효과음으로 알려 줍니다',
     '🔊 사운드 개편 — 영웅·스킬·유물 레벨업을 맑은 “띠리링” 차임으로 통일하고, 전설 등장 전용 황금 화음 팡파레를 새로 만들었습니다',
     '💬 공지 탭 건의·버그 제보 안내 · 출석체크 보상 숫자 표시 · 타이틀 버전 표시 등 자잘한 정리를 반영했습니다'
  ],
   detail:'던전 카드의 Tier 옆 < > 버튼으로 선택 티어를 내리고 올릴 수 있게 했습니다. 보상 미리보기와 실제 입장 티어가 선택 티어를 따르고, 최고 해금 티어를 처치했을 때만 다음 Tier가 열립니다. [파티 → 출전]의 [📊 총 스탯] 모달은 실제 전투 공식으로 최종 공격력·체력·초당 피해·골드 배율·치명타·공격 속도·방치 효율과 출처별 합연산·곱연산 내역을 보여 줍니다. 알림 점은 빨간 점(해야 할 일)과 금색 점(쿨타임이 끝난 무료 보상)으로 나뉩니다. 무료 모집은 결과 창 없이 한 줄 토스트로 즉시 지급되며, 토스트의 등급·영웅명이 등급 색으로 빛납니다. 영웅·스킬·유물 레벨업 소리는 깡통 소리를 뺀 맑은 차임으로 통일했고, 전설이 최고 등급으로 나오면 신화 아래 체급의 황금 화음 팡파레가 울립니다. 공지 탭 맨 위에는 건의·버그 제보 안내 카드를, 7일 출석체크 카드에는 보상 숫자를, 타이틀 화면 아래에는 버전 표시를 넣었습니다.'},
  {ver:'v1.0.15', date:'2026-12-22', title:'원정 탭 안정화 · PC 레벨업 글자 겹침 수정 · 뽑기 화면 정리', items:[
     '🛡 원정 탭 전환 안정화 — 아이폰 홈 화면 앱에서 원정 탭을 누르면 화면이 검게 날아가고 타이틀 화면으로 튕기던 문제를 고쳤습니다. 한 번 그린 원정 화면은 다시 만들지 않고 숫자만 갱신합니다',
     '🖥 PC 레벨업 비용 글자 겹침 수정 — 파티 카드·영웅 상세의 [+1] [+10] [+50] [+N] 버튼에서 골드 비용 숫자가 두 겹으로 겹쳐 보이던 문제를 고쳤습니다',
     '🎴 PC 모집 결과 화면 정리 — 신화 카드의 천장 배지가 카드 설명 글자와 겹치지 않게 옮기고, 100회 천장 발동 안내 줄과 카드 사이에 여유를 줬습니다',
     '🧭 패치노트 정리 — 자잘한 핫픽스까지 쪼개져 있던 업데이트 노트를 5묶음으로 짧고 읽기 쉽게 정리했습니다',
     '🛠 데브(테스트) 서버 아이콘 — 테스트 서버 앱 아이콘에 DEV 표시를 넣어 본 서버와 구분했습니다'
  ],
   detail:'iOS 홈 화면 앱에서 원정 탭으로 넘어가는 순간 화면이 검게 비고 타이틀 화면으로 강제 리로드되던 문제를 고쳤습니다. 원정 화면을 탭을 오갈 때마다 통째로 다시 그리지 않고, 한 번 그린 화면을 재사용하며 숫자·문구만 바꾸도록 정리했고, 아이폰 저전력 모드에서는 원정 탭의 무거운 장식 효과를 가볍게 표시합니다. PC 파티 카드 레벨업 버튼의 골드 비용 숫자가 두 겹으로 겹쳐 보이던 표시 오류도 고쳤습니다. PC 모집 결과에서는 신화 카드의 천장 배지가 카드 설명과 겹치지 않게 옮기고 천장 발동 안내 줄의 여백을 넓혔습니다. 자잘하게 나뉘어 있던 패치노트는 다섯 묶음으로 정리했습니다.'},
  {ver:'v1.0.14', date:'2026-12-22', title:'배경·뽑기·버튼 정리', items:[
     '🛡 구역 전환 안정화 — 구역이 바뀌는 순간 iOS에서 강제 리로드(튕김)되던 문제를 막았습니다. 아레나 배경 8장을 미리 준비해 두고 현재 구역 배경만 전환합니다',
     '🔧 파티 카드 [+N] 버튼 중복 수정 — [+1] 버튼과 똑같이 +1로 보이던 버튼이 이제 [+2]처럼 의미 있는 단위로 동작합니다',
     '💜 영혼 파편 보유량 팝업 제목에 헤더와 같은 보라색 파편 아이콘을 넣었습니다',
     '📱 모바일 뽑기(10연차) 화면 비율 정리 — 리본·확률 칩·카드를 살짝 키워 상~중단에 균형 있게 배치했습니다'
  ],
   detail:'아레나 배경 8장을 미리 자리 잡아 두고 현재 구역 배경만 부드럽게 전환해, Stage 160 → 161처럼 구역이 바뀌는 순간의 iOS 강제 리로드를 막았습니다. 파티 카드·영웅 상세·궁극기·유물의 적응형 [+N] 버튼은 [+1]과 겹치지 않는 +2 보정으로 동작합니다. 영혼 파편 팝업 제목은 보라색 파편 아이콘으로 바꿨고, 모바일 고급 모집 10연차 화면은 리본·카드 크기와 세로 배치를 다듬었습니다(하단 천장 게이지·버튼 영역은 그대로).'},
  {ver:'v1.0.11~v1.0.13', date:'2026-12-22', title:'이벤트·3탭·파편 팝업·아이폰 최적화', items:[
     '🎉 오픈베타 한시 이벤트 — 오프라인 방치 보상 100% 적용 중(평소 80%). 5분 이상 비운 뒤 돌아오면 수령 창에 이벤트 배지가 표시됩니다',
     '📜 [공지 | 이벤트 | 패치노트] 3탭 · 상단 파편 칸을 누르면 일반·희귀·영웅·전설·신화 5등급 보유량 팝업이 열립니다',
     '🛡 전멸해도 스테이지가 계속 내려가던 문제 수정 — 보스 실패 때만 1회 후퇴하고 일반 스테이지는 제자리에서 부활합니다',
     '🍎 아이폰 튕김 대책 — 피격 섬광·무거운 효과를 가볍게 정리하고, 데미지 숫자·적 이미지를 재사용합니다. 백그라운드 복귀 뒤 전투 속도가 빨라지던 문제도 고쳤습니다',
     '🏕 오프라인 방치 보상 안전 지급 — 보상 창을 여는 순간 보상을 먼저 지급해 창이 닫혀도 사라지지 않습니다. 모바일 Safari 배너 위치도 정리했습니다',
     '🩺 데브(테스트) 서버 오류 기록을 본 서버와 분리 저장 · 원정 특성 ‘모집의 인연’ 문구를 일반(골드) 모집 할인으로 명확히 표기'
  ],
   detail:'오픈베타 기념 한시 이벤트로 오프라인 방치 보상이 100%(평소 80%)로 운영 중입니다. 공지·패치노트 모달은 [공지 | 이벤트 | 패치노트] 3탭으로 나뉘고, 상단 파편 칸을 누르면 등급별 영혼 파편 보유량 팝업이 열립니다. 보스 실패 외의 전멸에서는 스테이지가 내려가지 않습니다. 아이폰 튕김 대책으로 피격 섬광·무거운 효과를 줄이고 데미지 숫자·적 이미지를 재사용했으며, 오프라인 보상은 창을 여는 순간 먼저 지급됩니다.'},
  {ver:'v1.0.9~v1.0.10', date:'2026-12-22', title:'아이폰 홈 화면 앱 화면 정리 · 자동 최신 동기화', items:[
     '🚨 아이폰 홈 화면 앱 하단 버튼·배너 잘림 수정 — 타이틀·뽑기 버튼과 광고 배너가 화면 끝에서 잘리거나 깜빡이던 문제를 고쳤습니다',
     '☁️ 클라우드 저장 — 진행도가 높은 쪽을 자동으로 최신 유지하고, 밀려난 기록 1건은 [⏪ 직전 기록 복구]로 되돌립니다. [☁️ 지금 동기화] 버튼 추가',
     '📱 모바일 일반 웹 하단 배너가 소개 글을 가리지 않게 정리 · 상단 상태바·다이내믹 아일랜드 아래로 버튼과 금테 프레임 정리',
     '⏸ [자동 중지] 버튼 폭 고정 · 반투명 토스트 · 버전 표기 정리 · 백그라운드 종료와 플레이 중 튕김 구분 기록'
  ],
   detail:'아이폰 홈 화면 앱에서 화면 높이를 실제 보이는 높이로 고정해 하단 버튼·배너 잘림을 해결했습니다. 클라우드 저장은 진행도가 높은 쪽을 자동으로 최신 유지하고 직전 기록 1건을 되돌릴 수 있습니다. 모바일 일반 웹의 하단 배너는 문서 흐름으로 옮겨 소개 글을 가리지 않게 했습니다.'},
  {ver:'v1.0.1~v1.0.8', date:'2026-12-20', title:'오픈 베타 초기 개편', items:[
     '🎴 시즌2 1차 개편 — 10연차 카드깡 연출, 등급별 영혼 파편 5종, 7일 순환 출석체크, 100회 천장',
     '🛡 전투 리뉴얼 — 다크 판타지 GUI, 무기별 캔버스 이펙트, 23종 효과음, 파티 시너지 15종, PIP 딜미터기',
     '⚔ 던전 개편 — 보석 광산·황금 유적 10분 쿨타임, 13초 자동 미니 전투, 던전 전용 배경 2종, 보석 광산 보상 선형 개편',
     '💾 세이브 1슬롯 통합 · 숫자 단위 A·B·C(설정에서 한글 전환) · BGM·효과음 음량 슬라이더 · 세이브 코드 백업',
     '📜 공지·패치노트 · 건의·버그 제보 · 개인정보처리방침 · 초보자 도움말 추가 · 초반 잡몹 HP 30% 감량과 기본 골드 상향',
     '🩺 익명 오류·튕김 진단 도입 — 개인정보 없이 오류·비정상 종료만 익명으로 기록해 더 빠르게 고칩니다'
  ],
   detail:'오픈 베타 초기 개편을 묶었습니다. 시즌2 1차로 10연차 카드깡 연출·등급별 영혼 파편·7일 출석체크·100회 천장이 들어왔고, 다크 판타지 GUI와 캔버스 VFX·효과음 23종·파티 시너지 15종·PIP 딜미터기로 전투 연출을 새로 단장했습니다. 던전은 10분 쿨타임·13초 자동 미니 전투·전용 배경 2종으로 개편했고, 세이브 1슬롯 통합·A·B·C 숫자 단위·음량 슬라이더·익명 오류 진단이 추가되었습니다.'}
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
  {id:'pull', name:'모집의 인연',stat:'일반(골드) 모집 비용 감소',per:0.03, base:2, grow:1.70, maxLv:15, cap:0.45},
  {id:'crit', name:'냉철한 눈',  stat:'치명타 피해',   per:0.06, base:2, grow:1.70, maxLv:15}
];
var TALENT_BY_ID = {};
TALENTS.forEach(function(t){ TALENT_BY_ID[t.id] = t; });
