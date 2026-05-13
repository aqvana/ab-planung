# Komplett-Übernahme an Ben

> **Stand**: Mai 2026 · Übergabe an Ben als neuer Maintainer
>
> Kevin (kevin@kflow.systems) hat das Projekt bis hier gebaut und übergibt **vollständig** an dich.
> Ab jetzt: du machst alles was noch offen ist — Code, Hosting, Compliance,
> Kunde-Kommunikation. Kevin steht für Fragen zur Verfügung, aber treibt
> nichts mehr aktiv.

## TL;DR

- **Code-Status**: typecheck + build clean (7/7 Pakete · 3/3 Builds grün)
- **MVP funktional vollständig**: Auth, Termine, Pfleger-Bereich, Karte, Export, Klärungs-Queue, Geocoding
- **Du übernimmst**: alles was unten in „Deine Action-Items" steht — von Google-Cloud-Anlage bis Hetzner-Hosting bis Steffen-Onboarding
- **Repo bekommt**: nur Source, Doku, Docker-Files. Keine Secrets, keine PII, keine generierten Files.

## 5-Minuten-Onboarding

```bash
git clone <repo>
cd ab-planung
pnpm install
cp .env.example .env
# 3× openssl rand -hex 32 für ENCRYPTION_KEY / JWT_SECRET / CRON_SECRET
pnpm db:up
pnpm --filter @abp/prisma-registry migrate:dev
pnpm ab-planung migrate:tenants
pnpm ab-planung admin:create --email=ben@... --password=ChangeMe123!
pnpm ab-planung seed:musterstandort
pnpm dev
# Browser: http://localhost:4100
```

Login: deine E-Mail + Passwort → Tenant „Musterstandort" wählen → siehst 17 MA, 100 Patienten, 1.827 Termine.

## Was bereits gebaut ist (du kannst nutzen / reviewen)

| Bereich | Status | Datei-Einstieg |
|---|---|---|
| **Multi-Mandant** (Registry + Tenant-DBs) | ✅ läuft | [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) |
| **Auth** (Argon2id + JWT + Redis-Session + Rate-Limit + Lockout) | ✅ läuft | [`docs/SECURITY.md`](./SECURITY.md) |
| **2FA** (TOTP + 10 Backup-Codes + Recovery-Key) | ⚠ Code vollständig, nie E2E getestet | [`apps/web/src/lib/auth/totp.ts`](../apps/web/src/lib/auth/totp.ts) |
| **Passwort-Reset 3-fach** (Email-Link / Recovery-Key / Admin-Force) | ⚠ Code da, Admin-Force-UI fehlt | [`apps/web/src/app/forgot-password`](../apps/web/src/app/forgot-password) |
| **Invite-Setup-Flow** (Token + Mail oder UI-Link) | ✅ läuft graceful | [`apps/web/src/lib/auth/invite.ts`](../apps/web/src/lib/auth/invite.ts) |
| **Stammdaten Patient + MA** | ✅ inkl. PII-Encryption | [`apps/web/src/lib/actions/patienten.ts`](../apps/web/src/lib/actions/patienten.ts) |
| **Termin-State-Machine** (OFFEN → ENTWURF → EINGEPLANT → …) | ✅ | [`apps/web/src/lib/actions/freigabe.ts`](../apps/web/src/lib/actions/freigabe.ts) |
| **Wizard** (Pattern-Detection + Smart/Manuell/Offen-Modi) | ✅ | [`apps/web/src/app/(app)/termine/erstellen`](../apps/web/src/app/(app)/termine/erstellen) |
| **Multi-Score-Analyse** (5 Sub-Scores, Hard-Filter, Ampel) | ✅ | [`packages/core/src/scoring.ts`](../packages/core/src/scoring.ts) |
| **Klärungs-Queue** (Feiertag / MA-Blockung / Patient-Status) | ✅ | [`apps/web/src/components/KlärungQueue`](../apps/web/src/components/KlärungQueue) |
| **Pfleger-Tagesplan** (mobile, Tap-to-Call, Tap-to-Maps) | ✅ | [`apps/web/src/app/(app)/me`](../apps/web/src/app/(app)/me) |
| **Routenkarte** (Leaflet + OSRM + Polylines) | ✅ | [`apps/web/src/app/(app)/karte`](../apps/web/src/app/(app)/karte) |
| **Excel-Export** (Routenplan pro MA + Wochenkalender Pivot) | ✅ | [`apps/web/src/lib/export/excel.ts`](../apps/web/src/lib/export/excel.ts) |
| **Sync-Geocoding** beim Speichern (Nominatim 4s Timeout + Queue-Fallback) | ✅ | [`apps/web/src/lib/geocoding/sync.ts`](../apps/web/src/lib/geocoding/sync.ts) |
| **Geocoding-Worker** (BullMQ + 1.1s Rate-Limit) | ✅ | [`apps/worker/src/jobs/geocode.ts`](../apps/worker/src/jobs/geocode.ts) |
| **Cron-Endpoints** (Nightly-Status + Geocode-Backfill) | ✅ Endpoints da, brauchen externen Trigger | [`apps/web/src/app/api/cron`](../apps/web/src/app/api/cron) |
| **Mail-Wrapper** (Resend, graceful ohne Key) | ✅ läuft, kein API-Key gesetzt | [`apps/web/src/lib/mailer.ts`](../apps/web/src/lib/mailer.ts) |
| **Audit-Log** (50 Action-Werte, jede Mutation) | ✅ | [`apps/web/src/lib/audit.ts`](../apps/web/src/lib/audit.ts) |
| **Onboarding-Tour** (rollenspezifisch, Coach-Marks) | ✅ | [`apps/web/src/components/Onboarding`](../apps/web/src/components/Onboarding) |
| **Aurora-Design-System** | ✅ Tokens + 3-Schrift + BrandMark | [`apps/web/src/app/globals.css`](../apps/web/src/app/globals.css) |
| **Mehrere Seeds** (musterstandort 100 Patienten, berlin-demo 5 MA + 1 P) | ✅ | [`scripts/seed-*.ts`](../scripts) |
| **CSV-Import-Pipeline** (Schwerin getestet, generisch parametrisierbar) | ✅ | [`scripts/imports/`](../scripts/imports) |
| **Vollständige Doku** (12 MDs in `docs/`) | ✅ | [`docs/README.md`](./README.md) |

---

# Deine Action-Items

Alles was unten steht musst du machen. Kevin macht nichts mehr aktiv.

## 🔴 Pflicht vor Production-Live

### 1. 2FA + Mail systemweit deaktivieren (~1.5h)
Aktuell sind beide im Code aktiv aber nie produktiv getestet. **Empfehlung Kevins**: in Phase 1 hart deaktivieren, Code bleibt für später.

- Neue env-Vars: `FEATURE_2FA_ENABLED="false"`, `FEATURE_EMAIL_ENABLED="false"`
- Helper `apps/web/src/lib/features.ts` mit `is2FAEnabled()` + `isEmailEnabled()`
- Login-Route checkt Flag bevor zu `/login/2fa` redirected wird
- `/settings/security` versteckt 2FA-Sektion
- Forgot-Password zeigt nur Recovery-Key-Tab
- DB-Migration: alle `totpEnabled=true` auf false (vorsorglich)

**Warum Phase 1**: Solange kein Resend-Key existiert, ist Email-Reset eh tot. Solange 2FA nicht durchgetestet wurde, kann sich jemand aussperren. Beide hart aus = klarer Stand für Steffens Live-Gang.

### 2. `/admin/users`-UI für Force-Reset (~1h)
Ohne Mail-Versand UND wenn User Recovery-Key verliert: einzige Lösung ist Force-Reset durch Platform-Admin. Endpoint ist da, UI fehlt.

- Page `apps/web/src/app/(app)/admin/users/page.tsx` mit User-Such-Liste
- Server-Action für „Temp-Passwort setzen" (zeigt Temp-PW einmalig)
- 2FA-Notfall-Deaktivierung (falls jemand sein Authenticator-Phone verliert)
- Account-Sperre/Entsperre

### 3. Google Cloud Platform aufsetzen (~30 min, du machst das selbst)
Für besseres Geocoding und echtes ÖPNV-Routing. Anleitung in Kevin's Notes oder du folgst diesem Ablauf:

1. Account auf [console.cloud.google.com](https://console.cloud.google.com) (idealerweise neutrale E-Mail wie `dev@kflow.systems` o.ä.)
2. Projekt anlegen: `ab-planung-prod`
3. Billing aktivieren (Karte hinterlegen — $200/Monat Free Credit + $300 Neukunden-Gutschrift 90 Tage)
4. APIs aktivieren: **Geocoding API** + **Routes API** (NICHT die Legacy „Distance Matrix" oder „Directions")
5. API-Key erstellen unter „Anmeldedaten"
6. Key einschränken: nur diese 2 APIs, für Prod später Server-IP-Restriction
7. Budget-Alert bei 50 €/Monat einrichten
8. Key in `.env`: `GOOGLE_MAPS_API_KEY="AIza..."`

### 4. Google Maps in den Code integrieren (~4-5h)
Geocoding-Wrapper + Routes-API für ÖPNV ist Kevin-Plan B gewesen. Du implementierst:

- `apps/web/src/lib/geo/google.ts` — Wrapper für Geocoding + Routes API
- `apps/web/src/lib/geo/osrm.ts` modifizieren: wenn `GOOGLE_MAPS_API_KEY` da, Google nutzen, sonst OSRM-Fallback
- ÖPNV-Mode via `TRANSIT` in Routes-API
- `DistanceCache` aktivieren (Tabelle existiert schon, ungenutzt) — spart 80%+ API-Calls
- Geocoding-Fallback hierarchisch: erst Google, dann Nominatim als Backup
- CSP-Header in `next.config.ts` um `maps.googleapis.com` erweitern

**Wichtig**: ÖPNV ist Pflicht — laut Steffen sind quasi alle Pflegekräfte mit ÖPNV unterwegs. Aktuelle Approximation (OSRM-Fahrrad-Profil) ist **nicht produktionstauglich**.

### 5. Hosting-Setup Hetzner + Dokploy (~2h)
Komplette Anleitung in [`docs/DEPLOYMENT.md`](./DEPLOYMENT.md). Kurzfassung:

- Hetzner-Server CPX21 (existiert evtl. schon unter `91.98.21.145` — Steffen fragen)
- Docker installieren
- Dokploy installieren
- DNS A-Record `planung.alltagsbegleiter.de` → Server-IP
- GitHub Container Registry für Image-Push
- Dokploy-Services anlegen: postgres, redis, web, worker
- Production-Crypto-Keys NEU generieren (nicht Dev-Keys kopieren!)
- Init-Migration + Tenant-Migrations laufen lassen
- Erste Owner-Memberships für Steffen einrichten

### 6. Externe Cron-Trigger einrichten (~30 min)
Endpoints sind da, aber ohne Pinger nutzlos. Anleitung in [`docs/OPERATIONS.md`](./OPERATIONS.md). Optionen:

- **GitHub Actions** (empfohlen): `.github/workflows/cron.yml` — 2 Schedules
- **cron-job.org** (Free-Service, Web-UI)
- **Hetzner-Server-Cron** (direkt am Host)

CRON_SECRET in GitHub-Secrets hinterlegen.

### 7. Postgres-Backup einrichten (~45 min)
Aktuell **keine** Backups. Pflicht!

- `scripts/backup.sh` schreiben (Vorlage in [`docs/OPERATIONS.md`](./OPERATIONS.md))
- Hetzner Storage-Box mit SSH-Key
- Tägliche Cron-Anlage 03:00
- Lokale Retention 7 Tage, remote 30 Tage
- Restore-Test 1× quartalsweise (Pflicht!)

### 8. Legal-Pages (~2h)
- `/impressum` mit Steffens Firmendaten (von ihm besorgen: Firmierung, Anschrift, GF, Handelsregister, USt-IdNr.)
- `/datenschutz` Template aus [`docs/COMPLIANCE.md`](./COMPLIANCE.md) anpassen
- Cookie-Banner für technisch notwendige Cookies (keine Tracking-Cookies, also einfacher Hinweis-Banner reicht)

### 9. AVVs + DSB-Klärung
- AVV mit Hetzner (Standard-Vertrag verfügbar)
- AVV mit Google (Cloud DPA + SCC für USA-Transfer)
- AVV mit Resend (falls du Mail aktivierst)
- DSB benennen: extern (~80-150 €/Monat) oder intern (mit Zertifizierung)
- Verarbeitungs-Verzeichnis nach Art. 30 DSGVO erstellen
- DSFA (Datenschutz-Folgenabschätzung) durchführen — Pflicht wegen Gesundheitsdaten

Diese Punkte sind **Steffens Geschäftsverantwortung**, aber du musst ihn dabei beraten und die TOMs (technische/organisatorische Maßnahmen) aus dem Code dokumentieren.

### 10. Worker-Healthcheck in compose.prod.yml (~30 min)
Aktuell hat nur `web` einen Healthcheck. Bei Worker-Crash sammeln sich Jobs unbemerkt in Redis.

- Kleinen HTTP-Endpoint im Worker exposen (Port 9000, returnt 200 wenn Redis erreichbar)
- compose.prod.yml-Service-Definition um `healthcheck` ergänzen

### 11. init-db.sql verifizieren
Aktuelle Annahme: Postgres-Container legt beim ersten Start alle 5 DBs an + pgcrypto. Falls nicht: ergänzen.

```bash
cat docker/init-db.sql   # checken ob alle 5 DBs drin sind
```

### 12. Echte CSV-Daten Berlin + Dresden importieren
Steffen hat Bestandsdaten in CSV-Form (analog zu Schwerin, das schon importiert wurde). Du koordinierst:

- CSV-Dateien von Steffen bekommen (sicherer Kanal!)
- Pipeline existiert bereits: `scripts/imports/clean-sn.ts` + `inject-sn.ts` — analog für `be/` und `dd/` aufsetzen
- Geocoding-Backfill laufen lassen
- Pflegekassen-Compliance-Check der Daten

### 13. Smoke-Test gemeinsam mit Steffen
Vor Live-Übergabe: 1× komplett durchgehen
- Login Owner + Pfleger
- Patient anlegen
- Termin erstellen + freigeben
- Pfleger sieht Termin, meldet Ausfall
- Excel-Export funktioniert
- Mobile-Test auf Steffens Handy

### 14. Pfleger-Schulung (~30 min/Standort)
Steffen organisiert die Termine, du machst die Schulung an einem Standort dabei (Berlin Hauptsitz?). Inhalt: Login, `/me/heute`, Ausfall melden, Notiz, Karte/Maps-Tap.

---

## 🟡 Nice to have danach

### 15. Sentry / Error-Tracking
Free-Tier reicht. Bei Live-Fehlern lernst du sonst erst durch Steffen-Anrufe.

### 16. Mobile-Test
`/me/heute` auf iOS Safari + Android Chrome durchklicken. Touch-Targets ≥44px verifizieren. Aktuell **nie getestet** auf echtem Handy.

### 17. PWA / Add-to-Home-Screen
manifest.json + Service-Worker + Offline-Fallback. Pflegekräfte hätten gerne einen Home-Screen-Icon.

### 18. Eigener Nominatim + OSRM auf Hetzner
Falls Google nicht kommt oder zu teuer wird: OSM-Stack selbst hosten (~25 €/Monat). Anleitung in [`docs/DEPLOYMENT.md → Geo-Stack Production`](./DEPLOYMENT.md#geo-stack-production).

### 19. Uptime-Monitoring extern
Beispielsweise [betterstack.com](https://betterstack.com) oder [uptimerobot.com](https://uptimerobot.com). Health-Endpoint pingen alle 5 min.

### 20. CSP-Header für Google Maps erweitern
Wenn Google integriert ist: `maps.googleapis.com` + `*.googleusercontent.com` in CSP whitelist.

---

## 🔵 Phase 2+ (kommt später)

| Item | Wann |
|---|---|
| KPI-Charts mit Recharts (aktuell statische Pillen) | nach erfolgreichem Live-Gang |
| DSGVO-Self-Service-Datenexport pro Patient | wenn Pflegekassen fragen |
| Audit-Retention-Cron (10 Jahre Hard-Delete) | nach 8-9 Jahren Live-Betrieb (oder erstmals jetzt einbauen, läuft eh) |
| Anonymisierungs-Routine für Alt-Daten | dito |
| Echtes Performance-Testing bei realer Last | wenn >1500 Termine/Woche real |
| Browser-Kompat-Test Safari iOS / Firefox | wenn Beschwerden kommen |

---

# Wichtige Architektur-Entscheidungen (für dein Review)

## Multi-Mandant über separate DBs
**Eine DB pro Standort** (Registry + Berlin/Dresden/Schwerin/Musterstandort). Connection-String pro Tenant ist AES-verschlüsselt in der Registry. **Kein** Cross-Tenant-Risiko durch WHERE-Filter — strukturell ausgeschlossen. Trade-off: 5 Postgres-DBs statt 1 mit Tenant-Spalte, aber Skalierung pro Tenant unabhängig.

## Encryption-Strategy
- **PII** (Telefon, Geburtsdatum, Versicherten-Nr, TOTP-Secret, Backup-Codes, Recovery-Key, dbUrlEnc): AES-256-GCM via `@abp/core/crypto.ts`
- **Passwörter**: Argon2id (Memory-Cost 64 MB)
- **Tokens**: scrypt-Hash für Setup/Reset-Token, plain-Token nur einmalig in URL
- **Master-Key**: `ENCRYPTION_KEY` in env (64 Hex). Keine Key-Rotation implementiert — du müsstest das in Phase 2 bauen falls jemals nötig.

## Multi-Score-Termin-Analyse
- Hard-Filter (Quali, Konflikt, MA-Blockung) vor Score-Berechnung — frühes Exit
- 5 Sub-Scores: Route (40%) / Kontinuität (25%) / Auslastung (15%) / Quali-Match (10%) / Präferenz (10%)
- Gewichte pro Tenant konfigurierbar via `ScoringConfig`
- Auto-Background-Polling alle 8 s (nur wenn Tab aktiv) für noch nicht analysierte Termine
- Beim Ändern der Gewichte: alle Scores invalidiert → Recompute

## Pfleger-Härtung
- `/me/*` filtert hart auf eigene Termine + Status `EINGEPLANT/DURCHGEFUEHRT/AUSFALL`
- ENTWURF-Termine **unsichtbar** für Pfleger
- Telefon-Decrypt nur in `/me/*` für eigene Termine
- Pending-2FA-Sessions können **nichts** in der App sehen außer Challenge

## State-Machine ohne Dropdown
Status-Wechsel laufen **ausschließlich** über klare Action-Buttons (`TerminStatusActions`-Komponente), nicht über freies Status-Dropdown. Verhindert dass User aus Versehen einen Termin in einen falschen Zustand bringt.

---

# High-Priority Code-Review-Spots

| Bereich | Datei | Was reviewen |
|---|---|---|
| Auth-Flow | [`apps/web/src/app/api/auth/login/route.ts`](../apps/web/src/app/api/auth/login/route.ts) | Rate-Limit, Lockout, 2FA-Branching, Audit-Eintrag |
| 2FA-Verify | [`apps/web/src/app/api/auth/2fa/verify/route.ts`](../apps/web/src/app/api/auth/2fa/verify/route.ts) | Backup-Code Single-Use, Constant-Time-Compare |
| Termin-Zuweisung | [`apps/web/src/app/api/termine/[id]/zuweisen/route.ts`](../apps/web/src/app/api/termine/[id]/zuweisen/route.ts) | Tenant-Isolation, Audit, Concurrent-Update-Schutz |
| Multi-Score-Logik | [`apps/web/src/lib/scoring/analyse-termin.ts`](../apps/web/src/lib/scoring/analyse-termin.ts) | N+1-Risiko bei vielen MAs, Hard-Filter-Korrektheit |
| Tenant-Resolver | [`apps/web/src/lib/tenant.ts`](../apps/web/src/lib/tenant.ts) | Client-Cache-Korrektheit, Encryption-Pfad |
| Encryption | [`packages/core/src/crypto.ts`](../packages/core/src/crypto.ts) | AES-GCM-Implementation |

## Bekannte „Soll später besser werden"

| Stelle | Was | Phase |
|---|---|---|
| `PreviewPane.tsx` 1300+ LOC | Aufsplittten in kleinere Komponenten | 2 |
| Auto-Background-Analyser im Web-Layer | Sollte im Worker laufen (BullMQ Scoring-Queue ist Stub) | 2 |
| ÖPNV-Wegzeiten | Aktuell Fahrrad-Profil als Approximation — **Pflicht-Fix mit Google Maps** | 1 (du) |

---

# Stack-Setup

- **Node 22 LTS**, **pnpm 10**
- **Postgres 16** + Redis 7 in Docker (`pnpm db:up`)
- **Next.js 15** App Router, **Server Components** wo möglich
- **TypeScript strict** (`noUncheckedIndexedAccess`, `noImplicitOverride`), 0 `any` im Code
- **Tailwind v4** mit CSS-Tokens (Aurora-Theme)
- **Prisma 6** (separates Schema pro Registry / Tenant)
- **otpauth** für TOTP (RFC 6238)
- **resend** + **@react-email/components** für Mail (graceful)
- **exceljs** für Excel-Export
- **leaflet** + OSM-Tiles
- **bullmq** auf Redis für Queue
- **Vitest** für Unit-Tests (nur `packages/core` abgedeckt)

# Daten-Bestand im aktuellen Stand

| Standort | Patienten | MAs | Termine |
|---|---|---|---|
| Berlin | 0 echte + 1 Test | 5 Demo | 0 |
| Dresden | 0 | 0 | 0 |
| Schwerin | 291 (aus CSV-Import) | 15 | 2.197 |
| Musterstandort | 100 (Demo) | 17 | 1.827 |

**Hinweis Schwerin**: CSV-Daten sind über `scripts/imports/sn/` importiert. Der Ordner mit den Rohdaten ist `.gitignore`'d (PII!). Wenn du den Import nochmal fahren willst oder Berlin/Dresden analog machen musst, brauchst du die Quell-Dateien von Steffen.

# Lokale Dev-Cheats

```bash
# Alles plattmachen + neu
pnpm db:reset
pnpm --filter @abp/prisma-registry migrate:dev
pnpm ab-planung migrate:tenants
pnpm ab-planung admin:create --email=ben@... --password=...
pnpm ab-planung seed:musterstandort

# Tests
pnpm test
pnpm typecheck
pnpm build

# Spezifisches Image bauen
pnpm --filter @abp/web build
pnpm --filter @abp/worker build
```

# Was passiert wenn du was kaputt machst (lokal)

Nichts. Alles läuft lokal in Docker, alle Daten sind weg-resetbar mit `pnpm db:reset`. Keine externen Side-Effects (Resend ist nicht configured, Geo läuft auf Public-Demos die Last vertragen).

# Bei Fragen

→ Kevin: kevin@kflow.systems (für punktuelle Klärungen, nicht für aktive Arbeit)
→ Steffen: für fachliche Pflege-Fragen + Geschäftsverantwortung (Compliance, Pflegekassen, AVVs)

# Doc-Index

Wenn du dich tiefer eingraben willst:
- [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) — komplette Systemarchitektur
- [`docs/DATA_MODEL.md`](./DATA_MODEL.md) — Schema mit Begründungen
- [`docs/SECURITY.md`](./SECURITY.md) — Threat-Model + OWASP-Mapping
- [`docs/FEATURES.md`](./FEATURES.md) — Feature-Inventar mit Status-Markern
- [`docs/USER_GUIDE.md`](./USER_GUIDE.md) — User-Handbuch Owner/Planer/Pfleger
- [`docs/DEPLOYMENT.md`](./DEPLOYMENT.md) — Hetzner + Dokploy step-by-step
- [`docs/OPERATIONS.md`](./OPERATIONS.md) — Cron, Backup, Monitoring
- [`docs/COMPLIANCE.md`](./COMPLIANCE.md) — DSGVO + AVVs + DSB
- [`docs/TROUBLESHOOTING.md`](./TROUBLESHOOTING.md) — Symptom-basiertes Lookup
- [`CHANGELOG.md`](../CHANGELOG.md) — was schon gebaut wurde, sprintweise
