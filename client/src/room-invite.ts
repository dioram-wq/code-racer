/**
 * Invite links for a room the player is already in.
 *
 * A link is this page with `?room=<id>`. The id is trimmed and uppercased
 * with the same rules as a join. An id those rules reject is not a link.
 * Reading `?room=` fills the room field on the join form. It does not join:
 * the player still chooses a name and join.
 */

import { normalizeRoomId } from "@code-racer/shared";

/** Query parameter that carries the room id. */
export const ROOM_INVITE_PARAM = "room";

/** The page an invite link points at. The hash and any other query are dropped. */
export interface RoomInvitePage {
  readonly origin: string;
  readonly pathname: string;
}

/**
 * `?room=AB12` when `normalizeRoomId` accepts `roomId`.
 *
 * Undefined when the id is missing, blank, or not 1 to 16 letters or digits.
 */
export function roomInviteQuery(roomId: string): string | undefined {
  const id = normalizeRoomId(roomId);
  if (id === undefined) {
    return undefined;
  }
  const params = new URLSearchParams();
  params.set(ROOM_INVITE_PARAM, id);
  return `?${params.toString()}`;
}

/**
 * Absolute invite URL for this page and room.
 *
 * `https://host/path?room=AB12`. An origin without a scheme is not a link.
 * A blank path is `/`.
 */
export function roomInviteUrl(page: RoomInvitePage, roomId: string): string | undefined {
  const query = roomInviteQuery(roomId);
  if (query === undefined) {
    return undefined;
  }
  const origin = page.origin.trim().replace(/\/+$/, "");
  if (origin.length === 0 || !/^[a-z][a-z0-9+.-]*:/i.test(origin)) {
    return undefined;
  }
  return `${origin}${pagePath(page.pathname)}${query}`;
}

/**
 * Canonical room id from a page search string or an absolute invite URL.
 *
 * `?room= ab12 ` is `AB12`. A missing param, a blank value, or an id
 * `normalizeRoomId` rejects is undefined. Other params are ignored.
 * This does not join a room.
 */
export function roomIdFromInvite(value: string): string | undefined {
  const raw = readRoomParam(value);
  if (raw === undefined) {
    return undefined;
  }
  return normalizeRoomId(raw);
}

/**
 * Room field to show when the page opens.
 *
 * A valid `?room=` becomes the canonical id. Anything else leaves the field
 * empty. The name is untouched, and nothing is joined.
 */
export function draftRoomFromInvite(value: string): string {
  return roomIdFromInvite(value) ?? "";
}

function readRoomParam(value: string): string | undefined {
  const query = queryText(value);
  if (query === undefined) {
    return undefined;
  }
  const param = new URLSearchParams(query).get(ROOM_INVITE_PARAM);
  if (param === null) {
    return undefined;
  }
  return param;
}

function queryText(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return "";
  }
  const hash = trimmed.indexOf("#");
  const hashless = hash === -1 ? trimmed : trimmed.slice(0, hash);
  if (/^[a-z][a-z0-9+.-]*:/i.test(hashless)) {
    try {
      return new URL(hashless).search.replace(/^\?/, "");
    } catch {
      // Not an absolute URL. Read a `?room=` query below.
    }
  }
  const queryStart = hashless.indexOf("?");
  return queryStart === -1 ? hashless : hashless.slice(queryStart + 1);
}

function pagePath(pathname: string): string {
  const trimmed = pathname.trim();
  if (trimmed.length === 0) {
    return "/";
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}
