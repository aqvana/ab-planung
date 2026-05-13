/**
 * Gemeinsames Email-Layout fuer alle ab-planung Templates.
 * Aurora-Branding minimal — keine externen Bilder, alles inline.
 */
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

export function EmailLayout({
  preview,
  heading,
  children,
}: {
  preview: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Html lang="de">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={brandSection}>
            <Text style={brandText}>
              <span style={{ color: "#1f8aa0" }}>ab</span>
              <span style={{ color: "#2da678" }}>·</span>
              <span style={{ color: "#1f8aa0" }}>planung</span>
            </Text>
          </Section>
          <Heading style={h1}>{heading}</Heading>
          {children}
          <Section style={footer}>
            <Text style={footerText}>
              Alltagsbegleiter Planung · automatische Mail · nicht
              antworten
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const body: React.CSSProperties = {
  backgroundColor: "#f4f7f8",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  margin: 0,
  padding: 0,
};

const container: React.CSSProperties = {
  maxWidth: 560,
  margin: "0 auto",
  padding: "32px 24px",
  backgroundColor: "#ffffff",
  borderRadius: 10,
};

const brandSection: React.CSSProperties = {
  marginBottom: 24,
  paddingBottom: 16,
  borderBottom: "1px solid #dee7e9",
};

const brandText: React.CSSProperties = {
  fontSize: 18,
  fontWeight: 700,
  margin: 0,
  letterSpacing: "-0.02em",
};

const h1: React.CSSProperties = {
  fontSize: 22,
  fontWeight: 600,
  color: "#0b1d22",
  letterSpacing: "-0.015em",
  marginTop: 0,
  marginBottom: 16,
};

const footer: React.CSSProperties = {
  marginTop: 32,
  paddingTop: 16,
  borderTop: "1px solid #dee7e9",
};

const footerText: React.CSSProperties = {
  fontSize: 12,
  color: "#6a8a92",
  margin: 0,
};

export const styles = {
  text: {
    fontSize: 14,
    color: "#0b1d22",
    lineHeight: 1.55,
    margin: "0 0 14px 0",
  } as React.CSSProperties,
  button: {
    display: "inline-block",
    padding: "10px 22px",
    background: "linear-gradient(135deg, #1f8aa0 0%, #2da678 100%)",
    color: "#ffffff",
    fontWeight: 600,
    fontSize: 14,
    textDecoration: "none",
    borderRadius: 8,
    marginTop: 4,
    marginBottom: 14,
  } as React.CSSProperties,
  code: {
    display: "inline-block",
    padding: "6px 10px",
    background: "#eef3f5",
    border: "1px solid #dee7e9",
    borderRadius: 6,
    fontFamily: "ui-monospace, Menlo, Consolas, monospace",
    fontSize: 13,
    color: "#0b1d22",
  } as React.CSSProperties,
  callout: {
    padding: "12px 16px",
    background: "#eef3f5",
    borderLeft: "3px solid #1f8aa0",
    margin: "16px 0",
    fontSize: 13,
    color: "#3e6772",
    lineHeight: 1.5,
  } as React.CSSProperties,
  muted: {
    fontSize: 12,
    color: "#6a8a92",
    margin: "0 0 8px 0",
    lineHeight: 1.5,
  } as React.CSSProperties,
};
