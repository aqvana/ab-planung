import { Section, Text, Link } from "@react-email/components";
import { EmailLayout, styles } from "./_Layout";

export function PasswordResetEmail({
  displayName,
  resetUrl,
  ablaufDatum,
}: {
  displayName: string;
  resetUrl: string;
  ablaufDatum: string;
}) {
  return (
    <EmailLayout
      preview="Passwort zurücksetzen"
      heading="Passwort zurücksetzen"
    >
      <Text style={styles.text}>Hallo {displayName},</Text>
      <Text style={styles.text}>
        Du (oder jemand mit Zugang zu deiner E-Mail) hat eine Passwort-
        Zurücksetzung angefordert. Klick auf den Button um ein neues Passwort
        zu setzen:
      </Text>

      <Section style={{ textAlign: "center", margin: "20px 0" }}>
        <Link href={resetUrl} style={styles.button}>
          Neues Passwort setzen
        </Link>
      </Section>

      <Text style={styles.muted}>
        Falls der Button nicht funktioniert, kopiere diesen Link:
      </Text>
      <Text style={{ ...styles.code, wordBreak: "break-all", display: "block" }}>
        {resetUrl}
      </Text>

      <Section style={styles.callout}>
        Der Link ist nur bis <strong>{ablaufDatum}</strong> gültig.
      </Section>

      <Text style={styles.muted}>
        Du hast keine Zurücksetzung angefordert? Dann ignoriere diese Mail —
        es passiert nichts. Falls du verdächtige Aktivität bemerkst, melde
        dich beim Administrator.
      </Text>
    </EmailLayout>
  );
}

export default PasswordResetEmail;
