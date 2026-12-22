import {
  calculateAccuracy,
  calculateWpm,
  getSnippet,
  pickSnippet,
  startLanguageErrorMessage,
  type Language,
  type Snippet,
} from "@code-racer/shared";
import { describe, expect, it } from "vitest";
import {
  MIN_RACE_PLAYERS,
  RACE_COUNTDOWN_MS,
  RACE_LIMIT_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type PickRoomSnippetOptions,
  type Player,
  RoomRegistryError,
  createRoomRegistry,
  type RoomRegistry,
} from "./rooms.js";

const ada: Player = { id: "ada", name: "Ada" };
const bea: Player = { id: "bea", name: "Bea" };

describe("createRoomRegistry", () => {
  it("opens a room with a short code and the first player", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create({ id: "  ada  ", name: "  Ada Lovelace  " });

    expect(ROOM_CODE_ALPHABET).toBe("ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
    expect(room.code).toBe("A".repeat(ROOM_CODE_LENGTH));
    expect(room.players).toEqual([{ id: "ada", name: "Ada Lovelace" }]);
    expect(registry.listPlayers(room.code)).toEqual(room.players);
  });

  it("draws every character from the unambiguous alphabet", () => {
    const registry = createRoomRegistry();
    const pattern = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

    for (let index = 0; index < 20; index += 1) {
      const room = registry.create({ id: `p${index}`, name: `Player ${index}` });
      expect(room.code).toMatch(pattern);
    }
  });

  it("uses the injected random source for each character", () => {
    const last = (ROOM_CODE_ALPHABET.length - 1) / ROOM_CODE_ALPHABET.length;
    const registry = createRoomRegistry({ random: () => last });
    const room = registry.create(ada);

    expect(room.code).toBe("9".repeat(ROOM_CODE_LENGTH));
  });

  it("rejects an empty id", () => {
    const registry = createRoomRegistry({ random: () => 0 });

    expect(() => registry.create({ id: " ", name: "Ada" })).toThrow(
      expect.objectContaining({ code: "invalid-player" }),
    );
    expect(() =>
      registry.create({ id: 1, name: "Ada" } as unknown as Player),
    ).toThrow(expect.objectContaining({ code: "invalid-player" }));
  });

  it("keeps each player in one room", () => {
    const registry = createRoomRegistry({
      random: sequence(0, 3 / ROOM_CODE_ALPHABET.length),
      codeLength: 1,
    });
    const first = registry.create(ada);
    const second = registry.create(bea);

    expect(first.code).toBe("A");
    expect(second.code).toBe("D");
    expect(() => registry.create({ id: "ada", name: "Ada Again" })).toThrow(
      expect.objectContaining({ code: "already-joined" }),
    );
    expect(() => registry.join(second.code, ada)).toThrow(
      expect.objectContaining({ code: "already-joined" }),
    );
    expect(registry.listPlayers(first.code)).toEqual([ada]);
  });

  it("gives up when every generated code is already taken", () => {
    const registry = createRoomRegistry({ random: () => 0, codeLength: 1 });
    registry.create(ada);

    expect(() => registry.create(bea)).toThrow(
      expect.objectContaining({ code: "code-exhausted" }),
    );
    expect(registry.listPlayers("A")).toEqual([ada]);
  });

  it("rejects a code length outside 1 to 8", () => {
    expect(() => createRoomRegistry({ codeLength: 0 })).toThrow(
      expect.objectContaining({ code: "invalid-code-length" }),
    );
    expect(() => createRoomRegistry({ codeLength: 1.5 })).toThrow(
      expect.objectContaining({ code: "invalid-code-length" }),
    );
    expect(() => createRoomRegistry({ codeLength: 9 })).toThrow(
      expect.objectContaining({ code: "invalid-code-length" }),
    );
  });

  it("rejects a random source that leaves the unit interval", () => {
    const registry = createRoomRegistry({ random: () => 1 });

    expect(() => registry.create(ada)).toThrow(
      expect.objectContaining({ code: "invalid-random" }),
    );
  });
});

describe("join, leave, and listPlayers", () => {
  it("adds players in join order and matches codes without case", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create(ada);

    const joined = registry.join(`  ${room.code.toLowerCase()}  `, {
      id: "bea",
      name: "Bea",
    });

    expect(joined.players).toEqual([ada, bea]);
    expect(registry.listPlayers("aaaa")).toEqual([ada, bea]);
  });

  it("gives a second copy of a display name a numeric suffix", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create(ada);

    registry.join(room.code, { id: "ada-2", name: "Ada" });

    expect(registry.listPlayers(room.code).map((player) => player.name)).toEqual([
      "Ada",
      "Ada (2)",
    ]);
  });

  it("returns the room that remains after a player leaves", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create(ada);
    registry.join(room.code, bea);

    expect(registry.leave(room.code, "  bea  ")?.players).toEqual([ada]);
    expect(registry.listPlayers(room.code)).toEqual([ada]);
  });

  it("deletes the room when the last player leaves and frees the code", () => {
    const registry = createRoomRegistry({ random: () => 0, codeLength: 1 });
    const room = registry.create(ada);

    expect(registry.leave(room.code, ada.id)).toBeUndefined();
    expect(() => registry.listPlayers(room.code)).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );

    const next = registry.create(bea);
    expect(next.code).toBe(room.code);
    expect(next.players).toEqual([bea]);
  });

  it("reports a missing room or a player who is not in it", () => {
    const registry = createRoomRegistry({
      random: sequence(0, 3 / ROOM_CODE_ALPHABET.length),
      codeLength: 1,
    });
    const room = registry.create(ada);
    registry.create(bea);

    expect(() => registry.join("ZZ", ada)).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
    expect(() => registry.leave("missing", ada.id)).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
    expect(() => registry.leave(room.code, bea.id)).toThrow(
      expect.objectContaining({ code: "not-in-room" }),
    );
    expect(() => registry.leave(room.code, " ")).toThrow(
      expect.objectContaining({ code: "not-in-room" }),
    );
    expect(registry.listPlayers(room.code)).toEqual([ada]);
  });

  it("does not let callers mutate the registry through a returned room", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create(ada);
    (room.players as Player[]).push(bea);
    const listed = registry.listPlayers(room.code);
    const first = listed[0];
    if (first === undefined) {
      throw new Error("expected the host to be listed");
    }
    (first as { name: string }).name = "Changed";

    expect(registry.listPlayers(room.code)).toEqual([ada]);
  });

  it("keeps registries independent", () => {
    const left = createRoomRegistry({ random: () => 0, codeLength: 1 });
    const right = createRoomRegistry({ random: () => 0, codeLength: 1 });

    expect(left.create(ada).code).toBe("A");
    expect(right.create(ada).code).toBe("A");
    expect(left.listPlayers("A")).toEqual([ada]);
    expect(right.listPlayers("A")).toEqual([ada]);
  });

  it("throws RoomRegistryError", () => {
    const registry = createRoomRegistry();

    expect(() => registry.listPlayers("missing")).toThrow(RoomRegistryError);
  });
});

describe("display names", () => {
  it("stores a blank name as player and suffixes the next copies", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create({ id: "ada", name: "  " });
    registry.join(room.code, { id: "bea", name: "player" });
    registry.join(room.code, { id: "cy", name: "   " });

    expect(registry.listPlayers(room.code).map((player) => player.name)).toEqual([
      "player",
      "player (2)",
      "player (3)",
    ]);
  });

  it("keeps a chosen suffix when it is free and skips it when it is not", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create({ id: "ada", name: "dio (2)" });
    registry.join(room.code, { id: "bea", name: "dio" });
    registry.join(room.code, { id: "cy", name: "dio" });

    expect(registry.listPlayers(room.code).map((player) => player.name)).toEqual([
      "dio (2)",
      "dio",
      "dio (3)",
    ]);
  });

  it("shortens a 24 character name so the suffix fits", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const full = "b".repeat(24);
    const room = registry.create({ id: "ada", name: `  ${full}  ` });
    registry.join(room.code, { id: "bea", name: full });

    expect(registry.listPlayers(room.code).map((player) => player.name)).toEqual([
      full,
      `${"b".repeat(20)} (2)`,
    ]);
  });

  it("lets another room reuse a name, and frees a name when its player leaves", () => {
    const registry = createRoomRegistry();
    registry.joinOrCreate("AB", ada);
    registry.joinOrCreate("CD", { id: "bea", name: "Ada" });

    expect(registry.listPlayers("CD").map((player) => player.name)).toEqual(["Ada"]);

    registry.join("AB", { id: "cy", name: "Ada" });
    expect(registry.leave("AB", ada.id)?.players.map((player) => player.name)).toEqual(["Ada (2)"]);

    registry.join("AB", { id: "dee", name: "Ada" });
    expect(registry.listPlayers("AB").map((player) => player.name)).toEqual(["Ada (2)", "Ada"]);
  });
});

describe("joinOrCreate", () => {
  it("opens a room with the supplied id and then adds players", () => {
    const registry = createRoomRegistry();
    const created = registry.joinOrCreate("  ab12  ", { id: "ada", name: "  Ada  " });
    const joined = registry.joinOrCreate("AB12", bea);

    expect(created).toEqual({ code: "AB12", players: [{ id: "ada", name: "Ada" }] });
    expect(joined.players).toEqual([{ id: "ada", name: "Ada" }, bea]);
    expect(registry.listPlayers("ab12")).toEqual(joined.players);
  });

  it("joins a room that create already opened", () => {
    const registry = createRoomRegistry({ random: () => 0 });
    const room = registry.create(ada);

    expect(registry.joinOrCreate(room.code.toLowerCase(), bea).players).toEqual([ada, bea]);
  });

  it("rejects an id that is not 1 to 16 letters or digits", () => {
    const registry = createRoomRegistry();

    for (const code of ["", "   ", "AB-12", "A".repeat(17), "ÄBC", 12 as unknown as string]) {
      expect(() => registry.joinOrCreate(code, ada)).toThrow(
        expect.objectContaining({ code: "invalid-code" }),
      );
    }
    expect(registry.joinOrCreate("O0", ada).code).toBe("O0");
  });

  it("does not keep a player whose room id was rejected", () => {
    const registry = createRoomRegistry({ random: () => 0 });

    expect(() => registry.joinOrCreate("no-pe", ada)).toThrow(
      expect.objectContaining({ code: "invalid-code" }),
    );
    expect(registry.create(ada).players).toEqual([ada]);
  });

  it("rejects a name longer than 24 characters", () => {
    const registry = createRoomRegistry({ random: () => 0 });

    expect(() => registry.create({ id: "ada", name: "a".repeat(25) })).toThrow(
      expect.objectContaining({ code: "invalid-player" }),
    );
    expect(registry.joinOrCreate("AB", { id: "ada", name: `  ${"b".repeat(24)}  ` }).players).toEqual([
      { id: "ada", name: "b".repeat(24) },
    ]);
  });

  it("keeps a player in one room", () => {
    const registry = createRoomRegistry();
    registry.joinOrCreate("AAAA", ada);

    expect(() => registry.joinOrCreate("BBBB", ada)).toThrow(
      expect.objectContaining({ code: "already-joined" }),
    );
    expect(registry.listPlayers("AAAA")).toEqual([ada]);
    expect(() => registry.listPlayers("BBBB")).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
  });

  it("deletes the room when its last player leaves and frees the id", () => {
    const registry = createRoomRegistry();
    registry.joinOrCreate("z9", ada);

    expect(registry.leave("Z9", ada.id)).toBeUndefined();
    expect(registry.joinOrCreate("z9", bea).players).toEqual([bea]);
  });
});

describe("setReady", () => {
  it("marks a player ready and then clears that mark", () => {
    const registry = createRoomRegistry();
    const code = twoPlayers(registry);

    expect(registry.listPlayers(code)).toEqual([ada, bea]);
    expect(registry.setReady(code, ada.id, true).players).toEqual([
      { id: "ada", name: "Ada", ready: true },
      bea,
    ]);
    expect(registry.setReady(`  ${code.toLowerCase()}  `, ada.id, true).players).toEqual([
      { id: "ada", name: "Ada", ready: true },
      bea,
    ]);
    expect(registry.setReady(code, ada.id, false).players).toEqual([ada, bea]);
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
  });

  it("clears every ready mark when the race starts", () => {
    const registry = createRoomRegistry({
      now: () => 1_000,
      pickSnippet: () => passage("js-sum"),
    });
    const code = twoPlayers(registry);
    registry.setReady(code, ada.id, true);
    registry.setReady(code, bea.id, true);

    registry.startRace(code);

    expect(registry.raceState(code).phase).toBe("countdown");
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
  });

  it("rejects a player or a room that is not there, and a mark that is not a boolean", () => {
    const registry = createRoomRegistry();
    const code = twoPlayers(registry);

    expect(() => registry.setReady(code, "cy", true)).toThrow(
      expect.objectContaining({ code: "not-in-room" }),
    );
    expect(() => registry.setReady("missing", ada.id, true)).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
    expect(() => registry.setReady(code, ada.id, "yes" as unknown as boolean)).toThrow(
      expect.objectContaining({ code: "invalid-player" }),
    );
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
  });
});

describe("startRace", () => {
  const chosen = passage("js-sum");

  it("stores a countdown and returns the catalog snippet", () => {
    const startedAt = 1_700_000_000_000;
    const registry = createRoomRegistry({
      now: () => startedAt,
      pickSnippet: () => chosen,
    });
    const code = twoPlayers(registry);

    markReady(registry, code);
    const race = registry.startRace(`  ${code.toLowerCase()}  `);

    expect(MIN_RACE_PLAYERS).toBe(2);
    expect(race).toEqual({ snippet: chosen, startsAt: startedAt + RACE_COUNTDOWN_MS });
    expect(registry.raceState(code)).toEqual({ phase: "countdown", race });
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
  });

  it("picks a snippet in the requested language and any language when none is named", () => {
    const seen: (Language | undefined)[] = [];
    const python = passage("py-average");
    const javascript = passage("js-sum");
    let time = 1_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet(language) {
        seen.push(language);
        return language === "python" ? python : javascript;
      },
    });
    const code = twoPlayers(registry);
    markReady(registry, code);

    expect(registry.startRace(code, "python")).toEqual({
      snippet: python,
      startsAt: time + RACE_COUNTDOWN_MS,
    });

    time = time + RACE_COUNTDOWN_MS + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toEqual([
      { playerId: "ada", name: "Ada", finished: false },
      { playerId: "bea", name: "Bea", finished: false },
    ]);
    markReady(registry, code);
    expect(registry.startRace(code).snippet).toEqual(javascript);
    expect(seen).toEqual(["python", undefined]);
  });

  it("asks the shared catalog for the language named on start", () => {
    const registry = createRoomRegistry({ now: () => 4_000 });
    const code = twoPlayers(registry);
    markReady(registry, code);

    const race = registry.startRace(code, "rust");

    expect(race.snippet.language).toBe("rust");
    expect(getSnippet(race.snippet.id)).toEqual(race.snippet);
    expect(race.startsAt).toBe(4_000 + RACE_COUNTDOWN_MS);
  });

  it("rejects a language the catalog does not have and does not pick a snippet", () => {
    let picked = false;
    const registry = createRoomRegistry({
      now: () => 1,
      pickSnippet() {
        picked = true;
        return chosen;
      },
    });
    const code = twoPlayers(registry);
    markReady(registry, code);

    expect(() => registry.startRace(code, "ruby" as Language)).toThrow(
      expect.objectContaining({
        code: "invalid-language",
        message: startLanguageErrorMessage(),
      }),
    );
    expect(picked).toBe(false);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    expect(registry.listPlayers(code)).toEqual([
      { id: "ada", name: "Ada", ready: true },
      { id: "bea", name: "Bea", ready: true },
    ]);
  });

  it("uses the shared catalog and the real clock when neither is injected", () => {
    const registry = createRoomRegistry();
    const code = twoPlayers(registry);
    const before = Date.now();
    markReady(registry, code);
    const race = registry.startRace(code);
    const after = Date.now();

    expect(getSnippet(race.snippet.id)).toEqual(race.snippet);
    expect(race.startsAt).toBeGreaterThanOrEqual(before + RACE_COUNTDOWN_MS);
    expect(race.startsAt).toBeLessThanOrEqual(after + RACE_COUNTDOWN_MS);
    expect(registry.raceState(code).phase).toBe("countdown");
  });

  it("becomes racing at the start time and still rejects another start", () => {
    let time = 5_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet: () => chosen,
    });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);

    expect(registry.raceState(code).phase).toBe("countdown");
    time = 5_000 + RACE_COUNTDOWN_MS - 1;
    expect(registry.raceState(code).phase).toBe("countdown");
    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({
        code: "race-in-progress",
        message: "A race has already started in this room",
      }),
    );

    time = 5_000 + RACE_COUNTDOWN_MS;
    expect(registry.raceState(code).phase).toBe("racing");
    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({ code: "race-in-progress" }),
    );
  });

  it("rejects a start until every player is ready and leaves those marks", () => {
    const registry = createRoomRegistry({ now: () => 1_000, pickSnippet: () => chosen });
    const code = twoPlayers(registry);
    registry.join(code, { id: "cy", name: "Cy" });
    registry.setReady(code, ada.id, true);
    registry.setReady(code, bea.id, true);

    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({
        code: "not-ready",
        message: "Every player has to be ready",
      }),
    );
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    expect(registry.listPlayers(code)).toEqual([
      { id: "ada", name: "Ada", ready: true },
      { id: "bea", name: "Bea", ready: true },
      { id: "cy", name: "Cy" },
    ]);

    registry.setReady(code, ada.id, false);
    registry.setReady(code, "cy", true);
    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({ code: "not-ready" }),
    );
    expect(registry.listPlayers(code)).toEqual([
      ada,
      { id: "bea", name: "Bea", ready: true },
      { id: "cy", name: "Cy", ready: true },
    ]);
  });

  it("waits for ready marks again after a race ends", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => chosen });
    const code = twoPlayers(registry);
    markReady(registry, code);
    const race = registry.startRace(code);
    expect(registry.listPlayers(code)).toEqual([ada, bea]);

    time = race.startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toEqual([
      { playerId: "ada", name: "Ada", finished: false },
      { playerId: "bea", name: "Bea", finished: false },
    ]);
    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({ code: "not-ready" }),
    );
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });

    markReady(registry, code);
    expect(registry.startRace(code)).toEqual({
      snippet: chosen,
      startsAt: time + RACE_COUNTDOWN_MS,
    });
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
  });

  it("rejects a room with fewer than two players and leaves it waiting", () => {
    const registry = createRoomRegistry({ now: () => 0, pickSnippet: () => chosen });
    const code = registry.joinOrCreate("AB12", ada).code;

    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({
        code: "not-enough-players",
        message: `A race needs at least ${MIN_RACE_PLAYERS} players`,
      }),
    );
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
  });

  it("keeps a race that already started after the room drops below two players", () => {
    const registry = createRoomRegistry({ now: () => 0, pickSnippet: () => chosen });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    registry.leave(code, bea.id);

    expect(() => registry.startRace(code)).toThrow(
      expect.objectContaining({ code: "race-in-progress" }),
    );
    expect(registry.raceState(code).phase).toBe("countdown");
    expect(registry.listPlayers(code)).toEqual([ada]);
  });

  it("drops the race when the room is deleted and allows a new one on the same id", () => {
    const registry = createRoomRegistry({ now: () => 20, pickSnippet: () => chosen });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    registry.leave(code, ada.id);
    expect(registry.leave(code, bea.id)).toBeUndefined();
    expect(() => registry.raceState(code)).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );

    twoPlayers(registry);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    markReady(registry, code);
    expect(registry.startRace(code).snippet).toEqual(chosen);
  });

  it("does not let a caller change the stored snippet", () => {
    const registry = createRoomRegistry({ now: () => 0, pickSnippet: () => chosen });
    const code = twoPlayers(registry);
    markReady(registry, code);
    const race = registry.startRace(code);
    (race.snippet as { title: string }).title = "Changed";

    const state = registry.raceState(code);
    if (state.phase === "waiting") {
      throw new Error("expected the race to be stored");
    }
    expect(state.race.snippet).toEqual(chosen);
  });

  it("does not store a race when the clock or the snippet is unusable", () => {
    const nanClock = createRoomRegistry({ now: () => Number.NaN, pickSnippet: () => chosen });
    twoPlayers(nanClock);
    markReady(nanClock, "AB12");
    expect(() => nanClock.startRace("AB12")).toThrow(
      expect.objectContaining({ code: "invalid-clock" }),
    );
    expect(nanClock.raceState("AB12")).toEqual({ phase: "waiting" });

    const infiniteClock = createRoomRegistry({
      now: () => Number.POSITIVE_INFINITY,
      pickSnippet: () => chosen,
    });
    twoPlayers(infiniteClock);
    markReady(infiniteClock, "AB12");
    expect(() => infiniteClock.startRace("AB12")).toThrow(
      expect.objectContaining({ code: "invalid-clock" }),
    );
    expect(infiniteClock.raceState("AB12")).toEqual({ phase: "waiting" });

    const blank = createRoomRegistry({
      now: () => 1,
      pickSnippet: () => ({ ...chosen, id: "" }),
    });
    twoPlayers(blank);
    markReady(blank, "AB12");
    expect(() => blank.startRace("AB12")).toThrow(
      expect.objectContaining({ code: "invalid-snippet" }),
    );
    expect(blank.raceState("AB12")).toEqual({ phase: "waiting" });

    const unknownLanguage = createRoomRegistry({
      now: () => 1,
      pickSnippet: () => ({ ...chosen, language: "ruby" as Snippet["language"] }),
    });
    twoPlayers(unknownLanguage);
    markReady(unknownLanguage, "AB12");
    expect(() => unknownLanguage.startRace("AB12")).toThrow(
      expect.objectContaining({ code: "invalid-snippet" }),
    );
  });

  it("does not repeat the previous snippet on the next race", () => {
    let time = 1_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet: seededPick(4),
    });
    const code = twoPlayers(registry);
    markReady(registry, code);
    const first = registry.startRace(code);

    expect(getSnippet(first.snippet.id)).toEqual(first.snippet);

    time = first.startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toBeDefined();
    markReady(registry, code);
    const second = registry.startRace(code);

    expect(second.snippet.id).not.toBe(first.snippet.id);
    expect(getSnippet(second.snippet.id)).toEqual(second.snippet);
  });

  it("does not repeat the previous snippet when the next race keeps the language", () => {
    let time = 1_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet: seededPick(4),
    });
    const code = twoPlayers(registry);
    markReady(registry, code);
    const first = registry.startRace(code, "go");

    expect(first.snippet.language).toBe("go");

    time = first.startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toBeDefined();
    markReady(registry, code);
    const second = registry.startRace(code, "go");

    expect(second.snippet.language).toBe("go");
    expect(second.snippet.id).not.toBe(first.snippet.id);
  });

  it("starts a room's first race and a later race in another language", () => {
    const seen: { language?: Language; excludeIds?: readonly string[] }[] = [];
    let time = 1_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet(language, options) {
        seen.push({ language, excludeIds: options?.excludeIds });
        return seededPick(4)(language, options);
      },
    });
    const code = twoPlayers(registry);
    markReady(registry, code);
    const first = registry.startRace(code, "python");

    expect(first.snippet.language).toBe("python");
    expect(getSnippet(first.snippet.id)).toEqual(first.snippet);
    expect(seen).toEqual([{ language: "python", excludeIds: undefined }]);

    time = first.startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toBeDefined();
    markReady(registry, code);
    const second = registry.startRace(code, "rust");

    expect(second.snippet.language).toBe("rust");
    expect(getSnippet(second.snippet.id)).toEqual(second.snippet);
    expect(seen[1]).toEqual({ language: "rust", excludeIds: [first.snippet.id] });
  });

  it("asks the shared catalog to skip the previous snippet", () => {
    const random = Math.random;
    Math.random = () => 0;
    try {
      let time = 1_000;
      const registry = createRoomRegistry({ now: () => time });
      const code = twoPlayers(registry);
      markReady(registry, code);
      const first = registry.startRace(code, "go");

      time = first.startsAt + RACE_LIMIT_MS;
      expect(registry.concludeRace(code)).toBeDefined();
      markReady(registry, code);
      const second = registry.startRace(code, "go");

      expect(first.snippet.language).toBe("go");
      expect(second.snippet.language).toBe("go");
      expect(second.snippet.id).not.toBe(first.snippet.id);
      expect(getSnippet(second.snippet.id)).toEqual(second.snippet);
    } finally {
      Math.random = random;
    }
  });

  it("remembers the last snippet separately in each room", () => {
    const seen: { language?: Language; excludeIds?: readonly string[] }[] = [];
    let time = 1_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet(language, options) {
        seen.push({ language, excludeIds: options?.excludeIds });
        return seededPick(4)(language, options);
      },
    });
    const left = registry.joinOrCreate("LEFT", ada).code;
    registry.join(left, bea);
    const right = registry.joinOrCreate("RIGHT", { id: "cy", name: "Cy" }).code;
    registry.join(right, { id: "di", name: "Di" });

    markReady(registry, left);
    const leftFirst = registry.startRace(left, "go");
    markReady(registry, right);
    const rightFirst = registry.startRace(right, "rust");

    expect(leftFirst.snippet.id).not.toBe(rightFirst.snippet.id);

    time = leftFirst.startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(left)).toBeDefined();
    expect(registry.concludeRace(right)).toBeDefined();

    markReady(registry, left);
    const leftSecond = registry.startRace(left, "go");
    markReady(registry, right);
    const rightSecond = registry.startRace(right, "rust");

    expect(leftSecond.snippet.id).not.toBe(leftFirst.snippet.id);
    expect(rightSecond.snippet.id).not.toBe(rightFirst.snippet.id);
    expect(seen).toEqual([
      { language: "go", excludeIds: undefined },
      { language: "rust", excludeIds: undefined },
      { language: "go", excludeIds: [leftFirst.snippet.id] },
      { language: "rust", excludeIds: [rightFirst.snippet.id] },
    ]);
  });

  it("starts again when the selection has only one snippet", () => {
    const only = passage("js-sum");
    const seen: (readonly string[] | undefined)[] = [];
    let time = 1_000;
    const registry = createRoomRegistry({
      now: () => time,
      pickSnippet(_language, options) {
        seen.push(options?.excludeIds);
        const excluded = new Set(options?.excludeIds ?? []);
        const pool = [only].filter((snippet) => !excluded.has(snippet.id));
        return pool[0] ?? only;
      },
    });
    const code = twoPlayers(registry);
    markReady(registry, code);
    const first = registry.startRace(code, "javascript");

    expect(first.snippet).toEqual(only);

    time = first.startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toBeDefined();
    markReady(registry, code);
    const second = registry.startRace(code, "javascript");

    expect(second.snippet).toEqual(only);
    expect(seen).toEqual([undefined, [only.id]]);
  });

  it("reports a missing room", () => {
    const registry = createRoomRegistry();

    expect(() => registry.startRace("missing")).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
    expect(() => registry.raceState("missing")).toThrow(RoomRegistryError);
  });
});

describe("reportProgress", () => {
  const snippet = passage("js-sum");

  it("records a forward position while racing and finishes at the end", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    time = 1_000 + RACE_COUNTDOWN_MS;

    expect(registry.reportProgress(`  ${code.toLowerCase()}  `, "  ada  ", 0)).toEqual({
      playerId: "ada",
      position: 0,
      finished: false,
    });
    expect(registry.reportProgress(code, ada.id, 4)).toEqual({
      playerId: "ada",
      position: 4,
      finished: false,
    });
    expect(registry.reportProgress(code, bea.id, snippet.code.length)).toEqual({
      playerId: "bea",
      position: snippet.code.length,
      finished: true,
    });
    expect(registry.reportProgress(code, ada.id, snippet.code.length)).toEqual({
      playerId: "ada",
      position: snippet.code.length,
      finished: true,
    });
    expect(registry.reportProgress(code, ada.id, snippet.code.length).finished).toBe(true);
  });

  it("keeps the greatest incorrect-insertion count and rejects a bad one", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    time = 1_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    expect(registry.reportProgress(code, ada.id, 4, 2)).toEqual({
      playerId: "ada",
      position: 4,
      finished: false,
    });
    expect(registry.reportProgress(code, ada.id, 4, 1).position).toBe(4);
    for (const errors of [-1, 1.5, Number.NaN]) {
      expect(() => registry.reportProgress(code, ada.id, 5, errors)).toThrow(
        expect.objectContaining({ code: "invalid-progress" }),
      );
    }
    expect(registry.listProgress(code)).toEqual([
      { playerId: "ada", position: 4, finished: false },
    ]);

    time = 1_000 + RACE_COUNTDOWN_MS + 9_000;
    registry.reportProgress(code, ada.id, length, 4);
    registry.reportProgress(code, bea.id, length);
    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 1,
        timeMs: 9_000,
        wpm: calculateWpm(length, 9_000),
        accuracy: calculateAccuracy(length, length + 4),
      },
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 2,
        timeMs: 9_000,
        wpm: calculateWpm(length, 9_000),
        accuracy: 100,
      },
    ]);
  });

  it("rejects progress while the room is waiting or counting down", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);

    expect(() => registry.reportProgress(code, ada.id, 1)).toThrow(
      expect.objectContaining({
        code: "race-not-running",
        message: "No race is running in this room",
      }),
    );

    markReady(registry, code);
    registry.startRace(code);
    expect(registry.raceState(code).phase).toBe("countdown");
    expect(() => registry.reportProgress(code, ada.id, 1)).toThrow(
      expect.objectContaining({ code: "race-not-running" }),
    );
    time = 1_000 + RACE_COUNTDOWN_MS - 1;
    expect(() => registry.reportProgress(code, ada.id, 3)).toThrow(
      expect.objectContaining({ code: "race-not-running" }),
    );

    time = 1_000 + RACE_COUNTDOWN_MS;
    expect(registry.reportProgress(code, ada.id, 2)).toEqual({
      playerId: "ada",
      position: 2,
      finished: false,
    });
  });

  it("rejects a position past the snippet or behind the last report", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    time = 1_000 + RACE_COUNTDOWN_MS;

    expect(() => registry.reportProgress(code, ada.id, snippet.code.length + 1)).toThrow(
      expect.objectContaining({
        code: "invalid-progress",
        message: "Progress is past the end of the snippet",
      }),
    );
    expect(registry.reportProgress(code, ada.id, 5).position).toBe(5);
    expect(() => registry.reportProgress(code, ada.id, 4)).toThrow(
      expect.objectContaining({
        code: "invalid-progress",
        message: "Progress cannot move backward",
      }),
    );
    expect(() => registry.reportProgress(code, ada.id, 1.5)).toThrow(
      expect.objectContaining({
        code: "invalid-progress",
        message: "Progress must be a non-negative integer",
      }),
    );
    expect(() => registry.reportProgress(code, ada.id, -1)).toThrow(
      expect.objectContaining({
        code: "invalid-progress",
        message: "Progress must be a non-negative integer",
      }),
    );
    expect(() => registry.reportProgress(code, ada.id, "3" as unknown as number)).toThrow(
      expect.objectContaining({ code: "invalid-progress" }),
    );
    expect(registry.reportProgress(code, ada.id, 6)).toEqual({
      playerId: "ada",
      position: 6,
      finished: false,
    });
    expect(registry.reportProgress(code, bea.id, 1).position).toBe(1);
  });

  it("rejects a missing room or a player who is not in it", () => {
    const registry = createRoomRegistry({ now: () => 0, pickSnippet: () => snippet });

    expect(() => registry.reportProgress("missing", ada.id, 1)).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );

    const code = registry.joinOrCreate("AB12", ada).code;
    expect(() => registry.reportProgress(code, bea.id, 0)).toThrow(
      expect.objectContaining({
        code: "not-in-room",
        message: "Player bea is not in room AB12",
      }),
    );
    expect(() => registry.reportProgress(code, " ", 0)).toThrow(
      expect.objectContaining({
        code: "not-in-room",
        message: "Player is not in room AB12",
      }),
    );
  });

  it("forgets progress when the player leaves and lets them start again", () => {
    let time = 8_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    time = 8_000 + RACE_COUNTDOWN_MS;
    registry.reportProgress(code, ada.id, snippet.code.length);

    registry.leave(code, ada.id);
    expect(registry.reportProgress(code, bea.id, 2)).toEqual({
      playerId: "bea",
      position: 2,
      finished: false,
    });

    registry.join(code, ada);
    expect(registry.reportProgress(code, ada.id, 1)).toEqual({
      playerId: "ada",
      position: 1,
      finished: false,
    });
  });
});

describe("listProgress", () => {
  const snippet = passage("js-sum");

  it("is empty while the room is waiting or counting down", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);

    expect(registry.listProgress(code)).toEqual([]);
    markReady(registry, code);
    registry.startRace(code);
    expect(registry.raceState(code).phase).toBe("countdown");
    expect(registry.listProgress(`  ${code.toLowerCase()}  `)).toEqual([]);

    time = 1_000 + RACE_COUNTDOWN_MS;
    expect(registry.listProgress(code)).toEqual([]);
  });

  it("lists accepted positions in join order with finished flags", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    registry.join(code, { id: "cy", name: "Cy" });
    markReady(registry, code);
    registry.startRace(code);
    time = 1_000 + RACE_COUNTDOWN_MS;

    registry.reportProgress(code, bea.id, snippet.code.length);
    registry.reportProgress(code, ada.id, 0);
    registry.reportProgress(code, ada.id, 3);

    const listed = registry.listProgress(code);
    expect(listed).toEqual([
      { playerId: "ada", position: 3, finished: false },
      { playerId: "bea", position: snippet.code.length, finished: true },
    ]);
    const first = listed[0];
    if (first === undefined) {
      throw new Error("expected Ada's progress");
    }
    (first as { position: number }).position = 9;
    expect(registry.listProgress(code)[0]).toEqual({
      playerId: "ada",
      position: 3,
      finished: false,
    });

    registry.leave(code, ada.id);
    expect(registry.listProgress(code)).toEqual([
      { playerId: "bea", position: snippet.code.length, finished: true },
    ]);
  });

  it("reports a missing room", () => {
    const registry = createRoomRegistry();

    expect(() => registry.listProgress("missing")).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
  });
});

describe("concludeRace", () => {
  const snippet = passage("js-sum");
  const cy: Player = { id: "cy", name: "Cy" };

  it("orders finishers by time and keeps the first report when the clock matches", () => {
    let time = 10_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    registry.join(code, cy);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 10_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 10_000;
    registry.reportProgress(code, bea.id, length);
    registry.reportProgress(code, cy.id, length);
    time = startsAt + 12_000;
    expect(registry.reportProgress(code, bea.id, length)).toEqual({
      playerId: "bea",
      position: length,
      finished: true,
    });
    time = startsAt + 25_000;
    registry.reportProgress(code, ada.id, length);

    expect(registry.raceState(code).phase).toBe("racing");
    const results = registry.concludeRace(code);

    expect(results).toEqual([
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 1,
        timeMs: 10_000,
        wpm: calculateWpm(length, 10_000),
        accuracy: 100,
      },
      {
        playerId: "cy",
        name: "Cy",
        finished: true,
        place: 2,
        timeMs: 10_000,
        wpm: calculateWpm(length, 10_000),
        accuracy: 100,
      },
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 3,
        timeMs: 25_000,
        wpm: calculateWpm(length, 25_000),
        accuracy: 100,
      },
    ]);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    expect(registry.listProgress(code)).toEqual([]);
    expect(registry.concludeRace(code)).toBeUndefined();
  });

  it("ends when someone leaves and everyone remaining has finished", () => {
    let time = 5_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    registry.join(code, cy);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 5_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 10_000;
    registry.reportProgress(code, ada.id, length);
    time = startsAt + 16_000;
    registry.reportProgress(code, bea.id, length);
    registry.reportProgress(code, cy.id, 2);
    expect(registry.concludeRace(code)).toBeUndefined();

    registry.leave(code, cy.id);

    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 1,
        timeMs: 10_000,
        wpm: calculateWpm(length, 10_000),
        accuracy: 100,
      },
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 2,
        timeMs: 16_000,
        wpm: calculateWpm(length, 16_000),
        accuracy: 100,
      },
    ]);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
  });

  it("keeps the race while someone is still typing and drops a finisher who left", () => {
    let time = 8_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    registry.join(code, cy);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 8_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 10_000;
    registry.reportProgress(code, ada.id, length);
    registry.reportProgress(code, bea.id, 4);
    registry.leave(code, ada.id);
    expect(registry.concludeRace(code)).toBeUndefined();
    expect(registry.raceState(code).phase).toBe("racing");

    registry.join(code, ada);
    time = startsAt + 30_000;
    registry.reportProgress(code, ada.id, length);
    expect(registry.concludeRace(code)).toBeUndefined();
    time = startsAt + 36_000;
    registry.reportProgress(code, bea.id, length);
    registry.reportProgress(code, cy.id, length);

    expect(registry.concludeRace(`  ${code.toLowerCase()}  `)).toEqual([
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 1,
        timeMs: 30_000,
        wpm: calculateWpm(length, 30_000),
        accuracy: 100,
      },
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 2,
        timeMs: 36_000,
        wpm: calculateWpm(length, 36_000),
        accuracy: 100,
      },
      {
        playerId: "cy",
        name: "Cy",
        finished: true,
        place: 3,
        timeMs: 36_000,
        wpm: calculateWpm(length, 36_000),
        accuracy: 100,
      },
    ]);
  });

  it("returns to waiting so another race can start", () => {
    let time = 2_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 2_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 9_000;
    registry.reportProgress(code, bea.id, length);
    time = startsAt + 14_000;
    registry.reportProgress(code, ada.id, length);
    registry.concludeRace(code);

    expect(() => registry.reportProgress(code, ada.id, length)).toThrow(
      expect.objectContaining({ code: "race-not-running" }),
    );
    expect(registry.listProgress(code)).toEqual([]);

    time = 50_000;
    markReady(registry, code);
    const next = registry.startRace(code);
    expect(next).toEqual({ snippet, startsAt: 50_000 + RACE_COUNTDOWN_MS });
    expect(registry.raceState(code)).toEqual({ phase: "countdown", race: next });

    time = next.startsAt + 4_000;
    registry.reportProgress(code, ada.id, length);
    time = next.startsAt + 7_000;
    registry.reportProgress(code, bea.id, length);

    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 1,
        timeMs: 4_000,
        wpm: calculateWpm(length, 4_000),
        accuracy: 100,
      },
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 2,
        timeMs: 7_000,
        wpm: calculateWpm(length, 7_000),
        accuracy: 100,
      },
    ]);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
  });

  it("ends at the time limit and lists anyone still typing as not finished", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 1_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    expect(RACE_LIMIT_MS).toBe(5 * 60 * 1000);
    time = startsAt - 1;
    expect(registry.concludeRace(code)).toBeUndefined();
    expect(registry.raceState(code).phase).toBe("countdown");

    time = startsAt + 8_000;
    registry.reportProgress(code, ada.id, length);
    registry.reportProgress(code, bea.id, 3);
    time = startsAt + RACE_LIMIT_MS - 1;
    expect(registry.concludeRace(code)).toBeUndefined();
    expect(registry.reportProgress(code, bea.id, 5).position).toBe(5);

    time = startsAt + RACE_LIMIT_MS;
    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 1,
        timeMs: 8_000,
        wpm: calculateWpm(length, 8_000),
        accuracy: 100,
      },
      { playerId: "bea", name: "Bea", finished: false },
    ]);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    expect(registry.listPlayers(code)).toEqual([ada, bea]);
    markReady(registry, code);
    expect(registry.startRace(code).startsAt).toBe(time + RACE_COUNTDOWN_MS);
  });

  it("lists players who did not finish in join order after the finishers", () => {
    let time = 3_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    registry.join(code, cy);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 3_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 6_000;
    registry.reportProgress(code, cy.id, length, 1);
    registry.reportProgress(code, bea.id, 2, 5);
    time = startsAt + RACE_LIMIT_MS;

    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "cy",
        name: "Cy",
        finished: true,
        place: 1,
        timeMs: 6_000,
        wpm: calculateWpm(length, 6_000),
        accuracy: calculateAccuracy(length, length + 1),
      },
      { playerId: "ada", name: "Ada", finished: false },
      { playerId: "bea", name: "Bea", finished: false },
    ]);
  });

  it("forgets an error count when that player leaves and finishes again", () => {
    let time = 6_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 6_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 4_000;
    registry.reportProgress(code, ada.id, length, 6);
    registry.leave(code, ada.id);
    registry.join(code, ada);
    time = startsAt + 11_000;
    registry.reportProgress(code, ada.id, length);
    registry.reportProgress(code, bea.id, length, 0);

    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 1,
        timeMs: 11_000,
        wpm: calculateWpm(length, 11_000),
        accuracy: 100,
      },
      {
        playerId: "bea",
        name: "Bea",
        finished: true,
        place: 2,
        timeMs: 11_000,
        wpm: calculateWpm(length, 11_000),
        accuracy: 100,
      },
    ]);
  });

  it("ends at the limit and lists everyone when nobody finished", () => {
    let time = 4_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = twoPlayers(registry);
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 4_000 + RACE_COUNTDOWN_MS;

    time = startsAt + 1_000;
    registry.reportProgress(code, ada.id, 2);
    time = startsAt + RACE_LIMIT_MS;

    expect(registry.concludeRace(code)).toEqual([
      { playerId: "ada", name: "Ada", finished: false },
      { playerId: "bea", name: "Bea", finished: false },
    ]);
    expect(registry.raceState(code)).toEqual({ phase: "waiting" });
    expect(registry.listProgress(code)).toEqual([]);
    markReady(registry, code);
    expect(registry.startRace(code).snippet).toEqual(snippet);
  });

  it("records the suffixed name on the finishing order", () => {
    let time = 1_000;
    const registry = createRoomRegistry({ now: () => time, pickSnippet: () => snippet });
    const code = registry.joinOrCreate("AB12", ada).code;
    registry.join(code, { id: "ada-2", name: "Ada" });
    markReady(registry, code);
    registry.startRace(code);
    const startsAt = 1_000 + RACE_COUNTDOWN_MS;
    const length = snippet.code.length;

    time = startsAt + 4_000;
    registry.reportProgress(code, "ada-2", length);
    time = startsAt + 8_000;
    registry.reportProgress(code, ada.id, length);

    expect(registry.concludeRace(code)).toEqual([
      {
        playerId: "ada-2",
        name: "Ada (2)",
        finished: true,
        place: 1,
        timeMs: 4_000,
        wpm: calculateWpm(length, 4_000),
        accuracy: 100,
      },
      {
        playerId: "ada",
        name: "Ada",
        finished: true,
        place: 2,
        timeMs: 8_000,
        wpm: calculateWpm(length, 8_000),
        accuracy: 100,
      },
    ]);
  });

  it("reports a missing room", () => {
    const registry = createRoomRegistry();

    expect(() => registry.concludeRace("missing")).toThrow(
      expect.objectContaining({ code: "room-not-found" }),
    );
  });
});

function passage(id: string): Snippet {
  const snippet = getSnippet(id);
  if (snippet === undefined) {
    throw new Error(`missing snippet ${id}`);
  }
  return snippet;
}

/** Same seed every time, so a repeated pick is the previous snippet unless that id is excluded. */
function seededPick(seed: number) {
  return (language?: Language, options?: PickRoomSnippetOptions): Snippet => {
    const excludeIds = options?.excludeIds;
    if (language === undefined) {
      return excludeIds === undefined
        ? pickSnippet({ seed })
        : pickSnippet({ seed, excludeIds });
    }
    return excludeIds === undefined
      ? pickSnippet({ language, seed })
      : pickSnippet({ language, seed, excludeIds });
  };
}

function markReady(registry: RoomRegistry, code: string): void {
  for (const player of registry.listPlayers(code)) {
    registry.setReady(code, player.id, true);
  }
}

function twoPlayers(registry: RoomRegistry): string {
  const room = registry.joinOrCreate("AB12", ada);
  registry.join(room.code, bea);
  return room.code;
}

/** Values consumed in order. `Math.floor(sample * 32)` picks the alphabet index. */
function sequence(...samples: number[]): () => number {
  let index = 0;
  return () => {
    const sample = samples[index] ?? 0;
    index += 1;
    return sample;
  };
}
