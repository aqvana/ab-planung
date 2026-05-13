/**
 * E-Mail-Template: Einladung zum Account-Setup.
 * Wird verschickt wenn ein Mitarbeiter / Team-Mitglied neu angelegt wird.
 */
import { Section, Text, Link } from "@react-email/components";
import { EmailLayout, styles } from "./_Layout";

export function InviteSetupEmail({
  displayName,
  setupUrl,
  inviterName,
  tenantName,
  ablaufDatum,
}: {
  displayName: string;
  setupUrl: string;
  inviterName: string;
  tenantName: string;
  ablaufDatum: string;
}) {
  return (
    <EmailLayout
      preview={`${inviterName} hat dich zu ${tenantName} eingeladen`}
      heading="Willkommen bei der Einsatzplanung"
    >
      <Text style={styles.text}>
        Hallo {displayName},
      </Text>
      <Text style={styles.text}>
        <strong>{inviterName}</strong> hat dich zur Einsatzplanung von{" "}
        <strong>{tenantName}</strong> eingeladen. Du kannst jetzt dein Passwort
        setzen und dich danach am System anmelden.
      </Text>

      <Section style={{ textAlign: "center", margin: "20px 0" }}>
        <Link href={setupUrl} style={styles.button}>
          Konto einrichten
        </Link>
      </Section>

      <Text style={styles.muted}>
        Falls der Button nicht funktioniert, kopiere diesen Link in den
        Browser:
      </Text>
      <Text style={{ ...styles.code, wordBreak: "break-all", display: "block" }}>
        {setupUrl}
      </Text>

      <Section style={styles.callout}>
        Aus Sicherheitsgründen ist dieser Link nur bis{" "}
        <strong>{ablaufDatum}</strong> gültig.
      </Section>

      <Text style={styles.muted}>
        Du hast diese Einladung nicht erwartet? Dann kannst du diese Mail
        ignorieren — der Link verfällt automatisch.
      </Text>
    </EmailLayout>
  );
}

export default InviteSetupEmail;
