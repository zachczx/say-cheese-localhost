import { describe, expect, it } from 'vitest';

import { PROFILES } from '../src/profiles';
import { VIEWPORTS } from '../src/profiles/viewports';
import {
  normalizePreferences,
  recordSelection,
  restoreSelection,
} from '../src/storage/preferences';

describe('preference normalization', () => {
  it('fills defaults for a first run', () => {
    expect(normalizePreferences({}, PROFILES, VIEWPORTS)).toEqual({
      profileId: 'local-demo',
      viewportId: 'phone',
      baseUrls: {},
      selectedShots: {},
      knownShots: {},
      framings: {},
      continueOnError: true,
      retainWindowAfterFailure: false,
      captureBeyondViewport: false,
      fullPageCapture: false,
      crop: {},
      manualPreparation: true,
      pageZoomPercent: 100,
      colorScheme: 'system',
      imageFormat: 'webp',
      separateRunFolders: false,
      extraViewportIds: [],
    });
  });

  it('keeps valid saved values', () => {
    const normalized = normalizePreferences(
      {
        profileId: 'cubby',
        viewportId: 'desktop',
        colorScheme: 'dark',
        imageFormat: 'png',
        pageZoomPercent: 220,
        extraViewportIds: ['tablet'],
        manualPreparation: false,
      },
      PROFILES,
      VIEWPORTS,
    );
    expect(normalized).toMatchObject({
      profileId: 'cubby',
      viewportId: 'desktop',
      colorScheme: 'dark',
      imageFormat: 'png',
      pageZoomPercent: 220,
      extraViewportIds: ['tablet'],
      manualPreparation: false,
    });
  });

  it('drops removed profiles, viewports, and unknown values', () => {
    const normalized = normalizePreferences(
      {
        profileId: 'retired',
        viewportId: 'watch',
        colorScheme: 'sepia' as never,
        imageFormat: 'gif' as never,
        crop: { left: '120%' },
        pageZoomPercent: 9000,
        extraViewportIds: ['watch', 'laptop'],
      },
      PROFILES,
      VIEWPORTS,
    );
    expect(normalized).toMatchObject({
      profileId: 'local-demo',
      viewportId: 'phone',
      colorScheme: 'system',
      imageFormat: 'webp',
      crop: {},
      pageZoomPercent: 100,
      extraViewportIds: ['laptop'],
    });
  });
});

describe('restoring a saved selection', () => {
  const cubby = PROFILES.find((profile) => profile.id === 'cubby')!;
  const added = ['play', 'beep'];
  const load = (stored: Parameters<typeof normalizePreferences>[0]) =>
    normalizePreferences(stored, PROFILES, VIEWPORTS);

  it('selects the added shots for an older save without re-selecting cleared shots', () => {
    const preferences = load({ selectedShots: { cubby: ['dashboard', 'retired'] } });
    expect(restoreSelection(cubby, preferences)).toEqual(['dashboard', ...added]);
  });

  it('keeps a new shot cleared once the user clears it', () => {
    const preferences = load({ selectedShots: { cubby: ['dashboard'] } });
    restoreSelection(cubby, preferences);
    recordSelection(cubby, preferences, ['dashboard']);
    expect(restoreSelection(cubby, load(structuredClone(preferences)))).toEqual(['dashboard']);
  });

  it('selects default shots added later, but not optional ones', () => {
    const known = cubby.shots
      .map((shot) => shot.id)
      .filter((id) => id !== 'feed' && id !== 'household');
    const preferences = load({ selectedShots: { cubby: [] }, knownShots: { cubby: known } });
    expect(restoreSelection(cubby, preferences)).toEqual(['feed']);
  });
});
