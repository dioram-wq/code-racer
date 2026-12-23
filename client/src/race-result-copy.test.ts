import { createTypingState, typeText } from "@code-racer/shared";
import { describe, expect, it } from "vitest";
import {
  copyRaceResult,
  formatRaceResultCopy,
  raceResultClipboard,
  raceResultCopyVisible,
  RACE_RESULT_COPY_COPIED,
  RACE_RESULT_COPY_FAILED,
  type RaceResultClipboard,
  type RaceResultCopy,
} from "./race-result-copy.js";
import { advanceRaceTiming, createRaceTiming, liveRaceStats } from "./race-stats.js";

function finished(overrides: Partial<RaceResultCopy> = {}): RaceResultCopy {
  return {
    language: "typescript",
    wpm: 48.4,
    accuracy: 96.4,
    elapsedMs: 12_400,
    ...overrides,
  };
}

function recordingClipboard(
  write: (text: string) => Promise<void> | void = () => undefined,
): RaceResultClipboard & { writes: string[] } {
  const writes: string[] = [];
  return {
    writes,
    async writeText(text: string) {
      writes.push(text);
      await write(text);
    },
  };
}

describe("formatRaceResultCopy", () => {
  it("prints one terminal line with the language, rounded scores, and time", () => {
    expect(formatRaceResultCopy(finished())).toBe(
      "code-racer · typescript · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ language: "javascript" }))).toBe(
      "code-racer · javascript · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ language: "python" }))).toBe(
      "code-racer · python · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ language: "go" }))).toBe(
      "code-racer · go · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ language: "rust" }))).toBe(
      "code-racer · rust · 48 wpm · 96% · 12.4s",
    );
  });

  it("rounds words per minute and accuracy the same way as the result line", () => {
    expect(formatRaceResultCopy(finished({ wpm: 48.5, accuracy: 96.5 }))).toBe(
      "code-racer · typescript · 49 wpm · 97% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ wpm: 0, accuracy: 100, elapsedMs: 0 }))).toBe(
      "code-racer · typescript · 0 wpm · 100% · 0.0s",
    );
    expect(formatRaceResultCopy(finished({ wpm: 1.49, accuracy: 99.4 }))).toBe(
      "code-racer · typescript · 1 wpm · 99% · 12.4s",
    );
  });

  it("floors time to a tenth of a second, including a minute or more", () => {
    expect(formatRaceResultCopy(finished({ elapsedMs: 12_499 }))).toBe(
      "code-racer · typescript · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ elapsedMs: 60_000 }))).toBe(
      "code-racer · typescript · 48 wpm · 96% · 1:00.0",
    );
    expect(formatRaceResultCopy(finished({ elapsedMs: 61_590 }))).toBe(
      "code-racer · typescript · 48 wpm · 96% · 1:01.5",
    );
  });

  it("matches a finished single-player readout", () => {
    let state = typeText(createTypingState("ab"), "a");
    let timing = advanceRaceTiming(createRaceTiming(), state, { now: () => 1_000 });
    state = typeText(state, "b");
    timing = advanceRaceTiming(timing, state, { now: () => 11_000 });
    const stats = liveRaceStats(timing, state, 99_000);

    expect(stats.resultLabel).toBe("2 wpm · 100% · 10.0s");
    expect(
      formatRaceResultCopy({
        language: "typescript",
        wpm: stats.wpm,
        accuracy: stats.accuracy,
        elapsedMs: stats.elapsedMs,
      }),
    ).toBe("code-racer · typescript · 2 wpm · 100% · 10.0s");
  });

  it("leaves out a language the catalog does not have, and treats a bad figure as zero", () => {
    expect(formatRaceResultCopy(finished({ language: " any " }))).toBe(
      "code-racer · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ language: "" }))).toBe(
      "code-racer · 48 wpm · 96% · 12.4s",
    );
    expect(formatRaceResultCopy(finished({ language: "TypeScript" }))).toBe(
      "code-racer · 48 wpm · 96% · 12.4s",
    );
    expect(
      formatRaceResultCopy(
        finished({
          wpm: Number.NaN,
          accuracy: Number.POSITIVE_INFINITY,
          elapsedMs: -4,
        }),
      ),
    ).toBe("code-racer · typescript · 0 wpm · 0% · 0.0s");
    expect(
      formatRaceResultCopy(finished({ wpm: -3, accuracy: -1, elapsedMs: Number.NaN })),
    ).toBe("code-racer · typescript · 0 wpm · 0% · 0.0s");
  });
});

describe("raceResultCopyVisible", () => {
  it("shows the command only after a single-player finish", () => {
    expect(raceResultCopyVisible(true, false, false)).toBe(true);
    expect(raceResultCopyVisible(false, false, false)).toBe(false);
    expect(raceResultCopyVisible(true, true, false)).toBe(false);
    expect(raceResultCopyVisible(true, false, true)).toBe(false);
    expect(raceResultCopyVisible(true, true, true)).toBe(false);
    expect(raceResultCopyVisible(false, true, false)).toBe(false);
    expect(raceResultCopyVisible(false, false, true)).toBe(false);
  });

  it("stays hidden for a room-race finish that is still on screen after leave", () => {
    const roomRaceStillOnScreen = true;
    const joined = false;
    const holding = false;
    const singlePlayerFinish = false;

    expect(raceResultCopyVisible(singlePlayerFinish, joined || roomRaceStillOnScreen, holding)).toBe(
      false,
    );
  });
});

describe("raceResultClipboard", () => {
  it("returns a writer when writeText is a function, and nothing otherwise", async () => {
    const writes: string[] = [];
    const clipboard = {
      writeText(text: string) {
        writes.push(text);
        return Promise.resolve();
      },
    };
    const writer = raceResultClipboard({ clipboard });
    expect(writer).toBeDefined();
    await writer?.writeText("code-racer · typescript · 48 wpm · 96% · 12.4s");
    expect(writes).toEqual(["code-racer · typescript · 48 wpm · 96% · 12.4s"]);

    expect(raceResultClipboard(undefined)).toBeUndefined();
    expect(raceResultClipboard({})).toBeUndefined();
    expect(raceResultClipboard({ clipboard: {} })).toBeUndefined();
    expect(raceResultClipboard({ clipboard: { writeText: "nope" } })).toBeUndefined();
  });

  it("keeps writeText bound to the clipboard object", async () => {
    const clipboard = {
      written: "",
      writeText(this: { written: string }, text: string) {
        this.written = text;
        return Promise.resolve();
      },
    };
    const writer = raceResultClipboard({ clipboard });
    await writer?.writeText("bound");
    expect(clipboard.written).toBe("bound");
  });
});

describe("copyRaceResult", () => {
  it("writes the formatted line and reports copied", async () => {
    const clipboard = recordingClipboard();
    const result = finished();

    await expect(copyRaceResult(result, clipboard)).resolves.toBe(RACE_RESULT_COPY_COPIED);
    expect(clipboard.writes).toEqual(["code-racer · typescript · 48 wpm · 96% · 12.4s"]);
  });

  it("reports could not copy when the clipboard is missing or cannot write", async () => {
    await expect(copyRaceResult(finished(), undefined)).resolves.toBe(RACE_RESULT_COPY_FAILED);
    await expect(
      copyRaceResult(finished(), {
        writeText: undefined as unknown as RaceResultClipboard["writeText"],
      }),
    ).resolves.toBe(RACE_RESULT_COPY_FAILED);
  });

  it("reports could not copy when the write rejects, and does not throw", async () => {
    const clipboard = recordingClipboard(() => Promise.reject(new Error("denied")));

    await expect(copyRaceResult(finished(), clipboard)).resolves.toBe(RACE_RESULT_COPY_FAILED);
    expect(clipboard.writes).toEqual(["code-racer · typescript · 48 wpm · 96% · 12.4s"]);
  });

  it("reports could not copy when writeText throws before returning a promise", async () => {
    const clipboard: RaceResultClipboard = {
      writeText() {
        throw new Error("blocked");
      },
    };

    await expect(copyRaceResult(finished(), clipboard)).resolves.toBe(RACE_RESULT_COPY_FAILED);
  });

  it("copies through a navigator-shaped clipboard", async () => {
    const writes: string[] = [];
    const writer = raceResultClipboard({
      clipboard: {
        writeText(text: string) {
          writes.push(text);
          return Promise.resolve();
        },
      },
    });

    await expect(
      copyRaceResult(finished({ language: "rust", wpm: 36, accuracy: 100 }), writer),
    ).resolves.toBe(RACE_RESULT_COPY_COPIED);
    expect(writes).toEqual(["code-racer · rust · 36 wpm · 100% · 12.4s"]);

    await expect(copyRaceResult(finished(), raceResultClipboard({}))).resolves.toBe(
      RACE_RESULT_COPY_FAILED,
    );
  });
});
