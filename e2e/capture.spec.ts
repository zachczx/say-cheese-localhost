import { readFileSync } from 'node:fs';

import type { BrowserContext, Page } from '@playwright/test';

import { FIXTURE_ORIGIN } from '../playwright.config';
import {
  expect,
  FIXTURE_CARD_POINT,
  isCardWhite,
  savedImages,
  savedPixels,
  test,
} from './fixtures';

const { x: cardX, y: cardY } = FIXTURE_CARD_POINT;

const footer = '.capture-footer';

test('batch capture writes iPhone 14 Pro Max images at 1290 × 2796', async ({
  context,
  controller,
}) => {
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByRole('button', { name: 'Capture 2 shots' }).click();

  await expect(controller.locator(footer)).toContainText('2 images saved', { timeout: 90_000 });
  expect(await savedImages(controller)).toEqual([
    { width: 1290, height: 2796 },
    { width: 1290, height: 2796 },
  ]);
  const [overview] = await savedPixels(controller, cardX, cardY);
  expect(isCardWhite(overview!)).toBe(true);
  // Saved images can be reviewed in the controller at their real size.
  await controller.getByRole('button', { name: 'Preview Fixture details' }).click();
  const dialog = controller.getByRole('dialog', { name: 'Fixture details' });
  await expect(dialog).toContainText('demo-02-details.webp · 1290 × 2796');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  // The dedicated capture window closes after a successful run.
  await expect
    .poll(() => context.pages().filter((page) => page.url().includes('/fixture/')).length)
    .toBe(0);
});

test('native zoom changes layout but not output dimensions', async ({ controller }) => {
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByLabel('Browser zoom (%)').fill('200');
  await controller.getByRole('checkbox', { name: 'Select Fixture details' }).uncheck();
  await controller.getByRole('button', { name: 'Capture 1 shot' }).click();

  await expect(controller.locator(footer)).toContainText('1 image saved', { timeout: 90_000 });
  expect(await savedImages(controller)).toEqual([{ width: 1290, height: 2796 }]);
});

test('full-page capture keeps viewport width and grows with the document', async ({
  controller,
}) => {
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByRole('checkbox', { name: /Capture full page/ }).check();
  await controller.getByRole('checkbox', { name: 'Select Fixture details' }).uncheck();
  await controller.getByRole('button', { name: 'Capture 1 shot' }).click();

  await expect(controller.locator(footer)).toContainText('1 image saved', { timeout: 90_000 });
  const [image] = await savedImages(controller);
  expect(image?.width).toBe(1290);
  // The fixture body is at least 150vh tall.
  expect(image?.height).toBeGreaterThanOrEqual(Math.floor(932 * 1.5 * 3));
  const [card] = await savedPixels(controller, cardX, cardY);
  expect(isCardWhite(card!)).toBe(true);
});

test('manual preparation captures each shot and moves on by itself', async ({ controller }) => {
  await controller.getByRole('button', { name: 'Open 2 shots' }).click();

  await controller.getByRole('button', { name: 'Capture current view' }).click({ timeout: 60_000 });
  // Capture the second shot as soon as it opens: the case that used to read a
  // frame rendered at the real window size right after an in-window navigation.
  await controller.getByRole('button', { name: 'Capture current view' }).click({ timeout: 60_000 });

  await expect(controller.locator(footer)).toContainText('2 images saved', { timeout: 60_000 });
  expect(await savedImages(controller)).toEqual([
    { width: 1290, height: 2796 },
    { width: 1290, height: 2796 },
  ]);
  // Every capture shows the fully painted page, not a repeated top band. The
  // details shot opens framed on its first card, which then sits near the top.
  const [overview] = await savedPixels(controller, cardX, cardY);
  const [, details] = await savedPixels(controller, cardX, 120);
  expect([isCardWhite(overview!), isCardWhite(details!)]).toEqual([true, true]);
});

test('manual preparation opens a shot already framed below the fixed bar', async ({
  context,
  controller,
}) => {
  await controller.getByRole('checkbox', { name: 'Select Fixture overview' }).uncheck();
  await controller.getByRole('button', { name: 'Open 1 shot' }).click();
  await expect(controller.getByRole('button', { name: 'Capture current view' })).toBeVisible({
    timeout: 60_000,
  });
  const page = context.pages().find((candidate) => candidate.url().includes('state=details'));
  // The fixture's fixed bar is 44px tall, and the scroll leaves a 12px gap under it.
  const top = await page!.evaluate(
    () => document.querySelector('#details-title')!.getBoundingClientRect().top,
  );
  expect(Math.abs(top - 56)).toBeLessThanOrEqual(2);
});

test('a framing set by hand can be remembered and reused', async ({ context, controller }) => {
  await controller.getByRole('checkbox', { name: 'Select Fixture details' }).uncheck();
  const capture = controller.getByRole('button', { name: 'Capture current view' });
  const headingTop = async () => {
    const page = context.pages().find((candidate) => candidate.url().includes('/fixture/'));
    return page!.evaluate(
      () => document.querySelector('#details-title')!.getBoundingClientRect().top,
    );
  };

  await controller.getByRole('button', { name: 'Open 1 shot' }).click();
  await expect(capture).toBeVisible({ timeout: 60_000 });
  // Frame the overview shot on its details by hand, as a person would.
  const page = context.pages().find((candidate) => candidate.url().includes('/fixture/'));
  await page!.evaluate(() => {
    const top = document.querySelector('#details-title')!.getBoundingClientRect().top;
    window.scrollTo(0, scrollY + top - 80);
  });
  await capture.click();
  await expect(controller.locator('.capture-footer')).toContainText('1 image saved', {
    timeout: 60_000,
  });

  await controller.getByRole('button', { name: 'Remember framing at “Stable route”' }).click();
  await expect(controller.getByText('Opens at “Stable route”')).toBeVisible();

  await controller.getByRole('button', { name: 'Open 1 shot' }).click();
  await expect(capture).toBeVisible({ timeout: 60_000 });
  // The fixture's fixed bar is 44px tall, and the scroll leaves a 12px gap under it.
  expect(Math.abs((await headingTop()) - 56)).toBeLessThanOrEqual(2);
  await controller.getByRole('button', { name: 'Skip shot' }).click();

  await controller.getByRole('button', { name: 'Forget the framing for Fixture overview' }).click();
  await expect(controller.getByText('Opens at “Stable route”')).toBeHidden();
});

test('manual preparation can skip every shot', async ({ controller }) => {
  await controller.getByRole('button', { name: 'Open 2 shots' }).click();
  await controller.getByRole('button', { name: 'Skip shot' }).click({ timeout: 60_000 });
  await controller.getByRole('button', { name: 'Skip shot' }).click({ timeout: 60_000 });
  await expect(controller.getByText('2 shots skipped')).toBeVisible({ timeout: 60_000 });
  expect(await savedImages(controller)).toEqual([]);
});

test('dark color scheme renders the page in dark mode', async ({ controller }) => {
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByLabel('Color scheme').selectOption('dark');
  await controller.getByRole('checkbox', { name: 'Select Fixture details' }).uncheck();
  await controller.getByRole('button', { name: 'Capture 1 shot' }).click();

  await expect(controller.locator(footer)).toContainText('1 image saved', { timeout: 90_000 });
  // The fixture's dark background is #1d1c19; light mode would be #f3efe4.
  const [background] = await savedPixels(controller, 215, 900);
  expect(Math.max(...background!)).toBeLessThan(60);
});

test('PNG format saves lossless images at the same size', async ({ controller }) => {
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByLabel('Image format').selectOption('png');
  await controller.getByRole('checkbox', { name: 'Select Fixture details' }).uncheck();
  await controller.getByRole('button', { name: 'Capture 1 shot' }).click();

  await expect(controller.locator(footer)).toContainText('1 image saved', { timeout: 90_000 });
  const [item] = await controller.evaluate(() => chrome.downloads.search({ state: 'complete' }));
  // PNG signature: 0x89 'P' 'N' 'G'.
  expect([...readFileSync(item!.filename).subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  expect(await savedImages(controller)).toEqual([{ width: 1290, height: 2796 }]);
  const [card] = await savedPixels(controller, cardX, cardY);
  expect(isCardWhite(card!)).toBe(true);
});

test('extra viewports capture each shot once per viewport', async ({ controller }) => {
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByText('Also capture at').click();
  await controller.getByRole('checkbox', { name: 'Desktop — 1440 × 1000' }).check();
  await controller.getByRole('checkbox', { name: 'Select Fixture details' }).uncheck();
  await controller.getByRole('button', { name: 'Capture 1 shot' }).click();

  await expect(controller.locator(footer)).toContainText('2 images saved', { timeout: 90_000 });
  await expect(controller.locator(footer)).toContainText('in 2 viewport folders');
  expect(await savedImages(controller)).toEqual([
    { width: 1290, height: 2796 },
    { width: 1440, height: 1000 },
  ]);
});

test('closing the controller mid-run closes its capture window', async ({
  context,
  controller,
}) => {
  await controller.getByRole('button', { name: 'Open 2 shots' }).click();
  await controller
    .getByRole('button', { name: 'Capture current view' })
    .waitFor({ timeout: 60_000 });
  const capturePages = () => context.pages().filter((page) => page.url().includes('/fixture/'));
  expect(capturePages()).toHaveLength(1);

  await controller.close();
  await expect.poll(() => capturePages().length, { timeout: 15_000 }).toBe(0);
});

test('the capture command message captures from the capture window', async ({
  context,
  controller,
}) => {
  await controller.getByRole('button', { name: 'Open 2 shots' }).click();
  await controller
    .getByRole('button', { name: 'Capture current view' })
    .waitFor({ timeout: 60_000 });
  // Browser accelerators cannot be pressed through Playwright, so send the
  // background worker's message the way the command handler does.
  const [worker] = context.serviceWorkers();
  await worker!.evaluate(() => chrome.runtime.sendMessage({ type: 'capture-current-view' }));
  // The run moves on by itself once the first image is saved; skip the second shot.
  await expect(controller.locator('.manual-copy strong')).toHaveText('Fixture details', {
    timeout: 60_000,
  });
  await controller.getByRole('button', { name: 'Skip shot' }).click();
  await expect(controller.locator(footer)).toContainText('1 image saved', { timeout: 60_000 });
  const [card] = await savedPixels(controller, cardX, cardY);
  expect(isCardWhite(card!)).toBe(true);
});

test('an imported profile captures like a bundled one', async ({ controller }) => {
  await controller.getByLabel('Profile manifest file').setInputFiles({
    name: 'imported.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        id: 'imported-fixture',
        label: 'Imported fixture',
        defaultBaseUrl: 'http://127.0.0.1:5199',
        outputDirectory: 'say-cheese-localhost/imported',
        defaultViewport: 'desktop',
        shots: [
          {
            id: 'overview',
            label: 'Overview',
            path: '/fixture/',
            filename: 'imported-01-overview.webp',
            enabledByDefault: true,
          },
        ],
      }),
    ),
  });
  await expect(controller.getByText('Imported "Imported fixture".')).toBeVisible();
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByRole('button', { name: 'Capture 1 shot' }).click();

  await expect(controller.locator(footer)).toContainText(
    '1 image saved to Downloads/say-cheese-localhost/imported/',
    { timeout: 90_000 },
  );
  // The profile's default desktop viewport applies: 1440 × 1000 at 1× DPR.
  expect(await savedImages(controller)).toEqual([{ width: 1440, height: 1000 }]);
});

test('optional clicks skip missing elements and the 4K desktop preset saves 3840 × 2160', async ({
  controller,
}) => {
  const shot = (id: string, actions: object[]) => ({
    id,
    label: id,
    path: '/fixture/',
    filename: `${id}.webp`,
    enabledByDefault: true,
    actions,
  });
  await controller.getByLabel('Profile manifest file').setInputFiles({
    name: 'optional.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        id: 'optional-click',
        label: 'Optional click',
        defaultBaseUrl: 'http://127.0.0.1:5199',
        outputDirectory: 'say-cheese-localhost/optional',
        defaultViewport: 'desktop-4k',
        shots: [
          shot('skipped', [{ type: 'click', text: 'Not on this page', optional: true }]),
          shot('required', [{ type: 'click', text: 'Not on this page' }]),
          shot('matched', [{ type: 'click', text: 'Stable route', optional: true }]),
        ],
      }),
    ),
  });
  await expect(controller.getByText('Imported "Optional click".')).toBeVisible();
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  await controller.getByRole('button', { name: 'Capture 3 shots' }).click();

  await expect(controller.locator('#shot-error-required')).toContainText(
    'No visible element has this text',
    { timeout: 90_000 },
  );
  await expect(controller.locator(footer)).toContainText('Completed shots were downloaded', {
    timeout: 90_000,
  });
  expect(await savedImages(controller)).toEqual([
    { width: 3840, height: 2160 },
    { width: 3840, height: 2160 },
  ]);
});

test.describe('a page that asks before it unloads', () => {
  const guardedPages = (context: BrowserContext) =>
    context.pages().filter((page) => page.url().includes('/fixture/?guard'));

  /** Opens the guarded shot and uses the page, because Chrome only asks after a real click. */
  async function openGuardedShot(context: BrowserContext, controller: Page): Promise<void> {
    const shot = (id: string, path: string) => ({
      id,
      label: id,
      path,
      filename: `${id}.webp`,
      enabledByDefault: true,
    });
    await controller.getByLabel('Profile manifest file').setInputFiles({
      name: 'guarded.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          id: 'guarded',
          label: 'Guarded',
          defaultBaseUrl: FIXTURE_ORIGIN,
          outputDirectory: 'say-cheese-localhost/guarded',
          defaultViewport: 'phone',
          shots: [shot('guarded', '/fixture/?guard'), shot('next', '/fixture/')],
        }),
      ),
    });
    await expect(controller.getByText('Imported "Guarded".')).toBeVisible();
    await controller.getByRole('button', { name: 'Open 2 shots' }).click();
    await expect(controller.getByRole('button', { name: 'Capture current view' })).toBeVisible({
      timeout: 60_000,
    });
    const [page] = guardedPages(context);
    // Playwright answers dialogs by itself unless something listens for them.
    page!.on('dialog', () => undefined);
    await page!.mouse.click(20, 200);
  }

  test('does not block the next shot', async ({ context, controller }) => {
    await openGuardedShot(context, controller);
    await controller.getByRole('button', { name: 'Capture current view' }).click();
    await expect(controller.locator('.manual-copy strong')).toHaveText('next', {
      timeout: 30_000,
    });
    await expect(controller.getByRole('button', { name: 'Capture current view' })).toBeVisible({
      timeout: 30_000,
    });
    await controller.getByRole('button', { name: 'Skip shot' }).click();
    await expect(controller.locator(footer)).toContainText('1 image saved', { timeout: 30_000 });
  });

  test('does not keep the capture window open when the run stops', async ({
    context,
    controller,
  }) => {
    await openGuardedShot(context, controller);
    await controller.getByRole('button', { name: /^Stop/ }).click();
    await expect.poll(() => guardedPages(context).length, { timeout: 15_000 }).toBe(0);
    await expect(controller.getByRole('button', { name: 'Open 2 shots' })).toBeEnabled();
  });

  test('does not keep the capture window open when the controller closes', async ({
    context,
    controller,
  }) => {
    await openGuardedShot(context, controller);
    await controller.close();
    await expect.poll(() => guardedPages(context).length, { timeout: 15_000 }).toBe(0);
  });
});

test('copies reviewed images into a remembered project folder', async ({ controller }) => {
  // The folder picker is native UI, so stand in a real folder from the browser's private storage.
  const usePrivateFolder = () =>
    controller.evaluate(() => {
      (globalThis as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = async () =>
        (await navigator.storage.getDirectory()).getDirectoryHandle('screenshots', {
          create: true,
        });
    });
  const projectFiles = () =>
    controller.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle('screenshots');
      const sizes: Record<string, string> = {};
      for await (const [name, handle] of (
        folder as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }
      ).entries()) {
        const bitmap = await createImageBitmap(await handle.getFile());
        sizes[name] = `${bitmap.width} × ${bitmap.height}`;
      }
      return sizes;
    });
  const shot = (id: string, projectFilename?: string) => ({
    id,
    label: id,
    path: '/fixture/',
    filename: `demo-01-${id}.webp`,
    projectFilename,
    enabledByDefault: true,
  });
  await usePrivateFolder();
  await controller.getByLabel('Profile manifest file').setInputFiles({
    name: 'project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        id: 'project',
        label: 'Project',
        defaultBaseUrl: FIXTURE_ORIGIN,
        outputDirectory: 'say-cheese-localhost/project',
        defaultViewport: 'phone',
        shots: [shot('home', 'home.webp'), shot('about', 'about.webp'), shot('private')],
      }),
    ),
  });
  await expect(controller.getByText('Imported "Project".')).toBeVisible();
  const open = controller.getByRole('button', { name: 'Copy to project…' });
  await expect(open).toBeDisabled();
  await controller.getByRole('checkbox', { name: /Prepare each shot manually/ }).uncheck();
  // The extra viewport is captured last, and must not be what gets copied.
  await controller.getByText('Also capture at').click();
  await controller.getByRole('checkbox', { name: 'Desktop — 1440 × 1000' }).check();
  await controller.getByRole('button', { name: 'Capture 3 shots' }).click();
  await expect(controller.locator(footer)).toContainText('6 images saved', { timeout: 90_000 });

  await open.click();
  const dialog = controller.getByRole('dialog', { name: 'Copy to project' });
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await expect(dialog.getByText('None of these images are in this folder yet.')).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  await dialog.getByRole('checkbox', { name: 'Copy home' }).check();
  await dialog.getByRole('button', { name: 'Copy 1 image' }).click();
  await expect(dialog.getByText('Copied 1 image.')).toBeVisible();
  expect(await projectFiles()).toEqual({ 'home.webp': '1290 × 2796' });

  // The folder survives a reload. A file of another size is pointed out before it is replaced.
  await controller.reload();
  await controller.evaluate(async () => {
    const canvas = new OffscreenCanvas(10, 10);
    canvas.getContext('2d');
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle('screenshots');
    const file = await (
      await folder.getFileHandle('about.webp', { create: true })
    ).createWritable();
    await file.write(await canvas.convertToBlob({ type: 'image/webp' }));
    await file.close();
  });
  await controller.getByRole('button', { name: 'Capture 3 shots' }).click();
  await expect(controller.locator(footer)).toContainText('6 images saved', { timeout: 90_000 });
  await open.click();
  await expect(dialog.getByText('Folder: screenshots')).toBeVisible();
  await expect(dialog.getByText('Replaces file')).toHaveCount(2);
  await expect(dialog.getByText('The current file is 10 × 10.')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Select all' }).click();
  await dialog.getByRole('button', { name: 'Copy 2 images' }).click();
  await expect(dialog.getByText('Copied 2 images.')).toBeVisible();
  expect(await projectFiles()).toEqual({
    'home.webp': '1290 × 2796',
    'about.webp': '1290 × 2796',
  });
});
