import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5184/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('#fps-stat');
await page.waitForTimeout(800);
await page.screenshot({ path: 'scripts/phase2-initial.png' });

// Switch to a glass ball so we can check the shatter FX path too.
await page.click('[data-shape="ball"]');
await page.click('[data-material="glass"]');
await page.waitForTimeout(200);
await page.screenshot({ path: 'scripts/phase2-asset-selected.png' });

// A strong upward+forward drag aimed toward the hoop/coins area.
const center = { x: 640, y: 500 };
await page.mouse.move(center.x, center.y);
await page.mouse.down();
await page.mouse.move(center.x - 40, center.y + 200, { steps: 12 });
await page.waitForTimeout(100);
await page.mouse.up();

await page.waitForTimeout(600);
await page.screenshot({ path: 'scripts/phase2-airborne.png' });

await page.waitForFunction(() => {
  const el = document.querySelector('#result-stat');
  return el && el.textContent && el.textContent.length > 0;
}, { timeout: 10000 });

const resultText = await page.textContent('#result-stat');
const scoreText = await page.textContent('#score-stat');
const highScoreText = await page.textContent('#highscore-stat');
await page.screenshot({ path: 'scripts/phase2-result.png' });

console.log('Score:', scoreText);
console.log('High score:', highScoreText);
console.log('Result:', resultText);
console.log('Console errors:', errors.length ? errors : 'none');

await browser.close();
process.exit(errors.length ? 1 : 0);
