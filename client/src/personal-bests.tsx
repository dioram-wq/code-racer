/**
 * Best words per minute for each language on the single-player screen.
 *
 * The figure is the same rounded words per minute the result line shows.
 * A faster finish replaces the stored best. A tie, or a slower finish,
 * leaves it. When a finish replaces a stored best, a note names that
 * previous figure. A first best has no previous figure, so the note stays
 * off. The value is one JSON object in local storage, keyed by catalog
 * language. An empty or unreadable value is no bests yet. This module does
 * not read the clock, and a room race is not recorded here.
 *
 * The single-player screen also lists every catalog language, in catalog
 * order, with that language's stored best or `none` when nothing is saved.
 * A room race hides that list. When at least one best is stored, that list
 * offers copy and a clear command. Copy writes those rows. Clear asks
 * first, then drops every stored best. Recent runs live under a different
 * key and stay. An empty list hides both commands.
 */

import { LANGUAGES, type Language } from "@code-racer/shared";
import type { MouseEvent } from "react";

/**
 * Storage key. The suffix is the shape: language names to non-negative
 * integer words per minute. A later shape can use a new key.
 */
export const PERSONAL_BESTS_KEY = "code-racer.personal-bests.v1";

/** The slice of local storage this module reads and writes. */
export interface PersonalBestStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Rounded words per minute already saved for a language. Absent means none. */
export type PersonalBests = Readonly<Partial<Record<Language, number>>>;

/** One catalog language on the single-player bests list. */
export interface PersonalBestRow {
  readonly language: Language;
  /** Rounded words per minute. Absent when that language has no stored best. */
  readonly wpm: number | undefined;
}

/** What the result line should say for one single-player finish. */
export interface PersonalBestOutcome {
  readonly language: Language;
  /** Rounded words per minute. The saved best, which may be this finish. */
  readonly wpm: number;
  /** True when this finish wrote a faster best, including the first one. */
  readonly isNewBest: boolean;
  /**
   * The stored best this finish replaced.
   * Absent on a first best, a tie, and a slower finish.
   */
  readonly previousWpm?: number;
  readonly bests: PersonalBests;
}

/**
 * Read bests from a stored JSON string.
 *
 * `null`, blank text, and JSON that is not an object are no bests. A value
 * that is not a non-negative integer, and a key that is not a catalog
 * language, are dropped. The other languages are kept.
 */
export function parsePersonalBests(raw: string | null): PersonalBests {
  if (raw === null || raw.trim() === "") {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {};
  }
  const record = parsed as Record<string, unknown>;
  const bests: Partial<Record<Language, number>> = {};
  for (const language of LANGUAGES) {
    const wpm = record[language];
    if (isStoredWpm(wpm)) {
      bests[language] = wpm;
    }
  }
  return bests;
}

/** JSON for `bests`, with languages in catalog order. */
export function serializePersonalBests(bests: PersonalBests): string {
  const ordered: Partial<Record<Language, number>> = {};
  for (const language of LANGUAGES) {
    const wpm = bests[language];
    if (wpm !== undefined && isStoredWpm(wpm)) {
      ordered[language] = wpm;
    }
  }
  return JSON.stringify(ordered);
}

/**
 * Compare `wpm` with the best saved for `language`.
 *
 * `wpm` is rounded the same way as the result line. A non-finite or negative
 * number is ignored. The returned bests are a new object only when this
 * finish is faster. The input is left as it was. A finish that replaces a
 * stored best keeps that figure as `previousWpm`. A first best has none.
 */
export function recordPersonalBest(
  bests: PersonalBests,
  language: Language,
  wpm: number,
): PersonalBestOutcome | undefined {
  const rounded = roundPersonalBestWpm(wpm);
  if (rounded === undefined) {
    return undefined;
  }
  const previous = bests[language];
  if (previous === undefined || rounded > previous) {
    return {
      language,
      wpm: rounded,
      isNewBest: true,
      ...(previous === undefined ? {} : { previousWpm: previous }),
      bests: { ...bests, [language]: rounded },
    };
  }
  return { language, wpm: previous, isNewBest: false, bests };
}

/**
 * `new best · typescript · 48 wpm`, or `best · typescript · 52 wpm`.
 *
 * The second form is the stored best when this finish did not beat it.
 */
export function formatPersonalBest(
  outcome: Pick<PersonalBestOutcome, "language" | "wpm" | "isNewBest">,
): string {
  const label = outcome.isNewBest ? "new best" : "best";
  return `${label} · ${outcome.language} · ${outcome.wpm} wpm`;
}

/**
 * `new personal best · typescript · 49 wpm · was 40`, or null.
 *
 * Null when this finish did not replace a stored best: a first best, a tie,
 * a slower finish, or no outcome, including a room race.
 */
export function formatPersonalBestNote(
  outcome:
    | Pick<PersonalBestOutcome, "language" | "wpm" | "isNewBest" | "previousWpm">
    | undefined,
): string | null {
  if (outcome === undefined || !outcome.isNewBest || outcome.previousWpm === undefined) {
    return null;
  }
  return `new personal best · ${outcome.language} · ${outcome.wpm} wpm · was ${outcome.previousWpm}`;
}

/** Bests in `store`, or none when the read throws or the value is unusable. */
export function loadPersonalBests(store: PersonalBestStore): PersonalBests {
  try {
    return parsePersonalBests(store.getItem(PERSONAL_BESTS_KEY));
  } catch {
    return {};
  }
}

/** Replace the stored JSON with `bests`. */
export function savePersonalBests(store: PersonalBestStore, bests: PersonalBests): void {
  store.setItem(PERSONAL_BESTS_KEY, serializePersonalBests(bests));
}

/**
 * `idle` shows the clear command. `confirm` asks before anything is dropped.
 */
export type PersonalBestClearPrompt = "idle" | "confirm";

/** True when at least one catalog language has a stored best, including zero. */
export function hasPersonalBests(bests: PersonalBests): boolean {
  return LANGUAGES.some((language) => bests[language] !== undefined);
}

/**
 * Drop every stored best.
 *
 * Writes an empty object under {@link PERSONAL_BESTS_KEY}. Recent runs are
 * not this key, so they stay. Each finish id already in `memory` keeps its
 * result-line decision, and that decision's bests become empty, so
 * committing one of those finishes again does not write the cleared figures
 * back. A write that throws leaves `memory` as it was. `memory` is updated
 * in place. The returned bests are empty.
 */
export function clearPersonalBests(
  store: PersonalBestStore,
  memory: Map<string, PersonalBestOutcome>,
): PersonalBests {
  const empty: PersonalBests = {};
  savePersonalBests(store, empty);
  for (const id of [...memory.keys()]) {
    const outcome = memory.get(id);
    if (outcome === undefined) {
      continue;
    }
    memory.set(id, { ...outcome, bests: empty });
  }
  return empty;
}

/**
 * Save a faster finish and remember the decision for `finishId`.
 *
 * The same id returns the first decision, so a second call after the write
 * still counts as a new best. A write that throws is not remembered, and the
 * outcome is still returned. A slower finish does not write.
 */
export function commitPersonalBest(
  store: PersonalBestStore,
  language: Language,
  wpm: number,
  finishId: string,
  memory: Map<string, PersonalBestOutcome>,
): PersonalBestOutcome | undefined {
  const cached = memory.get(finishId);
  if (cached !== undefined) {
    return cached;
  }
  const outcome = recordPersonalBest(loadPersonalBests(store), language, wpm);
  if (outcome === undefined) {
    return undefined;
  }
  if (outcome.isNewBest) {
    try {
      savePersonalBests(store, outcome.bests);
    } catch {
      return outcome;
    }
  }
  memory.set(finishId, outcome);
  return outcome;
}

/**
 * Every catalog language, in catalog order, with the stored best or none.
 *
 * A language missing from `bests` is a row with no words-per-minute figure.
 * The input is left as it was.
 */
export function personalBestRows(bests: PersonalBests): readonly PersonalBestRow[] {
  return LANGUAGES.map((language) => ({ language, wpm: bests[language] }));
}

/**
 * `typescript · 52 wpm`, or `python · none` when that language has no best.
 */
export function formatPersonalBestRow(row: PersonalBestRow): string {
  if (row.wpm === undefined) {
    return `${row.language} · none`;
  }
  return `${row.language} · ${row.wpm} wpm`;
}

/**
 * The line under a finished single-player result.
 *
 * Renders nothing when this finish has no outcome, including a room race.
 */
export function PersonalBestLine({
  outcome,
}: {
  readonly outcome: PersonalBestOutcome | undefined;
}) {
  if (outcome === undefined) {
    return null;
  }
  return (
    <p className="best" data-new-best={outcome.isNewBest ? "true" : "false"} aria-live="polite">
      {formatPersonalBest(outcome)}
    </p>
  );
}

/**
 * The single-player list of best words per minute for each language.
 *
 * Every catalog language is a row. A language with no stored best says
 * none. When at least one best is stored, copy and clear sit on the bests
 * line. When `onCopy` is set and at least one best is stored, that line
 * offers copy. Confirming clear replaces that command with the question
 * until yes or no. An empty list hides both commands. A room race does
 * not render this list.
 */
export function PersonalBestBreakdown({
  bests,
  clearPrompt = "idle",
  copyStatus,
  onCopy,
  onAskClear,
  onConfirmClear,
  onCancelClear,
}: {
  readonly bests: PersonalBests;
  readonly clearPrompt?: PersonalBestClearPrompt;
  readonly copyStatus?: string | undefined;
  readonly onCopy?: (() => void) | undefined;
  readonly onAskClear?: () => void;
  readonly onConfirmClear?: () => void;
  readonly onCancelClear?: () => void;
}) {
  const stored = hasPersonalBests(bests);
  const showCopy = onCopy !== undefined && stored;
  return (
    <section className="bests" aria-label="Personal bests">
      <div className="bests-head">
        <p className="bests-label">bests</p>
        {showCopy || stored ? (
          <div className="bests-actions">
            {showCopy ? <PersonalBestCopy copyStatus={copyStatus} onCopy={onCopy} /> : null}
            {stored ? (
              <PersonalBestClear
                prompt={clearPrompt}
                onAskClear={onAskClear}
                onConfirmClear={onConfirmClear}
                onCancelClear={onCancelClear}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      <ol className="bests-list">
        {personalBestRows(bests).map((row) => (
          <li
            key={row.language}
            className="bests-row"
            data-language={row.language}
            data-empty={row.wpm === undefined ? "true" : "false"}
          >
            <span className="bests-mark" aria-hidden="true">
              {"> "}
            </span>
            {formatPersonalBestRow(row)}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * `copy`, and the status of the last write.
 *
 * A click does not take focus, so the passage keeps the keyboard. The
 * status is copied when the write succeeds, and could not copy when it
 * fails.
 */
function PersonalBestCopy({
  copyStatus,
  onCopy,
}: {
  readonly copyStatus: string | undefined;
  readonly onCopy: (() => void) | undefined;
}) {
  return (
    <div className="bests-copy">
      <button
        type="button"
        className="bests-copy-button"
        aria-label="Copy personal bests"
        onMouseDown={keepScreenFocus}
        onClick={onCopy}
      >
        copy
      </button>
      {copyStatus !== undefined ? (
        <span className="bests-copy-status" role="status" data-copy-status={copyStatus}>
          {copyStatus}
        </span>
      ) : null}
    </div>
  );
}

/**
 * `clear`, or `clear bests?` with yes and no.
 *
 * Yes is the step that drops the stored bests. No leaves them. A click
 * does not take focus, so the passage keeps the keyboard.
 */
function PersonalBestClear({
  prompt,
  onAskClear,
  onConfirmClear,
  onCancelClear,
}: {
  readonly prompt: PersonalBestClearPrompt;
  readonly onAskClear: (() => void) | undefined;
  readonly onConfirmClear: (() => void) | undefined;
  readonly onCancelClear: (() => void) | undefined;
}) {
  if (prompt === "confirm") {
    return (
      <div className="bests-clear" role="group" aria-label="Clear personal bests?">
        <span className="bests-clear-prompt">clear bests?</span>
        <button
          type="button"
          className="bests-clear-button"
          data-confirm="true"
          aria-label="Clear personal bests"
          onMouseDown={keepScreenFocus}
          onClick={onConfirmClear}
        >
          yes
        </button>
        <button
          type="button"
          className="bests-clear-button"
          aria-label="Keep personal bests"
          onMouseDown={keepScreenFocus}
          onClick={onCancelClear}
        >
          no
        </button>
      </div>
    );
  }
  return (
    <div className="bests-clear">
      <button
        type="button"
        className="bests-clear-button"
        aria-label="Clear personal bests"
        onMouseDown={keepScreenFocus}
        onClick={onAskClear}
      >
        clear
      </button>
    </div>
  );
}

function keepScreenFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

/**
 * The note under the best line when this finish replaced a stored best.
 *
 * Renders nothing for a first best, a tie, a slower finish, or a room race.
 */
export function PersonalBestNote({
  outcome,
}: {
  readonly outcome: PersonalBestOutcome | undefined;
}) {
  const label = formatPersonalBestNote(outcome);
  if (label === null) {
    return null;
  }
  return (
    <p className="best-note" aria-live="polite">
      {label}
    </p>
  );
}

function roundPersonalBestWpm(wpm: number): number | undefined {
  if (!Number.isFinite(wpm) || wpm < 0) {
    return undefined;
  }
  const rounded = Math.round(wpm);
  if (!isStoredWpm(rounded)) {
    return undefined;
  }
  return rounded;
}

function isStoredWpm(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
