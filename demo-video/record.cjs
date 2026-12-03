// Record real-motion demo: live site, paste -> verdict, demo chips, invalid input.
// Playwright video capture = actual browser session, not static images.
const { chromium } = require('/home/hatch/workspace/kiroween/tombstone-tasks/node_modules/playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    recordVideo: { dir: 'demo-video/raw', size: { width: 1280, height: 900 } },
  });
  const page = await ctx.newPage();
  const RISKY = '2Ym3QkbXGEZSLDSERE6zCuar6fMCHTzvmw2He3MSL1s9';
  const INVALID = 'not-an-address-12345678901234567890';

  await page.goto('http://localhost:3101/', { waitUntil: 'networkidle' });
  await sleep(3000); // title + empty state

  // Scene 2: paste risky address (typed visibly, then auto verdict)
  await page.click('#wallet-input');
  await page.type('#wallet-input', RISKY, { delay: 35 });
  await page.waitForSelector('.health-num', { timeout: 30000 });
  await sleep(2000);
  await page.mouse.wheel(0, 350); // show positions table
  await sleep(4000);
  await page.mouse.wheel(0, -350);
  await sleep(1000);

  // Scene 3: healthy demo chip, one tap
  await page.click('.demo-healthy');
  await page.waitForFunction(() => document.querySelector('.health-num')?.textContent?.trim().startsWith('99'), null, { timeout: 30000 });
  await sleep(2000);
  await page.mouse.wheel(0, 350);
  await sleep(3500);
  await page.mouse.wheel(0, -350);
  await sleep(1000);

  // Scene 4: invalid address -> clear error
  await page.fill('#wallet-input', INVALID);
  await page.waitForSelector('.error-box', { timeout: 30000 });
  await sleep(3000);

  await ctx.close();
  await browser.close();
  console.log('recording done');
  process.exit(0);
})();
