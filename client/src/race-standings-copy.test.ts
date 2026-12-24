import { describe, expect, it } from "vitest";
import type { RaceResultEntry } from "@code-racer/shared";
import {
  copyRaceStandings,
  formatRaceStandingsCopy,
  raceStandingsClipboard,
  raceStandingsCopyKey,
  raceStandingsCopyStatus,
  raceStandingsCopyVisible,
  RACE_STANDINGS_COPY_COPIED,
  RACE_STANDINGS_COPY_FAILED,
  type RaceStandingsClipboard,
  type RaceStandingsCopy,
  type RaceStandingsCopyRecord,
} from "./race-standings-copy.js";

const bea: RaceResultEntry = {
  playerId: "bea",
  name: "Bea",
  finished: true,
  place: 1,
  timeMs: 12_100,
  wpm: 40.5,
  accuracy: 96.4,
};

const ada: RaceResultEntry = {
  playerId: "ada",
  name: "Ada",
  finished: true,
  place: 2,
  timeMs: 61_500,
  wpm: 26.4,
  accuracy: 100,
};

const cy: RaceResultEntry = { playerId: "cy", name: "Cy", finished: false };

function standings(overrides: Partial<RaceStandingsCopy> = {}): RaceStandingsCopy {
  return {
    roomId: "AB12",
    language: "typescript",
    results: [bea, ada, cy],
    ...overrides,
  };
}

function recordingClipboard(
  write: (text: string) => Promise<void> | void = () => undefined,
): RaceStandingsClipboard & { writes: string[] } {
  const writes: string[] = [];
  return {
    writes,
    async writeText(text: string) {
      writes.push(text);
      await write(text);
    },
  };
}

describe("formatRaceStandingsCopy", () => {
  it("prints a header and one line per player in finishing order", () => {
    expect(formatRaceStandingsCopy(standings())).toBe(
      ["code-racer · AB12 · typescript", "1 · Bea · 41 wpm · 96%", "2 · Ada · 26 wpm · 100%", "dnf · Cy"].join(
        "\n",
      ),
    );
  });

  it("keeps finishers ahead of players who did not finish, in the given order", () => {
    const text = formatRaceStandingsCopy(
      standings({
        results: [ada, bea, cy, { playerId: "dee", name: "Dee", finished: false }],
      }),
    );

    expect(text.split("\n")).toEqual([
      "code-racer · AB12 · typescript",
      "2 · Ada · 26 wpm · 100%",
      "1 · Bea · 41 wpm · 96%",
      "dnf · Cy",
      "dnf · Dee",
    ]);
    expect(text.indexOf("Ada")).toBeLessThan(text.indexOf("Bea"));
    expect(text.indexOf("Bea")).toBeLessThan(text.indexOf("dnf · Cy"));
    expect(text.indexOf("dnf · Cy")).toBeLessThan(text.indexOf("dnf · Dee"));
  });

  it("rounds words per minute and accuracy the same way as the results table", () => {
    expect(
      formatRaceStandingsCopy(
        standings({
          results: [
            {
              playerId: "bea",
              name: "Bea",
              finished: true,
              place: 1,
              timeMs: 10_000,
              wpm: 48.5,
              accuracy: 96.5,
            },
          ],
        }),
      ),
    ).toBe("code-racer · AB12 · typescript\n1 · Bea · 49 wpm · 97%");
    expect(
      formatRaceStandingsCopy(
        standings({
          results: [
            {
              playerId: "ada",
              name: "Ada",
              finished: true,
              place: 1,
              timeMs: 0,
              wpm: 0,
              accuracy: 0,
            },
          ],
        }),
      ),
    ).toBe("code-racer · AB12 · typescript\n1 · Ada · 0 wpm · 0%");
  });

  it("lists a dnf player without a place or a score", () => {
    expect(formatRaceStandingsCopy(standings({ results: [cy] }))).toBe(
      "code-racer · AB12 · typescript\ndnf · Cy",
    );
  });

  it("says no finishes when the race ended with nobody left in the room", () => {
    expect(formatRaceStandingsCopy(standings({ results: [] }))).toBe(
      "code-racer · AB12 · typescript\nno finishes",
    );
  });

  it("keeps a suffixed display name and leaves out a blank room or unknown language", () => {
    expect(
      formatRaceStandingsCopy(
        standings({
          roomId: "  ",
          language: " any ",
          results: [{ ...bea, name: "Bea (2)" }],
        }),
      ),
    ).toBe("code-racer\n1 · Bea (2) · 41 wpm · 96%");
    expect(formatRaceStandingsCopy(standings({ roomId: undefined, language: "TypeScript" }))).toBe(
      ["code-racer", "1 · Bea · 41 wpm · 96%", "2 · Ada · 26 wpm · 100%", "dnf · Cy"].join("\n"),
    );
    expect(formatRaceStandingsCopy(standings({ language: "rust" }))).toBe(
      ["code-racer · AB12 · rust", "1 · Bea · 41 wpm · 96%", "2 · Ada · 26 wpm · 100%", "dnf · Cy"].join(
        "\n",
      ),
    );
  });

  it("treats a bad figure as zero and trims the room id", () => {
    expect(
      formatRaceStandingsCopy(
        standings({
          roomId: "  zx9  ",
          results: [
            {
              playerId: "bea",
              name: "Bea",
              finished: true,
              place: 1,
              timeMs: 8_000,
              wpm: Number.NaN,
              accuracy: Number.POSITIVE_INFINITY,
            },
            {
              playerId: "ada",
              name: "Ada",
              finished: true,
              place: 2,
              timeMs: 9_000,
              wpm: -3,
              accuracy: -1,
            },
          ],
        }),
      ),
    ).toBe("code-racer · zx9 · typescript\n1 · Bea · 0 wpm · 0%\n2 · Ada · 0 wpm · 0%");
  });
});

describe("raceStandingsCopyVisible", () => {
  it("shows the command only when finished room standings are on screen", () => {
    expect(raceStandingsCopyVisible([bea, cy], true)).toBe(true);
    expect(raceStandingsCopyVisible([], true)).toBe(true);
    expect(raceStandingsCopyVisible(undefined, true)).toBe(false);
    expect(raceStandingsCopyVisible([bea], false)).toBe(false);
    expect(raceStandingsCopyVisible(undefined, false)).toBe(false);
  });
});

describe("raceStandingsCopyKey", () => {
  it("changes when the room or the standings list changes", () => {
    const first = raceStandingsCopyKey("AB12", [bea, ada, cy]);
    expect(raceStandingsCopyKey("AB12", [bea, ada, cy])).toBe(first);
    expect(raceStandingsCopyKey("ZX9", [bea, ada, cy])).not.toBe(first);
    expect(raceStandingsCopyKey("AB12", [bea, ada])).not.toBe(first);
    expect(raceStandingsCopyKey("AB12", [ada, bea, cy])).not.toBe(first);
    expect(raceStandingsCopyKey("AB12", [{ ...bea, wpm: 41 }, ada, cy])).not.toBe(first);
    expect(raceStandingsCopyKey(undefined, [])).toBe("\n");
  });
});

describe("raceStandingsCopyStatus", () => {
  const key = raceStandingsCopyKey("AB12", [bea, ada, cy]);
  const stored: RaceStandingsCopyRecord = { key, text: RACE_STANDINGS_COPY_COPIED };

  it("shows the stored status only for the standings list that was copied", () => {
    expect(raceStandingsCopyStatus(stored, true, key)).toBe(RACE_STANDINGS_COPY_COPIED);
    expect(
      raceStandingsCopyStatus({ key, text: RACE_STANDINGS_COPY_FAILED } satisfies RaceStandingsCopyRecord, true, key),
    ).toBe(RACE_STANDINGS_COPY_FAILED);
  });

  it("clears the status when the next race starts, a new list arrives, or the player leaves", () => {
    expect(raceStandingsCopyStatus(stored, false, key)).toBeUndefined();
    expect(raceStandingsCopyStatus(stored, true, undefined)).toBeUndefined();
    expect(raceStandingsCopyStatus(undefined, true, key)).toBeUndefined();
    expect(raceStandingsCopyStatus(stored, true, raceStandingsCopyKey("AB12", [bea, ada]))).toBeUndefined();
    expect(raceStandingsCopyStatus(stored, false, undefined)).toBeUndefined();
  });
});

describe("raceStandingsClipboard", () => {
  it("returns a writer when writeText is a function, and nothing otherwise", async () => {
    const writes: string[] = [];
    const clipboard = {
      writeText(text: string) {
        writes.push(text);
        return Promise.resolve();
      },
    };
    const writer = raceStandingsClipboard({ clipboard });
    expect(writer).toBeDefined();
    await writer?.writeText("code-racer · AB12 · typescript\n1 · Bea · 41 wpm · 96%");
    expect(writes).toEqual(["code-racer · AB12 · typescript\n1 · Bea · 41 wpm · 96%"]);

    expect(raceStandingsClipboard(undefined)).toBeUndefined();
    expect(raceStandingsClipboard({})).toBeUndefined();
    expect(raceStandingsClipboard({ clipboard: {} })).toBeUndefined();
    expect(raceStandingsClipboard({ clipboard: { writeText: "nope" } })).toBeUndefined();
  });

  it("keeps writeText bound to the clipboard object", async () => {
    const clipboard = {
      written: "",
      writeText(this: { written: string }, text: string) {
        this.written = text;
        return Promise.resolve();
      },
    };
    const writer = raceStandingsClipboard({ clipboard });
    await writer?.writeText("bound");
    expect(clipboard.written).toBe("bound");
  });
});

describe("copyRaceStandings", () => {
  it("writes the formatted standings and reports copied", async () => {
    const clipboard = recordingClipboard();

    await expect(copyRaceStandings(standings(), clipboard)).resolves.toBe(RACE_STANDINGS_COPY_COPIED);
    expect(clipboard.writes).toEqual([
      ["code-racer · AB12 · typescript", "1 · Bea · 41 wpm · 96%", "2 · Ada · 26 wpm · 100%", "dnf · Cy"].join(
        "\n",
      ),
    ]);
  });

  it("reports could not copy when the clipboard is missing or cannot write", async () => {
    await expect(copyRaceStandings(standings(), undefined)).resolves.toBe(RACE_STANDINGS_COPY_FAILED);
    await expect(
      copyRaceStandings(standings(), {
        writeText: undefined as unknown as RaceStandingsClipboard["writeText"],
      }),
    ).resolves.toBe(RACE_STANDINGS_COPY_FAILED);
  });

  it("reports could not copy when the write rejects, and does not throw", async () => {
    const clipboard = recordingClipboard(() => Promise.reject(new Error("denied")));

    await expect(copyRaceStandings(standings(), clipboard)).resolves.toBe(RACE_STANDINGS_COPY_FAILED);
    expect(clipboard.writes).toHaveLength(1);
  });

  it("reports could not copy when writeText throws before returning a promise", async () => {
    const clipboard: RaceStandingsClipboard = {
      writeText() {
        throw new Error("blocked");
      },
    };

    await expect(copyRaceStandings(standings(), clipboard)).resolves.toBe(RACE_STANDINGS_COPY_FAILED);
  });

  it("copies through a navigator-shaped clipboard", async () => {
    const writes: string[] = [];
    const writer = raceStandingsClipboard({
      clipboard: {
        writeText(text: string) {
          writes.push(text);
          return Promise.resolve();
        },
      },
    });

    await expect(
      copyRaceStandings(standings({ language: "rust", results: [ada] }), writer),
    ).resolves.toBe(RACE_STANDINGS_COPY_COPIED);
    expect(writes).toEqual(["code-racer · AB12 · rust\n2 · Ada · 26 wpm · 100%"]);

    await expect(copyRaceStandings(standings(), raceStandingsClipboard({}))).resolves.toBe(
      RACE_STANDINGS_COPY_FAILED,
    );
  });
});
