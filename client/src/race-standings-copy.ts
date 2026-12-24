/**
 * Copy a finished room race as a compact standings summary.
 *
 * The header names `code-racer` and the room, then the language when the
 * catalog has it. Each player is one line in finishing order: rank, display
 * name, and rounded words per minute and accuracy, or `dnf`. Copying writes
 * that text through the page clipboard. A missing writer, a writer that
 * cannot write, or a rejected write is `could not copy`. A successful write
 * is `copied`.
 */

import { isLanguage, type RaceResultEntry } from "@code-racer/shared";

/** Status after a successful clipboard write. */
export const RACE_STANDINGS_COPY_COPIED = "copied";

/** Status when the clipboard is missing or the write fails. */
export const RACE_STANDINGS_COPY_FAILED = "could not copy";

/** Copied, or why the standings could not be copied. */
export type RaceStandingsCopyStatus =
  | typeof RACE_STANDINGS_COPY_COPIED
  | typeof RACE_STANDINGS_COPY_FAILED;

/** A finished room race, before the summary is formatted. */
export interface RaceStandingsCopy {
  /** Room id from the join. Trimmed. Left out when it is blank. */
  readonly roomId?: string | undefined;
  /** Snippet language. Left out when the catalog does not have it. */
  readonly language?: string | undefined;
  /** Server finishing order: finishers, then anyone who did not finish. */
  readonly results: readonly RaceResultEntry[];
}

/** The slice of the clipboard this module writes. */
export interface RaceStandingsClipboard {
  writeText(text: string): Promise<void>;
}

/** Stored copy status, keyed to the standings list that was copied. */
export interface RaceStandingsCopyRecord {
  readonly key: string;
  readonly text: RaceStandingsCopyStatus;
}

/**
 * Header plus one line per player.
 *
 * Words per minute and accuracy are rounded to the nearest integer, the
 * same way the results table labels them. A language the catalog does not
 * have is left out. A blank room id is left out. A non-finite or negative
 * figure is treated as zero. An empty list says `no finishes`.
 */
export function formatRaceStandingsCopy(standings: RaceStandingsCopy): string {
  const header = ["code-racer"];
  const roomId = standings.roomId?.trim() ?? "";
  if (roomId.length > 0) {
    header.push(roomId);
  }
  const language = standings.language?.trim() ?? "";
  if (isLanguage(language)) {
    header.push(language);
  }
  const lines = [header.join(" · ")];
  if (standings.results.length === 0) {
    lines.push("no finishes");
    return lines.join("\n");
  }
  for (const entry of standings.results) {
    lines.push(formatStandingsLine(entry));
  }
  return lines.join("\n");
}

/**
 * True when finished room standings are on screen.
 *
 * `results` is the latest race-results list, including an empty list.
 * Typing, the countdown, a waiting room, and leaving hide the command.
 */
export function raceStandingsCopyVisible(
  results: readonly RaceResultEntry[] | undefined,
  inRoom: boolean,
): boolean {
  return inRoom && results !== undefined;
}

/**
 * Identity of the standings list currently on screen.
 *
 * A later list with a different room, player, place, or score is a new key,
 * so a stored copy status does not carry over.
 */
export function raceStandingsCopyKey(
  roomId: string | undefined,
  results: readonly RaceResultEntry[],
): string {
  const rows = results.map((entry) => {
    if (!entry.finished) {
      return `${entry.playerId}\t${entry.name}\tdnf`;
    }
    return `${entry.playerId}\t${entry.name}\t${entry.place}\t${entry.wpm}\t${entry.accuracy}`;
  });
  return `${roomId ?? ""}\n${rows.join("\n")}`;
}

/**
 * The status to show for the standings on screen.
 *
 * Hidden when the command is hidden, when nothing has been copied, or when
 * the stored key is from a different list.
 */
export function raceStandingsCopyStatus(
  stored: RaceStandingsCopyRecord | undefined,
  visible: boolean,
  key: string | undefined,
): RaceStandingsCopyStatus | undefined {
  if (!visible || stored === undefined || key === undefined || stored.key !== key) {
    return undefined;
  }
  return stored.text;
}

/**
 * Clipboard writer from a page navigator, or undefined when it cannot write.
 *
 * Matches the result-copy check: `writeText` has to be a function. The
 * returned writer calls that function on the clipboard object.
 */
export function raceStandingsClipboard(
  source:
    | {
        readonly clipboard?: {
          readonly writeText?: unknown;
        };
      }
    | undefined,
): RaceStandingsClipboard | undefined {
  const clipboard = source?.clipboard;
  const writeText = clipboard?.writeText;
  if (clipboard === undefined || typeof writeText !== "function") {
    return undefined;
  }
  return {
    writeText(text: string) {
      return Promise.resolve(
        (writeText as (value: string) => Promise<void> | void).call(clipboard, text),
      );
    },
  };
}

/**
 * Format `standings` and write it to `clipboard`.
 *
 * A missing clipboard, a `writeText` that is not a function, or a rejected
 * write returns `could not copy`. A resolved write returns `copied`.
 */
export async function copyRaceStandings(
  standings: RaceStandingsCopy,
  clipboard: RaceStandingsClipboard | undefined,
): Promise<RaceStandingsCopyStatus> {
  if (clipboard === undefined || typeof clipboard.writeText !== "function") {
    return RACE_STANDINGS_COPY_FAILED;
  }
  try {
    await clipboard.writeText(formatRaceStandingsCopy(standings));
    return RACE_STANDINGS_COPY_COPIED;
  } catch {
    return RACE_STANDINGS_COPY_FAILED;
  }
}

function formatStandingsLine(entry: RaceResultEntry): string {
  if (!entry.finished) {
    return `dnf · ${entry.name}`;
  }
  return `${entry.place} · ${entry.name} · ${roundedFigure(entry.wpm)} wpm · ${roundedFigure(entry.accuracy)}%`;
}

function roundedFigure(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.round(value);
}
