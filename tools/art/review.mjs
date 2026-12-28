// In-engine art review. Captures the actual game camera, post stack, lighting,
// HUD and material response. Run `npm run art:review` or append a tag:
// `npm run art:review -- baseline`.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const tag = (process.argv[2] || 'latest').replace(/^--/, '');
const out = path.resolve('artifacts/art-review', tag);
mkdirSync(out, { recursive: true });

const server = await createServer({
  configFile: path.resolve('vite.config.ts'),
  server: { host: '127.0.0.1', port: 5179, strictPort: true },
  logLevel: 'error',
});
await server.listen();

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error' && !/audio device|AudioContext/i.test(message.text())) errors.push(message.text());
});

async function openGame(query = '') {
  await page.goto(`http://127.0.0.1:5179/${query}`);
  await page.waitForSelector('#btn-start:not([disabled])');
  await page.fill('#run-seed', '1842');
}

async function startGame() {
  await page.click('#btn-start');
  await page.waitForSelector('#hud:not(.hidden)');
  await page.waitForTimeout(450);
}

async function clearHudTransients() {
  await page.evaluate(() => {
    document.querySelectorAll('#wave-banner,#hud-prompt,#grab,#sound-caption')
      .forEach(node => node.classList.remove('visible'));
  });
}

async function pose(settings) {
  await page.evaluate(value => {
    window.__deadSector.game.debugReview(value);
  }, settings);
  await page.waitForTimeout(settings.infected ? 1900 : 650);
  await clearHudTransients();
}

try {
  await openGame();
  await page.screenshot({ path: path.join(out, '01-title-outpost.png') });
  await startGame();
  await pose({ x: 0, z: 3.5, yaw: 0, pitch: .015, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '02-courtyard-standard.png') });
  await pose({ x: 0, z: 3.5, yaw: 0, pitch: .015, emergency: .95, power: false });
  await page.screenshot({ path: path.join(out, '03-courtyard-emergency.png') });
  await page.evaluate(() => document.getElementById('hud')?.classList.add('hidden'));
  await page.screenshot({ path: path.join(out, '04-courtyard-clean.png') });
  await pose({
    x: 0, z: 3.5, yaw: 0, pitch: .015, emergency: .95, power: false,
    infected: [
      { kind: 'shambler', x: -.9, z: -4.6, yaw: .2 },
      { kind: 'runner', x: 1.1, z: -5.8, yaw: -.25 },
      { kind: 'armored', x: .2, z: -7.1, yaw: .04 },
    ],
  });
  await page.screenshot({ path: path.join(out, '05-courtyard-horde.png') });
  await pose({ x: -18.4, z: 0, yaw: Math.PI / 2, pitch: .01, emergency: .94, power: false });
  await page.screenshot({ path: path.join(out, '06-armory-emergency.png') });
  await pose({ x: 0, z: 6.5, yaw: Math.PI, pitch: -.01, emergency: .94, power: false });
  await page.screenshot({ path: path.join(out, '07-bunker-emergency.png') });
  await pose({ x: 18.4, z: 0, yaw: -Math.PI / 2, pitch: .01, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '08-lab-standard.png') });
  await pose({ x: -20, z: 0, yaw: Math.PI / 2, pitch: .015, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '09-armory-hall.png') });
  await pose({ x: 31, z: 0, yaw: Math.PI / 2, pitch: .015, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '10-lab-hall.png') });
  await pose({ x: 0, z: 15, yaw: Math.PI, pitch: .015, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '11-bunker-hall.png') });
  await pose({ x: 0, z: -16, yaw: 0, pitch: .015, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '12-barracks-hall.png') });
  await pose({ x: 10.2, z: 17.5, yaw: -Math.PI / 2, pitch: -.015, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '13-security-bank.png') });
  await pose({ x: 10.2, z: 17.5, yaw: -Math.PI / 2, pitch: -.015, emergency: .95, power: false });
  await page.screenshot({ path: path.join(out, '14-security-bank-emergency.png') });

  await openGame('?map=office');
  await startGame();
  await pose({ x: 3.8, z: 2.8, yaw: 0, pitch: .01, emergency: .12, power: true });
  await page.screenshot({ path: path.join(out, '15-orbit-standard.png') });
  await pose({ x: 26.2, z: 13.8, yaw: Math.PI, pitch: -.01, emergency: .08, power: true });
  await page.screenshot({ path: path.join(out, '16-orbit-security.png') });

  await pose({x:0,z:1.5,yaw:0,pitch:.05,emergency:.97,power:false});
  await page.screenshot({path:path.join(out,'17-orbit-emergency.png')});
  await openGame('?map=hospital');
  await startGame();
  for(const [name,x,z,yaw] of [
    ['18-admissions',128,37,0],['19-ward',126,13,.78],
    ['20-theatre',133,-10,-.35],['21-roof',128,-33,0],
    ['22-laundry',98,37,0],['23-records',158,37,0],
    ['24-radiology',98,13,0],['25-chapel',158,13,0],
    ['26-mortuary',98,-11,0],['27-blood-bank',158,-11,0]
  ]){
    await pose({x,z,yaw,pitch:.04,emergency:.15,power:true});
    await page.screenshot({path:path.join(out,name+'.png')});
  }

  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`ART REVIEW / ${out}`);
} finally {
  await browser.close();
  await server.close();
}
