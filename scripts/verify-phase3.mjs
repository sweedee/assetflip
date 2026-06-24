import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5185/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });

const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('#fps-stat');
await page.waitForTimeout(600);

// Open the fusion workbench
await page.click('#fuse-btn');
await page.waitForSelector('#workbench-panel', { state: 'visible' });
console.log('Workbench opened:', await page.isVisible('#workbench-panel'));

// Build a deliberately asymmetric, multi-material fused asset:
// metal brick base, then a metal ball stacked up (heavy top), then a wood brick to the side.
await page.click('[data-wb-material="metal"]');
await page.click('[data-wb-shape="ball"]');
await page.click('[data-wb-dir="0"]'); // + Up
await page.click('[data-wb-shape="brick"]');
await page.click('[data-wb-material="wood"]');
await page.click('[data-wb-dir="3"]'); // + Right
console.log('Part count after building:', await page.textContent('#wb-count'));

await page.screenshot({ path: 'scripts/phase3-workbench.png' });

// Weld it and take it into the level
await page.click('#wb-apply');
await page.waitForSelector('#workbench-panel', { state: 'hidden' });
console.log('Result after apply:', await page.textContent('#result-stat'));

// Now flip the fused asset
const cx = 550, cy = 520;
await page.mouse.move(cx, cy);
await page.mouse.down();
await page.mouse.move(cx, cy + 150, { steps: 12 });
await page.waitForTimeout(80);
await page.mouse.up();

await page.waitForFunction(() => {
  const el = document.querySelector('#result-stat');
  return el && el.textContent && el.textContent.includes('pts');
}, { timeout: 15000 });

console.log('Flip result:', await page.textContent('#result-stat'));
console.log('Score:', await page.textContent('#score-stat'));
await page.screenshot({ path: 'scripts/phase3-flip.png' });
console.log('Console errors:', errors.length ? errors : 'none');

await browser.close();
process.exit(errors.length ? 1 : 0);
