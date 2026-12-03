import {
  backspace,
  createTypingState,
  typeText,
  type Language,
  type PickSnippetOptions,
  type Snippet,
} from "@code-racer/shared";
import { describe, expect, it } from "vitest";
import {
  applySinglePlayerPassageAction,
  restartPassage,
  SINGLE_PLAYER_SHORTCUT_HINT,
  singlePlayerPassageAction,
  type PassageKey,
} from "./race-controls.js";
import type { LanguageCatalog, LanguagePassage } from "./race-language.js";
import { openPassage } from "./race-passage.js";
import { advanceRaceTiming, createRaceTiming, liveRaceStats } from "./race-stats.js";

function snippet(id: string, language: Language, code = `const ${id} = 1;\n`): Snippet {
  return { id, language, title: id, code };
}

function catalogOf(snippets: readonly Snippet[]): LanguageCatalog {
  return {
    list(language) {
      if (language === undefined) {
        return snippets;
      }
      return snippets.filter((entry) => entry.language === language);
    },
    pick(options: PickSnippetOptions) {
      const excluded = new Set(options.excludeIds ?? []);
      const pool = snippets.filter(
        (entry) =>
          (options.language === undefined || entry.language === options.language) &&
          !excluded.has(entry.id),
      );
      if (pool.length === 0) {
        throw new RangeError("no snippets match the given language and exclusions");
      }
      const index = options.seed === undefined ? 0 : options.seed % pool.length;
      const chosen = pool[index];
      if (chosen === undefined) {
        throw new Error("expected a snippet");
      }
      return chosen;
    },
  };
}

function key(overrides: Partial<PassageKey> = {}): PassageKey {
  return {
    key: "Escape",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    inRoom: false,
    ...overrides,
  };
}

function startedPassage(): LanguagePassage {
  const current = snippet("ts-open", "typescript", "const value = 1;\n");
  const typed = typeText(createTypingState(current.code), "const");
  return {
    language: "typescript",
    session: {
      snippet: current,
      typing: typed,
      timing: advanceRaceTiming(createRaceTiming(), typed, { now: () => 1_500 }),
      now: 1_500,
    },
  };
}

describe("singlePlayerPassageAction", () => {
  it("restarts on escape, which is not a character in the snippet", () => {
    expect(singlePlayerPassageAction(key())).toBe("restart");
  });

  it("leaves tab and enter as typing keys, because snippets contain both", () => {
    expect(singlePlayerPassageAction(key({ key: "Tab" }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ key: "Enter" }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ key: " " }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ key: "a" }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ key: "Backspace" }))).toBeUndefined();
  });

  it("skips on ctrl+enter or cmd+enter without inserting a newline", () => {
    expect(singlePlayerPassageAction(key({ key: "Enter", ctrlKey: true }))).toBe("skip");
    expect(singlePlayerPassageAction(key({ key: "Enter", metaKey: true }))).toBe("skip");
    expect(
      singlePlayerPassageAction(key({ key: "Enter", ctrlKey: true, metaKey: true })),
    ).toBe("skip");
  });

  it("ignores escape and ctrl+enter when a modifier, a repeat, or a room gets in the way", () => {
    expect(singlePlayerPassageAction(key({ shiftKey: true }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ altKey: true }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ ctrlKey: true }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ metaKey: true }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ repeat: true }))).toBeUndefined();
    expect(singlePlayerPassageAction(key({ inRoom: true }))).toBeUndefined();
    expect(
      singlePlayerPassageAction(key({ key: "Enter", ctrlKey: true, shiftKey: true })),
    ).toBeUndefined();
    expect(
      singlePlayerPassageAction(key({ key: "Enter", ctrlKey: true, altKey: true })),
    ).toBeUndefined();
    expect(
      singlePlayerPassageAction(key({ key: "Enter", ctrlKey: true, repeat: true })),
    ).toBeUndefined();
    expect(
      singlePlayerPassageAction(key({ key: "Enter", ctrlKey: true, inRoom: true })),
    ).toBeUndefined();
    expect(singlePlayerPassageAction(key({ key: "Tab", ctrlKey: true }))).toBeUndefined();
  });
});

describe("restartPassage", () => {
  it("clears a partial passage and keeps the same snippet", () => {
    const race = startedPassage();

    const next = restartPassage(race.session);

    expect(next.snippet).toBe(race.session.snippet);
    expect(next.typing).toEqual(createTypingState(race.session.snippet.code));
    expect(next.typing.started).toBe(false);
    expect(next.typing.misses).toEqual([]);
    expect(next.timing).toEqual(createRaceTiming());
    expect(next.now).toBe(0);
    expect(liveRaceStats(next.timing, next.typing, next.now)).toMatchObject({
      elapsedMs: 0,
      running: false,
      finished: false,
      resultLabel: null,
    });
  });

  it("clears a finished passage, including mistakes that were backspaced", () => {
    const current = snippet("ts-done", "typescript", "ab");
    const corrected = typeText(backspace(typeText(createTypingState(current.code), "x")), "ab");
    const session = {
      snippet: current,
      typing: corrected,
      timing: { startedAt: 10, finishedAt: 4_000 },
      now: 4_000,
    };

    const next = restartPassage(session);

    expect(corrected.finished).toBe(true);
    expect(corrected.misses).toEqual([{ expected: "a", actual: "x" }]);
    expect(next.snippet).toBe(current);
    expect(next.typing.typed).toBe("");
    expect(next.typing.misses).toEqual([]);
    expect(next.typing.finished).toBe(false);
    expect(next.timing.startedAt).toBeNull();
    expect(next.now).toBe(0);
  });

  it("returns the same session when the passage has not started", () => {
    const session = openPassage(snippet("fresh", "typescript"));

    expect(restartPassage(session)).toBe(session);
  });

  it("restarts after a correct character was typed and then deleted", () => {
    const current = snippet("ts-back", "typescript", "ab");
    const deleted = backspace(typeText(createTypingState(current.code), "a"));
    const session = {
      snippet: current,
      typing: deleted,
      timing: { startedAt: 40, finishedAt: null },
      now: 80,
    };

    const next = restartPassage(session);

    expect(deleted.typed).toBe("");
    expect(deleted.started).toBe(true);
    expect(next.typing.started).toBe(false);
    expect(next.timing).toEqual(createRaceTiming());
    expect(next.now).toBe(0);
  });
});

describe("applySinglePlayerPassageAction", () => {
  it("restarts in place and keeps the language filter", () => {
    const race = startedPassage();

    const next = applySinglePlayerPassageAction(race, "restart");

    expect(next).not.toBe(race);
    expect(next.language).toBe("typescript");
    expect(next.session.snippet).toBe(race.session.snippet);
    expect(next.session.typing.typed).toBe("");
    expect(next.session.now).toBe(0);
  });

  it("returns the same race when escape would change nothing", () => {
    const race: LanguagePassage = {
      language: "go",
      session: openPassage(snippet("go-fresh", "go", "func fresh() int {\n\treturn 1\n}")),
    };

    expect(applySinglePlayerPassageAction(race, "restart")).toBe(race);
  });

  it("skips to another snippet in the chosen language and clears the clock", () => {
    const current = snippet("ts-a", "typescript", "const a = 1;\n");
    const source = catalogOf([
      current,
      snippet("ts-b", "typescript", "const b = 2;\n"),
      snippet("py-a", "python", "a = 1\n"),
    ]);
    const typed = typeText(createTypingState(current.code), "const");
    const race: LanguagePassage = {
      language: "typescript",
      session: {
        snippet: current,
        typing: typed,
        timing: advanceRaceTiming(createRaceTiming(), typed, { now: () => 1_500 }),
        now: 1_500,
      },
    };

    const next = applySinglePlayerPassageAction(race, "skip", { seed: 0, source });

    expect(next.language).toBe("typescript");
    expect(next.session.snippet.id).toBe("ts-b");
    expect(next.session.typing).toEqual(createTypingState("const b = 2;\n"));
    expect(next.session.typing.started).toBe(false);
    expect(next.session.timing).toEqual(createRaceTiming());
    expect(next.session.now).toBe(0);
  });
});

describe("SINGLE_PLAYER_SHORTCUT_HINT", () => {
  it("names escape and ctrl+enter in the terminal hint", () => {
    expect(SINGLE_PLAYER_SHORTCUT_HINT).toBe("esc restarts · ctrl+enter skips");
  });
});
