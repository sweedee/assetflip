import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5184/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));

async function drag(dx, dy) {
  const center = { x: 640, y: 500 };
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + dx, center.y + dy, { steps: 12 });
  await page.waitForTimeout(80);
  await page.mouse.up();
}

async function waitForResult() {
  await page.waitForFunction(() => {
    const el = document.querySelector('#result-stat');
    return el && el.textContent && el.textContent.length > 0;
  }, { timeout: 10000 });
  const result = await page.textContent('#result-stat');
  const score = await page.textContent('#score-stat');
  const highScore = await page.textContent('#highscore-stat');
  await page.waitForTimeout(1500); // let it reset before the next flip
  return { result, score, highScore };
}

await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('#fps-stat');
await page.waitForTimeout(500);

// 1) Glass ball, hard hit -> shatter, and verify the high-score bug is fixed (50 should now persist).
await page.click('[data-shape="ball"]');
await page.click('[data-material="glass"]');
await page.waitForTimeout(150);
await drag(-40, 200);
console.log('1) glass shatter:', await waitForResult());

// 2) Rubber brick, gentle flip -> should land (not shatter) and bounce/upright info should show.
await page.click('[data-shape="brick"]');
await page.click('[data-material="rubber"]');
await page.waitForTimeout(150);
await drag(0, 140);
console.log('2) rubber flip:', await waitForResult());

// 3) Metal can, hard hit -> should dent visually (no shatter), still lands normally.
await page.click('[data-shape="can"]');
await page.click('[data-material="metal"]');
await page.waitForTimeout(150);
await drag(-30, 220);
console.log('3) metal flip:', await waitForResult());

console.log('Console errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
