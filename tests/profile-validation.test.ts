import { describe, expect, it } from 'vitest';
import {
  isOriginRelativePath,
  validateProfile,
  validateViewport,
  type CaptureProfile,
} from '../src/profiles/schema';
import { VIEWPORTS } from '../src/profiles/viewports';

function profile(overrides: Partial<CaptureProfile> = {}): CaptureProfile {
  return {
    id: 'demo',
    label: 'Demo',
    defaultBaseUrl: 'http://localhost:5173',
    outputDirectory: 'say-cheese-localhost/demo',
    defaultViewport: 'phone',
    shots: [
      {
        id: 'home',
        label: 'Home',
        path: '/',
        filename: 'home.webp',
        enabledByDefault: true,
      },
    ],
    ...overrides,
  };
}

describe('validateProfile', () => {
  it('accepts the bundled profile shape', () => {
    expect(validateProfile(profile(), VIEWPORTS)).toEqual([]);
  });

  it('detects case-insensitive duplicate IDs and filenames', () => {
    const candidate = profile();
    candidate.shots.push({
      ...candidate.shots[0]!,
      id: 'HOME',
      filename: 'HOME.WEBP',
    });
    expect(validateProfile(candidate, VIEWPORTS)).toEqual(
      expect.arrayContaining(['Duplicate shot ID "HOME".', 'Duplicate filename "HOME.WEBP".']),
    );
  });

  it('rejects unknown viewports, absolute output paths, and cross-origin routes', () => {
    const candidate = profile({ defaultViewport: 'cinema', outputDirectory: 'C:\\captures' });
    candidate.shots[0]!.path = '//example.com/private';
    expect(validateProfile(candidate, VIEWPORTS)).toEqual(
      expect.arrayContaining([
        'Profile "demo" has an unsafe output directory.',
        'Profile "demo" references unknown viewport "cinema".',
        'Shot "home" must use a same-origin absolute path.',
      ]),
    );
  });

  it('rejects nested filenames, invalid captureBeyondViewport, and incomplete element captures', () => {
    const candidate = profile();
    candidate.shots[0]!.filename = 'nested\\home.webp';
    candidate.shots[0]!.capture = {
      mode: 'element',
      captureBeyondViewport: 'yes' as unknown as boolean,
    };
    expect(validateProfile(candidate, VIEWPORTS)).toEqual(
      expect.arrayContaining([
        'Shot "home" has an unsafe filename.',
        'Shot "home" uses element capture without a selector.',
        'Shot "home" captureBeyondViewport must be a boolean.',
      ]),
    );
  });

  it('accepts pixel and percentage crops and rejects ones that cannot work', () => {
    const errorsFor = (crop: unknown) => {
      const candidate = profile();
      candidate.shots[0]!.capture = { mode: 'viewport', crop: crop as never };
      return validateProfile(candidate, VIEWPORTS);
    };
    expect(errorsFor({ left: 240, bottom: '12.5%' })).toEqual([]);
    expect(errorsFor({})).toEqual([]);
    for (const value of [-1, '10', '100%', 'wide', null]) {
      expect(errorsFor({ left: value })).toEqual([
        'Shot "home" crop "left" must be pixels such as 120, or a percentage such as "10%".',
      ]);
    }
    expect(errorsFor({ x: 10 })).toEqual(['Shot "home" crop has unknown edge "x".']);
    expect(errorsFor([])).toHaveLength(1);
    expect(errorsFor({ left: '60%', right: '40%' })).toEqual([
      'Shot "home" crop left and right leave no width.',
    ]);
  });

  it('accepts IANA timezones and rejects unknown ones', () => {
    expect(validateProfile(profile({ timezone: 'America/New_York' }), VIEWPORTS)).toEqual([]);
    expect(validateProfile(profile({ timezone: 'Nowhere/City' }), VIEWPORTS)).toEqual([
      'Profile "demo" has an unknown timezone "Nowhere/City".',
    ]);
  });

  it('validates the optional base URL hint', () => {
    expect(validateProfile(profile({ baseUrlHint: 'Start the QA server.' }), VIEWPORTS)).toEqual(
      [],
    );
    for (const baseUrlHint of ['  ', 'x'.repeat(161)]) {
      expect(validateProfile(profile({ baseUrlHint }), VIEWPORTS)).toEqual([
        'Profile "demo" baseUrlHint must be 1–160 characters.',
      ]);
    }
  });

  it('accepts tuned timeouts and rejects unknown, out-of-range, or inconsistent ones', () => {
    expect(
      validateProfile(profile({ timeouts: { shotMs: 90_000, assetsMs: 30_000 } }), VIEWPORTS),
    ).toEqual([]);
    const invalid = profile({
      timeouts: { shotMs: 500, navigationMs: 1.5, typo: 1 } as never,
    });
    expect(validateProfile(invalid, VIEWPORTS)).toEqual(
      expect.arrayContaining([
        'Profile "demo" timeout "shotMs" must be 1000–600000 ms.',
        'Profile "demo" timeout "navigationMs" must be 1000–600000 ms.',
        'Profile "demo" has unknown timeout "typo".',
      ]),
    );
    expect(
      validateProfile(profile({ timeouts: { shotMs: 20_000, navigationMs: 30_000 } }), VIEWPORTS),
    ).toEqual(['Profile "demo" timeout "navigationMs" exceeds "shotMs".']);
  });
});

describe('malformed manifests', () => {
  const malformed = (value: unknown) => validateProfile(value as CaptureProfile, VIEWPORTS);

  it('reports non-object timeouts and preflight instead of throwing', () => {
    expect(malformed({ ...profile(), timeouts: null })).toEqual(['"timeouts" must be an object.']);
    expect(malformed({ ...profile(), preflight: {} })).toEqual([
      '"preflight" needs a "path" string and an "expected" object.',
    ]);
  });

  it('reports malformed list items instead of throwing', () => {
    const shot = profile().shots[0]!;
    expect(
      malformed({
        ...profile(),
        requestReplacements: [null],
        shots: [{ ...shot, ready: [null], actions: [null, { type: 'click' }] }],
      }),
    ).toEqual([
      'Request replacement 1 needs a "urlPattern" string and an "assetPaths" list of strings.',
      'Shot "home" ready condition 1 needs a "type" of selector or url.',
      'Shot "home" action 1 uses an unsupported type.',
      'Shot "home" action 2 needs a "selector" or "text" string.',
    ]);
  });

  it('rejects unknown ready types, actions, and capture modes', () => {
    const shot = profile().shots[0]!;
    expect(
      malformed({
        ...profile(),
        shots: [
          {
            ...shot,
            ready: [{ type: 'selecter', selector: '#app' }, { type: 'url' }],
            actions: [{ type: 'hover', selector: '#menu' }],
            capture: { mode: 'element', selector: 5 },
          },
        ],
      }),
    ).toEqual([
      'Shot "home" capture "selector" must be a string.',
      'Shot "home" ready condition 1 needs a "type" of selector or url.',
      'Shot "home" ready condition 2 needs a "pattern" string.',
      'Shot "home" action 1 uses an unsupported type "hover".',
    ]);
    expect(malformed({ ...profile(), shots: [{ ...shot, capture: { mode: 'page' } }] })).toEqual([
      'Shot "home" "capture" needs a "mode" of viewport, full-page, or element.',
    ]);
  });

  it('accepts actions that find an element by text, with or without a selector', () => {
    const candidate = profile();
    candidate.shots[0]!.actions = [
      { type: 'wait-for-selector', text: 'Recent' },
      { type: 'click', selector: 'main', text: 'Start' },
      { type: 'scroll-to', text: 'Ready to use' },
    ];
    expect(validateProfile(candidate, VIEWPORTS)).toEqual([]);
  });

  it('rejects element actions with neither a selector nor usable text', () => {
    const candidate = profile();
    candidate.shots[0]!.actions = [
      { type: 'scroll-to', text: '   ' },
      { type: 'click', selector: ' ' },
      { type: 'wait-for-selector', text: 'x'.repeat(201) },
    ];
    expect(validateProfile(candidate, VIEWPORTS)).toEqual([
      'Shot "home" has action text that is empty or over 200 characters.',
      'Shot "home" has an empty action selector.',
      'Shot "home" has action text that is empty or over 200 characters.',
    ]);
    expect(
      validateProfile(
        { ...profile(), shots: [{ ...profile().shots[0]!, actions: [{ type: 'scroll-to' }] }] },
        VIEWPORTS,
      ),
    ).toEqual(['Shot "home" action 1 needs a "selector" or "text" string.']);
  });

  it('accepts an optional flag only on clicks, and only as a boolean', () => {
    const errorsFor = (action: object) => {
      const candidate = profile();
      candidate.shots[0]!.actions = [action] as never;
      return validateProfile(candidate, VIEWPORTS);
    };
    expect(errorsFor({ type: 'click', text: 'One phone', optional: true })).toEqual([]);
    expect(errorsFor({ type: 'click', text: 'One phone', optional: 'yes' })).toEqual([
      'Shot "home" action 1 "optional" must be true or false.',
    ]);
    for (const action of [
      { type: 'scroll-to', text: 'Recent', optional: true },
      { type: 'delay', milliseconds: 10, optional: true },
    ]) {
      expect(errorsFor(action)).toEqual([
        'Shot "home" action 1 cannot be optional; only a click can.',
      ]);
    }
  });

  it('rejects unsafe, duplicate, and non-string project filenames', () => {
    const errorsFor = (...names: unknown[]) => {
      const candidate = profile();
      candidate.shots = names.map((projectFilename, index) => ({
        ...candidate.shots[0]!,
        id: `shot-${index}`,
        filename: `shot-${index}.webp`,
        projectFilename: projectFilename as string,
      }));
      return validateProfile(candidate, VIEWPORTS);
    };
    expect(errorsFor('home.webp', undefined)).toEqual([]);
    expect(errorsFor('../home.webp', 'home.png')).toEqual([
      'Shot "shot-0" has an unsafe project filename.',
      'Shot "shot-1" has an unsafe project filename.',
    ]);
    expect(errorsFor('home.webp', 'HOME.webp')).toEqual([
      'Duplicate project filename "HOME.webp".',
    ]);
    expect(errorsFor(7)).toEqual(['Shot "shot-0" "projectFilename" must be a string.']);
  });

  it('reports missing fields and non-object shots', () => {
    expect(malformed(null)).toEqual(['The profile must be a JSON object.']);
    expect(malformed({ ...profile(), label: 3, shots: [7] })).toEqual([
      'The profile needs a "label" string.',
      'Shot 1 must be an object.',
    ]);
  });

  it('rejects non-numeric timeouts, offsets, and order', () => {
    const shot = profile().shots[0]!;
    expect(
      malformed({
        ...profile(),
        order: 'first',
        shots: [
          {
            ...shot,
            ready: [{ type: 'selector', selector: '#app', timeoutMs: 'soon' }],
            actions: [{ type: 'scroll-to', selector: '#list', topOffset: 'top' }],
          },
        ],
      }),
    ).toEqual([
      'Profile "demo" order must be an integer.',
      'Shot "home" has an invalid scroll offset.',
      'Shot "home" has a non-positive readiness timeout.',
    ]);
  });
});

describe('viewport and route validation', () => {
  it('uses iPhone 14 Pro Max as the default phone size', () => {
    expect(VIEWPORTS.find((viewport) => viewport.id === 'phone')).toMatchObject({
      width: 430,
      height: 932,
      deviceScaleFactor: 3,
      mobile: true,
      touch: true,
    });
  });

  it('keeps every viewport preset ID unique and valid', () => {
    expect(new Set(VIEWPORTS.map((viewport) => viewport.id)).size).toBe(VIEWPORTS.length);
    expect(VIEWPORTS.flatMap(validateViewport)).toEqual([]);
  });

  it('rejects invalid viewport dimensions and DPR', () => {
    expect(
      validateViewport({
        id: 'bad',
        label: 'Bad',
        width: 10,
        height: 0,
        deviceScaleFactor: 8,
        mobile: false,
        touch: false,
      }),
    ).toHaveLength(3);
  });

  it('allows same-origin paths with queries and rejects protocol-relative URLs', () => {
    expect(isOriginRelativePath('/fixture/?state=details')).toBe(true);
    expect(isOriginRelativePath('//example.com')).toBe(false);
    expect(isOriginRelativePath('/\\example.com')).toBe(false);
  });
});
