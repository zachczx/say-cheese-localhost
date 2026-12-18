import { MAX_TARGET_TEXT_LENGTH, type CaptureAction, type ElementTarget } from '../profiles/schema';
import { delay, runWithTimeout, throwIfAborted } from './async';
import type { DebuggerSession } from './debugger';
import { evaluate } from './readiness';
import { wildcardToRegExp } from './url';

/** Space left between a scrolled-to element and the header above it, in CSS pixels. */
export const SCROLL_GAP_PX = 12;

export interface ActionDriver {
  waitFor(target: ElementTarget, timeoutMs?: number): Promise<void>;
  /** With `optional`, does nothing when no element matches. */
  click(target: ElementTarget, optional?: boolean): Promise<void>;
  selectIndex(selector: string, index: number): Promise<void>;
  /** Resolves with a warning when the element could not be brought to the top. */
  scrollTo(target: ElementTarget, topOffset?: number): Promise<string | void>;
  waitForUrl(pattern: string, timeoutMs?: number): Promise<void>;
  delay(milliseconds: number): Promise<void>;
}

/** Runs the actions in order and returns any warnings they raised. */
export async function runActions(
  actions: CaptureAction[],
  driver: ActionDriver,
  options: {
    signal?: AbortSignal;
    onAction?: (action: CaptureAction, index: number) => void;
  } = {},
): Promise<string[]> {
  const warnings: string[] = [];
  for (const [index, action] of actions.entries()) {
    throwIfAborted(options.signal);
    options.onAction?.(action, index);
    try {
      switch (action.type) {
        case 'wait-for-selector':
          await driver.waitFor(action, action.timeoutMs);
          break;
        case 'click':
          await driver.click(action, action.optional);
          break;
        case 'select-index':
          await driver.selectIndex(action.selector, action.index);
          break;
        case 'scroll-to': {
          const warning = await driver.scrollTo(action, action.topOffset);
          if (warning) warnings.push(warning);
          break;
        }
        case 'wait-for-url':
          await driver.waitForUrl(action.pattern, action.timeoutMs);
          break;
        case 'delay':
          await driver.delay(action.milliseconds);
          break;
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Action ${index + 1} (${action.type}) failed.${describeTarget(action)} ${detail}`,
        { cause: error },
      );
    }
  }
  return warnings;
}

function describeTarget(action: CaptureAction): string {
  let description = '';
  if ('selector' in action && action.selector) description += ` Selector: ${action.selector}.`;
  if ('text' in action && action.text) description += ` Text: "${normalizeText(action.text)}".`;
  return description;
}

/** Text is matched with its whitespace collapsed, as a reader sees it. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Page source for a function `(selector, text)` that finds an element and
 * returns `{ element }` or `{ error }`, with `missing` when nothing matched.
 * A selector alone keeps its first match, as before. Text matches the visible text of an element exactly, after
 * whitespace is collapsed; when an element and its child both match, the child
 * wins. Text that matches several separate elements is an error, so a profile
 * never frames the wrong one without saying so.
 */
const LOCATE_SOURCE = `(selector, text) => {
  if (text === null) {
    const element = document.querySelector(selector);
    return element instanceof HTMLElement
      ? { element }
      : { error: 'No element matches the selector.', missing: true };
  }
  const normalize = (value) => (value ?? '').replace(/\\s+/g, ' ').trim();
  const visible = (element) => {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = getComputedStyle(element);
    return style.visibility !== 'hidden' && style.visibility !== 'collapse';
  };
  const pool = selector ? document.querySelectorAll(selector) : document.body.querySelectorAll('*');
  const matches = [];
  for (const element of pool) {
    if (!(element instanceof HTMLElement)) continue;
    if (!normalize(element.textContent).includes(text)) continue;
    if (normalize(element.innerText) === text && visible(element)) matches.push(element);
  }
  const innermost = matches.filter((element) =>
    !matches.some((other) => other !== element && element.contains(other)));
  const where = selector ? ' inside the selector' : '';
  if (innermost.length === 0) {
    return { error: 'No visible element' + where + ' has this text.', missing: true };
  }
  if (innermost.length > 1) {
    return { error: 'The text matches ' + innermost.length + ' elements' + where + '. Add a selector to pick one.' };
  }
  return { element: innermost[0] };
}`;

/**
 * Page source for a function `(element)` that returns how far down the
 * viewport fixed and sticky headers reach, ignoring any that hold `element`.
 */
const HEADER_BOTTOM_SOURCE = `(element) => {
  let bottom = 0;
  for (const node of document.body.querySelectorAll('*')) {
    if (element && (node === element || node.contains(element) || element.contains(node))) continue;
    const style = getComputedStyle(node);
    if (style.position !== 'fixed' && style.position !== 'sticky') continue;
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
    const rect = node.getBoundingClientRect();
    if (rect.height <= 0 || rect.top > 1 || rect.bottom <= 0) continue;
    if (rect.bottom > innerHeight * 0.4 || rect.width < innerWidth * 0.5) continue;
    bottom = Math.max(bottom, rect.bottom);
  }
  return bottom;
}`;

/** A page function, as source, that finds the target: `{ element }` or `{ error }`. */
export function locateScript(target: ElementTarget): string {
  const selector = JSON.stringify(target.selector ?? null);
  const text = JSON.stringify(target.text === undefined ? null : normalizeText(target.text));
  return `(() => (${LOCATE_SOURCE})(${selector}, ${text}))`;
}

/**
 * Page source that scrolls the target to the top of the viewport, below any
 * fixed or sticky header. Headers are measured after scrolling, because many
 * apps change their bar once the page moves. An explicit `topOffset` skips the
 * measurement. Resolves with `{ ok, reason?, warning? }`.
 */
export function scrollToScript(target: ElementTarget, topOffset?: number): string {
  const offset = topOffset === undefined ? 'null' : String(Number(topOffset));
  return `(async () => {
    const located = ${locateScript(target)}();
    if (located.error) return { ok: false, reason: located.error };
    const element = located.element;
    const fixedOffset = ${offset};
    const gap = ${SCROLL_GAP_PX};
    const headerBottom = ${HEADER_BOTTOM_SOURCE};
    const nextFrame = () => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const scrollTo = (offset) => {
      const top = element.getBoundingClientRect().top + scrollY - offset;
      window.scrollTo({ top, behavior: 'instant' });
    };

    let offset = fixedOffset ?? 0;
    scrollTo(offset);
    await nextFrame();
    if (fixedOffset === null) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const next = Math.round(headerBottom(element)) + gap;
        if (next === offset) break;
        offset = next;
        scrollTo(offset);
        await nextFrame();
      }
    }

    const landed = element.getBoundingClientRect().top;
    if (Math.abs(landed - offset) <= 2) return { ok: true };
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const where = Math.round(landed) + ' px from the top instead of ' + offset + ' px';
    return {
      ok: true,
      warning: atBottom
        ? 'The page is too short to bring the scroll target to the top. It sits ' + where + '.'
        : 'The scroll target moved after scrolling, so the page may still be changing. It sits ' + where + '.',
    };
  })()`;
}

/** Where the page is scrolled, and the heading that a text target could bring back to the top. */
export interface FramingPosition {
  scrollY: number;
  heading: string | null;
}

/**
 * Page source that reads the current framing: the scroll position and the
 * first heading at the top of the view, below any fixed header. A heading
 * counts only when its text finds it again, alone, so a saved framing
 * reproduces this view. At the top of the page there is nothing to remember.
 */
export function framingPositionScript(): string {
  return `(() => {
    const locate = ${LOCATE_SOURCE};
    const headerBottom = ${HEADER_BOTTOM_SOURCE};
    const normalize = (value) => (value ?? '').replace(/\\s+/g, ' ').trim();
    const position = { scrollY: Math.round(scrollY), heading: null };
    if (scrollY < 4) return position;
    const top = headerBottom(null);
    const candidates = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')]
      .filter((heading) => heading instanceof HTMLElement)
      .map((heading) => ({ heading, rect: heading.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width > 0 && rect.height > 0 &&
        rect.bottom > top && rect.top < innerHeight * 0.5)
      .sort((a, b) => a.rect.top - b.rect.top);
    for (const { heading } of candidates) {
      const text = normalize(heading.innerText);
      if (!text || text.length > ${MAX_TARGET_TEXT_LENGTH}) continue;
      const found = locate(null, text);
      if (found.element && (found.element === heading || heading.contains(found.element))) {
        position.heading = text;
        return position;
      }
    }
    return position;
  })()`;
}

export function createCdpActionDriver(
  session: DebuggerSession,
  signal?: AbortSignal,
): ActionDriver {
  return {
    async waitFor(target, timeoutMs = 15_000) {
      let reason = 'Element not found.';
      try {
        await runWithTimeout(
          async (timeoutSignal) => {
            while (true) {
              const found = await evaluate<{ ok: boolean; reason?: string }>(
                session,
                `(() => {
                  const located = ${locateScript(target)}();
                  return located.error ? { ok: false, reason: located.error } : { ok: true };
                })()`,
              );
              if (found.ok) return;
              reason = found.reason ?? reason;
              await delay(50, timeoutSignal);
            }
          },
          timeoutMs,
          'Element did not appear',
          signal,
        );
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new Error(`${reason} Waited ${timeoutMs} ms.`, { cause: error });
      }
    },
    async click(target, optional = false) {
      const result = await evaluate<{ ok: boolean; reason?: string }>(
        session,
        `(() => {
          const located = ${locateScript(target)}();
          if (located.missing && ${JSON.stringify(optional)}) return { ok: true };
          if (located.error) return { ok: false, reason: located.error };
          const matchedByText = ${JSON.stringify(target.text !== undefined)};
          // Text usually lands on a label inside the control, so click the control itself.
          const control = matchedByText
            ? located.element.closest('a, button, summary, label, [role="button"], [role="link"], [role="tab"]')
            : null;
          const element = control instanceof HTMLElement ? control : located.element;
          element.focus();
          element.click();
          return { ok: true };
        })()`,
      );
      if (!result.ok) throw new Error(result.reason);
    },
    async selectIndex(selector, index) {
      const result = await evaluate<{ ok: boolean; reason?: string }>(
        session,
        `(() => {
          const element = document.querySelector(${JSON.stringify(selector)});
          if (!(element instanceof HTMLSelectElement)) return { ok: false, reason: 'Select not found' };
          if (${index} < 0 || ${index} >= element.options.length) return { ok: false, reason: 'Option index is out of range' };
          element.selectedIndex = ${index};
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true };
        })()`,
      );
      if (!result.ok) throw new Error(result.reason);
    },
    async scrollTo(target, topOffset) {
      const result = await evaluate<{ ok: boolean; reason?: string; warning?: string }>(
        session,
        scrollToScript(target, topOffset),
        true,
      );
      if (!result.ok) throw new Error(result.reason);
      return result.warning;
    },
    async waitForUrl(pattern, timeoutMs = 15_000) {
      const matcher = wildcardToRegExp(pattern);
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        throwIfAborted(signal);
        if (matcher.test(await evaluate<string>(session, 'location.href'))) return;
        await delay(100, signal);
      }
      throw new Error(`URL did not match "${pattern}" (${timeoutMs} ms).`);
    },
    delay: (milliseconds) => delay(milliseconds, signal),
  };
}
