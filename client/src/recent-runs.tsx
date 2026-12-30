/**
 * Recent single-player finishes, kept in the browser.
 *
 * Each entry is the snippet language, the rounded words per minute, the
 * rounded accuracy, and the wall-clock time the finish was saved. The list
 * is chronological, oldest first, and only the last ten are kept. A room
 * race is not an entry. An empty or unreadable stored value is no runs yet.
 * When runs are stored, the screen shows their average words per minute,
 * average accuracy, and best words per minute, and a clear command. The
 * same line can limit those rows and that summary to the passage language.
 * All finishes stay selected until that language is chosen. When those
 * rows are on screen, a one-line sparkline of block characters shows the
 * words per minute of those finishes, oldest first. Copy writes those
 * shown finishes. Clear asks first, then drops every stored finish.
 * Personal bests live under a different key and stay. An empty list hides
 * the copy command, the clear command, the language switch, and the
 * sparkline. This module does not read the race clock.
 */

import { isLanguage, type Language } from "@code-racer/shared";
import type { MouseEvent } from "react";
import { sparklineFromWpm } from "./race-wpm-timeline.js";

/**
 * Storage key. The suffix is the shape: a list of finishes. A later shape
 * can use a new key.
 */
export const RECENT_RUNS_KEY = "code-racer.recent-runs.v1";

/** How many finishes the screen and the stored list keep. */
export const RECENT_RUNS_LIMIT = 10;

/** The slice of local storage this module reads and writes. */
export interface RecentRunStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Wall clock. Tests return a fixed timestamp instead of `Date.now`. */
export interface RecentRunClock {
  now(): number;
}

/**
 * One saved single-player finish.
 *
 * `id` is the race screen's finish id, so the same finish is not stored
 * twice. `timestamp` is Unix time in milliseconds.
 */
export interface RecentRun {
  readonly id: string;
  readonly language: Language;
  readonly wpm: number;
  readonly accuracy: number;
  readonly timestamp: number;
}

/** A single-player finish, before rounding and the wall-clock stamp. */
export interface RecentRunFinish {
  readonly id: string;
  readonly language: Language;
  readonly wpm: number;
  readonly accuracy: number;
}

const MAX_RUN_ID_LENGTH = 120;

/**
 * Finish id for a single-player result, or undefined when this finish
 * should not be recorded.
 *
 * A room race is ignored. A passage that has not finished, or whose clock
 * never stopped, has no id.
 */
export function singlePlayerFinishId(
  finished: boolean,
  inRoom: boolean,
  snippetId: string,
  finishedAt: number | null,
): string | undefined {
  if (!finished || inRoom || finishedAt === null) {
    return undefined;
  }
  return `${snippetId}:${finishedAt}`;
}

/**
 * Read runs from a stored JSON string.
 *
 * `null`, blank text, and JSON that is not an array are no runs. An entry
 * that is not a stored finish is dropped. The other entries stay in order.
 * A repeated id is dropped. Only the last {@link RECENT_RUNS_LIMIT} remain.
 */
export function parseRecentRuns(raw: string | null): readonly RecentRun[] {
  if (raw === null || raw.trim() === "") {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  const runs: RecentRun[] = [];
  const seen = new Set<string>();
  for (const value of parsed) {
    const run = parseRecentRun(value);
    if (run === undefined || seen.has(run.id)) {
      continue;
    }
    seen.add(run.id);
    runs.push(run);
  }
  return runs.slice(-RECENT_RUNS_LIMIT);
}

/** JSON for `runs`, oldest first, limited to the last stored finishes. */
export function serializeRecentRuns(runs: readonly RecentRun[]): string {
  return JSON.stringify(parseRecentRuns(JSON.stringify(runs)));
}

/**
 * Add `run` at the end and drop the oldest finish past the limit.
 *
 * The same id returns `runs` unchanged. `runs` is left as it was.
 */
export function appendRecentRun(
  runs: readonly RecentRun[],
  run: RecentRun,
): readonly RecentRun[] {
  if (runs.some((existing) => existing.id === run.id)) {
    return runs;
  }
  const next = [...runs, run];
  if (next.length <= RECENT_RUNS_LIMIT) {
    return next;
  }
  return next.slice(next.length - RECENT_RUNS_LIMIT);
}

/**
 * The stored form of a finish.
 *
 * Words per minute and accuracy are rounded the same way as the result
 * line. A non-finite figure, a negative figure, an accuracy outside 0 to
 * 100, or a timestamp that is not a Unix millisecond is ignored.
 */
export function recentRunFromFinish(
  finish: RecentRunFinish,
  timestamp: number,
): RecentRun | undefined {
  if (!isStoredId(finish.id)) {
    return undefined;
  }
  const wpm = roundRecentRunWpm(finish.wpm);
  const accuracy = roundRecentRunAccuracy(finish.accuracy);
  if (wpm === undefined || accuracy === undefined || !isStoredTimestamp(timestamp)) {
    return undefined;
  }
  return {
    id: finish.id,
    language: finish.language,
    wpm,
    accuracy,
    timestamp,
  };
}

/** Runs in `store`, or none when the read throws or the value is unusable. */
export function loadRecentRuns(store: RecentRunStore): readonly RecentRun[] {
  try {
    return parseRecentRuns(store.getItem(RECENT_RUNS_KEY));
  } catch {
    return [];
  }
}

/** Replace the stored JSON with `runs`. */
export function saveRecentRuns(store: RecentRunStore, runs: readonly RecentRun[]): void {
  store.setItem(RECENT_RUNS_KEY, serializeRecentRuns(runs));
}

/**
 * Save one single-player finish and remember the list for `finish.id`.
 *
 * The same id returns the first list, so a second call does not append
 * again. An id that is already stored is not written a second time. A
 * write that throws is not remembered, and the unsaved list is still
 * returned. A finish that cannot be stored returns undefined.
 */
export function commitRecentRun(
  store: RecentRunStore,
  finish: RecentRunFinish,
  clock: RecentRunClock,
  memory: Map<string, readonly RecentRun[]>,
): readonly RecentRun[] | undefined {
  const cached = memory.get(finish.id);
  if (cached !== undefined) {
    return cached;
  }
  const loaded = loadRecentRuns(store);
  if (loaded.some((existing) => existing.id === finish.id)) {
    memory.set(finish.id, loaded);
    return loaded;
  }
  const run = recentRunFromFinish(finish, clock.now());
  if (run === undefined) {
    return undefined;
  }
  const next = appendRecentRun(loaded, run);
  try {
    saveRecentRuns(store, next);
  } catch {
    return next;
  }
  memory.set(finish.id, next);
  return next;
}

/**
 * `idle` shows the clear command. `confirm` asks before anything is dropped.
 */
export type RecentClearPrompt = "idle" | "confirm";

/**
 * Drop every stored finish.
 *
 * Writes an empty list under {@link RECENT_RUNS_KEY}. Personal bests are
 * not this key, so they stay. Each finish id already in `memory` then
 * points at that empty list, so committing one of those finishes again
 * does not append it. A write that throws leaves `memory` as it was.
 * `memory` is updated in place. The returned list is empty.
 */
export function clearRecentRuns(
  store: RecentRunStore,
  memory: Map<string, readonly RecentRun[]>,
): readonly RecentRun[] {
  const empty: readonly RecentRun[] = [];
  saveRecentRuns(store, empty);
  for (const id of [...memory.keys()]) {
    memory.set(id, empty);
  }
  return empty;
}

/**
 * Average words per minute, average accuracy, and the best words per minute
 * across the stored finishes.
 *
 * Averages are rounded to the nearest integer. The best is the highest
 * stored words per minute, already an integer on a saved run.
 */
export interface RecentRunSummary {
  readonly averageWpm: number;
  readonly averageAccuracy: number;
  readonly bestWpm: number;
}

/**
 * Summarize `runs`.
 *
 * An empty list has no summary. Each average is the arithmetic mean of the
 * stored figures, rounded to the nearest integer. A mean that lands on a
 * half rounds away from zero. The best is the highest stored words per
 * minute. `runs` is left unchanged.
 */
export function summarizeRecentRuns(runs: readonly RecentRun[]): RecentRunSummary | undefined {
  const first = runs[0];
  if (first === undefined) {
    return undefined;
  }
  let wpmTotal = 0;
  let accuracyTotal = 0;
  let bestWpm = first.wpm;
  for (const run of runs) {
    wpmTotal += run.wpm;
    accuracyTotal += run.accuracy;
    if (run.wpm > bestWpm) {
      bestWpm = run.wpm;
    }
  }
  const count = runs.length;
  return {
    averageWpm: Math.round(wpmTotal / count),
    averageAccuracy: Math.round(accuracyTotal / count),
    bestWpm,
  };
}

/** `avg 48 wpm · avg 96% · best 62 wpm`. */
export function formatRecentRunSummary(summary: RecentRunSummary): string {
  return `avg ${summary.averageWpm} wpm · avg ${summary.averageAccuracy}% · best ${summary.bestWpm} wpm`;
}

/**
 * Sparkline of the stored words per minute, oldest finish first.
 *
 * One cell per finish. The scale runs from zero to the highest words per
 * minute in `runs`. An empty list is an empty string. `runs` is left
 * unchanged.
 */
export function recentRunWpmSparkline(runs: readonly RecentRun[]): string {
  return sparklineFromWpm(runs.map((run) => run.wpm));
}

/**
 * `trend · ▁▃▅▇█`, or an empty string when there are no finishes.
 *
 * The sparkline is the same oldest-first line as
 * {@link recentRunWpmSparkline}.
 */
export function formatRecentRunTrend(runs: readonly RecentRun[]): string {
  const sparkline = recentRunWpmSparkline(runs);
  if (sparkline === "") {
    return "";
  }
  return `trend · ${sparkline}`;
}

/**
 * Screen-reader text for that sparkline.
 *
 * Block characters are a poor reading of the figures, so the label names
 * each finish's words per minute, oldest first. An empty list is an empty
 * string.
 */
export function formatRecentRunTrendLabel(runs: readonly RecentRun[]): string {
  if (runs.length === 0) {
    return "";
  }
  return `trend · ${runs.map((run) => `${run.wpm} wpm`).join(" · ")}`;
}

/**
 * `typescript · 48 wpm · 96% · 12-05 02:47z`.
 *
 * The time is UTC, month, day, hour, and minute.
 */
export function formatRecentRun(run: RecentRun): string {
  return `${run.language} · ${run.wpm} wpm · ${run.accuracy}% · ${formatRecentRunTimestamp(run.timestamp)}`;
}

/** `12-05 02:47z` for a Unix millisecond timestamp, in UTC. */
export function formatRecentRunTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const month = padTwo(date.getUTCMonth() + 1);
  const day = padTwo(date.getUTCDate());
  const hours = padTwo(date.getUTCHours());
  const minutes = padTwo(date.getUTCMinutes());
  return `${month}-${day} ${hours}:${minutes}z`;
}

/**
 * Which stored finishes the list and the summary show.
 *
 * "all" is every finish. "language" is the finishes in one language.
 */
export type RecentRunScope = "all" | "language";

/**
 * Finishes the list should show.
 *
 * "all" returns `runs`. "language" keeps each finish whose language is
 * `language`, in the same order. When every finish already matches, `runs`
 * is returned unchanged. An empty list stays empty.
 */
export function filterRecentRuns(
  runs: readonly RecentRun[],
  scope: RecentRunScope,
  language: Language,
): readonly RecentRun[] {
  if (scope === "all" || runs.every((run) => run.language === language)) {
    return runs;
  }
  return runs.filter((run) => run.language === language);
}

/**
 * `none yet`, or `none in python` when a language filter matches nothing.
 *
 * An empty stored list uses the first form. The language form is only for
 * a list that has finishes in some other language.
 */
export function formatRecentRunEmpty(language?: Language): string {
  if (language === undefined) {
    return "none yet";
  }
  return `none in ${language}`;
}

/**
 * The recent-run list on the single-player screen.
 *
 * Newest finish first. An empty list says none yet, shows no summary, no
 * sparkline, and offers no clear command and no language switch. Otherwise
 * the averages and the best sit above the rows, the sparkline sits under
 * that summary, and clear sits on the recent line. When `onCopy` is set
 * and the shown list is not empty, that line also offers copy. `language`
 * names the passage. Scope "all" uses every stored finish. "language" uses
 * finishes in that language, and the summary and the sparkline are those
 * rows. A language with no finish says none in that language, and the
 * switch stays. Confirming clear replaces that command with the question
 * until yes or no. Clear still drops every stored finish.
 */
export function RecentRuns({
  runs,
  clearPrompt = "idle",
  scope = "all",
  language,
  copyStatus,
  onCopy,
  onAskClear,
  onConfirmClear,
  onCancelClear,
  onScope,
}: {
  readonly runs: readonly RecentRun[];
  readonly clearPrompt?: RecentClearPrompt;
  readonly scope?: RecentRunScope;
  readonly language?: Language;
  readonly copyStatus?: string | undefined;
  readonly onCopy?: (() => void) | undefined;
  readonly onAskClear?: () => void;
  readonly onConfirmClear?: () => void;
  readonly onCancelClear?: () => void;
  readonly onScope?: (scope: RecentRunScope) => void;
}) {
  const shown = language === undefined ? runs : filterRecentRuns(runs, scope, language);
  const newestFirst = [...shown].reverse();
  const summary = summarizeRecentRuns(shown);
  const emptyLabel =
    language !== undefined && scope === "language" && runs.length > 0 && shown.length === 0
      ? formatRecentRunEmpty(language)
      : formatRecentRunEmpty();
  const showCopy = onCopy !== undefined && shown.length > 0;
  return (
    <section className="recent" aria-label="Recent runs">
      <div className="recent-head">
        {language !== undefined && runs.length > 0 ? (
          <div className="recent-lead">
            <p className="recent-label">recent</p>
            <RecentScope scope={scope} language={language} onScope={onScope} />
          </div>
        ) : (
          <p className="recent-label">recent</p>
        )}
        {showCopy || runs.length > 0 ? (
          <div className="recent-actions">
            {showCopy ? <RecentCopy copyStatus={copyStatus} onCopy={onCopy} /> : null}
            {runs.length > 0 ? (
              <RecentClear
                prompt={clearPrompt}
                onAskClear={onAskClear}
                onConfirmClear={onConfirmClear}
                onCancelClear={onCancelClear}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {summary === undefined ? (
        <p className="recent-empty">{emptyLabel}</p>
      ) : (
        <>
          <p className="recent-summary">{formatRecentRunSummary(summary)}</p>
          <RecentRunTrend runs={shown} />
          <ol className="recent-list">
            {newestFirst.map((run) => (
              <li key={run.id} className="recent-run">
                <span className="recent-mark" aria-hidden="true">
                  {"> "}
                </span>
                {formatRecentRun(run)}
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/**
 * `all` and the passage language.
 *
 * `all` is the stored list. The language limits the rows and the summary
 * to that language. A click does not take focus, so the passage keeps the
 * keyboard.
 */
function RecentScope({
  scope,
  language,
  onScope,
}: {
  readonly scope: RecentRunScope;
  readonly language: Language;
  readonly onScope: ((scope: RecentRunScope) => void) | undefined;
}) {
  return (
    <div className="recent-scope" role="radiogroup" aria-label="Recent run filter">
      <button
        type="button"
        role="radio"
        className="recent-scope-choice"
        aria-checked={scope === "all"}
        onMouseDown={keepScreenFocus}
        onClick={() => {
          onScope?.("all");
        }}
      >
        all
      </button>
      <button
        type="button"
        role="radio"
        className="recent-scope-choice"
        aria-checked={scope === "language"}
        onMouseDown={keepScreenFocus}
        onClick={() => {
          onScope?.("language");
        }}
      >
        {language}
      </button>
    </div>
  );
}

/**
 * `copy`, and the status of the last write.
 *
 * A click does not take focus, so the passage keeps the keyboard. The
 * status is copied when the write succeeds, and could not copy when it
 * fails.
 */
function RecentCopy({
  copyStatus,
  onCopy,
}: {
  readonly copyStatus: string | undefined;
  readonly onCopy: (() => void) | undefined;
}) {
  return (
    <div className="recent-copy">
      <button
        type="button"
        className="recent-copy-button"
        aria-label="Copy recent runs"
        onMouseDown={keepScreenFocus}
        onClick={onCopy}
      >
        copy
      </button>
      {copyStatus !== undefined ? (
        <span className="recent-copy-status" role="status" data-copy-status={copyStatus}>
          {copyStatus}
        </span>
      ) : null}
    </div>
  );
}

/**
 * `clear`, or `clear recent?` with yes and no.
 *
 * Yes is the step that drops the stored finishes. No leaves them. A click
 * does not take focus, so the passage keeps the keyboard.
 */
function RecentClear({
  prompt,
  onAskClear,
  onConfirmClear,
  onCancelClear,
}: {
  readonly prompt: RecentClearPrompt;
  readonly onAskClear: (() => void) | undefined;
  readonly onConfirmClear: (() => void) | undefined;
  readonly onCancelClear: (() => void) | undefined;
}) {
  if (prompt === "confirm") {
    return (
      <div className="recent-clear" role="group" aria-label="Clear recent runs?">
        <span className="recent-clear-prompt">clear recent?</span>
        <button
          type="button"
          className="recent-clear-button"
          data-confirm="true"
          aria-label="Clear recent runs"
          onMouseDown={keepScreenFocus}
          onClick={onConfirmClear}
        >
          yes
        </button>
        <button
          type="button"
          className="recent-clear-button"
          aria-label="Keep recent runs"
          onMouseDown={keepScreenFocus}
          onClick={onCancelClear}
        >
          no
        </button>
      </div>
    );
  }
  return (
    <div className="recent-clear">
      <button
        type="button"
        className="recent-clear-button"
        aria-label="Clear recent runs"
        onMouseDown={keepScreenFocus}
        onClick={onAskClear}
      >
        clear
      </button>
    </div>
  );
}

/**
 * The words-per-minute sparkline for the finishes on screen.
 *
 * Oldest finish first. The visible line is the block characters. The
 * accessible name lists those words-per-minute figures, because the blocks
 * are a poor reading of the numbers. An empty list renders nothing.
 */
function RecentRunTrend({ runs }: { readonly runs: readonly RecentRun[] }) {
  const sparkline = recentRunWpmSparkline(runs);
  if (sparkline === "") {
    return null;
  }
  return (
    <p className="recent-trend" aria-label={formatRecentRunTrendLabel(runs)}>
      <span aria-hidden="true">
        trend · <span className="recent-trend-spark">{sparkline}</span>
      </span>
    </p>
  );
}

function keepScreenFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

function parseRecentRun(value: unknown): RecentRun | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const { id, language, wpm, accuracy, timestamp } = record;
  if (typeof language !== "string" || !isLanguage(language) || !isStoredId(id)) {
    return undefined;
  }
  if (!isStoredWpm(wpm) || !isStoredAccuracy(accuracy) || !isStoredTimestamp(timestamp)) {
    return undefined;
  }
  return { id, language, wpm, accuracy, timestamp };
}

function roundRecentRunWpm(wpm: number): number | undefined {
  if (!Number.isFinite(wpm) || wpm < 0) {
    return undefined;
  }
  const rounded = Math.round(wpm);
  if (!isStoredWpm(rounded)) {
    return undefined;
  }
  return rounded;
}

function roundRecentRunAccuracy(accuracy: number): number | undefined {
  if (!Number.isFinite(accuracy) || accuracy < 0) {
    return undefined;
  }
  const rounded = Math.round(accuracy);
  if (!isStoredAccuracy(rounded)) {
    return undefined;
  }
  return rounded;
}

function isStoredId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= MAX_RUN_ID_LENGTH &&
    value.trim() === value
  );
}

function isStoredWpm(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isStoredAccuracy(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 100;
}

function isStoredTimestamp(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    Number.isFinite(new Date(value).getTime())
  );
}

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}
