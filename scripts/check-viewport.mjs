// Run with the local server active: node scripts/check-viewport.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const BASE = process.env.VIEWPORT_TEST_URL || 'http://127.0.0.1:8000/';
const OUT = 'tmp/shots/viewport-recurrence';
const options = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'msedge' };
const browser = await chromium.launch({ ...options, headless: true, args: ['--enable-unsafe-swiftshader'] });
const result = {};
await mkdir(OUT, { recursive: true });

function inspectViewport() {
  const canvas = document.getElementById('scene-canvas');
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const probe = document.createElement('canvas');
  probe.width = probe.height = 8;
  const ctx = probe.getContext('2d');
  ctx.drawImage(canvas, 0, 0, 8, 8);
  const pixels = ctx.getImageData(0, 0, 8, 8).data;
  const visible = pixels.reduce((n, value, i) => n + (i % 4 === 3 && value > 0 && pixels[i - 3] + pixels[i - 2] + pixels[i - 1] > 10 ? 1 : 0), 0);
  return {
    viewport: [innerWidth, innerHeight], canvas: [rect.width, rect.height], buffer: [canvas.width, canvas.height],
    devicePixelRatio, suppressed: window.__testSuppressed, visible, errors: window.__gameErrors,
  };
}

async function verify(page, width, height, ratio = 1) {
  await page.waitForFunction(({ width, height, ratio }) => {
    const canvas = document.getElementById('scene-canvas');
    return canvas && canvas.width === Math.floor(width * ratio) && canvas.height === Math.floor(height * ratio);
  }, { width, height, ratio }, { timeout: 15000 });
  const snapshot = await page.evaluate(inspectViewport);
  assert.deepEqual(snapshot.viewport, [width, height]);
  assert.deepEqual(snapshot.canvas, [width, height]);
  assert.ok(snapshot.visible > 24, 'canvas should contain a rendered image, not just the correct buffer size');
  assert.deepEqual(snapshot.errors, []);
  return snapshot;
}

try {
  for (const mode of ['game', 'film', 'viewer']) {
    const context = await browser.newContext({ viewport: { width: 932, height: 754 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.addInitScript(() => {
      window.__testSuppressed = 0;
      window.__testSkipResize = false;
      window.addEventListener('resize', (event) => {
        if (!window.__testSkipResize) return;
        window.__testSuppressed++;
        event.stopImmediatePropagation();
      }, true);
    });
    const query = mode === 'game' ? '?new=1' : mode === 'film' ? '?mode=film&t=60' : '?mode=viewer';
    await page.goto(new URL(query, BASE).href, { waitUntil: 'domcontentloaded' });
    await page.locator(mode === 'game' ? '#hud-top' : '#page-home').waitFor({ timeout: 60000 });
    await page.waitForFunction(() => window.sceneReady());
    if (mode === 'game') await page.evaluate(() => window.__game.setSpeed(0));
    if (mode === 'film') await page.keyboard.press('Space');
    await verify(page, 932, 754);
    if (mode === 'game') {
      result.normal = [];
      for (const [width, height] of [[1280, 820], [1024, 700], [1540, 920]]) {
        await page.setViewportSize({ width, height });
        result.normal.push(await verify(page, width, height));
      }
    }
    await page.evaluate(() => { window.__testSkipResize = true; });
    await page.setViewportSize({ width: 1912, height: 1080 });
    result[mode] = await verify(page, 1912, 1080);
    assert.ok(result[mode].suppressed > 0, 'the resize notification must actually be blocked');
    if (mode === 'game') {
      const button = (name) => page.getByRole('button', { name, exact: true });
      await button('主页').click();
      await button('继续').waitFor();
      await page.setViewportSize({ width: 1420, height: 860 });
      await button('继续').click();
      result.resume = await verify(page, 1420, 860);
      await button('设置').click();
      await page.locator('#setting-quality').selectOption('low');
      await button('关闭设置').click();
      result.low = await verify(page, 1420, 860, 0.75);
      const client = await context.newCDPSession(page);
      await client.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1.25, mobile: false });
      result.density = await verify(page, 1200, 800, 0.75);
      assert.equal(result.density.devicePixelRatio, 1.25);
      await page.screenshot({ path: `${OUT}/02-after.png`, timeout: 25000 });
    }
    assert.deepEqual(pageErrors, []);
    await context.close();
  }
  await writeFile(`${OUT}/02-after.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
