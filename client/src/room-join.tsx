/**
 * The room row on the race screen: a name and a room id, then the joined
 * room. Once joined, the row shows that room id and a command that copies
 * an invite link (`?room=<id>`). The socket lives in `useRoomConnection`.
 * This component only renders.
 */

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
}) {
  const joining = normalizeRoomId(pendingRoom) ?? pendingRoom.trim();
  const invite = mode === "joined" && roomId !== undefined ? roomInviteQuery(roomId) : undefined;
  return (
    <div className="room-panel">
      {mode === "joined" ? (
        <div className="room-row" aria-label="Room">
          <span className="room-label">room</span>
          <span className="room-status">
            {roomId} · {name}
          </span>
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
          {canStart ? (
            <button type="button" className="room-action" onMouseDown={keepFocus} onClick={onStart}>
              start
            </button>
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
