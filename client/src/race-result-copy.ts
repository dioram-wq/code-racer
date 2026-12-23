/**
 * Copy a finished single-player race as one terminal line.
 *
 * The summary uses the same rounding as the result readout:
 * `code-racer · typescript · 48 wpm · 96% · 12.4s`. Copying writes that
 * line through the page clipboard. A missing writer, a writer that cannot
 * write, or a rejected write is `could not copy`. A successful write is
 * `copied`. This module does not read the race clock.
 */

import { isLanguage } from "@code-racer/shared";
import { formatElapsed } from "./race-stats.js";

/** Status after a successful clipboard write. */
export const RACE_RESULT_COPY_COPIED = "copied";

/** Status when the clipboard is missing or the write fails. */
export const RACE_RESULT_COPY_FAILED = "could not copy";

/** Copied, or why the result could not be copied. */
export type RaceResultCopyStatus =
  | typeof RACE_RESULT_COPY_COPIED
  | typeof RACE_RESULT_COPY_FAILED;

/** A finished single-player race, before the summary is formatted. */
export interface RaceResultCopy {
  readonly language: string;
  /** Unrounded words per minute, as the live readout stores them. */
  readonly wpm: number;
  /** Unrounded accuracy from 0 to 100, as the live readout stores it. */
  readonly accuracy: number;
  /** Elapsed milliseconds. Time is floored to a tenth of a second. */
  readonly elapsedMs: number;
}

/** The slice of the clipboard this module writes. */
export interface RaceResultClipboard {
  writeText(text: string): Promise<void>;
}

/**
 * `code-racer · typescript · 48 wpm · 96% · 12.4s`
 *
 * Words per minute and accuracy are rounded to the nearest integer, the
 * same way the result line labels them. Time is floored to a tenth of a
 * second. A language the catalog does not have is left out, and the rest
 * of the line stays. A non-finite or negative figure is treated as zero,
 * so a bad sample does not throw.
 */
export function formatRaceResultCopy(result: RaceResultCopy): string {
  const parts = ["code-racer"];
  const language = result.language.trim();
  if (isLanguage(language)) {
    parts.push(language);
  }
  parts.push(
    `${roundedFigure(result.wpm)} wpm`,
    `${roundedFigure(result.accuracy)}%`,
    formatElapsed(elapsedForCopy(result.elapsedMs)),
  );
  return parts.join(" · ");
}

/**
 * True after a single-player finish.
 *
 * `finished` is that single-player finish, not a room-race result still on
 * screen after leave. Typing, the countdown, a joined room, and a room race
 * hide the command.
 */
export function raceResultCopyVisible(
  finished: boolean,
  inRoom: boolean,
  holding: boolean,
): boolean {
  return finished && !inRoom && !holding;
}

/**
 * Clipboard writer from a page navigator, or undefined when it cannot write.
 *
 * Matches the invite-link check: `writeText` has to be a function. The
 * returned writer calls that function on the clipboard object.
 */
export function raceResultClipboard(
  source:
    | {
        readonly clipboard?: {
          readonly writeText?: unknown;
        };
      }
    | undefined,
): RaceResultClipboard | undefined {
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
 * Format `result` and write it to `clipboard`.
 *
 * A missing clipboard, a `writeText` that is not a function, or a rejected
 * write returns `could not copy`. A resolved write returns `copied`.
 */
export async function copyRaceResult(
  result: RaceResultCopy,
  clipboard: RaceResultClipboard | undefined,
): Promise<RaceResultCopyStatus> {
  if (clipboard === undefined || typeof clipboard.writeText !== "function") {
    return RACE_RESULT_COPY_FAILED;
  }
  try {
    await clipboard.writeText(formatRaceResultCopy(result));
    return RACE_RESULT_COPY_COPIED;
  } catch {
    return RACE_RESULT_COPY_FAILED;
  }
}

function roundedFigure(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.round(value);
}

function elapsedForCopy(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
}
