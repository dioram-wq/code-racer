/**
 * Words-per-minute timeline for a finished single-player race.
 *
 * While the passage is open, the race screen records the live words per
 * minute against elapsed time. After the finish, those samples become a
 * one-line sparkline of block characters, plus the peak and the final
 * words per minute. Nothing is shown while typing, during a countdown, or
 * in a room race. A restart, a new snippet, or a language change starts a
 * new run and drops the samples. This module does not read the clock.
 */

/** Cells in the sparkline, matching the local progress bar. */
export const WPM_SPARKLINE_CELLS = 16;

/**
 * Minimum gap between recorded samples.
 *
 * The race clock ticks every tenth of a second, so that is the sample gap.
 * The finish is always recorded, even when it lands inside that gap.
 */
export const WPM_TIMELINE_SAMPLE_MS = 100;

/** Block characters from the lowest bar to the highest. */
export const WPM_SPARKLINE_BLOCKS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"] as const;

/** One live words-per-minute reading during a run. */
export interface WpmSample {
  /** Elapsed milliseconds since the clock started. */
  readonly elapsedMs: number;
  /** Unrounded words per minute, as the live readout stores them. */
  readonly wpm: number;
}

/** Samples for the passage currently on screen. */
export interface WpmTimelineRun {
  /** Snippet id and clock start, or idle before the first keystroke. */
  readonly key: string;
  readonly samples: readonly WpmSample[];
}

/** Sparkline, peak, and final words per minute for one finished run. */
export interface WpmTimeline {
  readonly sparkline: string;
  /** Highest sampled words per minute. Not rounded. */
  readonly peak: number;
  /** Last sampled words per minute. Not rounded. */
  readonly final: number;
  /** Peak rounded to the nearest integer. */
  readonly peakLabel: string;
  /** Final words per minute rounded to the nearest integer. */
  readonly finalLabel: string;
  /** `pace · ▁▂▃ · peak 64 · final 48`. */
  readonly label: string;
}

/** A run with no samples yet. */
export const EMPTY_WPM_TIMELINE_RUN: WpmTimelineRun = { key: "", samples: [] };

/**
 * Identity of the run on screen.
 *
 * A new snippet, a restart, or a language change clears the clock start,
 * so the key changes and the samples start over.
 */
export function wpmTimelineRunKey(snippetId: string, startedAt: number | null): string {
  return `${snippetId}:${startedAt === null ? "idle" : String(startedAt)}`;
}

/**
 * True after a single-player finish.
 *
 * Typing, the countdown, a joined room, and a room race hide the line.
 */
export function wpmTimelineVisible(
  finished: boolean,
  inRoom: boolean,
  holding: boolean,
): boolean {
  return finished && !inRoom && !holding;
}

/**
 * True while a single-player clock is keeping samples.
 *
 * Recording starts with the clock and continues through the finish so the
 * last reading is kept. A room race and a countdown do not record.
 */
export function wpmTimelineRecording(
  started: boolean,
  inRoom: boolean,
  holding: boolean,
): boolean {
  return started && !inRoom && !holding;
}

/**
 * Keep `run` in step with the passage on screen.
 *
 * A different key drops the previous samples. While `recording` is true,
 * the current elapsed time and words per minute are appended. A finish
 * records that last reading even when it is inside the sample gap. When
 * recording is off and the clock has not started, the samples stay empty.
 */
export function syncWpmTimelineSamples(
  run: WpmTimelineRun,
  input: {
    readonly key: string;
    readonly recording: boolean;
    readonly elapsedMs: number;
    readonly wpm: number;
    readonly finished: boolean;
  },
): WpmTimelineRun {
  const samples = run.key === input.key ? run.samples : [];
  if (!input.recording) {
    return { key: input.key, samples: input.key.endsWith(":idle") ? [] : samples };
  }
  return {
    key: input.key,
    samples: appendWpmSample(samples, input.elapsedMs, input.wpm, input.finished),
  };
}

/**
 * Append one reading, or return `samples` when it should not be kept.
 *
 * A reading that is not a non-negative finite elapsed time and words per
 * minute is ignored. Time that moves backward is ignored. The same elapsed
 * time replaces the last sample. A later reading inside the sample gap is
 * skipped unless `finish` is true.
 */
export function appendWpmSample(
  samples: readonly WpmSample[],
  elapsedMs: number,
  wpm: number,
  finish = false,
): readonly WpmSample[] {
  const elapsed = usableFigure(elapsedMs);
  const speed = usableFigure(wpm);
  if (elapsed === undefined || speed === undefined) {
    return samples;
  }
  const last = samples[samples.length - 1];
  if (last !== undefined) {
    if (elapsed < last.elapsedMs) {
      return samples;
    }
    if (elapsed === last.elapsedMs) {
      if (last.wpm === speed) {
        return samples;
      }
      return [...samples.slice(0, -1), { elapsedMs: elapsed, wpm: speed }];
    }
    if (!finish && elapsed - last.elapsedMs < WPM_TIMELINE_SAMPLE_MS) {
      return samples;
    }
  }
  return [...samples, { elapsedMs: elapsed, wpm: speed }];
}

/**
 * Words per minute for each sparkline cell.
 *
 * A short run keeps one cell per sample. A longer run is split into
 * `cells` buckets, and each cell is the highest sample in that bucket, so
 * a peak inside the run still shows on the sparkline.
 */
export function downsampleWpmSamples(
  samples: readonly WpmSample[],
  cells = WPM_SPARKLINE_CELLS,
): readonly number[] {
  const width = positiveCells(cells);
  if (samples.length === 0 || width === 0) {
    return [];
  }
  if (samples.length <= width) {
    return samples.map((sample) => sample.wpm);
  }
  const values: number[] = [];
  for (let cell = 0; cell < width; cell += 1) {
    const start = Math.floor((cell * samples.length) / width);
    const end = Math.floor(((cell + 1) * samples.length) / width);
    let peak = 0;
    for (let index = start; index < end; index += 1) {
      const sample = samples[index];
      if (sample !== undefined && sample.wpm > peak) {
        peak = sample.wpm;
      }
    }
    values.push(peak);
  }
  return values;
}

/**
 * One block character per value, scaled from 0 to `peak`.
 *
 * When `peak` is omitted, the peak of `values` is used. A peak of 0 is a
 * row of the lowest bar. A value at that peak is the highest bar. An empty
 * list is an empty string.
 */
export function sparklineFromWpm(values: readonly number[], peak?: number): string {
  if (values.length === 0) {
    return "";
  }
  let scale = usableFigure(peak ?? Number.NaN) ?? 0;
  if (peak === undefined) {
    for (const value of values) {
      const speed = usableFigure(value) ?? 0;
      if (speed > scale) {
        scale = speed;
      }
    }
  }
  return values
    .map((value) => {
      const speed = usableFigure(value) ?? 0;
      if (scale === 0) {
        return WPM_SPARKLINE_BLOCKS[0];
      }
      const index = Math.min(
        WPM_SPARKLINE_BLOCKS.length - 1,
        Math.max(0, Math.round((speed / scale) * (WPM_SPARKLINE_BLOCKS.length - 1))),
      );
      return WPM_SPARKLINE_BLOCKS[index] ?? WPM_SPARKLINE_BLOCKS[0];
    })
    .join("");
}

/**
 * Sparkline, peak, and final words per minute, or null when there are no
 * samples.
 */
export function summarizeWpmTimeline(samples: readonly WpmSample[]): WpmTimeline | null {
  if (samples.length === 0) {
    return null;
  }
  let peak = 0;
  for (const sample of samples) {
    if (sample.wpm > peak) {
      peak = sample.wpm;
    }
  }
  const sparkline = sparklineFromWpm(downsampleWpmSamples(samples), peak);
  const last = samples[samples.length - 1];
  const final = last === undefined ? 0 : last.wpm;
  const peakLabel = String(Math.round(peak));
  const finalLabel = String(Math.round(final));
  return {
    sparkline,
    peak,
    final,
    peakLabel,
    finalLabel,
    label: `pace · ${sparkline} · peak ${peakLabel} · final ${finalLabel}`,
  };
}

/**
 * The line under a finished single-player result.
 *
 * Renders nothing when the finish should stay hidden, or when the run
 * recorded no samples.
 */
export function WpmTimeline({
  samples,
  visible,
}: {
  readonly samples: readonly WpmSample[];
  readonly visible: boolean;
}) {
  if (!visible) {
    return null;
  }
  const timeline = summarizeWpmTimeline(samples);
  if (timeline === null) {
    return null;
  }
  return (
    <p className="wpm-timeline" aria-live="polite">
      pace · <span className="wpm-timeline-spark">{timeline.sparkline}</span>
      {" · "}
      peak {timeline.peakLabel} · final {timeline.finalLabel}
    </p>
  );
}

function usableFigure(value: number): number | undefined {
  if (!Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return value;
}

function positiveCells(cells: number): number {
  if (!Number.isFinite(cells) || cells <= 0) {
    return 0;
  }
  return Math.floor(cells);
}
