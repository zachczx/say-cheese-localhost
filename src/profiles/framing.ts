import { normalizeText } from '../capture/actions';
import { MAX_TARGET_TEXT_LENGTH, type CaptureProfile, type Shot } from './schema';

/** Saved framings: profile ID, then shot ID, then the heading text the shot opens at. */
export type SavedFramings = Record<string, Record<string, string>>;

/**
 * The shot as it runs with a saved framing: its own steps first, so a profile
 * that opens a record still does, then a scroll to the remembered heading.
 */
export function withSavedFraming(shot: Shot, heading: string | undefined): Shot {
  if (!heading) return shot;
  return { ...shot, actions: [...(shot.actions ?? []), { type: 'scroll-to', text: heading }] };
}

/** Keeps only well-formed framings; stored settings come from older versions too. */
export function normalizeFramings(stored: unknown): SavedFramings {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {};
  const framings: SavedFramings = {};
  for (const [profileId, shots] of Object.entries(stored)) {
    if (typeof shots !== 'object' || shots === null || Array.isArray(shots)) continue;
    const kept: Record<string, string> = {};
    for (const [shotId, heading] of Object.entries(shots)) {
      if (typeof heading !== 'string') continue;
      const text = normalizeText(heading);
      if (text && text.length <= MAX_TARGET_TEXT_LENGTH) kept[shotId] = text;
    }
    if (Object.keys(kept).length > 0) framings[profileId] = kept;
  }
  return framings;
}

/** A profile's saved framings for the shots it still has. */
export function restoredFramings(
  profile: CaptureProfile,
  saved: SavedFramings,
): Record<string, string> {
  const framings = saved[profile.id] ?? {};
  return Object.fromEntries(
    Object.entries(framings).filter(([shotId]) => profile.shots.some((shot) => shot.id === shotId)),
  );
}
