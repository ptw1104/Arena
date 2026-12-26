// Offline only. No browser profile, cloud login, network, or real save.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../js/45-rank.js'), 'utf8');

function device(store = new Map()) {
  const requests = [];
  const window = {
    localStorage: {
      getItem: k => store.get(k) ?? null,
      setItem: (k,v) => store.set(k,String(v)),
      removeItem: k => store.delete(k)
    },
    addEventListener() {},
    fetch: async (url, options) => {
      requests.push({url, options});
      return {ok:true, json:async () => ({ok:true,rows:[]})};
    }
  };
  vm.runInNewContext(source, {
    window, document:{readyState:'loading', addEventListener(){},querySelector(){return null}},
    location:{protocol:'https:', hostname:'crimson-arena-dev.pages.dev'},
    navigator:{onLine:true}, setTimeout:()=>1, clearTimeout(){}
  });
  return {rank:window.caRank, requests};
}

test('guest identity survives restart and stays separate across devices', () => {
  const store = new Map();
  const id = device(store).rank.state().uid;
  assert.match(id,/^[a-f0-9]{24}$/);
  assert.equal(device(store).rank.state().uid,id);
  assert.notEqual(device().rank.state().uid,id);
});

test('guest best survives rebirth, reload and a smaller score', () => {
  const store = new Map();
  device(store).rank.recordChanged({maxStage:90,mile:93,lifetimeMaxStage:120});
  const {rank} = device(store);
  rank.recordChanged({stage:1,maxStage:1,rebirths:4});
  assert.equal(rank.payload().maxStage,120);
  assert.equal(rank.payload().maxRebirth,4);
  assert.equal(device(store).rank.state().best,120);
  assert.equal(device().rank.state().best,0);
});

test('DEV guard prevents a real submission even without webdriver', () => {
  const {rank,requests} = device();
  rank.recordChanged({stage:2});
  assert.equal(rank.allowed(),false);
  rank.flush();
  assert.equal(requests.length,0);
});

test('legacy guest nickname and cooldown survive restart on the same device', () => {
  const id = 'u-0123456789abcdef01234567';
  const store = new Map([['cg:uid',id],['cg:rank-nick','QA'],['cg:rank-last:'+id,'12345']]);
  const {rank} = device(store);
  assert.equal(rank.state().uid,id);
  assert.equal(rank.state().nick,'QA');
  assert.equal(rank.state().last,12345);
  assert.equal(device().rank.state().last,0);
});
