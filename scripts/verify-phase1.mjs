import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5183/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('#fps-stat');
await page.waitForTimeout(800); // let the flipper settle into 'ready' resting on the ground

await page.screenshot({ path: 'scripts/phase1-before.png' });

// Perform an actual slingshot drag: press, drag back-and-down, release.
const center = { x: 640, y: 450 };
await page.mouse.move(center.x, center.y);
await page.mouse.down();
await page.mouse.move(center.x - 80, center.y + 160, { steps: 12 });
await page.waitForTimeout(150);
await page.screenshot({ path: 'scripts/phase1-mid-drag.png' });
await page.mouse.up();

await page.waitForTimeout(400);
await page.screenshot({ path: 'scripts/phase1-airborne.png' });

// Wait for it to land + settle + the result text to populate + auto-reset.
await page.waitForFunction(() => {
  const el = document.querySelector('#result-stat');
  return el && el.textContent && el.textContent.length > 0;
}, { timeout: 10000 });

const resultText = await page.textContent('#result-stat');
const scoreText = await page.textContent('#score-stat');
await page.screenshot({ path: 'scripts/phase1-result.png' });

console.log('Score:', scoreText);
console.log('Result:', resultText);
console.log('Console errors:', errors.length ? errors : 'none');

await browser.close();
process.exit(errors.length ? 1 : 0);
