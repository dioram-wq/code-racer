import { describe, expect, it } from "vitest";
import {
  draftRoomFromInvite,
  roomIdFromInvite,
  roomInviteQuery,
  roomInviteUrl,
} from "./room-invite.js";

describe("room invite link", () => {
  it("builds ?room= from a trimmed, uppercased id and rejects the rest", () => {
    expect(roomInviteQuery(" ab12 ")).toBe("?room=AB12");
    expect(roomInviteQuery("o0")).toBe("?room=O0");
    expect(roomInviteQuery("0")).toBe("?room=0");
    expect(roomInviteQuery("1Il")).toBe("?room=1IL");
    expect(roomInviteQuery("a".repeat(16))).toBe(`?room=${"A".repeat(16)}`);

    expect(roomInviteQuery("a".repeat(17))).toBeUndefined();
    expect(roomInviteQuery("ab-12")).toBeUndefined();
    expect(roomInviteQuery("bad id")).toBeUndefined();
    expect(roomInviteQuery("")).toBeUndefined();
    expect(roomInviteQuery("   ")).toBeUndefined();
  });

  it("builds an absolute page URL and drops a bad origin or id", () => {
    expect(roomInviteUrl({ origin: "https://game.example", pathname: "/play" }, " ab12 ")).toBe(
      "https://game.example/play?room=AB12",
    );
    expect(roomInviteUrl({ origin: "https://game.example/", pathname: "/" }, "AB12")).toBe(
      "https://game.example/?room=AB12",
    );
    expect(roomInviteUrl({ origin: "http://localhost:5173", pathname: "" }, "ab12")).toBe(
      "http://localhost:5173/?room=AB12",
    );
    expect(roomInviteUrl({ origin: "http://localhost:5173", pathname: "play" }, "ab12")).toBe(
      "http://localhost:5173/play?room=AB12",
    );
    expect(roomInviteUrl({ origin: "https://game.example", pathname: "/race/" }, "ab12")).toBe(
      "https://game.example/race/?room=AB12",
    );

    expect(roomInviteUrl({ origin: "", pathname: "/" }, "AB12")).toBeUndefined();
    expect(roomInviteUrl({ origin: "   ", pathname: "/" }, "AB12")).toBeUndefined();
    expect(roomInviteUrl({ origin: "localhost", pathname: "/" }, "AB12")).toBeUndefined();
    expect(roomInviteUrl({ origin: "https://game.example", pathname: "/play" }, "bad id")).toBe(
      undefined,
    );
  });

  it("reads a canonical room id from a search string or an absolute URL", () => {
    expect(roomIdFromInvite("?room= ab12 ")).toBe("AB12");
    expect(roomIdFromInvite("?room=%20ab12%20")).toBe("AB12");
    expect(roomIdFromInvite("?room=o0")).toBe("O0");
    expect(roomIdFromInvite(`?room=${"a".repeat(16)}`)).toBe("A".repeat(16));
    expect(roomIdFromInvite("?room=ab12&name=Ada")).toBe("AB12");
    expect(roomIdFromInvite("?name=Ada&room=ab12")).toBe("AB12");
    expect(roomIdFromInvite("?room=AB12&room=ZZ")).toBe("AB12");
    expect(roomIdFromInvite(" room=ab12 ")).toBe("AB12");
    expect(roomIdFromInvite("/play?room=ab12")).toBe("AB12");
    expect(roomIdFromInvite("?room=ab12#section")).toBe("AB12");
    expect(roomIdFromInvite("https://game.example/play?room=ab12")).toBe("AB12");
    expect(roomIdFromInvite("https://game.example/play?room=ab12#top")).toBe("AB12");
    expect(roomIdFromInvite("https://game.example/play?lang=ts&room=%20o0%20#x")).toBe("O0");

    expect(roomIdFromInvite(`?room=${"a".repeat(17)}`)).toBeUndefined();
    expect(roomIdFromInvite("?room=")).toBeUndefined();
    expect(roomIdFromInvite("?room=%20%20")).toBeUndefined();
    expect(roomIdFromInvite("?room=ab-12")).toBeUndefined();
    expect(roomIdFromInvite("?room=bad%20id")).toBeUndefined();
    expect(roomIdFromInvite("?room=bad+id")).toBeUndefined();
    expect(roomIdFromInvite("?ROOM=ab12")).toBeUndefined();
    expect(roomIdFromInvite("?lang=ts")).toBeUndefined();
    expect(roomIdFromInvite("")).toBeUndefined();
    expect(roomIdFromInvite("   ")).toBeUndefined();
    expect(roomIdFromInvite("#room=ab12")).toBeUndefined();
    expect(roomIdFromInvite("https://game.example/play")).toBeUndefined();
    expect(roomIdFromInvite("not a url")).toBeUndefined();
  });

  it("pre-fills the canonical id and leaves an invalid link blank", () => {
    expect(draftRoomFromInvite("?room= ab12 ")).toBe("AB12");
    expect(draftRoomFromInvite("https://game.example/?room=o0")).toBe("O0");
    expect(draftRoomFromInvite("?room=ab12&name=Ada")).toBe("AB12");

    expect(draftRoomFromInvite("?room=bad id")).toBe("");
    expect(draftRoomFromInvite("?room=ab-12")).toBe("");
    expect(draftRoomFromInvite("?name=Ada")).toBe("");
    expect(draftRoomFromInvite("")).toBe("");
  });
});
