import type { Shot } from '../profiles/schema';
import { joinDownloadPath } from '../profiles/schema';
import type { DebuggerSession } from './debugger';
import { abortError, runWithTimeout } from './async';
import { cropRect, hasCrop, type Crop } from './crop';
import { evaluate, scrollToScript } from './readiness';

interface ScreenshotResult {
  data: string;
}

interface LayoutMetrics {
  cssContentSize: { width: number; height: number };
  cssLayoutViewport: { clientWidth: number; clientHeight: number };
  cssVisualViewport: {
    pageX: number;
    pageY: number;
    clientWidth: number;
    clientHeight: number;
    scale: number;
    zoom: number;
  };
}

interface ElementRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** WebP at quality 100 is still lossy. PNG is lossless and larger. */
export type ImageFormat = 'webp' | 'png';

export interface CaptureShotOptions {
  captureBeyondViewport?: boolean;
  fullPage?: boolean;
  format?: ImageFormat;
  /** Trims every shot that does not set its own crop. */
  crop?: Crop;
}

/** Profiles name files with `.webp`; a PNG run swaps the extension. */
export function outputFilename(filename: string, format: ImageFormat = 'webp'): string {
  return format === 'png' ? filename.replace(/\.webp$/i, '.png') : filename;
}

/**
 * The clip for a cropped view. The crop is worked out in viewport preset pixels,
 * then converted to the page coordinates a clip uses. Those differ when a desktop
 * page is zoomed, or when a phone shows a wider page scaled down to fit.
 */
async function croppedViewClip(
  session: DebuggerSession,
  crop: Crop,
): Promise<ElementRect & { scale: number }> {
  const { cssVisualViewport: view } = await session.send<LayoutMetrics>('Page.getLayoutMetrics');
  const { zoom, scale } = view;
  const region = cropRect(
    {
      x: 0,
      y: 0,
      width: Math.round(view.clientWidth * zoom * scale),
      height: Math.round(view.clientHeight * zoom * scale),
    },
    crop,
  );
  return {
    x: view.pageX * zoom + region.x / scale,
    y: view.pageY * zoom + region.y / scale,
    width: region.width / scale,
    height: region.height / scale,
    scale,
  };
}

export async function captureShot(
  session: DebuggerSession,
  shot: Shot,
  options?: CaptureShotOptions,
): Promise<string> {
  const mode = options?.fullPage ? 'full-page' : (shot.capture?.mode ?? 'viewport');
  const captureBeyondViewport =
    mode === 'full-page'
      ? true
      : (shot.capture?.captureBeyondViewport ?? options?.captureBeyondViewport ?? false);

  const format = options?.format ?? 'webp';
  const params: Record<string, unknown> = {
    format,
    ...(format === 'webp' ? { quality: 100 } : {}),
    fromSurface: true,
    captureBeyondViewport,
  };

  const crop = shot.capture?.crop ?? options?.crop;
  const cropped = hasCrop(crop);
  let preparedScroll: { x: number; y: number } | null = null;

  if (mode === 'viewport') {
    // When captureBeyondViewport is false and clip is omitted, Chromium captures
    // the emulated viewport directly, preserving fixed elements (such as top bars
    // and bottom navigation bars) pinned to the viewport instead of expanding layout
    // to document height.
    if (captureBeyondViewport && !cropped) {
      const clip = await evaluate<ElementRect & { scale: number }>(
        session,
        '({ x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, scale: 1 })',
      );
      params.clip = clip;
      preparedScroll = { x: clip.x, y: clip.y };
    } else {
      preparedScroll = await evaluate<{ x: number; y: number }>(
        session,
        '({ x: scrollX, y: scrollY })',
      );
      if (cropped) params.clip = await croppedViewClip(session, crop);
    }
  }

  if (mode === 'full-page') {
    const metrics = await session.send<LayoutMetrics>('Page.getLayoutMetrics');
    const pageZoom = metrics.cssVisualViewport.zoom;
    params.clip = {
      x: 0,
      y: 0,
      width: Math.round(metrics.cssLayoutViewport.clientWidth * pageZoom),
      height: Math.ceil(metrics.cssContentSize.height * pageZoom),
      scale: 1,
    };
  }

  if (mode === 'element') {
    const selector = shot.capture?.selector;
    if (!selector) throw new Error('Element capture requires a selector.');
    const rect = await evaluate<ElementRect | null>(
      session,
      `(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!(element instanceof HTMLElement)) return null;
        const rect = element.getBoundingClientRect();
        return { x: rect.left + scrollX, y: rect.top + scrollY, width: rect.width, height: rect.height };
      })()`,
    );
    if (!rect) throw new Error(`Element capture selector not found: ${selector}`);
    // The element is measured in page pixels, which browser zoom enlarges in the image.
    const { zoom } = (await session.send<LayoutMetrics>('Page.getLayoutMetrics')).cssVisualViewport;
    params.clip = {
      x: rect.x * zoom,
      y: rect.y * zoom,
      width: rect.width * zoom,
      height: rect.height * zoom,
      scale: 1,
    };
  }

  if (cropped && mode !== 'viewport') {
    params.clip = { ...cropRect(params.clip as ElementRect, crop), scale: 1 };
  }

  try {
    const result = await session.send<ScreenshotResult>('Page.captureScreenshot', params);
    return `data:image/${format};base64,${result.data}`;
  } finally {
    if (preparedScroll) {
      await evaluate(session, scrollToScript(preparedScroll.x, preparedScroll.y));
    }
  }
}

export interface StartedDownload {
  id: number;
  /** Frees the object URL once Chrome has finished reading it. Safe to call twice. */
  release: () => void;
}

// Output paths for downloads this page started, keyed by their object URL.
const pendingPaths = new Map<string, string>();
let claimingFilenames = false;

/**
 * Download managers that rename files from the URL turn a data: URL into
 * "download" and a blob: URL into its UUID. Answering the filename event for our
 * own downloads restates the intended path. Chrome picks one extension's
 * answer when several respond, so this cannot override a manager it ranks higher.
 */
function claimFilenames(): void {
  const event = chrome.downloads.onDeterminingFilename;
  if (claimingFilenames || !event) return;
  claimingFilenames = true;
  event.addListener((item, suggest) => {
    const path = pendingPaths.get(item.url) ?? pendingPaths.get(item.finalUrl);
    if (path === undefined) return;
    suggest({ filename: path, conflictAction: 'overwrite' });
  });
}

/** Starts the download from a blob: URL under the profile's output path. */
export async function downloadScreenshot(
  dataUrl: string,
  outputDirectory: string,
  filename: string,
): Promise<StartedDownload> {
  const objectUrl = URL.createObjectURL(await (await fetch(dataUrl)).blob());
  const path = joinDownloadPath(outputDirectory, filename);
  const release = () => {
    pendingPaths.delete(objectUrl);
    URL.revokeObjectURL(objectUrl);
  };
  claimFilenames();
  pendingPaths.set(objectUrl, path);
  try {
    const id = await chrome.downloads.download({
      url: objectUrl,
      filename: path,
      conflictAction: 'overwrite',
      saveAs: false,
    });
    return { id, release };
  } catch (error) {
    release();
    throw error;
  }
}

export async function waitForDownload(
  downloadId: number,
  signal?: AbortSignal,
  timeoutMs = 15_000,
): Promise<void> {
  await runWithTimeout(
    async (timeoutSignal) => {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const cleanup = () => {
          chrome.downloads.onChanged.removeListener(onChanged);
          timeoutSignal.removeEventListener('abort', onAbort);
        };
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (error) reject(error);
          else resolve();
        };
        const onChanged = (delta: chrome.downloads.DownloadDelta) => {
          if (delta.id !== downloadId) return;
          if (delta.error?.current) finish(new Error(`Download failed: ${delta.error.current}.`));
          if (delta.state?.current === 'complete') finish();
          if (delta.state?.current === 'interrupted')
            finish(new Error('Download was interrupted.'));
        };
        const onAbort = () => finish(abortError(timeoutSignal));
        chrome.downloads.onChanged.addListener(onChanged);
        timeoutSignal.addEventListener('abort', onAbort, { once: true });

        void chrome.downloads.search({ id: downloadId }).then(
          ([item]) => {
            if (!item) finish(new Error('Chrome did not retain the download record.'));
            else if (item.error) finish(new Error(`Download failed: ${item.error}.`));
            else if (item.state === 'complete') finish();
            else if (item.state === 'interrupted') finish(new Error('Download was interrupted.'));
          },
          (error: unknown) => finish(error instanceof Error ? error : new Error(String(error))),
        );
      });
    },
    timeoutMs,
    'Download did not finish',
    signal,
  );
}
