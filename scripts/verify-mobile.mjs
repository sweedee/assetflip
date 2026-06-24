import { chromium, devices } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5185/';
const iphone = devices['iPhone 13'];

const browser = await chromium.launch();
const context = await browser.newContext({ ...iphone });
const page = await context.newPage();

const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('#fps-stat');
await page.waitForTimeout(600);

const viewport = page.viewportSize();
const guiVisible = await page.evaluate(() => {
  const gui = document.querySelector('.lil-gui.lil-root');
  return gui ? getComputedStyle(gui).display !== 'none' : false;
});
const canvasTouchAction = await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).touchAction);
const btnBox = await page.evaluate(() => {
  const el = document.querySelector('.picker-btn');
  const r = el.getBoundingClientRect();
  return { width: r.width, height: r.height };
});

console.log('Viewport:', viewport);
console.log('lil-gui visible on mobile (should be false):', guiVisible);
console.log('canvas touch-action (should be none):', canvasTouchAction);
console.log('picker button size:', btnBox);

await page.screenshot({ path: 'scripts/mobile-initial.png' });

// Drag gesture (pointer events unify mouse/touch, so this exercises the same code path touch input would).
const center = { x: viewport.width / 2, y: viewport.height * 0.62 };
await page.mouse.move(center.x, center.y);
await page.mouse.down();
await page.mouse.move(center.x, center.y + 130, { steps: 12 });
await page.waitForTimeout(80);
await page.mouse.up();

await page.waitForFunction(() => {
  const el = document.querySelector('#result-stat');
  return el && el.textContent && el.textContent.length > 0;
}, { timeout: 10000 });

console.log('Result:', await page.textContent('#result-stat'));
await page.screenshot({ path: 'scripts/mobile-result.png' });
console.log('Console errors:', errors.length ? errors : 'none');

await browser.close();
process.exit(errors.length ? 1 : 0);
