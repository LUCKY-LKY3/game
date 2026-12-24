// Renders the select-screen / HUD portraits from the 3D fighters. Needs the dist server on :4173.
// node scripts/portraits.cjs   (then python composites the warm backdrop: see bottom)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const OUT = path.join(__dirname, '../src/assets/images'), TMP = fs.mkdtempSync('/tmp/port-');
const F = [['fady', 0, 0.42, 'smirk', '#C98A3A'], ['saf', 1, 0.36, 'smirk', '#D9A02E'], ['jav', 2, 0.3, 'none', '#5C7F54'], ['jam', 3, 0.45, 'grit', '#B5342C'], ['chet', 4, 0.4, 'none', '#4C6A92'], ['immy', 5, 0.38, 'smirk', '#7A3E8A'],
  ['boss_sam', 6, 0.3, 'none', '#3E6B1E'], ['boss_mirchi', 7, 0.35, 'none', '#B5380F'], ['boss_bhim', 8, 0.3, 'none', '#3A3F4A'], ['boss_bagula', 9, 0.35, 'none', '#4A5A62'], ['boss_mooch', 10, 0.35, 'none', '#7E0F14']]
  .filter((f) => process.argv.length < 3 || process.argv.slice(2).includes(f[0])); // node scripts/portraits.cjs [names...];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(F.map(async ([n, i, yaw, expr]) => {
    const p = await b.newPage({ viewport: { width: 640, height: 800 } });
    await p.goto(`http://localhost:4173/?headlab&port&hq&only=${i}&yaw=${yaw}&sz=640,800&action=idle&t=0.6${expr === 'none' ? '' : '&expr=' + expr}`);
    await p.waitForFunction(() => window.__labRigs, null, { timeout: 60000 });
    await p.waitForTimeout(3500);
    const url = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
    fs.writeFileSync(`${TMP}/${n}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }));
  await b.close();
  cp.execFileSync('python3', ['-c', `
from PIL import Image, ImageFilter
import numpy as np
for n, col in ${JSON.stringify(F.map((f) => [f[0], f[4]]))}:
    im = Image.open('${TMP}/%s.png' % n).convert('RGBA'); W, H = im.size
    c = np.array([int(col[i:i+2], 16) for i in (1, 3, 5)], float); y, x = np.mgrid[0:H, 0:W]
    r = np.hypot((x - W * .5) / W, (y - H * .36) / H); a = np.arctan2(y - H * .36, x - W * .5)
    g = np.clip(1.25 - 1.5 * r, .16, 1)[..., None] * (1 + .16 * (np.sin(a * 14) > 0))[..., None]   # comic sun rays
    bg = Image.fromarray(np.clip(c * g, 0, 255).astype('uint8')).convert('RGBA')
    glow = im.split()[3].filter(ImageFilter.GaussianBlur(14)); bg.paste(Image.new('RGBA', im.size, (20, 10, 6, 255)), (0, 0), glow.point(lambda v: int(v * .55)))
    bg.alpha_composite(im); bg.convert('RGB').resize((480, 600), Image.LANCZOS).save('${OUT}/portrait_%s.jpg' % n, quality=86)
`]);
})();
