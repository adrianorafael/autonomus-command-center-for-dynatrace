/**
 * ITIL governance building blocks: sync strip, practice lanes, record cards, recurrence and sync log.
 * A mirror of the ITSM, never an editor: no card edits a record. Strato components and tokens only.
 */
import React from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import { InformationIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { Subtle } from "../ui";

export const Mono = ({ children, tone }: { children: React.ReactNode; tone?: string }) => (
  <Text style={{ fontFamily: "monospace", fontWeight: 600, color: tone ?? Colors.Text.Primary.Default, whiteSpace: "nowrap" }}>{children}</Text>
);

/** Status dot paired with text (colour never alone). */
export const Dot = ({ tone, children }: { tone: "success" | "warning" | "critical" | "neutral"; children: React.ReactNode }) => {
  const color = tone === "neutral" ? Colors.Text.Neutral.Subdued : Colors.Text[tone === "success" ? "Success" : tone === "warning" ? "Warning" : "Critical"].Default;
  return (
    <Flex alignItems="center" gap={8} style={{ minWidth: 0 }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: "50%", background: color, flex: "none" }} />
      <Text textStyle="small" style={{ color }}>
        {children}
      </Text>
    </Flex>
  );
};

/** One ITIL practice: common region with a header, a stack of cards and a footer (Gestalt common region). */
export const Lane = ({
  icon,
  title,
  practice,
  footer,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  practice: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
    <Flex justifyContent="space-between" alignItems="center" gap={8} flexWrap="wrap">
      <Flex alignItems="center" gap={8}>
        {icon}
        <Heading level={5}>{title}</Heading>
      </Flex>
      <Subtle>{practice}</Subtle>
    </Flex>
    <Flex flexDirection="column" gap={8} style={{ flex: 1, minWidth: 0 }}>
      {children}
    </Flex>
    {footer && (
      <Flex alignItems="center" justifyContent="space-between" gap={8} flexWrap="wrap" style={{ borderTop: `1px solid ${Colors.Border.Neutral.Default}`, paddingTop: 12 }}>
        {footer}
      </Flex>
    )}
  </Surface>
);

/** A record card. Selecting it focuses the incident it belongs to; the record itself lives in the ITSM. */
export const RecordCard = ({
  selected,
  dashed,
  onSelect,
  children,
}: {
  selected?: boolean;
  dashed?: boolean;
  onSelect?: () => void;
  children: React.ReactNode;
}) => {
  const style: React.CSSProperties = {
    padding: 12,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    textAlign: "left",
    font: "inherit",
    color: "inherit",
    width: "100%",
    minWidth: 0,
    borderStyle: dashed ? "dashed" : undefined,
    borderColor: dashed ? Colors.Border.Primary.Default : undefined,
  };
  return onSelect ? (
    <Surface as="button" onClick={onSelect} selected={selected} aria-pressed={!!selected} style={{ ...style, cursor: "pointer" }}>
      {children}
    </Surface>
  ) : (
    <Surface selected={selected} style={style}>
      {children}
    </Surface>
  );
};

export const CardHead = ({ number, children }: { number: React.ReactNode; children?: React.ReactNode }) => (
  <Flex alignItems="center" gap={8} flexWrap="wrap">
    {number}
    <Flex alignItems="center" gap={8} flexWrap="wrap" style={{ marginLeft: "auto" }}>
      {children}
    </Flex>
  </Flex>
);

export const CardTitle = ({ children, dim }: { children: React.ReactNode; dim?: boolean }) => (
  <Text textStyle="base-emphasized" style={{ color: dim ? Colors.Text.Neutral.Subdued : undefined, overflowWrap: "anywhere" }}>
    {children}
  </Text>
);

export const MetaLine = ({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) => (
  <Flex alignItems="flex-start" gap={8} style={{ color: Colors.Text.Neutral.Subdued, minWidth: 0 }}>
    {icon && <span style={{ display: "inline-flex", flex: "none", marginTop: 1 }}>{icon}</span>}
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, overflowWrap: "anywhere" }}>
      {children}
    </Text>
  </Flex>
);

export const EmptyCard = ({ children }: { children: React.ReactNode }) => (
  <Surface style={{ padding: 12, borderStyle: "dashed" }}>
    <Subtle>{children}</Subtle>
  </Surface>
);

export const InfoNote = ({ children }: { children: React.ReactNode }) => (
  <Flex gap={8} alignItems="flex-start" style={{ padding: 12, border: `1px dashed ${Colors.Border.Neutral.Default}`, borderRadius: 8, color: Colors.Text.Neutral.Subdued }}>
    <InformationIcon style={{ flex: "none", marginTop: 2 }} />
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      {children}
    </Text>
  </Flex>
);

/** Incidents per service in 30 days, drawn as one segment per incident (shape and number, not colour alone). */
export const RecurrenceRow = ({ service, count, max }: { service: string; count: number; max: number }) => {
  const recurs = count > 1;
  const fill = recurs ? Colors.Border.Warning.Accent : Colors.Border.Neutral.Accent;
  return (
    <Flex flexDirection="column" gap={4}>
      <Flex justifyContent="space-between" gap={8}>
        <Strong style={{ overflowWrap: "anywhere" }}>{service}</Strong>
        <Text style={{ fontWeight: 700, color: recurs ? Colors.Text.Warning.Default : Colors.Text.Neutral.Default }}>{count}</Text>
      </Flex>
      <Flex gap={4} aria-hidden>
        {Array.from({ length: Math.max(max, 1) }, (_, i) => (
          <span key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i < count ? fill : Colors.Background.Field.Neutral.Default }} />
        ))}
      </Flex>
      <Subtle>{count} ACC incidents touched this service</Subtle>
    </Flex>
  );
};

/** Direction is shown only when the actor proves it (an ACC agent wrote to the ITSM); otherwise the actor is named. */
export const DirectionChip = ({ outbound, actor }: { outbound: boolean; actor: string }) => (
  <Chip size="condensed" color={outbound ? "primary" : "neutral"}>
    {outbound ? "ACC → ITSM" : actor}
  </Chip>
);
