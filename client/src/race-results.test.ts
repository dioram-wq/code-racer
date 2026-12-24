import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RaceResults, resultRows } from "./race-results.js";

const places = [
  {
    playerId: "bea",
    name: "Bea",
    finished: true,
    place: 1,
    timeMs: 12_100,
    wpm: 40.5,
    accuracy: 96.4,
  },
  {
    playerId: "ada",
    name: "Ada",
    finished: true,
    place: 2,
    timeMs: 61_500,
    wpm: 26.4,
    accuracy: 100,
  },
] as const;

describe("resultRows", () => {
  it("keeps server order and labels time and words per minute", () => {
    expect(resultRows(places, "ada")).toEqual([
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 1,
        timeMs: 12_100,
        wpm: 40.5,
        accuracy: 96.4,
        timeLabel: "12.1s",
        wpmLabel: "41",
        accuracyLabel: "96%",
        self: false,
      },
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 2,
        timeMs: 61_500,
        wpm: 26.4,
        accuracy: 100,
        timeLabel: "1:01.5",
        wpmLabel: "26",
        accuracyLabel: "100%",
        self: true,
      },
    ]);
  });

  it("marks nobody when this socket's id is absent or not in the list", () => {
    expect(resultRows(places, undefined).map((row) => row.self)).toEqual([false, false]);
    expect(resultRows(places, "cy").every((row) => !row.self)).toBe(true);
  });

  it("labels a finish at the start as zero", () => {
    const [row] = resultRows(
      [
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
      "ada",
    );

    expect(row?.finished).toBe(true);
    if (row?.finished) {
      expect(row.timeLabel).toBe("0.0s");
      expect(row.wpmLabel).toBe("0");
      expect(row.accuracyLabel).toBe("0%");
    }
    expect(row?.self).toBe(true);
  });

  it("returns no rows when nobody finished", () => {
    expect(resultRows([], "ada")).toEqual([]);
  });

  it("labels a player who did not finish without a place or a score", () => {
    expect(resultRows([{ playerId: "cy", name: "Cy", finished: false }], "cy")).toEqual([
      { playerId: "cy", name: "Cy", finished: false, self: true },
    ]);
  });
});

describe("RaceResults", () => {
  it("renders nothing before a race has finished", () => {
    expect(
      renderToStaticMarkup(createElement(RaceResults, { results: undefined, selfId: "ada" })),
    ).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(RaceResults, {
          results: undefined,
          selfId: "ada",
          onCopyStandings: () => undefined,
        }),
      ),
    ).toBe("");
  });

  it("offers copy standings only when a copy command is wired in", () => {
    const hidden = renderToStaticMarkup(
      createElement(RaceResults, { results: places, selfId: "ada" }),
    );
    expect(hidden).not.toContain("copy standings");

    const shown = renderToStaticMarkup(
      createElement(RaceResults, {
        results: places,
        selfId: "ada",
        onCopyStandings: () => undefined,
      }),
    );
    expect(shown).toContain("copy standings");
    expect(shown).not.toContain("data-copy-status");

    const copied = renderToStaticMarkup(
      createElement(RaceResults, {
        results: places,
        selfId: "ada",
        copyStatus: "copied",
        onCopyStandings: () => undefined,
      }),
    );
    expect(copied).toContain('data-copy-status="copied"');
    expect(copied).toContain(">copied<");

    const failed = renderToStaticMarkup(
      createElement(RaceResults, {
        results: [],
        selfId: "ada",
        copyStatus: "could not copy",
        onCopyStandings: () => undefined,
      }),
    );
    expect(failed).toContain("no finishes");
    expect(failed).toContain("copy standings");
    expect(failed).toContain('data-copy-status="could not copy"');
  });

  it("says when the race ended with nobody finished", () => {
    const html = renderToStaticMarkup(createElement(RaceResults, { results: [], selfId: "ada" }));

    expect(html).toContain('aria-label="Race results"');
    expect(html).toContain("no finishes");
    expect(html).not.toContain("<table");
  });

  it("renders place, name, time, and wpm, and marks the local player", () => {
    const html = renderToStaticMarkup(
      createElement(RaceResults, { results: places, selfId: "ada" }),
    );

    expect(html).toContain(">place<");
    expect(html).toContain(">player<");
    expect(html).toContain(">time<");
    expect(html).toContain(">wpm<");
    expect(html).toContain("Bea");
    expect(html).toContain("12.1s");
    expect(html).toContain(">41<");
    expect(html).toContain("Ada");
    expect(html).toContain("1:01.5");
    expect(html).toContain(">26<");
    expect(html.indexOf("Bea")).toBeLessThan(html.indexOf("Ada"));

    const local = html.slice(html.indexOf('data-self="true"'));
    expect(local.startsWith('data-self="true"')).toBe(true);
    expect(local).toContain(">&gt;</span>2");
    expect(local).toContain("Ada");
    expect(html.slice(0, html.indexOf('data-self="true"'))).toContain("> </span>1");
  });

  it("renders accuracy beside the place and shows a player who did not finish", () => {
    const html = renderToStaticMarkup(
      createElement(RaceResults, {
        results: [...places, { playerId: "cy", name: "Cy", finished: false }],
        selfId: "cy",
      }),
    );

    expect(html).toContain(">accuracy<");
    expect(html).toContain("96%");
    expect(html).toContain("100%");
    expect(html).toContain(">dnf<");
    expect(html).toContain("--");
    expect(html.indexOf("96%")).toBeLessThan(html.indexOf(">dnf<"));

    const local = html.slice(html.indexOf('data-self="true"'));
    expect(local.startsWith('data-self="true"')).toBe(true);
    expect(local).toContain('data-finished="false"');
    expect(local).toContain(">&gt;</span>dnf");
    expect(local).toContain("Cy");
  });
});
