import { describe, expect, it } from 'vitest';
import { PROFILES } from '../src/profiles';
import { validateProfile } from '../src/profiles/schema';
import { VIEWPORTS } from '../src/profiles/viewports';

const cubbyShots = PROFILES.find((profile) => profile.id === 'cubby')!.shots;

// The shots' numbered order, which file names depend on.
const numberedFirst = [
  'dashboard',
  'dashboard-recent',
  'tasks',
  'limits',
  'screentimer',
  'enrichment',
  'schedule',
  'gym-workout',
  'illness',
  'sleep',
  'coffee',
  'meals',
  'jobs',
  'expiry',
  'stock',
  'market',
  'finance',
  'vouchers',
  'growing-up',
  'feed',
  'play',
  'beep',
  'beep-driver',
  'bus-driver',
];

const appCoverageShots = [
  'gym-exercise',
  'timeline',
  'calendar',
  'household',
  'track',
  'apps',
  'beep-driver-trip',
  'bus-driver-cab',
];

const shotOrder = [...numberedFirst, ...appCoverageShots];

// Screenshots the case study uses. These start selected, so a default run covers the site.
const setupShots = ['beep-driver', 'bus-driver'];
const caseStudyShots = [
  ...numberedFirst.filter((id) => !setupShots.includes(id)),
  'timeline',
  'beep-driver-trip',
  'bus-driver-cab',
];

describe('Cubby shot curation', () => {
  it('registers Cubby as a selectable capture profile', () => {
    expect(PROFILES.map((profile) => profile.id)).toContain('cubby');
  });

  it('keeps a stable order and numbered file names', () => {
    expect(cubbyShots.map((shot) => shot.id)).toEqual(shotOrder);
    expect(cubbyShots.map((shot) => shot.filename)).toEqual(
      shotOrder.map((id, index) => `cubby-${String(index + 1).padStart(2, '0')}-${id}.webp`),
    );
  });

  it('selects exactly the case study screenshots by default', () => {
    expect(cubbyShots.filter((shot) => shot.enabledByDefault).map((shot) => shot.id)).toEqual(
      caseStudyShots,
    );
  });

  it('does not bring back retired shots or removed Cubby features', () => {
    const ids = cubbyShots.map((shot) => shot.id);
    for (const retired of ['market-scan', 'gym', 'coffee-brews', 'travel', 'journal-recap']) {
      expect(ids).not.toContain(retired);
    }
  });

  it('uses Workouts routes rather than the redirecting Gym ones', () => {
    expect(cubbyShots.filter((shot) => shot.path.startsWith('/app/gym'))).toEqual([]);
  });

  it('captures the desktop screens at 3840 × 2160 into their own folder', () => {
    const desktop = PROFILES.find((profile) => profile.id === 'cubby-desktop')!;
    const viewport = VIEWPORTS.find((candidate) => candidate.id === desktop.defaultViewport)!;
    expect([
      viewport.width * viewport.deviceScaleFactor,
      viewport.height * viewport.deviceScaleFactor,
    ]).toEqual([3840, 2160]);
    expect(desktop.outputDirectory).toBe('say-cheese-localhost/cubby-desktop');
    expect(desktop.shots.map((shot) => shot.id)).toEqual([
      'dashboard',
      'limits',
      'schedule',
      'growing-up',
      'feed',
      'play',
    ]);
  });

  it('gives site images names that phone and desktop never share', () => {
    const desktop = PROFILES.find((profile) => profile.id === 'cubby-desktop')!.shots;
    const named = cubbyShots.filter((shot) => shot.projectFilename).map((shot) => shot.id);
    expect(named).toEqual([...numberedFirst, 'timeline', 'beep-driver-trip', 'bus-driver-cab']);
    expect(cubbyShots[0]!.projectFilename).toBe('dashboard.webp');
    expect(desktop[0]!.projectFilename).toBe('dashboard-desktop.webp');
    const names = [...cubbyShots, ...desktop].flatMap((shot) => shot.projectFilename ?? []);
    expect(new Set(names).size).toBe(names.length);
  });

  it('is valid profile data before Cubby activation', () => {
    expect(
      validateProfile(
        {
          id: 'cubby',
          label: 'Cubby',
          defaultBaseUrl: 'http://localhost:5173',
          outputDirectory: 'say-cheese-localhost/cubby',
          defaultViewport: 'phone',
          shots: cubbyShots,
        },
        VIEWPORTS,
      ),
    ).toEqual([]);
  });
});
