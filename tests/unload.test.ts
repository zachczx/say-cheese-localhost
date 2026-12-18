import { afterEach, describe, expect, it, vi } from 'vitest';

import { leavePage } from '../src/capture/unload';

type Listener = (source: { tabId: number }, method: string, params?: object) => void;

function stubDebugger(sendCommand: (target: object, method: string) => Promise<unknown>) {
  const listeners = new Set<Listener>();
  const send = vi.fn(sendCommand);
  vi.stubGlobal('chrome', {
    debugger: {
      sendCommand: send,
      onEvent: {
        addListener: (listener: Listener) => listeners.add(listener),
        removeListener: (listener: Listener) => listeners.delete(listener),
      },
    },
  });
  return { listeners, send };
}

const accepted = (send: ReturnType<typeof vi.fn>) =>
  send.mock.calls.filter(([, method]) => method === 'Page.handleJavaScriptDialog');

afterEach(() => vi.unstubAllGlobals());

describe('leavePage', () => {
  it('accepts only its own tab’s unload prompt', async () => {
    const { listeners, send } = stubDebugger(async (_target, method) => {
      if (method !== 'Page.navigate') return;
      for (const listener of listeners) {
        listener({ tabId: 8 }, 'Page.javascriptDialogOpening', { type: 'beforeunload' });
        listener({ tabId: 7 }, 'Page.javascriptDialogOpening', { type: 'confirm' });
        listener({ tabId: 7 }, 'Page.javascriptDialogOpening', { type: 'beforeunload' });
      }
    });
    await leavePage(7);
    expect(accepted(send)).toEqual([
      [{ tabId: 7 }, 'Page.handleJavaScriptDialog', { accept: true }],
    ]);
    expect(listeners.size).toBe(0);
  });

  it('gives up when the page does not respond or the tab is gone', async () => {
    const stuck = stubDebugger(() => new Promise(() => undefined));
    await expect(leavePage(7, 5)).resolves.toBeUndefined();
    expect(stuck.listeners.size).toBe(0);
    stubDebugger(async () => {
      throw new Error('No tab with given id 7.');
    });
    await expect(leavePage(7)).resolves.toBeUndefined();
  });
});
