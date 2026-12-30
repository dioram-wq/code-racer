/**
 * Copy the single-player recent-run list as a compact summary.
 *
 * The header names `code-racer` and `recent`, then the language when that
 * filter is on. The next line is the average words per minute, the average
 * accuracy, and the best words per minute of the finishes on screen. Each
 * finish is one line, newest first, matching the list: language, rounded
 * words per minute, rounded accuracy, and the UTC time. Copying writes that
 * text through the page clipboard. A missing writer, a writer that cannot
 * write, or a rejected write is `could not copy`. A successful write is
 * `copied`. This module does not read the clock.
 */

import type { Language } from "@code-racer/shared";
import {
  formatRecentRun,
  formatRecentRunSummary,
  summarizeRecentRuns,
  type RecentRun,
  type RecentRunScope,
} from "./recent-runs.js";

/** Status after a successful clipboard write. */
export const RECENT_RUNS_COPY_COPIED = "copied";

/** Status when the clipboard is missing or the write fails. */
export const RECENT_RUNS_COPY_FAILED = "could not copy";

/** Copied, or why the recent runs could not be copied. */
export type RecentRunsCopyStatus =
  | typeof RECENT_RUNS_COPY_COPIED
  | typeof RECENT_RUNS_COPY_FAILED;

/** The finishes on screen, before the summary is formatted. */
export interface RecentRunsCopy {
  /** Shown finishes, oldest first, as the stored list keeps them. */
  readonly runs: readonly RecentRun[];
  /**
   * Language named on the header. Set only when the list is limited to
   * that language. Left out when every finish is on screen.
   */
  readonly language?: Language | undefined;
}

/** The slice of the clipboard this module writes. */
export interface RecentRunsClipboard {
  writeText(text: string): Promise<void>;
}

/** Stored copy status, keyed to the list that was copied. */
export interface RecentRunsCopyRecord {
  readonly key: string;
  readonly text: RecentRunsCopyStatus;
}

/**
 * Header, summary, and one line per finish, newest first.
 *
 * The figures are the stored integers, the same ones the recent list
 * shows. An empty list says `none yet` under the header.
 */
export function formatRecentRunsCopy(copy: RecentRunsCopy): string {
  const header = ["code-racer", "recent"];
  if (copy.language !== undefined) {
    header.push(copy.language);
  }
  const lines = [header.join(" · ")];
  const summary = summarizeRecentRuns(copy.runs);
  if (summary === undefined) {
    lines.push("none yet");
    return lines.join("\n");
  }
  lines.push(formatRecentRunSummary(summary));
  const newestFirst = [...copy.runs].reverse();
  for (const run of newestFirst) {
    lines.push(formatRecentRun(run));
  }
  return lines.join("\n");
}

/**
 * True when the shown recent-run list is not empty.
 *
 * A room race hides the list. An empty stored list, and a language filter
 * that matches nothing, hide the command.
 */
export function recentRunsCopyVisible(shownCount: number, inRoom: boolean): boolean {
  return !inRoom && shownCount > 0;
}

/**
 * Identity of the recent-run list currently on screen.
 *
 * A later list with a different finish, filter, or language is a new key,
 * so a stored copy status does not carry over.
 */
export function recentRunsCopyKey(
  runs: readonly RecentRun[],
  scope: RecentRunScope,
  language: Language | undefined,
): string {
  const rows = runs.map(
    (run) => `${run.id}\t${run.language}\t${run.wpm}\t${run.accuracy}\t${run.timestamp}`,
  );
  return `${scope}\t${language ?? ""}\n${rows.join("\n")}`;
}

/**
 * The status to show for the list on screen.
 *
 * Hidden when the command is hidden, when nothing has been copied, or when
 * the stored key is from a different list.
 */
export function recentRunsCopyStatus(
  stored: RecentRunsCopyRecord | undefined,
  visible: boolean,
  key: string | undefined,
): RecentRunsCopyStatus | undefined {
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
export function recentRunsClipboard(
  source:
    | {
        readonly clipboard?: {
          readonly writeText?: unknown;
        };
      }
    | undefined,
): RecentRunsClipboard | undefined {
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
 * Format `copy` and write it to `clipboard`.
 *
 * A missing clipboard, a `writeText` that is not a function, or a rejected
 * write returns `could not copy`. A resolved write returns `copied`.
 */
export async function copyRecentRuns(
  copy: RecentRunsCopy,
  clipboard: RecentRunsClipboard | undefined,
): Promise<RecentRunsCopyStatus> {
  if (clipboard === undefined || typeof clipboard.writeText !== "function") {
    return RECENT_RUNS_COPY_FAILED;
  }
  try {
    await clipboard.writeText(formatRecentRunsCopy(copy));
    return RECENT_RUNS_COPY_COPIED;
  } catch {
    return RECENT_RUNS_COPY_FAILED;
  }
}
