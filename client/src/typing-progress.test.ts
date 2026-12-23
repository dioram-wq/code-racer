import { backspace, createTypingState, typeCharacter, typeText } from "@code-racer/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { restartPassage } from "./race-controls.js";
import { changeLanguagePassage, type LanguagePassage } from "./race-language.js";
import { openPassage } from "./race-passage.js";
import {
  TYPING_PROGRESS_BAR_CELLS,
  TypingProgressLine,
  typingProgress,
} from "./typing-progress.js";

describe("typingProgress", () => {
  it("starts empty at 0% with the cursor over the snippet length", () => {
    expect(typingProgress(0, 16)).toEqual({
      typed: 0,
      total: 16,
      bar: "----------------",
      filled: 0,
      countLabel: "0/16",
      percent: 0,
      percentLabel: "0%",
      finished: false,
    });
  });

  it("scales the bar from the cursor and rounds the completion percentage", () => {
    expect(typingProgress(8, 16)).toEqual({
      typed: 8,
      total: 16,
      bar: "########--------",
      filled: 8,
      countLabel: "8/16",
      percent: 50,
      percentLabel: "50%",
      finished: false,
    });
    expect(typingProgress(1, 3)).toMatchObject({
      countLabel: "1/3",
      percent: 33,
      percentLabel: "33%",
    });
    expect(typingProgress(2, 3)).toMatchObject({
      countLabel: "2/3",
      percent: 67,
      percentLabel: "67%",
    });
  });

  it("floors a partial cell so the bar is not full before the end", () => {
    const progress = typingProgress(1, 10);

    expect(progress.filled).toBe(1);
    expect(progress.bar).toBe("#---------------");
    expect(progress.bar).toHaveLength(TYPING_PROGRESS_BAR_CELLS);
    expect(progress.percentLabel).toBe("10%");
    expect(progress.finished).toBe(false);
  });

  it("fills the bar and reads 100% when the cursor reaches the snippet length", () => {
    expect(typingProgress(16, 16)).toEqual({
      typed: 16,
      total: 16,
      bar: "################",
      filled: TYPING_PROGRESS_BAR_CELLS,
      countLabel: "16/16",
      percent: 100,
      percentLabel: "100%",
      finished: true,
    });
  });

  it("stays at 0% while a room countdown is holding, even if a cursor is passed", () => {
    expect(typingProgress(8, 16, true)).toEqual(typingProgress(0, 16));
    expect(typingProgress(16, 16, true).percentLabel).toBe("0%");
    expect(typingProgress(16, 16, true).finished).toBe(false);
  });

  it("follows the typing engine as characters are inserted and backspaced", () => {
    let state = createTypingState("abcd");
    expect(typingProgress(state.cursor, state.target.length).countLabel).toBe("0/4");

    state = typeCharacter(state, "a");
    expect(typingProgress(state.cursor, state.target.length)).toMatchObject({
      countLabel: "1/4",
      percentLabel: "25%",
      finished: false,
    });

    state = typeCharacter(state, "x");
    expect(typingProgress(state.cursor, state.target.length).countLabel).toBe("2/4");

    state = backspace(state);
    expect(typingProgress(state.cursor, state.target.length).countLabel).toBe("1/4");

    state = typeText(state, "bcd");
    expect(state.finished).toBe(true);
    expect(typingProgress(state.cursor, state.target.length)).toMatchObject({
      countLabel: "4/4",
      percentLabel: "100%",
      bar: "################",
      finished: true,
    });
  });

  it("resets when the passage is restarted, skipped, or the language changes", () => {
    const started = typeText(createTypingState("go"), "g");
    const session = {
      snippet: {
        id: "js-go",
        language: "javascript" as const,
        title: "Go",
        code: "go",
      },
      typing: started,
      timing: { startedAt: 1, finishedAt: null },
      now: 1,
    };
    expect(typingProgress(session.typing.cursor, session.snippet.code.length).countLabel).toBe(
      "1/2",
    );

    const restarted = restartPassage(session);
    expect(typingProgress(restarted.typing.cursor, restarted.snippet.code.length)).toMatchObject({
      countLabel: "0/2",
      percentLabel: "0%",
      finished: false,
    });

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
      typingProgress(nextLanguage.session.typing.cursor, nextLanguage.session.snippet.code.length),
    ).toMatchObject({
      typed: 0,
      total: 8,
      countLabel: "0/8",
      percentLabel: "0%",
    });

    const fresh = openPassage({
      id: "ts-clamp",
      language: "typescript",
      title: "Clamp",
      code: "clamp",
    });
    expect(typingProgress(fresh.typing.cursor, fresh.snippet.code.length).percentLabel).toBe("0%");
  });

  it("clamps a cursor past the end and treats a bad sample as empty", () => {
    expect(typingProgress(20, 16)).toMatchObject({
      typed: 16,
      countLabel: "16/16",
      percentLabel: "100%",
      finished: true,
    });
    expect(typingProgress(-1, 16).countLabel).toBe("0/16");
    expect(typingProgress(Number.NaN, 16).percentLabel).toBe("0%");
    expect(typingProgress(4, 0)).toMatchObject({
      typed: 0,
      total: 0,
      countLabel: "0/0",
      percentLabel: "0%",
      bar: "----------------",
      finished: false,
    });
    expect(typingProgress(4, Number.POSITIVE_INFINITY).total).toBe(0);
  });
});

describe("TypingProgressLine", () => {
  it("renders the terminal bar, the character count, and the rounded percentage", () => {
    const html = renderToStaticMarkup(
      createElement(TypingProgressLine, { progress: typingProgress(8, 16) }),
    );

    expect(html).toContain('class="typing-progress"');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-label="Typing progress"');
    expect(html).toContain('aria-valuenow="50"');
    expect(html).toContain("progress");
    expect(html).toContain("[########--------]");
    expect(html).toContain("8/16");
    expect(html).toContain("50%");
    expect(html).toContain('data-finished="false"');
    expect(html).toContain('aria-valuetext="8/16 · 50%"');
  });

  it("renders 0% while a countdown is holding and 100% when the passage is finished", () => {
    const holding = renderToStaticMarkup(
      createElement(TypingProgressLine, { progress: typingProgress(8, 16, true) }),
    );
    expect(holding).toContain("[----------------]");
    expect(holding).toContain("0/16");
    expect(holding).toContain("0%");
    expect(holding).toContain('aria-valuenow="0"');

    const finished = renderToStaticMarkup(
      createElement(TypingProgressLine, { progress: typingProgress(16, 16) }),
    );
    expect(finished).toContain("[################]");
    expect(finished).toContain("16/16");
    expect(finished).toContain("100%");
    expect(finished).toContain('data-finished="true"');
    expect(finished).toContain('aria-valuenow="100"');
  });
});
