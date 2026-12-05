// App Store screenshots: the web app in demo mode, iPhone emulation (WebKit), plain captures, no frames.
// Run: node tools/store-shots.mjs [--light]   ->   docs/launch/screenshots/<WxH>/NN-name.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright';

const light = process.argv.includes('--light');
const PORT = Number(process.env.PREVIEW_PORT ?? 47892);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, [fileURLToPath(new URL('./preview-server.mjs', import.meta.url))], { env: { ...process.env, PREVIEW_PORT: String(PORT) }, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/preview'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const SIZES = [[440, 956], [428, 926]]; // CSS px at DPR 3 -> 1320x2868, 1284x2778
const SHOTS = [
  ['01-touchpad', async (p) => p.click('#tabs button[data-view=pad]')],
  ['02-remote-pc', async (p) => { await p.click('#tabs button[data-view=remote]'); await p.click('#rSegPc'); }],
  ['03-remote-tv', async (p) => { await p.click('#tabs button[data-view=remote]'); await p.click('#rSegTv'); }],
  ['04-apps', async (p) => p.click('#tabs button[data-view=apps]')],
  ['05-share', async (p) => p.click('#tabs button[data-view=share]')],
  ['06-settings', async (p) => p.click('#settingsBtn')],
];

const browser = await webkit.launch();
for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US', colorScheme: light ? 'light' : 'dark' });
  await ctx.addInitScript(() => { try { localStorage.setItem('tourDone', '1'); } catch {} }); // skip first-run tour
  const page = await ctx.newPage();
  await page.goto(`${BASE}/app.html?demo=1`);
  await page.waitForSelector('#tabs button[data-view=pad]', { state: 'visible', timeout: 10000 });
  await page.waitForTimeout(1500); // demo data + animations settle
  const dir = fileURLToPath(new URL(`../docs/launch/screenshots${light ? '-light' : ''}/${w * 3}x${h * 3}/`, import.meta.url));
  mkdirSync(dir, { recursive: true });
  for (const [name, go] of SHOTS) {
    await go(page);
    await page.waitForTimeout(900);
    await page.screenshot({ path: dir + name + '.png' });
    console.log(`${w * 3}x${h * 3}/${name}.png`);
  }
  await ctx.close();
}
await browser.close();
server.kill();
process.exit(0);
