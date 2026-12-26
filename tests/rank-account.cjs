// Offline only (#1434 계정 랭킹 통합 — 클라이언트 45-rank.js 단위 테스트).
//   실행: node --test tests/rank-account.cjs
//   실제 브라우저 · 네트워크 · 로그인 · 실제 세이브 없음. 52-cloud.js(CA_CLOUD) 는 가짜 대역으로 바꾼다.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../js/45-rank.js'), 'utf8');

const tick = () => new Promise((r) => setImmediate(r));
async function ticks(n = 6) { for (let i = 0; i < n; i++) await tick(); }

/* 가짜 기기 1대 + 가짜 CA_CLOUD(52-cloud.js 대역) + fetch 기록 */
function device(opts = {}) {
  const store = opts.store || new Map();
  const requests = [];
  const timers = new Map();
  let tid = 1;
  const cloud = opts.cloud || null;   /* { state:{linked,valid,sub,...}, token, credential } */
  const respond = (url, options) => {
    if (opts.respond) return opts.respond(url, options, requests);
    if (options && options.method === 'POST') return { status: 200, body: { ok: true, saved: true, rank: 1, entry: { nick: 'QA', maxStage: 1, maxRebirth: 0, updatedAt: 1 } } };
    return { status: 200, body: { ok: true, board: [], me: null } };
  };
  const window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    },
    addEventListener() {},
    fetch: async (url, options) => {
      requests.push({ url, options, body: options && options.body ? JSON.parse(options.body) : null });
      const r = (opts.deferred && opts.deferred(url, options)) || respond(url, options);
      return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body };
    }
  };
  if (cloud) {
    window.CA_CLOUD = { state: () => cloud.state };
  }
  if (opts.testFlag) window.__CA_RANK_TEST = true;
  const ctx = {
    window,
    document: { readyState: 'loading', addEventListener() {}, querySelector() { return null; } },
    location: { protocol: 'https:', hostname: opts.hostname || 'crimson-arena-rpg.pages.dev' },
    navigator: { onLine: true },
    setTimeout: (fn, ms) => { const id = tid++; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    console
  };
  if (cloud) {
    ctx.caCloudAuthToken = () => (cloud.state.linked && cloud.state.valid ? (cloud.token || '') : '');
    ctx.caCloudAuthBody = (b) => {
      const o = Object.assign({}, b);
      if (cloud.credential) o.credential = cloud.credential;
      if (cloud.token) o.sessionToken = cloud.token;
      return o;
    };
    ctx.caCloudStoreSession = (d) => { (cloud.sessionStored = cloud.sessionStored || []).push(d); };
    ctx.caCloudAuthExpiredReset = () => {
      cloud.expiredReset = (cloud.expiredReset || 0) + 1;
      if (cloud.onExpired) cloud.onExpired();
    };
  }
  vm.runInNewContext(source, ctx);
  return { rank: window.caRank, requests, store, timers, cloud, window };
}

function acctCloud(sub, token) {
  return { state: { linked: true, valid: true, sub, checkPending: false, pending: false, busy: false, hold: false }, token: token || ('tok-' + sub) };
}

test('계정 모드: 서버 검증 토큰으로 조회·저장하고 기기 uid 는 승계 후보로만 보낸다', async () => {
  const cloud = acctCloud('sub-A', 'tok-A');
  const d = device({ cloud });
  assert.equal(d.rank.state().mode, 'account');
  const acct = d.rank.state().acct;
  assert.match(acct, /^[0-9a-f]{8}$/);
  d.rank.recordChanged({ maxStage: 120, lifetimeMaxStage: 120, rebirths: 3, stage: 120 });
  assert.equal(d.timers.size, 1, '1.8초 디바운스 예약');
  d.rank.flush();                       // → 닉네임 확인 GET(서버 me 없음) → 이어서 POST
  await ticks();
  const post = d.requests.find((r) => r.options && r.options.method === 'POST');
  assert.ok(post, 'POST 요청 있음');
  assert.equal(post.options.headers.Authorization, 'Bearer tok-A');
  assert.equal(post.body.uid, d.store.get('cg:uid'), '기기 익명 uid 를 함께 보낸다(승계 후보)');
  assert.equal(post.body.nick, '용사-' + acct.slice(-4), '계정 닉네임이 없으면 기본 닉(계정 해시 4자)');
  assert.equal(post.body.maxStage, 120); assert.equal(post.body.maxRebirth, 3);
  assert.equal(post.body.sessionToken, 'tok-A', '인증 본문 포함(caCloudAuthBody)');
  assert.equal(d.rank.state().dirty, false);
  // GET 은 uid 를 붙이지 않고 Authorization 으로 조회
  d.rank.refresh();
  await ticks();
  const get = d.requests.filter((r) => !r.options || r.options.method !== 'POST').pop();
  assert.equal(get.url.indexOf('uid='), -1, '계정 GET 은 ?uid= 를 붙이지 않는다');
  assert.equal(get.options.headers.Authorization, 'Bearer tok-A');
});

test('같은 계정 두 기기: acct 해시가 같고 저장 키도 계정별로 분리된다(기기 uid 는 다름)', async () => {
  const s1 = new Map(); const s2 = new Map();
  const d1 = device({ cloud: acctCloud('sub-A', 'tok-A'), store: s1 });
  const d2 = device({ cloud: acctCloud('sub-A', 'tok-A'), store: s2 });
  assert.notEqual(d1.store.get('cg:uid'), d2.store.get('cg:uid'), '기기 uid 는 서로 다르다');
  assert.equal(d1.rank.state().acct, d2.rank.state().acct, '계정 해시는 같다');
  for (const d of [d1, d2]) {
    d.rank.recordChanged({ maxStage: 60, rebirths: 1 });
    d.rank.flush();
  }
  await ticks();
  const p1 = d1.requests.find((r) => r.options.method === 'POST');
  const p2 = d2.requests.find((r) => r.options.method === 'POST');
  assert.equal(p1.options.headers.Authorization, 'Bearer tok-A');
  assert.equal(p2.options.headers.Authorization, 'Bearer tok-A');
  assert.notEqual(p1.body.uid, p2.body.uid, '기기 uid 는 서로 다르지만 서버는 같은 계정 키로 저장');
  const acct = d1.rank.state().acct;
  assert.ok(s1.has('cg:rank-last@a' + acct) || d1.rank.state().last > 0, '쿨다운 키가 계정별');
  assert.ok(s2.has('cg:rank-best@a' + acct), '최고층 키가 계정별');
  assert.equal(s1.has('cg:rank-last:' + s1.get('cg:uid')), false, '게스트 쿨다운 키를 쓰지 않는다');
});

test('계정 전환(A→B): 닉네임·쿨다운·최고층·캐시가 즉시 분리된다', async () => {
  const store = new Map();
  store.set('cg:rank-nick', '게스트닉');
  const cloud = acctCloud('sub-A', 'tok-A');
  const d = device({ cloud, store });
  const acctA = d.rank.state().acct;
  store.set('cg:rank-nick@a' + acctA, 'A닉');
  store.set('cg:rank-last@a' + acctA, '12345');
  store.set('cg:rank-best@a' + acctA, '200');
  d.rank.identityChanged();
  assert.equal(d.rank.state().nick, 'A닉');
  assert.equal(d.rank.state().last, 12345);
  assert.equal(d.rank.state().best, 200);
  // 같은 기기에서 B 로 전환
  cloud.state.sub = 'sub-B'; cloud.token = 'tok-B';
  d.rank.identityChanged();
  const st = d.rank.state();
  assert.notEqual(st.acct, acctA);
  assert.equal(st.mode, 'account');
  assert.equal(st.nick, '게스트닉', '기기에 저장된 계정 닉네임이 없으면 게스트 닉네임 후보(기본값 아님)');
  assert.equal(st.last, 0, 'A 의 쿨다운이 섞이지 않는다');
  assert.equal(st.best, 0, 'A 의 최고층이 섞이지 않는다');
  assert.equal(st.hasCache, false, 'A 의 조회 캐시가 남지 않는다');
  assert.equal(st.dirty, false, 'A 의 예약 제출이 남지 않는다');
  assert.equal(d.timers.size, 0, 'A 의 디바운스 타이머가 취소된다');
});

test('로그아웃: 게스트(cg:uid) 정체성으로 돌아가고 게스트 키·쿨다운이 보인다', async () => {
  const store = new Map();
  const cloud = acctCloud('sub-A', 'tok-A');
  const d = device({ cloud, store });
  const uid = d.rank.state().uid;
  store.set('cg:uid', uid);
  store.set('cg:rank-nick', '게스트닉');
  store.set('cg:rank-last:' + uid, '777');
  d.rank.identityChanged();
  assert.equal(d.rank.state().nick, 'A닉'.length ? d.rank.state().nick : '');
  cloud.state = { linked: false, valid: false, sub: '', checkPending: false, pending: false, busy: false, hold: false };
  d.rank.identityChanged();
  const st = d.rank.state();
  assert.equal(st.mode, 'guest');
  assert.equal(st.uid, uid);
  assert.equal(st.nick, '게스트닉');
  assert.equal(st.last, 777);
  assert.equal(st.hasCache, false);
});

test('세션 만료(pending): 게스트로 저장하지 않고 제출을 보류한다', async () => {
  const cloud = { state: { linked: true, valid: false, sub: 'sub-A', checkPending: false, pending: false, busy: false, hold: false }, token: 'tok-A' };
  const d = device({ cloud });
  assert.equal(d.rank.state().mode, 'pending');
  d.rank.recordChanged({ maxStage: 50 });
  d.rank.flush();
  await ticks();
  assert.equal(d.requests.length, 0, 'pending 상태에서는 아무 것도 보내지 않는다(게스트 저장 금지)');
  assert.equal(d.rank.state().dirty, true);
  assert.ok(d.rank.state().last === 0, '게스트 쿨다운 키에 기록하지 않는다');
  assert.ok(d.timers.size >= 1, '보류 후 재시도 예약');
});

test('클라우드 세이브 확인 중(checkPending/hold): 초기 기록을 먼저 올리지 않는다', async () => {
  const cloud = acctCloud('sub-A', 'tok-A');
  cloud.state.checkPending = true;
  const d = device({ cloud });
  d.rank.recordChanged({ maxStage: 50 });
  d.rank.flush();
  await ticks();
  assert.equal(d.requests.length, 0);
  cloud.state.checkPending = false;
  d.rank.flush();
  await ticks();
  assert.ok(d.requests.some((r) => r.options.method === 'POST'), '확인이 끝난 뒤 POST');
});

test('서버 401: 인증 해제(pending)로 바꾸고 게스트로 저장하지 않는다', async () => {
  const cloud = acctCloud('sub-A', 'tok-A');
  const d = device({ cloud, respond: () => ({ status: 401, body: { ok: false, code: 'session_expired', msg: '만료' } }) });
  // 52-cloud.js 실제 동작: caCloudAuthExpiredReset() → 자체 인증 비우고 → 랭킹 정체성 재적용
  cloud.onExpired = () => {
    cloud.state = { linked: true, valid: false, sub: 'sub-A', checkPending: false, pending: false, busy: false, hold: false };
    d.rank.identityChanged();
  };
  d.rank.recordChanged({ maxStage: 50 });
  d.rank.flush();
  await ticks();
  assert.equal(cloud.expiredReset, 1, '세션 만료 처리 호출');
  assert.equal(d.rank.state().mode, 'pending');
  assert.equal(d.requests.filter((r) => r.options.method === 'POST').length, 0, '게스트 POST 없음');
  // 만료 후 새 기록이 들어와도 게스트로 보내지 않는다(보류만)
  d.rank.recordChanged({ maxStage: 60 });
  d.rank.flush();
  await ticks();
  assert.equal(d.requests.filter((r) => r.options.method === 'POST').length, 0);
  assert.equal(d.rank.state().dirty, true);
});

test('계정 전환 시 늦게 도착한 이전 계정 응답은 무시된다', async () => {
  const cloud = acctCloud('sub-A', 'tok-A');
  let release;
  const gate = new Promise((r) => { release = r; });
  const d = device({
    cloud,
    deferred: (url, options) => {
      if (options && options.method === 'POST') return null;
      return null;
    },
    respond: () => ({ status: 200, body: { ok: true, board: [], me: null } })
  });
  // fetch 를 지연 응답으로 바꿔 끼운다
  const origFetch = d.window.fetch;
  d.window.fetch = async (url, options) => {
    d.requests.push({ url, options, body: options && options.body ? JSON.parse(options.body) : null });
    if (options && options.method === 'POST') { await gate; return { ok: true, status: 200, json: async () => ({ ok: true, saved: true, rank: 1, entry: { nick: 'A닉', maxStage: 50, maxRebirth: 0, updatedAt: 1 } }) }; }
    return origFetch(url, options);
  };
  d.rank.recordChanged({ maxStage: 50 });
  d.rank.flush();               // 닉 확인 GET → POST(대기)
  await ticks();
  assert.ok(d.requests.some((r) => r.options.method === 'POST'), 'A POST 대기 중');
  // B 로 전환
  cloud.state.sub = 'sub-B'; cloud.token = 'tok-B';
  d.rank.identityChanged();
  const after = d.rank.state();
  assert.equal(after.dirty, false); assert.equal(after.busy, false); assert.equal(after.hasCache, false);
  release();
  await ticks();
  assert.equal(d.rank.state().dirty, false, 'A 의 늦은 응답이 B 상태를 바꾸지 않는다');
  assert.equal(d.rank.state().hasCache, false);
  assert.equal(d.rank.state().acct, after.acct);
});

test('계정 닉네임: 로컬에 없으면 서버 me.nick 을 이어받아 저장하고 그 닉으로 제출한다', async () => {
  const store = new Map([['cg:rank-nick', '일루']]);
  const cloud = acctCloud('sub-A', 'tok-A');
  const d = device({
    cloud, store,
    respond: (url, options) => {
      if (options && options.method === 'POST') return { status: 200, body: { ok: true, saved: true, rank: 1, entry: { nick: '일루', maxStage: 215, maxRebirth: 27, updatedAt: 1 } } };
      return { status: 200, body: { ok: true, board: [], me: { rank: 1, nick: '일루', maxStage: 215, maxRebirth: 27, updatedAt: 1 } } };
    }
  });
  const acct = d.rank.state().acct;
  assert.equal(d.rank.state().nickHeld, true);
  d.rank.recordChanged({ maxStage: 215, rebirths: 27 });
  d.rank.flush();
  await ticks();
  assert.equal(store.get('cg:rank-nick@a' + acct), '일루', '서버 닉네임을 계정 닉 키에 저장');
  const post = d.requests.find((r) => r.options.method === 'POST');
  assert.equal(post.body.nick, '일루', '기본 닉으로 덮어쓰지 않는다');
});

test('게스트 모드 회귀: Authorization 없음 · GET ?uid= · POST body.uid', async () => {
  const d = device();
  assert.equal(d.rank.state().mode, 'guest');
  d.rank.recordChanged({ maxStage: 10 });
  d.rank.flush();
  await ticks();
  const post = d.requests.find((r) => r.options.method === 'POST');
  assert.ok(post);
  assert.equal(post.options.headers.Authorization, undefined);
  assert.equal(post.body.uid, d.rank.state().uid);
  assert.equal(d.rank.state().nick, '용사-' + d.rank.state().uid.slice(0, 4));
  d.rank.refresh();
  await ticks();
  const get = d.requests.filter((r) => (!r.options || r.options.method !== 'POST')).pop();
  assert.ok(get.url.indexOf('?uid=' + d.rank.state().uid) >= 0);
});

test('호스트별 엔드포인트: DEV 서버는 격리 DEV Worker, 본서버·기타 호스트는 운영 Worker', () => {
  assert.ok(device({ hostname: 'crimson-arena-dev.pages.dev' }).rank.config.API.indexOf('crimson-arena-sync-dev.bret1104.workers.dev') >= 0);
  const prod = device({ hostname: 'crimson-arena-rpg.pages.dev' }).rank.config.API;
  assert.equal(prod, 'https://crimson-arena-sync.bret1104.workers.dev/rank');
  assert.equal(device({ hostname: 'ptw1104.github.io' }).rank.config.API, prod);
});
