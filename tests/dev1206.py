"""Isolated release smoke test. Only allow static DEV reads."""
from playwright.sync_api import sync_playwright
from concurrent.futures import ThreadPoolExecutor
from subprocess import check_output
import re
from urllib.parse import urlsplit

url = 'https://crimson-arena-dev.pages.dev/'
def fetch(path):
    return check_output(['curl','-fsS','--max-time','20', url+path])
html = fetch('')
paths = re.findall(r'(?:src|href)="((?:js/[^"]+|style.css[^"]*))"', html.decode())
with ThreadPoolExecutor(8) as pool:
    files = dict(zip(paths, pool.map(fetch, paths)))
files[''] = html
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(service_workers='block')
    def route(r):
        path = urlsplit(r.request.url).path
        key = r.request.url[len(url):]
        if r.request.method == 'GET' and r.request.url.startswith(url) and key in files:
            mime = 'text/javascript' if path.endswith('.js') else 'text/css' if key else 'text/html'
            return r.fulfill(body=files[key], content_type=mime+'; charset=utf-8')
        r.abort()
    page.route('**/*', route)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    assert not errors, errors
    results = page.evaluate("""() => {
      const ok = {};
      S.gold=1e249; S.gems=100000;
      ok.ults=ULTS.every(u=>{S.ults[u.id]=9998;return upUlt(u.id,1).ok && !upUlt(u.id,1).ok});
      ok.relics=RELICS.filter(r=>r.awaken).every(r=>{S.relics[r.id]=9998;return buyRelic(r.id,1).ok && !buyRelic(r.id,1).ok});
      ok.draw=_pullGem10Draw().length===10;
      const id=Object.keys(S.heroes.owned).find(k=>S.heroes.owned[k] && potentialEligible(k).length);
      const lv=heroLv(id);
      ok.hero=doLevelUp(id,1).ok && heroLv(id)===lv+1;
      const g=S.gems, p=potentialAct(id,{type:'roll'});
      ok.potential=p.ok && p.cost>0 && S.gems===g-p.cost;
      const before=S.gems, reward=Math.ceil(dungeonRewardPreview('gem').gems*gemMul());
      ok.mine=runGemMine().ok;
      if(ok.mine){finishDungeon(true,false);ok.mine=S.gems-before===reward}
      const code=caCloudBundleCode();
      ok.bundle=!CA_CLOUD.state().linked && !!caCloudCodeSig(code) && parseSaveBundle(code).ok;
      return ok;
    }""")
    print(results)
    page.reload()
    assert page.evaluate("""() => ULTS.every(u=>S.ults[u.id]===9999) &&
        RELICS.filter(r=>r.awaken).every(r=>S.relics[r.id]===9999) &&
        Object.keys(S.potential).length>0""")
    assert not errors, errors
    assert all(results.values())
    browser.close()
