/**
 * Language of the in-app Help: which one to show, how to remember it, and the few labels around the guide.
 *
 * The guide comes in English, Portuguese (BR) and Spanish. A shared /help link must open in the language it was
 * shared in, and a reader's own choice should survive the next visit. Precedence:
 * `?lang=` in the URL > the choice remembered in this browser > English.
 * The browser language is deliberately not used: the app itself is English. Only an explicit choice in the selector
 * is remembered; opening someone's link never overwrites it.
 */
import { isLanguage, type HelpSection, type Language } from "./content";

export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", "pt-BR": "Português (BR)", es: "Español" };

const STORAGE_KEY = "acc.help-language.v1";

export function resolveLanguage(input: { query?: string | null; stored?: string | null }): Language {
  if (isLanguage(input.query)) return input.query;
  if (isLanguage(input.stored)) return input.stored;
  return "en";
}

export function readStoredLanguage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeLanguage(lang: Language): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // storage unavailable: the choice lasts while the URL carries ?lang=
  }
}

/** The in-app address of the Help in a language, with an optional section anchor; shareable as is. */
export function helpHref(lang: Language, hash?: string): string {
  const id = hash?.replace(/^#/, "");
  return `/help?lang=${encodeURIComponent(lang)}${id ? `#${id}` : ""}`;
}

/**
 * Where the selector goes when the reader picks `next` while `current` is shown: the same section in the new
 * language (section ids are the same in every language), with `?lang=` set so the URL, the selector and the content
 * always name the same language. `undefined` when nothing changes.
 */
export function languageSwitchHref(current: Language, next: Language | null | undefined, hash = ""): string | undefined {
  if (!next || !isLanguage(next) || next === current) return undefined;
  return helpHref(next, hash);
}

/**
 * Lazy loading: one literal import() per language, so the bundler splits each into its own chunk. A computed path
 * would defeat the split.
 */
export function loadSections(lang: Language): Promise<HelpSection[]> {
  switch (lang) {
    case "pt-BR":
      return import("./generated/pt-BR").then((m) => m.default);
    case "es":
      return import("./generated/es").then((m) => m.default);
    default:
      return import("./generated/en").then((m) => m.default);
  }
}

export interface HelpLabels {
  title: string;
  subtitle: string;
  guide: string;
  language: string;
  loading: string;
  loadFailed: string;
}

export const LABELS: Record<Language, HelpLabels> = {
  en: {
    title: "Help",
    subtitle: "How the Autonomous Command Center works, how to set it up, and what each agent does.",
    guide: "Guide",
    language: "Language",
    loading: "Loading the guide…",
    loadFailed: "The guide could not be loaded. Reload the page to try again.",
  },
  "pt-BR": {
    title: "Ajuda",
    subtitle: "Como o Autonomous Command Center funciona, como configurá-lo e o que cada agente faz.",
    guide: "Guia",
    language: "Idioma",
    loading: "Carregando o guia…",
    loadFailed: "Não foi possível carregar o guia. Recarregue a página para tentar de novo.",
  },
  es: {
    title: "Ayuda",
    subtitle: "Cómo funciona el Autonomous Command Center, cómo configurarlo y qué hace cada agente.",
    guide: "Guía",
    language: "Idioma",
    loading: "Cargando la guía…",
    loadFailed: "No se pudo cargar la guía. Vuelve a cargar la página para intentarlo de nuevo.",
  },
};
