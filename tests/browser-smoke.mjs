import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const tempDir = await mkdtemp(join(tmpdir(), 'kratel-browser-smoke-'));
const dbPath = join(tempDir, 'smoke.db');
const server = spawn(join(root, 'kratel'), [
  '--db', dbPath,
  '--no-browser',
  '--port', '0',
], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });

let serverOutput = '';
server.stdout.setEncoding('utf8');
server.stderr.setEncoding('utf8');
server.stdout.on('data', (chunk) => { serverOutput += chunk; });
server.stderr.on('data', (chunk) => { serverOutput += chunk; });

async function waitForServer() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Kratel exited before starting:\n${serverOutput}`);
    }

    const urlMatch = /Local UI\s*:\s*(http:\/\/\S+)/.exec(serverOutput);
    if (urlMatch) {
      try {
        const response = await fetch(new URL('/api/v1/health', urlMatch[1]));
        if (response.ok) return urlMatch[1];
      } catch {
        // The listener may not be accepting requests yet.
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Kratel did not start in time:\n${serverOutput}`);
}

let browser;
try {
  const appUrl = await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(appUrl);
  await page.locator('.setup-guide').waitFor();
  await page.locator('#dash-start-stockin-btn').click();
  await page.locator('.mode-pill[data-mode="IN"].active').waitFor();
  assert.equal(
    await page.locator('#scan-code-input').evaluate((input) => input === document.activeElement),
    true
  );
  await page.locator('#dash-go-csv-btn').click();

  await page.locator('#csv-sample-btn').click();
  const mapper = page.locator('#csv-mapper-section');
  await mapper.locator('#csv-dry-run-btn').waitFor();
  await mapper.locator('#csv-dry-run-btn').click();
  await mapper.getByText('Dry-Run Validation Preview (Zero DB Changes Made)').waitFor();
  assert.match(await mapper.innerText(), /Created:\s*2/);

  await mapper.locator('#csv-commit-btn').click();
  await page.getByText(/CSV Import Committed/).waitFor();

  await page.locator('#scan-code-input').fill('869000881001');
  await page.locator('#scan-qty-input').fill('1');
  const scanResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/api/v1/scan') &&
    response.request().method() === 'POST'
  );
  await page.locator('#scan-submit-btn').click();
  const scanResponse = await scanResponsePromise;
  assert.equal(scanResponse.status(), 200);

  const scanResult = await scanResponse.json();
  assert.equal(scanResult.action, 'MOVEMENT_RECORDED');
  assert.equal(scanResult.mode, 'IN');
  assert.equal(scanResult.transaction.tx_type, 'IN');
  assert.equal(await page.locator('#scan-code-input').inputValue(), '');

  const dashboardResponse = await page.request.get(new URL('/api/v1/dashboard', appUrl).href);
  assert.equal(dashboardResponse.status(), 200);
  const dashboard = await dashboardResponse.json();
  assert.ok(dashboard.recent_transactions.some((tx) => tx.id === scanResult.transaction.id));

  await page.locator('.nav-tab[data-view="dashboard"]').click();
  await page.locator('.kpi-grid').waitFor();
  assert.equal(await page.locator('.setup-guide').count(), 0);

  await page.locator('.nav-tab[data-view="locations"]').click();
  await page.locator('.location-label-preview svg').waitFor();
  const [labelBounds, summaryBounds, svgBounds] = await Promise.all([
    page.locator('.location-label-preview').boundingBox(),
    page.locator('.location-summary').boundingBox(),
    page.locator('.location-label-preview svg').boundingBox(),
  ]);
  assert.ok(labelBounds && summaryBounds && svgBounds);
  assert.ok(
    svgBounds.x + svgBounds.width <= labelBounds.x + labelBounds.width + 1,
    'location QR label should fit its preview'
  );
  assert.ok(
    summaryBounds.x >= labelBounds.x + labelBounds.width,
    'location summary should not overlap the QR label'
  );

  await page.locator('.nav-tab[data-view="system"]').click();
  await page.locator('[data-sys-tab="webhooks"]').click();
  const lanQR = page.locator('.lan-join-qr');
  await lanQR.waitFor();
  await page.locator('#theme-toggle-btn').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  const [qrFrameBounds, qrBounds, detailsBounds] = await Promise.all([
    lanQR.boundingBox(),
    lanQR.locator('svg').boundingBox(),
    page.locator('.lan-join-details').boundingBox(),
  ]);
  assert.ok(qrFrameBounds && qrBounds && detailsBounds);
  assert.ok(
    qrBounds.x >= qrFrameBounds.x + 7 &&
      qrBounds.x + qrBounds.width <= qrFrameBounds.x + qrFrameBounds.width - 7,
    'LAN QR should fit inside its white scan surface in dark mode'
  );
  assert.ok(
    qrFrameBounds.x + qrFrameBounds.width <= detailsBounds.x + 1 ||
      detailsBounds.x + detailsBounds.width <= qrFrameBounds.x + 1 ||
      qrFrameBounds.y + qrFrameBounds.height <= detailsBounds.y + 1 ||
      detailsBounds.y + detailsBounds.height <= qrFrameBounds.y + 1,
    'LAN QR and connection details should not overlap'
  );
  assert.match(await page.locator('#sys-tab-body').innerText(), /kratel --lan --tls-auto/);

  assert.deepEqual(pageErrors, []);

  console.log('Browser smoke test passed: onboarding, CSV import, stock-in scan, and QR layouts.');
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        server.kill('SIGKILL');
        resolve();
      }, 5000);
      server.once('exit', () => {
        clearTimeout(timeout);
        resolve();
      });
      server.kill('SIGTERM');
    });
  }
  await rm(tempDir, { recursive: true, force: true });
}
