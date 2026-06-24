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
await page.waitForTimeout(2500); // let the box fall and settle, fps counter populate

await page.screenshot({ path: 'scripts/phase0-screenshot.png' });
const fpsText = await page.textContent('#fps-stat');

console.log('FPS readout:', fpsText);
console.log('Console errors:', errors.length ? errors : 'none');

await browser.close();
process.exit(errors.length ? 1 : 0);
