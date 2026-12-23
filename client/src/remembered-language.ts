/**
 * The last language chosen on the race screen, kept in the browser.
 *
 * The language row starts with this choice, and the first single-player
 * passage is drawn from it. The stored value is one JSON string: "any", or
 * a catalog language. A missing, blank, or unreadable value, or a value
 * that is not a race language, is any. A countdown or a race in progress
 * does not write this value, because the language row stays on the shared
 * snippet.
 */

import { isRaceLanguage, type RaceLanguage } from "./race-language.js";

/**
 * Storage key. The suffix is the shape: one JSON string, the race language.
 * A later shape can use a new key.
 */
export const REMEMBERED_LANGUAGE_KEY = "code-racer.race-language.v1";

/** Language row when nothing usable is stored. */
export const DEFAULT_RACE_LANGUAGE: RaceLanguage = "any";

/** The slice of local storage this module reads and writes. */
export interface RememberedLanguageStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Read a race language from a stored JSON string.
 *
 * `null`, blank text, JSON that is not a string, and a string that is not
 * a race language are any. A usable value is that language.
 */
export function parseRememberedLanguage(raw: string | null): RaceLanguage {
  if (raw === null || raw.trim() === "") {
    return DEFAULT_RACE_LANGUAGE;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_RACE_LANGUAGE;
  }
  if (typeof parsed !== "string" || !isRaceLanguage(parsed)) {
    return DEFAULT_RACE_LANGUAGE;
  }
  return parsed;
}

/** JSON for `language`. */
export function serializeRememberedLanguage(language: RaceLanguage): string {
  return JSON.stringify(language);
}

/** Language in `store`, or any when the read throws or the value is unusable. */
export function loadRememberedLanguage(store: RememberedLanguageStore): RaceLanguage {
  try {
    return parseRememberedLanguage(store.getItem(REMEMBERED_LANGUAGE_KEY));
  } catch {
    return DEFAULT_RACE_LANGUAGE;
  }
}

/**
 * Remember `language`.
 *
 * A write that throws leaves the store unchanged and still throws, so the
 * caller can change the language without the memory.
 */
export function saveRememberedLanguage(
  store: RememberedLanguageStore,
  language: RaceLanguage,
): void {
  store.setItem(REMEMBERED_LANGUAGE_KEY, serializeRememberedLanguage(language));
}
