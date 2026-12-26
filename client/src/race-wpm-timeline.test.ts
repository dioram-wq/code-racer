import { createTypingState, typeText } from "@code-racer/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { restartPassage } from "./race-controls.js";
import { changeLanguagePassage, type LanguagePassage } from "./race-language.js";
import { openPassage } from "./race-passage.js";
import { advanceRaceTiming, createRaceTiming, liveRaceStats } from "./race-stats.js";
import {
  appendWpmSample,
  downsampleWpmSamples,
  EMPTY_WPM_TIMELINE_RUN,
  sparklineFromWpm,
  summarizeWpmTimeline,
  syncWpmTimelineSamples,
  WPM_SPARKLINE_BLOCKS,
  WPM_SPARKLINE_CELLS,
  WPM_TIMELINE_SAMPLE_MS,
  WpmTimeline,
  wpmTimelineRecording,
  wpmTimelineRunKey,
  wpmTimelineVisible,
  type WpmSample,
} from "./race-wpm-timeline.js";

function sample(elapsedMs: number, wpm: number): WpmSample {
  return { elapsedMs, wpm };
}

describe("wpmTimelineRunKey", () => {
  it("names an idle passage and a started clock", () => {
    expect(wpmTimelineRunKey("ts-clamp", null)).toBe("ts-clamp:idle");
    expect(wpmTimelineRunKey("ts-clamp", 1_000)).toBe("ts-clamp:1000");
  });
});

describe("wpmTimelineVisible", () => {
  it("shows the line only after a single-player finish", () => {
    expect(wpmTimelineVisible(true, false, false)).toBe(true);
    expect(wpmTimelineVisible(false, false, false)).toBe(false);
    expect(wpmTimelineVisible(true, true, false)).toBe(false);
    expect(wpmTimelineVisible(true, false, true)).toBe(false);
    expect(wpmTimelineVisible(false, true, true)).toBe(false);
  });
});

describe("wpmTimelineRecording", () => {
  it("records a started single-player clock and ignores a room race or countdown", () => {
    expect(wpmTimelineRecording(true, false, false)).toBe(true);
    expect(wpmTimelineRecording(false, false, false)).toBe(false);
    expect(wpmTimelineRecording(true, true, false)).toBe(false);
    expect(wpmTimelineRecording(true, false, true)).toBe(false);
  });
});

describe("appendWpmSample", () => {
  it("keeps the first usable reading, including a start at zero", () => {
    expect(appendWpmSample([], 0, 0)).toEqual([sample(0, 0)]);
    expect(appendWpmSample([], 400, 36.5)).toEqual([sample(400, 36.5)]);
  });

  it("skips a reading inside the sample gap and keeps a later one", () => {
    const started = appendWpmSample([], 0, 0);
    expect(appendWpmSample(started, WPM_TIMELINE_SAMPLE_MS - 1, 40)).toBe(started);
    expect(appendWpmSample(started, WPM_TIMELINE_SAMPLE_MS, 40)).toEqual([
      sample(0, 0),
      sample(WPM_TIMELINE_SAMPLE_MS, 40),
    ]);
  });

  it("records the finish even when it lands inside the sample gap", () => {
    const started = appendWpmSample([], 1_000, 42);
    expect(appendWpmSample(started, 1_100, 48, true)).toEqual([
      sample(1_000, 42),
      sample(1_100, 48),
    ]);
  });

  it("replaces a reading at the same elapsed time and ignores time that moves backward", () => {
    const started = appendWpmSample([], 500, 30);
    expect(appendWpmSample(started, 500, 30)).toBe(started);
    expect(appendWpmSample(started, 500, 33)).toEqual([sample(500, 33)]);
    expect(appendWpmSample(started, 400, 50)).toBe(started);
  });

  it("ignores a reading that is not a non-negative finite figure", () => {
    const started = appendWpmSample([], 200, 20);
    expect(appendWpmSample(started, Number.NaN, 20)).toBe(started);
    expect(appendWpmSample(started, 400, Number.POSITIVE_INFINITY)).toBe(started);
    expect(appendWpmSample(started, -1, 20)).toBe(started);
    expect(appendWpmSample(started, 400, -4)).toBe(started);
  });
});

describe("downsampleWpmSamples", () => {
  it("keeps one cell per sample when the run is short", () => {
    expect(downsampleWpmSamples([sample(0, 10), sample(250, 20), sample(500, 30)])).toEqual([
      10, 20, 30,
    ]);
  });

  it("takes the highest sample in each bucket when the run is longer than the sparkline", () => {
    const samples = Array.from({ length: 32 }, (_, index) => sample(index * 250, index));
    expect(downsampleWpmSamples(samples)).toEqual([
      1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31,
    ]);
    expect(downsampleWpmSamples(samples)).toHaveLength(WPM_SPARKLINE_CELLS);

    const peaked = samples.map((entry, index) =>
      index === 0 ? sample(entry.elapsedMs, 90) : entry,
    );
    expect(downsampleWpmSamples(peaked)[0]).toBe(90);
  });

  it("returns nothing for an empty run or a width that is not positive", () => {
    expect(downsampleWpmSamples([])).toEqual([]);
    expect(downsampleWpmSamples([sample(0, 10)], 0)).toEqual([]);
    expect(downsampleWpmSamples([sample(0, 10)], Number.NaN)).toEqual([]);
  });
});

describe("sparklineFromWpm", () => {
  it("scales each bar from zero to the peak of the run", () => {
    expect(sparklineFromWpm([0, 24, 48])).toBe(
      `${WPM_SPARKLINE_BLOCKS[0]}${WPM_SPARKLINE_BLOCKS[4]}${WPM_SPARKLINE_BLOCKS[7]}`,
    );
    expect(sparklineFromWpm([48, 48, 48])).toBe("███");
    expect(sparklineFromWpm([0, 0])).toBe("▁▁");
  });

  it("returns an empty string when there are no values", () => {
    expect(sparklineFromWpm([])).toBe("");
  });

  it("treats a bad figure as zero", () => {
    expect(sparklineFromWpm([Number.NaN, 10])).toBe(
      `${WPM_SPARKLINE_BLOCKS[0]}${WPM_SPARKLINE_BLOCKS[7]}`,
    );
  });

  it("scales against a supplied peak so a lower final bar is not full height", () => {
    expect(sparklineFromWpm([10, 50], 100)).toBe(
      `${WPM_SPARKLINE_BLOCKS[1]}${WPM_SPARKLINE_BLOCKS[4]}`,
    );
  });
});

describe("summarizeWpmTimeline", () => {
  it("returns nothing when the run recorded no samples", () => {
    expect(summarizeWpmTimeline([])).toBeNull();
  });

  it("reports the sparkline, the peak, and the final words per minute", () => {
    const timeline = summarizeWpmTimeline([
      sample(0, 12.4),
      sample(250, 60.6),
      sample(500, 48.4),
    ]);

    expect(timeline).toMatchObject({
      peak: 60.6,
      final: 48.4,
      peakLabel: "61",
      finalLabel: "48",
    });
    expect(timeline?.sparkline).toHaveLength(3);
    expect(timeline?.label).toBe(`pace · ${timeline?.sparkline} · peak 61 · final 48`);
  });

  it("downsamples a long run to the sparkline width", () => {
    const samples = Array.from({ length: 40 }, (_, index) => sample(index * 250, 20 + index));
    const timeline = summarizeWpmTimeline(samples);

    expect(timeline?.sparkline).toHaveLength(WPM_SPARKLINE_CELLS);
    expect(timeline?.peakLabel).toBe("59");
    expect(timeline?.finalLabel).toBe("59");
    expect(timeline?.sparkline.endsWith(WPM_SPARKLINE_BLOCKS[7])).toBe(true);
  });

  it("keeps a mid-run peak on the sparkline when the finish is slower", () => {
    const samples = Array.from({ length: 32 }, (_, index) =>
      sample(index * 250, index === 0 ? 80 : 40),
    );
    const timeline = summarizeWpmTimeline(samples);

    expect(timeline?.peakLabel).toBe("80");
    expect(timeline?.finalLabel).toBe("40");
    expect(timeline?.sparkline.startsWith(WPM_SPARKLINE_BLOCKS[7])).toBe(true);
    expect(timeline?.sparkline.endsWith(WPM_SPARKLINE_BLOCKS[7])).toBe(false);
  });
});

describe("syncWpmTimelineSamples", () => {
  it("records while a single-player clock is running and keeps the finish", () => {
    const key = wpmTimelineRunKey("js-go", 1_000);
    let run = syncWpmTimelineSamples(EMPTY_WPM_TIMELINE_RUN, {
      key,
      recording: true,
      elapsedMs: 0,
      wpm: 0,
      finished: false,
    });
    run = syncWpmTimelineSamples(run, {
      key,
      recording: true,
      elapsedMs: 250,
      wpm: 40,
      finished: false,
    });
    run = syncWpmTimelineSamples(run, {
      key,
      recording: true,
      elapsedMs: 400,
      wpm: 48,
      finished: true,
    });

    expect(run.samples).toEqual([sample(0, 0), sample(250, 40), sample(400, 48)]);
  });

  it("clears the samples on restart, a new snippet, and a language change", () => {
    const started = typeText(createTypingState("go"), "g");
    const timing = advanceRaceTiming(createRaceTiming(), started, { now: () => 1_000 });
    const session = {
      snippet: {
        id: "js-go",
        language: "javascript" as const,
        title: "Go",
        code: "go",
      },
      typing: started,
      timing,
      now: 1_400,
    };
    const stats = liveRaceStats(session.timing, session.typing, session.now);
    const run = syncWpmTimelineSamples(EMPTY_WPM_TIMELINE_RUN, {
      key: wpmTimelineRunKey(session.snippet.id, session.timing.startedAt),
      recording: true,
      elapsedMs: stats.elapsedMs,
      wpm: stats.wpm,
      finished: stats.finished,
    });
    expect(run.samples.length).toBeGreaterThan(0);

    const restarted = restartPassage(session);
    expect(
      syncWpmTimelineSamples(run, {
        key: wpmTimelineRunKey(restarted.snippet.id, restarted.timing.startedAt),
        recording: false,
        elapsedMs: 0,
        wpm: 0,
        finished: false,
      }).samples,
    ).toEqual([]);

    const race: LanguagePassage = { language: "javascript", session };
    const nextLanguage = changeLanguagePassage(race, "python", {
      seed: 1,
      source: {
        list() {
          return [{ id: "py-hi" }];
        },
        pick() {
          return {
            id: "py-hi",
            language: "python",
            title: "Hi",
            code: "print(1)",
          };
        },
      },
    });
    expect(
      syncWpmTimelineSamples(run, {
        key: wpmTimelineRunKey(
          nextLanguage.session.snippet.id,
          nextLanguage.session.timing.startedAt,
        ),
        recording: false,
        elapsedMs: 0,
        wpm: 0,
        finished: false,
      }).samples,
    ).toEqual([]);

    const fresh = openPassage({
      id: "ts-clamp",
      language: "typescript",
      title: "Clamp",
      code: "clamp",
    });
    expect(
      syncWpmTimelineSamples(run, {
        key: wpmTimelineRunKey(fresh.snippet.id, fresh.timing.startedAt),
        recording: false,
        elapsedMs: 0,
        wpm: 0,
        finished: false,
      }).samples,
    ).toEqual([]);
  });

  it("does not record a room race or a countdown, and hides an idle run", () => {
    const held = syncWpmTimelineSamples(EMPTY_WPM_TIMELINE_RUN, {
      key: wpmTimelineRunKey("ts-clamp", null),
      recording: wpmTimelineRecording(false, false, true),
      elapsedMs: 0,
      wpm: 0,
      finished: false,
    });
    expect(held.samples).toEqual([]);

    const room = syncWpmTimelineSamples(EMPTY_WPM_TIMELINE_RUN, {
      key: wpmTimelineRunKey("ts-clamp", 2_000),
      recording: wpmTimelineRecording(true, true, false),
      elapsedMs: 800,
      wpm: 50,
      finished: true,
    });
    expect(room.samples).toEqual([]);
  });
});

describe("WpmTimeline", () => {
  const samples = [sample(0, 12), sample(250, 60), sample(500, 48)];

  it("renders nothing while typing, during a countdown, in a room race, or with no samples", () => {
    expect(
      render(createElement(WpmTimeline, { samples, visible: wpmTimelineVisible(false, false, false) })),
    ).toBe("");
    expect(
      render(createElement(WpmTimeline, { samples, visible: wpmTimelineVisible(true, true, false) })),
    ).toBe("");
    expect(
      render(createElement(WpmTimeline, { samples, visible: wpmTimelineVisible(true, false, true) })),
    ).toBe("");
    expect(render(createElement(WpmTimeline, { samples: [], visible: true }))).toBe("");
  });

  it("renders the sparkline, the peak, and the final words per minute after a finish", () => {
    const timeline = summarizeWpmTimeline(samples);
    const html = render(createElement(WpmTimeline, { samples, visible: true }));

    expect(html).toContain('class="wpm-timeline"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('class="wpm-timeline-spark"');
    expect(html).toContain(timeline?.sparkline ?? "");
    expect(html).toContain("peak 60");
    expect(html).toContain("final 48");
    expect(html).toContain("pace · ");
  });
});

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}
