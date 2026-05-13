# Architektur · ab-planung

> Multi-Mandant-Webapp für ambulanten Pflegedienst „Alltagsbegleiter". Plant
> Einsätze pro Standort, weist Mitarbeiter zu, gibt Pflegekräften eine
> Tagesplan-Ansicht und liefert Owner/Planer Auswertungs- und
> Klärungs-Werkzeuge.

## Inhalt
- [Systemüberblick](#systemüberblick)
- [Tech-Stack](#tech-stack)
- [Multi-Mandant-Modell](#multi-mandant-modell)
- [Datenflüsse](#datenflüsse)
- [Module / Verantwortlichkeiten](#module--verantwortlichkeiten)
- [Geo-Stack](#geo-stack-adresse--koordinaten--wegzeit)
- [Verzeichnis-Layout](#verzeichnis-layout)
- [Performance-Annahmen](#performance-annahmen)

## Systemüberblick

```
┌─────────────────────────────────────────────────────────────────┐
│                            Browser                              │
│  Owner · Planer · Pfleger (alle gleicher Web-Client)            │
└──────────────────────────────┬──────────────────────────────────┘
                               │ HTTPS · Cookie-Session (JWT)
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│           apps/web (Next.js 15 · App Router · RSC)              │
│  - Server Components für Datenlade + Rendering                  │
│  - Server Actions + REST-API-Routes (/api/*)                    │
│  - Client Components nur für Interaktion (Modals, Maps)         │
│  - Aurora-Design-System aus packages/ui                         │
└──────────────────────────────┬──────────────────────────────────┘
                               │
        ┌──────────────────────┼──────────────────────┐
        ▼                      ▼                      ▼
┌───────────────┐      ┌───────────────┐      ┌─────────────────┐
│  Registry-DB  │      │   Tenant-DBs  │      │     Redis 7     │
│   (Postgres)  │      │   (Postgres)  │      │  Session-Store  │
│ - Tenants     │      │ - Patienten   │      │  + Rate-Limit   │
│ - GlobalUsers │      │ - Mitarbeiter │      │  + BullMQ-Queue │
│ - Memberships │      │ - Termine     │      └─────────────────┘
│ - AuditLog    │      │ - Serien      │
│ - Notifications│     │ - ScoringConf │
└───────────────┘      └───────────────┘
                               ▲
                               │ BullMQ
                               │
                ┌──────────────────────────────┐
                │      apps/worker (Node)      │
                │  - Geocoding-Worker          │
                │  - (Zukünftig) Scoring,      │
                │    Overload, Notification    │
                └──────────────────────────────┘
                               │
                               ▼
                ┌──────────────────────────────┐
                │   Externe Geo-Provider       │
                │  - Nominatim (Geocoding)     │
                │  - OSRM (Routing PKW)        │
                │  - Google Maps (Phase 2)     │
                └──────────────────────────────┘
```

## Tech-Stack

| Schicht | Technologie | Begründung |
|---|---|---|
| **Monorepo** | Turborepo + pnpm Workspaces | Build-Caching, einheitliche Toolchain für Web + Worker + Packages |
| **Frontend** | Next.js 15 (App Router) | Server Components reduzieren Client-Bundle, RSC streamt schnell |
| **Sprache** | TypeScript 5.7 (strict) | `noUncheckedIndexedAccess`, `noImplicitOverride`, 0 `any` im Code |
| **Styling** | Tailwind v4 + CSS-Tokens | Aurora-Design-System mit Theme-Switch (light/dark) |
| **ORM** | Prisma 6 | Multi-Schema (Registry + Tenant), type-safe Migrations |
| **Datenbank** | PostgreSQL 16 + pgcrypto | PII-Encryption-Funktionen, JSON-Spalten für AuditLog-Metadata |
| **Cache / Queue** | Redis 7 | Session-Store, Rate-Limit, BullMQ-Job-Queue |
| **Auth** | Cookie-Session + JWT (jose) + Argon2id | httpOnly + SameSite=Lax + Secure (Prod) |
| **2FA** | otpauth (TOTP) + qrcode | RFC 6238, 6-stellige Codes, 30s-Schritte |
| **Karten** | Leaflet + OSM-Tiles | Frontend-Karte, Polylines aus OSRM-Geometry |
| **E-Mail** | Resend (HTTP-API) + React-Email | Optional aktiv; ohne API-Key → Inbox-only |
| **Excel** | exceljs | Routenplan + Wochenkalender-Pivot |
| **Worker** | BullMQ + ioredis | Async-Jobs (Geocoding), erweiterbar |
| **Logging** | Pino | strukturiert, Pino-Redaction für sensible Felder |
| **Tests** | Vitest (Pure-Functions in @abp/core) | Crypto, Date, Scoring abgedeckt |
| **Deployment** | Docker Multi-Stage + Traefik (Dokploy) | Standalone-Build, kleine Images |

## Multi-Mandant-Modell

**Eine Registry-DB + eine Tenant-DB pro Standort.** Kein Cross-Tenant-Leak
auf DB-Ebene möglich.

### Registry-DB (`ab_planung_registry`)
Enthält die **globalen** Tabellen, die alle Standorte sehen müssen:

- `Tenant` – Standort-Definition (slug, name, dbUrlEnc, bundesland)
- `GlobalUser` – Account-Identitäten (E-Mail, Passwort, 2FA-Felder)
- `Membership` – `(GlobalUser × Tenant × Rolle)` mit Rollen OWNER/PLANER/PFLEGER
- `SetupToken` – Einladungs-Tokens (gehashed)
- `PasswordResetToken` – Reset-Tokens (gehashed)
- `LoginAttempt` – Rate-Limit-Audit
- `AuditLog` – globaler Audit-Trail (mit `tenantId?` für Tenant-spezifische
  Aktionen)
- `Notification` – Inbox-Einträge pro User

### Tenant-DB (z.B. `ab_planung_berlin`)
Jede Stadt bekommt **eine eigene Datenbank** mit identischem Schema:

- `Patient`, `Mitarbeiter`, `Qualifikation`, `Anstellungsart`
- `TerminSerie`, `Termin`, `TerminMitarbeiter` (Co-Einsatz)
- `MitarbeiterBlockung` (Urlaub/Krankheit)
- `ScoringConfig` (Singleton pro Tenant)
- `DistanceCache` (gecachte Wegzeiten)
- `Feiertag`, `TerminHistory`

### Tenant-Resolution

```
Cookie abp-session → globalUserId
Cookie abp-tenant  → tenantSlug
→ Membership-Lookup in Registry
→ Tenant.dbUrlEnc entschlüsseln
→ Lazy-init Prisma-Client für Tenant-DB
→ Cache pro Slug
```

Code: [`apps/web/src/lib/tenant.ts`](../apps/web/src/lib/tenant.ts)

### Tenant-Provisioning

Neue Standorte werden via CLI angelegt:

```bash
pnpm ab-planung tenant:create --slug=hannover --name="Hannover" --bundesland=BE
```

Das Skript erzeugt:
1. Postgres-DB (manuell vorher: `CREATE DATABASE ab_planung_<slug>`)
2. Tenant-Row in Registry (mit verschlüsseltem Connection-String)
3. `prisma migrate deploy` gegen die neue DB

## Datenflüsse

### Login-Flow
```
1. POST /api/auth/login (Email + Passwort)
2. Rate-Limit-Check → Lockout nach 5 Fehlversuchen / 15 min
3. Argon2id-Verify
4. Wenn user.totpEnabled = true:
   → pending2fa-Session ausstellen
   → Redirect /login/2fa
5. Sonst: volle Session
6. Tenant aus Cookie abp-tenant oder erste aktive Membership
7. Redirect /dashboard oder /me/heute (Pfleger)
```

### Termin-Erstellung (Owner/Planer)
```
1. /termine/erstellen
2. Step 1: Patient wählen
3. Step 2: Pattern (Wochentage + Uhrzeit + Dauer + Intervall)
4. Modus wählen: Smart-Auto / Manuell-Fix-MA / Offen
5. Bulk-Vorschau via /api/termine/bulk-vorschau
   - Multi-Score-Analyse je Termin
   - Konflikt-Check, Quali-Match, Blockungs-Filter
6. Submit → createTerminBatch (Transaction)
   - TerminSerie + N Termine
   - Status: ENTWURF (mit MA) oder OFFEN (ohne MA)
   - Zeitraum-Felder am Patient automatisch fortgeschrieben
7. Owner gibt frei → Status EINGEPLANT → Pfleger sieht in /me/heute
```

### Termin-Freigabe-Workflow (State Machine)
```
OFFEN ─[MA zuweisen]→ ENTWURF ─[Freigeben]→ EINGEPLANT
                                                │
                                  ┌─────────────┼─────────────┐
                                  ▼             ▼             ▼
                              DURCHGEFUEHRT  AUSFALL      STORNIERT
                              (Cron 02:00)   (Pfleger     (Planer)
                                              meldet)
                                                │
                                                └─> erzeugt WIEDERVORLAGE
                                                    für Klärungs-Queue
```

Mehr Details: [`docs/FEATURES.md → Termin-Lifecycle`](./FEATURES.md#termin-lifecycle)

## Module / Verantwortlichkeiten

### `packages/core`
**Pure Functions, ohne DB-Zugriff.** Wiederverwendbar in Web + Worker + Skripten.
- `crypto.ts` – AES-256-GCM Encrypt/Decrypt, Key-Loader, randomToken
- `scoring.ts` – Multi-Score-Berechnung (5 Sub-Scores, Hard-Filter)
- `distance.ts` – Haversine-Distanz, ScoringConfig-Schwellen
- `date.ts` – `generateSerieDates`, Wochentag-Pattern-Expansion
- `feiertage.ts` – Bundesland-spezifische Feiertage (BE/SN/MV) inkl. 2024–2030
- `geocode.ts` – Nominatim-Wrapper (Pure-Function für Web + Worker)

### `packages/prisma-registry`
Schema + Migrations für die Registry-DB. Eigenes Prisma-Client.

### `packages/prisma-tenant`
Schema + Migrations für die Tenant-DBs. Eigenes Prisma-Client.
`getTenantClient(slug, dbUrl)` cached den Client pro Tenant.

### `packages/ui`
Geteilte React-Komponenten (Aurora-Design):
- `AppShell/` – Sidebar, TopBar, Brand, ThemeToggle, UserMenu, MobileNav
- `BrandMark`, `BrandWord`, `BrandLogo` – Logo-Komponenten
- Icon-Set – nur die wirklich genutzten SVGs

### `apps/web` (Next.js 15)
- **`app/(auth)/`** – Login, 2FA-Challenge, Forgot-Password, Reset, Setup
- **`app/(app)/`** – authentifizierte App-Routen (Dashboard, Termine, Patienten, MA, Karte, Settings, Team, Audit, Me-Bereich)
- **`app/setup/`** – öffentliche Setup-Page für Invite-Token
- **`app/api/`** – REST-Routen für Mutationen + Cron + Export
- **`lib/`** – Server-Side-Helper:
  - `lib/auth/` – Guards, Password, Tokens, TOTP, Invite
  - `lib/actions/` – Server Actions (Termine, Patienten, Mitarbeiter, Settings, Team, Freigabe, Archiv, Me)
  - `lib/scoring/` – Termin-Analyse, Slot-Finder, Resolution-Suggester
  - `lib/termine/` – Pattern-Detection, Generate-Dates, Bulk-Assign
  - `lib/geo/` – OSRM-Wrapper, Wegzeit-Update, DistanceCache
  - `lib/geocoding/` – Sync-Geocoding mit Queue-Fallback
  - `lib/export/` – Excel-Builder
  - `lib/notifications.ts` – Inbox-Writer
  - `lib/mailer.ts` – Resend-Wrapper (graceful)
  - `lib/queue.ts` – BullMQ-Producer
  - `lib/tenant.ts` – Tenant-DB-Resolver
  - `lib/session.ts` – Cookie-Session, JWT-Sign/Verify
  - `lib/audit.ts` – Audit-Log-Writer
  - `lib/rate-limit.ts` – Redis-basiert
  - `lib/redis.ts` – Connection-Singleton
  - `lib/env.ts` – Zod-validierte Env-Vars
- **`components/`** – React-Komponenten spezifisch für die App:
  - `AppShell/` – Layout-Wrapper (TopBar, Sidebar-Wiring)
  - `Forms/` – PatientForm, MitarbeiterForm, NumberStepper, etc.
  - `TerminQuickModal/` – Quick-Aktion bei Termin-Klick
  - `TerminReschedule/` – Drawer für Verschieben mit MA-Tagesplan-Vorschau
  - `TerminStatusActions/` – Buttons für Status-State-Machine
  - `TermineTabelle/` – Listen-Tabelle mit Filtern
  - `ScoreList/` – Multi-Score-Rendering
  - `Map/` – Leaflet-Wrapper
  - `KlärungQueue/` – Dashboard-Card
  - `Notifications/` – InboxBell + Dropdown
  - `CommandPalette/` – Cmd+K-Suche
  - `Onboarding/` – Tour-Steps
  - `BackgroundAnalyser/` – Auto-Score-Polling
  - `Charts/` – TerminHeatmap
  - `Export/` – ExportRoutenplanCard
  - `TerminAssign/` – MaPickerWithPreview

### `apps/worker` (Node + BullMQ)
- `index.ts` – Worker-Bootstrap, lädt .env, startet alle Queues
- `jobs/geocode.ts` – Geocoding-Job-Handler mit Rate-Limit + Tenant-Resolver

### `apps/api` (Fastify)
Aktuell **nicht aktiv genutzt**. Bestand für eventuelle zukünftige Standalone-
API-Endpoints (Mobile-App?). Alle aktiven Endpoints leben in `apps/web/app/api/`.

### `scripts/`
- `cli.ts` – `pnpm ab-planung <cmd>` für Tenant-Provisioning, Admin-Anlage, Seed
- `seed.ts` – Standard-Seed für Berlin/Dresden/Schwerin (12–30 Patienten pro Stadt)
- `seed-fresh.ts` – Wipe + 50 Berlin-Patienten mit Termin-Optimierung
- `seed-today.ts` – Heutige Termine erzeugen
- `seed-musterstandort.ts` – 17 MA + 100 Patienten Demo-Daten
- `seed-berlin-demo.ts` – 5 MA + 1 Testpatient für Berlin
- `imports/` – CSV-Import-Pipeline für Bestandsdaten (Schwerin getestet)

## Geo-Stack (Adresse → Koordinaten → Wegzeit)

| Aufgabe | Provider | Lib |
|---|---|---|
| **Geocoding** (Adresse → lat/lng) | Nominatim (OSM) | `@abp/core/geocode.ts` |
| **Routing PKW** | OSRM (OSM) | `apps/web/src/lib/geo/osrm.ts` |
| **Routing ÖPNV** | OSRM `cycling`-Profil als Approximation | gleicher Wrapper |
| **Distance Cache** | Postgres `DistanceCache` | aktuell ungenutzt — Reaktivierung in Phase 2 mit Google |

**Sync-Geocoding** beim Anlegen/Bearbeiten:
1. Form-Submit → `geocodeNowOrQueue` (4 s Timeout)
2. Wenn Nominatim antwortet → lat/lng direkt in DB
3. Wenn Timeout → BullMQ-Job, Worker holt async nach (mit 1.1 s Rate-Limit)
4. Stündlicher Cron `/api/cron/geocode-backfill` als Sicherheitsnetz

**Phase 2 (geplant)**: Google Maps Platform Integration (Geocoding + Routes API
mit `TRANSIT`-Mode für echte ÖPNV-Wegzeiten). Siehe [DEPLOYMENT.md → Geo-Stack
Production](./DEPLOYMENT.md#geo-stack-production).

## Verzeichnis-Layout

```
ab-planung/
├── apps/
│   ├── web/                          Next.js 15 App
│   │   ├── src/
│   │   │   ├── app/                  App-Router-Pages + API
│   │   │   ├── components/           React-Komponenten
│   │   │   └── lib/                  Server-Side-Helper
│   │   ├── emails/                   React-Email-Templates
│   │   └── public/                   Static Assets + Logos
│   ├── worker/                       BullMQ-Worker
│   │   └── src/jobs/                 Job-Handler
│   └── api/                          (Reserviert) Fastify-Standalone
├── packages/
│   ├── core/                         Pure Functions
│   ├── prisma-registry/              Registry-Schema + Migrations
│   ├── prisma-tenant/                Tenant-Schema + Migrations
│   └── ui/                           Geteilte UI-Komponenten
├── scripts/
│   ├── cli.ts                        pnpm ab-planung <cmd>
│   ├── seed*.ts                      Seed-Skripte
│   └── imports/                      CSV-Import-Pipeline
├── docker/
│   ├── compose.dev.yml               Lokale Dev-Umgebung
│   ├── compose.prod.yml              Production-Bundle
│   ├── Dockerfile.web                Multi-Stage Next.js Standalone
│   ├── Dockerfile.worker             Worker-Container
│   └── init-db.sql                   Erstellt 5 DBs beim ersten Postgres-Start
├── docs/                             Diese Dokumentation
├── .env.example                      Env-Vorlage
├── package.json                      Workspace-Root
├── pnpm-workspace.yaml
└── turbo.json
```

## Performance-Annahmen

### Skala bis ~5 Standorte / 2.000 Patienten / 100 MA
- Einzelner Postgres-Container reicht (Hetzner CPX21, 4 GB RAM)
- Connection-Pool: 10 pro Tenant-DB (Prisma-Default)
- Redis-Memory: <100 MB für Sessions + Queue
- Worker: 1 Container reicht, 1 Job/s wegen Nominatim-Rate-Limit

### Skala >5 Standorte
- Read-Replica für Registry (häufig gelesen, selten geschrieben)
- Postgres pro Tenant-DB auf eigene Volumes
- Mehrere Worker-Replicas für Geocoding (mit verteilter Rate-Limit-Koordination via Redis)
- Connection-Pool pro Tenant raufgehen
- Distance-Cache aktivieren spart 80 %+ Routing-Calls

### Hot-Path-Optimierungen (aktuell)
- Auto-Background-Analyse pollt alle 8 s nur, wenn Tab aktiv
- Tenant-Client-Cache: Prisma-Client pro Slug nur 1× initialisiert
- Sync-Geocoding-Timeout 4 s → blockiert Form-Submit nicht länger
- Multi-Score-Hard-Filter vor Score-Berechnung (frühes Exit für ungeeignete MA)
