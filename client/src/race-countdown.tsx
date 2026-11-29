/**
 * Countdown before a multiplayer race accepts keystrokes.
 *
 * The server names `startsAt` three seconds after the start. Progress is not
 * sent until that instant, but the race screen would otherwise type into the
 * snippet during the wait and then report a head start. This module turns
 * `startsAt` and a Unix clock reading into the whole seconds still left, so
 * the screen can show them and ignore keys. It does not open a socket and it
 * does not read the clock itself.
 */

/** What the race screen should show for one clock reading. */
export interface RaceCountdown {
  /** Whole seconds still to wait. At least 1 while `holding`, otherwise 0. */
  readonly secondsLeft: number;
  /** True while `nowMs` is still before `startsAt`. Keystrokes should be ignored. */
  readonly holding: boolean;
  /** `3`, `2`, `1` while holding. Absent once typing may begin. */
  readonly label: string | undefined;
}

const OPEN: RaceCountdown = { secondsLeft: 0, holding: false, label: undefined };

/**
 * Seconds left until `startsAt`.
 *
 * Absent `startsAt` is a single-player passage or a room that is not racing,
 * and then the keyboard is open. A reading that is not finite is open too, so
 * a bad sample does not freeze typing. The label is the remaining time in
 * whole seconds, rounded up, and it stays on that second until the next one
 * begins. A wait of one millisecond is still `1`. At `startsAt`, and after
 * it, the countdown is over.
 */
export function raceCountdown(startsAt: number | undefined, nowMs: number): RaceCountdown {
  if (startsAt === undefined || !Number.isFinite(startsAt) || !Number.isFinite(nowMs)) {
    return OPEN;
  }
  if (nowMs >= startsAt) {
    return OPEN;
  }
  const secondsLeft = Math.max(1, Math.ceil((startsAt - nowMs) / 1000));
  return { secondsLeft, holding: true, label: String(secondsLeft) };
}

/**
 * Clock sample to keep while the countdown may be on screen.
 *
 * A tenth-of-a-second tick that stays on the same second returns `current`,
 * so the screen does not render again. A tick that changes the label, or
 * that reaches `startsAt`, returns `nowMs`. A `nowMs` that is not finite
 * returns `current`.
 */
export function nextCountdownSample(
  startsAt: number | undefined,
  current: number,
  nowMs: number,
): number {
  if (!Number.isFinite(nowMs)) {
    return current;
  }
  const previous = raceCountdown(startsAt, current);
  const next = raceCountdown(startsAt, nowMs);
  if (previous.holding === next.holding && previous.label === next.label) {
    return current;
  }
  return nowMs;
}

/**
 * The line above the passage.
 *
 * Renders nothing once typing may begin, including a single-player race.
 */
export function RaceCountdownLine({ countdown }: { readonly countdown: RaceCountdown }) {
  if (!countdown.holding || countdown.label === undefined) {
    return null;
  }
  return (
    <p className="countdown" aria-live="polite">
      <span className="countdown-label">starts in</span>{" "}
      <span className="countdown-value">{countdown.label}</span>
    </p>
  );
}
