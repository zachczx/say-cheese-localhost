import { cropErrors, type Crop } from '../capture/crop';
import type { ColorScheme } from '../capture/emulation';
import type { ImageFormat } from '../capture/screenshot';
import { normalizePageZoomPercent } from '../capture/zoom';
import { normalizeFramings, type SavedFramings } from '../profiles/framing';
import type { CaptureProfile, ViewportPreset } from '../profiles/schema';

export interface Preferences {
  profileId: string;
  viewportId: string;
  baseUrls: Record<string, string>;
  selectedShots: Record<string, string[]>;
  /** Shots each saved selection was made from, so a shot added later can start selected. */
  knownShots: Record<string, string[]>;
  /** Headings the user framed shots at, applied after each shot's own actions. */
  framings: SavedFramings;
  continueOnError: boolean;
  retainWindowAfterFailure: boolean;
  captureBeyondViewport: boolean;
  fullPageCapture: boolean;
  /** Trimmed from every shot that does not set its own crop. */
  crop: Crop;
  manualPreparation: boolean;
  colorScheme: ColorScheme;
  imageFormat: ImageFormat;
  separateRunFolders: boolean;
  /** Viewports captured in addition to the main one, each into its own folder. */
  extraViewportIds: string[];
  pageZoomPercent: number;
}

const STORAGE_KEY = 'say-cheese-localhost.preferences.v1';

export async function loadPreferences(): Promise<Partial<Preferences>> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return (result[STORAGE_KEY] as Partial<Preferences> | undefined) ?? {};
}

export async function savePreferences(preferences: Preferences): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: preferences });
}

/**
 * Fills in defaults and drops values that no longer apply, such as a removed
 * profile or viewport. Saved settings come from older versions too, so every
 * field is checked rather than trusted.
 */
export function normalizePreferences(
  stored: Partial<Preferences>,
  profiles: readonly CaptureProfile[],
  viewports: readonly ViewportPreset[],
): Preferences {
  const profile = profiles.find((candidate) => candidate.id === stored.profileId) ?? profiles[0];
  if (!profile) throw new Error('No capture profiles are available.');
  const knownViewport = (id: unknown) => viewports.some((candidate) => candidate.id === id);
  return {
    profileId: profile.id,
    viewportId: knownViewport(stored.viewportId)
      ? (stored.viewportId as string)
      : profile.defaultViewport,
    baseUrls: stored.baseUrls ?? {},
    selectedShots: stored.selectedShots ?? {},
    knownShots: stored.knownShots ?? {},
    framings: normalizeFramings(stored.framings),
    continueOnError: stored.continueOnError ?? true,
    retainWindowAfterFailure: stored.retainWindowAfterFailure ?? false,
    captureBeyondViewport: stored.captureBeyondViewport ?? false,
    fullPageCapture: stored.fullPageCapture ?? false,
    crop: cropErrors(stored.crop).length === 0 ? { ...stored.crop } : {},
    manualPreparation: stored.manualPreparation ?? true,
    pageZoomPercent: normalizePageZoomPercent(stored.pageZoomPercent),
    colorScheme:
      stored.colorScheme === 'light' || stored.colorScheme === 'dark'
        ? stored.colorScheme
        : 'system',
    imageFormat: stored.imageFormat === 'png' ? 'png' : 'webp',
    separateRunFolders: stored.separateRunFolders ?? false,
    extraViewportIds: Array.isArray(stored.extraViewportIds)
      ? stored.extraViewportIds.filter(knownViewport)
      : [],
  };
}

/**
 * Shots added before selections recorded the shots they were made from. Older
 * saves count every other shot as known, so shots the user cleared stay cleared.
 */
const ADDED_BEFORE_TRACKING: Record<string, readonly string[]> = {
  cubby: ['play', 'beep', 'beep-driver', 'bus-driver'],
};

export function defaultShotIds(profile: CaptureProfile): string[] {
  return profile.shots.filter((shot) => shot.enabledByDefault).map((shot) => shot.id);
}

/**
 * The saved selection for a profile, in shot order. Shots the profile no longer
 * has are dropped, and default shots added since the selection was saved start
 * selected. Records the result, so each added shot is selected only once.
 */
export function restoreSelection(profile: CaptureProfile, preferences: Preferences): string[] {
  const saved = preferences.selectedShots[profile.id];
  if (!saved) return defaultShotIds(profile);
  const known = preferences.knownShots[profile.id];
  const added = ADDED_BEFORE_TRACKING[profile.id] ?? [];
  const isNew = (id: string) => (known ? !known.includes(id) : added.includes(id));
  const selected = profile.shots
    .filter((shot) => saved.includes(shot.id) || (shot.enabledByDefault && isNew(shot.id)))
    .map((shot) => shot.id);
  recordSelection(profile, preferences, selected);
  return selected;
}

/** Saves a selection together with the shots it was made from. */
export function recordSelection(
  profile: CaptureProfile,
  preferences: Preferences,
  selected: readonly string[],
): void {
  preferences.selectedShots[profile.id] = [...selected];
  preferences.knownShots[profile.id] = profile.shots.map((shot) => shot.id);
}
