import { describe, expect, it, vi } from 'vitest';
import type { DebuggerSession } from '../src/capture/debugger';
import { captureShot, downloadScreenshot, outputFilename } from '../src/capture/screenshot';
import type { Crop } from '../src/capture/crop';
import type { Shot } from '../src/profiles/schema';

const shot: Shot = {
  id: 'manual',
  label: 'Manual',
  path: '/',
  filename: 'manual.webp',
  enabledByDefault: true,
};
const scroll = { x: 12, y: 640 };

describe('PNG output', () => {
  it('captures losslessly and swaps the file extension', async () => {
    const sent: Array<[string, Record<string, unknown>]> = [];
    const session = {
      send: async (method: string, params: Record<string, unknown> = {}) => {
        sent.push([method, params]);
        if (method === 'Page.captureScreenshot') return { data: 'iVBORw0KGgo=' };
        if (method === 'Runtime.evaluate') return { result: { value: { x: 0, y: 0 } } };
        return {};
      },
    } as unknown as DebuggerSession;
    const shot = { id: 'a', label: 'A', path: '/', filename: 'a.webp', enabledByDefault: true };
    const dataUrl = await captureShot(session, shot, { format: 'png' });
    expect(dataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
    const params = sent.find(([method]) => method === 'Page.captureScreenshot')?.[1];
    expect(params).toMatchObject({ format: 'png' });
    expect(params).not.toHaveProperty('quality');
    expect(outputFilename('cubby-01-dashboard.webp', 'png')).toBe('cubby-01-dashboard.png');
    expect(outputFilename('cubby-01-dashboard.webp')).toBe('cubby-01-dashboard.webp');
  });
});

describe('captureShot', () => {
  describe('viewport mode', () => {
    it.each([false, true])('restores prepared scroll after capture (failure=%s)', async (fails) => {
      const send = vi.fn(async (method: string, params: Record<string, unknown>) => {
        if (method === 'Page.captureScreenshot') {
          if (fails) throw new Error('Screenshot failed');
          return { data: 'image-data' };
        }
        if (String(params.expression).startsWith('window.scrollTo')) return { result: {} };
        return { result: { value: scroll } };
      });
      const operation = captureShot({ send } as unknown as DebuggerSession, shot);
      if (fails) await expect(operation).rejects.toThrow('Screenshot failed');
      else await expect(operation).resolves.toBe('data:image/webp;base64,image-data');

      expect(send).toHaveBeenCalledWith('Page.captureScreenshot', {
        format: 'webp',
        quality: 100,
        fromSurface: true,
        captureBeyondViewport: false,
      });
      expect(send).toHaveBeenLastCalledWith(
        'Runtime.evaluate',
        expect.objectContaining({
          expression: 'window.scrollTo(12, 640)',
        }),
      );
    });

    it('enables captureBeyondViewport with clip when selected in options', async () => {
      const clip = { x: 12, y: 640, width: 390, height: 844, scale: 1 };
      const send = vi.fn(async (method: string, params: Record<string, unknown>) => {
        if (method === 'Page.captureScreenshot') return { data: 'image-data' };
        if (String(params.expression).startsWith('window.scrollTo')) return { result: {} };
        return { result: { value: clip } };
      });
      const result = await captureShot({ send } as unknown as DebuggerSession, shot, {
        captureBeyondViewport: true,
      });
      expect(result).toBe('data:image/webp;base64,image-data');
      expect(send).toHaveBeenCalledWith('Page.captureScreenshot', {
        format: 'webp',
        quality: 100,
        fromSurface: true,
        captureBeyondViewport: true,
        clip,
      });
      expect(send).toHaveBeenLastCalledWith(
        'Runtime.evaluate',
        expect.objectContaining({
          expression: 'window.scrollTo(12, 640)',
        }),
      );
    });
  });

  describe('full-page mode', () => {
    it('always captures beyond the viewport for a full-page shot', async () => {
      const send = vi.fn(async (method: string) => {
        if (method === 'Page.getLayoutMetrics') {
          return {
            cssContentSize: { width: 640, height: 1200 },
            cssLayoutViewport: { clientWidth: 195, clientHeight: 422 },
            cssVisualViewport: { zoom: 2 },
          };
        }
        if (method === 'Page.captureScreenshot') {
          return { data: 'full-page-data' };
        }
        return { result: {} };
      });
      const result = await captureShot({ send } as unknown as DebuggerSession, {
        ...shot,
        capture: { mode: 'full-page' },
      });
      expect(result).toBe('data:image/webp;base64,full-page-data');
      expect(send).toHaveBeenCalledWith('Page.captureScreenshot', {
        format: 'webp',
        quality: 100,
        fromSurface: true,
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: 390, height: 2400, scale: 1 },
      });
    });

    it('allows the run-level full-page option to override a viewport shot', async () => {
      const send = vi.fn(async (method: string) => {
        if (method === 'Page.getLayoutMetrics') {
          return {
            cssContentSize: { width: 640, height: 1200 },
            cssLayoutViewport: { clientWidth: 390, clientHeight: 844 },
            cssVisualViewport: { zoom: 1 },
          };
        }
        if (method === 'Page.captureScreenshot') {
          return { data: 'full-page-data' };
        }
        return { result: {} };
      });
      const result = await captureShot({ send } as unknown as DebuggerSession, shot, {
        fullPage: true,
      });
      expect(result).toBe('data:image/webp;base64,full-page-data');
      expect(send).toHaveBeenCalledWith('Page.captureScreenshot', {
        format: 'webp',
        quality: 100,
        fromSurface: true,
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: 390, height: 1200, scale: 1 },
      });
    });
  });

  describe('element mode', () => {
    it('defaults captureBeyondViewport to false unless selected in options', async () => {
      const send = vi.fn(async (method: string) => {
        if (method === 'Runtime.evaluate') {
          return { result: { value: { x: 20, y: 100, width: 350, height: 200 } } };
        }
        if (method === 'Page.getLayoutMetrics') return { cssVisualViewport: { zoom: 1 } };
        if (method === 'Page.captureScreenshot') {
          return { data: 'element-data' };
        }
        return { result: {} };
      });
      const result = await captureShot({ send } as unknown as DebuggerSession, {
        ...shot,
        capture: { mode: 'element', selector: '#target-card' },
      });
      expect(result).toBe('data:image/webp;base64,element-data');
      expect(send).toHaveBeenCalledWith('Page.captureScreenshot', {
        format: 'webp',
        quality: 100,
        fromSurface: true,
        captureBeyondViewport: false,
        clip: { x: 20, y: 100, width: 350, height: 200, scale: 1 },
      });
    });

    it('enables captureBeyondViewport when specified on shot capture options', async () => {
      const send = vi.fn(async (method: string) => {
        if (method === 'Runtime.evaluate') {
          return { result: { value: { x: 20, y: 100, width: 350, height: 200 } } };
        }
        if (method === 'Page.getLayoutMetrics') return { cssVisualViewport: { zoom: 1 } };
        if (method === 'Page.captureScreenshot') {
          return { data: 'element-data' };
        }
        return { result: {} };
      });
      const result = await captureShot({ send } as unknown as DebuggerSession, {
        ...shot,
        capture: { mode: 'element', selector: '#target-card', captureBeyondViewport: true },
      });
      expect(result).toBe('data:image/webp;base64,element-data');
      expect(send).toHaveBeenCalledWith('Page.captureScreenshot', {
        format: 'webp',
        quality: 100,
        fromSurface: true,
        captureBeyondViewport: true,
        clip: { x: 20, y: 100, width: 350, height: 200, scale: 1 },
      });
    });
  });
});

describe('cropping', () => {
  const capture = async (target: Shot, crop?: Crop, view = {}) => {
    const send = vi.fn<(method: string, params: Record<string, unknown>) => Promise<unknown>>(
      async (method) => {
        if (method === 'Page.captureScreenshot') return { data: 'image-data' };
        if (method === 'Page.getLayoutMetrics') {
          return {
            cssVisualViewport: {
              pageX: 12,
              pageY: 640,
              clientWidth: 400,
              clientHeight: 800,
              scale: 1,
              zoom: 1,
              ...view,
            },
          };
        }
        // The scroll position, or an element's rectangle.
        return { result: { value: { x: 12, y: 640, width: 400, height: 800 } } };
      },
    );
    await captureShot({ send } as unknown as DebuggerSession, target, { crop });
    const params = send.mock.calls.find(([method]) => method === 'Page.captureScreenshot')![1];
    return { params, send };
  };

  it('measures the crop in preset pixels when the page is zoomed', async () => {
    // A 400 × 800 preset at 200% shows 200 × 400 page pixels.
    const { params } = await capture(
      shot,
      { left: 100, bottom: '50%' },
      { zoom: 2, clientWidth: 200, clientHeight: 400 },
    );
    expect(params.clip).toEqual({ x: 124, y: 1280, width: 300, height: 400, scale: 1 });
  });

  it('measures the crop in preset pixels when a wide page is scaled to fit', async () => {
    // A 400 × 800 preset showing an 800px-wide page at half size.
    const { params } = await capture(
      shot,
      { left: 100, bottom: '50%' },
      { scale: 0.5, clientWidth: 800, clientHeight: 1600 },
    );
    expect(params.clip).toEqual({ x: 212, y: 640, width: 600, height: 800, scale: 0.5 });
  });

  it('scales an element with browser zoom before cropping it', async () => {
    const element = { ...shot, capture: { mode: 'element' as const, selector: '#card' } };
    const { params } = await capture(element, { left: 100 }, { zoom: 2 });
    expect(params.clip).toEqual({ x: 124, y: 1280, width: 700, height: 1600, scale: 1 });
  });

  it('trims pixels and percentages without moving the page', async () => {
    const { params, send } = await capture(shot, { left: 100, right: '25%', bottom: '10%' });
    expect(params).toMatchObject({
      captureBeyondViewport: false,
      clip: { x: 112, y: 640, width: 200, height: 720, scale: 1 },
    });
    expect(send).toHaveBeenLastCalledWith(
      'Runtime.evaluate',
      expect.objectContaining({ expression: 'window.scrollTo(12, 640)' }),
    );
  });

  it("uses a shot's own crop instead of the run's, including an empty one", async () => {
    const own = await capture(
      { ...shot, capture: { mode: 'viewport', crop: { top: 50 } } },
      { left: 100 },
    );
    expect(own.params.clip).toEqual({ x: 12, y: 690, width: 400, height: 750, scale: 1 });
    const none = await capture({ ...shot, capture: { mode: 'viewport', crop: {} } }, { left: 100 });
    expect(none.params).not.toHaveProperty('clip');
  });

  it('fails when nothing would be left', async () => {
    await expect(capture(shot, { left: 300, right: '50%' })).rejects.toThrow(
      'The crop leaves nothing of the 400 × 800 capture.',
    );
  });
});

describe('downloadScreenshot', () => {
  it('downloads from a blob URL so the file keeps its name, then releases it', async () => {
    const download = vi.fn(async () => 7);
    vi.stubGlobal('chrome', { downloads: { download } });
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:shot');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      const started = await downloadScreenshot(
        'data:image/webp;base64,UklGRg==',
        'say-cheese-localhost/demo',
        'demo-01-overview.webp',
      );
      expect(started.id).toBe(7);
      expect(create.mock.calls[0]?.[0]).toMatchObject({ type: 'image/webp' });
      expect(download).toHaveBeenCalledWith({
        url: 'blob:shot',
        filename: 'say-cheese-localhost/demo/demo-01-overview.webp',
        conflictAction: 'overwrite',
        saveAs: false,
      });
      expect(revoke).not.toHaveBeenCalled();
      started.release();
      expect(revoke).toHaveBeenCalledWith('blob:shot');
    } finally {
      vi.unstubAllGlobals();
      create.mockRestore();
      revoke.mockRestore();
    }
  });

  it('restates the output path when Chrome asks for the download filename', async () => {
    const listeners: Array<
      (item: { url: string; finalUrl: string }, suggest: (value: object) => void) => void
    > = [];
    vi.stubGlobal('chrome', {
      downloads: {
        download: vi.fn(async () => 7),
        onDeterminingFilename: {
          addListener: (fn: (typeof listeners)[number]) => listeners.push(fn),
        },
      },
    });
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mine');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      const started = await downloadScreenshot('data:image/webp;base64,UklGRg==', 'out', 'a.webp');
      const suggest = vi.fn();
      listeners[0]!({ url: 'blob:mine', finalUrl: 'blob:mine' }, suggest);
      expect(suggest).toHaveBeenCalledWith({ filename: 'out/a.webp', conflictAction: 'overwrite' });

      // Other extensions' downloads, and ours once released, are left alone.
      const ignored = vi.fn();
      listeners[0]!(
        { url: 'https://example.test/x.zip', finalUrl: 'https://example.test/x.zip' },
        ignored,
      );
      started.release();
      listeners[0]!({ url: 'blob:mine', finalUrl: 'blob:mine' }, ignored);
      expect(ignored).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      create.mockRestore();
      revoke.mockRestore();
    }
  });

  it('releases the blob URL when Chrome refuses the download', async () => {
    vi.stubGlobal('chrome', {
      downloads: {
        download: vi.fn(async () => {
          throw new Error('Invalid filename');
        }),
      },
    });
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:shot');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      await expect(
        downloadScreenshot('data:image/webp;base64,UklGRg==', 'out', 'a.webp'),
      ).rejects.toThrow('Invalid filename');
      expect(revoke).toHaveBeenCalledWith('blob:shot');
    } finally {
      vi.unstubAllGlobals();
      create.mockRestore();
      revoke.mockRestore();
    }
  });
});
