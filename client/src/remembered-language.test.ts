import { LANGUAGES, type Language, type PickSnippetOptions, type Snippet } from "@code-racer/shared";
import { describe, expect, it } from "vitest";
import { selectSnippetForLanguage, type LanguageCatalog } from "./race-language.js";
import { openPassage } from "./race-passage.js";
import {
  DEFAULT_RACE_LANGUAGE,
  loadRememberedLanguage,
  parseRememberedLanguage,
  REMEMBERED_LANGUAGE_KEY,
  saveRememberedLanguage,
  serializeRememberedLanguage,
  type RememberedLanguageStore,
} from "./remembered-language.js";

function memoryStore(initial: string | null): RememberedLanguageStore & { value(): string | null } {
  let raw = initial;
  return {
    value() {
      return raw;
    },
    getItem(key) {
      if (key !== REMEMBERED_LANGUAGE_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      return raw;
    },
    setItem(key, value) {
      if (key !== REMEMBERED_LANGUAGE_KEY) {
        throw new Error(`unexpected key ${key}`);
      }
      raw = value;
    },
  };
}

function snippet(id: string, language: Language): Snippet {
  return {
    id,
    language,
    title: id,
    code: `const ${id} = 1;`,
  };
}

function catalogOf(snippets: readonly Snippet[]): LanguageCatalog & { calls: PickSnippetOptions[] } {
  return {
    calls: [],
    list(language) {
      if (language === undefined) {
        return snippets;
      }
      return snippets.filter((entry) => entry.language === language);
    },
    pick(options) {
      this.calls.push(options);
      const pool = snippets.filter(
        (entry) => options.language === undefined || entry.language === options.language,
      );
      const chosen = pool[0];
      if (chosen === undefined) {
        throw new RangeError("no snippets match the given language and exclusions");
      }
      return chosen;
    },
  };
}

describe("parseRememberedLanguage", () => {
  it("treats a missing or unreadable value as any", () => {
    expect(parseRememberedLanguage(null)).toBe(DEFAULT_RACE_LANGUAGE);
    expect(parseRememberedLanguage("")).toBe("any");
    expect(parseRememberedLanguage("   ")).toBe("any");
    for (const raw of ["nope", "{", "null", "[]", "42", "{}", '"python', "true", "python"]) {
      expect(parseRememberedLanguage(raw)).toBe("any");
    }
  });

  it("keeps any and every catalog language", () => {
    expect(parseRememberedLanguage('"any"')).toBe("any");
    for (const language of LANGUAGES) {
      expect(parseRememberedLanguage(JSON.stringify(language))).toBe(language);
    }
    expect(parseRememberedLanguage(' "rust" ')).toBe("rust");
  });

  it("rejects a value that is not a race language", () => {
    for (const raw of ['"Go"', '"ruby"', '"TypeScript"', '"ANY"', '""', '" python "']) {
      expect(parseRememberedLanguage(raw)).toBe("any");
    }
  });
});

describe("loadRememberedLanguage", () => {
  it("reads the saved language and falls back when nothing usable is stored", () => {
    expect(loadRememberedLanguage(memoryStore(null))).toBe("any");
    expect(loadRememberedLanguage(memoryStore(""))).toBe("any");
    expect(loadRememberedLanguage(memoryStore('"javascript"'))).toBe("javascript");
    expect(loadRememberedLanguage(memoryStore('"ruby"'))).toBe("any");
    expect(loadRememberedLanguage(memoryStore("{"))).toBe("any");
  });

  it("keeps any when the read throws", () => {
    const broken: RememberedLanguageStore = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("unused");
      },
    };

    expect(loadRememberedLanguage(broken)).toBe("any");
  });
});

describe("saveRememberedLanguage", () => {
  it("writes the chosen language and reads it back", () => {
    const store = memoryStore(null);

    expect(loadRememberedLanguage(store)).toBe("any");
    expect(store.value()).toBeNull();

    saveRememberedLanguage(store, "python");
    expect(store.value()).toBe('"python"');
    expect(serializeRememberedLanguage("python")).toBe('"python"');
    expect(loadRememberedLanguage(store)).toBe("python");

    saveRememberedLanguage(store, "any");
    expect(store.value()).toBe('"any"');
    expect(loadRememberedLanguage(store)).toBe("any");
  });

  it("lets a failed write throw and leaves a later read on the previous language", () => {
    const store = memoryStore('"go"');
    const broken: RememberedLanguageStore = {
      getItem(key) {
        return store.getItem(key);
      },
      setItem() {
        throw new Error("full");
      },
    };

    expect(() => saveRememberedLanguage(broken, "rust")).toThrow("full");
    expect(loadRememberedLanguage(store)).toBe("go");
  });
});

describe("opening passage from the remembered language", () => {
  it("draws the first snippet from the saved language", () => {
    const source = catalogOf([
      snippet("js-a", "javascript"),
      snippet("py-a", "python"),
      snippet("go-a", "go"),
    ]);
    const store = memoryStore('"python"');
    const language = loadRememberedLanguage(store);
    const session = openPassage(selectSnippetForLanguage(language, undefined, { source }));

    expect(language).toBe("python");
    expect(session.snippet.language).toBe("python");
    expect(session.snippet.id).toBe("py-a");
    expect(source.calls).toEqual([{ language: "python" }]);
  });

  it("uses the whole catalog when nothing usable is stored", () => {
    const source = catalogOf([
      snippet("js-a", "javascript"),
      snippet("py-a", "python"),
    ]);
    const language = loadRememberedLanguage(memoryStore(null));
    const session = openPassage(selectSnippetForLanguage(language, undefined, { source }));

    expect(language).toBe("any");
    expect(session.snippet.id).toBe("js-a");
    expect(source.calls).toEqual([{}]);
  });
});
