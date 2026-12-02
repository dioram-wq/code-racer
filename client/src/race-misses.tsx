/**
 * Characters mistyped most often, under a finished single-player result.
 *
 * The counts come from the typing engine's miss log. A wrong insertion
 * still counts after backspace. The line lists at most five expected
 * characters, most misses first. Space, newline, and tab are written out
 * so a blank glyph is not the whole readout. A clean run, a passage that
 * is still open, and a room race pass no misses and render nothing.
 */

import { topMissedCharacters, type CharacterMiss } from "@code-racer/shared";

/**
 * A visible token for one expected character.
 *
 * Space, newline, and tab are words. Any other character is itself.
 */
export function formatMissedCharacter(expected: string): string {
  switch (expected) {
    case " ":
      return "space";
    case "\n":
      return "newline";
    case "\t":
      return "tab";
    default:
      return expected;
  }
}

/**
 * `missed · space ×2 · ; ×1`, or null when there is nothing to show.
 *
 * `undefined` is not a finished single-player passage. An empty list is a
 * clean run.
 */
export function formatMissedCharacters(
  misses: readonly Pick<CharacterMiss, "expected">[] | undefined,
): string | null {
  if (misses === undefined || misses.length === 0) {
    return null;
  }
  const parts = topMissedCharacters(misses).map(
    (row) => `${formatMissedCharacter(row.expected)} ×${row.count}`,
  );
  return `missed · ${parts.join(" · ")}`;
}

/**
 * The line under a finished single-player result.
 *
 * Renders nothing when `misses` is omitted or empty.
 */
export function MissedCharacters({
  misses,
}: {
  /** The typing engine's miss log. Omit it when this finish should not show one. */
  readonly misses: readonly CharacterMiss[] | undefined;
}) {
  const label = formatMissedCharacters(misses);
  if (label === null) {
    return null;
  }
  return (
    <p className="misses" aria-live="polite">
      {label}
    </p>
  );
}
