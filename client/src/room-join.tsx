/**
 * The room row on the race screen: a name and a room id, then the joined
 * room. Once joined, the row shows that room id and a command that copies
 * an invite link (`?room=<id>`). While the room is waiting, it also shows
 * whether this player is ready and a command to switch that mark. Start is
 * offered when fewer than two players are listed, or when every player is
 * ready. Otherwise the row says it is waiting for ready. The socket lives
 * in `useRoomConnection`. This component only renders.
 */

/**
 * Whether the room row should offer start.
 *
 * One player can still ask. The server answers that another player is
 * needed. Two or more players have to be ready first.
 */
export function roomStartReady(players: readonly { readonly ready?: boolean }[]): boolean {
  if (players.length < 2) {
    return true;
  }
  return players.every((player) => player.ready === true);
}

import type { MouseEvent } from "react";
import { normalizeRoomId } from "@code-racer/shared";
import { roomInviteQuery } from "./room-invite.js";

export type RoomJoinMode = "form" | "joining" | "joined";

export function RoomJoin({
  mode,
  roomId,
  name,
  pendingRoom,
  error,
  draftName,
  draftRoom,
  canStart,
  onDraftName,
  onDraftRoom,
  onJoin,
  onStart,
  onLeave,
  inviteStatus,
  onCopyInvite,
  ready,
  onReady,
  readyToStart,
}: {
  readonly mode: RoomJoinMode;
  readonly roomId: string | undefined;
  readonly name: string | undefined;
  readonly pendingRoom: string;
  readonly error: string | undefined;
  readonly draftName: string;
  readonly draftRoom: string;
  readonly canStart: boolean;
  readonly onDraftName: (value: string) => void;
  readonly onDraftRoom: (value: string) => void;
  readonly onJoin: () => void;
  readonly onStart: () => void;
  readonly onLeave: () => void;
  /** "copied", or why the invite link could not be copied. Absent until a copy is attempted. */
  readonly inviteStatus?: string | undefined;
  /** Copies the invite link. Absent until the screen can write one. */
  readonly onCopyInvite?: () => void;
  /** This player's mark. Absent is not ready. Shown with `onReady` while waiting. */
  readonly ready?: boolean | undefined;
  /** Switches this player's ready mark. Absent until the room is waiting. */
  readonly onReady?: (() => void) | undefined;
  /**
   * False while two or more players are waiting and someone is not ready.
   * Absent means start can be offered.
   */
  readonly readyToStart?: boolean | undefined;
}) {
  const joining = normalizeRoomId(pendingRoom) ?? pendingRoom.trim();
  const invite = mode === "joined" && roomId !== undefined ? roomInviteQuery(roomId) : undefined;
  const showReady = mode === "joined" && canStart && onReady !== undefined;
  const readyMark = ready === true;
  const offerStart = canStart && readyToStart !== false;
  return (
    <div className="room-panel">
      {mode === "joined" ? (
        <div className="room-row" aria-label="Room">
          <span className="room-label">room</span>
          <span className="room-status">
            {roomId} · {name}
          </span>
          {showReady ? (
            <span className="room-ready" data-ready={readyMark ? "true" : "false"}>
              {readyMark ? "ready" : "not ready"}
            </span>
          ) : null}
          {invite !== undefined && onCopyInvite !== undefined ? (
            <>
              <span className="room-invite">{invite}</span>
              <button
                type="button"
                className="room-action"
                onMouseDown={keepFocus}
                onClick={onCopyInvite}
              >
                copy invite link
              </button>
              {inviteStatus !== undefined ? (
                <span className="room-invite" role="status" data-invite-status={inviteStatus}>
                  {inviteStatus}
                </span>
              ) : null}
            </>
          ) : null}
          {showReady ? (
            <button
              type="button"
              className="room-action"
              aria-pressed={readyMark}
              onMouseDown={keepFocus}
              onClick={onReady}
            >
              {readyMark ? "not ready" : "ready"}
            </button>
          ) : null}
          {offerStart ? (
            <button type="button" className="room-action" onMouseDown={keepFocus} onClick={onStart}>
              start
            </button>
          ) : null}
          {canStart && !offerStart ? (
            <span className="room-wait" data-start="waiting">
              waiting for ready
            </span>
          ) : null}
          <button type="button" className="room-action" onMouseDown={keepFocus} onClick={onLeave}>
            leave
          </button>
        </div>
      ) : null}
      {mode === "joining" ? (
        <div className="room-row" aria-label="Joining a room">
          <span className="room-label">room</span>
          <span className="room-status">joining {joining}…</span>
          <button type="button" className="room-action" onMouseDown={keepFocus} onClick={onLeave}>
            cancel
          </button>
        </div>
      ) : null}
      {mode === "form" ? (
        <form
          className="room-row"
          aria-label="Join a room"
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            onJoin();
          }}
        >
          <span className="room-label">room</span>
          <input
            className="room-field room-name"
            aria-label="Name"
            name="name"
            value={draftName}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            maxLength={24}
            onChange={(event) => {
              onDraftName(event.target.value);
            }}
          />
          <input
            className="room-field"
            aria-label="Room"
            name="room"
            value={draftRoom}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            maxLength={16}
            onChange={(event) => {
              onDraftRoom(event.target.value);
            }}
          />
          <button type="submit" className="room-action">
            join
          </button>
        </form>
      ) : null}
      {error !== undefined ? (
        <p className="room-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function keepFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}
