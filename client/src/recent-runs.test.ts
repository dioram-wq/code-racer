import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sparklineFromWpm } from "./race-wpm-timeline.js";
import {
  appendRecentRun,
  clearRecentRuns,
  commitRecentRun,
  filterRecentRuns,
  formatRecentRun,
  formatRecentRunEmpty,
  formatRecentRunSummary,
  formatRecentRunTimestamp,
  formatRecentRunTrend,
  formatRecentRunTrendLabel,
  loadRecentRuns,
  parseRecentRuns,
  RECENT_RUNS_KEY,
  RECENT_RUNS_LIMIT,
  RecentRuns,
  recentRunFromFinish,
  recentRunWpmSparkline,
  serializeRecentRuns,
  singlePlayerFinishId,
  summarizeRecentRuns,
  type RecentRun,
  type RecentRunClock,
  type RecentRunStore,
} from "./recent-runs.js";

function memoryStore(initial: string | null): RecentRunStore & {
  value(): string | null;
  writes(): number;
} {
  let raw = initial;
  let writes = 0;
  return {
    value() {
      return raw;
    },
    writes() {
      return writes;
    },
    getItem(key) {
      if (key !== RECENT_RUNS_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      return raw;
    },
    setItem(key, value) {
      if (key !== RECENT_RUNS_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      writes += 1;
      raw = value;
    },
  };
}

function storedRun(index: number): RecentRun {
  return {
    id: `finish-${index}`,
    language: index % 2 === 0 ? "typescript" : "python",
    wpm: index,
    accuracy: 100,
    timestamp: 1_700_000_000_000 + index,
  };
}

function summaryRun(id: string, wpm: number, accuracy: number): RecentRun {
  return {
    id,
    language: "typescript",
    wpm,
    accuracy,
    timestamp: 1_700_000_000_000,
  };
}

function scopedRun(
  id: string,
  language: RecentRun["language"],
  wpm: number,
  accuracy: number,
  timestamp: number,
): RecentRun {
  return { id, language, wpm, accuracy, timestamp };
}

describe("singlePlayerFinishId", () => {
  it("names a finished single-player passage", () => {
    expect(singlePlayerFinishId(true, false, "ts-clamp", 10)).toBe("ts-clamp:10");
    expect(singlePlayerFinishId(true, false, "ts-clamp", 0)).toBe("ts-clamp:0");
  });

  it("ignores a room race and a passage that is still open", () => {
    expect(singlePlayerFinishId(true, true, "ts-clamp", 10)).toBeUndefined();
    expect(singlePlayerFinishId(false, false, "ts-clamp", 10)).toBeUndefined();
    expect(singlePlayerFinishId(true, false, "ts-clamp", null)).toBeUndefined();
    expect(singlePlayerFinishId(false, true, "ts-clamp", null)).toBeUndefined();
  });
});

describe("parseRecentRuns", () => {
  it("treats missing and unreadable storage as no runs", () => {
    expect(parseRecentRuns(null)).toEqual([]);
    expect(parseRecentRuns("")).toEqual([]);
    expect(parseRecentRuns("   ")).toEqual([]);
    for (const raw of ["nope", "{", "null", "{}", "42", '"typescript"', "[]"]) {
      expect(parseRecentRuns(raw)).toEqual([]);
    }
  });

  it("drops corrupt entries and keeps a valid finish", () => {
    const good = {
      id: "ts-clamp:10",
      language: "typescript",
      wpm: 48,
      accuracy: 96,
      timestamp: 1_700_000_000_000,
      extra: true,
    };
    const raw = JSON.stringify([
      null,
      "nope",
      { ...good, language: "cobol" },
      { ...good, wpm: -1 },
      { ...good, wpm: 12.5 },
      { ...good, accuracy: 101 },
      { ...good, accuracy: -1 },
      { ...good, timestamp: 1.5 },
      { ...good, timestamp: -1 },
      { ...good, id: "" },
      { ...good, id: "  padded" },
      good,
    ]);

    expect(parseRecentRuns(raw)).toEqual([
      {
        id: "ts-clamp:10",
        language: "typescript",
        wpm: 48,
        accuracy: 96,
        timestamp: 1_700_000_000_000,
      },
    ]);
    expect(parseRecentRuns(` \n${raw} `)).toEqual(parseRecentRuns(raw));
  });

  it("keeps the last ten valid finishes and drops a repeated id", () => {
    const runs = Array.from({ length: 12 }, (_, index) => storedRun(index));
    const withRepeat = [...runs, { ...storedRun(99), id: "finish-11" }, { note: true }];
    const parsed = parseRecentRuns(JSON.stringify(withRepeat));

    expect(parsed).toHaveLength(RECENT_RUNS_LIMIT);
    expect(parsed[0]?.id).toBe("finish-2");
    expect(parsed[RECENT_RUNS_LIMIT - 1]?.id).toBe("finish-11");
    expect(parsed.filter((run) => run.id === "finish-11")).toHaveLength(1);
    expect(parsed.some((run) => run.wpm === 99)).toBe(false);
    expect(serializeRecentRuns(parsed)).toBe(JSON.stringify(parsed));
  });
});

describe("appendRecentRun", () => {
  it("appends a finish and leaves the previous list unchanged", () => {
    const runs = [storedRun(0)];
    const next = appendRecentRun(runs, storedRun(1));

    expect(next).toEqual([storedRun(0), storedRun(1)]);
    expect(runs).toEqual([storedRun(0)]);
  });

  it("trims to the last ten finishes", () => {
    let runs: readonly RecentRun[] = [];
    for (let index = 0; index < RECENT_RUNS_LIMIT + 2; index += 1) {
      runs = appendRecentRun(runs, storedRun(index));
    }

    expect(runs).toHaveLength(RECENT_RUNS_LIMIT);
    expect(runs[0]?.id).toBe("finish-2");
    expect(runs[RECENT_RUNS_LIMIT - 1]?.id).toBe(`finish-${RECENT_RUNS_LIMIT + 1}`);
  });

  it("does not append the same finish twice", () => {
    const runs = [storedRun(1), storedRun(2)];
    const next = appendRecentRun(runs, storedRun(1));

    expect(next).toBe(runs);
  });
});

describe("recentRunFromFinish", () => {
  it("rounds words per minute and accuracy the way the result line does", () => {
    expect(
      recentRunFromFinish(
        { id: "ts-clamp:10", language: "typescript", wpm: 48.6, accuracy: 95.5 },
        1_700_000_000_000,
      ),
    ).toEqual({
      id: "ts-clamp:10",
      language: "typescript",
      wpm: 49,
      accuracy: 96,
      timestamp: 1_700_000_000_000,
    });
    expect(
      recentRunFromFinish({ id: "py:1", language: "python", wpm: 0, accuracy: 0 }, 0),
    ).toMatchObject({ wpm: 0, accuracy: 0, timestamp: 0 });
  });

  it("ignores a figure or a timestamp that cannot be stored", () => {
    const finish = { id: "go:1", language: "go" as const, wpm: 20, accuracy: 90 };
    expect(recentRunFromFinish({ ...finish, wpm: -1 }, 1)).toBeUndefined();
    expect(recentRunFromFinish({ ...finish, wpm: Number.POSITIVE_INFINITY }, 1)).toBeUndefined();
    expect(recentRunFromFinish({ ...finish, accuracy: 100.6 }, 1)).toBeUndefined();
    expect(recentRunFromFinish(finish, Number.NaN)).toBeUndefined();
    expect(recentRunFromFinish(finish, -5)).toBeUndefined();
    expect(recentRunFromFinish({ ...finish, id: "" }, 1)).toBeUndefined();
  });
});

describe("commitRecentRun", () => {
  it("writes one rounded finish into an empty store", () => {
    const store = memoryStore(null);
    const memory = new Map<string, readonly RecentRun[]>();
    const clock: RecentRunClock = { now: () => 1_700_000_000_000 };

    const runs = commitRecentRun(
      store,
      { id: "ts-clamp:10", language: "typescript", wpm: 48.6, accuracy: 95.5 },
      clock,
      memory,
    );

    expect(runs).toEqual([
      {
        id: "ts-clamp:10",
        language: "typescript",
        wpm: 49,
        accuracy: 96,
        timestamp: 1_700_000_000_000,
      },
    ]);
    expect(store.value()).toBe(serializeRecentRuns(runs ?? []));
    expect(formatRecentRun(runs?.[0] ?? missing())).toBe(
      `typescript · 49 wpm · 96% · ${formatRecentRunTimestamp(1_700_000_000_000)}`,
    );
  });

  it("repeats the same list for one finish and does not write again", () => {
    const store = memoryStore("");
    const memory = new Map<string, readonly RecentRun[]>();
    let now = 1_700_000_000_000;
    const clock: RecentRunClock = {
      now() {
        return now;
      },
    };
    const finish = { id: "rust:1", language: "rust" as const, wpm: 10, accuracy: 100 };
    const first = commitRecentRun(store, finish, clock, memory);
    now = 1_700_000_009_000;
    const second = commitRecentRun(store, finish, clock, memory);

    expect(second).toBe(first);
    expect(store.writes()).toBe(1);
    expect(store.value()).toContain("1700000000000");
  });

  it("keeps the last ten when the stored list is already full", () => {
    const initial = Array.from({ length: RECENT_RUNS_LIMIT }, (_, index) => storedRun(index));
    const store = memoryStore(JSON.stringify(initial));
    const memory = new Map<string, readonly RecentRun[]>();

    const runs = commitRecentRun(
      store,
      { id: "finish-new", language: "go", wpm: 12.4, accuracy: 88.2 },
      { now: () => 1_800_000_000_000 },
      memory,
    );

    expect(runs).toHaveLength(RECENT_RUNS_LIMIT);
    expect(runs?.[0]?.id).toBe("finish-1");
    expect(runs?.[RECENT_RUNS_LIMIT - 1]).toMatchObject({
      id: "finish-new",
      language: "go",
      wpm: 12,
      accuracy: 88,
      timestamp: 1_800_000_000_000,
    });
    expect(parseRecentRuns(store.value())).toEqual(runs);
  });

  it("replaces a corrupt store and still returns the list when the write throws", () => {
    const corrupt = memoryStore("{not json");
    const created = commitRecentRun(
      corrupt,
      { id: "py:1", language: "python", wpm: 36, accuracy: 100 },
      { now: () => 1_700_000_000_000 },
      new Map(),
    );

    expect(created).toMatchObject([{ language: "python", wpm: 36, accuracy: 100 }]);
    expect(parseRecentRuns(corrupt.value())).toEqual(created);

    let saved: string | null = null;
    let locked = true;
    const store: RecentRunStore = {
      getItem() {
        return saved;
      },
      setItem(_key, value) {
        if (locked) {
          throw new Error("full");
        }
        saved = value;
      },
    };
    const memory = new Map<string, readonly RecentRun[]>();
    const failed = commitRecentRun(
      store,
      { id: "js:1", language: "javascript", wpm: 22, accuracy: 80 },
      { now: () => 1_700_000_000_000 },
      memory,
    );

    expect(failed).toMatchObject([{ id: "js:1", wpm: 22 }]);
    expect(saved).toBeNull();
    expect(memory.has("js:1")).toBe(false);

    locked = false;
    const retried = commitRecentRun(
      store,
      { id: "js:1", language: "javascript", wpm: 22, accuracy: 80 },
      { now: () => 1_700_000_000_500 },
      memory,
    );
    expect(retried).toMatchObject([{ id: "js:1", timestamp: 1_700_000_000_500 }]);
    expect(saved).toContain("js:1");
    expect(memory.get("js:1")).toBe(retried);
  });

  it("does not write a finish that is already stored", () => {
    const store = memoryStore(JSON.stringify([storedRun(4)]));
    const memory = new Map<string, readonly RecentRun[]>();
    const runs = commitRecentRun(
      store,
      { id: "finish-4", language: "rust", wpm: 99, accuracy: 1 },
      { now: () => 1_900_000_000_000 },
      memory,
    );

    expect(runs).toEqual([storedRun(4)]);
    expect(store.writes()).toBe(0);
    expect(memory.get("finish-4")).toBe(runs);
  });

  it("reads nothing when storage throws", () => {
    const store: RecentRunStore = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("unused");
      },
    };

    expect(loadRecentRuns(store)).toEqual([]);
  });
});

describe("clearRecentRuns", () => {
  it("replaces the stored finishes with an empty list", () => {
    const store = memoryStore(JSON.stringify([storedRun(1), storedRun(2)]));
    const memory = new Map<string, readonly RecentRun[]>([
      ["finish-1", [storedRun(1)]],
      ["finish-2", [storedRun(1), storedRun(2)]],
    ]);

    expect(clearRecentRuns(store, memory)).toEqual([]);
    expect(store.writes()).toBe(1);
    expect(store.value()).toBe("[]");
    expect(loadRecentRuns(store)).toEqual([]);
    expect(memory.get("finish-1")).toEqual([]);
    expect(memory.get("finish-2")).toEqual([]);
    expect(memory.get("finish-1")).toBe(memory.get("finish-2"));
  });

  it("writes an empty list when nothing was stored", () => {
    const store = memoryStore(null);

    expect(clearRecentRuns(store, new Map())).toEqual([]);
    expect(store.value()).toBe("[]");
    expect(loadRecentRuns(store)).toEqual([]);
  });

  it("does not write any key except the recent-run list", () => {
    const otherKey = "code-racer.personal-bests.v1";
    const values = new Map<string, string>([
      [RECENT_RUNS_KEY, JSON.stringify([storedRun(1)])],
      [otherKey, '{"typescript":80}'],
    ]);
    const written: string[] = [];
    const store: RecentRunStore = {
      getItem(key) {
        return values.get(key) ?? null;
      },
      setItem(key, value) {
        written.push(key);
        values.set(key, value);
      },
    };

    clearRecentRuns(store, new Map());

    expect(written).toEqual([RECENT_RUNS_KEY]);
    expect(values.get(otherKey)).toBe('{"typescript":80}');
    expect(values.get(RECENT_RUNS_KEY)).toBe("[]");
  });

  it("does not append a finish that was cleared", () => {
    const store = memoryStore(null);
    const clock: RecentRunClock = { now: () => 1_700_000_000_000 };
    const memory = new Map<string, readonly RecentRun[]>();
    const finish = {
      id: "ts-clamp:10",
      language: "typescript" as const,
      wpm: 48,
      accuracy: 96,
    };

    expect(commitRecentRun(store, finish, clock, memory)).toHaveLength(1);
    expect(clearRecentRuns(store, memory)).toEqual([]);
    expect(commitRecentRun(store, finish, clock, memory)).toEqual([]);
    expect(loadRecentRuns(store)).toEqual([]);
    expect(store.writes()).toBe(2);
  });

  it("stores a later finish after a clear", () => {
    const store = memoryStore(JSON.stringify([storedRun(1)]));
    const memory = new Map<string, readonly RecentRun[]>([["finish-1", [storedRun(1)]]]);

    clearRecentRuns(store, memory);
    const later = commitRecentRun(
      store,
      { id: "ts-clamp:20", language: "typescript", wpm: 40, accuracy: 100 },
      { now: () => 1_700_000_000_500 },
      memory,
    );

    expect(later).toMatchObject([{ id: "ts-clamp:20", wpm: 40, accuracy: 100 }]);
    expect(loadRecentRuns(store)).toEqual(later);
    expect(memory.get("finish-1")).toEqual([]);
  });

  it("leaves remembered finishes in place when the write throws", () => {
    const kept = [storedRun(1)];
    const memory = new Map<string, readonly RecentRun[]>([["finish-1", kept]]);
    const store: RecentRunStore = {
      getItem() {
        return JSON.stringify(kept);
      },
      setItem() {
        throw new Error("full");
      },
    };

    expect(() => clearRecentRuns(store, memory)).toThrow(/full/);
    expect(memory.get("finish-1")).toBe(kept);
    expect(loadRecentRuns(store)).toEqual(kept);
  });
});

describe("summarizeRecentRuns", () => {
  it("returns nothing for an empty list", () => {
    expect(summarizeRecentRuns([])).toBeUndefined();
  });

  it("uses the only run as the average and the best", () => {
    const only = summaryRun("one", 48, 96);
    const zero = summaryRun("zero", 0, 0);

    expect(summarizeRecentRuns([only])).toEqual({
      averageWpm: 48,
      averageAccuracy: 96,
      bestWpm: 48,
    });
    expect(formatRecentRunSummary(summarizeRecentRuns([only]) ?? missingSummary())).toBe(
      "avg 48 wpm · avg 96% · best 48 wpm",
    );
    expect(summarizeRecentRuns([zero])).toEqual({
      averageWpm: 0,
      averageAccuracy: 0,
      bestWpm: 0,
    });
  });

  it("averages several runs and keeps the highest words per minute", () => {
    const runs = [
      summaryRun("slow", 10, 90),
      summaryRun("peak", 40, 100),
      summaryRun("mid", 13, 95),
      summaryRun("tie", 40, 80),
    ];

    expect(summarizeRecentRuns(runs)).toEqual({
      averageWpm: 26,
      averageAccuracy: 91,
      bestWpm: 40,
    });
    expect(runs.map((run) => run.wpm)).toEqual([10, 40, 13, 40]);
  });

  it("rounds a mean that is halfway, and a mean that is not, to the nearest integer", () => {
    expect(
      summarizeRecentRuns([summaryRun("a", 10, 90), summaryRun("b", 11, 91)]),
    ).toEqual({
      averageWpm: 11,
      averageAccuracy: 91,
      bestWpm: 11,
    });
    expect(
      summarizeRecentRuns([
        summaryRun("a", 10, 1),
        summaryRun("b", 10, 1),
        summaryRun("c", 11, 2),
      ]),
    ).toEqual({
      averageWpm: 10,
      averageAccuracy: 1,
      bestWpm: 11,
    });
    expect(
      summarizeRecentRuns([summaryRun("low", 0, 0), summaryRun("high", 1, 1)]),
    ).toEqual({
      averageWpm: 1,
      averageAccuracy: 1,
      bestWpm: 1,
    });
  });
});

describe("filterRecentRuns", () => {
  const typescript = scopedRun("ts", "typescript", 40, 80, 1);
  const python = scopedRun("py", "python", 80, 100, 2);
  const runs = [typescript, python];

  it("returns every finish for all", () => {
    expect(filterRecentRuns(runs, "all", "python")).toBe(runs);
    expect(filterRecentRuns([], "all", "rust")).toEqual([]);
  });

  it("keeps finishes in the chosen language, in order", () => {
    const older = scopedRun("old", "typescript", 20, 90, 1);
    const newer = scopedRun("new", "typescript", 40, 80, 3);
    const mixed = [older, python, newer];

    expect(filterRecentRuns(mixed, "language", "typescript")).toEqual([older, newer]);
    expect(filterRecentRuns(mixed, "language", "python")).toEqual([python]);
  });

  it("returns the same list when every finish already matches", () => {
    const only = [typescript];
    const empty: readonly RecentRun[] = [];

    expect(filterRecentRuns(only, "language", "typescript")).toBe(only);
    expect(filterRecentRuns(empty, "language", "go")).toBe(empty);
  });

  it("is empty when the language has no finish", () => {
    expect(filterRecentRuns(runs, "language", "rust")).toEqual([]);
  });
});

describe("formatRecentRunEmpty", () => {
  it("says none yet for an empty stored list", () => {
    expect(formatRecentRunEmpty()).toBe("none yet");
  });

  it("names the language when that filter matches nothing", () => {
    expect(formatRecentRunEmpty("python")).toBe("none in python");
  });
});

describe("recentRunWpmSparkline", () => {
  it("is empty when there are no finishes", () => {
    expect(recentRunWpmSparkline([])).toBe("");
    expect(formatRecentRunTrend([])).toBe("");
    expect(formatRecentRunTrendLabel([])).toBe("");
  });

  it("draws one cell per finish, oldest first, scaled to the peak", () => {
    const older = summaryRun("older", 10, 90);
    const newer = summaryRun("newer", 30, 100);
    const sparkline = recentRunWpmSparkline([older, newer]);

    expect(sparkline).toBe(sparklineFromWpm([10, 30]));
    expect(sparkline).toBe("▃█");
    expect(sparkline).toHaveLength(2);
    expect(formatRecentRunTrend([older, newer])).toBe(`trend · ${sparkline}`);
    expect(formatRecentRunTrendLabel([older, newer])).toBe("trend · 10 wpm · 30 wpm");
  });

  it("keeps a single finish as one highest bar when that finish is the peak", () => {
    const run = summaryRun("one", 48, 96);

    expect(recentRunWpmSparkline([run])).toBe("█");
    expect(formatRecentRunTrend([run])).toBe("trend · █");
    expect(formatRecentRunTrendLabel([run])).toBe("trend · 48 wpm");
  });

  it("draws the lowest bar for a finish at zero words per minute", () => {
    const slow = summaryRun("slow", 0, 80);
    const fast = summaryRun("fast", 40, 100);

    expect(recentRunWpmSparkline([slow, fast])).toBe("▁█");
    expect(recentRunWpmSparkline([slow])).toBe("▁");
  });
});

describe("formatRecentRun", () => {
  it("prints the language, words per minute, accuracy, and UTC time", () => {
    const timestamp = Date.UTC(2026, 11, 5, 2, 47);
    const run: RecentRun = {
      id: "py:1",
      language: "python",
      wpm: 36,
      accuracy: 100,
      timestamp,
    };

    expect(formatRecentRunTimestamp(timestamp)).toBe("12-05 02:47z");
    expect(formatRecentRun(run)).toBe("python · 36 wpm · 100% · 12-05 02:47z");
  });
});

describe("RecentRuns", () => {
  it("says none yet when there are no runs", () => {
    const html = render(createElement(RecentRuns, { runs: [] }));

    expect(html).toContain('aria-label="Recent runs"');
    expect(html).toContain("recent");
    expect(html).toContain("none yet");
    expect(html).not.toContain("recent-summary");
    expect(html).not.toContain("recent-trend");
    expect(html).not.toContain("wpm");
  });

  it("lists the newest finish first", () => {
    const older = storedRun(1);
    const newer = storedRun(2);
    const html = render(createElement(RecentRuns, { runs: [older, newer] }));
    const newerAt = html.indexOf(formatRecentRun(newer));
    const olderAt = html.indexOf(formatRecentRun(older));

    expect(newerAt).toBeGreaterThan(-1);
    expect(olderAt).toBeGreaterThan(newerAt);
    expect(html).not.toContain("none yet");
  });

  it("shows the summary above the rows", () => {
    const older = summaryRun("older", 10, 90);
    const newer = summaryRun("newer", 30, 100);
    const html = render(createElement(RecentRuns, { runs: [older, newer] }));
    const summaryAt = html.indexOf("avg 20 wpm · avg 95% · best 30 wpm");
    const listAt = html.indexOf("recent-list");

    expect(html).toContain('class="recent-summary"');
    expect(summaryAt).toBeGreaterThan(-1);
    expect(listAt).toBeGreaterThan(summaryAt);
    expect(html.indexOf(formatRecentRun(newer))).toBeGreaterThan(summaryAt);
  });

  it("shows the words-per-minute sparkline under the summary, oldest first", () => {
    const older = summaryRun("older", 10, 90);
    const newer = summaryRun("newer", 30, 100);
    const html = render(createElement(RecentRuns, { runs: [older, newer] }));
    const summaryAt = html.indexOf("avg 20 wpm · avg 95% · best 30 wpm");
    const trendAt = html.indexOf("recent-trend");
    const listAt = html.indexOf("recent-list");
    const sparkline = recentRunWpmSparkline([older, newer]);

    expect(html).toContain('class="recent-trend"');
    expect(html).toContain('class="recent-trend-spark"');
    expect(html).toContain(`aria-label="${formatRecentRunTrendLabel([older, newer])}"`);
    expect(html).toContain(sparkline);
    expect(html).toContain("trend · ");
    expect(sparkline).toBe("▃█");
    expect(trendAt).toBeGreaterThan(summaryAt);
    expect(listAt).toBeGreaterThan(trendAt);
  });

  it("hides clear when the list is empty", () => {
    const html = render(createElement(RecentRuns, { runs: [], clearPrompt: "confirm" }));

    expect(html).toContain("none yet");
    expect(html).not.toContain("clear");
    expect(html).not.toContain("recent-clear");
    expect(html).not.toContain(">yes</button>");
    expect(html).not.toContain(">no</button>");
  });

  it("hides copy when the list is empty", () => {
    const html = render(
      createElement(RecentRuns, {
        runs: [],
        onCopy() {
          return undefined;
        },
      }),
    );

    expect(html).toContain("none yet");
    expect(html).not.toContain(">copy</button>");
    expect(html).not.toContain("recent-copy");
    expect(html).not.toContain('aria-label="Copy recent runs"');
  });

  it("offers copy beside clear when a shown run is stored", () => {
    const html = render(
      createElement(RecentRuns, {
        runs: [summaryRun("one", 48, 96)],
        onCopy() {
          return undefined;
        },
        onAskClear() {
          return undefined;
        },
      }),
    );
    const copyAt = html.indexOf("recent-copy");
    const clearAt = html.indexOf("recent-clear");
    const summaryAt = html.indexOf("recent-summary");

    expect(html).toContain(">copy</button>");
    expect(html).toContain('aria-label="Copy recent runs"');
    expect(html).toContain(">clear</button>");
    expect(copyAt).toBeGreaterThan(-1);
    expect(clearAt).toBeGreaterThan(copyAt);
    expect(summaryAt).toBeGreaterThan(clearAt);
  });

  it("shows the copy status after a write", () => {
    const html = render(
      createElement(RecentRuns, {
        runs: [summaryRun("one", 48, 96)],
        copyStatus: "copied",
        onCopy() {
          return undefined;
        },
      }),
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('data-copy-status="copied"');
    expect(html).toContain("copied");
  });

  it("hides copy when the language filter matches nothing, and keeps clear", () => {
    const python = scopedRun("py", "python", 80, 100, 1_700_000_060_000);
    const html = render(
      createElement(RecentRuns, {
        runs: [python],
        language: "rust",
        scope: "language",
        onCopy() {
          return undefined;
        },
        onAskClear() {
          return undefined;
        },
      }),
    );

    expect(html).toContain("none in rust");
    expect(html).not.toContain(">copy</button>");
    expect(html).not.toContain("recent-copy");
    expect(html).toContain(">clear</button>");
  });

  it("offers clear beside the summary when a run is stored", () => {
    const html = render(
      createElement(RecentRuns, {
        runs: [summaryRun("one", 48, 96)],
        onAskClear() {
          return undefined;
        },
      }),
    );
    const clearAt = html.indexOf("recent-clear");
    const summaryAt = html.indexOf("recent-summary");

    expect(html).toContain(">clear</button>");
    expect(html).toContain('aria-label="Clear recent runs"');
    expect(html).not.toContain("clear recent?");
    expect(html).not.toContain(">yes</button>");
    expect(clearAt).toBeGreaterThan(-1);
    expect(summaryAt).toBeGreaterThan(clearAt);
  });

  it("asks before clearing and keeps the rows on screen", () => {
    const run = summaryRun("one", 48, 96);
    const html = render(
      createElement(RecentRuns, {
        runs: [run],
        clearPrompt: "confirm",
        onConfirmClear() {
          return undefined;
        },
        onCancelClear() {
          return undefined;
        },
      }),
    );

    expect(html).toContain("clear recent?");
    expect(html).toContain('aria-label="Clear recent runs?"');
    expect(html).toContain(">yes</button>");
    expect(html).toContain(">no</button>");
    expect(html).toContain('aria-label="Keep recent runs"');
    expect(html).not.toContain(">clear</button>");
    expect(html).toContain(formatRecentRun(run));
    expect(html).toContain("avg 48 wpm · avg 96% · best 48 wpm");
  });

  it("leaves an empty list unchanged when a language is selected", () => {
    const html = render(
      createElement(RecentRuns, { runs: [], language: "typescript", scope: "language" }),
    );

    expect(html).toContain("none yet");
    expect(html).not.toContain("none in");
    expect(html).not.toContain("Recent run filter");
    expect(html).not.toContain("recent-scope");
    expect(html).not.toContain("recent-summary");
    expect(html).not.toContain("recent-trend");
    expect(html).not.toContain(">all</button>");
  });

  it("defaults to every finish and summarizes them", () => {
    const older = scopedRun("old", "typescript", 20, 90, 1_700_000_000_000);
    const python = scopedRun("py", "python", 80, 100, 1_700_000_060_000);
    const newer = scopedRun("new", "typescript", 40, 80, 1_700_000_120_000);
    const html = render(
      createElement(RecentRuns, {
        runs: [older, python, newer],
        language: "typescript",
      }),
    );
    const newerAt = html.indexOf(formatRecentRun(newer));
    const pythonAt = html.indexOf(formatRecentRun(python));
    const olderAt = html.indexOf(formatRecentRun(older));

    expect(html).toContain('aria-label="Recent run filter"');
    expect(html).toContain('aria-checked="true">all</button>');
    expect(html).toContain('aria-checked="false">typescript</button>');
    expect(html).toContain("avg 47 wpm · avg 90% · best 80 wpm");
    expect(html).toContain(recentRunWpmSparkline([older, python, newer]));
    expect(html).toContain(`aria-label="${formatRecentRunTrendLabel([older, python, newer])}"`);
    expect(newerAt).toBeGreaterThan(-1);
    expect(pythonAt).toBeGreaterThan(newerAt);
    expect(olderAt).toBeGreaterThan(pythonAt);
  });

  it("summarizes only the current language", () => {
    const older = scopedRun("old", "typescript", 20, 90, 1_700_000_000_000);
    const python = scopedRun("py", "python", 80, 100, 1_700_000_060_000);
    const newer = scopedRun("new", "typescript", 40, 80, 1_700_000_120_000);
    const html = render(
      createElement(RecentRuns, {
        runs: [older, python, newer],
        language: "typescript",
        scope: "language",
      }),
    );
    const summaryAt = html.indexOf("avg 30 wpm · avg 85% · best 40 wpm");
    const newerAt = html.indexOf(formatRecentRun(newer));
    const olderAt = html.indexOf(formatRecentRun(older));

    expect(html).toContain('aria-checked="false">all</button>');
    expect(html).toContain('aria-checked="true">typescript</button>');
    expect(html).not.toContain("avg 47 wpm");
    expect(html).not.toContain(formatRecentRun(python));
    expect(html).toContain(recentRunWpmSparkline([older, newer]));
    expect(html).toContain(`aria-label="${formatRecentRunTrendLabel([older, newer])}"`);
    expect(html).not.toContain(recentRunWpmSparkline([older, python, newer]));
    expect(summaryAt).toBeGreaterThan(-1);
    expect(newerAt).toBeGreaterThan(summaryAt);
    expect(olderAt).toBeGreaterThan(newerAt);
  });

  it("says none in the language when that filter matches nothing", () => {
    const python = scopedRun("py", "python", 80, 100, 1_700_000_060_000);
    const html = render(
      createElement(RecentRuns, {
        runs: [python],
        language: "rust",
        scope: "language",
      }),
    );

    expect(html).toContain("none in rust");
    expect(html).not.toContain("none yet");
    expect(html).not.toContain("recent-summary");
    expect(html).not.toContain("recent-trend");
    expect(html).not.toContain(formatRecentRun(python));
    expect(html).toContain('aria-checked="true">rust</button>');
    expect(html).toContain(">clear</button>");
  });
});

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}

function missing(): RecentRun {
  throw new Error("expected a recent run");
}

function missingSummary(): never {
  throw new Error("expected a recent-run summary");
}
