import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  nextCountdownSample,
  raceCountdown,
  RaceCountdownLine,
  type RaceCountdown,
} from "./race-countdown.js";

const startsAt = 10_000;

describe("raceCountdown", () => {
  it("leaves the keyboard open when no race has a start time", () => {
    expect(raceCountdown(undefined, startsAt)).toEqual<RaceCountdown>({
      secondsLeft: 0,
      holding: false,
      label: undefined,
    });
  });

  it("counts whole seconds, rounded up, until the start", () => {
    expect(raceCountdown(startsAt, startsAt - 3_000)).toEqual({
      secondsLeft: 3,
      holding: true,
      label: "3",
    });
    expect(raceCountdown(startsAt, startsAt - 2_001)).toMatchObject({ secondsLeft: 3, label: "3" });
    expect(raceCountdown(startsAt, startsAt - 2_000)).toMatchObject({ secondsLeft: 2, label: "2" });
    expect(raceCountdown(startsAt, startsAt - 1_000)).toMatchObject({ secondsLeft: 1, label: "1" });
    expect(raceCountdown(startsAt, startsAt - 1)).toEqual({
      secondsLeft: 1,
      holding: true,
      label: "1",
    });
  });

  it("opens the keyboard at the start and after it", () => {
    const open = raceCountdown(undefined, 0);
    expect(raceCountdown(startsAt, startsAt)).toBe(open);
    expect(raceCountdown(startsAt, startsAt + 5_000)).toBe(open);
  });

  it("opens the keyboard when the clock reading is not finite", () => {
    const open = raceCountdown(undefined, 0);
    expect(raceCountdown(startsAt, Number.NaN)).toBe(open);
    expect(raceCountdown(Number.POSITIVE_INFINITY, startsAt)).toBe(open);
    expect(raceCountdown(startsAt, Number.NEGATIVE_INFINITY)).toBe(open);
  });

  it("keeps a longer wait than the usual three seconds", () => {
    expect(raceCountdown(startsAt, startsAt - 10_000)).toMatchObject({
      secondsLeft: 10,
      holding: true,
      label: "10",
    });
  });
});

describe("nextCountdownSample", () => {
  it("keeps the current sample while the visible second stays the same", () => {
    const current = startsAt - 2_500;
    expect(nextCountdownSample(startsAt, current, startsAt - 2_400)).toBe(current);
    expect(nextCountdownSample(startsAt, current, current)).toBe(current);
  });

  it("takes the new sample when the second changes or the wait ends", () => {
    const current = startsAt - 2_500;
    expect(nextCountdownSample(startsAt, current, startsAt - 2_000)).toBe(startsAt - 2_000);
    expect(nextCountdownSample(startsAt, current, startsAt)).toBe(startsAt);
    expect(nextCountdownSample(startsAt, current, startsAt + 10)).toBe(startsAt + 10);
  });

  it("keeps the current sample when there is no countdown to update", () => {
    expect(nextCountdownSample(undefined, 40, 90)).toBe(40);
    expect(nextCountdownSample(startsAt, startsAt + 1, startsAt + 50)).toBe(startsAt + 1);
  });

  it("ignores a sample that is not finite", () => {
    expect(nextCountdownSample(startsAt, 40, Number.NaN)).toBe(40);
    expect(nextCountdownSample(startsAt, 40, Number.POSITIVE_INFINITY)).toBe(40);
  });
});

describe("RaceCountdownLine", () => {
  it("renders nothing once typing may begin", () => {
    expect(
      renderToStaticMarkup(
        createElement(RaceCountdownLine, { countdown: raceCountdown(undefined, 0) }),
      ),
    ).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(RaceCountdownLine, { countdown: raceCountdown(startsAt, startsAt) }),
      ),
    ).toBe("");
  });

  it("renders the seconds still left", () => {
    const html = renderToStaticMarkup(
      createElement(RaceCountdownLine, {
        countdown: raceCountdown(startsAt, startsAt - 3_000),
      }),
    );

    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("starts in");
    expect(html).toContain(">3<");
  });
});
