/**
 * In-app help — generated from docs/help/*.md and its translations in docs/help/{pt-BR,es} (scripts/gen-help.mjs),
 * so the in-app guide, the README and the project page say the same thing. BPMN diagrams are bundled as assets.
 * Each language is loaded lazily; `?lang=` makes a link open in the language it was shared in (help/language.ts).
 */
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { PageLayout, Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Link, Text } from "@dynatrace/strato-components/typography";
import { Markdown, MessageContainer, ProgressCircle } from "@dynatrace/strato-components/content";
import { FormField, Label, Select } from "@dynatrace/strato-components/forms";
import { HELP_SECTION_IDS, LANGUAGES, SECTION_TITLES, type HelpSection, type Language } from "../help/content";
import { LABELS, LANGUAGE_NAMES, languageSwitchHref, loadSections, readStoredLanguage, resolveLanguage, storeLanguage } from "../help/language";
import { PageTitle } from "../components/ui";

/** Loads one language's sections lazily; `undefined` while loading, `null` when the chunk failed to load. */
function useSections(lang: Language): HelpSection[] | null | undefined {
  const [state, setState] = useState<{ lang: Language; sections: HelpSection[] | null } | undefined>();
  useEffect(() => {
    let alive = true;
    loadSections(lang).then(
      (sections) => alive && setState({ lang, sections }),
      () => alive && setState({ lang, sections: null }),
    );
    return () => {
      alive = false;
    };
  }, [lang]);
  return state?.lang === lang ? state.sections : undefined;
}

export const HelpPage = () => {
  const loc = useLocation();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  // One language for the whole page, derived from the URL (or the remembered choice) on every render, never copied
  // into state: the selector, the labels and the guide can never disagree.
  const lang = resolveLanguage({ query: search.get("lang"), stored: readStoredLanguage() });
  const labels = LABELS[lang];
  const sections = useSections(lang);

  // Scroll to the anchor once the sections are there (they arrive after the language's chunk loads).
  useEffect(() => {
    const id = loc.hash.slice(1);
    if (id && sections) document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }, [loc.hash, sections]);

  const chooseLanguage = (next: Language | null) => {
    const href = languageSwitchHref(lang, next, loc.hash);
    if (!href || !next) return;
    storeLanguage(next);
    navigate(href, { replace: true });
  };

  return (
    <PageLayout.Content>
      <Flex padding={24} gap={24} alignItems="flex-start">
        <Flex flexDirection="column" gap={6} style={{ position: "sticky", top: 16, minWidth: 220 }}>
          <Heading level={5}>{labels.guide}</Heading>
          {HELP_SECTION_IDS.map((id) => (
            <Link key={id} href={`#${id}`}>
              {SECTION_TITLES[lang][id]}
            </Link>
          ))}
        </Flex>
        <Flex flexDirection="column" gap={16} style={{ maxWidth: 1100, minWidth: 0, flex: 1 }}>
          <PageTitle
            title={labels.title}
            subtitle={labels.subtitle}
            actions={
              <FormField>
                <Label>{labels.language}</Label>
                <Select<Language> value={lang} onChange={chooseLanguage}>
                  <Select.Content>
                    {LANGUAGES.map((l) => (
                      <Select.Option key={l} value={l}>
                        {LANGUAGE_NAMES[l]}
                      </Select.Option>
                    ))}
                  </Select.Content>
                </Select>
              </FormField>
            }
          />
          {sections === undefined ? (
            <Flex justifyContent="center" padding={32}>
              <ProgressCircle aria-label={labels.loading} />
            </Flex>
          ) : sections === null ? (
            <MessageContainer variant="critical">
              <MessageContainer.Description>{labels.loadFailed}</MessageContainer.Description>
            </MessageContainer>
          ) : (
            sections.map((s) => (
              <Surface key={s.id} id={s.id} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
                <Markdown>{s.markdown}</Markdown>
                {s.diagrams.map((d) => (
                  <Flex key={d.src} flexDirection="column" gap={6}>
                    <Text textStyle="small">{d.title}</Text>
                    <div style={{ overflowX: "auto", borderRadius: 8 }}>
                      <img src={d.src} alt={d.title} style={{ display: "block", minWidth: 1100, width: "100%" }} />
                    </div>
                  </Flex>
                ))}
              </Surface>
            ))
          )}
        </Flex>
      </Flex>
    </PageLayout.Content>
  );
};
