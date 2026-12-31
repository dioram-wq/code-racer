import { describe, expect, it } from "vitest";
import { formatPersonalBestRow, personalBestRows, serializePersonalBests } from "./personal-bests.js";
import {
  copyPersonalBests,
  formatPersonalBestsCopy,
  PERSONAL_BESTS_COPY_COPIED,
  PERSONAL_BESTS_COPY_FAILED,
  personalBestsClipboard,
  personalBestsCopyKey,
  personalBestsCopyStatus,
  personalBestsCopyVisible,
  type PersonalBestsClipboard,
  type PersonalBestsCopyRecord,
} from "./personal-bests-copy.js";
import type { PersonalBests } from "./personal-bests.js";

const stored: PersonalBests = { typescript: 52, go: 20 };

function recordingClipboard(
  write: (text: string) => Promise<void> | void = () => undefined,
): PersonalBestsClipboard & { writes: string[] } {
  const writes: string[] = [];
  return {
    writes,
    async writeText(text: string) {
      writes.push(text);
      await write(text);
    },
  };
}

describe("formatPersonalBestsCopy", () => {
  it("prints a header and one line per catalog language", () => {
    expect(formatPersonalBestsCopy(stored)).toBe(
      ["code-racer · bests", ...personalBestRows(stored).map(formatPersonalBestRow)].join("\n"),
    );
    expect(formatPersonalBestsCopy(stored)).toBe(
      [
        "code-racer · bests",
        "javascript · none",
        "typescript · 52 wpm",
        "python · none",
        "go · 20 wpm",
        "rust · none",
      ].join("\n"),
    );
  });

  it("lists every language as none when nothing is stored", () => {
    expect(formatPersonalBestsCopy({})).toBe(
      [
        "code-racer · bests",
        "javascript · none",
        "typescript · none",
        "python · none",
        "go · none",
        "rust · none",
      ].join("\n"),
    );
  });

  it("keeps a zero best as a stored figure", () => {
    expect(formatPersonalBestsCopy({ python: 0 })).toContain("python · 0 wpm");
    expect(formatPersonalBestsCopy({ python: 0 })).toContain("typescript · none");
  });
});

describe("personalBestsCopyVisible", () => {
  it("shows the command only when at least one best is stored", () => {
    expect(personalBestsCopyVisible(stored, false)).toBe(true);
    expect(personalBestsCopyVisible({ python: 0 }, false)).toBe(true);
    expect(personalBestsCopyVisible({}, false)).toBe(false);
    expect(personalBestsCopyVisible(stored, true)).toBe(false);
    expect(personalBestsCopyVisible({}, true)).toBe(false);
  });
});

describe("personalBestsCopyKey", () => {
  it("changes when a stored language or figure changes", () => {
    const first = personalBestsCopyKey(stored);
    expect(personalBestsCopyKey(stored)).toBe(first);
    expect(first).toBe(serializePersonalBests(stored));
    expect(personalBestsCopyKey({ typescript: 52 })).not.toBe(first);
    expect(personalBestsCopyKey({ typescript: 53, go: 20 })).not.toBe(first);
    expect(personalBestsCopyKey({})).toBe("{}");
  });
});

describe("personalBestsCopyStatus", () => {
  const key = personalBestsCopyKey(stored);
  const copied: PersonalBestsCopyRecord = { key, text: PERSONAL_BESTS_COPY_COPIED };

  it("shows the stored status only for the bests that were copied", () => {
    expect(personalBestsCopyStatus(copied, true, key)).toBe(PERSONAL_BESTS_COPY_COPIED);
    expect(
      personalBestsCopyStatus(
        { key, text: PERSONAL_BESTS_COPY_FAILED } satisfies PersonalBestsCopyRecord,
        true,
        key,
      ),
    ).toBe(PERSONAL_BESTS_COPY_FAILED);
  });

  it("clears the status when the bests change or the command hides", () => {
    expect(personalBestsCopyStatus(copied, false, key)).toBeUndefined();
    expect(personalBestsCopyStatus(copied, true, undefined)).toBeUndefined();
    expect(personalBestsCopyStatus(undefined, true, key)).toBeUndefined();
    expect(
      personalBestsCopyStatus(copied, true, personalBestsCopyKey({ typescript: 60 })),
    ).toBeUndefined();
    expect(personalBestsCopyStatus(copied, false, undefined)).toBeUndefined();
  });
});

describe("personalBestsClipboard", () => {
  it("returns a writer when writeText is a function, and nothing otherwise", async () => {
    const writes: string[] = [];
    const clipboard = {
      writeText(text: string) {
        writes.push(text);
        return Promise.resolve();
      },
    };
    const writer = personalBestsClipboard({ clipboard });
    expect(writer).toBeDefined();
    await writer?.writeText("code-racer · bests");
    expect(writes).toEqual(["code-racer · bests"]);

    expect(personalBestsClipboard(undefined)).toBeUndefined();
    expect(personalBestsClipboard({})).toBeUndefined();
    expect(personalBestsClipboard({ clipboard: {} })).toBeUndefined();
    expect(personalBestsClipboard({ clipboard: { writeText: "nope" } })).toBeUndefined();
  });

  it("keeps writeText bound to the clipboard object", async () => {
    const clipboard = {
      written: "",
      writeText(this: { written: string }, text: string) {
        this.written = text;
        return Promise.resolve();
      },
    };
    const writer = personalBestsClipboard({ clipboard });
    await writer?.writeText("bound");
    expect(clipboard.written).toBe("bound");
  });
});

describe("copyPersonalBests", () => {
  it("writes the formatted list and reports copied", async () => {
    const clipboard = recordingClipboard();

    await expect(copyPersonalBests(stored, clipboard)).resolves.toBe(PERSONAL_BESTS_COPY_COPIED);
    expect(clipboard.writes).toEqual([formatPersonalBestsCopy(stored)]);
  });

  it("reports could not copy when the clipboard is missing or cannot write", async () => {
    await expect(copyPersonalBests(stored, undefined)).resolves.toBe(PERSONAL_BESTS_COPY_FAILED);
    await expect(
      copyPersonalBests(stored, {
        writeText: undefined as unknown as PersonalBestsClipboard["writeText"],
      }),
    ).resolves.toBe(PERSONAL_BESTS_COPY_FAILED);
  });

  it("reports could not copy when the write rejects, and does not throw", async () => {
    const clipboard = recordingClipboard(() => Promise.reject(new Error("denied")));

    await expect(copyPersonalBests(stored, clipboard)).resolves.toBe(PERSONAL_BESTS_COPY_FAILED);
    expect(clipboard.writes).toEqual([formatPersonalBestsCopy(stored)]);
  });

  it("reports could not copy when writeText throws before returning a promise", async () => {
    const clipboard: PersonalBestsClipboard = {
      writeText() {
        throw new Error("blocked");
      },
    };

    await expect(copyPersonalBests(stored, clipboard)).resolves.toBe(PERSONAL_BESTS_COPY_FAILED);
  });

  it("copies through a navigator-shaped clipboard", async () => {
    const writes: string[] = [];
    const writer = personalBestsClipboard({
      clipboard: {
        writeText(text: string) {
          writes.push(text);
          return Promise.resolve();
        },
      },
    });

    await expect(copyPersonalBests({ rust: 36 }, writer)).resolves.toBe(PERSONAL_BESTS_COPY_COPIED);
    expect(writes).toEqual([formatPersonalBestsCopy({ rust: 36 })]);

    await expect(copyPersonalBests(stored, personalBestsClipboard({}))).resolves.toBe(
      PERSONAL_BESTS_COPY_FAILED,
    );
  });
});
