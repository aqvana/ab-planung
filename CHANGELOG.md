# Changelog

Alle relevanten Änderungen am Projekt. Erste Veröffentlichung Mai 2026.

Format: [Semantic Versioning](https://semver.org/spec/v2.0.0.html), Stil [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).

---

## [0.1.0] — 2026-05-13 · Initial Release (Maintainer-Übergabe an Ben)

### Sprint 1 — Fundament (April 2026)
- Monorepo (Turborepo + pnpm Workspaces)
- Next.js 15 App Router · TypeScript strict
- Prisma Multi-Schema (Registry + Tenant)
- Aurora-Design-System (CSS-Tokens, 3-Schrift-System: Manrope/Inter/JetBrains Mono)
- BrandMark + BrandWord-Komponenten

### Sprint 2 — Multi-Mandant + Auth
- Tenant-Provisioning via CLI (`pnpm ab-planung tenant:create`)
- Registry-DB mit `Tenant`, `GlobalUser`, `Membership`, `AuditLog`, `Notification`
- Tenant-DB pro Standort mit verschlüsseltem Connection-String in Registry
- Login mit Argon2id + JWT in HttpOnly-Cookie + Redis-Session
- Rate-Limit (20/IP + 5/Email pro 15 min) + Account-Lockout
- RBAC: Owner / Planer / Pfleger + Platform-Admin
- Logout + Tenant-Switcher

### Sprint 3 — Stammdaten
- Patient CRUD mit PII-Encryption (Telefon, Geburtsdatum, Versicherten-Nr)
- Mitarbeiter CRUD mit Wohnort-Adresse für Wegzeit
- Qualifikationen + Anstellungsarten (CRUD-UI)
- Auto-Pfleger-Account-Anlage bei MA-Create
- Status-Wechsel-Cascade (Patient INAKTIV → Termine WIEDERVORLAGE)
- Mitarbeiter-Blockungen (Urlaub/Krankheit) mit Klärungs-Cascade
- Archivierung mit Wiederherstellen
- Soft-Delete-Pattern für 10-Jahre-Aufbewahrung

### Sprint 4 — Termin-Lifecycle
- Termin-State-Machine: OFFEN → ENTWURF → EINGEPLANT → DURCHGEFUEHRT / AUSFALL / STORNIERT / WIEDERVORLAGE
- Button-getriebene Status-Actions (kein freier Dropdown)
- Termin-Wizard (Patient → Pattern → 3 Modi: Smart/Manuell/Offen)
- Pattern-Detection aus bestehenden Terminen
- Multi-Tag-Pattern (Mo+Do je 10:00 = eine Serie)
- Live-Vorschau-Kalender im Step 2
- Bulk-Vorschlag via Multi-Score
- Pro-Termin manueller Override im Drawer
- Feiertage-Erkennung + Wochenende-Skip
- Einzeltermin ohne Serie
- Termin-Edit (Zeit/Dauer/Status) mit Field-Diff in `TerminHistory`

### Sprint 5 — Multi-Score-Analyse
- Hard-Filter: Quali, Konflikt, MA-Blockung
- 5 Sub-Scores: Route (40%), Kontinuität (25%), Auslastung (15%), Quali-Match (10%), Präferenz (10%)
- Ampel: >0.70 grün, >0.50 gelb
- ScoringConfig pro Tenant mit 3 Presets (Ausgewogen/Routen/Kontinuität)
- Auto-Background-Analyser (alle 8s, nur bei aktivem Tab, 3 Termine pro Lauf)
- Manueller Re-Analyse-Button
- Disqualifizierte MAs werden im UI gezeigt (mit Grund)

### Sprint 6 — Klärungs-Queue
- Dashboard-Card mit gruppierten Klärungen
- Smart-Vorschlag pro Termin
- Übernehmen-Button (1-Klick)
- Klärungs-Typen: FEIERTAG, MA_BLOCKIERT, NEU_ANGELEGT_KEIN_MA, AUSFALL_NEUPLANUNG, PATIENT_STATUS_CHANGE, UEBERLAST

### Sprint 7 — Pfleger-Bereich (Mobile-First)
- `/me/heute` mit Vergangene + Offene-Trennung
- `/me/woche` 7-Tage-Grid mit Wegzeit + Besonderheits-Indikator
- `/me/termin/[id]` Detail
- Tap-to-Call (`tel:`-href) + Tap-to-Maps (Google Maps URL)
- Ausfall melden mit Grund-Pflicht
- Notiz hinterlassen pro Termin
- **Nachträglich Ausfall** melden (DURCHGEFUEHRT → AUSFALL bis 30 Tage)
- Automatischer WIEDERVORLAGE-Folge-Termin bei Ausfall
- Pfleger-Härtung: keine fremden Termine sichtbar, ENTWURF unsichtbar

### Sprint 8 — Karten + Routing
- Leaflet mit OSM-Tiles
- Standort-Karte aller MA-Touren pro Tag
- Pro-MA-Tagesroute mit nummerierten Stops + Polylines aus OSRM
- Heatmap-Toggle (mehrere MAs übereinander)
- Klick auf Marker → Termin-Detail

### Sprint 9 — Geocoding (Sync + Worker)
- Sync-Geocoding beim Speichern (Nominatim 4s Timeout)
- Fallback-Queue (BullMQ) wenn Nominatim langsam
- Geocoding-Worker mit 1.1s Rate-Limit
- Stündlicher Backfill-Cron für übersehene Adressen
- Bei Adress-Änderung: lat/lng werden invalidiert + neu geocoded

### Sprint 10 — 2FA + Recovery
- TOTP-Setup mit QR-Code-Rendering
- 10 Backup-Codes (single-use, alphanumerisch ohne Verwechslungs-Zeichen)
- 12-Wörter-Recovery-Key (BIP39)
- Login-Stage-2 mit `pending2fa`-Session
- 2FA-Pages: Setup, Verify, Disable, Regenerate-Backup-Codes
- Defense-in-Depth: 2FA-Pending-Sessions kommen nicht in die App

### Sprint 11 — Passwort-Reset 3-fach
- Email-Link-Reset (1h Token)
- Recovery-Key-Reset (Self-Service ohne Mail!)
- Admin-Force-Reset (Endpoint vorhanden, UI noch nicht)
- Setup-Token-Flow für neue User (7-Tage-Token + 12-Wörter-Recovery-Key)
- Setup-Page öffentlich `/setup/<token>`
- No-User-Enumeration bei Forgot-Password

### Sprint 12 — Mail-Wrapper (graceful)
- Resend-Integration via React-Email-Templates
- Graceful-Fallback: ohne API-Key läuft alles über Inbox + UI-Setup-Link
- Templates: InviteSetupEmail, PasswordResetEmail
- `EmailLayout` mit Aurora-Branding (inline, kein externes CSS)

### Sprint 13 — Notifications + Inbox
- Inbox-Bell in TopBar (60s-Polling)
- Notifications bei: Termin zugewiesen, freigegeben, verschoben, storniert, Wiedervorlage, Ausfall, Bulk-Freigabe
- Klick markiert gelesen + navigiert zum Termin

### Sprint 14 — Audit-Log
- 50+ Action-Werte im Enum
- Jede mutierende Aktion geloggt (Auth, CRUD, Status-Wechsel, Termine, Settings)
- IP + User-Agent + JSON-Metadata
- Pino-Redaction für sensible Felder
- `/audit`-Tabelle für Owner

### Sprint 15 — Excel-Export
- Routenplan pro MA mit Date-Range-Picker
- Wochenkalender-Pivot (MA × Tag)
- PII-arm (kein Telefon, kein Pflegegrad, keine Notizen)
- RBAC: nur OWNER + PLANER
- Aurora-Branding-Header

### Sprint 16 — Onboarding + UI-Polish
- Coach-Mark-Tour rollenspezifisch (Owner/Planer/Pfleger)
- 4-Rechteck-Frame statt clip-path
- Help-Icon in TopBar für Re-Trigger
- BackgroundAnalyser für Auto-Score-Polling
- Aurora-Theme-Toggle (Light/Dark)
- Mobile-Nav-Drawer

### Sprint 17 — Schwerin-CSV-Import-Pipeline
- `csv-parser.ts`: robust gegen BOM, Multi-Line, Quoted-Fields
- `clean-sn.ts`: Bereinigung + Pattern-Detection für Serien
- `inject-sn.ts`: idempotenter DB-Insert
- `geocode.ts`: Nominatim-Batch für Bestandsdaten
- `verify-sn.ts`: Vergleich CSV ↔ DB
- 291 Patienten, 15 Mitarbeiter, 2.197 Termine erfolgreich importiert

### Sprint 18 — Cron-Endpoints
- `/api/cron/nightly-status`: setzt vergangene EINGEPLANT → DURCHGEFUEHRT (täglich 02:00)
- `/api/cron/geocode-backfill`: holt übersehene Geo-Lücken (stündlich)
- CRON_SECRET-Auth via Bearer-Header oder Query
- Externer Trigger noch nicht eingerichtet (TODO Ben)

### Sprint 19 — Security-Hardening
- CSP / HSTS / X-Frame-Options / Referrer-Policy / Permissions-Policy in `next.config.ts`
- Health-Endpoint mit DB + Redis-Check
- Audit-Action-Enum von 1 auf 50+ erweitert
- Defense-in-Depth gegen 2FA-Bypass

### Sprint 20 — Doku + Hand-off (Mai 2026)
- 10 Markdown-Files in `docs/` (~3.900 Zeilen)
- ARCHITECTURE, SETUP, DATA_MODEL, SECURITY, FEATURES, USER_GUIDE, DEPLOYMENT, OPERATIONS, COMPLIANCE, TROUBLESHOOTING
- HANDOFF.md für Reviewer-Übergabe
- README mit Status-Banner + Quick-Links
- CHANGELOG (dieses File)

---

## Nicht implementiert (bewusst Phase 2+)

- 2FA + Mail-Versand werden empfohlen erst in Phase 2 aktiv zu setzen (Feature-Flags noch nicht implementiert — bisher graceful-Fallback)
- Google Maps Platform Integration (Geocoding + Transit-Routes) — wartet auf Cloud-Keys
- DistanceCache aktivieren (Tabelle existiert)
- KPI-Charts mit Recharts auf Dashboard
- Audit-Retention-Cron (10 Jahre)
- DSGVO-Self-Service-Datenexport pro Patient
- Patient-Anonymisierung nach 10 Jahren
- Sentry / Error-Tracking
- PWA / Service-Worker
- Mobile-Test auf iOS Safari / Android Chrome
- `/admin/users`-UI für Force-Reset
- Hosting-Setup (Hetzner + Dokploy)
- GitHub Actions CI/CD (Build + Cron)
- Postgres-Backup-Skript als Datei
- Legal-Pages (Impressum, Datenschutz, Cookie-Banner)
- Eigener Nominatim + OSRM auf Hetzner (Public Demos nicht für Commercial Use)
