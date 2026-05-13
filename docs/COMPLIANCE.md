# Compliance · DSGVO + Pflegekassen-Audit

> Was bei einem Datenschutz-/Pflegekassen-Audit gefragt wird und wo wir
> stehen. **Wichtig**: das hier ist Doku zum aktuellen Stand — kein
> juristisches Gutachten. Vor Produktiv-Live mit Steffen den Datenschutz-
> Beauftragten bzw. eine Rechtsanwältin konsultieren.

## Inhalt
- [Verarbeitete personenbezogene Daten](#verarbeitete-personenbezogene-daten)
- [Verarbeitungs-Verzeichnis](#verarbeitungs-verzeichnis)
- [Rechtsgrundlage](#rechtsgrundlage)
- [Auftragsverarbeiter (AVV-Pflicht)](#auftragsverarbeiter-avv-pflicht)
- [Technische Schutzmaßnahmen](#technische-schutzmaßnahmen)
- [Betroffenenrechte](#betroffenenrechte)
- [Aufbewahrungsfristen](#aufbewahrungsfristen)
- [Datenschutz-Beauftragter](#datenschutz-beauftragter-dsb)
- [Cookie-Einsatz](#cookie-einsatz)
- [Sub-Auftragnehmer-Kette](#sub-auftragnehmer-kette)
- [Notfall-Prozess](#notfall-prozess-datenschutz-vorfall)
- [Compliance-TODOs vor Live-Gang](#compliance-todos-vor-live-gang)

---

## Verarbeitete personenbezogene Daten

### Kategorie A — **Patient-Daten** (hochsensibel, Art. 9 DSGVO Gesundheitsdaten!)

| Datenfeld | Pflicht? | Encryption | Verwendung |
|---|:---:|:---:|---|
| Vor- und Nachname | ✅ | nein | Identifikation, UI |
| Adresse (Straße + PLZ + Ort) | ✅ | nein | Geocoding, Routenplanung |
| Geburtsdatum | optional | ✅ | Altersanzeige im Pflege-Kontext |
| Telefon | optional | ✅ | Pfleger-Tap-to-Call |
| E-Mail | optional | nein | Kontakt |
| Kundennummer | optional | nein | interne Referenz |
| Versicherten-Nummer | optional | ✅ | Abrechnung |
| Versicherung (Name) | optional | nein | Abrechnungskontext |
| Pflegegrad (1-5) | optional | nein | Quali-Match-Logik |
| Besonderheiten-Text | optional | nein | für Pfleger-Hinweise (Schlüssel, Hund, etc.) |
| Notfallkontakt | optional | nein | im Notfall |
| Lat/Lng (Geocoded) | auto | nein | Routenplanung |
| Status (AKTIV/INAKTIV/…) | ✅ | nein | Workflow |

**Rechtsgrundlage**: Art. 9 Abs. 2 lit. h DSGVO (Gesundheitsversorgung) +
SGB XI / SGB V Pflegekassen-Verträge.

### Kategorie B — **Mitarbeiter-Daten** (sensibel)

| Datenfeld | Encryption |
|---|:---:|
| Vor- und Nachname | nein |
| Personalnummer | nein |
| E-Mail | nein |
| Telefon | ✅ |
| Adresse | nein (für Wegzeit-Berechnung notwendig) |
| Anstellungsart + Wochenstunden | nein |
| Beschäftigungsbeginn | nein |
| Qualifikationen | nein |
| Fahrzeug-Typ | nein |
| Blockungen (Urlaub/Krankheit + Grund) | nein |
| MitarbeiterIn-Status | nein |

**Rechtsgrundlage**: Art. 6 Abs. 1 lit. b DSGVO (Arbeitsvertragsdurchführung).

### Kategorie C — **Account-Daten**

| Datenfeld | Encryption | Wo |
|---|:---:|---|
| E-Mail | nein | `GlobalUser.email` |
| Passwort-Hash | ✅ (Argon2id) | `GlobalUser.passwordHash` |
| 2FA-Secret | ✅ AES-GCM | `GlobalUser.totpSecretEnc` |
| Backup-Codes | ✅ AES-GCM | `GlobalUser.backupCodesEnc` |
| Recovery-Key-Hash | ✅ AES-GCM | `GlobalUser.recoveryKeyWrapped` |
| Last Login + Login-Attempts | nein | `LoginAttempt` |
| IP-Adressen im AuditLog | nein | `AuditLog.ip` |

### Kategorie D — **Termin- und Workflow-Daten**
- Termin-Daten (Start, Ende, Patient + MA, Status, Notiz, Ausfall-Grund)
- Klärungs-Markierungen
- Multi-Score-Analyse-Ergebnisse
- Audit-Trail (jede mutierende Aktion)

---

## Verarbeitungs-Verzeichnis

Pflicht nach Art. 30 DSGVO. Muss Steffen für den Pflegebetrieb führen.

Minimales Template (zur Erstellung):

```
Verarbeitung: "Einsatzplanung Pflegedienst"
Verantwortlicher: Alltagsbegleiter [Vollständige Firmierung]
Zweck: Planung, Durchführung und Dokumentation ambulanter Pflegeleistungen
Rechtsgrundlage: Art. 9 Abs. 2 lit. h DSGVO + SGB V/XI
Betroffene Kategorien: Patienten, Mitarbeiter
Datenkategorien: siehe oben Kategorie A + B
Empfänger: Pflegekassen (Abrechnung), Auftragsverarbeiter (s.u.)
Drittland-Transfer: bei Google Maps + Resend ggf. USA — AVV mit
                    SCC-Erweiterung (Standard Contractual Clauses)
Löschfrist: 10 Jahre nach Beendigung der Pflege (§ 113 SGB XI)
TOMs: AES-256-GCM Encryption, Argon2id, 2FA für Owner, Audit-Log,
      RBAC, Multi-Mandant-Trennung
```

---

## Rechtsgrundlage

### Patient-Daten
**Art. 9 Abs. 2 lit. h DSGVO** (Gesundheitsversorgung, vom Berufsgeheimnis
gebunden) **+ SGB XI § 113** (Pflegeversicherung — Aufbewahrungspflicht 10 Jahre)
**+ Pflegevertrag** zwischen Alltagsbegleiter und Patient/Angehörigem.

### Mitarbeiter-Daten
**Art. 6 Abs. 1 lit. b DSGVO** (Vertragsdurchführung) **+ § 26 BDSG** (Beschäftigtendatenschutz).

### Logging / AuditLog
**Art. 6 Abs. 1 lit. f DSGVO** (Berechtigtes Interesse — IT-Sicherheit + Compliance-Nachweis) **+ Art. 32 DSGVO** (Sicherheit der Verarbeitung).

---

## Auftragsverarbeiter (AVV-Pflicht)

Vor Live-Gang **müssen AVVs (Auftragsverarbeitungs-Verträge) nach Art. 28
DSGVO** mit folgenden Dienstleistern abgeschlossen werden:

| Dienstleister | Wozu | AVV-Link | Status |
|---|---|---|---|
| **Hetzner Online GmbH** | Hosting (Server in DE) | [Hetzner AVV](https://www.hetzner.com/de/legal/data-processing-agreement) | 🟥 noch nicht abgeschlossen |
| **Resend** (resend.com) | E-Mail-Versand | [Resend DPA](https://resend.com/legal/dpa) — auf Anfrage | 🟥 |
| **Google Cloud / Maps Platform** | Geocoding + ÖPNV-Routing (Phase 2) | [Google Cloud DPA](https://cloud.google.com/terms/data-processing-addendum) | 🟥 (nur falls Google aktiviert) |
| **GitHub (Microsoft)** | Code-Hosting + Container-Registry + CI | [GitHub DPA](https://github.com/customer-terms/data-protection-agreement) | 🟥 (nur falls private Repos mit personenbezogenen Daten zur Build-Zeit) |

> **Wichtig**: GitHub-Repo enthält Code aber **keine** Produktions-Daten — der DPA-Bedarf ist hier umstritten. Vorsicht: Repo nicht versehentlich mit `.env`-Files commiten!

### Hetzner Storage-Box (für Backups)
Wenn das Backup auf Hetzner-Storage-Box läuft → Im Hetzner-AVV mit umfasst. Backups sind **verschlüsselte Postgres-Dumps** (pgcrypto-Spalten bleiben verschlüsselt) → minimaler Schaden bei Kompromittierung.

### CDN / Tile-Server
- **OpenStreetMap Tiles** (`*.tile.openstreetmap.org`): kostenlos, Datenschutz-Erklärung der OSMF.
- **Carto Basemaps**: kann optional aus CSP raus wenn nicht genutzt.

---

## Technische Schutzmaßnahmen (TOMs Art. 32 DSGVO)

| Maßnahme | Umsetzung |
|---|---|
| **Verschlüsselung at Rest** | pgcrypto AES-256-GCM für PII-Felder + Backups |
| **Verschlüsselung in Transit** | HTTPS (TLS 1.2+) via Let's Encrypt, HSTS, kein HTTP |
| **Pseudonymisierung** | Patient-Kundennummern statt Namen in Excel-Exports |
| **Zugriffskontrolle** | RBAC (Owner/Planer/Pfleger), Multi-Mandant-Isolation |
| **Eingabekontrolle** | AuditLog auf jeder mutierenden Aktion + IP + UA + Zeitstempel |
| **Verfügbarkeit** | tägliche Backups, Storage-Box, Restore-Test 1x/Quartal |
| **Belastbarkeit** | Health-Endpoint, externes Uptime-Monitoring, Auto-Restart |
| **Rasche Wiederherstellung** | Backup-Restore-Doku in OPERATIONS.md |
| **Verfahren zur regelmäßigen Überprüfung** | Penetration-Test ggf. extern (jährlich empfohlen) |

Datenschutzerklärung muss die TOMs beschreiben — siehe `app/datenschutz/page.tsx` (Phase-2-TODO).

---

## Betroffenenrechte (Art. 15-22 DSGVO)

### Auskunftsrecht (Art. 15)
Patient/MA kann verlangen welche Daten gespeichert sind.
- **Aktuell**: Owner exportiert manuell aus DB
- **Phase 2-TODO**: Self-Service-„Daten-Export"-Button auf Patient-Detail-Page (JSON-Datei)

### Berichtigung (Art. 16)
- ✅ Owner/Planer kann Stammdaten jederzeit in der UI ändern
- ✅ Pfleger kann Notizen ergänzen

### Löschung / „Recht auf Vergessen" (Art. 17)
- **Eingeschränkt durch SGB XI §113 — 10 Jahre Aufbewahrungspflicht!**
- Sofort-Löschung **nicht möglich** während Aufbewahrungsfrist
- Stattdessen: Status `GESTORBEN/GEKUENDIGT` + Archivierung
- **Phase 3-TODO**: automatische Anonymisierungs-Routine nach 10 Jahren (Name → „X.X.", Adresse → null, Telefon → null, behält statistische Daten)

### Datenübertragbarkeit (Art. 20)
- Excel-Export für Termine + Patient-Stammdaten (JSON) = Phase 2-TODO

### Widerspruch + Einschränkung (Art. 21-22)
- Manuell durch Owner umsetzbar (Status-Änderung)

### Beschwerderecht (Art. 77)
- Aufsichtsbehörde Berlin: BlnBDI ([datenschutz-berlin.de](https://datenschutz-berlin.de))
- Sachsen: SDB
- MV: LfDI MV

---

## Aufbewahrungsfristen

| Daten | Frist | Grundlage |
|---|---|---|
| Patient-Stammdaten + Termine | **10 Jahre** nach Pflege-Ende | SGB XI §113 |
| Abrechnungs-Belege | **10 Jahre** | AO §147 |
| AuditLog | **10 Jahre** | dito (für Compliance-Nachweis) |
| Mitarbeiter-Daten | **3 Jahre** nach Beschäftigungs-Ende | BGB §195 |
| Login-Attempts | **6 Monate** | berechtigt aus Sicherheits-Gründen |
| Session-Daten (Redis) | **12 Stunden TTL** | sofort weg |

### Implementierung
- Soft-Delete-Pattern: `archived=true` + `archivedAt`
- Hard-Delete erst nach Ablauf der Frist (Cron-Job Phase-2-TODO)
- Tabellen mit retention-relevanten Daten: `Patient`, `Mitarbeiter`, `Termin`, `AuditLog`

---

## Datenschutz-Beauftragter (DSB)

**Pflicht nach Art. 37 DSGVO**:
- wenn **>20 Personen** ständig mit der Verarbeitung von personenbezogenen Daten beschäftigt sind
- oder Verarbeitung „besonderer Kategorien" (Gesundheitsdaten = JA bei Pflege)

→ **Alltagsbegleiter braucht einen DSB**, sobald mehr als ~20 Pfleger
mit dem System arbeiten (was schnell der Fall ist).

### Optionen
- **Interne DSB**: ein Mitarbeiter mit DSB-Zertifizierung (z.B. nach IHK-Kurs ~1.500 €)
- **Externe DSB**: spezialisierte Anwaltskanzlei oder DSB-Dienstleister (~80-150 €/Monat)

→ **Empfehlung**: extern, sauber, keine Interessenkonflikte. Über Pflege-Verband oder Bundesverband ambulanter Pflegedienste eine Empfehlung holen.

### Was der DSB macht
- Verarbeitungs-Verzeichnis pflegen
- Datenschutz-Folgenabschätzung (DSFA) für ab-planung erstellen (**Pflicht** wegen Gesundheitsdaten + automatisierter Entscheidungen wie Multi-Score-Zuweisung!)
- Meldewege bei Datenschutz-Vorfall
- Schulung der MA

---

## Cookie-Einsatz

ab-planung setzt **keine** Marketing-/Analyse-Cookies. Nur **technisch notwendige**:

| Cookie | Zweck | Dauer | DSGVO-Klassifikation |
|---|---|---|---|
| `abp-session` | Login-Session (JWT) | 12 h | technisch notwendig (Art. 6 lit. f) — **kein Opt-In nötig** |
| `abp-tenant` | aktiver Standort | 30 Tage | technisch notwendig |
| `abp-theme` | Light/Dark-Mode | 1 Jahr | technisch notwendig |

**Cookie-Banner**: Phase-2-TODO. Da nur technisch notwendige Cookies → kurzer **Hinweis-Banner** reicht (kein Consent-Management nötig). Beispiel-Text:

> Wir setzen technisch notwendige Cookies um deine Anmeldung + Einstellungen
> zu speichern. Keine Tracking-Cookies, keine Werbung. Mehr Infos in der
> Datenschutzerklärung.

---

## Sub-Auftragnehmer-Kette

Sub-Auftragnehmer von unseren Auftragsverarbeitern dürfen Daten ebenfalls verarbeiten, sofern im jeweiligen AVV genehmigt:

```
Alltagsbegleiter (Verantwortlicher)
  └─ Hetzner (AVV) — Hosting in DE-Rechenzentrum
       └─ Sub-Auftragnehmer von Hetzner (Rechenzentrums-Betreiber, im AVV gelistet)
  └─ Resend (AVV mit SCC) — Mail-Versand
       └─ AWS (Sub-Auftragnehmer von Resend, Daten ggf. in USA → SCC)
  └─ Google Cloud (AVV mit SCC) — Phase 2, Geocoding + ÖPNV
       └─ Google-eigene Infrastruktur (USA + EU)
```

**Hinweis**: Wenn AVV-Verpflichtungen + SCC ordnungsgemäß abgeschlossen sind, ist Drittland-Transfer rechtlich abgesichert. **Aber**: das EU-US Data Privacy Framework (Nachfolger des Privacy Shield) ist Stand 2026 wieder unter politischer Beobachtung — daher in der Datenschutzerklärung **transparent** machen.

---

## Notfall-Prozess (Datenschutz-Vorfall)

Bei Verdacht auf Datenschutz-Verletzung (Hack, Datendiebstahl, fehlerhafter Versand):

1. **Sofort** (innerhalb 1 h):
   - Vorfall eindämmen (Account sperren, Service runter, …)
   - DSB informieren
   - Vorgang protokollieren
2. **Innerhalb 72 h** (Art. 33 DSGVO):
   - Meldung an die zuständige Aufsichtsbehörde (BlnBDI/SDB/LfDI MV je nach Standort)
3. **Wenn Risiko für Betroffene**:
   - **Direkte Benachrichtigung** der Betroffenen (Art. 34)
4. **Dokumentation**:
   - Was passiert, wann entdeckt, was unternommen
   - Lessons Learned + Anpassung der TOMs

**Hilfsmittel**: DSB legt Notfall-Plan vorab fest.

---

## Compliance-TODOs vor Live-Gang

### 🟥 Pflicht
- [ ] **AVV mit Hetzner** abgeschlossen
- [ ] **AVV mit Resend** abgeschlossen (sobald RESEND_API_KEY genutzt wird)
- [ ] **Verarbeitungs-Verzeichnis** erstellt
- [ ] **DSB** benannt + im Impressum vermerkt (bei >20 MA)
- [ ] **Datenschutz-Folgenabschätzung (DSFA)** durchgeführt
- [ ] **Impressum** unter `/impressum` veröffentlicht
- [ ] **Datenschutzerklärung** unter `/datenschutz` mit allen TOMs + Auftragsverarbeitern
- [ ] **Cookie-Banner** mit Hinweis auf technisch notwendige Cookies
- [ ] **Patient-Einwilligungen** in der Pflegebetriebs-Akte dokumentiert

### 🟡 Empfohlen
- [ ] **AVV mit Google** (vor Phase-2-Activation)
- [ ] **Self-Service-Daten-Export-Funktion** für Patienten (Phase 2)
- [ ] **Audit-Retention-Cron** für 10-Jahre-Pflicht
- [ ] **Anonymisierungs-Routine** für >10-Jahre-alte Daten
- [ ] **Backup-Encryption** mit zusätzlichem Key vor Storage-Box-Upload
- [ ] **Penetration-Test** durch externen Anbieter

### 🔵 Phase 3
- [ ] **ISO 27001** oder **TISAX** (für größere Skala)
- [ ] **Brand-Schutz** falls Domain markenrechtlich relevant

---

## Wichtige Hinweise

> **Disclaimer**: Dieses Dokument fasst den Stand der Technik zusammen und
> hilft bei der Vorbereitung. Es ersetzt **keine** rechtliche Beratung. Für
> Pflegekassen-Audits + DSGVO-Compliance unbedingt eine Anwaltskanzlei für
> Datenschutz und ggf. einen DSB einbeziehen.

> **Steffens Pflicht**: Er ist Verantwortlicher i.S.d. DSGVO und haftet
> persönlich/firmenrechtlich. ab-planung-Software hilft ihm bei der
> Umsetzung der TOMs — die Verantwortung für rechtskonforme Verarbeitung
> bleibt bei ihm.
