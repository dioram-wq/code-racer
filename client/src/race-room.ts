/**
 * Swaps the passage on screen for the snippet a race-start frame named.
 *
 * The typing engine and the clock start over, and the language row follows
 * the snippet. A passage that is already that snippet and has not started is
 * returned as it was, so a repeated frame does not reset it. While that race
 * is still running, a local finish keeps the shared passage until the results
 * arrive. This module does not open a socket.
 */

import type { Snippet } from "@code-racer/shared";
import type { LanguagePassage } from "./race-language.js";
import { formatPassageResult, openPassage } from "./race-passage.js";

/** The line after a local finish while the room race can still be running. */
export const ROOM_RACE_WAIT_HINT = "waiting for the other players";

/**
 * The passage to show for `snippet`.
 *
 * Returns `current` when the language, the snippet, and a still-unstarted
 * buffer already match. Otherwise the clock and the buffer are cleared.
 */
export function adoptRacePassage(current: LanguagePassage, snippet: Snippet): LanguagePassage {
  const session = current.session;
  if (
    current.language === snippet.language &&
    session.snippet.id === snippet.id &&
    session.snippet.language === snippet.language &&
    session.snippet.title === snippet.title &&
    session.snippet.code === snippet.code &&
    session.typing.cursor === 0 &&
    !session.typing.started &&
    session.timing.startedAt === null
  ) {
    return current;
  }
  return { language: snippet.language, session: openPassage(snippet) };
}

/**
 * True while this socket is in a room and the passage on screen is that
 * race's snippet, and the local buffer has not finished.
 *
 * The language row uses this to avoid swapping the shared passage for a
 * local one. A joined room that is still waiting has no snippet, so the
 * row can change before start. A finished passage is free to change unless
 * `roomRaceHoldsPassage` is still holding that race.
 */
export function racePassageIsOnScreen(
  current: LanguagePassage,
  snippet: Snippet | undefined,
  joined: boolean,
): boolean {
  if (!joined || snippet === undefined || current.session.typing.finished) {
    return false;
  }
  return current.session.snippet.id === snippet.id && current.session.snippet.code === snippet.code;
}

/**
 * True while a joined room still has a race snippet and the results are not
 * on screen.
 *
 * A local finish does not end that hold: the other players may still be
 * typing, and the remaining-time line can still be up. The hold ends when
 * the results arrive, the race snippet is cleared, or this socket leaves.
 * A waiting room has no snippet, so the language row and the next passage
 * stay free.
 */
export function roomRaceHoldsPassage(
  joined: boolean,
  snippet: Snippet | undefined,
  resultsShown: boolean,
): boolean {
  return joined && snippet !== undefined && !resultsShown;
}

/**
 * The line under the passage.
 *
 * A countdown still says to wait for the start. After a local finish, a
 * room race that is still holding the passage adds that the player is
 * waiting for the other players. A single-player finish, and a room race
 * whose results are already on screen, stay the usual result line.
 */
export function formatRaceHint(
  resultLabel: string | null,
  countdownHolding: boolean,
  roomRaceHolding: boolean,
): string {
  if (countdownHolding) {
    return "wait for the start";
  }
  const result = formatPassageResult(resultLabel);
  if (roomRaceHolding && resultLabel !== null) {
    return `${result} · ${ROOM_RACE_WAIT_HINT}`;
  }
  return result;
}
