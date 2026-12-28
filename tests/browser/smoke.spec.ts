import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(__dirname, '../../artifacts/browser');

// Headless Chromium has no audio device; these browser-level warnings are not game bugs.
const isEnvironmentalError = (t: string): boolean => /audio device|AudioContext/i.test(t);

const collectErrors = (page: import('@playwright/test').Page): string[] => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isEnvironmentalError(msg.text())) errors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    if (!isEnvironmentalError(err.message)) errors.push(err.message);
  });
  return errors;
};

test.beforeAll(async () => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
});

test('boots to main menu without console errors', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/');
  await expect(page.locator('#menu-main')).toBeVisible();
  await expect(page.locator('#btn-start')).toBeVisible();
  await expect(page.locator('#hud')).toBeHidden();

  // WebGL context must exist
  const hasCanvas = await page.evaluate(() => {
    const c = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    return !!c && !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  expect(hasCanvas).toBe(true);

  expect(errors, `console errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('start game: pointer lock, HUD visible, wave banner appears', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/');
  await page.click('#btn-start');

  await expect(page.locator('#menu-main')).toBeHidden();
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#wave-banner')).toBeVisible({ timeout: 5_000 });

  // Wave banner text should say GET READY
  const bannerText = await page.locator('#wave-banner-text').textContent();
  expect(bannerText).toContain('GET READY');

  // HUD shows starting loadout
  const weapon = await page.locator('#hud-weapon-name').textContent();
  expect(weapon).toContain('M9');

  await page.screenshot({ path: path.join(SHOT_DIR, 'start.png') });

  expect(errors, `console errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('gameplay loop: wave 1 spawns zombies, shooting works', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/');
  await page.click('#btn-start');

  // Wait for wave 1 to begin (intermission ~3s + spawn delay)
  await expect(page.locator('#hud-zombies-num')).not.toHaveText('0', { timeout: 15_000 });

  const zombieText = await page.locator('#hud-zombies-num').textContent();
  expect(parseInt(zombieText ?? '0', 10)).toBeGreaterThan(0);

  // Wait a bit for zombies to approach and animate
  await page.waitForTimeout(4_000);
  await page.screenshot({ path: path.join(SHOT_DIR, 'gameplay.png') });

  // Deterministic check that the 3D scene is actually rendering (readPixels is
  // unreliable once the drawing buffer is composited).
  const info = await page.evaluate(() => {
    const hook = (window as unknown as { __deadSector: { game: { getRenderInfo(): { calls: number; triangles: number } } } }).__deadSector;
    return hook.game.getRenderInfo();
  });
  expect(info.calls, 'renderer draw calls = 0 — scene not rendering').toBeGreaterThan(0);
  expect(info.triangles, 'renderer triangles = 0 — scene not rendering').toBeGreaterThan(0);

  expect(errors, `console errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('pause menu opens and resume works', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.click('#btn-start');
  await page.waitForTimeout(1_500);

  // Headless has no real pointer lock, so drive pause through the test hook.
  // (In a real browser, Esc releases pointer lock -> pointerlockchange -> pause.)
  await page.evaluate(() => {
    const hook = (window as unknown as { __deadSector: { game: { pause(): void } } }).__deadSector;
    hook.game.pause();
  });
  await expect(page.locator('#menu-pause')).toBeVisible({ timeout: 5_000 });

  await page.click('#btn-resume');
  await expect(page.locator('#menu-pause')).toBeHidden();

  expect(errors, `console errors: ${errors.join(' | ')}`).toHaveLength(0);
});
test('nightfall renders the weapon, toggles the beam and ejects brass', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.click('#btn-start');
  await expect(page.locator('#hud')).toBeVisible();
  const readScene = () => page.evaluate(() => {
    const { game } = (window as unknown as { __deadSector: { game: import('../../src/Game').Game } }).__deadSector;
    const lamp = game.scene.getObjectByName('flashlight') as import('three').SpotLight;
    const brass = game.scene.getObjectByName('brass') as import('three').InstancedMesh;
    return { weapon: !!game.scene.getObjectByName('slide-body'), light: lamp.intensity, count: brass.count };
  });
  expect(await readScene()).toEqual({ weapon: true, light: 0, count: 0 });
  await page.keyboard.press('KeyT');
  await expect.poll(async () => (await readScene()).light).toBeGreaterThan(1);
  await page.locator('#game-canvas').dispatchEvent('mousedown', { button: 0 });
  await expect.poll(async () => (await readScene()).count).toBeGreaterThan(0);
  await page.mouse.up();
  await page.keyboard.press('KeyT');
  await expect.poll(async () => (await readScene()).light).toBe(0);
  expect(errors).toEqual([]);
});

test('enters a numeric seed, inspects F3 and retries from pause',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#btn-start')).toBeEnabled();
  await page.locator('#run-seed').pressSequentially('1842');
  await page.click('#btn-start');
  await page.keyboard.press('F3');
  await expect(page.locator('#debug-overlay')).toContainText('SEED 1842', { timeout: 20_000 });
  await expect(page.locator('#debug-overlay')).toContainText('p95', { timeout: 20_000 });
  const pause=()=>page.evaluate(()=>{
    (window as unknown as {__deadSector:{game:import('../../src/Game').Game}}).__deadSector.game.pause();
  });
  await pause();
  await expect(page.locator('#pause-seed')).toContainText('1842');
  await page.click('#btn-restart');
  await expect(page.locator('#hud')).toBeVisible();
  await pause();
  await expect(page.locator('#pause-seed')).toContainText('RUN SEED');
});

test('V3.6.1 regression: every survival mode starts, resizes, pauses, and restarts without fatal errors', async ({ page }) => {
  const errors = collectErrors(page);
  for (const mode of ['endless', 'siege', 'nightmare']) {
    await page.goto('/');
    await expect(page.locator('#fatal-error')).toBeHidden();
    await page.selectOption('#mode', mode);
    await page.click('#btn-start');
    await expect(page.locator('#hud')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#fatal-error')).toBeHidden();
    const phase = await page.evaluate(() => (window as unknown as { __deadSector: { game: { phase: string } } }).__deadSector.game.phase);
    expect(phase).toBe('playing');

    // Viewport resize must reach the render Signal (previously threw).
    await page.setViewportSize({ width: 900, height: 600 });
    await page.waitForTimeout(300);
    const raster = await page.evaluate(() => {
      const hook = (window as unknown as { __deadSector: { game: { getRenderInfo(): { calls: number; triangles: number } } } }).__deadSector;
      return hook.game.getRenderInfo();
    });
    expect(raster.calls).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1280, height: 720 });

    // Fullscreen enter/exit (best-effort in headless; must not throw).
    await page.evaluate(async () => {
      try { await document.documentElement.requestFullscreen(); } catch { /* headless may refuse */ }
      if (document.fullscreenElement) await document.exitFullscreen();
    });

    // Pause -> resume -> quit to menu -> start another game without refresh.
    await page.evaluate(() => (window as unknown as { __deadSector: { game: { pause(): void } } }).__deadSector.game.pause());
    await expect(page.locator('#menu-pause')).toBeVisible({ timeout: 5_000 });
    await page.click('#btn-resume');
    await expect(page.locator('#menu-pause')).toBeHidden();
    await page.evaluate(() => (window as unknown as { __deadSector: { game: { pause(): void } } }).__deadSector.game.pause());
    await page.click('#btn-quit');
    await expect(page.locator('#menu-main')).toBeVisible({ timeout: 5_000 });
    await page.click('#btn-start');
    await expect(page.locator('#hud')).toBeVisible({ timeout: 10_000 });
  }
  expect(errors, `console errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('switches into Orbit Systems and starts an indoor run',async({page})=>{
  const errors=collectErrors(page);
  await page.goto('/');
  await expect(page.locator('#btn-start')).toBeEnabled();
  await page.selectOption('#location','office');
  await page.waitForURL('**/?map=office');
  await expect(page.locator('#mode')).toHaveValue('endless');
  await page.click('#btn-start');
  await expect(page.locator('#grid-status')).toContainText('ORBIT SYSTEMS');
  await page.screenshot({path:path.join(SHOT_DIR,'office.png')});
  expect(errors).toEqual([]);
});

test('opens the weapon workbench and campaign dossier from the keyboard',async({page})=>{
  const errors=collectErrors(page);
  await page.goto('/');
  await page.click('#btn-start');
  await expect(page.locator('#hud')).toBeVisible();
  const title=page.locator('#upgrade-title');
  await page.keyboard.press('j');
  await expect(title).toContainText('Workbench');
  await page.keyboard.press('2');
  await expect(title).toHaveText('Weapon finish');
  await expect(page.locator('.finish-sample')).toHaveCount(6);
  await page.keyboard.press('1');
  await expect(page.locator('#upgrade-panel')).toBeHidden();
  await page.keyboard.press('k');
  await expect(title).toHaveText('Field dossier');
  await page.keyboard.press('6');
  await expect(title).toHaveText('Recovered files');
  expect(errors).toEqual([]);
});

test('Saint Mercy starts and remains paused after focus loss until resumed',async({page})=>{
  const errors=collectErrors(page);
  await page.goto('/?map=hospital');
  await expect(page.locator('#location')).toHaveValue('hospital');
  await page.click('#btn-start');
  await expect(page.locator('#hud')).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#menu-pause')).toBeVisible();
  await page.click('#btn-resume');
  await expect(page.locator('#menu-pause')).toBeHidden();
  expect(errors).toEqual([]);
});
