import { RACE_LIMIT_MS } from "@code-racer/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  nextRaceLimitSample,
  raceLimit,
  RaceLimitLine,
  type RaceLimit,
} from "./race-limit.js";
import { formatElapsed } from "./race-stats.js";

const startsAt = 10_000;

describe("raceLimit", () => {
  it("uses the same five-minute limit as the server", () => {
    expect(RACE_LIMIT_MS).toBe(5 * 60 * 1000);
  });

  it("hides the line when no race has a start time", () => {
    expect(raceLimit(undefined, startsAt, false)).toEqual<RaceLimit>({
      remainingMs: 0,
      visible: false,
      label: undefined,
    });
  });

  it("hides the line during the countdown", () => {
    const hidden = raceLimit(undefined, 0, false);
    expect(raceLimit(startsAt, startsAt - 1, false)).toBe(hidden);
    expect(raceLimit(startsAt, startsAt - 3_000, false)).toEqual(hidden);
  });

  it("shows the full limit at the start and floors the tenths after it", () => {
    expect(raceLimit(startsAt, startsAt, false)).toEqual({
      remainingMs: RACE_LIMIT_MS,
      visible: true,
      label: "5:00.0",
    });
    expect(raceLimit(startsAt, startsAt + 1, false)).toMatchObject({
      remainingMs: RACE_LIMIT_MS - 1,
      visible: true,
      label: "4:59.9",
    });
    expect(raceLimit(startsAt, startsAt + 100, false)).toMatchObject({
      remainingMs: RACE_LIMIT_MS - 100,
      label: formatElapsed(RACE_LIMIT_MS - 100),
    });
  });

  it("stays at zero once the limit is reached", () => {
    expect(raceLimit(startsAt, startsAt + RACE_LIMIT_MS, false)).toEqual({
      remainingMs: 0,
      visible: true,
      label: "0.0s",
    });
    expect(raceLimit(startsAt, startsAt + RACE_LIMIT_MS + 5_000, false)).toMatchObject({
      remainingMs: 0,
      visible: true,
      label: "0.0s",
    });
  });

  it("hides the line once the results are on screen", () => {
    const hidden = raceLimit(undefined, 0, false);
    expect(raceLimit(startsAt, startsAt + 1_000, true)).toBe(hidden);
    expect(raceLimit(startsAt, startsAt + RACE_LIMIT_MS, true)).toBe(hidden);
  });

  it("hides the line when a clock reading or the limit is not usable", () => {
    const hidden = raceLimit(undefined, 0, false);
    expect(raceLimit(startsAt, Number.NaN, false)).toBe(hidden);
    expect(raceLimit(Number.POSITIVE_INFINITY, startsAt, false)).toBe(hidden);
    expect(raceLimit(startsAt, Number.NEGATIVE_INFINITY, false)).toBe(hidden);
    expect(raceLimit(startsAt, startsAt, false, Number.NaN)).toBe(hidden);
    expect(raceLimit(startsAt, startsAt, false, -1)).toBe(hidden);
  });

  it("accepts a shorter limit for the remaining time", () => {
    expect(raceLimit(startsAt, startsAt + 400, false, 1_000)).toEqual({
      remainingMs: 600,
      visible: true,
      label: "0.6s",
    });
  });
});

describe("nextRaceLimitSample", () => {
  it("keeps the current sample while the visible tenth stays the same", () => {
    const current = startsAt + 50;
    expect(nextRaceLimitSample(startsAt, current, startsAt + 90, false)).toBe(current);
    expect(nextRaceLimitSample(startsAt, current, current, false)).toBe(current);
  });

  it("takes the new sample when the tenth changes or the line appears", () => {
    const current = startsAt - 20;
    expect(nextRaceLimitSample(startsAt, current, startsAt, false)).toBe(startsAt);
    expect(nextRaceLimitSample(startsAt, startsAt, startsAt + 100, false)).toBe(startsAt + 100);
  });

  it("keeps the current sample once the results have hidden the line", () => {
    expect(nextRaceLimitSample(startsAt, startsAt + 200, startsAt + 250, true)).toBe(
      startsAt + 200,
    );
  });

  it("keeps the current sample while the remaining time stays at zero", () => {
    const current = startsAt + RACE_LIMIT_MS;
    expect(nextRaceLimitSample(startsAt, current, current + 50, false)).toBe(current);
    expect(nextRaceLimitSample(startsAt, current, current + 400, false)).toBe(current);
  });

  it("keeps the current sample when there is no race to update", () => {
    expect(nextRaceLimitSample(undefined, 40, 90, false)).toBe(40);
    expect(nextRaceLimitSample(startsAt, startsAt - 50, startsAt - 10, false)).toBe(startsAt - 50);
  });

  it("ignores a sample that is not finite", () => {
    expect(nextRaceLimitSample(startsAt, 40, Number.NaN, false)).toBe(40);
    expect(nextRaceLimitSample(startsAt, 40, Number.POSITIVE_INFINITY, false)).toBe(40);
  });
});

describe("RaceLimitLine", () => {
  it("renders nothing during the countdown, after the results, and with no race", () => {
    expect(
      renderToStaticMarkup(
        createElement(RaceLimitLine, { limit: raceLimit(undefined, startsAt, false) }),
      ),
    ).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(RaceLimitLine, { limit: raceLimit(startsAt, startsAt - 1, false) }),
      ),
    ).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(RaceLimitLine, { limit: raceLimit(startsAt, startsAt, true) }),
      ),
    ).toBe("");
  });

  it("renders the remaining time", () => {
    const html = renderToStaticMarkup(
      createElement(RaceLimitLine, {
        limit: raceLimit(startsAt, startsAt, false),
      }),
    );

    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("left");
    expect(html).toContain("5:00.0");
  });
});
