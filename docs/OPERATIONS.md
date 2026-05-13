# Betrieb · ab-planung

> Operativer Leitfaden: Cron-Jobs einrichten, Backups fahren, Worker-Status
> prüfen, Logs lesen, Health-Monitoring.

## Inhalt
- [Services im Überblick](#services-im-überblick)
- [Cron-Trigger einrichten](#cron-trigger-einrichten)
- [Postgres-Backup-Strategie](#postgres-backup-strategie)
- [Worker-Monitoring](#worker-monitoring)
- [Logs lesen](#logs-lesen)
- [Health-Endpoint](#health-endpoint)
- [Redis-Tasks](#redis-tasks)
- [Update + Migration im laufenden Betrieb](#update--migration-im-laufenden-betrieb)
- [Maintenance-Tasks](#maintenance-tasks)
- [Eskalations-Pfade](#eskalations-pfade)

---

## Services im Überblick

In Production laufen 4 Services (alle als Docker-Container via Dokploy):

| Service | Image | Verantwortung | Ports |
|---|---|---|---|
| `web` | `hub.sac.sh/ab-planung-web` | Next.js Standalone | 4100 |
| `worker` | `hub.sac.sh/ab-planung-worker` | BullMQ Geocoding | – |
| `postgres` | `postgres:16-alpine` | DB-Server | 5432 (intern) |
| `redis` | `redis:7-alpine` | Session + Queue | 6379 (intern) |

Plus extern:
- **Traefik** (Dokploy) — TLS-Terminierung, Routing nach Subdomain
- **External Cron** — pingt `/api/cron/*`-Endpoints (siehe unten)
- **Backup-Storage** — Hetzner Storage-Box oder S3-kompatibel

---

## Cron-Trigger einrichten

Das System hat 2 (bald mehr) Endpoints die regelmäßig angestoßen werden müssen.
Next.js selbst hat keinen Scheduler — wir nutzen einen externen Pinger.

### Endpoints

| Endpoint | Frequenz | Was er tut |
|---|---|---|
| `GET /api/cron/nightly-status?key=$CRON_SECRET` | täglich 02:00 lokal | Setzt vergangene `EINGEPLANT`-Termine auf `DURCHGEFUEHRT` |
| `GET /api/cron/geocode-backfill?key=$CRON_SECRET` | stündlich | Reiht Adressen ohne lat/lng in die Geocoding-Queue |

Beide brauchen das `CRON_SECRET` (entweder als Bearer-Header oder `?key=`-Query).

### Option 1: GitHub Actions (empfohlen — gratis, robust)

`.github/workflows/cron.yml`:

```yaml
name: Cron-Trigger
on:
  schedule:
    - cron: '0 2 * * *'    # nightly-status: täglich 02:00 UTC
    - cron: '15 * * * *'   # geocode-backfill: stündlich :15
  workflow_dispatch: {}    # manueller Test-Trigger
jobs:
  nightly-status:
    if: github.event.schedule == '0 2 * * *' || github.event_name == 'workflow_dispatch'
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl -sf -X GET \
            "https://planung.alltagsbegleiter.de/api/cron/nightly-status?key=$CRON_SECRET" \
            -H "User-Agent: gh-actions-cron"
        env:
          CRON_SECRET: ${{ secrets.CRON_SECRET }}

  geocode-backfill:
    if: github.event.schedule == '15 * * * *' || github.event_name == 'workflow_dispatch'
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl -sf -X GET \
            "https://planung.alltagsbegleiter.de/api/cron/geocode-backfill?key=$CRON_SECRET" \
            -H "User-Agent: gh-actions-cron"
        env:
          CRON_SECRET: ${{ secrets.CRON_SECRET }}
```

GitHub-Repo → **Settings → Secrets and variables → Actions** → `CRON_SECRET` hinterlegen.

### Option 2: cron-job.org (Web-UI, gratis)

1. Account auf [cron-job.org](https://cron-job.org)
2. Cronjob anlegen:
   - URL: `https://planung.alltagsbegleiter.de/api/cron/nightly-status?key=<DEIN_SECRET>`
   - Schedule: 02:00 daily
   - Notifications: bei Failure
3. Zweiten anlegen für `geocode-backfill`, stündlich

### Option 3: Hetzner-Server-Cron (für Self-Hosted ohne GitHub)

`/etc/cron.d/ab-planung`:
```cron
0 2 * * * root curl -sf "https://localhost:4100/api/cron/nightly-status?key=$(cat /etc/ab-planung/cron-secret)" >/dev/null
15 * * * * root curl -sf "https://localhost:4100/api/cron/geocode-backfill?key=$(cat /etc/ab-planung/cron-secret)" >/dev/null
```

### Cron-Verifikation
Nach Setup einmal manuell triggern:
```bash
curl -i "https://planung.alltagsbegleiter.de/api/cron/nightly-status?key=$CRON_SECRET"
# Erwartet: 200 + JSON {ok:true, totalUpdated:N, perTenant:[...]}
```

Bei Problemen:
- 401: Secret falsch
- 503: `CRON_SECRET` env nicht gesetzt im Container
- 500: schau in Web-Logs

---

## Postgres-Backup-Strategie

**Pflicht für Production** — bei DB-Korruption sonst Datenverlust!

### Was wir sichern
- `ab_planung_registry` (klein, kritisch — alle Accounts)
- `ab_planung_berlin`, `ab_planung_dresden`, `ab_planung_schwerin`, `ab_planung_musterstandort`

### Backup-Script

`/opt/ab-planung/backup.sh` (auf dem Server):
```bash
#!/bin/bash
set -euo pipefail

DATE=$(date +%Y-%m-%d_%H%M)
BACKUP_DIR=/var/backups/ab-planung
DBS=(ab_planung_registry ab_planung_berlin ab_planung_dresden ab_planung_schwerin ab_planung_musterstandort)
PGUSER=abp
PGHOST=localhost
PGPORT=5432
PGPASSWORD=$(cat /etc/ab-planung/db-password)

mkdir -p "$BACKUP_DIR"

for db in "${DBS[@]}"; do
  echo "Backing up $db..."
  pg_dump -h $PGHOST -p $PGPORT -U $PGUSER -d "$db" -F c -Z 9 \
    -f "$BACKUP_DIR/${db}_${DATE}.dump"
done

# Sync zu Hetzner Storage-Box (per rsync via SSH)
rsync -avz --delete \
  -e "ssh -i /root/.ssh/storage-box -p 23" \
  "$BACKUP_DIR/" \
  u123456@u123456.your-storagebox.de:/backups/ab-planung/

# Retention: lokal 7 Tage, remote 30 Tage
find "$BACKUP_DIR" -name "*.dump" -mtime +7 -delete
ssh -i /root/.ssh/storage-box -p 23 u123456@u123456.your-storagebox.de \
  "find /home/backups/ab-planung -name '*.dump' -mtime +30 -delete"

echo "Backup complete: $DATE"
```

### Cron auf dem Server

`/etc/cron.d/ab-planung-backup`:
```cron
0 3 * * * root /opt/ab-planung/backup.sh >> /var/log/ab-planung-backup.log 2>&1
```

Täglich 03:00 — eine Stunde NACH Nightly-Status-Cron (damit der DB-Zustand stabil ist).

### Restore-Test (1x pro Quartal verpflichtend)
```bash
# Backup-File holen
scp -P 23 u123456@u123456.your-storagebox.de:/backups/ab-planung/ab_planung_registry_2026-05-13_0300.dump /tmp/

# Test-DB anlegen
docker exec abp-postgres psql -U abp -c "CREATE DATABASE ab_planung_registry_test_restore;"

# Restore
docker exec -i abp-postgres pg_restore -U abp -d ab_planung_registry_test_restore < /tmp/ab_planung_registry_2026-05-13_0300.dump

# Verify
docker exec abp-postgres psql -U abp -d ab_planung_registry_test_restore -c "SELECT COUNT(*) FROM global_users;"

# Aufräumen
docker exec abp-postgres psql -U abp -c "DROP DATABASE ab_planung_registry_test_restore;"
```

### Encryption-Key separat backuppen!
**WICHTIG**: Der `ENCRYPTION_KEY` ist NICHT im DB-Dump. Wenn der Server stirbt und der Key weg ist, sind alle pgcrypto-verschlüsselten Felder (Telefon, Geburtsdatum, Versicherten-Nr, TOTP-Secrets) **unwiederherstellbar**.

**Empfehlung**:
- Key auf Owner-Hardware-Stick + Passwort-Manager (1Password, Bitwarden)
- Optional: einen Schritt weiter mit Shamir Secret Sharing (3-of-5 Trustees)

---

## Worker-Monitoring

### Health-Check im Container
Worker hat keinen eigenen HTTP-Endpoint. Health = Prozess läuft.

```bash
docker ps | grep abp-worker     # Prozess läuft?
docker logs abp-worker --tail 50    # Aktuelle Logs
```

Erwartete Log-Ausgabe beim Start:
```
{"level":30,"msg":"abp-worker started; waiting for jobs","queues":["geocoding","scoring","overload"]}
```

### Queue-Status via Redis prüfen
```bash
docker exec abp-redis redis-cli
> KEYS bull:abp.geocoding:*
> LLEN bull:abp.geocoding:wait     # wartende Jobs
> LLEN bull:abp.geocoding:failed   # fehlgeschlagene
```

### Was wenn Jobs failen
- Logs lesen — z.B. „nominatim 503"
- Bei systematischem Fehler: Worker neu starten → versucht 3× mit Backoff
- `failed`-Queue manuell purgen:
  ```bash
  docker exec abp-redis redis-cli DEL bull:abp.geocoding:failed
  ```
- Backfill-Cron holt nach 1h alles nach

---

## Logs lesen

### Web
```bash
docker logs abp-web --tail 100 -f
```

Pino-Format (JSON). Wichtige Felder:
- `level`: 30=info, 40=warn, 50=error
- `msg`: Klartext
- `req`: Request-Daten (Pino-Redaction filtert sensible Felder!)

### Worker
```bash
docker logs abp-worker --tail 100 -f
```

Format gleich. Bei Geocoding-Erfolg: `{"msg":"geocode: updated", "lat":..., "lng":...}`

### Postgres
```bash
docker logs abp-postgres --tail 100 -f
```

Slow-Queries werden geloggt (Schwelle 200ms default).

### Audit-Log (in der App)
- `/audit` für Tenant-spezifische Aktionen
- Direkt-Query gegen Registry-DB: `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`

---

## Health-Endpoint

`GET /api/health` (kein Auth, public)

Antwort `200 OK`:
```json
{
  "status": "ok",
  "ts": "2026-05-13T15:42:31Z",
  "checks": {
    "postgres": "ok",
    "redis": "ok"
  }
}
```

Antwort `503` wenn Postgres oder Redis nicht erreichbar.

### Externe Uptime-Monitoring
Empfehlung: [betterstack.com](https://betterstack.com) oder [uptimerobot.com](https://uptimerobot.com), Free-Tier:
- Check `https://planung.alltagsbegleiter.de/api/health` alle 5 min
- Bei `status != "ok"` → SMS/E-Mail an Owner

---

## Redis-Tasks

### Verbindung testen
```bash
docker exec abp-redis redis-cli PING
# → PONG
```

### Sessions zählen
```bash
docker exec abp-redis redis-cli --pattern "sid:*" | wc -l
```

### Eine spezifische Session inspizieren
```bash
docker exec abp-redis redis-cli GET sid:<opaque-id>
```

### Alle Rate-Limit-Counter clearen (nach Test)
```bash
docker exec abp-redis redis-cli --pattern "rl:*" | xargs redis-cli DEL
docker exec abp-redis redis-cli --pattern "lockout:*" | xargs redis-cli DEL
```

### Komplett wipen (Achtung — auch Sessions weg)
```bash
docker exec abp-redis redis-cli FLUSHALL
```

---

## Update + Migration im laufenden Betrieb

### Schema-Migration (Zero-Downtime)

1. **Vorbereitung**: neue Spalten **immer** als `NULLABLE`, nie `NOT NULL` ohne Default
2. Migration committen + Push
3. CI baut neues Image
4. Dokploy deployed → alte + neue Pods kurz parallel
5. Migration läuft beim Container-Start (`prisma migrate deploy`)
6. Alte Pods bekommen kurz noch Requests, lesen aber das neue Schema → muss kompatibel sein

### Wenn doch Downtime nötig (z.B. großer Index-Build)
1. Maintenance-Page auf Traefik aktivieren (eigene Route)
2. App-Container stoppen
3. Migration laufen lassen
4. Container starten
5. Maintenance-Page deaktivieren

---

## Maintenance-Tasks

### Quartal — Restore-Test
Siehe „Postgres-Backup-Strategie".

### Monatlich — Dependency-Updates
```bash
pnpm outdated -r
pnpm update --interactive --recursive
pnpm typecheck && pnpm build && pnpm test
```

Sicherheits-Patches sofort, Major-Versions auf separatem Branch testen.

### Monatlich — Audit-Log-Cleanup
Phase-2-Cron, manuell bis dahin:
```sql
DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '10 years';
```

### Jährlich — Encryption-Key-Rotation
Ist Phase-2-TODO. Wenn ihr's macht: ein Skript reduziert + verschlüsselt alle pgcrypto-Spalten mit neuem Key. Komplex — vorher gründlich planen + Backup.

---

## Eskalations-Pfade

### Server reagiert nicht
1. Health-Endpoint pingen
2. SSH → `docker ps` checken
3. `docker logs abp-web --tail 200`
4. Falls Postgres down: `docker compose restart postgres`
5. Falls alles tot: `docker compose up -d`

### Daten-Korruption / falsche Daten
1. **NIE direkt in der Produktiv-DB rumändern!**
2. Backup checken (vorhanden, neu genug?)
3. Bei kleinen Problemen: Audit-Log anschauen, Patch-Migration schreiben, normal deployen
4. Bei großen: Maintenance-Modus + Backup-Restore + Forensik

### Verdächtige Anmelde-Aktivität
1. `/audit` → Filter `action=USER_LOGIN_FAILED` letzte 24h
2. Hohe Fail-Quote pro IP → IP in Cloudflare/Traefik blocken
3. Konkretes Konto: `/admin/users` → Account temporär deaktivieren

### E-Mail-Versand kommt nicht an
1. Resend-Dashboard checken → wurde Mail abgeschickt? Status?
2. SPF/DKIM in DNS — Resend zeigt im Dashboard ob alles passt
3. Spam-Ordner-Check
4. Fallback-Plan: Setup-Link aus Audit-Log holen und manuell per WhatsApp weiterleiten

### Geocoding hat ständig „no-result"
1. Nominatim Public Demo könnte rate-limited haben
2. Eigenen Nominatim aufsetzen (Phase-2-TODO) oder Google Maps Platform aktivieren
3. Bei Adress-Tippfehler vom User: in Patient-Detail manuell korrigieren

---

## Konfiguration auf einen Blick

| Wert | Default | Anpassen wenn |
|---|---|---|
| Login-Lockout-Schwelle | 5 Versuche / 15 min | viele Falsch-Logins durch valide User → höher |
| Rate-Limit pro IP | 20/15 min | viele User hinter einem NAT (Pflegeheim?) → höher |
| Session-TTL | 12 h | Compliance-Anforderung |
| Setup-Token-TTL | 7 Tage | User sollen schneller reagieren → kürzer |
| Reset-Token-TTL | 1 Stunde | |
| Geocoding-Sync-Timeout | 4 s | Nominatim langsam → höher (max 10 s sinnvoll) |
| Worker-Concurrency Geocoding | 1 | Nominatim-Rate-Limit, nie höher! |
| DistanceCache-TTL | 90 Tage | Strecken ändern sich selten |
| Audit-Retention | 10 Jahre | Pflicht |
