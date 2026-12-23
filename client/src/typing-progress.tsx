/**
 * Local player's typing progress on the race screen.
 *
 * The bar is the same terminal row the other players use: `#` for a filled
 * cell and `-` for an empty one, floored so the row is not full before the
 * end. The count is the cursor over the snippet length. The percentage is
 * that fraction, rounded to the nearest integer, from `0%` to `100%`. A
 * finished passage fills the bar and reads `100%`. A room countdown that
 * has not accepted a keystroke stays at `0%`. This module does not read
 * the typing engine or the clock.
 */

/** Cells in the local bar, filled with `#` then padded with `-`. */
export const TYPING_PROGRESS_BAR_CELLS = 16;

/** What the race screen should show for the local player's cursor. */
export interface TypingProgress {
  /** Characters counted toward the bar. Zero while a countdown is holding. */
  readonly typed: number;
  /** Snippet length. Zero when that length is not a positive finite number. */
  readonly total: number;
  /** `filled` cells of `#`, then `-`, always `TYPING_PROGRESS_BAR_CELLS` long. */
  readonly bar: string;
  readonly filled: number;
  /** `typed/total`. */
  readonly countLabel: string;
  /** Completion from 0 to 100, rounded to the nearest integer. */
  readonly percent: number;
  /** `percent` with a percent sign. */
  readonly percentLabel: string;
  /** True when the counted cursor has reached the snippet length. */
  readonly finished: boolean;
}

/**
 * Progress for `typed` characters of a snippet `total` characters long.
 *
 * `holding` is a room countdown that is still ignoring keystrokes. Then the
 * counted cursor is 0, so the bar stays empty even if a leftover buffer
 * were passed in. A typed count that is not a non-negative finite number
 * is treated as 0. A total that is not a positive finite number is treated
 * as 0, and then the bar stays empty and the labels read `0/0` and `0%`.
 * A typed count past the end is clamped to the snippet length.
 */
export function typingProgress(
  typed: number,
  total: number,
  holding = false,
): TypingProgress {
  const length = positiveCount(total);
  const cursor = holding ? 0 : Math.min(nonNegativeCount(typed), length);
  const finished = length > 0 && cursor >= length;
  const filled = filledCells(cursor, length, finished);
  const percent = completionPercent(cursor, length, finished);

  return {
    typed: cursor,
    total: length,
    bar: "#".repeat(filled) + "-".repeat(TYPING_PROGRESS_BAR_CELLS - filled),
    filled,
    countLabel: `${cursor}/${length}`,
    percent,
    percentLabel: `${percent}%`,
    finished,
  };
}

/**
 * The line under the passage for the local player.
 *
 * The bar is hidden from assistive technology. The count and the percentage
 * stay in the readout.
 */
export function TypingProgressLine({
  progress,
}: {
  readonly progress: TypingProgress;
}) {
  return (
    <p
      className="typing-progress"
      data-finished={progress.finished ? "true" : "false"}
      role="progressbar"
      aria-label="Typing progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress.percent}
      aria-valuetext={`${progress.countLabel} · ${progress.percentLabel}`}
    >
      <span className="typing-progress-label">progress</span>
      <span className="typing-progress-bar" aria-hidden="true">
        [{progress.bar}]
      </span>
      <span className="typing-progress-count">{progress.countLabel}</span>
      <span className="typing-progress-percent">{progress.percentLabel}</span>
    </p>
  );
}

function filledCells(typed: number, total: number, finished: boolean): number {
  if (finished) {
    return TYPING_PROGRESS_BAR_CELLS;
  }
  if (total <= 0 || typed <= 0) {
    return 0;
  }
  return Math.floor((typed / total) * TYPING_PROGRESS_BAR_CELLS);
}

function completionPercent(typed: number, total: number, finished: boolean): number {
  if (finished) {
    return 100;
  }
  if (total <= 0 || typed <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((typed / total) * 100)));
}

function nonNegativeCount(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

function positiveCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}
