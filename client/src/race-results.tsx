/**
 * Terminal table for a finished multiplayer race.
 *
 * Rows come from the `race-results` frame, in the order the server sent.
 * A finisher shows place, name, time, words per minute, and accuracy. Time
 * is the race clock's label for `timeMs`. Words per minute and accuracy are
 * rounded to the nearest integer, the same way the live readout labels them.
 * A player who did not finish shows `dnf` in place of a place, and `--` for
 * the scores. The local player's row is the one whose `playerId` is this
 * socket's id.
 */

import type { RaceResultEntry } from "@code-racer/shared";
import { formatElapsed } from "./race-stats.js";

/** One player, ready for the race screen. */
export type ResultRow = FinishedResultRow | UnfinishedResultRow;

interface ResultRowBase {
  readonly playerId: string;
  readonly name: string;
  /** True when `playerId` is this socket. */
  readonly self: boolean;
}

/** A finisher. Labels match the live readout. */
export interface FinishedResultRow extends ResultRowBase {
  readonly finished: true;
  readonly place: number;
  readonly timeMs: number;
  readonly wpm: number;
  readonly accuracy: number;
  /** `timeMs`, floored to a tenth of a second. */
  readonly timeLabel: string;
  /** `wpm`, rounded to the nearest integer. */
  readonly wpmLabel: string;
  /** `accuracy`, rounded to the nearest percent, with a percent sign. */
  readonly accuracyLabel: string;
}

/** A player who had not finished when the race ended. */
export interface UnfinishedResultRow extends ResultRowBase {
  readonly finished: false;
}

/**
 * Display rows for `results`, in server order.
 *
 * `selfId` marks the local player. When it is omitted, no row is marked.
 */
export function resultRows(
  results: readonly RaceResultEntry[],
  selfId: string | undefined,
): readonly ResultRow[] {
  return results.map((entry) => {
    const self = selfId !== undefined && entry.playerId === selfId;
    if (!entry.finished) {
      return { playerId: entry.playerId, name: entry.name, finished: false, self };
    }
    return {
      playerId: entry.playerId,
      name: entry.name,
      finished: true,
      place: entry.place,
      timeMs: entry.timeMs,
      wpm: entry.wpm,
      accuracy: entry.accuracy,
      timeLabel: formatElapsed(entry.timeMs),
      wpmLabel: String(Math.round(entry.wpm)),
      accuracyLabel: `${Math.round(entry.accuracy)}%`,
      self,
    };
  });
}

/**
 * The places under the passage.
 *
 * Renders nothing before a race-results frame. An empty list is a race that
 * ended with nobody left in the room. A player who did not finish is a row.
 * When `onCopyStandings` is set, the section also offers copy standings.
 */
export function RaceResults({
  results,
  selfId,
  copyStatus,
  onCopyStandings,
}: {
  readonly results: readonly RaceResultEntry[] | undefined;
  readonly selfId: string | undefined;
  readonly copyStatus?: string | undefined;
  readonly onCopyStandings?: (() => void) | undefined;
}) {
  if (results === undefined) {
    return null;
  }
  const rows = resultRows(results, selfId);
  return (
    <section className="results" aria-label="Race results">
      <p className="results-label">results</p>
      {rows.length === 0 ? (
        <p className="results-empty">no finishes</p>
      ) : (
        <table className="results-table">
          <thead>
            <tr>
              <th scope="col">place</th>
              <th scope="col">player</th>
              <th scope="col">time</th>
              <th scope="col">wpm</th>
              <th scope="col">accuracy</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.playerId}
                data-self={row.self ? "true" : "false"}
                data-finished={row.finished ? "true" : "false"}
              >
                <td className="results-place">
                  <span className="results-mark" aria-hidden="true">
                    {row.self ? ">" : " "}
                  </span>
                  {row.finished ? row.place : "dnf"}
                </td>
                <td className="results-name">{row.name}</td>
                <td className="results-time">{row.finished ? row.timeLabel : "--"}</td>
                <td className="results-wpm">{row.finished ? row.wpmLabel : "--"}</td>
                <td className="results-accuracy">{row.finished ? row.accuracyLabel : "--"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {onCopyStandings !== undefined ? (
        <p className="copy-standings-row">
          <button
            type="button"
            className="copy-standings"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={onCopyStandings}
          >
            copy standings
          </button>
          {copyStatus !== undefined ? (
            <span
              className="copy-standings-status"
              role="status"
              data-copy-status={copyStatus}
            >
              {copyStatus}
            </span>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}
