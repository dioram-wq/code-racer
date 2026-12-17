import { MAX_PLAYER_NAME_LENGTH } from "@code-racer/shared";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROOM_DRAFT_NAME,
  loadRoomName,
  parseRoomName,
  ROOM_NAME_KEY,
  saveRoomName,
  serializeRoomName,
  type RoomNameStore,
} from "./room-name.js";

function memoryStore(initial: string | null): RoomNameStore & { value(): string | null } {
  let raw = initial;
  return {
    value() {
      return raw;
    },
    getItem(key) {
      if (key !== ROOM_NAME_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      return raw;
    },
    setItem(key, value) {
      if (key !== ROOM_NAME_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      raw = value;
    },
  };
}

describe("parseRoomName", () => {
  it("treats a missing or unreadable value as guest", () => {
    expect(parseRoomName(null)).toBe(DEFAULT_ROOM_DRAFT_NAME);
    expect(parseRoomName("")).toBe("guest");
    expect(parseRoomName("   ")).toBe("guest");
    for (const raw of ["nope", "{", "null", "[]", "42", "{}", '"Ada', "true"]) {
      expect(parseRoomName(raw)).toBe("guest");
    }
  });

  it("trims a stored name and turns a blank one into player", () => {
    expect(parseRoomName('"Ada"')).toBe("Ada");
    expect(parseRoomName('"  Ada  "')).toBe("Ada");
    expect(parseRoomName('""')).toBe("player");
    expect(parseRoomName('"   "')).toBe("player");
    expect(parseRoomName('"Ada (2)"')).toBe("Ada (2)");
    expect(parseRoomName(`"${"a".repeat(MAX_PLAYER_NAME_LENGTH)}"`)).toBe("a".repeat(24));
  });

  it("rejects a name a join would reject", () => {
    expect(parseRoomName(`"${"a".repeat(MAX_PLAYER_NAME_LENGTH + 1)}"`)).toBe("guest");
  });
});

describe("saveRoomName", () => {
  it("writes the name a join sends and reads it back", () => {
    const store = memoryStore(null);

    expect(loadRoomName(store)).toBe("guest");
    expect(store.value()).toBeNull();

    expect(saveRoomName(store, "  Bea  ")).toBe("Bea");
    expect(store.value()).toBe('"Bea"');
    expect(serializeRoomName("  Bea  ")).toBe('"Bea"');
    expect(loadRoomName(store)).toBe("Bea");
  });

  it("stores a blank field as player and does not write a name that is too long", () => {
    const store = memoryStore('"Ada"');

    expect(saveRoomName(store, "   ")).toBe("player");
    expect(store.value()).toBe('"player"');

    expect(saveRoomName(store, "a".repeat(MAX_PLAYER_NAME_LENGTH + 1))).toBeUndefined();
    expect(store.value()).toBe('"player"');
    expect(serializeRoomName("a".repeat(25))).toBeUndefined();
  });

  it("keeps guest when the read throws and lets a failed write throw", () => {
    const broken: RoomNameStore = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("full");
      },
    };

    expect(loadRoomName(broken)).toBe("guest");
    expect(() => saveRoomName(broken, "Ada")).toThrow("full");
  });
});
