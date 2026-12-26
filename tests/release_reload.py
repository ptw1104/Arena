"""Run from repository root with playwright and chromium installed."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), Quiet) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(service_workers='block')
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    assert not errors, errors
    assert page.evaluate("""() => ULTS.every(u => ultCostTotal(u.id,9998)<1e250 &&
      ultAffordableWithGold(u.id,1e250)===9998) &&
      RELICS.filter(r=>r.awaken).every(r=>relicCostTotal(r.id,9999)<1e250)""")
    assert page.evaluate("""() => {
      renderRelics();
      return RELICS.filter(r => r.awaken).every(r => {
        const label = () => document.getElementById('rlLv-' + r.id).textContent;
        if (label() !== 'Lv 0/9999') return false;
        for (const lv of [299, 300, 301, 9999]) {
          S.relics[r.id] = lv;
          patchRelicCard(r.id);
          if (label() !== 'Lv ' + lv + '/9999') return false;
          renderRelics();
          if (label() !== 'Lv ' + lv + '/9999') return false;
        }
        return true;
      });
    }""")
    for lv in (1301, 9999, 10000):
        assert page.evaluate("""lv => {
          ULTS.forEach(u=>S.ults[u.id]=lv);
          RELICS.filter(r=>r.awaken).forEach(r=>S.relics[r.id]=lv);
          return saveGame('test');
        }""", lv)
        page.reload()
        levels = page.evaluate("""() => [...ULTS.map(u=>S.ults[u.id]),
            ...RELICS.filter(r=>r.awaken).map(r=>S.relics[r.id])]""")
        assert levels == [min(lv,9999)] * 5, levels
        assert not errors, errors
        print(lv, levels)
    browser.close()
    server.shutdown()
