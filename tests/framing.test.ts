import { describe, expect, it } from 'vitest';

import { noticedHeading } from '../src/capture/job';
import { PROFILES } from '../src/profiles';
import { normalizeFramings, restoredFramings, withSavedFraming } from '../src/profiles/framing';

const cubby = PROFILES.find((profile) => profile.id === 'cubby')!;
const shot = (id: string) => cubby.shots.find((candidate) => candidate.id === id)!;

describe('saved framings', () => {
  it("scrolls to the saved heading after the shot's own steps", () => {
    const workout = withSavedFraming(shot('gym-workout'), 'Angled Leg Press');
    expect(workout.actions?.at(-1)).toEqual({ type: 'scroll-to', text: 'Angled Leg Press' });
    expect(workout.actions?.slice(0, -1)).toEqual(shot('gym-workout').actions);
    expect(withSavedFraming(shot('tasks'), undefined)).toBe(shot('tasks'));
  });

  it('drops malformed or oversized framings from storage', () => {
    expect(
      normalizeFramings({
        cubby: { meals: '  Yesterday ', tasks: 7, jobs: '', limits: 'x'.repeat(201) },
        broken: 'Recent',
        empty: {},
      }),
    ).toEqual({ cubby: { meals: 'Yesterday' } });
    expect(normalizeFramings(['Recent'])).toEqual({});
  });

  it('forgets framings for shots the profile no longer has', () => {
    expect(
      restoredFramings(cubby, { cubby: { meals: 'Yesterday', 'journal-recap': 'Highlights' } }),
    ).toEqual({ meals: 'Yesterday' });
  });
});

describe('noticing a new framing', () => {
  const opened = { scrollY: 0, heading: null };

  it('offers the heading the user scrolled to', () => {
    expect(noticedHeading(opened, { scrollY: 640, heading: 'Yesterday' })).toBe('Yesterday');
  });

  it('ignores nudges, the same heading, and views with no findable heading', () => {
    const framed = { scrollY: 2139, heading: 'Recent' };
    expect(noticedHeading(framed, { scrollY: 2143, heading: 'Apps' })).toBeUndefined();
    expect(noticedHeading(framed, { scrollY: 2160, heading: 'Recent' })).toBeUndefined();
    expect(noticedHeading(opened, { scrollY: 640, heading: null })).toBeUndefined();
    expect(noticedHeading(undefined, { scrollY: 640, heading: 'Yesterday' })).toBeUndefined();
  });
});
