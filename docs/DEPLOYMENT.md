# Deployment · ab-planung

> Wie man ab-planung von Lokal-Dev nach Production bringt. Ziel: Hetzner +
> Dokploy + Traefik mit Let's Encrypt SSL auf Custom-Subdomain.

## Inhalt
- [Übersicht](#übersicht)
- [Voraussetzungen](#voraussetzungen)
- [Schritt 1 — Hetzner-Server vorbereiten](#schritt-1--hetzner-server-vorbereiten)
- [Schritt 2 — DNS](#schritt-2--dns)
- [Schritt 3 — Dokploy installieren](#schritt-3--dokploy-installieren)
- [Schritt 4 — Repo + Image-Registry](#schritt-4--repo--image-registry)
- [Schritt 5 — Dokploy-App anlegen](#schritt-5--dokploy-app-anlegen)
- [Schritt 6 — Env-Vars in Production](#schritt-6--env-vars-in-production)
- [Schritt 7 — Erstes Deploy](#schritt-7--erstes-deploy)
- [Schritt 8 — Initial-Setup nach Deploy](#schritt-8--initial-setup-nach-deploy)
- [Schritt 9 — Cron-Trigger + Backup-Script](#schritt-9--cron-trigger--backup-script)
- [Schritt 10 — Smoke-Test + Übergabe](#schritt-10--smoke-test--übergabe)
- [Rollback-Strategie](#rollback-strategie)
- [Geo-Stack Production](#geo-stack-production)

---

## Übersicht

```
Internet (Browser von Owner / Planer / Pfleger)
       │ HTTPS (planung.alltagsbegleiter.de)
       ▼
┌─────────────────────────────────────────────┐
│       Traefik (Dokploy-managed)             │
│       Let's Encrypt SSL                     │
└────────────────┬────────────────────────────┘
                 │
       ┌─────────┼─────────┐
       ▼         ▼         ▼
   ┌──────┐  ┌──────┐  ┌──────────┐
   │ web  │  │worker│  │ postgres │
   │ x N  │  │ x 1  │  │  + redis │
   └──────┘  └──────┘  └──────────┘
                 │
                 ▼
         External Cron (GitHub Actions)
                 │
                 ▼
         /api/cron/* alle X Min
```

Single-Server-Setup für die aktuelle Größe ausreichend.

---

## Voraussetzungen

- **Hetzner-Server**, mind. CPX21 (4 CPU / 8 GB RAM / 80 GB SSD), Ubuntu 22.04
  - Du hast schon einen unter `91.98.21.145` laut Memory
- **Domain** für Subdomain (z.B. `alltagsbegleiter.de` zugänglich)
- **GitHub-Account** für CI/CD
- **Resend-Account** (optional aber empfohlen für Mail-Versand)
- **Optional**: Google Cloud Account für Maps Platform (Phase 2)

---

## Schritt 1 — Hetzner-Server vorbereiten

```bash
# Als root oder mit sudo
ssh root@91.98.21.145

# System updaten
apt update && apt upgrade -y

# Docker installieren (falls noch nicht)
curl -fsSL https://get.docker.com | sh

# UFW Firewall
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp    # SSH
ufw allow 80/tcp    # HTTP (Let's Encrypt)
ufw allow 443/tcp   # HTTPS
ufw enable

# Swap (für kleinere Server hilfreich)
fallocate -l 4G /swapfile
chmod 600 /swapfile
mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Zeitzone
timedatectl set-timezone Europe/Berlin
```

---

## Schritt 2 — DNS

Im DNS deiner Domain (Hetzner / IONOS / Cloudflare / …):

```
Typ   Name     Wert
A     planung  91.98.21.145
```

Optional: Cloudflare davorhängen für DDoS-Schutz, aber Proxy auf „DNS only" lassen (kein Orange-Cloud — Traefik macht TLS).

DNS-Propagation testen:
```bash
dig planung.alltagsbegleiter.de A +short
# erwartet: 91.98.21.145
```

---

## Schritt 3 — Dokploy installieren

```bash
# Quick-Install (laut Dokploy-Docs)
curl -fsSL https://dokploy.com/install.sh | sh

# Im Browser: http://91.98.21.145:3000 → erstmaliges Admin-Setup
# → Benutzer + Passwort vergeben
```

Dokploy installiert automatisch:
- Traefik
- Docker-Network
- Let's Encrypt Resolver

---

## Schritt 4 — Repo + Image-Registry

### Option A: GitHub Container Registry (empfohlen, gratis)

GitHub-Repo muss public oder du brauchst Personal Access Token (PAT) für privates Image-Pulling.

GitHub Actions Workflow `.github/workflows/build.yml`:

```yaml
name: Build + Push
on:
  push:
    branches: [main]
  workflow_dispatch: {}

jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4

      - uses: docker/setup-buildx-action@v3

      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build Web
        uses: docker/build-push-action@v5
        with:
          context: .
          file: docker/Dockerfile.web
          push: true
          tags: |
            ghcr.io/${{ github.repository_owner }}/ab-planung-web:latest
            ghcr.io/${{ github.repository_owner }}/ab-planung-web:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Build Worker
        uses: docker/build-push-action@v5
        with:
          context: .
          file: docker/Dockerfile.worker
          push: true
          tags: |
            ghcr.io/${{ github.repository_owner }}/ab-planung-worker:latest
            ghcr.io/${{ github.repository_owner }}/ab-planung-worker:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

Bei `push` zu `main` → Images werden gebaut + zu ghcr.io gepusht.

### Option B: SAC-internes Hub `hub.sac.sh`
Wenn ihr das nutzt → docker login + tagging entsprechend, kein Aktionen-Workflow nötig (Push manuell).

---

## Schritt 5 — Dokploy-App anlegen

In Dokploy-UI:

1. **Projekt** anlegen: `ab-planung`
2. **Services** hinzufügen (jeweils als „Application"):

### Service `postgres`
- Image: `postgres:16-alpine`
- Volumes: `pgdata:/var/lib/postgresql/data`
- Volumes: `./init-db.sql:/docker-entrypoint-initdb.d/01-init.sql:ro` (oder Init-SQL als ENV/Config-Map)
- Env: `POSTGRES_USER=abp`, `POSTGRES_PASSWORD=<starkes-pw>`, `POSTGRES_DB=ab_planung_registry`
- Healthcheck: `pg_isready`

### Service `redis`
- Image: `redis:7-alpine`
- Volumes: `redisdata:/data`
- Command: `redis-server --appendonly yes`

### Service `web`
- Image: `ghcr.io/<deine-org>/ab-planung-web:latest`
- Port: `4100`
- Domain: `planung.alltagsbegleiter.de` mit Let's Encrypt
- Depends-On: `postgres`, `redis`
- Env-Vars: siehe Schritt 6
- Healthcheck: `curl -f http://localhost:4100/api/health`

### Service `worker`
- Image: `ghcr.io/<deine-org>/ab-planung-worker:latest`
- Depends-On: `redis`, `postgres`
- Env-Vars: gleicher Subset wie web (ohne APP_URL etc.)

### Traefik-Labels (für `web`)
Dokploy setzt die meist automatisch. Wichtig:
```
traefik.enable=true
traefik.http.routers.ab-planung.rule=Host(`planung.alltagsbegleiter.de`)
traefik.http.routers.ab-planung.entrypoints=websecure
traefik.http.routers.ab-planung.tls.certresolver=letsencrypt
traefik.http.services.ab-planung.loadbalancer.server.port=4100

# HSTS
traefik.http.middlewares.hsts.headers.stsSeconds=31536000
traefik.http.middlewares.hsts.headers.stsIncludeSubdomains=true
traefik.http.middlewares.hsts.headers.stsPreload=true
traefik.http.routers.ab-planung.middlewares=hsts
```

---

## Schritt 6 — Env-Vars in Production

**Diese Werte in Dokploy für den `web`-Service eintragen** (für `worker` braucht's nur einen Subset — siehe unten):

### Pflicht
```env
NODE_ENV=production
APP_URL=https://planung.alltagsbegleiter.de
COOKIE_DOMAIN=planung.alltagsbegleiter.de
COOKIE_SECURE=true

# DBs — Container-Hostnames!
DATABASE_REGISTRY_URL=postgresql://abp:<pw>@postgres:5432/ab_planung_registry?schema=public
DATABASE_BERLIN_URL=postgresql://abp:<pw>@postgres:5432/ab_planung_berlin?schema=public
DATABASE_DRESDEN_URL=postgresql://abp:<pw>@postgres:5432/ab_planung_dresden?schema=public
DATABASE_SCHWERIN_URL=postgresql://abp:<pw>@postgres:5432/ab_planung_schwerin?schema=public
DATABASE_MUSTERSTANDORT_URL=postgresql://abp:<pw>@postgres:5432/ab_planung_musterstandort?schema=public

# Crypto — NEU GENERIERT, NICHT aus Dev .env kopiert!
ENCRYPTION_KEY=<openssl rand -hex 32>
JWT_SECRET=<openssl rand -hex 32>
CRON_SECRET=<openssl rand -hex 32>

# Redis
REDIS_URL=redis://redis:6379
```

### Empfohlen
```env
# E-Mail (Resend)
RESEND_API_KEY=re_xxxxxxxxxxxxxxxx
EMAIL_FROM=planung@alltagsbegleiter.de   # oder onboarding@resend.dev anfangs

# Google Maps (Phase 2)
# GOOGLE_MAPS_API_KEY=AIzaxxx

# OSRM (eigener Server vor Production-Live!)
# OSRM_URL=https://osrm.alltagsbegleiter.de
```

### Worker bekommt:
```env
NODE_ENV=production
DATABASE_REGISTRY_URL=...
DATABASE_BERLIN_URL=...
... (alle Tenant-DBs)
ENCRYPTION_KEY=...     # Pflicht, sonst kann er Tenant-URLs nicht entschlüsseln
REDIS_URL=...
```

### Worker braucht NICHT:
- `JWT_SECRET`, `CRON_SECRET`, `APP_URL`, `COOKIE_*` (das macht web)

---

## Schritt 7 — Erstes Deploy

### 7.1 Init-DB-Script
Postgres-Container muss beim Start die 5 DBs anlegen. Mount `docker/init-db.sql` als Init-Script (Dokploy: Volumes-Tab oder File-Manager).

### 7.2 Deploy in Dokploy
- „Deploy" klicken
- Dokploy zieht Images, startet Services
- Postgres startet zuerst, init.sql legt DBs an, pgcrypto aktivieren
- web wartet bis Postgres healthy, dann startet er
- Migration läuft NICHT automatisch beim Container-Start

### 7.3 Migration manuell
```bash
# Auf dem Server
docker exec -it ab-planung-web sh

# Im Container:
node -e "
process.env.DATABASE_REGISTRY_URL='postgresql://abp:...@postgres:5432/ab_planung_registry?schema=public';
"  # eigentlich aus env schon da
pnpm --filter @abp/prisma-registry exec prisma migrate deploy
```

Oder über Dokploy „Run Command".

Tenant-Migrations:
```bash
docker exec -it ab-planung-web pnpm ab-planung migrate:tenants
```

---

## Schritt 8 — Initial-Setup nach Deploy

### 8.1 Platform-Admin anlegen
```bash
docker exec -it ab-planung-web pnpm ab-planung admin:create \
  --email=kevin@kflow.systems \
  --password=<SEHR-STARK>
```

### 8.2 Tenants anlegen (falls nicht via Migration)
```bash
docker exec -it ab-planung-web pnpm ab-planung tenant:create \
  --slug=berlin --name="Berlin" --bundesland=BE

docker exec -it ab-planung-web pnpm ab-planung tenant:create \
  --slug=dresden --name="Dresden" --bundesland=SN

docker exec -it ab-planung-web pnpm ab-planung tenant:create \
  --slug=schwerin --name="Schwerin" --bundesland=MV
```

### 8.3 Owner-Memberships per Invite oder direkt
```bash
docker exec -it ab-planung-web pnpm ab-planung invite \
  --email=steffen@alltagsbegleiter.de \
  --tenant=berlin --role=OWNER
```

Steffen bekommt Mail (falls Resend aktiv) oder Setup-Link erscheint im Owner-UI nach Klick auf „Einladen".

---

## Schritt 9 — Cron-Trigger + Backup-Script

Siehe [OPERATIONS.md](./OPERATIONS.md):
- Cron-Trigger via GitHub Actions oder cron-job.org
- Backup-Script auf dem Server + Hetzner Storage-Box

---

## Schritt 10 — Smoke-Test + Übergabe

### 10.1 Funktions-Check
1. **Login** als kevin@kflow.systems → Dashboard sichtbar
2. **Tenant switchen** zwischen Berlin / Dresden / Schwerin
3. **Patient anlegen** mit Adresse → Map-Pin erscheint
4. **Mitarbeiter anlegen** → Pfleger-Setup-Mail kommt (oder Setup-Link)
5. **Pfleger einloggen** → `/me/heute`
6. **Termin erstellen** im Wizard → ENTWURF → freigegeben → erscheint beim Pfleger
7. **Ausfall melden** als Pfleger → Owner kriegt Inbox-Notif
8. **Excel-Export** auf MA-Detail
9. **/api/health** sollte alles grün zeigen
10. **Cron manuell triggern** und Logs checken

### 10.2 Domain + SSL
- `https://planung.alltagsbegleiter.de` öffnet automatisch (kein Warning)
- Zertifikat-Issuer: „Let's Encrypt"
- HSTS-Header im Response-Header sichtbar

### 10.3 Übergabe an Steffen
- Login-Daten + 2FA-Setup mit Steffen durchgehen
- Recovery-Key Steffen aufbewahren lassen
- Letzten Schritt: in **deinen Account** 2FA aktivieren

---

## Rollback-Strategie

Wenn ein Deploy in Probleme gerät:

### Schnell-Rollback (Dokploy)
1. In Dokploy → web-Service → Deployments-History
2. Vorigen erfolgreichen Build auswählen → „Redeploy"
3. ~30 Sek später ist alte Version wieder live

### Schema-Rollback
**Prisma kennt nur Forward-Migrations.** Wenn eine Migration kaputt ist:
1. Vom Backup restoren (Standard-Pfad — Daten gehen bis zum letzten Backup verloren)
2. Oder: manuelle SQL-Korrektur (bei Owner mit DB-Erfahrung; sonst riskant)

**Beste Vermeidung**: Migrationen vorher in Staging testen.

### Falls Postgres-Container crashed
```bash
docker compose -f compose.prod.yml restart postgres
# Volume bleibt erhalten, Daten sind nicht weg
```

Wenn Volume Probleme hat → Backup-Restore (siehe OPERATIONS.md).

---

## Geo-Stack Production

### Phase 1 (Initial-Deploy)
**Nominatim + OSRM Public Demos** — funktioniert für ~50 MA / 500 Patienten,
0 € Kosten, aber Fair-Use-Policy.

### Phase 2 (vor wirklichem produktivem Betrieb)
**Eigene Nominatim + OSRM auf Hetzner**:

```yaml
# compose.geo.yml (separater Stack)
services:
  nominatim:
    image: mediagis/nominatim:4.4
    environment:
      PBF_URL: https://download.geofabrik.de/europe/germany-latest.osm.pbf
    ports: ["8080:8080"]
    volumes:
      - nominatim-data:/var/lib/postgresql/14/main
    shm_size: 1g

  osrm:
    image: ghcr.io/project-osrm/osrm-backend:v5.27.1
    command: |
      sh -c "osrm-routed --algorithm mld /data/germany-latest.osrm"
    ports: ["5000:5000"]
    volumes:
      - osrm-data:/data
```

Initial-Import dauert für Deutschland ~1-2h. Danach läuft alles offline.

In `.env`:
```
OSRM_URL=https://osrm.alltagsbegleiter.de  # oder localhost:5000 wenn auf gleichem Server
NOMINATIM_URL=https://nominatim.alltagsbegleiter.de
```

(Anpassung in `@abp/core/geocode.ts` für NOMINATIM_URL ist Phase-2-TODO).

### Phase 3 (echtes ÖPNV)
**Google Maps Platform** ([siehe FEATURES.md → Geo-Stack](./FEATURES.md)):
```
GOOGLE_MAPS_API_KEY=AIzaxxx
```

CSP-Header in `next.config.ts` muss `maps.googleapis.com` whitelistet werden.

---

## Production-Checkliste vor Live-Gang

- [ ] Hetzner-Server provisioniert + Firewall
- [ ] DNS A-Record gesetzt + propagiert
- [ ] Dokploy installiert + Admin-User
- [ ] GitHub-Actions-Workflow lauffähig (Image-Build)
- [ ] Images gepusht (web + worker)
- [ ] Dokploy-Services angelegt + healthchecks grün
- [ ] **Crypto-Keys NEU generiert** (nicht aus Dev-.env!)
- [ ] Init-DB-SQL gemountet, DBs angelegt
- [ ] Migrations gelaufen (Registry + alle Tenants)
- [ ] Platform-Admin angelegt
- [ ] Tenants angelegt
- [ ] Erste OWNER-Memberships verteilt
- [ ] Cron-Trigger gesetzt (GitHub Actions oder cron-job.org)
- [ ] CRON_SECRET in GitHub-Secrets eingetragen
- [ ] Backup-Script auf dem Server installiert + Storage-Box konfiguriert
- [ ] Erstes Backup gefahren (manuell triggern + verifizieren)
- [ ] Restore-Test in separater DB (mind. einmal vor Live)
- [ ] Health-Endpoint angepingt
- [ ] Uptime-Monitor extern (betterstack/uptimerobot) eingerichtet
- [ ] HSTS-Header verifiziert (curl -I)
- [ ] HTTPS-Cert vom Browser akzeptiert (kein Warning)
- [ ] 2FA für Owner + Platform-Admin aktiviert
- [ ] Smoke-Test alle Rollen durch
- [ ] Resend-Domain verifiziert (SPF/DKIM grün)
- [ ] AVVs mit Hetzner + Google + Resend abgeschlossen
- [ ] Impressum + Datenschutz-Page live
