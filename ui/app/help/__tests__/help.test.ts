/**
 * The in-app help: the generated modules match the markdown (run scripts/gen-help.mjs), every language has the same
 * sections and diagrams, nothing is empty, and the language is resolved as documented in help/language.ts.
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HELP_SECTION_IDS, LANGUAGES, SECTION_TITLES, type HelpSection, type Language } from "../content";
import { helpHref, LABELS, LANGUAGE_NAMES, languageSwitchHref, loadSections, resolveLanguage } from "../language";

const root = new URL("../../../../", import.meta.url);
const SOURCE_DIRS: Record<Language, string> = { en: "docs/help", "pt-BR": "docs/help/pt-BR", es: "docs/help/es" };
const sources = (lang: Language) =>
  readdirSync(new URL(SOURCE_DIRS[lang], root))
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => ({ file: f, text: readFileSync(new URL(`${SOURCE_DIRS[lang]}/${f}`, root), "utf8") }));

const loaded = Object.fromEntries(await Promise.all(LANGUAGES.map(async (l) => [l, await loadSections(l)] as const))) as Record<Language, HelpSection[]>;

describe("help content", () => {
  it("every language has the same source files as English", () => {
    for (const lang of LANGUAGES) expect(sources(lang).map((s) => s.file), lang).toEqual(sources("en").map((s) => s.file));
  });

  it.each(LANGUAGES)("%s module matches the markdown (run scripts/gen-help.mjs)", (lang) => {
    const md = sources(lang).map((s) => s.text.replace(/<!--[\s\S]*?-->\n?/g, "").trim());
    expect(loaded[lang].map((s) => s.markdown)).toEqual(md);
  });

  it.each(LANGUAGES)("%s has the same section ids, in the same order, and the same diagram files as English", (lang) => {
    expect(loaded[lang].map((s) => s.id)).toEqual([...HELP_SECTION_IDS]);
    expect(loaded[lang].map((s) => s.diagrams.map((d) => d.src))).toEqual(loaded.en.map((s) => s.diagrams.map((d) => d.src)));
  });

  it.each(LANGUAGES)("%s: no section, title or diagram title is empty", (lang) => {
    for (const s of loaded[lang]) {
      expect(s.title.trim(), s.id).not.toBe("");
      expect(s.markdown.replace(/^#\s+.+$/m, "").trim().length, s.id).toBeGreaterThan(100);
      expect(SECTION_TITLES[lang][s.id]).toBe(s.title);
      for (const d of s.diagrams) expect(d.title.trim(), `${s.id} ${d.src}`).not.toBe("");
    }
  });

  it("translations translate the text and the diagram titles that are not product names", () => {
    for (const lang of ["pt-BR", "es"] as const) {
      loaded[lang].forEach((s, i) => expect(s.markdown, `${lang} ${s.id}`).not.toBe(loaded.en[i].markdown));
      const titles = (l: Language) => loaded[l].flatMap((s) => s.diagrams.map((d) => d.title));
      expect(titles(lang).filter((t, i) => t !== titles("en")[i]).length, lang).toBeGreaterThan(0);
    }
  });

  it.each(LANGUAGES)("%s keeps the structure of the English guide (headings, table rows, list items, code spans)", (lang) => {
    const shape = (md: string) => ({
      headings: md.split("\n").filter((l) => /^#{1,6} /.test(l)).map((l) => l.match(/^#+/)?.[0]).join(""),
      tableRows: (md.match(/^\|/gm) ?? []).length,
      listItems: (md.match(/^\s*(?:[-*]|\d+\.) /gm) ?? []).length,
      code: (md.match(/`[^`]+`/g) ?? []).sort(),
    });
    loaded[lang].forEach((s, i) => expect(shape(s.markdown), s.id).toEqual(shape(loaded.en[i].markdown)));
  });

  it.each(LANGUAGES)("%s names no environment other than the placeholder", (lang) => {
    for (const s of loaded[lang]) {
      expect(s.markdown.replace(/YOUR-ENVIRONMENT\.(apps|live)\.dynatrace\.com/g, ""), s.id).not.toMatch(/\.apps\.dynatrace\.com|\.live\.dynatrace\.com/);
      expect(s.markdown, s.id).not.toMatch(/dt0[a-z]\d{2}\.[A-Z0-9]{8,}/);
    }
  });
});

describe("help language", () => {
  it("prefers ?lang=, then the stored choice, then English; never the browser language", () => {
    expect(resolveLanguage({ query: "es", stored: "pt-BR" })).toBe("es");
    expect(resolveLanguage({ query: "xx", stored: "pt-BR" })).toBe("pt-BR");
    expect(resolveLanguage({ query: null, stored: "xx" })).toBe("en");
    expect(resolveLanguage({ stored: null })).toBe("en");
    expect(resolveLanguage({})).toBe("en");
  });

  it("switching the language keeps the section and sets ?lang=", () => {
    expect(languageSwitchHref("en", "pt-BR", "#agents")).toBe("/help?lang=pt-BR#agents");
    expect(languageSwitchHref("pt-BR", "es", "")).toBe("/help?lang=es");
    expect(languageSwitchHref("es", "es", "#cost")).toBeUndefined();
    expect(languageSwitchHref("es", null)).toBeUndefined();
    // Whatever the remembered choice, the new URL decides the language shown.
    const href = languageSwitchHref("en", "es", "#setup") ?? "";
    expect(resolveLanguage({ query: new URL(href, "https://help.invalid").searchParams.get("lang"), stored: "pt-BR" })).toBe("es");
  });

  it("builds shareable addresses", () => {
    expect(helpHref("en")).toBe("/help?lang=en");
    expect(helpHref("es", "agents")).toBe("/help?lang=es#agents");
  });

  it("every language has a name and every label", () => {
    for (const lang of LANGUAGES) {
      expect(LANGUAGE_NAMES[lang].trim()).not.toBe("");
      for (const [k, v] of Object.entries(LABELS[lang])) expect(v.trim(), `${lang} ${k}`).not.toBe("");
    }
  });
});
