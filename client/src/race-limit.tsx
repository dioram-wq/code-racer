/**
 * Remaining time in a room race, from the server start until the limit.
 *
 * The server ends a race once it has run for `RACE_LIMIT_MS` after
 * `startsAt`. The race screen shows that remaining time so a player can
 * see the limit coming. The line is hidden during the countdown, after
 * the results, and in single-player. A local finish does not hide it:
 * the race can still be running for the other players. This module does
 * not open a socket and it does not read the clock itself.
 */

import { RACE_LIMIT_MS } from "@code-racer/shared";
import { formatElapsed } from "./race-stats.js";

/** What the race screen should show for one clock reading. */
export interface RaceLimit {
  /** Milliseconds still left before the limit. Zero once the limit is reached. */
  readonly remainingMs: number;
  /** True while a room race is running and the results are not on screen. */
  readonly visible: boolean;
  /** Remaining time, floored to a tenth of a second. Absent when hidden. */
  readonly label: string | undefined;
}

const HIDDEN: RaceLimit = { remainingMs: 0, visible: false, label: undefined };

/**
 * Time left until the room race limit.
 *
 * Absent `startsAt` is a single-player passage or a room that is not
 * racing. A reading that is not finite is hidden too, so a bad sample
 * does not invent a time. Before `startsAt` the countdown owns the wait.
 * Once the results are on screen the race is over. A `nowMs` at or past
 * the limit stays at `0.0s` until those results arrive. The label uses
 * the same floored tenths as the elapsed clock.
 */
export function raceLimit(
  startsAt: number | undefined,
  nowMs: number,
  resultsShown: boolean,
  limitMs = RACE_LIMIT_MS,
): RaceLimit {
  if (
    startsAt === undefined ||
    resultsShown ||
    !Number.isFinite(startsAt) ||
    !Number.isFinite(nowMs) ||
    !Number.isFinite(limitMs) ||
    limitMs < 0
  ) {
    return HIDDEN;
  }
  if (nowMs < startsAt) {
    return HIDDEN;
  }
  const remainingMs = Math.max(0, startsAt + limitMs - nowMs);
  return {
    remainingMs,
    visible: true,
    label: formatElapsed(remainingMs),
  };
}

/**
 * Clock sample to keep while the remaining time may be on screen.
 *
 * A tenth-of-a-second tick that stays on the same tenth returns `current`,
 * so the screen does not render again. A tick that changes the label, or
 * that reaches `startsAt` or the results, returns `nowMs`. A `nowMs` that
 * is not finite returns `current`.
 */
export function nextRaceLimitSample(
  startsAt: number | undefined,
  current: number,
  nowMs: number,
  resultsShown: boolean,
): number {
  if (!Number.isFinite(nowMs)) {
    return current;
  }
  const previous = raceLimit(startsAt, current, resultsShown);
  const next = raceLimit(startsAt, nowMs, resultsShown);
  if (previous.visible === next.visible && previous.label === next.label) {
    return current;
  }
  return nowMs;
}

/**
 * The line above the passage.
 *
 * Renders nothing during the countdown, after the results, and in
 * single-player.
 */
export function RaceLimitLine({ limit }: { readonly limit: RaceLimit }) {
  if (!limit.visible || limit.label === undefined) {
    return null;
  }
  return (
    <p className="race-limit" aria-live="polite">
      <span className="race-limit-label">left</span>{" "}
      <span className="race-limit-value">{limit.label}</span>
    </p>
  );
}
