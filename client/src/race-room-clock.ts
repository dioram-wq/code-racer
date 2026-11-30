/**
 * Clock for a multiplayer race, measured from the server's start.
 *
 * The results table scores words per minute from `startsAt` until the
 * server accepts the finish. The single-player clock starts on the first
 * keystroke, so the result on screen would not match that table. This
 * module keeps the server start for the passage on screen and the Unix
 * time when that passage finished. It does not open a socket and it does
 * not format the readout.
 */

/** The race whose start the screen should follow. */
export interface RoomRaceClockRace {
  readonly startsAt: number;
  readonly snippetId: string;
  readonly code: string;
}

/** The passage currently on screen. */
export interface RoomRacePassage {
  readonly snippetId: string;
  readonly code: string;
  /** True after the first character of this buffer, even if it was deleted. */
  readonly started: boolean;
  readonly finished: boolean;
}

/**
 * One room race. `finishedAt` is Unix time when the local passage finished.
 * Null while that passage is still open.
 */
export interface RoomRaceClock {
  readonly startsAt: number;
  readonly snippetId: string;
  readonly code: string;
  readonly finishedAt: number | null;
}

/** What the race screen should display for one clock reading. */
export interface RoomRaceSample {
  readonly elapsedMs: number;
  /** True after `startsAt` and before the local finish. */
  readonly running: boolean;
  readonly finished: boolean;
  /**
   * True when this sample should replace the single-player clock.
   * False when there is no room race for the passage on screen.
   */
  readonly active: boolean;
}

const INACTIVE: RoomRaceSample = {
  elapsedMs: 0,
  running: false,
  finished: false,
  active: false,
};

/**
 * The clock for the passage on screen.
 *
 * A new clock starts only when that passage has not been typed yet, so the
 * render before the screen adopts the race does not time the previous
 * buffer. A later call records the finish once `nowMs` is at or after
 * `startsAt`. The same clock is returned when nothing changed. A finished
 * clock stays after the room clears the race, until the passage changes.
 * An unfinished clock is dropped when the race is gone or the passage is
 * a different snippet.
 */
export function syncRoomRaceClock(
  current: RoomRaceClock | undefined,
  race: RoomRaceClockRace | undefined,
  passage: RoomRacePassage,
  nowMs: number,
): RoomRaceClock | undefined {
  if (race !== undefined && samePassage(passage, race)) {
    if (isCurrentRace(current, race)) {
      return noteFinish(current, passage.finished, nowMs);
    }
    if (!passage.started && !passage.finished) {
      return clockFor(race) ?? keepFinished(current, passage);
    }
    return keepFinished(current, passage);
  }
  return keepFinished(current, passage);
}

/**
 * Elapsed time for `clock` at `nowMs`.
 *
 * Inactive when `clock` is missing or belongs to another passage. A race
 * that has not reached `startsAt` is active with no elapsed time. After
 * the start, elapsed time is `nowMs - startsAt`. A finished clock stays
 * at its finish, and a `nowMs` that is not finite does not change that.
 * A `nowMs` that is not finite while the race is still open is inactive,
 * so a bad sample does not invent a time.
 */
export function sampleRoomRaceClock(
  clock: RoomRaceClock | undefined,
  snippetId: string,
  code: string,
  nowMs: number,
): RoomRaceSample {
  if (clock === undefined || clock.snippetId !== snippetId || clock.code !== code) {
    return INACTIVE;
  }
  if (clock.finishedAt !== null) {
    return {
      elapsedMs: Math.max(0, clock.finishedAt - clock.startsAt),
      running: false,
      finished: true,
      active: true,
    };
  }
  if (!Number.isFinite(nowMs)) {
    return INACTIVE;
  }
  if (nowMs < clock.startsAt) {
    return { elapsedMs: 0, running: false, finished: false, active: true };
  }
  return {
    elapsedMs: nowMs - clock.startsAt,
    running: true,
    finished: false,
    active: true,
  };
}

function isCurrentRace(
  current: RoomRaceClock | undefined,
  race: RoomRaceClockRace,
): current is RoomRaceClock {
  return (
    current !== undefined &&
    current.startsAt === race.startsAt &&
    current.snippetId === race.snippetId &&
    current.code === race.code
  );
}

/** A new unfinished clock, or undefined when `race` cannot be timed. */
function clockFor(race: RoomRaceClockRace): RoomRaceClock | undefined {
  if (!Number.isFinite(race.startsAt) || race.startsAt < 0) {
    return undefined;
  }
  if (race.snippetId.length === 0 || race.code.length === 0) {
    return undefined;
  }
  return {
    startsAt: race.startsAt,
    snippetId: race.snippetId,
    code: race.code,
    finishedAt: null,
  };
}

/** Record the finish once. A clock that is already finished stays as it was. */
function noteFinish(clock: RoomRaceClock, finished: boolean, nowMs: number): RoomRaceClock {
  if (!finished || clock.finishedAt !== null) {
    return clock;
  }
  if (!Number.isFinite(nowMs) || nowMs < clock.startsAt) {
    return clock;
  }
  return { ...clock, finishedAt: nowMs };
}

function keepFinished(
  current: RoomRaceClock | undefined,
  passage: RoomRacePassage,
): RoomRaceClock | undefined {
  if (
    current !== undefined &&
    current.finishedAt !== null &&
    current.snippetId === passage.snippetId &&
    current.code === passage.code
  ) {
    return current;
  }
  return undefined;
}

function samePassage(
  passage: RoomRacePassage,
  race: { readonly snippetId: string; readonly code: string },
): boolean {
  return passage.snippetId === race.snippetId && passage.code === race.code;
}
