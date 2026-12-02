/**
 * Card used by the incident and approval screens: padding 16, title and right-side meta vertically centred,
 * inner boxes padded 12. Strato Surface and design tokens only.
 */
import React from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Borders from "@dynatrace/strato-design-tokens/borders";

export const Card = ({
  title,
  icon,
  meta,
  children,
  style,
}: {
  title: string;
  icon?: React.ReactNode;
  meta?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) => (
  <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0, ...style }}>
    <Flex alignItems="center" gap={8} style={{ minHeight: 24 }}>
      {icon && <span style={{ display: "inline-flex", flex: "none" }}>{icon}</span>}
      <Heading level={5} style={{ minWidth: 0 }}>
        {title}
      </Heading>
      {meta && <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", flex: "none" }}>{meta}</span>}
    </Flex>
    {children}
  </Surface>
);

/** Inner box (12 px padding) inside a card. */
export const InnerBox = ({ children, tone = "neutral", style }: { children: React.ReactNode; tone?: "neutral" | "warning"; style?: React.CSSProperties }) => (
  <div
    style={{
      background: tone === "warning" ? Colors.Background.Container.Warning.Default : Colors.Background.Container.Neutral.Subdued,
      border: `1px solid ${tone === "warning" ? Colors.Border.Warning.Accent : Colors.Border.Neutral.Default}`,
      borderRadius: Borders.Radius.Container.Default,
      padding: 12,
      display: "flex",
      flexDirection: "column",
      gap: 8,
      minWidth: 0,
      ...style,
    }}
  >
    {children}
  </div>
);

/** Numbers: proportional font with tabular figures (Roboto Mono spreads thousands separators apart). */
export const NUM: React.CSSProperties = { fontVariantNumeric: "tabular-nums" };
