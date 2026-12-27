import { backspace, createTypingState, typeCharacter, typeText } from "@code-racer/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  formatMissedCharacter,
  formatMissedCharacters,
  formatMissedSubstitution,
  MissedCharacters,
} from "./race-misses.js";

describe("formatMissedCharacter", () => {
  it("writes space, newline, and tab out, and leaves other characters as they are", () => {
    expect(formatMissedCharacter(" ")).toBe("space");
    expect(formatMissedCharacter("\n")).toBe("newline");
    expect(formatMissedCharacter("\t")).toBe("tab");
    expect(formatMissedCharacter(";")).toBe(";");
    expect(formatMissedCharacter("a")).toBe("a");
    expect(formatMissedCharacter("<")).toBe("<");
  });
});

describe("formatMissedSubstitution", () => {
  it("joins the expected character, an arrow, and what was typed instead", () => {
    expect(formatMissedSubstitution("o", "x")).toBe("o→x");
    expect(formatMissedSubstitution(";", ":")).toBe(";→:");
    expect(formatMissedSubstitution(" ", "\t")).toBe("space→tab");
    expect(formatMissedSubstitution("\n", " ")).toBe("newline→space");
    expect(formatMissedSubstitution("\t", "x")).toBe("tab→x");
  });
});

describe("formatMissedCharacters", () => {
  it("returns nothing before a single-player finish, for a room race, and for a clean run", () => {
    expect(formatMissedCharacters(undefined)).toBeNull();
    expect(formatMissedCharacters([])).toBeNull();

    const clean = typeText(createTypingState("go"), "go");
    expect(clean.finished).toBe(true);
    expect(formatMissedCharacters(clean.misses)).toBeNull();
  });

  it("lists the most-missed substitutions, with whitespace written out", () => {
    const label = formatMissedCharacters([
      { expected: ";", actual: ":" },
      { expected: " ", actual: "\t" },
      { expected: ";", actual: ":" },
      { expected: "\n", actual: " " },
      { expected: ";", actual: "'" },
      { expected: "\t", actual: " " },
      { expected: " ", actual: "\t" },
    ]);

    expect(label).toBe("missed · ;→: ×2 · space→tab ×2 · newline→space ×1 · ;→' ×1 · tab→space ×1");
    expect(label?.includes("\n")).toBe(false);
    expect(label?.includes("\t")).toBe(false);
    expect(label?.includes("  ")).toBe(false);
  });

  it("stops at five substitutions and keeps a tie in first-miss order", () => {
    expect(
      formatMissedCharacters([
        { expected: "a", actual: "s" },
        { expected: "b", actual: "n" },
        { expected: "b", actual: "n" },
        { expected: "c", actual: "v" },
        { expected: "d", actual: "f" },
        { expected: "e", actual: "r" },
        { expected: "f", actual: "g" },
      ]),
    ).toBe("missed · b→n ×2 · a→s ×1 · c→v ×1 · d→f ×1 · e→r ×1");
  });

  it("keeps the same expected character as separate rows when the typed character differs", () => {
    expect(
      formatMissedCharacters([
        { expected: "o", actual: "x" },
        { expected: "o", actual: "p" },
        { expected: "o", actual: "x" },
      ]),
    ).toBe("missed · o→x ×2 · o→p ×1");
  });

  it("counts a correction that was backspaced", () => {
    let state = typeText(createTypingState("cat"), "cX");
    state = typeCharacter(backspace(state), "Y");
    state = typeText(backspace(state), "at");

    expect(state.finished).toBe(true);
    expect(state.errorCount).toBe(0);
    expect(formatMissedCharacters(state.misses)).toBe("missed · a→X ×1 · a→Y ×1");
  });
});

describe("MissedCharacters", () => {
  it("renders nothing before a single-player finish, for a room race, and for a clean run", () => {
    expect(render(createElement(MissedCharacters, { misses: undefined }))).toBe("");
    expect(render(createElement(MissedCharacters, { misses: [] }))).toBe("");
  });

  it("renders the miss line, and writes space, newline, and tab out", () => {
    const html = render(
      createElement(MissedCharacters, {
        misses: [
          { expected: "\t", actual: " " },
          { expected: " ", actual: "x" },
          { expected: "\n", actual: "y" },
          { expected: " ", actual: "z" },
        ],
      }),
    );

    expect(html).toContain('class="misses"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("missed · tab→space ×1 · space→x ×1 · newline→y ×1 · space→z ×1");
    expect(html.includes("\n")).toBe(false);
    expect(html.includes("\t")).toBe(false);
  });

  it("shows a corrected mistake once the passage is finished", () => {
    let state = typeText(createTypingState("go"), "gX");
    state = typeCharacter(backspace(state), "o");

    expect(state.finished).toBe(true);
    expect(render(createElement(MissedCharacters, { misses: state.misses }))).toContain(
      "missed · o→X ×1",
    );
  });

  it("escapes a character that looks like markup", () => {
    const html = render(
      createElement(MissedCharacters, {
        misses: [
          { expected: "<", actual: "x" },
          { expected: "&", actual: "y" },
        ],
      }),
    );

    expect(html).toContain("missed · &lt;→x ×1 · &amp;→y ×1");
    expect(html).not.toContain("<→x ×1");
  });
});

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}
