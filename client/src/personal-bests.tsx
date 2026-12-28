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
 * A room race hides that list.
 */

import { LANGUAGES, type Language } from "@code-racer/shared";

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
 * none. A room race does not render this list.
 */
export function PersonalBestBreakdown({
  bests,
}: {
  readonly bests: PersonalBests;
}) {
  return (
    <section className="bests" aria-label="Personal bests">
      <p className="bests-label">bests</p>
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
