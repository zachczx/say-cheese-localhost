/** Distance trimmed from one edge: pixels, or a percentage of the captured width or height. */
export type CropValue = number | `${number}%`;

export const CROP_EDGES = ['top', 'right', 'bottom', 'left'] as const;
export type CropEdge = (typeof CROP_EDGES)[number];

/** Edges left out are not trimmed. */
export type Crop = Partial<Record<CropEdge, CropValue>>;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PERCENT = /^(\d+(?:\.\d+)?)%$/;

function percentOf(value: unknown): number | undefined {
  const match = typeof value === 'string' ? PERCENT.exec(value) : null;
  return match ? Number(match[1]) : undefined;
}

function isCropValue(value: unknown): value is CropValue {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0;
  const percent = percentOf(value);
  return percent !== undefined && percent < 100;
}

/** Problems with a crop from JSON or storage, worded to follow a name such as `Shot "home"`. */
export function cropErrors(crop: unknown): string[] {
  if (typeof crop !== 'object' || crop === null || Array.isArray(crop)) {
    return ['crop must be an object with top, right, bottom, or left.'];
  }
  const errors: string[] = [];
  for (const [edge, value] of Object.entries(crop)) {
    if (!CROP_EDGES.includes(edge as CropEdge)) {
      errors.push(`crop has unknown edge "${edge}".`);
    } else if (!isCropValue(value)) {
      errors.push(`crop "${edge}" must be pixels such as 120, or a percentage such as "10%".`);
    }
  }
  if (errors.length > 0) return errors;
  const { top, right, bottom, left } = crop as Crop;
  // Pixels depend on the size of the capture, so those are checked when it is taken.
  if ((percentOf(left) ?? 0) + (percentOf(right) ?? 0) >= 100) {
    errors.push('crop left and right leave no width.');
  }
  if ((percentOf(top) ?? 0) + (percentOf(bottom) ?? 0) >= 100) {
    errors.push('crop top and bottom leave no height.');
  }
  return errors;
}

/** Reads a typed value such as `120`, `120px` or `10%`. Null when it is not one. */
export function parseCropValue(input: string): CropValue | null {
  const text = input.replace(/\s+/g, '');
  const pixels = /^(\d+(?:\.\d+)?)(?:px)?$/i.exec(text);
  const value = pixels ? Number(pixels[1]) : text;
  return isCropValue(value) ? value : null;
}

export function hasCrop(crop: Crop | undefined): crop is Crop {
  return CROP_EDGES.some((edge) => percentOf(crop?.[edge]) || Number(crop?.[edge]) > 0);
}

function trimmed(value: CropValue | undefined, size: number): number {
  const percent = percentOf(value);
  // Whole pixels, so a percentage never blurs the image by cutting through one.
  return Math.round(percent === undefined ? Number(value ?? 0) : (size * percent) / 100);
}

export function cropRect(rect: Rect, crop: Crop): Rect {
  const left = trimmed(crop.left, rect.width);
  const top = trimmed(crop.top, rect.height);
  const width = rect.width - left - trimmed(crop.right, rect.width);
  const height = rect.height - top - trimmed(crop.bottom, rect.height);
  if (width < 1 || height < 1) {
    throw new Error(
      `The crop leaves nothing of the ${Math.round(rect.width)} × ${Math.round(rect.height)} capture.`,
    );
  }
  return { x: rect.x + left, y: rect.y + top, width, height };
}
