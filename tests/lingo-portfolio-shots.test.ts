import { describe, expect, it } from 'vitest';
import { PROFILES } from '../src/profiles';
import { VIEWPORTS } from '../src/profiles/viewports';

const lingo = PROFILES.find((profile) => profile.id === 'lingo')!;

// Screenshots the Lingo case study imports, in chapter order, under the names it imports.
const caseStudyShots = [
  'home',
  'terms-directory',
  'terms-search-dc',
  'newbie-overview',
  'newbie-starter-terms',
  'newbie-attending-a-meeting',
  'confusables-overview',
  'confusables-different-meanings',
  'confusables-usage-and-grammar',
  'confusables-word-forms',
  'explore-change-trails',
  'explore-built-from-within-and-lookalikes',
  'explore-most-domains-and-longest',
  'quiz-overview',
  'quiz-starter-round',
];

// Pages the case study describes but does not show yet. They have a name for the site.
const newShots = ['term-mom', 'agency-govtech', 'methodology-evidence'];

const appCoverageShots = ['agencies', 'labs', 'saved'];

const shotOrder = [...caseStudyShots, ...newShots, ...appCoverageShots];

describe('Lingo shot curation', () => {
  it('registers Lingo as a selectable capture profile', () => {
    expect(PROFILES.map((profile) => profile.id)).toContain('lingo');
  });

  it('keeps a stable order and numbered file names', () => {
    expect(lingo.shots.map((shot) => shot.id)).toEqual(shotOrder);
    expect(lingo.shots.map((shot) => shot.filename)).toEqual(
      shotOrder.map((id, index) => `lingo-${String(index + 1).padStart(2, '0')}-${id}.webp`),
    );
  });

  it('copies each site screenshot under its shot ID', () => {
    for (const shot of lingo.shots) {
      expect(shot.projectFilename).toBe(
        appCoverageShots.includes(shot.id) ? undefined : `${shot.id}.webp`,
      );
    }
  });

  it('selects the site screenshots by default', () => {
    expect(lingo.shots.filter((shot) => shot.enabledByDefault).map((shot) => shot.id)).toEqual([
      ...caseStudyShots,
      ...newShots,
    ]);
  });

  it('captures at the 3000 × 1688 size the case study uses', () => {
    const viewport = VIEWPORTS.find((candidate) => candidate.id === lingo.defaultViewport)!;
    expect(viewport.width * viewport.deviceScaleFactor).toBe(3000);
    expect(viewport.height * viewport.deviceScaleFactor).toBe(1688);
  });
});
