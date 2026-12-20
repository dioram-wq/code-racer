/**
 * JSON messages for a multiplayer room.
 *
 * The client sends `join`, `leave`, `start`, `ready`, and `progress`. A start
 * may name a catalog language; leaving it off asks for any language. A join may
 * include a player id the client already knows; otherwise the server assigns
 * one. The server broadcasts `players` to the sockets still in the room when
 * membership changes, and again when a player marks ready or not ready. A
 * player who has marked ready is listed with `ready: true`. The field is
 * absent until then. Joining starts not ready. A race starts only when every
 * player is ready, and that start clears the marks. The server broadcasts
 * `race-start` (a snippet and the instant typing begins) when a race is
 * started. While that race is running, each
 * accepted `progress` report is broadcast to the same sockets. A player who
 * joins during the countdown or the race receives that `race-start` and one
 * `progress` frame for each accepted position, on their socket only. When
 * the race ends, the server broadcasts `race-results` (finishing order, time,
 * words per minute, and accuracy, then anyone still in the room who did not
 * finish) and the room can start another race. The server sends `error` only
 * to the socket that sent a message it cannot apply.
 *
 * Room ids are 1 to 16 letters or digits, matched without case. Typed ids may
 * use every digit, including characters a generated room code leaves out.
 * Player names are trimmed and limited so a broadcast stays small. A blank
 * name becomes "player". The room stores a name that is already taken with a
 * suffix such as " (2)". A supplied player id is 1 to 64 letters, digits, or
 * hyphens, with its case preserved.
 */

import { isLanguage, LANGUAGES, type Language, type Snippet } from "./snippets.js";

/** Longest room id accepted by `normalizeRoomId`, after trimming. */
export const MAX_ROOM_ID_LENGTH = 16;

/** Longest player name accepted by `normalizePlayerName`, after trimming. */
export const MAX_PLAYER_NAME_LENGTH = 24;

/** Display name used when a join leaves the name blank. */
export const DEFAULT_PLAYER_NAME = "player";

/** Longest player id accepted by `normalizePlayerId`, after trimming. A UUID fits. */
export const MAX_PLAYER_ID_LENGTH = 64;

/** Canonical room id: uppercase letters and digits, within the length cap. */
export const ROOM_ID_PATTERN = new RegExp(`^[A-Z0-9]{1,${MAX_ROOM_ID_LENGTH}}$`);

/** Player id a client may send with a join. Case is preserved. */
export const PLAYER_ID_PATTERN = new RegExp(`^[A-Za-z0-9-]{1,${MAX_PLAYER_ID_LENGTH}}$`);

/** Client → server. */
export type ClientRoomMessage =
  | JoinRoomMessage
  | LeaveRoomMessage
  | StartRaceMessage
  | SetReadyMessage
  | ReportProgressMessage;

export interface JoinRoomMessage {
  readonly type: "join";
  /** Canonical room id from `normalizeRoomId`. */
  readonly roomId: string;
  /** Display name from `playerNameBase`. The room may append a suffix. */
  readonly name: string;
  /**
   * Id from `normalizePlayerId` when the client supplied one.
   * Absent when the server should assign an id.
   */
  readonly playerId?: string;
}

export interface LeaveRoomMessage {
  readonly type: "leave";
}

/**
 * Asks the server to start a race in the socket's current room.
 *
 * `language`, when set, is a catalog language. The server picks the snippet
 * from that language. Absent means any language in the catalog.
 */
export interface StartRaceMessage {
  readonly type: "start";
  readonly language?: Language;
}

/**
 * Marks this socket ready or not ready.
 *
 * The server answers with a `players` broadcast. A race starts only when
 * every player in the room is ready, and that start clears the marks.
 */
export interface SetReadyMessage {
  readonly type: "ready";
  readonly ready: boolean;
}

/**
 * How far this player has typed. `position` counts characters in the snippet,
 * from 0 through `snippet.code.length`. `errors`, when present, is how many
 * incorrect insertions they have made. A backspace does not reduce it.
 */
export interface ReportProgressMessage {
  readonly type: "progress";
  readonly position: number;
  /**
   * Incorrect insertions, including ones later deleted.
   * Absent when the client did not send a count.
   */
  readonly errors?: number;
}

/**
 * One player in a `players` broadcast. The server assigns `id`.
 *
 * `ready` is true after that player marks ready. It is absent when they
 * have not, including a player who just joined.
 */
export interface RoomPlayer {
  readonly id: string;
  readonly name: string;
  readonly ready?: boolean;
}

/** Server → client. */
export type ServerRoomMessage =
  | PlayersRoomMessage
  | RaceStartRoomMessage
  | ProgressRoomMessage
  | RaceResultsRoomMessage
  | ErrorRoomMessage;

export interface PlayersRoomMessage {
  readonly type: "players";
  readonly roomId: string;
  readonly players: readonly RoomPlayer[];
}

/**
 * Sent to every socket in the room when a race starts.
 * `startsAt` is Unix time in milliseconds. Typing begins at that instant.
 */
export interface RaceStartRoomMessage {
  readonly type: "race-start";
  readonly roomId: string;
  readonly snippet: Snippet;
  readonly startsAt: number;
}

/**
 * Sent to every socket in the room when one player's position is accepted.
 * `finished` is true when `position` is the length of the race snippet.
 */
export interface ProgressRoomMessage {
  readonly type: "progress";
  readonly roomId: string;
  readonly playerId: string;
  readonly position: number;
  readonly finished: boolean;
}

/**
 * One player in a `race-results` broadcast.
 *
 * Finishers come first, in finishing order. A player still in the room who
 * had not finished when the time limit ended the race follows them, with
 * `finished` false. A player who left is omitted.
 */
export type RaceResultEntry = FinishedRaceResult | UnfinishedRaceResult;

/**
 * A player who reached the end of the snippet.
 *
 * `place` is 1 for the first player to finish. `timeMs` is how long after
 * `startsAt` that finish was accepted. `wpm` is the shared words-per-minute
 * figure for the whole snippet over that time. `accuracy` is the shared
 * accuracy figure: the snippet length over that length plus the incorrect
 * insertions this player reported. Neither figure is rounded.
 */
export interface FinishedRaceResult {
  readonly playerId: string;
  readonly name: string;
  readonly finished: true;
  readonly place: number;
  readonly timeMs: number;
  readonly wpm: number;
  readonly accuracy: number;
}

/**
 * A player still in the room when the time limit ended the race.
 *
 * They have no place, time, or score. The race screen shows them as dnf.
 */
export interface UnfinishedRaceResult {
  readonly playerId: string;
  readonly name: string;
  readonly finished: false;
}

/**
 * Sent to every socket still in the room when the race ends.
 *
 * `results` lists finishers, then anyone still in the room who had not
 * finished. An empty list means the race ended with nobody left in the room.
 * The room is waiting after this frame.
 */
export interface RaceResultsRoomMessage {
  readonly type: "race-results";
  readonly roomId: string;
  readonly results: readonly RaceResultEntry[];
}

export type RoomErrorCode =
  | "malformed"
  | "invalid-room"
  | "invalid-player"
  | "already-joined"
  | "not-in-room"
  | "not-enough-players"
  | "not-ready"
  | "race-in-progress"
  | "race-not-running"
  | "invalid-progress";

export interface ErrorRoomMessage {
  readonly type: "error";
  readonly code: RoomErrorCode;
  readonly message: string;
}

export type ParseClientRoomMessageResult =
  | { readonly ok: true; readonly message: ClientRoomMessage }
  | { readonly ok: false; readonly error: ErrorRoomMessage };

/** Why a room id was rejected. Shared by the registry and the socket. */
export function roomIdErrorMessage(): string {
  return `Room id must be 1 to ${MAX_ROOM_ID_LENGTH} letters or digits`;
}

/** Why a player name was rejected. Shared by the registry and the socket. */
export function playerNameErrorMessage(): string {
  return `Player name must be at most ${MAX_PLAYER_NAME_LENGTH} characters`;
}

/** Why a client-supplied player id was rejected. */
export function playerIdErrorMessage(): string {
  return `Player id must be 1 to ${MAX_PLAYER_ID_LENGTH} letters, digits, or hyphens`;
}

/** Why a start language was rejected. Absent still means any catalog language. */
export function startLanguageErrorMessage(): string {
  const listed = LANGUAGES.join(", ").replace(/, ([^,]+)$/, ", or $1");
  return `Start language must be ${listed}`;
}

/**
 * Trims and uppercases a room id. Returns undefined when the id is missing
 * or not 1 to 16 letters or digits.
 */
export function normalizeRoomId(roomId: string): string | undefined {
  if (typeof roomId !== "string") {
    return undefined;
  }
  const normalized = roomId.trim().toUpperCase();
  if (!ROOM_ID_PATTERN.test(normalized)) {
    return undefined;
  }
  return normalized;
}

/**
 * Trims a display name. Returns undefined when it is missing, empty, or
 * longer than `MAX_PLAYER_NAME_LENGTH`.
 */
export function normalizePlayerName(name: string): string | undefined {
  if (typeof name !== "string") {
    return undefined;
  }
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PLAYER_NAME_LENGTH) {
    return undefined;
  }
  return trimmed;
}

/**
 * The name a join starts from.
 *
 * Same as `normalizePlayerName`, except a blank name becomes
 * `DEFAULT_PLAYER_NAME`. A name longer than the cap is still rejected.
 * The room may then change it with `uniquePlayerName`.
 */
export function playerNameBase(name: string): string | undefined {
  const normalized = normalizePlayerName(name);
  if (normalized !== undefined) {
    return normalized;
  }
  if (typeof name !== "string" || name.trim().length > 0) {
    return undefined;
  }
  return DEFAULT_PLAYER_NAME;
}

/**
 * A display name that is not already in `taken`.
 *
 * The first player keeps `name`. The next copy is `name (2)`, then
 * `name (3)`. The suffix stays inside `MAX_PLAYER_NAME_LENGTH` by shortening
 * the front of the name. Matching is exact, after the name has been trimmed.
 */
export function uniquePlayerName(name: string, taken: readonly string[]): string {
  const trimmed = name.trim();
  const base =
    trimmed.length === 0 ? DEFAULT_PLAYER_NAME : trimmed.slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!taken.includes(base)) {
    return base;
  }
  const limit = taken.length + 2;
  for (let n = 2; n <= limit; n += 1) {
    const candidate = playerNameWithSuffix(base, n);
    if (!taken.includes(candidate)) {
      return candidate;
    }
  }
  return playerNameWithSuffix(base, limit + 1);
}

function playerNameWithSuffix(base: string, n: number): string {
  const suffix = ` (${n})`;
  const room = MAX_PLAYER_NAME_LENGTH - suffix.length;
  if (room < 1) {
    return suffix.slice(-MAX_PLAYER_NAME_LENGTH);
  }
  const head = base.slice(0, room).trimEnd();
  const stem = head.length > 0 ? head : DEFAULT_PLAYER_NAME.slice(0, room);
  return `${stem}${suffix}`;
}

/**
 * Trims a client-supplied player id. Returns undefined when it is missing
 * or not 1 to 64 letters, digits, or hyphens. Case is preserved.
 */
export function normalizePlayerId(playerId: string): string | undefined {
  if (typeof playerId !== "string") {
    return undefined;
  }
  const trimmed = playerId.trim();
  if (!PLAYER_ID_PATTERN.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Reads one client payload. A successful `join` carries the canonical room
 * id and the base name from `playerNameBase`, plus a player id when the
 * client sent one that `normalizePlayerId` accepts. A successful `start`
 * carries `language` when the client sent one that `isLanguage` accepts.
 * Leaving it off means any catalog language. A successful `ready` carries a
 * boolean. A successful `progress` carries a non-negative integer position,
 * and `errors` when the client sent a non-negative integer count of
 * incorrect insertions. Extra fields are ignored.
 */
export function parseClientRoomMessage(raw: string): ParseClientRoomMessageResult {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return malformed("Expected JSON");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return malformed("Expected a JSON object");
  }

  const record = value as Record<string, unknown>;
  if (record.type === "leave") {
    return { ok: true, message: { type: "leave" } };
  }
  if (record.type === "start") {
    return parseStart(record);
  }
  if (record.type === "progress") {
    return parseProgress(record);
  }
  if (record.type === "ready") {
    return parseReady(record);
  }
  if (record.type !== "join") {
    return malformed("Expected type join, leave, start, progress, or ready");
  }
  if (typeof record.roomId !== "string" || typeof record.name !== "string") {
    return malformed("Join requires roomId and name strings");
  }

  const roomId = normalizeRoomId(record.roomId);
  if (roomId === undefined) {
    return {
      ok: false,
      error: { type: "error", code: "invalid-room", message: roomIdErrorMessage() },
    };
  }
  const name = playerNameBase(record.name);
  if (name === undefined) {
    return {
      ok: false,
      error: { type: "error", code: "invalid-player", message: playerNameErrorMessage() },
    };
  }
  const playerId = readJoinPlayerId(record.playerId);
  if (!playerId.ok) {
    return playerId.failure;
  }
  if (playerId.value === undefined) {
    return { ok: true, message: { type: "join", roomId, name } };
  }
  return { ok: true, message: { type: "join", roomId, name, playerId: playerId.value } };
}

type JoinPlayerIdResult =
  | { readonly ok: true; readonly value: string | undefined }
  | { readonly ok: false; readonly failure: ParseClientRoomMessageResult };

function readJoinPlayerId(value: unknown): JoinPlayerIdResult {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (typeof value !== "string") {
    return { ok: false, failure: malformed("Join playerId must be a string") };
  }
  const playerId = normalizePlayerId(value);
  if (playerId === undefined) {
    return {
      ok: false,
      failure: { ok: false, error: { type: "error", code: "invalid-player", message: playerIdErrorMessage() } },
    };
  }
  return { ok: true, value: playerId };
}

function parseStart(record: Record<string, unknown>): ParseClientRoomMessageResult {
  if (record.language === undefined) {
    return { ok: true, message: { type: "start" } };
  }
  if (typeof record.language !== "string" || !isLanguage(record.language)) {
    return malformed(startLanguageErrorMessage());
  }
  return { ok: true, message: { type: "start", language: record.language } };
}

function parseReady(record: Record<string, unknown>): ParseClientRoomMessageResult {
  if (typeof record.ready !== "boolean") {
    return malformed("Ready requires a boolean");
  }
  return { ok: true, message: { type: "ready", ready: record.ready } };
}

function parseProgress(record: Record<string, unknown>): ParseClientRoomMessageResult {
  const position = record.position;
  if (typeof position !== "number" || !Number.isSafeInteger(position) || position < 0) {
    return malformed("Progress requires a non-negative integer position");
  }
  if (record.errors === undefined) {
    return { ok: true, message: { type: "progress", position } };
  }
  if (
    typeof record.errors !== "number" ||
    !Number.isSafeInteger(record.errors) ||
    record.errors < 0
  ) {
    return malformed("Progress errors must be a non-negative integer");
  }
  return { ok: true, message: { type: "progress", position, errors: record.errors } };
}

function malformed(message: string): ParseClientRoomMessageResult {
  return { ok: false, error: { type: "error", code: "malformed", message } };
}
