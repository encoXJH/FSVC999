// scripts/shot.mjs — 截图与像素对比工具
// 用法：
//   node scripts/shot.mjs --url "http://127.0.0.1:8000/?mode=film" --out tmp/shots/x.png [--wait 2000]
//   node scripts/shot.mjs --film 60 --out tmp/shots/film-60.png [--base http://127.0.0.1:8000/]
//   node scripts/shot.mjs --diff a.png b.png
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function args() {
  const a = process.argv.slice(2);
  const o = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--url') o.url = a[++i];
    else if (a[i] === '--out') o.out = a[++i];
    else if (a[i] === '--wait') o.wait = Number(a[++i]);
    else if (a[i] === '--film') o.film = Number(a[++i]);
    else if (a[i] === '--base') o.base = a[++i];
    else if (a[i] === '--diff') { o.diff = [a[++i], a[++i]]; }
  }
  return o;
}

async function launch() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push({ executablePath: process.env.CHROME_PATH });
  candidates.push({ channel: 'msedge' }, { channel: 'chrome' });
  for (const c of candidates) {
    try {
      return await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'], ...c });
    } catch (e) { /* try next */ }
  }
  // 有头模式兜底
  return await chromium.launch({ headless: false, channel: 'msedge' }).catch(() =>
    chromium.launch({ headless: false, channel: 'chrome' }));
}

async function shotUrl(url, out, wait = 1500) {
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(wait);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out });
  await browser.close();
  console.log('saved', out);
}

async function shotFilm(sec, out, base = 'http://127.0.0.1:8000/') {
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
  const url = new URL(base);
  url.searchParams.set('mode', 'film');
  url.searchParams.set('t', String(sec));
  await page.goto(url.href, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.sceneReady && window.sceneReady(), null, { timeout: 120000 });
  const dataUrl = await page.evaluate((t) => {
    window.envOverride = null;
    window.camOverride = null;
    window.renderAt(t, true, true, true);
    // composer.render 是同步提交；同一任务内取帧，避免播放循环覆盖目标时间。
    const canvas = document.querySelector('canvas');
    return canvas.toDataURL('image/png');
  }, sec);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
  await browser.close();
  console.log('saved', out, `t=${sec}`);
}

async function diff(aPath, bPath) {
  // 用浏览器 canvas 逐像素比较，避免引入额外依赖
  const a = readFileSync(aPath).toString('base64');
  const b = readFileSync(bPath).toString('base64');
  const browser = await launch();
  const page = await (await browser.newContext()).newPage();
  const result = await page.evaluate(async ([aB64, bB64]) => {
    const load = (b64) => new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.src = 'data:image/png;base64,' + b64;
    });
    const [ia, ib] = await Promise.all([load(aB64), load(bB64)]);
    const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(ia, 0, 0);
    const da = ctx.getImageData(0, 0, w, h).data;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(ib, 0, 0);
    const db = ctx.getImageData(0, 0, w, h).data;
    let diffPx = 0;
    for (let i = 0; i < da.length; i += 4) {
      if (Math.abs(da[i] - db[i]) > 8 || Math.abs(da[i + 1] - db[i + 1]) > 8 || Math.abs(da[i + 2] - db[i + 2]) > 8) diffPx++;
    }
    return { total: w * h, diffPx, ratio: diffPx / (w * h) };
  }, [a, b]);
  await browser.close();
  console.log(`diff: ${result.diffPx}/${result.total} = ${(result.ratio * 100).toFixed(3)}%`);
  return result.ratio;
}

const o = args();
if (o.diff) await diff(o.diff[0], o.diff[1]);
else if (o.film !== undefined) await shotFilm(o.film, o.out, o.base);
else if (o.url) await shotUrl(o.url, o.out, o.wait);
else {
  console.error('usage: --url <url> --out <file> | --film <sec> --out <file> | --diff a.png b.png');
  process.exit(1);
}
