import { backspace, createTypingState, typeCharacter, typeText } from "@code-racer/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { formatMissedCharacter, formatMissedCharacters, MissedCharacters } from "./race-misses.js";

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

describe("formatMissedCharacters", () => {
  it("returns nothing before a single-player finish, for a room race, and for a clean run", () => {
    expect(formatMissedCharacters(undefined)).toBeNull();
    expect(formatMissedCharacters([])).toBeNull();

    const clean = typeText(createTypingState("go"), "go");
    expect(clean.finished).toBe(true);
    expect(formatMissedCharacters(clean.misses)).toBeNull();
  });

  it("lists the most-missed expected characters, with whitespace written out", () => {
    const label = formatMissedCharacters([
      { expected: ";" },
      { expected: " " },
      { expected: ";" },
      { expected: "\n" },
      { expected: ";" },
      { expected: "\t" },
      { expected: " " },
    ]);

    expect(label).toBe("missed · ; ×3 · space ×2 · newline ×1 · tab ×1");
    expect(label?.includes("\n")).toBe(false);
    expect(label?.includes("\t")).toBe(false);
    expect(label?.includes("  ")).toBe(false);
  });

  it("stops at five expected characters and keeps a tie in first-miss order", () => {
    expect(
      formatMissedCharacters([
        { expected: "a" },
        { expected: "b" },
        { expected: "b" },
        { expected: "c" },
        { expected: "d" },
        { expected: "e" },
        { expected: "f" },
      ]),
    ).toBe("missed · b ×2 · a ×1 · c ×1 · d ×1 · e ×1");
  });

  it("counts a correction that was backspaced", () => {
    let state = typeText(createTypingState("cat"), "cX");
    state = typeCharacter(backspace(state), "Y");
    state = typeText(backspace(state), "at");

    expect(state.finished).toBe(true);
    expect(state.errorCount).toBe(0);
    expect(formatMissedCharacters(state.misses)).toBe("missed · a ×2");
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
    expect(html).toContain("missed · space ×2 · tab ×1 · newline ×1");
    expect(html.includes("\n")).toBe(false);
    expect(html.includes("\t")).toBe(false);
  });

  it("shows a corrected mistake once the passage is finished", () => {
    let state = typeText(createTypingState("go"), "gX");
    state = typeCharacter(backspace(state), "o");

    expect(state.finished).toBe(true);
    expect(render(createElement(MissedCharacters, { misses: state.misses }))).toContain(
      "missed · o ×1",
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

    expect(html).toContain("missed · &lt; ×1 · &amp; ×1");
    expect(html).not.toContain("< ×1");
  });
});

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}
