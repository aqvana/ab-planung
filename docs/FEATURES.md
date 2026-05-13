# Feature-Inventar · ab-planung

> Vollständige Liste aller Funktionen, sortiert nach Modul. Status zeigt
> was läuft, was teilweise da ist, was geplant ist.
>
> ✅ = produktiv · ⚠ = Code da, nicht aktiv / nicht getestet · 🔵 = geplant

## Stand-Anker für Ben (Mai 2026)

> Ben übernimmt das Projekt vollständig. Alle ❌- und ⚠-Punkte unten sind seine Action-Items.

| Bereich | Stand | Ben's Action |
|---|---|---|
| **Auth + Login** | ✅ vollständig | — |
| **2FA** | ⚠ Code da, **nie E2E getestet** | Feature-Flag, in Phase 1 disablen |
| **Passwort-Reset Email-Link** | ⚠ Code da, **nicht aktiv** | Phase 1: hart disablen via Feature-Flag |
| **Passwort-Reset Recovery-Key** | ✅ funktioniert ohne Mail | — |
| **Passwort-Reset Admin-Force** | ⚠ Endpoint da, **UI fehlt** | `/admin/users`-UI bauen (~1 h) |
| **Invite-Setup-Mail** | ⚠ Code da, ohne Resend → UI-Link-Fallback | bleibt Phase 1 so |
| **Geocoding sync + worker** | ✅ läuft (Nominatim Public Demo) | für Prod eigenen Nominatim oder Google integrieren |
| **ÖPNV-Routing echt** | ❌ Fahrrad-Approximation | **Pflicht**: Google Routes API mit `TRANSIT`-Mode |
| **Google Maps Integration** | ❌ nicht implementiert | Cloud-Account + Keys + Code-Integration (~5 h) |
| **Excel-Export** | ✅ vollständig | — |
| **Cron-Trigger extern** | ❌ Endpoints da, ohne externen Trigger | GitHub Actions Workflow (~30 min) |
| **Backup-Skript** | ❌ nur dokumentiert | `scripts/backup.sh` schreiben (~45 min) |
| **Worker-Healthcheck Prod** | ❌ fehlt | compose.prod.yml ergänzen (~30 min) |
| **Hosting (Hetzner + Dokploy)** | ❌ nicht aufgesetzt | komplettes Setup (~2 h) |
| **Legal-Pages** (Impressum/Datenschutz/Cookie) | ❌ nicht implementiert | Steffen-Daten holen + bauen (~2 h) |
| **CSV-Import Berlin + Dresden** | ❌ keine echten Daten | mit Steffen koordinieren + importieren |
| **AVVs + DSB-Klärung** | ❌ nicht abgeschlossen | Steffen-Beratung + Verträge |

Komplette Action-Item-Liste mit Aufwand-Schätzung: [`HANDOFF.md`](./HANDOFF.md)

---

## Inhalt
- [Authentifizierung + Account](#authentifizierung--account)
- [Multi-Mandant](#multi-mandant)
- [Stammdaten](#stammdaten)
- [Termin-Lifecycle](#termin-lifecycle)
- [Routenanalyse + Multi-Score](#routenanalyse--multi-score)
- [Klärungs-Queue](#klärungs-queue)
- [Pfleger-Bereich](#pfleger-bereich)
- [Karten + Routing](#karten--routing)
- [Notifications](#notifications)
- [Audit](#audit)
- [Export](#export)
- [Admin + Settings](#admin--settings)
- [Onboarding](#onboarding)

---

## Authentifizierung + Account

| Feature | Status | Beschreibung |
|---|:---:|---|
| Login (E-Mail + Passwort) | ✅ | Argon2id, Rate-Limit, Lockout |
| Logout | ✅ | Session aus Redis + Cookie clearen |
| Tenant-Switcher | ✅ | User mit mehreren Memberships wechselt im UserMenu |
| **2FA-Setup** (TOTP + QR + Backup-Codes) | ✅ | `/settings/security` |
| **2FA-Login-Challenge** | ✅ | `/login/2fa`, mit Backup-Code-Fallback |
| **Passwort-Reset via E-Mail-Link** | ✅ | `/forgot-password` → Mail mit `/reset/<token>` |
| **Passwort-Reset via Recovery-Key** | ✅ | Self-Service, funktioniert auch ohne Mail-Versand |
| **Invite-Setup-Flow** | ✅ | SetupToken (7 d gültig), Setup-Page mit Recovery-Key-Anzeige |
| Setup-Link-Kopieren-UI | ✅ | wenn Mail-Versand aus: Link erscheint im Owner-UI zum manuellen Weiterleiten |
| Admin-Force-Reset | ⚠ | Endpoint vorhanden, UI in `/admin/users` ist Phase-2-TODO |
| Recovery-Key-Regeneration | 🔵 | Phase-2: in `/settings/security` neuen Schlüssel ausstellen |

---

## Multi-Mandant

| Feature | Status | Beschreibung |
|---|:---:|---|
| Tenant-Provisioning via CLI | ✅ | `pnpm ab-planung tenant:create` |
| Tenant-Migration (alle gleichzeitig) | ✅ | `pnpm ab-planung migrate:tenants` |
| RBAC pro Tenant + Rolle | ✅ | OWNER / PLANER / PFLEGER, plus Platform-Admin |
| Platform-Admin Cross-Tenant-Sicht | ⚠ | `/admin/global` existiert, KPIs noch statisch |
| Tenant-Status (AKTIV / DEAKTIVIERT) | ✅ | Schema, Inactive-Filter |
| Tenant-Verwaltung-UI | 🔵 | aktuell CLI-only, `/admin/tenants` ist Phase-2 |
| Tenant-spezifische Bundesländer (Feiertage) | ✅ | BE / SN / MV |

---

## Stammdaten

### Patienten
| Feature | Status |
|---|:---:|
| Liste mit Filter (Status, Quali-Bedarf, Suche) | ✅ |
| Detail-Page mit allen Daten | ✅ |
| Anlage-Form mit Validation | ✅ |
| Bearbeiten-Form | ✅ |
| Status-Wechsel (AKTIV/INAKTIV/GEKUENDIGT/GESTORBEN) | ✅ |
| Status-Cascade auf Termine | ✅ |
| PII-Verschlüsselung (Telefon, Geburtsdatum, Versicherten-Nr) | ✅ |
| Sync-Geocoding beim Speichern | ✅ |
| Archivierung + Wiederherstellung | ✅ |
| Patient-Termin-Heatmap auf Detail-Page | ✅ |
| Patient-Mitarbeiter-Präferenzen | ✅ |
| Qualifikations-Bedarf-Pflege | ✅ |
| Besonderheiten-Hinweis (für Pfleger sichtbar) | ✅ |
| Vorschau-Modal bei Status-Wechsel mit Konsequenz-Liste | 🔵 |

### Mitarbeiter
| Feature | Status |
|---|:---:|
| Liste, Detail, Anlage, Bearbeiten | ✅ |
| Status (AKTIV/INAKTIV) | ✅ |
| Personalnummer + E-Mail unique | ✅ |
| Anstellungsart + Qualifikationen | ✅ |
| Fahrzeug (PKW/OEPNV) | ✅ |
| MitarbeiterBlockungen (Urlaub/Krankheit) | ✅ |
| Blockung erzeugt Klärungs-Markierungen für betroffene Termine | ✅ |
| Wohnort-Adresse + Geocoding | ✅ |
| Auto-Pfleger-Account-Anlage bei MA-Create | ✅ |
| Auto-Setup-Token-Versand | ✅ |
| Pfleger-Anmeldung deaktivieren/reaktivieren | ✅ |
| Anstehende-Termine-Liste auf Detail | ✅ |
| Routenplan-Excel-Export | ✅ |
| Archivierung | ✅ |

### Qualifikationen + Anstellungsarten
| Feature | Status |
|---|:---:|
| CRUD-UI in `/settings/qualifikationen` + `/settings/anstellungsarten` | ✅ |
| Rang-System für Qualifikationen (1-5) | ✅ |
| Anstellung mit Wochenstunden (für Auslastungs-Score) | ✅ |

---

## Termin-Lifecycle

### Erzeugung
| Feature | Status |
|---|:---:|
| Termin-Wizard 2-stufig (Patient + Pattern) | ✅ |
| Pattern-Detection aus bestehenden Terminen | ✅ |
| Multi-Tag-Pattern (Mo+Do je 10:00 = 1 Serie) | ✅ |
| Intervalle 1 / 2 / 4 Wochen | ✅ |
| Live-Vorschau-Kalender im Step 2 | ✅ |
| Modus-Switcher: Smart / Manuell-Fix-MA / Offen | ✅ |
| Bulk-Vorschlag mit Multi-Score-Live-Berechnung | ✅ |
| Pro-Termin manueller Override im Drawer | ✅ |
| Feiertage-Erkennung | ✅ |
| Wochenende-Übersprungen | ✅ |
| Einzeltermin (ohne Serie) | ✅ |
| Termin-Edit pro Termin (Datum/Uhrzeit/Dauer) | ✅ |

### State Machine
| State | Bedeutung | Wer kann hin |
|---|---|---|
| `OFFEN` | Frisch, kein MA | Owner/Planer (Anlage) |
| `ENTWURF` | MA gewählt, Planer arbeitet | Zuweisen |
| `EINGEPLANT` | Final, MA informiert | Freigabe |
| `WIEDERVORLAGE` | muss überarbeitet werden | Pfleger-Ausfall, Patient-Status, Manuell |
| `DURCHGEFUEHRT` | Vergangenheit OK | Nightly-Cron |
| `AUSFALL` | nicht stattgefunden | Pfleger meldet |
| `STORNIERT` | endgültig abgesagt | Planer |

### Status-Actions
| Aktion | Status |
|---|:---:|
| Zuweisen → ENTWURF | ✅ |
| Freigeben → EINGEPLANT (einzeln) | ✅ |
| Bulk-Freigeben | ✅ |
| In Wiedervorlage zurück | ✅ |
| Stornieren | ✅ |
| Verschieben (RescheduleDrawer) mit Re-Validation | ✅ |
| Co-Mitarbeiter hinzufügen/entfernen | ✅ |
| Auto-DURCHGEFUEHRT durch Nightly-Cron | ✅ |
| Ausfall nachträglich melden (DURCHGEFUEHRT → AUSFALL) | ✅ bis 30 Tage zurück |
| Status-Banner mit klaren Buttons (kein Dropdown) | ✅ |

### Listen + Filter
| Feature | Status |
|---|:---:|
| Wochenkalender-Ansicht | ✅ |
| Listen-Tabelle mit Filter (Status, Ampel, Klärung, Personen-Suche) | ✅ |
| Sortierung auf Spalten | ✅ |
| Quick-Modal bei Termin-Klick | ✅ |

---

## Routenanalyse + Multi-Score

| Feature | Status |
|---|:---:|
| Hard-Filter (Quali, Konflikt, MitarbeiterBlockung) | ✅ |
| Multi-Score mit 5 Sub-Scores (Route, Kontinuität, Auslastung, Quali, Präferenz) | ✅ |
| Ampel-Schwellen (>0.70 grün, >0.50 gelb) | ✅ |
| ScoringConfig pro Tenant (Slider-UI) | ✅ |
| 3 Presets (Ausgewogen / Routen / Kontinuität) | ✅ |
| Auto-Background-Analyser für nicht-analysierte Termine | ✅ |
| Score-Recompute bei Config-Änderung | ✅ |
| Top-N Kandidaten-Liste mit aufgesplittetem Score-Balken | ✅ |
| Manueller Multi-Score-Picker mit Tagesplan-Vorschau auf Termin-Detail-Page | ✅ |
| MA-Tagesplan-Vorschau im Auswahl-Drawer | ✅ |
| Disqualifizierte MA werden trotzdem im UI gezeigt (mit Grund) | ✅ |

---

## Klärungs-Queue

Termine mit `klärungsTyp != null` landen auf dem Dashboard.

| Klärungs-Typ | Wann | Smart-Vorschlag |
|---|---|---|
| `FEIERTAG` | Termin auf Feiertag | Verschieben auf nächsten Werktag |
| `MA_BLOCKIERT` | MA hat Urlaub/Krankheit | Ersatz-MA mit höchstem Score |
| `NEU_ANGELEGT_KEIN_MA` | Bulk-Zuweisung konnte keinen MA finden | manuelle Auswahl |
| `AUSFALL_NEUPLANUNG` | nach Ausfall durch Pfleger | neue Zuweisung |
| `PATIENT_STATUS_CHANGE` | Patient INAKTIV → Termine offen | Bulk-Aktion |
| `UEBERLAST` | MA-Wochen-Auslastung >95 % | 🔵 noch nicht aktiv |

| Feature | Status |
|---|:---:|
| Dashboard-Card mit gruppierten Klärungen | ✅ |
| Smart-Vorschlag pro Termin | ✅ |
| Übernehmen-Button (1-Klick) | ✅ |
| Bulk-Action "Alle mit bestem Vorschlag anwenden" | 🔵 |

---

## Pfleger-Bereich

| Feature | Status |
|---|:---:|
| `/me/heute` Tagesplan mit Karten (Vergangene + Offene getrennt) | ✅ |
| `/me/woche` 7-Tage-Grid mit Adresse + Wegzeit + Besonderheits-Indikator | ✅ |
| `/me/termin/[id]` Detail | ✅ |
| Tap-to-Call (`tel:` href) | ✅ |
| Tap-to-Maps (Google Maps URL) | ✅ |
| Ausfall melden mit Grund-Pflicht | ✅ |
| Notiz hinterlassen pro Termin | ✅ |
| Nachträglich Ausfall melden (DURCHGEFUEHRT → AUSFALL bis 30 Tage) | ✅ |
| Automatischer WIEDERVORLAGE-Folge-Termin bei Ausfall | ✅ |
| Status-Pille mit Auto-„Abgeschlossen" für vergangene EINGEPLANT-Termine | ✅ |
| Besonderheiten als Warn-Card | ✅ |
| Co-Einsatz-Anzeige | ✅ |
| Pflegegrad + Qualifikations-Pills | ✅ |
| Status-Filter hartet: nur EINGEPLANT/DURCHGEFUEHRT/AUSFALL sichtbar | ✅ |
| Mobile-optimiert (≥44 px Touch-Targets, Drawer-Nav) | ✅ |

---

## Karten + Routing

| Feature | Status |
|---|:---:|
| Leaflet-Karte mit OSM-Tiles | ✅ |
| Standort-Karte aller MA-Touren pro Tag | ✅ |
| Pro-MA-Tagesroute mit nummerierten Stops | ✅ |
| Polylines zwischen Stops (aus OSRM-Geometry) | ✅ |
| Heatmap-Toggle für mehrere MAs | ✅ |
| Klick auf Marker → Termin-Detail | ✅ |
| **Geocoding sync** (4 s Timeout, Queue-Fallback) | ✅ |
| **OSRM für PKW-Routing** | ✅ Public-Demo + Haversine-Fallback |
| **ÖPNV-Routing**: aktuell Fahrrad-Approximation | ⚠ Phase 2: Google Routes API mit TRANSIT |
| DistanceCache aktiv (Wegzeit-Cache) | 🔵 Phase 2 |
| Stündliches Geocoding-Backfill via Cron | ✅ |

---

## Notifications

**Inbox-only**, kein E-Mail-Versand wenn `RESEND_API_KEY` leer.

| Trigger | Empfänger | Status |
|---|---|:---:|
| Termin zugewiesen / freigegeben | MA (Inbox) | ✅ |
| Termin verschoben | MA | ✅ |
| Termin storniert | MA | ✅ |
| Termin Wiedervorlage | MA (war eingeplant) | ✅ |
| Pfleger meldet Ausfall | alle Planer + Owner | ✅ |
| Bulk-Freigabe | MAs (1 Mail pro MA mit Count) | ✅ |
| InboxBell in TopBar mit ungelesen-Counter | ✅ |
| Klick markiert gelesen + navigiert | ✅ |
| **E-Mail-Versand wenn Resend-Key da** | ✅ (Setup + Reset) |
| Termin-Notification-Mails | 🔵 Phase 2 |
| Daily-Digest-Mail | 🔵 Phase 3 |
| Tagesplan-Mail an Pfleger | 🔵 Phase 3 |

---

## Audit

| Feature | Status |
|---|:---:|
| AuditLog auf jede Mutation | ✅ |
| ~50 Action-Typen im Enum (USER_LOGIN, TERMIN_FREIGEGEBEN, …) | ✅ |
| `/audit` Tabelle für Owner | ✅ |
| Filter (User, Action, Entity, Datum) | ⚠ einfach, keine Volltext-Suche |
| `TerminHistory` Field-Diff pro Termin | ✅ |
| Pino-Redaction in Logs für sensible Felder | ✅ |
| 10-Jahre-Retention-Cron | 🔵 Phase 2 |
| Cross-Tenant-Audit für Platform-Admin | 🔵 Phase 2 |

---

## Export

| Feature | Status |
|---|:---:|
| **Excel-Routenplan pro MA** mit Datum-Range-Picker | ✅ |
| **Excel-Wochenkalender** (Pivot MA × Tag) | ✅ |
| PII-arm (kein Telefon, kein Pflegegrad, keine Notizen) | ✅ |
| RBAC: nur OWNER + PLANER | ✅ |
| Filename mit Datum-Range | ✅ |
| Excel-Branding-Header mit Aurora-Akzent | ✅ |
| CSV-Import-Pipeline (Bestandsdaten) | ⚠ für Schwerin getestet, generisch parametrisierbar |
| PDF-Export | 🔵 Phase 3 |
| DSGVO-Datenexport pro Patient | 🔵 Phase 2 |

---

## Admin + Settings

### Owner-Settings (`/settings/*`)
| Feature | Status |
|---|:---:|
| Qualifikationen CRUD | ✅ |
| Anstellungsarten CRUD | ✅ |
| ScoringConfig mit Slider-UI + 3 Presets | ✅ |
| Archiv (Patient/MA/Termin) mit Wiederherstellen | ✅ |
| Team-Verwaltung (Memberships) | ✅ |
| Security (2FA, Recovery-Key) | ✅ |

### Platform-Admin (`/admin/*`)
| Feature | Status |
|---|:---:|
| Cross-Tenant-Dashboard | ⚠ statische Balken |
| Tenant-Verwaltung-UI | 🔵 aktuell CLI-only |
| User-Verwaltung (Memberships, Force-Reset) | 🔵 Phase 2 |
| DistanceCache-Verwaltung (Flush) | 🔵 Phase 2 |
| Global-Audit-Sicht | 🔵 Phase 2 |

### KPI-Dashboard
| Feature | Status |
|---|:---:|
| Heute-Highlight (offene Termine, Ausfälle, Überlast) | ✅ |
| Klärungs-Queue-Cards | ✅ |
| Statische Kennzahlen-Pills | ✅ |
| **Charts mit Recharts** (Auslastung, Ampel-Donut, Trend) | 🔵 Phase 2 |
| Heute-Highlight Quick-Actions | ✅ |

---

## Onboarding

| Feature | Status |
|---|:---:|
| Rollenspezifische Coach-Mark-Tour (Owner / Planer / Pfleger) | ✅ |
| Help-Icon in TopBar für Re-Trigger | ✅ |
| 4-Rechteck-Frame (Spotlight ohne clip-path) | ✅ |
| Onboarding-Version-Bump in DB (User-Profile) | ✅ |
| Setup-Wizard für leere Tenants | 🔵 Phase 2 |
| In-App-Help-Center | 🔵 Phase 3 |

---

## Such- + Navigation

| Feature | Status |
|---|:---:|
| Cmd+K Global-Search (Patienten/MA/Termine) | ✅ |
| Tenant-Switcher im UserMenu | ✅ |
| Theme-Toggle (Light/Dark) | ✅ |
| Mobile-Nav (Drawer) | ✅ |

---

## Background-Jobs (Worker)

| Job | Status |
|---|:---:|
| **Geocoding-Worker** (Nominatim, 1.1 s Rate-Limit) | ✅ |
| Scoring-Worker (async Termin-Analyse) | 🔵 aktuell sync im Web-Layer |
| Overload-Worker (MA-Auslastung >95 %) | 🔵 Phase 3 |
| Email-Worker (BullMQ → Resend) | 🔵 aktuell sync via Mailer |

## Cron-Endpoints

| Endpoint | Frequenz | Status |
|---|---|:---:|
| `/api/cron/nightly-status` | täglich 02:00 | ✅ Endpoint da, externer Trigger nötig |
| `/api/cron/geocode-backfill` | stündlich | ✅ Endpoint da, externer Trigger nötig |
| Audit-Retention | täglich | 🔵 Phase 2 |
| Termin-Nachgenerierung | Mo 06:00 | 🔵 Phase 3 |
