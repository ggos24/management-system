/**
 * Interface size — a per-account preference that scales the whole UI.
 *
 * Everything in the app is sized in rem (text, spacing, icons), so one multiplier on the
 * root font size (`--ui-scale`, read by `html { font-size }` in app.css) enlarges the
 * interface proportionally, like browser zoom, without breaking layouts. Breakpoints are
 * unaffected: media queries always use the browser's default 16px. Percentages also
 * compound with the person's own browser font-size setting instead of overriding it.
 *
 * Saved per account in `user_ui_preferences` (follows the person to every device) and
 * cached in localStorage so the next page load paints at the right size before any
 * network request.
 */

export const UI_SCALE_OPTIONS = [
  { value: 100, label: 'Default' },
  { value: 110, label: 'Slightly larger' },
  { value: 125, label: 'Larger' },
  { value: 140, label: 'Largest' },
] as const;

export type UiScale = (typeof UI_SCALE_OPTIONS)[number]['value'];

export const DEFAULT_UI_SCALE: UiScale = 100;

const STORAGE_KEY = 'ui-scale';

export function isUiScale(value: unknown): value is UiScale {
  return UI_SCALE_OPTIONS.some((option) => option.value === value);
}

export function readCachedUiScale(): UiScale {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return isUiScale(stored) ? stored : DEFAULT_UI_SCALE;
  } catch {
    return DEFAULT_UI_SCALE;
  }
}

/** Applies the scale to the page and remembers it on this device. */
export function applyUiScale(scale: UiScale): void {
  document.documentElement.style.setProperty('--ui-scale', String(scale / 100));
  try {
    if (scale === DEFAULT_UI_SCALE) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(scale));
  } catch {
    // Private mode / storage full: the scale still applies for this session.
  }
}
