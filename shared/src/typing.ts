/**
 * Pure typing state for one race.
 *
 * Each inserted character is stored and compared with the target at the same
 * index. Newlines, spaces, and tabs are ordinary characters, so a space where
 * the snippet has a tab is a mistake. The buffer never grows past the target:
 * extra keystrokes wait until backspace makes room. The race finishes when
 * the buffer equals the target, and input after that is ignored.
 *
 * The engine does not keep a clock. `correctCharacters` and `typedCharacters`
 * are the buffer after backspaces, which is what `calculateWpm` and
 * `calculateAccuracy` accept. `misses` is the other record: each incorrect
 * insertion stays, including one later deleted with backspace, so a finished
 * passage still knows which expected characters were mistyped and what was
 * typed instead. `started` and `finished` tell the caller when to start and
 * stop that clock.
 */

/** Whether the character at one index matches the target. */
export type CharacterCorrectness = "correct" | "incorrect";

/** One typed character and how it compares with the target at that index. */
export interface TypedCharacter {
  readonly expected: string;
  readonly actual: string;
  readonly correctness: CharacterCorrectness;
}

/**
 * One incorrect insertion.
 *
 * `expected` is the target character at that index. `actual` is what was
 * typed instead. A later backspace does not drop this record.
 */
export interface CharacterMiss {
  readonly expected: string;
  readonly actual: string;
}

/** One expected character and how many times it was mistyped. */
export interface MissedCharacter {
  readonly expected: string;
  readonly count: number;
}

/**
 * One substitution and how many times it was typed.
 *
 * `expected` is the target character. `actual` is what was typed instead.
 */
export interface MissedSubstitution {
  readonly expected: string;
  readonly actual: string;
  readonly count: number;
}

/**
 * How many rows `topMissedCharacters` and `topMissedSubstitutions` return
 * when no limit is passed. The single-player result readout uses this.
 */
export const TOP_MISSED_CHARACTERS = 5;

/**
 * Immutable snapshot of a race. Functions in this module return a new value
 * when something changes and the same value when the keystroke has no effect.
 */
export interface TypingState {
  readonly target: string;
  /** Characters entered so far, including ones that do not match. */
  readonly typed: string;
  /** Index of the next character to type. Equal to `typed.length`. */
  readonly cursor: number;
  /** One entry per typed character, in order. */
  readonly characters: readonly TypedCharacter[];
  /** Incorrect characters still in the buffer. */
  readonly errorCount: number;
  /**
   * Buffer characters that match the target. Pass to `calculateWpm` and
   * `calculateAccuracy`.
   */
  readonly correctCharacters: number;
  /**
   * Buffer length, including mistakes not yet backspaced. Pass to
   * `calculateAccuracy` with `correctCharacters`.
   */
  readonly typedCharacters: number;
  /**
   * Incorrect insertions, in the order they were typed. Backspace removes
   * the character from the buffer and from `errorCount`, but not from this
   * list. A correct insertion is not recorded. Keystrokes the engine ignores
   * are not recorded either.
   */
  readonly misses: readonly CharacterMiss[];
  /**
   * True after the first inserted character, and still true if that character
   * is later deleted. Backspace on an empty buffer does not start the race.
   */
  readonly started: boolean;
  /**
   * True when the buffer equals the target. Further keystrokes are ignored,
   * so the counts a caller scores stay put.
   */
  readonly finished: boolean;
}

/** A race against this exact passage. The target is compared character by character. */
export function createTypingState(target: string): TypingState {
  if (typeof target !== "string" || target.length === 0) {
    throw new RangeError("target must be a non-empty string");
  }
  return derive(target, "", false, []);
}

/**
 * Append one character. `character` is one UTF-16 code unit, which covers
 * the newlines and indentation in the snippet catalog.
 *
 * An incorrect character is appended to the miss log. A correct one is not.
 * Returns the same state when the race is already finished or the buffer is
 * already as long as the target. Those ignored keystrokes are not misses.
 */
export function typeCharacter(state: TypingState, character: string): TypingState {
  assertSingleCharacter(character);
  if (state.typed.length >= state.target.length) {
    return state;
  }
  const expected = state.target.charAt(state.typed.length);
  const misses =
    character === expected ? state.misses : [...state.misses, { expected, actual: character }];
  return derive(state.target, state.typed + character, true, misses);
}

/**
 * Delete the character before the cursor.
 *
 * The character leaves the buffer, so `errorCount` can fall, but it stays
 * in the miss log. A corrected mistake still counts as mistyped. Returns
 * the same state at the start of the buffer, and after the race has finished.
 */
export function backspace(state: TypingState): TypingState {
  if (state.finished || state.typed.length === 0) {
    return state;
  }
  return derive(state.target, state.typed.slice(0, -1), state.started, state.misses);
}

/**
 * Apply each code unit in `text` as a character keystroke.
 *
 * Code units keep the cursor aligned with indexes into `target`. Once the
 * buffer matches the target, the rest of `text` is ignored.
 */
export function typeText(state: TypingState, text: string): TypingState {
  if (typeof text !== "string") {
    throw new RangeError("text must be a string");
  }
  let next = state;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === undefined) {
      continue;
    }
    next = typeCharacter(next, character);
  }
  return next;
}

/**
 * Rank expected characters by how often they were mistyped.
 *
 * Each entry counts once for its `expected` character. A mistake that was
 * backspaced and then corrected still counts, because backspace leaves it
 * in the miss log, and typing that expected character wrong again counts
 * again. A correct insertion is not a miss. Ties keep the order of the
 * first miss. The result is at most `limit` rows, most misses first. An
 * empty list is a clean run. `limit` defaults to {@link TOP_MISSED_CHARACTERS}.
 */
export function topMissedCharacters(
  misses: readonly Pick<CharacterMiss, "expected">[],
  limit = TOP_MISSED_CHARACTERS,
): readonly MissedCharacter[] {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("limit must be a positive integer");
  }

  const tallies = new Map<string, { count: number; firstIndex: number }>();
  for (let index = 0; index < misses.length; index += 1) {
    const miss = misses[index];
    if (miss === undefined) {
      continue;
    }
    const tally = tallies.get(miss.expected);
    if (tally === undefined) {
      tallies.set(miss.expected, { count: 1, firstIndex: index });
      continue;
    }
    tallies.set(miss.expected, { count: tally.count + 1, firstIndex: tally.firstIndex });
  }

  const ranked: { expected: string; count: number; firstIndex: number }[] = [];
  for (const [expected, tally] of tallies) {
    ranked.push({ expected, count: tally.count, firstIndex: tally.firstIndex });
  }
  ranked.sort((left, right) => right.count - left.count || left.firstIndex - right.firstIndex);
  return ranked.slice(0, limit).map((row) => ({ expected: row.expected, count: row.count }));
}

/**
 * Rank substitutions by how often they were typed.
 *
 * Each miss counts once for its `expected` and `actual` pair. The same
 * expected character typed as two different characters is two rows. A
 * mistake that was backspaced and then corrected still counts, because
 * backspace leaves it in the miss log, and typing that pair again counts
 * again. A correct insertion is not a miss. Ties keep the order of the
 * first miss of that pair. The result is at most `limit` rows, most
 * misses first. An empty list is a clean run. `limit` defaults to
 * {@link TOP_MISSED_CHARACTERS}.
 */
export function topMissedSubstitutions(
  misses: readonly CharacterMiss[],
  limit = TOP_MISSED_CHARACTERS,
): readonly MissedSubstitution[] {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("limit must be a positive integer");
  }

  const tallies = new Map<
    string,
    { expected: string; actual: string; count: number; firstIndex: number }
  >();
  for (let index = 0; index < misses.length; index += 1) {
    const miss = misses[index];
    if (miss === undefined) {
      continue;
    }
    const key = substitutionKey(miss.expected, miss.actual);
    const tally = tallies.get(key);
    if (tally === undefined) {
      tallies.set(key, {
        expected: miss.expected,
        actual: miss.actual,
        count: 1,
        firstIndex: index,
      });
      continue;
    }
    tallies.set(key, {
      expected: tally.expected,
      actual: tally.actual,
      count: tally.count + 1,
      firstIndex: tally.firstIndex,
    });
  }

  const ranked: { expected: string; actual: string; count: number; firstIndex: number }[] = [];
  for (const tally of tallies.values()) {
    ranked.push(tally);
  }
  ranked.sort((left, right) => right.count - left.count || left.firstIndex - right.firstIndex);
  return ranked.slice(0, limit).map((row) => ({
    expected: row.expected,
    actual: row.actual,
    count: row.count,
  }));
}

/** Pair key for one expected character and what was typed instead. */
function substitutionKey(expected: string, actual: string): string {
  return `${expected}\u0000${actual}`;
}

function derive(
  target: string,
  typed: string,
  started: boolean,
  misses: readonly CharacterMiss[],
): TypingState {
  const characters: TypedCharacter[] = [];
  let correctCharacters = 0;

  for (let index = 0; index < typed.length; index += 1) {
    const actual = typed.charAt(index);
    const expected = target.charAt(index);
    const correctness: CharacterCorrectness = actual === expected ? "correct" : "incorrect";
    if (correctness === "correct") {
      correctCharacters += 1;
    }
    characters.push({ expected, actual, correctness });
  }

  return {
    target,
    typed,
    cursor: typed.length,
    characters,
    errorCount: typed.length - correctCharacters,
    correctCharacters,
    typedCharacters: typed.length,
    misses,
    started,
    finished: typed === target,
  };
}

function assertSingleCharacter(character: string): void {
  if (typeof character !== "string" || character.length !== 1) {
    throw new RangeError("character must be a single character");
  }
}
