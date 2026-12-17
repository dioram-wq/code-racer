/**
 * The last room display name, kept in the browser.
 *
 * The join form starts with this name. The caller writes it once the room
 * has listed this player. The stored name is the one a join sends: trimmed,
 * and a blank field becomes player. A suffix the room adds later is not
 * stored, because that suffix belongs to one room. A missing, blank, or
 * unreadable value, or a name a join would reject, is guest.
 */

import { playerNameBase } from "@code-racer/shared";

/**
 * Storage key. The suffix is the shape: one JSON string, the display name.
 * A later shape can use a new key.
 */
export const ROOM_NAME_KEY = "code-racer.room-name.v1";

/** Name field when nothing usable is stored. */
export const DEFAULT_ROOM_DRAFT_NAME = "guest";

/** The slice of local storage this module reads and writes. */
export interface RoomNameStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Read a display name from a stored JSON string.
 *
 * `null`, blank text, JSON that is not a string, and a name
 * `playerNameBase` rejects are guest. A usable name is that base: trimmed,
 * with a blank string stored as player.
 */
export function parseRoomName(raw: string | null): string {
  if (raw === null || raw.trim() === "") {
    return DEFAULT_ROOM_DRAFT_NAME;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_ROOM_DRAFT_NAME;
  }
  if (typeof parsed !== "string") {
    return DEFAULT_ROOM_DRAFT_NAME;
  }
  return playerNameBase(parsed) ?? DEFAULT_ROOM_DRAFT_NAME;
}

/**
 * JSON for `name` when a join can send it.
 *
 * Undefined when `playerNameBase` rejects the name. A blank name is the
 * JSON string player.
 */
export function serializeRoomName(name: string): string | undefined {
  const stored = playerNameBase(name);
  if (stored === undefined) {
    return undefined;
  }
  return JSON.stringify(stored);
}

/** Name in `store`, or guest when the read throws or the value is unusable. */
export function loadRoomName(store: RoomNameStore): string {
  try {
    return parseRoomName(store.getItem(ROOM_NAME_KEY));
  } catch {
    return DEFAULT_ROOM_DRAFT_NAME;
  }
}

/**
 * Remember `name` when a join can send it.
 *
 * Returns the stored name. Undefined when the name cannot be sent, and
 * nothing is written. A write that throws leaves the store unchanged and
 * still throws, so the caller can join without the memory.
 */
export function saveRoomName(store: RoomNameStore, name: string): string | undefined {
  const serialized = serializeRoomName(name);
  if (serialized === undefined) {
    return undefined;
  }
  store.setItem(ROOM_NAME_KEY, serialized);
  return parseRoomName(serialized);
}
