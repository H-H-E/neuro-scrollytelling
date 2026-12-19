/* Regenerates the painted plates (seeded brush painters) into img/plates/.
   Then convert to WebP (committed assets):
     python3 -c "from PIL import Image; ..."  — see README.md
   Usage:  node tools/gen-plates.js   (serves repo at localhost:8123 first)
   Requires playwright + a chromium; see README. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BROWSER = process.env.CHROME_BIN || '/tmp/chromium/chromium.bin';
const ENV = { ...process.env, LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH || '' };
const URL = process.env.GEN_URL || 'http://localhost:8123/tools/gen-plates.html';

(async () => {
  const browser = await chromium.launch({ executablePath: BROWSER, env: ENV, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  for (const id of ['g-hero', 'g-neuron', 'g-integration', 'g-reflex']) {
    await page.evaluate(i => document.getElementById(i).scrollIntoView({ block: 'center' }), id);
    await page.waitForTimeout(2500);
  }
  const data = await page.evaluate(() => {
    const out = {};
    [['hero', 'g-hero'], ['neuron', 'g-neuron'], ['integration', 'g-integration'], ['reflex', 'g-reflex']].forEach(([k, id]) => {
      const cv = document.getElementById(id).querySelector('canvas');
      if (!cv) { out[k] = null; return; }
      /* upscale 2x through a 2D canvas for crisper delivery */
      const up = document.createElement('canvas');
      up.width = cv.width * 2; up.height = cv.height * 2;
      const ctx = up.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cv, 0, 0, up.width, up.height);
      out[k] = up.toDataURL('image/png');
    });
    return out;
  });
  const dir = path.join(__dirname, '..', 'img', 'plates');
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(data)) {
    if (!v) { console.log('MISSING:', k); continue; }
    const b64 = v.split(',')[1];
    fs.writeFileSync(path.join(dir, k + '.png'), Buffer.from(b64, 'base64'));
    console.log('wrote', k + '.png');
  }
  await browser.close();
})();
