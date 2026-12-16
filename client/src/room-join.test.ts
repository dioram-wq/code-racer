import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { draftRoomFromInvite } from "./room-invite.js";
import { RoomJoin, roomReadyWait, roomStartReady } from "./room-join.js";

const quiet = {
  roomId: undefined,
  name: undefined,
  pendingRoom: "",
  error: undefined,
  draftName: "guest",
  draftRoom: "",
  canStart: false,
  onDraftName: () => undefined,
  onDraftRoom: () => undefined,
  onJoin: () => undefined,
  onStart: () => undefined,
  onLeave: () => undefined,
};

describe("RoomJoin", () => {
  it("renders a name, a room, and join while the screen is not connected", () => {
    const html = render(createElement(RoomJoin, { ...quiet, mode: "form", draftRoom: "ab" }));

    expect(html).toContain('aria-label="Join a room"');
    expect(html).toContain('aria-label="Name"');
    expect(html).toContain('value="guest"');
    expect(html).toContain('aria-label="Room"');
    expect(html).toContain('value="ab"');
    expect(html).toContain("join");
    expect(html).not.toContain("start");
    expect(html).not.toContain("role=\"alert\"");
  });

  it("renders the room once joined, and start only before a snippet is known", () => {
    const html = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
      }),
    );

    expect(html).toContain("AB12 · Ada");
    expect(html).toContain("start");
    expect(html).toContain("leave");
    expect(html).not.toContain("join");

    const racing = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: false,
        error: "A race has already started in this room",
      }),
    );
    expect(racing).not.toContain(">start<");
    expect(racing).toContain("leave");
    expect(racing).toContain('role="alert"');
    expect(racing).toContain("A race has already started in this room");
  });

  it("shows the room id and a copy invite link command once joined", () => {
    const html = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: " ab12 ",
        name: "Ada",
        canStart: true,
        onCopyInvite: () => undefined,
      }),
    );

    expect(html).toContain(" ab12  · Ada");
    expect(html).toContain("?room=AB12");
    expect(html).toContain("copy invite link");
    expect(html).toContain('type="button"');
    expect(html).not.toContain('aria-label="Join a room"');
    expect(html).not.toContain(">join<");

    const copied = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        inviteStatus: "copied",
        onCopyInvite: () => undefined,
      }),
    );
    expect(copied).toContain('role="status"');
    expect(copied).toContain('data-invite-status="copied"');
    expect(copied).toContain("copied");
    expect(copied).toContain("?room=AB12");
  });

  it("keeps the invite command off the form, including a pre-filled room id", () => {
    const draft = draftRoomFromInvite("?room= ab12 ");
    expect(draft).toBe("AB12");

    const html = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "form",
        draftRoom: draft,
        onCopyInvite: () => undefined,
      }),
    );
    expect(html).toContain('aria-label="Join a room"');
    expect(html).toContain('value="AB12"');
    expect(html).toContain(">join<");
    expect(html).not.toContain("copy invite link");
    expect(html).not.toContain("?room=");

    const invalid = draftRoomFromInvite("?room=bad id");
    expect(invalid).toBe("");
    const blank = render(
      createElement(RoomJoin, { ...quiet, mode: "form", draftRoom: invalid }),
    );
    expect(blank).toContain('value=""');
    expect(blank).toContain(">join<");

    const joining = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joining",
        pendingRoom: "ab12",
        onCopyInvite: () => undefined,
      }),
    );
    expect(joining).toContain("joining AB12…");
    expect(joining).not.toContain("copy invite link");

    const unwritable = render(
      createElement(RoomJoin, { ...quiet, mode: "joined", roomId: "AB12", name: "Ada" }),
    );
    expect(unwritable).toContain("AB12 · Ada");
    expect(unwritable).not.toContain("copy invite link");
  });

  it("renders a joining line and a validation error on the form", () => {
    const joining = render(
      createElement(RoomJoin, { ...quiet, mode: "joining", pendingRoom: " ab12 " }),
    );
    expect(joining).toContain("joining AB12…");
    expect(joining).toContain("cancel");
    expect(joining).not.toContain(">join<");

    const invalid = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "form",
        error: "Room id must be 1 to 16 letters or digits",
      }),
    );
    expect(invalid).toContain('role="alert"');
    expect(invalid).toContain("Room id must be 1 to 16 letters or digits");
  });

  it("shows this player's ready mark and a command to switch it while the room is waiting", () => {
    const waiting = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
        onReady: () => undefined,
      }),
    );
    expect(waiting).toContain("AB12 · Ada");
    expect(waiting).toContain('data-ready="false"');
    expect(waiting).toContain(">not ready<");
    expect(waiting).toContain('aria-pressed="false"');
    expect(waiting).toContain(">ready<");
    expect(waiting).toContain(">start<");

    const marked = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
        ready: true,
        onReady: () => undefined,
      }),
    );
    expect(marked).toContain('data-ready="true"');
    expect(marked).toContain(">ready<");
    expect(marked).toContain('aria-pressed="true"');
    expect(marked).toContain(">not ready<");

    const racing = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: false,
        ready: true,
        onReady: () => undefined,
      }),
    );
    expect(racing).not.toContain("data-ready");
    expect(racing).not.toContain("aria-pressed");
    expect(racing).toContain("AB12 · Ada");
    expect(racing).toContain("leave");

    const form = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "form",
        onReady: () => undefined,
      }),
    );
    expect(form).not.toContain("data-ready");
    expect(form).toContain(">join<");
  });

  it("offers start for one player and waits until a full room is ready", () => {
    expect(roomStartReady([])).toBe(true);
    expect(roomStartReady([{ ready: true }])).toBe(true);
    expect(roomStartReady([{}])).toBe(true);
    expect(roomStartReady([{ ready: true }, {}])).toBe(false);
    expect(roomStartReady([{ ready: false }, { ready: true }])).toBe(false);
    expect(roomStartReady([{ ready: true }, { ready: true }, { ready: true }])).toBe(true);

    const waiting = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
        ready: true,
        readyToStart: false,
        onReady: () => undefined,
      }),
    );
    expect(waiting).toContain('data-ready="true"');
    expect(waiting).toContain('data-start="waiting"');
    expect(waiting).toContain("waiting for ready");
    expect(waiting).not.toContain(">start<");
    expect(waiting).toContain(">not ready<");

    const open = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
        readyToStart: true,
        onReady: () => undefined,
      }),
    );
    expect(open).toContain(">start<");
    expect(open).not.toContain("waiting for ready");
  });

  it("counts who is ready and names who is not, in join order", () => {
    expect(roomReadyWait([])).toBeUndefined();
    expect(roomReadyWait([{ name: "Ada", ready: true }])).toBeUndefined();
    expect(roomReadyWait([{ name: "Ada" }])).toBeUndefined();
    expect(
      roomReadyWait([
        { name: "Ada", ready: true },
        { name: "Bea", ready: true },
      ]),
    ).toBeUndefined();

    expect(
      roomReadyWait([
        { name: "Ada", ready: false },
        { name: "Bea (2)" },
        { name: "Cy", ready: true },
      ]),
    ).toEqual({
      ready: 1,
      total: 3,
      waiting: ["Ada", "Bea (2)"],
      label: "waiting for ready · 1/3 · Ada · Bea (2)",
    });

    const waiting = roomReadyWait([
      { name: "Ada", ready: true },
      { name: "Bea" },
    ]);
    expect(waiting).toEqual({
      ready: 1,
      total: 2,
      waiting: ["Bea"],
      label: "waiting for ready · 1/2 · Bea",
    });

    const html = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
        ready: true,
        readyToStart: false,
        readyWait: waiting,
        onReady: () => undefined,
      }),
    );
    expect(html).toContain('data-start="waiting"');
    expect(html).toContain('data-ready-count="1/2"');
    expect(html).toContain("waiting for ready · 1/2 · Bea");
    expect(html).not.toContain(">start<");

    const open = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: true,
        readyToStart: true,
        readyWait: waiting,
        onReady: () => undefined,
      }),
    );
    expect(open).toContain(">start<");
    expect(open).not.toContain("data-ready-count");
    expect(open).not.toContain("waiting for ready");

    const racing = render(
      createElement(RoomJoin, {
        ...quiet,
        mode: "joined",
        roomId: "AB12",
        name: "Ada",
        canStart: false,
        readyWait: waiting,
      }),
    );
    expect(racing).not.toContain("data-ready-count");
    expect(racing).not.toContain("waiting for ready");
  });
});

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}
