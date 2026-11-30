import { calculateWpm, createTypingState, typeText } from "@code-racer/shared";
import { describe, expect, it } from "vitest";
import { liveRaceStatsForElapsed } from "./race-stats.js";
import {
  sampleRoomRaceClock,
  syncRoomRaceClock,
  type RoomRaceClock,
  type RoomRaceClockRace,
  type RoomRacePassage,
} from "./race-room-clock.js";

const code = "const n = 1;\n";
const startsAt = 50_000;

const race: RoomRaceClockRace = { startsAt, snippetId: "ts-clamp", code };

function passage(
  finished: boolean,
  snippetId = race.snippetId,
  passageCode = code,
  started = false,
): RoomRacePassage {
  return { snippetId, code: passageCode, started, finished };
}

function clockFor(current: RoomRaceClock | undefined, next: RoomRaceClockRace, finished: boolean, nowMs: number): RoomRaceClock {
  const clock = syncRoomRaceClock(current, next, passage(finished), nowMs);
  if (clock === undefined) {
    throw new Error("expected a room clock");
  }
  return clock;
}

describe("syncRoomRaceClock", () => {
  it("starts a clock for the passage and returns that same clock while the race stays open", () => {
    const started = clockFor(undefined, race, false, startsAt - 1_000);

    expect(started).toEqual({ startsAt, snippetId: "ts-clamp", code, finishedAt: null });
    expect(syncRoomRaceClock(started, race, passage(false), startsAt + 500)).toBe(started);
  });

  it("rejects a race that has no usable start or snippet", () => {
    expect(syncRoomRaceClock(undefined, undefined, passage(false), startsAt)).toBeUndefined();
    expect(
      syncRoomRaceClock(undefined, { ...race, startsAt: -1 }, passage(false), startsAt),
    ).toBeUndefined();
    expect(
      syncRoomRaceClock(undefined, { ...race, startsAt: Number.NaN }, passage(false), startsAt),
    ).toBeUndefined();
    expect(
      syncRoomRaceClock(undefined, { ...race, snippetId: "" }, passage(false, ""), startsAt),
    ).toBeUndefined();
    expect(
      syncRoomRaceClock(
        undefined,
        { ...race, code: "" },
        passage(false, race.snippetId, ""),
        startsAt,
      ),
    ).toBeUndefined();
  });

  it("does not start a clock on a passage that has already been typed", () => {
    expect(syncRoomRaceClock(undefined, race, passage(true), startsAt + 10_000)).toBeUndefined();
    expect(
      syncRoomRaceClock(undefined, race, passage(false, race.snippetId, code, true), startsAt),
    ).toBeUndefined();
  });

  it("records the finish once, and ignores a reading from before the start", () => {
    const open = clockFor(undefined, race, false, startsAt);

    expect(syncRoomRaceClock(open, race, passage(true), startsAt - 1)).toBe(open);
    expect(syncRoomRaceClock(open, race, passage(true), Number.NaN)).toBe(open);

    const finished = syncRoomRaceClock(open, race, passage(true), startsAt + 10_000);
    expect(finished).toEqual({ ...open, finishedAt: startsAt + 10_000 });
    expect(syncRoomRaceClock(finished, race, passage(true), startsAt + 12_000)).toBe(finished);
    expect(syncRoomRaceClock(finished, race, passage(false), startsAt + 12_000)).toBe(finished);
  });

  it("keeps a finished clock after the race is cleared until the passage changes", () => {
    const open = clockFor(undefined, race, false, startsAt);
    const finished = syncRoomRaceClock(open, race, passage(true), startsAt + 4_000);

    expect(syncRoomRaceClock(finished, undefined, passage(true), startsAt + 9_000)).toBe(finished);
    expect(
      syncRoomRaceClock(finished, { ...race, startsAt: startsAt + 20_000 }, passage(true), startsAt + 20_000),
    ).toBe(finished);
    expect(
      syncRoomRaceClock(finished, undefined, passage(true, "py-sum"), startsAt + 9_000),
    ).toBeUndefined();
  });

  it("drops an unfinished clock when the race is cleared or the passage changes", () => {
    const open = clockFor(undefined, race, false, startsAt);

    expect(syncRoomRaceClock(open, undefined, passage(false), startsAt + 1_000)).toBeUndefined();
    expect(
      syncRoomRaceClock(open, race, passage(false, "py-sum", "n = 1\n"), startsAt + 1_000),
    ).toBeUndefined();
  });

  it("replaces the clock when the next race starts on a fresh passage", () => {
    const open = clockFor(undefined, race, false, startsAt);
    const nextRace = { ...race, startsAt: startsAt + 20_000 };
    const replaced = clockFor(open, nextRace, false, nextRace.startsAt);

    expect(replaced).toEqual({ ...nextRace, finishedAt: null });
    expect(replaced).not.toBe(open);
    expect(syncRoomRaceClock(open, nextRace, passage(true), nextRace.startsAt)).toBeUndefined();
  });
});

describe("sampleRoomRaceClock", () => {
  const open = clockFor(undefined, race, false, startsAt);
  const finished = syncRoomRaceClock(open, race, passage(true), startsAt + 10_000);

  it("stays inactive without a clock for this passage, or when the sample is unusable", () => {
    const inactive = sampleRoomRaceClock(undefined, race.snippetId, code, startsAt);
    expect(inactive).toEqual({ elapsedMs: 0, running: false, finished: false, active: false });
    expect(sampleRoomRaceClock(open, "other", code, startsAt)).toBe(inactive);
    expect(sampleRoomRaceClock(open, race.snippetId, "other", startsAt)).toBe(inactive);
    expect(sampleRoomRaceClock(open, race.snippetId, code, Number.POSITIVE_INFINITY)).toBe(inactive);
  });

  it("waits with no elapsed time until the server start", () => {
    expect(sampleRoomRaceClock(open, race.snippetId, code, startsAt - 1)).toEqual({
      elapsedMs: 0,
      running: false,
      finished: false,
      active: true,
    });
  });

  it("counts from the server start and freezes at the local finish", () => {
    expect(sampleRoomRaceClock(open, race.snippetId, code, startsAt)).toEqual({
      elapsedMs: 0,
      running: true,
      finished: false,
      active: true,
    });
    expect(sampleRoomRaceClock(open, race.snippetId, code, startsAt + 1_500)).toMatchObject({
      elapsedMs: 1_500,
      running: true,
      finished: false,
      active: true,
    });

    const frozen = sampleRoomRaceClock(finished, race.snippetId, code, startsAt + 99_000);
    expect(frozen).toEqual({
      elapsedMs: 10_000,
      running: false,
      finished: true,
      active: true,
    });
    expect(sampleRoomRaceClock(finished, race.snippetId, code, Number.NaN)).toEqual(frozen);
  });

  it("uses the standings formula for a finished passage", () => {
    const state = typeText(createTypingState(code), code);
    const sample = sampleRoomRaceClock(finished, race.snippetId, code, startsAt + 99_000);
    const stats = liveRaceStatsForElapsed(sample.elapsedMs, state, {
      running: sample.running,
      finished: sample.finished,
    });

    expect(state.finished).toBe(true);
    expect(stats.wpm).toBe(calculateWpm(code.length, 10_000));
    expect(stats.finished).toBe(true);
    expect(stats.running).toBe(false);
    expect(stats.resultLabel).toBe(`${stats.wpmLabel} wpm · ${stats.accuracyLabel} · 10.0s`);
  });
});
