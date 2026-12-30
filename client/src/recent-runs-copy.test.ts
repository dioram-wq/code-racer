import { describe, expect, it } from "vitest";
import { formatRecentRun, formatRecentRunSummary, summarizeRecentRuns } from "./recent-runs.js";
import {
  copyRecentRuns,
  formatRecentRunsCopy,
  recentRunsClipboard,
  recentRunsCopyKey,
  recentRunsCopyStatus,
  recentRunsCopyVisible,
  RECENT_RUNS_COPY_COPIED,
  RECENT_RUNS_COPY_FAILED,
  type RecentRunsClipboard,
  type RecentRunsCopy,
  type RecentRunsCopyRecord,
} from "./recent-runs-copy.js";
import type { RecentRun } from "./recent-runs.js";

const older: RecentRun = {
  id: "old",
  language: "typescript",
  wpm: 10,
  accuracy: 90,
  timestamp: Date.UTC(2026, 11, 5, 2, 40),
};

const newer: RecentRun = {
  id: "new",
  language: "python",
  wpm: 30,
  accuracy: 100,
  timestamp: Date.UTC(2026, 11, 5, 2, 47),
};

function copy(overrides: Partial<RecentRunsCopy> = {}): RecentRunsCopy {
  return {
    runs: [older, newer],
    ...overrides,
  };
}

function recordingClipboard(
  write: (text: string) => Promise<void> | void = () => undefined,
): RecentRunsClipboard & { writes: string[] } {
  const writes: string[] = [];
  return {
    writes,
    async writeText(text: string) {
      writes.push(text);
      await write(text);
    },
  };
}

describe("formatRecentRunsCopy", () => {
  it("prints a header, the summary, and one line per finish, newest first", () => {
    const summary = summarizeRecentRuns([older, newer]);
    expect(summary).toBeDefined();
    expect(formatRecentRunsCopy(copy())).toBe(
      [
        "code-racer · recent",
        formatRecentRunSummary(summary!),
        formatRecentRun(newer),
        formatRecentRun(older),
      ].join("\n"),
    );
    expect(formatRecentRunsCopy(copy())).toBe(
      [
        "code-racer · recent",
        "avg 20 wpm · avg 95% · best 30 wpm",
        "python · 30 wpm · 100% · 12-05 02:47z",
        "typescript · 10 wpm · 90% · 12-05 02:40z",
      ].join("\n"),
    );
  });

  it("names the language when that filter is on", () => {
    const typescript: RecentRun = { ...newer, id: "ts", language: "typescript", wpm: 40, accuracy: 80 };
    expect(formatRecentRunsCopy({ runs: [older, typescript], language: "typescript" })).toBe(
      [
        "code-racer · recent · typescript",
        "avg 25 wpm · avg 85% · best 40 wpm",
        formatRecentRun(typescript),
        formatRecentRun(older),
      ].join("\n"),
    );
  });

  it("says none yet when there are no finishes", () => {
    expect(formatRecentRunsCopy({ runs: [] })).toBe("code-racer · recent\nnone yet");
    expect(formatRecentRunsCopy({ runs: [], language: "rust" })).toBe(
      "code-racer · recent · rust\nnone yet",
    );
  });

  it("keeps a single finish as one row under the summary", () => {
    expect(formatRecentRunsCopy({ runs: [newer] })).toBe(
      ["code-racer · recent", "avg 30 wpm · avg 100% · best 30 wpm", formatRecentRun(newer)].join(
        "\n",
      ),
    );
  });
});

describe("recentRunsCopyVisible", () => {
  it("shows the command only when the shown list is not empty", () => {
    expect(recentRunsCopyVisible(2, false)).toBe(true);
    expect(recentRunsCopyVisible(1, false)).toBe(true);
    expect(recentRunsCopyVisible(0, false)).toBe(false);
    expect(recentRunsCopyVisible(2, true)).toBe(false);
    expect(recentRunsCopyVisible(0, true)).toBe(false);
  });
});

describe("recentRunsCopyKey", () => {
  it("changes when the finishes, the filter, or the language changes", () => {
    const first = recentRunsCopyKey([older, newer], "all", "typescript");
    expect(recentRunsCopyKey([older, newer], "all", "typescript")).toBe(first);
    expect(recentRunsCopyKey([older, newer], "language", "typescript")).not.toBe(first);
    expect(recentRunsCopyKey([older, newer], "all", "python")).not.toBe(first);
    expect(recentRunsCopyKey([older], "all", "typescript")).not.toBe(first);
    expect(recentRunsCopyKey([newer, older], "all", "typescript")).not.toBe(first);
    expect(recentRunsCopyKey([{ ...newer, wpm: 31 }, older], "all", "typescript")).not.toBe(
      recentRunsCopyKey([newer, older], "all", "typescript"),
    );
    expect(recentRunsCopyKey([], "all", undefined)).toBe("all\t\n");
  });
});

describe("recentRunsCopyStatus", () => {
  const key = recentRunsCopyKey([older, newer], "all", "typescript");
  const stored: RecentRunsCopyRecord = { key, text: RECENT_RUNS_COPY_COPIED };

  it("shows the stored status only for the list that was copied", () => {
    expect(recentRunsCopyStatus(stored, true, key)).toBe(RECENT_RUNS_COPY_COPIED);
    expect(
      recentRunsCopyStatus(
        { key, text: RECENT_RUNS_COPY_FAILED } satisfies RecentRunsCopyRecord,
        true,
        key,
      ),
    ).toBe(RECENT_RUNS_COPY_FAILED);
  });

  it("clears the status when the list changes, the filter changes, or the command hides", () => {
    expect(recentRunsCopyStatus(stored, false, key)).toBeUndefined();
    expect(recentRunsCopyStatus(stored, true, undefined)).toBeUndefined();
    expect(recentRunsCopyStatus(undefined, true, key)).toBeUndefined();
    expect(
      recentRunsCopyStatus(stored, true, recentRunsCopyKey([older, newer], "language", "typescript")),
    ).toBeUndefined();
    expect(recentRunsCopyStatus(stored, false, undefined)).toBeUndefined();
  });
});

describe("recentRunsClipboard", () => {
  it("returns a writer when writeText is a function, and nothing otherwise", async () => {
    const writes: string[] = [];
    const clipboard = {
      writeText(text: string) {
        writes.push(text);
        return Promise.resolve();
      },
    };
    const writer = recentRunsClipboard({ clipboard });
    expect(writer).toBeDefined();
    await writer?.writeText("code-racer · recent");
    expect(writes).toEqual(["code-racer · recent"]);

    expect(recentRunsClipboard(undefined)).toBeUndefined();
    expect(recentRunsClipboard({})).toBeUndefined();
    expect(recentRunsClipboard({ clipboard: {} })).toBeUndefined();
    expect(recentRunsClipboard({ clipboard: { writeText: "nope" } })).toBeUndefined();
  });

  it("keeps writeText bound to the clipboard object", async () => {
    const clipboard = {
      written: "",
      writeText(this: { written: string }, text: string) {
        this.written = text;
        return Promise.resolve();
      },
    };
    const writer = recentRunsClipboard({ clipboard });
    await writer?.writeText("bound");
    expect(clipboard.written).toBe("bound");
  });
});

describe("copyRecentRuns", () => {
  it("writes the formatted list and reports copied", async () => {
    const clipboard = recordingClipboard();

    await expect(copyRecentRuns(copy(), clipboard)).resolves.toBe(RECENT_RUNS_COPY_COPIED);
    expect(clipboard.writes).toEqual([formatRecentRunsCopy(copy())]);
  });

  it("reports could not copy when the clipboard is missing or cannot write", async () => {
    await expect(copyRecentRuns(copy(), undefined)).resolves.toBe(RECENT_RUNS_COPY_FAILED);
    await expect(
      copyRecentRuns(copy(), {
        writeText: undefined as unknown as RecentRunsClipboard["writeText"],
      }),
    ).resolves.toBe(RECENT_RUNS_COPY_FAILED);
  });

  it("reports could not copy when the write rejects, and does not throw", async () => {
    const clipboard = recordingClipboard(() => Promise.reject(new Error("denied")));

    await expect(copyRecentRuns(copy(), clipboard)).resolves.toBe(RECENT_RUNS_COPY_FAILED);
    expect(clipboard.writes).toEqual([formatRecentRunsCopy(copy())]);
  });

  it("reports could not copy when writeText throws before returning a promise", async () => {
    const clipboard: RecentRunsClipboard = {
      writeText() {
        throw new Error("blocked");
      },
    };

    await expect(copyRecentRuns(copy(), clipboard)).resolves.toBe(RECENT_RUNS_COPY_FAILED);
  });

  it("copies through a navigator-shaped clipboard", async () => {
    const writes: string[] = [];
    const writer = recentRunsClipboard({
      clipboard: {
        writeText(text: string) {
          writes.push(text);
          return Promise.resolve();
        },
      },
    });

    await expect(copyRecentRuns({ runs: [newer], language: "python" }, writer)).resolves.toBe(
      RECENT_RUNS_COPY_COPIED,
    );
    expect(writes).toEqual([formatRecentRunsCopy({ runs: [newer], language: "python" })]);

    await expect(copyRecentRuns(copy(), recentRunsClipboard({}))).resolves.toBe(
      RECENT_RUNS_COPY_FAILED,
    );
  });
});
