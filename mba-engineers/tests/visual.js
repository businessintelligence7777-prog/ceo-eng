// Visual + layout checks: new page vs original, at 1440 and 390.
const { chromium } = require('playwright');
const { PNG } = require('pngjs');
const fs = require('fs');
const OUT = process.argv[2];
const NEW = 'http://localhost:8801/ar/mba-engineers/index.html';
const OLD = 'http://localhost:8802/index.html';

function diff(a, b) {
  const A = PNG.sync.read(a), B = PNG.sync.read(b);
  if (A.width !== B.width || A.height !== B.height) return { sizeA: [A.width, A.height], sizeB: [B.width, B.height] };
  let n = 0;
  for (let i = 0; i < A.data.length; i += 4) {
    if (Math.abs(A.data[i] - B.data[i]) > 8 || Math.abs(A.data[i + 1] - B.data[i + 1]) > 8 || Math.abs(A.data[i + 2] - B.data[i + 2]) > 8) n++;
  }
  return { size: [A.width, A.height], differentPixels: n };
}

(async () => {
  const browser = await chromium.launch();
  for (const w of [1440, 390]) {
    const shots = {};
    for (const [label, url] of [['old', OLD], ['new', NEW]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w === 1440 ? 900 : 844 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.route(/supabase\.co|script\.google/, (r) => r.fulfill({ status: 200, body: '{"ok":true}', headers: { 'access-control-allow-origin': '*' } }));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      shots[label] = await page.screenshot({ fullPage: true });
      fs.writeFileSync(`${OUT}/${label}-${w}.png`, shots[label]);
      if (label === 'new') {
        const info = await page.evaluate(() => {
          const sticky = document.querySelector('.sticky'), cs = getComputedStyle(sticky), form = document.getElementById('form').getBoundingClientRect();
          return {
            horizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
            scrollWidth: document.documentElement.scrollWidth,
            stickyDisplay: cs.display, stickyPosition: cs.position, stickyBottom: cs.bottom,
            formTop: Math.round(form.top), formBottom: Math.round(form.bottom), viewportH: window.innerHeight,
            fontsLoaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight),
          };
        });
        console.log(w, JSON.stringify(info));
      }
      await ctx.close();
    }
    console.log(w, 'old vs new', JSON.stringify(diff(shots.old, shots.new)));
  }
  await browser.close();
})();
