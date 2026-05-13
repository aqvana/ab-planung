# Anwender-Handbuch · ab-planung

> Bedienungs-Anleitung für die drei Rollen.
> Für technische Doku → siehe [ARCHITECTURE.md](./ARCHITECTURE.md).

## Inhalt
- [Rollen-Übersicht](#rollen-übersicht)
- [Erst-Anmeldung (alle Rollen)](#erst-anmeldung-alle-rollen)
- [Owner-Handbuch](#owner-handbuch)
- [Planer-Handbuch](#planer-handbuch)
- [Pfleger-Handbuch](#pfleger-handbuch)
- [Häufige Workflows](#häufige-workflows)

---

## Rollen-Übersicht

| Rolle | Was sie tut | Was sie sieht |
|---|---|---|
| **Owner** | Standort-Leitung. Pflegt Stammdaten, lädt Team ein, konfiguriert. | Vollzugriff |
| **Planer** | Plant Termine. Weist MA zu, gibt frei. | Stammdaten + Termine + Routen + Archiv |
| **Pfleger** | Führt Einsätze durch. Sieht eigenen Plan, meldet Ausfälle. | Nur eigene Termine, keine Stammdaten anderer |
| Platform-Admin | Übergreifende Verwaltung über alle Standorte. | `/admin/global` Cross-Tenant |

---

## Erst-Anmeldung (alle Rollen)

1. Du bekommst einen **Einladungs-Link** per E-Mail (oder vom Owner persönlich, wenn die Mail-Funktion gerade aus ist)
2. Link öffnen → **Passwort vergeben** (mindestens 10 Zeichen)
3. **Wiederherstellungs-Schlüssel** wird einmalig angezeigt — **unbedingt aufschreiben oder im Passwort-Manager speichern!**
   - Mit den 12 Wörtern kannst du dein Passwort später selbst zurücksetzen, falls du es vergisst
   - **Wir können dir den Schlüssel nicht erneut zeigen!**
4. Auf „Ich habe gespeichert" klicken → eingeloggt

Bei **vergessenem Passwort**:
- `/forgot-password` aufrufen
- Entweder: E-Mail eingeben → Link bekommen
- Oder: Tab „Mit Wiederherstellungs-Schlüssel" → E-Mail + 12 Wörter + neues Passwort

### Empfohlen: 2FA aktivieren
Falls du Owner oder Platform-Admin bist — sehr empfohlen!

1. Nach Login: **UserMenu** oben rechts → **Sicherheit & 2FA**
2. „2FA einrichten" klicken
3. QR-Code mit Authenticator-App scannen (Google Authenticator, Authy, 1Password — egal welche)
4. 6-stelligen Code aus der App eintippen
5. **10 Backup-Codes** werden angezeigt → drucken oder im Passwort-Manager speichern
6. Fertig — bei nächsten Login wirst du nach dem Code gefragt

Wenn du dein Handy mal nicht zur Hand hast: einen der **Backup-Codes** beim Login eingeben (jeder funktioniert nur einmal).

---

## Owner-Handbuch

### Dashboard
- **Heute-Highlight** oben: wichtigste Zahlen + offene Klärungen
- **Klärungs-Queue**: Termine die deine Aufmerksamkeit brauchen mit konkretem Vorschlag
- **Quick-Aktionen**: zu den wichtigsten Bereichen

### Team einladen
1. Sidebar → **Team**
2. „Mitarbeiter einladen" oder „Pfleger-Anmeldung versenden" (im MA-Detail)
3. Mail wird automatisch verschickt (oder Setup-Link erscheint zum Kopieren wenn Mail-Versand aus)
4. User klickt den Link → setzt Passwort → ist drin

### Mitarbeiter anlegen
1. Sidebar → **Mitarbeiter** → **Neu**
2. Stammdaten + Adresse eintragen (Geo-Koordinaten werden automatisch ermittelt)
3. Qualifikationen + Anstellungsart wählen
4. Fahrzeug: PKW oder ÖPNV
5. Speichern → **automatisch wird auch der Pfleger-Account angelegt + Einladungs-Mail verschickt**

Wenn die Mail nicht ankommt: der Setup-Link erscheint im MA-Detail-Bereich „Pfleger-Anmeldung" zum Kopieren — über WhatsApp / SMS / persönlich weitergeben.

### MitarbeiterBlockungen (Urlaub/Krankheit)
1. MA-Detail-Page → **Blockungen-Tab**
2. „Blockung anlegen": Von-/Bis-Datum + Grund (URLAUB/KRANKHEIT/FORTBILDUNG/ANDERES)
3. Speichern → **alle Termine in dem Zeitraum für diesen MA landen automatisch in der Klärungs-Queue** (du musst neu zuweisen)

### Patient anlegen
1. Sidebar → **Patienten** → **Neu**
2. Vollständige Adresse → Geo-Daten kommen direkt
3. Pflegegrad + Versicherung + benötigte Qualifikationen
4. Besonderheiten-Text (für Pfleger sichtbar!): z.B. „Schlüssel beim Nachbarn", „Hat einen Hund"

### Patient-Status ändern
- AKTIV → INAKTIV: zukünftige Termine werden auf WIEDERVORLAGE
- AKTIV → GEKUENDIGT/GESTORBEN: zukünftige Termine werden STORNIERT
- INAKTIV → AKTIV: WIEDERVORLAGE-Termine werden wieder OFFEN

### Settings (`/settings/*`)
- **Qualifikationen**: Pflegefachkraft, Hilfskraft, Hauswirtschaftliche Fachkraft, etc. — mit Rang 1-5
- **Anstellungsarten**: VZ40, TZ30, TZ20, GFB etc. mit Wochenstunden
- **Scoring**: Gewichte für die Multi-Score-Analyse (3 Presets oder individuell)
- **Archiv**: gelöschte/archivierte Patienten/MA/Termine ansehen + wiederherstellen
- **Sicherheit**: 2FA, Recovery-Key

### Audit-Log
- Sidebar → **Audit-Log**
- Alle mutierenden Aktionen protokolliert (10 Jahre Aufbewahrung)
- Filter nach User, Aktion, Datum

---

## Planer-Handbuch

### Termin-Erstellungs-Wizard

**Aufruf**: `/termine` → „Termine erstellen" (Hauptbutton oben rechts)

#### Step 1: Patient wählen
- Suchfeld oben → Name/Kundennummer
- Klick auf Patient → Weiter

#### Step 2: Pattern + Modus
**Links** (Pattern):
- Wochentage anklicken (Mo–So)
- Uhrzeit eintragen
- Dauer (Minuten) — mit −/+ und Direkteingabe
- Intervall: wöchentlich / 2-wöchentlich / 4-wöchentlich
- Beginn + Bis-Datum
- Feiertage überspringen (Default: ja)

**Rechts** (Vorschau + Modus):
- Live-Kalender zeigt welche Termine erzeugt werden
- **Modus-Switcher**:
  - **🪄 Smart-Auto**: System schlägt pro Termin besten MA vor
  - **👤 Manuell**: 1 fixer MA für alle Termine (mit Konflikt-Check)
  - **⭕ Alle offen lassen**: keine Zuweisung, Termine bleiben OFFEN
- „Vorschlag berechnen" → Tabelle füllt sich mit MA-Vorschlägen
- Pro Termin: Avatar mit Score klickbar → Drawer mit Alternativen + manuellem Override

**Submit**: 
- mit MA = Termine sind direkt ENTWURF
- ohne MA = OFFEN
- Direkt-Freigabe gibt's nicht (bewusst — Owner soll noch prüfen können)

### Termin freigeben
- `/termine?filter=ENTWURF` → alle ENTWUERFE
- Einzeln: Termin öffnen → „Freigeben"
- Bulk: Termine selektieren → „Alle markierten freigeben"
- Pfleger bekommt Inbox-Notif

### Termin verschieben
- Termin öffnen → „Verschieben"
- Drawer öffnet sich: Smart-Vorschläge mit Multi-Score
- Manueller Termin: anderes Datum/Uhrzeit + ggf. anderer MA
- Konflikt-Check: System warnt wenn neuer Slot kollidiert
- Pfleger bekommt Notif bei Status EINGEPLANT

### Termin stornieren
- Termin öffnen → „Stornieren" (rote Aktion, Confirm-Dialog)
- Bei EINGEPLANT: MA bekommt Notif

### Bulk-Aktionen
- Mehrere Termine in Listen-Ansicht selektieren (Checkbox-Spalte)
- Massenfreigabe / Massen-Verschiebung

### Routen-Karte
- Sidebar → **Routen**
- Datum + MA wählen → Tour-Anzeige mit:
  - Wohnort als Start
  - Nummerierte Termin-Stops
  - Polylines zwischen Stops (echte Straßen)
  - Wegzeit-Anzeige

### Excel-Export
- **Wochenkalender** (alle MAs): in `/termine` → „Excel" oben rechts
- **Routenplan** (1 MA): in MA-Detail → „Routenplan exportieren" mit Date-Range
- Datei zum Drucken/Weitergeben — ohne Telefon-Nrn oder andere PII

---

## Pfleger-Handbuch

### `/me/heute` — Heute-Plan

- **Offene Termine** oben: alle anstehenden + laufenden
- Jede Karte zeigt:
  - Uhrzeit + Dauer
  - Patient-Name + **Adresse als Link** (öffnet Google Maps)
  - **Telefon als Link** (Tap-to-Call)
  - Pflegegrad + Quali-Anforderung
  - **Besonderheiten** (Schlüssel-Hinweis, Hund, etc.)
  - Co-Mitarbeiter falls Doppel-Einsatz

- **Aktionen pro Termin**:
  - **Ausfall melden** → mit Grund (3+ Zeichen Pflicht)
  - **Notiz hinzufügen** → für Planer sichtbar

- **„Bereits durchgeführt heute"** unten: vergangene Termine in kompakter Ansicht

### `/me/woche` — Wochen-Übersicht

- 7-Tage-Liste mit allen anstehenden Terminen
- Pro Termin: Uhrzeit + Patient + **Vollständige Adresse mit Maps-Tap** + Wegzeit + Besonderheits-Indikator (⚠ falls vorhanden)
- Klick auf Patient/Uhrzeit → Detail-Page

### Ausfall melden
1. Im Termin (heute oder Woche) auf **„Ausfall melden"** tippen
2. Grund eintragen: z.B. „Patient war im Krankenhaus", „nicht angetroffen", „kurzfristig abgesagt"
3. Senden
4. → Status wird AUSFALL
5. → Planer bekommt sofort eine Notification (Inbox + ggf. Mail)
6. → Wenn der Termin in der Zukunft lag: automatisch ein Wiedervorlage-Termin entsteht

### Nachträglich Ausfall melden
Wenn der Cron einen Termin automatisch als „Durchgeführt" gemarkt hat, der aber gar nicht stattgefunden hat:
1. Termin in `/me/woche` oder via Detail-Page öffnen
2. „**Doch Ausfall melden**"
3. Grund + Senden
4. Status springt zurück auf AUSFALL (bis 30 Tage zurück möglich)

### Notiz hinterlassen
1. Termin öffnen
2. **„Notiz hinzufügen"** (oder „Notiz bearbeiten" falls schon eine da)
3. Text + Speichern
4. → Planer + Owner sehen die Notiz in den Termin-Details

### Was du als Pfleger NICHT siehst
- Andere Pfleger-Termine
- Stammdaten anderer Patienten (nur deine zugewiesenen)
- Score / Ampel / Klärungs-Queue (das sind Planer-Themen)
- Settings, Audit, Team, Karte (außer dein eigener Tagesplan)
- ENTWURF-Termine (die sind noch in Bearbeitung beim Planer)

---

## Häufige Workflows

### „Neuer Pfleger startet bei uns"
**Owner-Schritte** (5 min):
1. Sidebar → Mitarbeiter → Neu
2. Vorname / Nachname / Adresse / Email / Personalnummer / Anstellung / Quali / Fahrzeug
3. Speichern → Setup-Mail geht automatisch raus
4. (Falls Mail-Versand aus: Setup-Link aus dem MA-Detail kopieren und persönlich/WhatsApp weiterleiten)

**Pfleger-Schritte** (3 min):
1. Mail-Link klicken
2. Passwort vergeben
3. Recovery-Key sichern
4. → eingeloggt in `/me/heute`

### „Mitarbeiter geht 2 Wochen in Urlaub"
**Owner-Schritte**:
1. MA-Detail → Blockungen-Tab
2. Von/Bis-Datum + URLAUB
3. → alle Termine in dem Zeitraum landen in Klärungs-Queue
4. Dashboard → Klärungs-Card → für jeden Termin einen Vorschlag annehmen oder anderen MA wählen

### „Patient wird gekündigt"
**Owner-Schritte**:
1. Patient-Detail → Status ändern → GEKUENDIGT
2. → alle zukünftigen Termine werden automatisch STORNIERT
3. → MAs bekommen Notifications

### „Termin-Konflikt — MA hat zwei Termine zur gleichen Zeit"
**Planer-Schritte**:
1. System markiert den späteren Termin mit roter Ampel + Konflikt-Hinweis
2. Im Termin-Detail → „Verschieben"
3. Drawer zeigt Smart-Vorschläge ohne Konflikt
4. Übernehmen oder manuell anpassen

### „Pfleger meldet sich krank kurz vorher"
**Pfleger** (`/me/heute`):
1. Termin öffnen → Ausfall melden mit Grund „Krankheit, kurzfristig"
2. → AUSFALL + Wiedervorlage

**Planer** (Dashboard):
1. Klärungs-Card erscheint sofort: „X Termine in Wiedervorlage"
2. Pro Termin: System schlägt schnellsten Ersatz vor
3. Akzeptieren → freigegeben → Ersatz-MA bekommt Notif

### „Owner will Tagesplan für Anita als Excel ausdrucken"
1. MA-Detail von Anita
2. Routenplan-Card unten
3. Von-Bis-Datum wählen (z.B. heute + nächste Woche)
4. „Excel herunterladen"
5. Datei drucken → Anita kann es mitnehmen

### „Excel-Übersicht für alle MAs diese Woche"
1. Sidebar → Termine
2. „Excel" oben rechts
3. → Pivot-Datei mit allen MAs × Tagen runtergeladen

---

## Tastatur-Shortcuts

| Shortcut | Was |
|---|---|
| `Cmd+K` / `Ctrl+K` | Globale Suche öffnen |
| `Esc` | Modal/Drawer schließen |
| `?` | Hilfe + Tour neu starten |

---

## FAQ

**Wie ändere ich mein Passwort?**
Aktuell nur über `/forgot-password` und dann „Mit Wiederherstellungs-Schlüssel" → neues Passwort setzen. Eine dedizierte „Passwort ändern"-Funktion in `/settings/security` kommt in Phase 2.

**Was passiert wenn ich meinen Recovery-Key UND mein Handy verliere?**
Die Owner-Person kann dir per Force-Reset ein Temp-Passwort setzen. Wenn du selbst Owner bist und alleine: nur der Platform-Admin (Kevin) kann dich rauspulen.

**Können mehrere Leute gleichzeitig in der App sein?**
Ja, beliebig viele. Auch der selbe User auf mehreren Geräten parallel.

**Funktioniert das auf dem Handy?**
Ja, die Pfleger-Ansicht (`/me/*`) ist Mobile-optimiert. Owner/Planer-Ansichten sind primär für Desktop gedacht — funktionieren aber auch am Tablet.

**Wie installiere ich es auf dem Home-Screen?**
Aktuell keine PWA-Funktionalität. Du kannst die Browser-Funktion „Zum Home-Screen hinzufügen" nutzen — sieht aus wie eine App. Echte PWA ist Phase-3-Roadmap.
