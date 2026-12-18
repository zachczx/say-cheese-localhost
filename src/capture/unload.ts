import { delay } from './async';

const LEAVE_TIMEOUT_MS = 3_000;

/** Whether a debugger event is the page asking "Leave site?" before it unloads. */
export function isUnloadPrompt(method: string, params: object | undefined): boolean {
  return (
    method === 'Page.javascriptDialogOpening' &&
    (params as { type?: unknown } | undefined)?.type === 'beforeunload'
  );
}

/**
 * Moves a capture tab to a blank page, accepting any "Leave site?" prompt, so
 * its window can close. Once the debugger detaches nothing can answer that
 * prompt, and it would keep the window open. Call it while the debugger is
 * attached. It never rejects: closing goes ahead whatever happens here.
 */
export async function leavePage(tabId: number, timeoutMs = LEAVE_TIMEOUT_MS): Promise<void> {
  const target = { tabId };
  const answer = (source: chrome.debugger.Debuggee, method: string, params?: object): void => {
    if (source.tabId !== tabId || !isUnloadPrompt(method, params)) return;
    void chrome.debugger
      .sendCommand(target, 'Page.handleJavaScriptDialog', { accept: true })
      .catch(() => undefined);
  };
  const done = new AbortController();
  try {
    chrome.debugger.onEvent.addListener(answer);
    await Promise.race([
      chrome.debugger.sendCommand(target, 'Page.navigate', { url: 'about:blank' }),
      delay(timeoutMs, done.signal),
    ]);
  } catch {
    // The tab is gone or no longer debugged.
  } finally {
    done.abort();
    chrome.debugger?.onEvent?.removeListener(answer);
  }
}
