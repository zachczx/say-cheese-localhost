import { describe, expect, it, vi } from 'vitest';
import { normalizeText, runActions, type ActionDriver } from '../src/capture/actions';

function driver(): ActionDriver {
  return {
    waitFor: vi.fn().mockResolvedValue(undefined),
    click: vi.fn().mockResolvedValue(undefined),
    selectIndex: vi.fn().mockResolvedValue(undefined),
    scrollTo: vi.fn().mockResolvedValue(undefined),
    waitForUrl: vi.fn().mockResolvedValue(undefined),
    delay: vi.fn().mockResolvedValue(undefined),
  };
}

describe('runActions', () => {
  it('runs declarative actions in order', async () => {
    const calls: string[] = [];
    const mockDriver = driver();
    vi.mocked(mockDriver.click).mockImplementation(async () => void calls.push('click'));
    vi.mocked(mockDriver.selectIndex).mockImplementation(async () => void calls.push('select'));
    vi.mocked(mockDriver.scrollTo).mockImplementation(async () => void calls.push('scroll'));

    await runActions(
      [
        { type: 'click', selector: '#open' },
        { type: 'select-index', selector: 'select', index: 1 },
        { type: 'scroll-to', selector: '#target' },
      ],
      mockDriver,
    );
    expect(calls).toEqual(['click', 'select', 'scroll']);
  });

  it('passes a text target through and names it in failures', async () => {
    const mockDriver = driver();
    vi.mocked(mockDriver.scrollTo).mockRejectedValue(
      new Error('No visible element has this text.'),
    );
    await expect(
      runActions([{ type: 'scroll-to', text: '  Ready   to use ' }], mockDriver),
    ).rejects.toThrow('Action 1 (scroll-to) failed. Text: "Ready to use". No visible element');
    expect(mockDriver.scrollTo).toHaveBeenCalledWith(
      { type: 'scroll-to', text: '  Ready   to use ' },
      undefined,
    );
  });

  it('returns the warnings a scroll raises and keeps going', async () => {
    const mockDriver = driver();
    vi.mocked(mockDriver.scrollTo).mockResolvedValueOnce('The page is too short.');
    const warnings = await runActions(
      [
        { type: 'scroll-to', text: 'Recent' },
        { type: 'click', text: 'Start' },
      ],
      mockDriver,
    );
    expect(warnings).toEqual(['The page is too short.']);
    expect(mockDriver.click).toHaveBeenCalledOnce();
  });

  it('passes the optional flag to clicks', async () => {
    const mockDriver = driver();
    const action = { type: 'click', text: 'One phone', optional: true } as const;
    await runActions([action], mockDriver);
    expect(mockDriver.click).toHaveBeenCalledWith(action, true);
  });

  it('collapses whitespace in target text', () => {
    expect(normalizeText('\n Ready\t to   use \n')).toBe('Ready to use');
  });

  it('adds the action and selector to failures', async () => {
    const mockDriver = driver();
    vi.mocked(mockDriver.click).mockRejectedValue(new Error('not clickable'));
    await expect(runActions([{ type: 'click', selector: '#missing' }], mockDriver)).rejects.toThrow(
      'Action 1 (click) failed. Selector: #missing. not clickable',
    );
  });
});
