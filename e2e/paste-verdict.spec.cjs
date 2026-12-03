// Playwright E2E: paste -> verdict appears (no button), demo chips, invalid input error.
const { chromium } = require('/home/hatch/workspace/kiroween/tombstone-tasks/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const results = [];
  const BASE = 'http://localhost:3101';
  const RISKY = '2Ym3QkbXGEZSLDSERE6zCuar6fMCHTzvmw2He3MSL1s9';
  const HEALTHY = '9qJW4iQ425Bz9DRHTRBtXUs4cd68XTJoFYN9xmF9my7n';

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'e2e/01-idle.png' });

  // Test 1: paste risky address -> verdict 48 appears automatically
  await page.fill('#wallet-input', RISKY);
  await page.waitForSelector('.health-num', { timeout: 30000 });
  const health1 = await page.textContent('.health-num');
  const verdict1 = await page.textContent('.verdict');
  results.push(['paste risky -> health', (health1 || '').trim(), 'verdict:', (verdict1 || '').trim()]);
  await page.screenshot({ path: 'e2e/02-risky.png' });

  // Test 2: click healthy demo chip -> verdict 99
  await page.click('.demo-healthy');
  await page.waitForFunction(() => document.querySelector('.health-num')?.textContent?.trim().startsWith('99'), null, { timeout: 30000 });
  const health2 = await page.textContent('.health-num');
  const verdict2 = await page.textContent('.verdict');
  results.push(['healthy chip -> health', (health2 || '').trim(), 'verdict:', (verdict2 || '').trim()]);
  await page.screenshot({ path: 'e2e/03-healthy.png' });

  // Test 3: click risky demo chip -> verdict 48 again
  await page.click('.demo-risky');
  await page.waitForFunction(() => document.querySelector('.health-num')?.textContent?.trim().startsWith('48'), null, { timeout: 30000 });
  results.push(['risky chip -> health', (await page.textContent('.health-num') || '').trim()]);
  await page.screenshot({ path: 'e2e/04-risky-chip.png' });

  // Test 4: invalid address -> clear error
  await page.fill('#wallet-input', 'not-an-address-12345678901234567890');
  await page.waitForSelector('.error-box', { timeout: 30000 });
  results.push(['invalid -> error', (await page.textContent('.error-box') || '').trim()]);
  await page.screenshot({ path: 'e2e/05-invalid.png' });

  // Test 5: no "Check" button exists
  const buttons = await page.$$eval('button', els => els.map(e => e.textContent.trim()));
  results.push(['buttons on page', JSON.stringify(buttons)]);

  console.log('=== E2E RESULTS ===');
  results.forEach(r => console.log(r.join(' ')));
  await browser.close();
  process.exit(0);
})();
