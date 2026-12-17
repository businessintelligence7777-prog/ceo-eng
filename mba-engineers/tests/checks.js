const { chromium } = require('playwright');
const fs = require('fs');
const NEW = 'http://localhost:8801/ar/mba-engineers/index.html', OLD = 'http://localhost:8802/index.html';
(async () => {
  const html = fs.readFileSync('/home/user/ceo-eng/mba-engineers/site/ar/mba-engineers/index.html', 'utf8');
  const bad = ['معتمد', 'معترف به', 'معادلة', 'accredited', 'recognised', 'recognized'];
  console.log('forbidden words:', bad.map((w) => [w, (html.match(new RegExp(w, 'gi')) || []).length]).filter((x) => x[1]).length ? 'FOUND' : '0 matches');
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const q = ld[0].mainEntity;
  console.log('JSON-LD: valid JSON,', ld[0]['@type'], q.length, 'questions; any bracket:', q.some((x) => /\[|\]/.test(x.name + x.acceptedAnswer.text)));
  const oldHtml = fs.readFileSync('/home/user/ceo-eng/mba-engineers/source/index.html', 'utf8');
  const ldOld = oldHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  console.log('JSON-LD identical to source:', ldOld === html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const headSame = ['<title>', 'name="description"', 'og:type', 'og:locale', 'og:title', 'og:description'].every((k) => { const a = oldHtml.split('\n').find((l) => l.includes(k)); return html.includes(a); });
  console.log('title/description/OG identical:', headSame);
  console.log('FAQ <details> in source HTML:', (html.match(/<details/g) || []).length);
  const browser = await chromium.launch();
  const texts = {};
  for (const [k, u] of [['old', OLD], ['new', NEW]]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.route(/supabase\.co/, (r) => r.fulfill({ status: 200, body: '{}' }));
    await p.goto(u); texts[k] = await p.evaluate(() => document.body.innerText + '\n' + [...document.querySelectorAll('[alt]')].map((e) => e.alt).join('|') + '\n' + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join('|') + '\n' + [...document.querySelectorAll('[hidden]')].map((e) => e.textContent).join('|'));
    if (k === 'new') {
      // keyboard: tab through everything, record focus ring
      const seen = [];
      for (let i = 0; i < 40; i++) {
        await p.keyboard.press('Tab');
        const info = await p.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return { el: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.name ? '[' + e.name + ']' : '') + (e.tagName === 'SUMMARY' || e.tagName === 'A' ? ' ' + e.textContent.trim().slice(0, 25) : ''), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 ? cs.outlineWidth + ' ' + cs.outlineColor : 'NONE' }; });
        if (seen.length && seen[0].el === info.el) break;
        seen.push(info);
      }
      console.log('keyboard stops:', seen.length, 'without ring:', seen.filter((s) => s.ring === 'NONE').map((s) => s.el));
      console.log(seen.map((s) => s.el).join('  |  '));
    }
    await p.close();
  }
  console.log('visible text identical to source:', texts.old === texts.new);
  await browser.close();
})();
