# Lokale Entwicklungsumgebung

> Für Entwickler · Setup-Zeit: ~15 Minuten beim ersten Mal.

## Voraussetzungen

| Software | Mindestversion | Hinweis |
|---|---|---|
| **Node.js** | 22.x | LTS empfohlen |
| **pnpm** | 10.x | `npm install -g pnpm` |
| **Docker Desktop** | aktuell | Postgres + Redis laufen in Containern |
| **Git** | beliebig | für Repo-Zugriff |

Optional aber empfohlen:
- VS Code mit den Erweiterungen `Prisma` + `ESLint` + `Tailwind CSS IntelliSense`
- `openssl` (auf Windows: über Git Bash)

## Schnellstart (frischer Clone)

```bash
# 1. Repo klonen
git clone <repo-url> ab-planung
cd ab-planung

# 2. Dependencies
pnpm install

# 3. .env vorbereiten
cp .env.example .env
# .env öffnen und mindestens diese 3 Werte generieren:
openssl rand -hex 32   # → ENCRYPTION_KEY
openssl rand -hex 32   # → JWT_SECRET
openssl rand -hex 32   # → CRON_SECRET

# 4. Postgres + Redis starten
pnpm db:up

# 5. Schemas migrieren (Registry + alle Tenants)
pnpm --filter @abp/prisma-registry migrate:dev
pnpm ab-planung migrate:tenants

# 6. Platform-Admin anlegen
pnpm ab-planung admin:create --email=admin@local.test --password=ChangeMe123!

# 7. Demo-Daten (optional aber empfohlen für ersten Test)
pnpm ab-planung seed:musterstandort

# 8. Dev-Server starten
pnpm dev
```

Danach erreichbar:
| URL | Was |
|---|---|
| http://localhost:4100 | Webapp |
| http://localhost:5432 | Postgres (User `abp` / Passwort `abp`) |
| http://localhost:6379 | Redis |

Login: `admin@local.test` / `ChangeMe123!` → wechsle in Tenant „Musterstandort".

## .env-Variablen im Detail

| Variable | Pflicht | Default | Bedeutung |
|---|:---:|---|---|
| `DATABASE_REGISTRY_URL` | 🔴 | `postgresql://abp:abp@localhost:5432/ab_planung_registry?schema=public` | Verbindung zur Registry-DB |
| `DATABASE_BERLIN_URL` | 🔴 | analog | Wird vom `tenant:create`-CLI gelesen, danach verschlüsselt in Registry |
| `DATABASE_DRESDEN_URL` | 🔴 | analog | gleich |
| `DATABASE_SCHWERIN_URL` | 🔴 | analog | gleich |
| `DATABASE_MUSTERSTANDORT_URL` | 🔴 | analog | gleich |
| `ENCRYPTION_KEY` | 🔴 | (zu setzen) | 64 Hex-Zeichen = 32 Byte. Schützt: PII-Spalten (Telefon, Geburtsdatum, Versicherten-Nr.), 2FA-Secret, Backup-Codes, Recovery-Key, Tenant.dbUrlEnc |
| `JWT_SECRET` | 🔴 | (zu setzen) | mind. 32 Zeichen, signiert Session-Cookie |
| `CRON_SECRET` | 🟡 | (optional) | Schützt `/api/cron/*`-Endpoints. Bei Live-Betrieb Pflicht |
| `REDIS_URL` | 🔴 | `redis://localhost:6379` | Session + Rate-Limit + Queue |
| `RESEND_API_KEY` | 🔵 | leer | Wenn gesetzt: E-Mail-Versand aktiv. Ohne Key: Setup-Links in UI |
| `EMAIL_FROM` | 🔵 | `onboarding@resend.dev` | Absender |
| `GOOGLE_MAPS_API_KEY` | 🔵 | leer | Phase 2 — bessere Geocoding + echtes ÖPNV |
| `OSRM_URL` | 🔵 | `https://router.project-osrm.org` | Public Demo. Vor Live-Betrieb durch eigenen Server ersetzen |
| `NODE_ENV` | 🔴 | `development` | `production` für Deploy |
| `APP_URL` | 🔴 | `http://localhost:4100` | Wird in Mail-Links + Setup-URLs verwendet |
| `COOKIE_DOMAIN` | 🟡 | `localhost` | `planung.alltagsbegleiter.de` in Prod |
| `COOKIE_SECURE` | 🟡 | `false` | `true` in Prod (nur HTTPS) |
| `RATELIMIT_BYPASS_USER` / `_PASS` | 🔵 | leer | Optional für E2E-Tests — Basic-Auth umgeht Rate-Limit |

**Generieren der drei Crypto-Werte unter Windows**: in Git Bash dieselben `openssl`-Befehle. In PowerShell:
```powershell
[System.Convert]::ToHexString((1..32 | ForEach-Object { Get-Random -Maximum 256 } | ForEach-Object { [byte]$_ }))
```

## Verfügbare Skripte (Repo-Root)

| Befehl | Was |
|---|---|
| `pnpm dev` | Web + Worker parallel (Hot-Reload) |
| `pnpm build` | Production-Build aller Pakete |
| `pnpm typecheck` | TS-Check aller 7 Pakete |
| `pnpm test` | Unit-Tests in `packages/core` |
| `pnpm db:up` | Postgres + Redis hochfahren (Docker Compose) |
| `pnpm db:down` | Container stoppen |
| `pnpm db:reset` | Volumes löschen + neu (alle Daten weg!) |
| `pnpm ab-planung <cmd>` | CLI für Tenant + Admin + Seed |

## `pnpm ab-planung`-Befehle

```bash
pnpm ab-planung tenant:create --slug=<slug> --name=<name> [--bundesland=BE|SN|MV]
pnpm ab-planung tenant:list
pnpm ab-planung admin:create --email=<e> [--password=<pw>]
pnpm ab-planung invite --email=<e> --tenant=<slug> --role=OWNER|PLANER|PFLEGER
pnpm ab-planung migrate:tenants                    # alle Tenant-DBs migrieren
pnpm ab-planung seed --tenant=<slug>               # Standard-Seed
pnpm ab-planung seed:fresh --tenant=<slug>         # wipe + 50 Patienten neu
pnpm ab-planung seed:today --tenant=<slug>         # heutige Termine
pnpm ab-planung seed:musterstandort [--reset]      # großer Demo-Tenant
pnpm ab-planung seed:berlin-demo                   # 5 MA + 1 Patient minimal
```

## Häufige erste Probleme

### „Port 5432 already in use"
Du hast schon einen lokalen Postgres laufen. Entweder den stoppen oder den Port in `docker/compose.dev.yml` ändern.

### „Cannot find module '@prisma/client'"
Prisma-Clients wurden nicht generiert:
```bash
pnpm --filter @abp/prisma-registry exec prisma generate
pnpm --filter @abp/prisma-tenant exec prisma generate
```

### „ENCRYPTION_KEY must be 64 hex chars"
Du hast keinen Key generiert. `openssl rand -hex 32` und in `.env` eintragen.

### Worker macht „connection refused"
Redis läuft nicht. `pnpm db:up`. Wenn die DB-Container noch nicht hochgefahren sind, bricht der Worker beim Start ab — kurz warten oder `docker logs abp-redis` checken.

### „Cannot find module bip39"
Falls Dependency fehlt: `pnpm install`. Bei Workspace-Problemen: `rm -rf node_modules .pnpm-store && pnpm install`.

## Dev-Workflow

1. Code-Änderung → Hot-Reload für Next.js
2. Schema-Änderung in `packages/prisma-*/prisma/schema.prisma`:
   ```bash
   pnpm --filter @abp/prisma-tenant exec prisma migrate dev --name=<beschreibung>
   pnpm ab-planung migrate:tenants  # rollt auf alle Tenant-DBs aus
   ```
3. Neue Migration testen: `pnpm db:reset && Schritte 5–7 vom Schnellstart wiederholen`

## Tests

```bash
pnpm test                  # alle Tests
pnpm --filter @abp/core test --watch    # Watch-Modus
```

Aktuelle Coverage: nur Pure-Functions in `packages/core` (crypto, date, scoring).
E2E-Tests für Web sind Phase-2-TODO (Playwright geplant).

## VS Code Tipps

- `.vscode/settings.json` (selbst erstellen, nicht im Repo):
  ```json
  {
    "typescript.tsdk": "node_modules/typescript/lib",
    "tailwindCSS.experimental.classRegex": [
      ["className=\"([^\"]*)\""]
    ]
  }
  ```
- Empfohlene Extensions:
  - Prisma (offiziell)
  - ESLint
  - Tailwind CSS IntelliSense
  - Code Spell Checker (mit Deutsch-Wörterbuch)
