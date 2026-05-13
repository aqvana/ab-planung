# ab-planung

**Einsatzplanung für den ambulanten Pflegedienst Alltagsbegleiter.**

Multi-Mandant-Webapp (Berlin · Dresden · Schwerin) — ersetzt die bisherige
Notion + n8n + Tally + Google-Maps-Lösung.

> 📚 **Vollständige Dokumentation in [`/docs`](./docs/README.md)** — Architektur,
> Setup, Deployment, Security, Datenschutz, User-Guides, Troubleshooting.
>
> 🤝 **Komplett-Übergabe an Ben (neuer Maintainer)**: [`docs/HANDOFF.md`](./docs/HANDOFF.md) — alle offenen Action-Items mit Aufwand-Schätzung.

## Stand (Mai 2026)

| Bereich | Status |
|---|---|
| Code | typecheck + build clean (7/7 Pakete, 3/3 Builds) |
| MVP-Features | komplett (Auth, Termine, Pfleger-Bereich, Karte, Export, Audit) |
| **2FA + Mail-Versand** | Code da, aber empfohlen **in Phase 1 zu deaktivieren** — Ben macht das (siehe [HANDOFF.md](./docs/HANDOFF.md) #1) |
| Production-Hosting | dokumentiert, **nicht aufgesetzt** — Ben macht Hetzner-Deploy |
| Cron-Trigger (Nightly + Geocode-Backfill) | Endpoints da, **externer Trigger fehlt** — Ben richtet GitHub Actions ein |
| Backup-Skript | dokumentiert, **als Datei nicht geliefert** — Ben schreibt es |
| ÖPNV-Routing | aktuell Fahrrad-Profil als Approximation — Ben integriert Google Maps Platform |
| Google Cloud Account | nicht angelegt — Ben legt selbst an |
| Daten | Schwerin (291 Patienten) + Musterstandort-Demo (100) gefüllt · Berlin + Dresden leer (Ben koordiniert CSV-Import mit Steffen) |
| Legal-Pages (Impressum + Datenschutz + Cookie-Banner) | nicht implementiert — Ben baut + holt Steffens Daten |
| AVVs + DSB | nicht abgeschlossen — Ben berät Steffen |

---

## Was kann das System

- **Termin-Planung** pro Standort mit klarer State-Machine
  *Offen → Entwurf → Eingeplant → Durchgeführt / Ausfall / Storniert*
- **Multi-Score-Bewertung** der Mitarbeiter pro Termin (Route, Kontinuität, Auslastung, Qualifikation, Präferenz)
- **Klärungs-Queue** mit Smart-Vorschlägen für Feiertage, Ausfälle, MA-Blockungen, Patient-Status-Wechsel
- **Routen-Karte** mit echten Strecken via OSRM
- **Pfleger-Tagesplan** mobile-optimiert: Tap-to-Call, Tap-to-Maps, Ausfall melden, Notizen
- **2FA + Recovery-Key** + Self-Service-Passwort-Reset
- **Excel-Export** Routenplan + Wochenkalender
- **Auto-Geocoding** sync beim Speichern + Backfill-Cron
- **Audit-Protokoll** mit 10-Jahre-Retention
- **Onboarding-Tour** rollenspezifisch

→ Vollständiges Feature-Inventar: [`docs/FEATURES.md`](./docs/FEATURES.md)

## Architektur (Kurzfassung)

```
Browser (Owner · Planer · Pfleger)
   ↓ HTTPS · JWT-Cookie-Session
apps/web (Next.js 15 + Server Components)
   ↓
Registry-DB (Postgres) ──┐
  Tenants · Users · Audit · Notifications
                         ├─ Redis (Session + BullMQ-Queue + Rate-Limit)
Tenant-DBs (Postgres) ───┤
  Patient · Mitarbeiter · Termin · ScoringConfig
                         │
apps/worker (BullMQ) ────┘
  Geocoding-Jobs (Nominatim)
   ↓
Externe Geo: Nominatim + OSRM (OSM, kostenlos)
             [Google Maps Phase 2 für besseres ÖPNV]
```

→ Detail-Architektur: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)

## Tech-Stack

| Schicht | Technologie |
|---|---|
| Frontend | Next.js 15 (App Router) · TypeScript strict · Tailwind v4 · Aurora-Design-System |
| ORM / DB | Prisma 6 + PostgreSQL 16 (mit pgcrypto) |
| Auth | Argon2id + JWT (jose) + TOTP-2FA (otpauth) + Recovery-Key (BIP39) |
| Cache / Queue | Redis 7 + BullMQ |
| Mail | Resend (HTTP-API) + React-Email (optional) |
| Karten | Leaflet + OSM + OSRM |
| Excel | exceljs |
| Worker | Node + BullMQ |
| Tests | Vitest (Pure-Functions in @abp/core) |
| Deploy | Docker Multi-Stage + Traefik (Dokploy) |

## Quickstart (lokal)

```bash
# Voraussetzungen: Node 22+, pnpm 10+, Docker
git clone <repo-url> ab-planung
cd ab-planung
pnpm install

cp .env.example .env
# Crypto-Schlüssel generieren und in .env eintragen:
openssl rand -hex 32   # ENCRYPTION_KEY
openssl rand -hex 32   # JWT_SECRET
openssl rand -hex 32   # CRON_SECRET

pnpm db:up
pnpm --filter @abp/prisma-registry migrate:dev
pnpm ab-planung migrate:tenants

pnpm ab-planung admin:create --email=admin@local.test --password=ChangeMe123!
pnpm ab-planung seed:musterstandort         # Demo-Tenant mit 17 MA + 100 Patienten

pnpm dev
```

| URL | Inhalt |
|---|---|
| http://localhost:4100 | Webapp |
| http://localhost:5432 | Postgres (`abp` / `abp`) |
| http://localhost:6379 | Redis |

→ Detail-Setup + Trouble-Shooting: [`docs/SETUP.md`](./docs/SETUP.md)

## Dokumentation

| Datei | Inhalt |
|---|---|
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | System-Architektur, Multi-Mandant-Modell, Modul-Verantwortlichkeiten |
| [`docs/SETUP.md`](./docs/SETUP.md) | Lokale Entwicklungsumgebung einrichten |
| [`docs/DATA_MODEL.md`](./docs/DATA_MODEL.md) | DB-Schema (Registry + Tenant) mit Cascade-Regeln und Indizes |
| [`docs/SECURITY.md`](./docs/SECURITY.md) | Auth, Encryption, RBAC, OWASP-Mapping |
| [`docs/FEATURES.md`](./docs/FEATURES.md) | Vollständige Feature-Liste mit Status |
| [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md) | Anwender-Handbuch Owner/Planer/Pfleger |
| [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) | Production-Setup mit Hetzner + Dokploy |
| [`docs/OPERATIONS.md`](./docs/OPERATIONS.md) | Cron-Trigger, Backups, Worker, Monitoring |
| [`docs/COMPLIANCE.md`](./docs/COMPLIANCE.md) | DSGVO, AVVs, Aufbewahrungsfristen, DSB |
| [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md) | Bekannte Probleme + Rezepte |

## Häufige Befehle

```bash
pnpm dev                                          # web + worker parallel
pnpm typecheck                                    # alle 7 Pakete
pnpm build                                        # Production-Build
pnpm test                                         # Pure-Function-Tests

pnpm db:up / db:down / db:reset                   # Docker-Services

pnpm ab-planung tenant:create --slug=X --name=Y   # Standort anlegen
pnpm ab-planung admin:create --email=X            # Platform-Admin
pnpm ab-planung invite --email=X --tenant=Y --role=OWNER|PLANER|PFLEGER
pnpm ab-planung migrate:tenants                   # alle Tenant-DBs migrieren

pnpm ab-planung seed:musterstandort               # 17 MA + 100 Patienten Demo
pnpm ab-planung seed:berlin-demo                  # 5 MA + 1 Patient minimal
```

## Repo-Layout

```
ab-planung/
├── apps/
│   ├── web/                    Next.js 15 App
│   ├── worker/                 BullMQ-Worker (Geocoding etc.)
│   └── api/                    (Reserviert) Fastify-Standalone
├── packages/
│   ├── core/                   Pure-Functions (scoring, date, crypto, geocode)
│   ├── ui/                     Aurora-Design-System + AppShell
│   ├── prisma-registry/        Registry-Schema + Migrations
│   └── prisma-tenant/          Tenant-Schema + Migrations
├── scripts/
│   ├── cli.ts                  pnpm ab-planung <cmd>
│   ├── seed*.ts                Seed-Skripte
│   └── imports/                CSV-Import-Pipeline
├── docker/
│   ├── compose.dev.yml         Lokale Dev-Umgebung
│   ├── compose.prod.yml        Production-Bundle
│   ├── Dockerfile.web          Multi-Stage Next.js Standalone
│   ├── Dockerfile.worker       Worker-Container
│   └── init-db.sql             Erstellt die 5 DBs beim ersten Postgres-Start
├── docs/                       Vollständige Doku (Markdown)
├── .env.example                Env-Vorlage mit Erklärung
├── package.json                Workspace-Root
└── turbo.json
```

## Sicherheit auf einen Blick

- **Multi-Mandant-Isolation auf DB-Ebene** — eine Tenant-DB pro Standort, kein Cross-Tenant-Risiko
- **PII-Spalten verschlüsselt** (AES-256-GCM via pgcrypto): Telefon, Versichertennummer, Geburtsdatum, TOTP-Secret, Backup-Codes, Recovery-Key, dbUrlEnc
- **Argon2id** Passwort-Hashing (64 MB Memory-Cost)
- **2FA** via TOTP + 10 Backup-Codes + 12-Wörter-Recovery-Key
- **3 Passwort-Reset-Wege**: E-Mail-Link / Recovery-Key / Admin-Force
- **JWT** in HttpOnly-Cookie + Redis-Session, 12 h TTL
- **Rate-Limit**: 20/IP + 5/E-Mail pro 15 min, Account-Lockout nach 5 Fails
- **Audit-Log** auf jeder mutierenden Aktion (10 Jahre)
- **Security-Headers**: CSP, HSTS (prod), X-Frame-Options DENY, Referrer-Policy, Permissions-Policy
- **Pino-Redaction** für sensible Felder

→ Details: [`docs/SECURITY.md`](./docs/SECURITY.md)

## Geo-Stack

| Aufgabe | Aktuell (Phase 1) | Production (Phase 2) | Phase 3 |
|---|---|---|---|
| Geocoding (Adresse → lat/lng) | Nominatim Public Demo | Eigener Nominatim auf Hetzner | Google Geocoding |
| Routing PKW | OSRM Public Demo | Eigener OSRM | Google Routes |
| Routing ÖPNV | OSRM `cycling`-Profil (Approximation!) | Google Routes API mit `TRANSIT` | OpenTripPlanner alternativ |
| Distance-Cache | Tabelle existiert, aktuell ungenutzt | Aktiv (Spart API-Kosten) | dito |

> ⚠ **ÖPNV-Routing ist aktuell Schätzung**, kein echtes Fahrplan-Routing.
> Wenn alle Mitarbeiter ÖPNV-Pflegekräfte sind: Google Maps Platform mit
> `TRANSIT`-Mode aktivieren (siehe [`docs/DEPLOYMENT.md → Geo-Stack`](./docs/DEPLOYMENT.md#geo-stack-production)).

## Status + Roadmap

✅ **Production-ready** für die Kernfunktionen:
- Auth (Passwort, 2FA, Reset, Invite)
- Stammdaten (Patient, MA)
- Termin-Lifecycle (Erstellen, Zuweisen, Freigeben, Verschieben, Stornieren, Ausfall)
- Routenanalyse + Klärungs-Queue
- Pfleger-Tagesplan
- Excel-Export
- Geocoding-Worker

🟡 **Vor Live-Gang noch nötig**:
- Resend-API-Key für E-Mail-Versand (oder Setup-Links manuell verteilen)
- Eigener Nominatim + OSRM auf Hetzner (Public Demo nicht für Commercial Use)
- Externe Cron-Trigger für `/api/cron/nightly-status` + `/api/cron/geocode-backfill`
- Backup-Skript auf Hetzner Storage-Box
- AVVs mit Hetzner / Resend / Google
- Datenschutzerklärung + Impressum + Cookie-Banner
- DSB benannt (Pflicht bei >20 PII-MA)

🔵 **Phase 2+**:
- Google Maps Platform für besseres Geocoding + echtes ÖPNV-Routing
- KPI-Charts mit Recharts auf Dashboard
- Self-Service-Daten-Export pro Patient (DSGVO)
- Audit-Retention-Cron (10 Jahre)
- Anonymisierungs-Routine für Alt-Daten
- Sentry / Error-Tracking

→ Komplette Liste: [`docs/FEATURES.md`](./docs/FEATURES.md) + [`docs/COMPLIANCE.md`](./docs/COMPLIANCE.md)

## Lizenz

Proprietär. Interne Nutzung durch Alltagsbegleiter und mit dem Auftraggeber
abgestimmte Hosting-Partner. Keine Weitergabe.

## Verantwortlichkeiten

- **Aktiver Maintainer**: **Ben** — übernimmt das Projekt ab Mai 2026 vollständig (Code, Hosting, Compliance, Live-Gang)
- **Geschäftsverantwortung / Owner**: **Steffen** (Alltagsbegleiter) — fachliche Pflegedienst-Entscheidungen, DSGVO-Verantwortlicher, AVV-Unterzeichner
- **Original-Entwickler (übergibt)**: **Kevin** ([kevin@kflow.systems](mailto:kevin@kflow.systems)) — steht für punktuelle Architektur-Klärungen zur Verfügung, treibt nichts mehr aktiv

Für Fragen siehe [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md) und [`docs/HANDOFF.md`](./docs/HANDOFF.md).
