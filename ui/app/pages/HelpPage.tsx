/**
 * In-app help — generated from docs/help/*.md (scripts/gen-help.mjs), so the in-app guide, the
 * README and the project page say the same thing. BPMN diagrams are bundled as assets.
 */
import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { PageLayout, Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Link, Text } from "@dynatrace/strato-components/typography";
import { Markdown } from "@dynatrace/strato-components/content";
import { HELP_SECTIONS } from "../help/content";
import { PageTitle } from "../components/ui";

export const HelpPage = () => {
  const loc = useLocation();
  useEffect(() => {
    const id = loc.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }, [loc.hash]);
  return (
    <PageLayout.Content>
      <Flex padding={24} gap={24} alignItems="flex-start">
        <Flex flexDirection="column" gap={6} style={{ position: "sticky", top: 16, minWidth: 220 }}>
          <Heading level={5}>Guide</Heading>
          {HELP_SECTIONS.map((s) => (
            <Link key={s.id} href={`#${s.id}`}>
              {s.title}
            </Link>
          ))}
        </Flex>
        <Flex flexDirection="column" gap={16} style={{ maxWidth: 1100, minWidth: 0, flex: 1 }}>
          <PageTitle title="Help" subtitle="How the Autonomous Command Center works, how to set it up, and what each agent does." />
          {HELP_SECTIONS.map((s) => (
            <Surface key={s.id} id={s.id} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
              <Markdown>{s.markdown}</Markdown>
              {s.diagrams.map((d) => (
                <Flex key={d.src} flexDirection="column" gap={6}>
                  <Text textStyle="small">{d.title}</Text>
                  <div style={{ overflowX: "auto", background: "#16161d", borderRadius: 8, padding: 8 }}>
                    <img src={d.src} alt={d.title} style={{ display: "block", minWidth: 1100, width: "100%" }} />
                  </div>
                </Flex>
              ))}
            </Surface>
          ))}
        </Flex>
      </Flex>
    </PageLayout.Content>
  );
};
