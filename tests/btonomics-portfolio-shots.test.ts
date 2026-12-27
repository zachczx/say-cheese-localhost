import { describe, expect, it } from 'vitest';
import { PROFILES } from '../src/profiles';
import { VIEWPORTS } from '../src/profiles/viewports';

const btonomics = PROFILES.find((profile) => profile.id === 'btonomics')!;

// Images the BTOnomics case study imports under names that differ from the shot ID.
const caseStudyNames: Record<string, string> = { home: 'main.webp', 'all-posts': 'topics.webp' };

const shotOrder = [
  'home',
  'home-guides',
  'home-verdicts',
  'home-latest',
  'home-categories',
  'guides',
  'guides-all',
  'verdicts',
  'verdicts-cards',
  'review',
  'review-verdict',
  'guide-post',
  'all-posts',
  'category',
  'tag',
  'about',
  'search',
];

describe('BTOnomics shot curation', () => {
  it('keeps a stable order and numbered file names', () => {
    expect(btonomics.shots.map((shot) => shot.id)).toEqual(shotOrder);
    expect(btonomics.shots.map((shot) => shot.filename)).toEqual(
      shotOrder.map((id, index) => `btonomics-${String(index + 1).padStart(2, '0')}-${id}.webp`),
    );
  });

  it('copies each image under the name the case study uses', () => {
    for (const shot of btonomics.shots) {
      expect(shot.projectFilename).toBe(caseStudyNames[shot.id] ?? `${shot.id}.webp`);
    }
  });

  it('selects every shot that needs no typing', () => {
    expect(btonomics.shots.filter((shot) => !shot.enabledByDefault).map((shot) => shot.id)).toEqual(
      ['search'],
    );
  });

  it('captures desktop pages at the 3840 × 2160 size the case study uses', () => {
    const viewport = VIEWPORTS.find((candidate) => candidate.id === btonomics.defaultViewport)!;
    expect(viewport.mobile).toBe(false);
    expect(viewport.width * viewport.deviceScaleFactor).toBe(3840);
    expect(viewport.height * viewport.deviceScaleFactor).toBe(2160);
  });
});
