/**
 * Copy the single-player personal bests as a compact list.
 *
 * The header names `code-racer` and `bests`. Each catalog language is one
 * line, in catalog order, matching the list on screen: the language and
 * the stored words per minute, or `none` when that language has no best.
 * Copying writes that text through the page clipboard. A missing writer,
 * a writer that cannot write, or a rejected write is `could not copy`. A
 * successful write is `copied`. This module does not read the clock.
 */

import {
  formatPersonalBestRow,
  hasPersonalBests,
  personalBestRows,
  serializePersonalBests,
  type PersonalBests,
} from "./personal-bests.js";

/** Status after a successful clipboard write. */
export const PERSONAL_BESTS_COPY_COPIED = "copied";

/** Status when the clipboard is missing or the write fails. */
export const PERSONAL_BESTS_COPY_FAILED = "could not copy";

/** Copied, or why the personal bests could not be copied. */
export type PersonalBestsCopyStatus =
  | typeof PERSONAL_BESTS_COPY_COPIED
  | typeof PERSONAL_BESTS_COPY_FAILED;

/** The slice of the clipboard this module writes. */
export interface PersonalBestsClipboard {
  writeText(text: string): Promise<void>;
}

/** Stored copy status, keyed to the bests that were copied. */
export interface PersonalBestsCopyRecord {
  readonly key: string;
  readonly text: PersonalBestsCopyStatus;
}

/**
 * Header and one line per catalog language.
 *
 * The figures are the stored integers, the same ones the bests list shows.
 * A language with no stored best is `none`.
 */
export function formatPersonalBestsCopy(bests: PersonalBests): string {
  const lines = ["code-racer · bests"];
  for (const row of personalBestRows(bests)) {
    lines.push(formatPersonalBestRow(row));
  }
  return lines.join("\n");
}

/**
 * True when at least one personal best is stored.
 *
 * A room race hides the list. An empty store hides the command.
 */
export function personalBestsCopyVisible(bests: PersonalBests, inRoom: boolean): boolean {
  return !inRoom && hasPersonalBests(bests);
}

/**
 * Identity of the personal bests currently on screen.
 *
 * A later list with a different language or figure is a new key, so a
 * stored copy status does not carry over.
 */
export function personalBestsCopyKey(bests: PersonalBests): string {
  return serializePersonalBests(bests);
}

/**
 * The status to show for the bests on screen.
 *
 * Hidden when the command is hidden, when nothing has been copied, or when
 * the stored key is from a different list.
 */
export function personalBestsCopyStatus(
  stored: PersonalBestsCopyRecord | undefined,
  visible: boolean,
  key: string | undefined,
): PersonalBestsCopyStatus | undefined {
  if (!visible || stored === undefined || key === undefined || stored.key !== key) {
    return undefined;
  }
  return stored.text;
}

/**
 * Clipboard writer from a page navigator, or undefined when it cannot write.
 *
 * Matches the result-copy check: `writeText` has to be a function. The
 * returned writer calls that function on the clipboard object.
 */
export function personalBestsClipboard(
  source:
    | {
        readonly clipboard?: {
          readonly writeText?: unknown;
        };
      }
    | undefined,
): PersonalBestsClipboard | undefined {
  const clipboard = source?.clipboard;
  const writeText = clipboard?.writeText;
  if (clipboard === undefined || typeof writeText !== "function") {
    return undefined;
  }
  return {
    writeText(text: string) {
      return Promise.resolve(
        (writeText as (value: string) => Promise<void> | void).call(clipboard, text),
      );
    },
  };
}

/**
 * Format `bests` and write it to `clipboard`.
 *
 * A missing clipboard, a `writeText` that is not a function, or a rejected
 * write returns `could not copy`. A resolved write returns `copied`.
 */
export async function copyPersonalBests(
  bests: PersonalBests,
  clipboard: PersonalBestsClipboard | undefined,
): Promise<PersonalBestsCopyStatus> {
  if (clipboard === undefined || typeof clipboard.writeText !== "function") {
    return PERSONAL_BESTS_COPY_FAILED;
  }
  try {
    await clipboard.writeText(formatPersonalBestsCopy(bests));
    return PERSONAL_BESTS_COPY_COPIED;
  } catch {
    return PERSONAL_BESTS_COPY_FAILED;
  }
}
