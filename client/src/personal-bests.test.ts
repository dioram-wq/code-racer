import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  commitPersonalBest,
  formatPersonalBest,
  formatPersonalBestNote,
  formatPersonalBestRow,
  loadPersonalBests,
  parsePersonalBests,
  PERSONAL_BESTS_KEY,
  PersonalBestBreakdown,
  PersonalBestLine,
  PersonalBestNote,
  personalBestRows,
  recordPersonalBest,
  serializePersonalBests,
  type PersonalBestOutcome,
  type PersonalBestStore,
} from "./personal-bests.js";

function memoryStore(initial: string | null): PersonalBestStore & { value(): string | null } {
  let raw = initial;
  return {
    value() {
      return raw;
    },
    getItem(key) {
      if (key !== PERSONAL_BESTS_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      return raw;
    },
    setItem(key, value) {
      if (key !== PERSONAL_BESTS_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      raw = value;
    },
  };
}

describe("parsePersonalBests", () => {
  it("treats an empty store as no bests", () => {
    expect(parsePersonalBests(null)).toEqual({});
    expect(parsePersonalBests("")).toEqual({});
    expect(parsePersonalBests("   ")).toEqual({});
  });

  it("treats unreadable JSON as no bests", () => {
    for (const raw of ["nope", "{", "null", "[]", "42", '"typescript"']) {
      expect(parsePersonalBests(raw)).toEqual({});
    }
  });

  it("keeps non-negative integer bests and drops the rest", () => {
    const raw =
      '{"typescript":40,"python":-1,"go":12.5,"rust":"9","javascript":0,"nope":99,"extra":true}';

    expect(parsePersonalBests(raw)).toEqual({ typescript: 40, javascript: 0 });
    expect(parsePersonalBests(' \n{"go": 7} ')).toEqual({ go: 7 });
    expect(serializePersonalBests(parsePersonalBests(raw))).toBe(
      '{"javascript":0,"typescript":40}',
    );
  });
});

describe("recordPersonalBest", () => {
  it("rounds a first finish to the result line's words per minute", () => {
    const bests = {};
    const outcome = recordPersonalBest(bests, "typescript", 48.6);

    expect(outcome).toEqual({
      language: "typescript",
      wpm: 49,
      isNewBest: true,
      bests: { typescript: 49 },
    });
    expect(bests).toEqual({});
    expect(formatPersonalBest(outcome ?? missing())).toBe("new best · typescript · 49 wpm");
  });

  it("keeps a faster best and leaves a tie or a slower finish stored", () => {
    const bests = { typescript: 40, go: 20 };
    const faster = recordPersonalBest(bests, "python", 15.2);
    const tie = recordPersonalBest(bests, "typescript", 40.4);
    const slower = recordPersonalBest(bests, "typescript", 39.4);

    expect(faster).toEqual({
      language: "python",
      wpm: 15,
      isNewBest: true,
      bests: { typescript: 40, go: 20, python: 15 },
    });
    expect(tie).toEqual({ language: "typescript", wpm: 40, isNewBest: false, bests });
    expect(slower?.bests).toBe(bests);
    expect(formatPersonalBest(tie ?? missing())).toBe("best · typescript · 40 wpm");
    expect(bests).toEqual({ typescript: 40, go: 20 });
  });

  it("records zero and ignores a words-per-minute figure that cannot be stored", () => {
    expect(recordPersonalBest({}, "rust", 0)).toMatchObject({ wpm: 0, isNewBest: true });
    expect(recordPersonalBest({ rust: 0 }, "rust", 0)).toMatchObject({
      wpm: 0,
      isNewBest: false,
    });
    expect(recordPersonalBest({}, "go", -1)).toBeUndefined();
    expect(recordPersonalBest({}, "go", Number.NaN)).toBeUndefined();
    expect(recordPersonalBest({}, "go", Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(recordPersonalBest({}, "go", Number.MAX_VALUE)).toBeUndefined();
  });
});

describe("commitPersonalBest", () => {
  it("writes a new best into an empty store", () => {
    const store = memoryStore(null);
    const memory = new Map<string, PersonalBestOutcome>();

    const outcome = commitPersonalBest(store, "typescript", 48.6, "ts-clamp:10", memory);

    expect(outcome).toMatchObject({ language: "typescript", wpm: 49, isNewBest: true });
    expect(store.value()).toBe('{"typescript":49}');
  });

  it("replaces a corrupt store and still reports the new best when the write throws", () => {
    const corrupt = memoryStore("{not json");
    const created = commitPersonalBest(corrupt, "python", 36, "py:1", new Map());

    expect(created).toMatchObject({ language: "python", wpm: 36, isNewBest: true });
    expect(corrupt.value()).toBe('{"python":36}');

    let saved: string | null = null;
    let locked = true;
    const store: PersonalBestStore = {
      getItem() {
        return saved;
      },
      setItem(_key, value) {
        if (locked) {
          throw new Error("full");
        }
        saved = value;
      },
    };
    const memory = new Map<string, PersonalBestOutcome>();
    const failed = commitPersonalBest(store, "javascript", 22, "js:1", memory);

    expect(failed).toMatchObject({ wpm: 22, isNewBest: true });
    expect(saved).toBeNull();
    expect(memory.has("js:1")).toBe(false);

    locked = false;
    const retried = commitPersonalBest(store, "javascript", 22, "js:1", memory);
    expect(retried).toMatchObject({ wpm: 22, isNewBest: true });
    expect(saved).toBe('{"javascript":22}');
  });

  it("keeps other languages, drops a bad value, and does not write a slower finish", () => {
    const store = memoryStore('{"go":20,"typescript":"nope"}');
    const memory = new Map<string, PersonalBestOutcome>();
    const outcome = commitPersonalBest(store, "typescript", 41.2, "ts:2", memory);

    expect(outcome).toMatchObject({ wpm: 41, isNewBest: true });
    expect(store.value()).toBe('{"typescript":41,"go":20}');

    const slower = commitPersonalBest(store, "go", 11.4, "go:3", memory);
    expect(slower).toMatchObject({ language: "go", wpm: 20, isNewBest: false });
    expect(store.value()).toBe('{"typescript":41,"go":20}');
  });

  it("remembers the best a faster finish replaced", () => {
    const store = memoryStore('{"typescript":40,"go":20}');
    const memory = new Map<string, PersonalBestOutcome>();
    const beaten = commitPersonalBest(store, "typescript", 48.6, "ts:9", memory);

    expect(beaten).toMatchObject({ wpm: 49, isNewBest: true, previousWpm: 40 });
    expect(store.value()).toBe('{"typescript":49,"go":20}');
    expect(commitPersonalBest(store, "typescript", 48.6, "ts:9", memory)).toBe(beaten);
    expect(formatPersonalBestNote(beaten)).toBe("new personal best · typescript · 49 wpm · was 40");
  });

  it("repeats the new-best decision for the same finish, then keeps a later tie", () => {
    const store = memoryStore("");
    const memory = new Map<string, PersonalBestOutcome>();
    const first = commitPersonalBest(store, "rust", 10, "rust:1", memory);
    const second = commitPersonalBest(store, "rust", 10, "rust:1", memory);

    expect(second).toBe(first);
    expect(second?.isNewBest).toBe(true);
    expect(store.value()).toBe('{"rust":10}');

    const tie = commitPersonalBest(store, "rust", 10.4, "rust:2", memory);
    expect(tie).toMatchObject({ wpm: 10, isNewBest: false });
    expect(store.value()).toBe('{"rust":10}');
  });

  it("reads nothing when storage throws", () => {
    const store: PersonalBestStore = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("unused");
      },
    };

    expect(loadPersonalBests(store)).toEqual({});
  });
});

describe("formatPersonalBestNote", () => {
  it("names the stored best this finish replaced", () => {
    const bests = { typescript: 40, go: 20 };
    const beaten = recordPersonalBest(bests, "typescript", 48.6);

    expect(beaten).toEqual({
      language: "typescript",
      wpm: 49,
      isNewBest: true,
      previousWpm: 40,
      bests: { typescript: 49, go: 20 },
    });
    expect(bests).toEqual({ typescript: 40, go: 20 });
    expect(formatPersonalBestNote(beaten)).toBe("new personal best · typescript · 49 wpm · was 40");
  });

  it("says nothing for a first best, a tie, a slower finish, or no outcome", () => {
    const first = recordPersonalBest({}, "python", 15.2);
    const tie = recordPersonalBest({ typescript: 40 }, "typescript", 40.4);
    const slower = recordPersonalBest({ typescript: 40 }, "typescript", 39.4);
    const fromZero = recordPersonalBest({ rust: 0 }, "rust", 0.6);

    expect(first?.previousWpm).toBeUndefined();
    expect(formatPersonalBestNote(first)).toBeNull();
    expect(formatPersonalBestNote(tie)).toBeNull();
    expect(formatPersonalBestNote(slower)).toBeNull();
    expect(formatPersonalBestNote(undefined)).toBeNull();
    expect(fromZero).toMatchObject({ wpm: 1, isNewBest: true, previousWpm: 0 });
    expect(formatPersonalBestNote(fromZero)).toBe("new personal best · rust · 1 wpm · was 0");
  });
});

describe("PersonalBestLine", () => {
  it("renders nothing when this finish has no best to show", () => {
    expect(render(createElement(PersonalBestLine, { outcome: undefined }))).toBe("");
  });

  it("says new best, or the stored best, for the snippet language", () => {
    const created = recordPersonalBest({}, "typescript", 48.4);
    const createdHtml = render(createElement(PersonalBestLine, { outcome: created }));

    expect(createdHtml).toContain('aria-live="polite"');
    expect(createdHtml).toContain('data-new-best="true"');
    expect(createdHtml).toContain("new best · typescript · 48 wpm");

    const kept = recordPersonalBest({ typescript: 52 }, "typescript", 48);
    const keptHtml = render(createElement(PersonalBestLine, { outcome: kept }));

    expect(keptHtml).toContain('data-new-best="false"');
    expect(keptHtml).toContain("best · typescript · 52 wpm");
    expect(keptHtml).not.toContain("new best");
  });
});

describe("personalBestRows", () => {
  it("lists every catalog language in catalog order", () => {
    expect(personalBestRows({})).toEqual([
      { language: "javascript", wpm: undefined },
      { language: "typescript", wpm: undefined },
      { language: "python", wpm: undefined },
      { language: "go", wpm: undefined },
      { language: "rust", wpm: undefined },
    ]);
  });

  it("keeps a stored best, including zero, and leaves the other languages empty", () => {
    const bests = { typescript: 52, rust: 0 };

    expect(personalBestRows(bests)).toEqual([
      { language: "javascript", wpm: undefined },
      { language: "typescript", wpm: 52 },
      { language: "python", wpm: undefined },
      { language: "go", wpm: undefined },
      { language: "rust", wpm: 0 },
    ]);
    expect(bests).toEqual({ typescript: 52, rust: 0 });
  });
});

describe("formatPersonalBestRow", () => {
  it("prints the language and the stored words per minute", () => {
    expect(formatPersonalBestRow({ language: "typescript", wpm: 52 })).toBe(
      "typescript · 52 wpm",
    );
    expect(formatPersonalBestRow({ language: "javascript", wpm: 0 })).toBe(
      "javascript · 0 wpm",
    );
  });

  it("says none when that language has no stored best", () => {
    expect(formatPersonalBestRow({ language: "python", wpm: undefined })).toBe("python · none");
  });
});

describe("PersonalBestBreakdown", () => {
  it("lists every language as none when nothing is stored", () => {
    const html = render(createElement(PersonalBestBreakdown, { bests: {} }));

    expect(html).toContain('aria-label="Personal bests"');
    expect(html).toContain("bests");
    expect(html).toContain("javascript · none");
    expect(html).toContain("typescript · none");
    expect(html).toContain("python · none");
    expect(html).toContain("go · none");
    expect(html).toContain("rust · none");
    expect(html).toContain('data-empty="true"');
    expect(html).not.toContain("wpm");
  });

  it("shows a stored best and leaves the other languages as none", () => {
    const html = render(
      createElement(PersonalBestBreakdown, { bests: { typescript: 52, go: 20 } }),
    );
    const typescriptAt = html.indexOf("typescript · 52 wpm");
    const goAt = html.indexOf("go · 20 wpm");
    const javascriptAt = html.indexOf("javascript · none");
    const pythonAt = html.indexOf("python · none");

    expect(javascriptAt).toBeGreaterThan(-1);
    expect(typescriptAt).toBeGreaterThan(javascriptAt);
    expect(pythonAt).toBeGreaterThan(typescriptAt);
    expect(goAt).toBeGreaterThan(pythonAt);
    expect(html).toContain("rust · none");
    expect(html).toContain('data-language="typescript"');
    expect(html).toContain('data-empty="false"');
    expect(html).toContain('data-language="python"');
  });
});

describe("PersonalBestNote", () => {
  it("renders nothing unless a stored best was beaten", () => {
    expect(render(createElement(PersonalBestNote, { outcome: undefined }))).toBe("");

    const first = recordPersonalBest({}, "typescript", 48);
    expect(render(createElement(PersonalBestNote, { outcome: first }))).toBe("");

    const slower = recordPersonalBest({ typescript: 52 }, "typescript", 48);
    expect(render(createElement(PersonalBestNote, { outcome: slower }))).toBe("");
  });

  it("names the previous best in a terminal line", () => {
    const beaten = recordPersonalBest({ typescript: 40 }, "typescript", 48.4);
    const html = render(createElement(PersonalBestNote, { outcome: beaten }));

    expect(html).toContain('class="best-note"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("new personal best · typescript · 48 wpm · was 40");
  });
});

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}

function missing(): PersonalBestOutcome {
  throw new Error("expected a personal best");
}
