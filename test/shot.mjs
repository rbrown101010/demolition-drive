// node test/shot.mjs out.png 'js to run' ... : opens the dev page in headless Chrome and takes screenshots
import { chromium } from 'playwright'; const [,, url, out, ...js] = process.argv;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader=false'] }); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const seen = {}; p.on('console', (m) => { const t = m.text().slice(0, 900); if (!(seen[t] = (seen[t] || 0) + 1) || seen[t] < 3) console.log(`[${m.type()}]`, t); }); p.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
await p.goto(url); await p.waitForFunction('window.READY', null, { timeout: 60000 }).catch((e) => console.log('not ready', e.message)); let i = 0;
for (const s of js.length ? js : ['0']) { const r = await p.evaluate(async (c) => { const v = await (0, eval)(`(async()=>{${c}})()`); return v === undefined ? null : JSON.stringify(v); }, s).catch((e) => 'ERR ' + e.message); if (r) console.log('=>', r); await p.waitForTimeout(700); await p.screenshot({ path: out.replace('.png', i++ + '.png') }); }
await b.close();
