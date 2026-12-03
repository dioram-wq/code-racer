/**
 * Single-player shortcuts that do not insert a character.
 *
 * Snippets contain tab and newline characters, so Tab and Enter stay typing
 * keys. After a finish those two already load the next passage. Escape is
 * not a code character, so it restarts the snippet on screen. Ctrl+Enter, or
 * Cmd+Enter, skips to a different snippet without inserting a newline. Alt,
 * Shift, or a repeated key is left alone. A joined room ignores both, so the
 * server snippet stays put.
 */

import {
  advanceLanguagePassage,
  type LanguagePassage,
  type LanguageSnippetOptions,
} from "./race-language.js";
import { openPassage, type PassageSession } from "./race-passage.js";

/** One keydown, plus whether this screen has joined a room. */
export interface PassageKey {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  /** True when the browser is repeating a held key. */
  readonly repeat: boolean;
  /** True once this screen has joined a room. */
  readonly inRoom: boolean;
}

/** What a single-player shortcut does. Absent means the key is not one of them. */
export type SinglePlayerPassageAction = "restart" | "skip";

/** The dim line under a single-player passage. A room race does not show it. */
export const SINGLE_PLAYER_SHORTCUT_HINT = "esc restarts · ctrl+enter skips";

/**
 * Restart or skip, or nothing.
 *
 * Tab is not a restart: the catalog indents with tab characters, and Tab
 * inserts one. Enter inserts a newline. Escape restarts. Ctrl+Enter or
 * Cmd+Enter skips. A room, a repeated key, or Alt or Shift, does neither.
 */
export function singlePlayerPassageAction(key: PassageKey): SinglePlayerPassageAction | undefined {
  if (key.inRoom || key.repeat || key.altKey || key.shiftKey) {
    return undefined;
  }
  const command = key.ctrlKey || key.metaKey;
  if (key.key === "Escape" && !command) {
    return "restart";
  }
  if (key.key === "Enter" && command) {
    return "skip";
  }
  return undefined;
}

/**
 * Same snippet, with a cleared typing buffer and clock.
 *
 * Returns `session` when nothing has been typed and the clock has not
 * started, so a second Escape does not replace the state.
 */
export function restartPassage(session: PassageSession): PassageSession {
  if (isUntouched(session)) {
    return session;
  }
  return openPassage(session.snippet);
}

/**
 * Apply a restart or a skip to the passage on screen.
 *
 * Restart keeps the snippet and the language filter. Skip uses the filter
 * already chosen and loads a different snippet when one exists. Either one
 * clears the typing buffer and the clock.
 */
export function applySinglePlayerPassageAction(
  race: LanguagePassage,
  action: SinglePlayerPassageAction,
  options: LanguageSnippetOptions = {},
): LanguagePassage {
  if (action === "restart") {
    const session = restartPassage(race.session);
    if (session === race.session) {
      return race;
    }
    return { language: race.language, session };
  }
  return advanceLanguagePassage(race, options);
}

function isUntouched(session: PassageSession): boolean {
  return (
    !session.typing.started &&
    !session.typing.finished &&
    session.typing.typed === "" &&
    session.typing.misses.length === 0 &&
    session.timing.startedAt === null &&
    session.timing.finishedAt === null &&
    session.now === 0
  );
}
