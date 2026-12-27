import { describe, expect, it } from "vitest";
import {
  CHARACTERS_PER_WORD,
  TOP_MISSED_CHARACTERS,
  backspace,
  calculateAccuracy,
  calculateTypingStats,
  calculateWpm,
  createTypingState,
  getSnippet,
  topMissedCharacters,
  topMissedSubstitutions,
  typeCharacter,
  typeText,
} from "./index.js";

describe("createTypingState", () => {
  it("starts at the first character with nothing typed", () => {
    const state = createTypingState("let n = 1;");
    expect(state).toEqual({
      target: "let n = 1;",
      typed: "",
      cursor: 0,
      characters: [],
      errorCount: 0,
      correctCharacters: 0,
      typedCharacters: 0,
      misses: [],
      started: false,
      finished: false,
    });
  });

  it("rejects an empty target", () => {
    expect(() => createTypingState("")).toThrow(RangeError);
  });
});

describe("typeCharacter", () => {
  it("records each correct character and leaves the previous state unchanged", () => {
    const target = "let n = 1;";
    let state = createTypingState(target);

    for (let index = 0; index < target.length; index += 1) {
      const character = target[index];
      if (character === undefined) {
        throw new Error("expected a target character");
      }
      const before = state;
      state = typeCharacter(state, character);

      expect(state).not.toBe(before);
      expect(before.cursor).toBe(index);
      expect(before.typed).toBe(target.slice(0, index));
      expect(state.cursor).toBe(index + 1);
      expect(state.typed).toBe(target.slice(0, index + 1));
      expect(state.started).toBe(true);
      expect(state.errorCount).toBe(0);
      expect(state.correctCharacters).toBe(index + 1);
      expect(state.typedCharacters).toBe(index + 1);
      expect(state.characters[index]).toEqual({
        expected: character,
        actual: character,
        correctness: "correct",
      });
      expect(state.finished).toBe(index === target.length - 1);
    }
  });

  it("marks a mistake without treating later matches as wrong", () => {
    const state = typeText(createTypingState("abcd"), "abXd");

    expect(state.characters.map((character) => character.correctness)).toEqual([
      "correct",
      "correct",
      "incorrect",
      "correct",
    ]);
    expect(state.characters[2]).toEqual({
      expected: "c",
      actual: "X",
      correctness: "incorrect",
    });
    expect(state.cursor).toBe(4);
    expect(state.errorCount).toBe(1);
    expect(state.correctCharacters).toBe(3);
    expect(state.typedCharacters).toBe(4);
    expect(state.started).toBe(true);
    expect(state.finished).toBe(false);
  });

  it("ignores extra characters once the buffer is as long as the target", () => {
    const wrong = typeText(createTypingState("ab"), "axyz");
    expect(wrong.typed).toBe("ax");
    expect(wrong.finished).toBe(false);
    expect(wrong.errorCount).toBe(1);
    expect(typeCharacter(wrong, "q")).toBe(wrong);

    const done = typeText(createTypingState("ab"), "abcd");
    expect(done.typed).toBe("ab");
    expect(done.finished).toBe(true);
    expect(typeText(done, "cd")).toBe(done);
  });

  it("rejects a key that is not one character", () => {
    const state = createTypingState("ab");
    expect(() => typeCharacter(state, "")).toThrow(RangeError);
    expect(() => typeCharacter(state, "ab")).toThrow(RangeError);
    expect(() => typeText(state, undefined as unknown as string)).toThrow(RangeError);
    expect(state.typed).toBe("");
    expect(typeText(state, "")).toBe(state);
  });
});

describe("backspace", () => {
  it("removes an error, including characters typed after it", () => {
    let state = typeText(createTypingState("cat"), "cot");
    expect(state.characters.map((character) => character.correctness)).toEqual([
      "correct",
      "incorrect",
      "correct",
    ]);
    expect(state.errorCount).toBe(1);

    state = backspace(state);
    expect(state.typed).toBe("co");
    expect(state.cursor).toBe(2);
    expect(state.errorCount).toBe(1);
    expect(state.correctCharacters).toBe(1);

    state = backspace(state);
    expect(state.typed).toBe("c");
    expect(state.errorCount).toBe(0);
    expect(state.correctCharacters).toBe(1);
    expect(state.characters).toEqual([
      { expected: "c", actual: "c", correctness: "correct" },
    ]);

    state = typeText(state, "at");
    expect(state.finished).toBe(true);
    expect(state.typed).toBe("cat");
    expect(state.errorCount).toBe(0);
  });

  it("does nothing at the start, before the race has started", () => {
    const state = createTypingState("ab");
    expect(backspace(state)).toBe(state);
    expect(state.cursor).toBe(0);
    expect(state.started).toBe(false);
    expect(state.errorCount).toBe(0);
  });

  it("stays at the start after the buffer is cleared and does not restart", () => {
    let state = typeCharacter(createTypingState("ab"), "z");
    expect(state.started).toBe(true);
    expect(state.errorCount).toBe(1);

    state = backspace(state);
    expect(state.typed).toBe("");
    expect(state.cursor).toBe(0);
    expect(state.characters).toEqual([]);
    expect(state.errorCount).toBe(0);
    expect(state.correctCharacters).toBe(0);
    expect(state.started).toBe(true);
    expect(state.finished).toBe(false);
    expect(backspace(state)).toBe(state);
  });
});

describe("finish detection", () => {
  it("finishes only when the full target has been typed correctly", () => {
    let state = typeText(createTypingState("go"), "g");
    expect(state.finished).toBe(false);

    state = typeCharacter(state, "x");
    expect(state.finished).toBe(false);
    expect(state.typed).toBe("gx");
    expect(typeCharacter(state, "o")).toBe(state);

    state = backspace(state);
    state = typeCharacter(state, "o");
    expect(state.finished).toBe(true);
    expect(state.cursor).toBe(2);
    expect(state.errorCount).toBe(0);
    expect(state.correctCharacters).toBe(2);
  });

  it("ignores keystrokes after the race is finished", () => {
    const state = typeText(createTypingState("go"), "go");
    expect(state.finished).toBe(true);
    expect(typeCharacter(state, "!")).toBe(state);
    expect(backspace(state)).toBe(state);
    expect(typeText(state, "fmt")).toBe(state);
  });
});

describe("newlines and indentation", () => {
  it("compares newlines and indent characters exactly", () => {
    const target = "{\n  return;\n}";
    const typed = typeText(createTypingState(target), target);
    expect(typed.finished).toBe(true);
    expect(typed.typed).toBe(target);

    const newline = target.indexOf("\n");
    expect(typed.characters[newline]).toEqual({
      expected: "\n",
      actual: "\n",
      correctness: "correct",
    });
    expect(typed.characters[newline + 1]).toEqual({
      expected: " ",
      actual: " ",
      correctness: "correct",
    });

    const tabbed = typeCharacter(
      typeText(createTypingState(target), target.slice(0, newline + 1)),
      "\t",
    );
    expect(tabbed.characters[newline + 1]).toEqual({
      expected: " ",
      actual: "\t",
      correctness: "incorrect",
    });
    expect(tabbed.errorCount).toBe(1);
    expect(tabbed.finished).toBe(false);
  });

  it("types catalog snippets that indent with spaces or tabs", () => {
    for (const id of ["py-average", "go-contains"] as const) {
      const snippet = getSnippet(id);
      if (snippet === undefined) {
        throw new Error(`expected snippet ${id}`);
      }
      expect(snippet.code).toContain("\n");

      const state = typeText(createTypingState(snippet.code), snippet.code);
      expect(state.finished).toBe(true);
      expect(state.errorCount).toBe(0);
      expect(state.cursor).toBe(snippet.code.length);
      expect(state.correctCharacters).toBe(snippet.code.length);

      const newline = snippet.code.indexOf("\n");
      expect(state.characters[newline]).toEqual({
        expected: "\n",
        actual: "\n",
        correctness: "correct",
      });
    }

    const go = getSnippet("go-contains");
    if (go === undefined) {
      throw new Error("expected go-contains");
    }
    const tabAt = go.code.indexOf("\t");
    expect(tabAt).toBeGreaterThan(0);
    const spaceForTab = typeText(createTypingState(go.code), `${go.code.slice(0, tabAt)} `);
    expect(spaceForTab.characters[tabAt]).toEqual({
      expected: "\t",
      actual: " ",
      correctness: "incorrect",
    });
    expect(spaceForTab.finished).toBe(false);

    const python = getSnippet("py-average");
    if (python === undefined) {
      throw new Error("expected py-average");
    }
    const indentAt = python.code.indexOf("\n") + 1;
    expect(python.code[indentAt]).toBe(" ");
    const tabForSpaces = typeText(
      createTypingState(python.code),
      `${python.code.slice(0, indentAt)}\t`,
    );
    expect(tabForSpaces.characters[indentAt]).toEqual({
      expected: " ",
      actual: "\t",
      correctness: "incorrect",
    });
  });
});

describe("stats calculators", () => {
  it("scores the buffer after backspace, so a corrected mistake no longer counts", () => {
    let state = typeText(createTypingState("return"), "returm");
    expect(state.correctCharacters).toBe(5);
    expect(state.typedCharacters).toBe(6);
    expect(state.finished).toBe(false);
    expect(calculateAccuracy(state.correctCharacters, state.typedCharacters)).toBe((5 / 6) * 100);
    expect(calculateWpm(state.correctCharacters, 60_000)).toBe(5 / CHARACTERS_PER_WORD);
    expect(calculateWpm(state.typedCharacters, 60_000)).toBeGreaterThan(
      calculateWpm(state.correctCharacters, 60_000),
    );

    state = typeCharacter(backspace(state), "n");
    expect(state.finished).toBe(true);
    expect(state.correctCharacters).toBe(6);
    expect(state.typedCharacters).toBe(6);
    expect(calculateTypingStats(state.correctCharacters, state.typedCharacters, 30_000)).toEqual({
      wpm: 6 / CHARACTERS_PER_WORD / (30_000 / 60_000),
      accuracy: 100,
    });
  });

  it("reports wpm from a finished catalog snippet", () => {
    const snippet = getSnippet("ts-clamp");
    if (snippet === undefined) {
      throw new Error("expected ts-clamp");
    }
    const state = typeText(createTypingState(snippet.code), snippet.code);
    expect(state.finished).toBe(true);
    expect(calculateTypingStats(state.correctCharacters, state.typedCharacters, 60_000)).toEqual({
      wpm: snippet.code.length / CHARACTERS_PER_WORD,
      accuracy: 100,
    });
  });
});

describe("topMissedCharacters", () => {
  it("returns nothing when nothing was mistyped", () => {
    expect(topMissedCharacters([])).toEqual([]);

    const clean = typeText(createTypingState("a b\n\tc"), "a b\n\tc");
    expect(clean.finished).toBe(true);
    expect(clean.misses).toEqual([]);
    expect(topMissedCharacters(clean.misses)).toEqual([]);
  });

  it("counts each expected character, most misses first", () => {
    const misses = [
      { expected: ";" },
      { expected: " " },
      { expected: ";" },
      { expected: "a" },
      { expected: ";" },
      { expected: " " },
    ];

    expect(topMissedCharacters(misses)).toEqual([
      { expected: ";", count: 3 },
      { expected: " ", count: 2 },
      { expected: "a", count: 1 },
    ]);
    expect(misses).toEqual([
      { expected: ";" },
      { expected: " " },
      { expected: ";" },
      { expected: "a" },
      { expected: ";" },
      { expected: " " },
    ]);
  });

  it("keeps the first miss ahead when the counts tie, including at the cutoff", () => {
    expect(
      topMissedCharacters([
        { expected: "b" },
        { expected: "a" },
        { expected: "a" },
        { expected: "b" },
      ]),
    ).toEqual([
      { expected: "b", count: 2 },
      { expected: "a", count: 2 },
    ]);

    const misses = [
      { expected: "z" },
      { expected: "z" },
      { expected: "a" },
      { expected: "b" },
      { expected: "c" },
      { expected: "d" },
      { expected: "e" },
    ];
    expect(topMissedCharacters(misses)).toEqual([
      { expected: "z", count: 2 },
      { expected: "a", count: 1 },
      { expected: "b", count: 1 },
      { expected: "c", count: 1 },
      { expected: "d", count: 1 },
    ]);
    expect(topMissedCharacters(misses, 3)).toEqual([
      { expected: "z", count: 2 },
      { expected: "a", count: 1 },
      { expected: "b", count: 1 },
    ]);
  });

  it("treats space, newline, and tab as different expected characters", () => {
    expect(
      topMissedCharacters([
        { expected: " " },
        { expected: "\n" },
        { expected: "\t" },
        { expected: " " },
      ]),
    ).toEqual([
      { expected: " ", count: 2 },
      { expected: "\n", count: 1 },
      { expected: "\t", count: 1 },
    ]);
  });

  it("defaults to five rows and rejects a limit that is not a positive integer", () => {
    const misses = ["a", "b", "c", "d", "e", "f"].map((expected) => ({ expected }));

    expect(topMissedCharacters(misses)).toHaveLength(TOP_MISSED_CHARACTERS);
    expect(topMissedCharacters(misses).map((row) => row.expected)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
    expect(topMissedCharacters(misses, 1)).toEqual([{ expected: "a", count: 1 }]);
    expect(topMissedCharacters(misses, undefined)).toHaveLength(TOP_MISSED_CHARACTERS);
    expect(() => topMissedCharacters(misses, 0)).toThrow(RangeError);
    expect(() => topMissedCharacters(misses, -1)).toThrow(RangeError);
    expect(() => topMissedCharacters(misses, 1.5)).toThrow(RangeError);
    expect(() => topMissedCharacters([], Number.NaN)).toThrow(RangeError);
    expect(() => topMissedCharacters([], Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("topMissedSubstitutions", () => {
  it("returns nothing when nothing was mistyped", () => {
    expect(topMissedSubstitutions([])).toEqual([]);

    const clean = typeText(createTypingState("a b\n\tc"), "a b\n\tc");
    expect(clean.finished).toBe(true);
    expect(clean.misses).toEqual([]);
    expect(topMissedSubstitutions(clean.misses)).toEqual([]);
  });

  it("counts each expected and typed pair, most misses first", () => {
    const misses = [
      { expected: ";", actual: ":" },
      { expected: " ", actual: "\t" },
      { expected: ";", actual: ":" },
      { expected: "a", actual: "s" },
      { expected: ";", actual: "'" },
      { expected: " ", actual: "\t" },
    ];

    expect(topMissedSubstitutions(misses)).toEqual([
      { expected: ";", actual: ":", count: 2 },
      { expected: " ", actual: "\t", count: 2 },
      { expected: "a", actual: "s", count: 1 },
      { expected: ";", actual: "'", count: 1 },
    ]);
    expect(misses).toEqual([
      { expected: ";", actual: ":" },
      { expected: " ", actual: "\t" },
      { expected: ";", actual: ":" },
      { expected: "a", actual: "s" },
      { expected: ";", actual: "'" },
      { expected: " ", actual: "\t" },
    ]);
  });

  it("keeps the same expected character as separate rows when the typed character differs", () => {
    expect(
      topMissedSubstitutions([
        { expected: "o", actual: "x" },
        { expected: "o", actual: "p" },
        { expected: "o", actual: "x" },
      ]),
    ).toEqual([
      { expected: "o", actual: "x", count: 2 },
      { expected: "o", actual: "p", count: 1 },
    ]);
  });

  it("keeps the first miss ahead when the counts tie, including at the cutoff", () => {
    expect(
      topMissedSubstitutions([
        { expected: "b", actual: "n" },
        { expected: "a", actual: "s" },
        { expected: "a", actual: "s" },
        { expected: "b", actual: "n" },
      ]),
    ).toEqual([
      { expected: "b", actual: "n", count: 2 },
      { expected: "a", actual: "s", count: 2 },
    ]);

    const misses = [
      { expected: "z", actual: "x" },
      { expected: "z", actual: "x" },
      { expected: "a", actual: "s" },
      { expected: "b", actual: "n" },
      { expected: "c", actual: "v" },
      { expected: "d", actual: "f" },
      { expected: "e", actual: "r" },
    ];
    expect(topMissedSubstitutions(misses)).toEqual([
      { expected: "z", actual: "x", count: 2 },
      { expected: "a", actual: "s", count: 1 },
      { expected: "b", actual: "n", count: 1 },
      { expected: "c", actual: "v", count: 1 },
      { expected: "d", actual: "f", count: 1 },
    ]);
    expect(topMissedSubstitutions(misses, 3)).toEqual([
      { expected: "z", actual: "x", count: 2 },
      { expected: "a", actual: "s", count: 1 },
      { expected: "b", actual: "n", count: 1 },
    ]);
  });

  it("treats space, newline, and tab as different characters on either side", () => {
    expect(
      topMissedSubstitutions([
        { expected: " ", actual: "\t" },
        { expected: "\n", actual: " " },
        { expected: "\t", actual: " " },
        { expected: " ", actual: "\t" },
        { expected: " ", actual: "x" },
      ]),
    ).toEqual([
      { expected: " ", actual: "\t", count: 2 },
      { expected: "\n", actual: " ", count: 1 },
      { expected: "\t", actual: " ", count: 1 },
      { expected: " ", actual: "x", count: 1 },
    ]);
  });

  it("defaults to five rows and rejects a limit that is not a positive integer", () => {
    const misses = ["a", "b", "c", "d", "e", "f"].map((expected) => ({
      expected,
      actual: "x",
    }));

    expect(topMissedSubstitutions(misses)).toHaveLength(TOP_MISSED_CHARACTERS);
    expect(topMissedSubstitutions(misses).map((row) => row.expected)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
    expect(topMissedSubstitutions(misses, 1)).toEqual([{ expected: "a", actual: "x", count: 1 }]);
    expect(topMissedSubstitutions(misses, undefined)).toHaveLength(TOP_MISSED_CHARACTERS);
    expect(() => topMissedSubstitutions(misses, 0)).toThrow(RangeError);
    expect(() => topMissedSubstitutions(misses, -1)).toThrow(RangeError);
    expect(() => topMissedSubstitutions(misses, 1.5)).toThrow(RangeError);
    expect(() => topMissedSubstitutions([], Number.NaN)).toThrow(RangeError);
    expect(() => topMissedSubstitutions([], Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("miss log", () => {
  it("counts a mistake that is still in the buffer, and not a later match", () => {
    const state = typeText(createTypingState("abcd"), "abXd");

    expect(state.finished).toBe(false);
    expect(state.misses).toEqual([{ expected: "c", actual: "X" }]);
    expect(topMissedCharacters(state.misses)).toEqual([{ expected: "c", count: 1 }]);
  });

  it("counts the same expected character at two indexes as one row", () => {
    const state = typeText(createTypingState("hello"), "heXXo");

    expect(state.misses).toEqual([
      { expected: "l", actual: "X" },
      { expected: "l", actual: "X" },
    ]);
    expect(topMissedCharacters(state.misses)).toEqual([{ expected: "l", count: 2 }]);
  });

  it("keeps a backspaced mistake, and counts a second attempt", () => {
    let state = typeText(createTypingState("cat"), "cX");
    expect(state.misses).toEqual([{ expected: "a", actual: "X" }]);
    const logged = state.misses;

    state = backspace(state);
    expect(state.typed).toBe("c");
    expect(state.errorCount).toBe(0);
    expect(state.misses).toBe(logged);

    state = typeCharacter(state, "Y");
    expect(state.misses).toEqual([
      { expected: "a", actual: "X" },
      { expected: "a", actual: "Y" },
    ]);

    state = typeCharacter(backspace(state), "a");
    const corrected = state.misses;
    state = typeCharacter(state, "t");

    expect(state.finished).toBe(true);
    expect(state.errorCount).toBe(0);
    expect(state.correctCharacters).toBe(3);
    expect(state.misses).toBe(corrected);
    expect(topMissedCharacters(state.misses)).toEqual([{ expected: "a", count: 2 }]);
    expect(topMissedSubstitutions(state.misses)).toEqual([
      { expected: "a", actual: "X", count: 1 },
      { expected: "a", actual: "Y", count: 1 },
    ]);
  });

  it("does not record a correct character, including one that is deleted", () => {
    let state = typeCharacter(createTypingState("ab"), "a");
    expect(state.misses).toEqual([]);

    state = backspace(state);
    expect(state.typed).toBe("");
    expect(state.misses).toEqual([]);

    state = typeText(state, "ab");
    expect(state.finished).toBe(true);
    expect(state.misses).toEqual([]);
    expect(topMissedCharacters(state.misses)).toEqual([]);
  });

  it("keeps the same miss list when the next character is correct", () => {
    const wrong = typeCharacter(createTypingState("ab"), "x");
    const fixed = typeCharacter(backspace(wrong), "a");
    const done = typeCharacter(fixed, "b");

    expect(fixed.misses).toBe(wrong.misses);
    expect(done.finished).toBe(true);
    expect(done.misses).toBe(wrong.misses);
    expect(topMissedCharacters(done.misses)).toEqual([{ expected: "a", count: 1 }]);
  });

  it("records a space, a newline, and a tab that were typed wrong", () => {
    let state = createTypingState(" \n\t");
    state = typeCharacter(backspace(typeCharacter(state, "x")), " ");
    state = typeCharacter(backspace(typeCharacter(state, "x")), "\n");
    state = typeCharacter(backspace(typeCharacter(state, " ")), "\t");

    expect(state.finished).toBe(true);
    expect(state.misses).toEqual([
      { expected: " ", actual: "x" },
      { expected: "\n", actual: "x" },
      { expected: "\t", actual: " " },
    ]);
    expect(topMissedCharacters(state.misses)).toEqual([
      { expected: " ", count: 1 },
      { expected: "\n", count: 1 },
      { expected: "\t", count: 1 },
    ]);
    expect(topMissedSubstitutions(state.misses)).toEqual([
      { expected: " ", actual: "x", count: 1 },
      { expected: "\n", actual: "x", count: 1 },
      { expected: "\t", actual: " ", count: 1 },
    ]);
  });

  it("does not record a keystroke the engine ignores", () => {
    let state = typeText(createTypingState("ab"), "aX");
    expect(state.misses).toEqual([{ expected: "b", actual: "X" }]);
    expect(typeCharacter(state, "q")).toBe(state);

    state = typeCharacter(backspace(state), "b");
    expect(state.finished).toBe(true);
    const logged = state.misses;

    expect(typeText(state, "ZZ")).toBe(state);
    expect(backspace(state)).toBe(state);
    expect(state.misses).toBe(logged);
    expect(topMissedCharacters(state.misses)).toEqual([{ expected: "b", count: 1 }]);
  });
});
