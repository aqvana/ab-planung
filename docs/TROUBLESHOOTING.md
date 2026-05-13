# Troubleshooting · ab-planung

> Bekannte Probleme + Rezepte. Hier nach Symptom suchen, nicht durch's
> ganze Repo wühlen.

## Inhalt
- [Lokale Entwicklung](#lokale-entwicklung)
- [Datenbank](#datenbank)
- [Auth / Login](#auth--login)
- [Geocoding / Karten](#geocoding--karten)
- [Worker / Queue](#worker--queue)
- [Mail-Versand](#mail-versand)
- [Production](#production)
- [Build / Typecheck](#build--typecheck)
- [Performance](#performance)

---

## Lokale Entwicklung

### „Port 4100 already in use" beim `pnpm dev`
Anderer Prozess hält den Port. Auf Windows:
```bash
netstat -ano | grep 4100 | grep ABH
taskkill //PID <pid> //F
```
Auf Mac/Linux:
```bash
lsof -i :4100
kill -9 <pid>
```

### „Cannot find module '@prisma/client'"
Prisma-Clients wurden nicht generiert:
```bash
pnpm --filter @abp/prisma-registry exec prisma generate
pnpm --filter @abp/prisma-tenant exec prisma generate
```
Oder einmal `pnpm install` neu (das triggert `postinstall` der Prisma-Pakete).

### „Cannot find module bip39" / andere Workspace-Probleme
```bash
rm -rf node_modules apps/*/node_modules packages/*/node_modules
pnpm install
```

### Dev-Server reagiert nicht mehr nach Edit
Hot-Reload manchmal stuck. `Strg+C` → `pnpm dev`. Falls noch problematisch:
```bash
rm -rf apps/web/.next apps/web/tsconfig.tsbuildinfo
pnpm dev
```

### „Internal Server Error" im Browser nach Edit
Schau in den Terminal-Output von `pnpm dev` — meist steht da der echte Stack-Trace. Bei Next.js-Compile-Fehlern: Edit checken, oft Syntax-Fehler in JSX.

### Worker startet aber tut nichts
Check Redis-Connection:
```bash
docker exec abp-redis redis-cli PING   # erwartet: PONG
```
Wenn Redis tot:
```bash
pnpm db:up
```

---

## Datenbank

### „Can't reach database server at localhost:5432"
Docker läuft nicht oder Postgres-Container ist down.
```bash
docker ps              # Status checken
docker compose -f docker/compose.dev.yml up -d
```

Wenn `docker ps` selbst nicht antwortet → Docker Desktop starten.

### Migration schlägt fehl
```
Error: P1001: Can't reach database server
```
DB ist nicht up. Siehe oben.

```
Error: P3009: migrate found failed migrations
```
Eine vorige Migration ist halb durchgelaufen. Im Dev-Modus:
```bash
docker exec abp-postgres psql -U abp -d ab_planung_<tenant> \
  -c "DELETE FROM _prisma_migrations WHERE finished_at IS NULL;"
```
Dann Migration neu starten.

In Production: **NICHT** löschen. Stattdessen Backup-Restore + Forensik.

### Tenant existiert nicht / kann nicht gewechselt werden
```bash
docker exec abp-postgres psql -U abp -d ab_planung_registry \
  -c "SELECT slug, name, status FROM tenants;"
```
Wenn leer → Tenants erst via CLI anlegen:
```bash
pnpm ab-planung tenant:create --slug=berlin --name=Berlin --bundesland=BE
```

### Patient/MA wurde angelegt aber lat/lng ist null
Geocoding hat nicht geklappt (Nominatim langsam oder offline). Backfill-Cron läuft stündlich. Manuell anstoßen:
```bash
curl "http://localhost:4100/api/cron/geocode-backfill?key=$CRON_SECRET"
```
Falls weiterhin null: Adresse ist evtl. nicht in OpenStreetMap zu finden — Owner muss manuell anpassen oder Phase-2-Google aktivieren.

### „Encryption-Key invalid" oder „decryption failed"
Der `ENCRYPTION_KEY` in `.env` hat sich geändert ggü. dem, mit dem die Daten verschlüsselt wurden. **Niemals rotieren** ohne explizites Migrations-Script (Phase-2-TODO).

In Dev: `pnpm db:reset` wirft alle Daten weg und du startest mit dem neuen Key frisch.

---

## Auth / Login

### „E-Mail oder Passwort falsch" bei eindeutig korrekten Credentials
- Cache-Problem im Browser? → Inkognito-Tab probieren
- Lockout aktiv? → 15 min warten oder Redis-Cleanup:
  ```bash
  docker exec abp-redis redis-cli DEL "lockout:<email>"
  ```
- 2FA aktiviert aber Code falsch? → Authenticator-App neu syncen (manche Authenticator haben falsche Uhrzeit)

### „Konto vorübergehend gesperrt"
Nach 5 Fehl-Logins → 15 min Lockout. Beheben:
```bash
docker exec abp-redis redis-cli DEL "lockout:<email>"
```
Oder warten.

### „2FA-Code wird nicht akzeptiert"
- Server- und Phone-Uhrzeit nicht synchron → NTP auf Server checken
- TOTP-Secret falsch in DB → 2FA deaktivieren + neu einrichten

### Recovery-Key wird nicht akzeptiert
- Wörter alle klein schreiben, kein Trailing-Spaces
- Wurde der Recovery-Key bereits einmal benutzt? Nach Verwendung wird er invalidiert (Sicherheitsfeature). User muss neuen erzeugen.

### Pfleger kann nichts sehen / leeres `/me/heute`
- Sind ihm Termine zugewiesen? Owner-Check
- Sind die Termine `EINGEPLANT`? (ENTWURF sind unsichtbar für Pfleger)
- Mitarbeiter-Eintrag verlinkt mit dem GlobalUser? `mitarbeiter.globalUserId` ist nicht null?

### Setup-Link funktioniert nicht
- Token abgelaufen (>7 Tage)? Owner muss „Einladung erneut senden"
- Token bereits verwendet? Single-Use, neue anfordern
- URL korrekt? Sollte `https://<host>/setup/<long-hex-token>` sein

---

## Geocoding / Karten

### Karte ist leer / kein Pin
- Patient hat keine lat/lng? Status checken in `/patienten/<id>`-Detail
- Geocoding-Worker läuft? `docker logs abp-worker`
- Backfill manuell: `curl ".../api/cron/geocode-backfill?key=..."`

### Wegzeiten sind unrealistisch (alle 1 Min)
OSRM Public Demo ist down oder rate-limited → Haversine-Fallback greift (gerade Linie + Pauschal-Geschwindigkeit). Im Production-Setup eigenen OSRM-Server aufsetzen (siehe DEPLOYMENT.md → Geo-Stack Production).

### ÖPNV-Wegzeiten sind viel zu kurz
Aktuelle Implementierung nutzt OSRM `cycling`-Profil als Approximation (Phase 1). Für echtes ÖPNV-Routing → Google Maps Platform mit `TRANSIT`-Mode aktivieren (Phase 2).

### Leaflet-Karte rendert nicht
- Console-Error im Browser? Wahrscheinlich CSP-Header blockiert OSM-Tiles
- Prüfen: `Content-Security-Policy` Response-Header → `img-src` muss `*.tile.openstreetmap.org` enthalten

---

## Worker / Queue

### Worker startet nicht
- Postgres + Redis online?
- `ENCRYPTION_KEY` in worker-env gesetzt?
- Logs: `docker logs abp-worker --tail 50`

### Geocoding-Jobs stauen sich
Nominatim wird gedrosselt (Rate-Limit 1.1 s zwischen Calls). Bei 100+ wartenden Jobs:
- Akzeptieren — Worker arbeitet sie ab (1 pro Sekunde)
- Oder: eigenen Nominatim aufsetzen (kein Rate-Limit)

```bash
# Status checken
docker exec abp-redis redis-cli LLEN bull:abp.geocoding:wait
docker exec abp-redis redis-cli LLEN bull:abp.geocoding:active
docker exec abp-redis redis-cli LLEN bull:abp.geocoding:failed
```

### Failed-Queue füllt sich
Schau in die failed jobs:
```bash
docker exec abp-redis redis-cli LRANGE bull:abp.geocoding:failed 0 5
```
Bei spezifischem Fehler (z.B. „nominatim 503") → Adresse manuell prüfen.

Failed komplett purgen:
```bash
docker exec abp-redis redis-cli DEL bull:abp.geocoding:failed
```
Backfill-Cron holt's beim nächsten Lauf wieder rein.

---

## Mail-Versand

### Mails kommen nicht an
1. **`RESEND_API_KEY` gesetzt?** Falls nein → Mail-Versand ist disabled, Setup-Link erscheint im UI zum Kopieren
2. **Resend-Dashboard checken** → Logs → wurde überhaupt etwas geschickt?
3. **Spam-Ordner** des Empfängers
4. **SPF/DKIM/DMARC** in deiner Domain konfiguriert? Resend zeigt im Dashboard ob alles passt
5. **Absender-Domain verifiziert?** Anfangs läuft alles über `onboarding@resend.dev` — wenn du `planung@alltagsbegleiter.de` willst, musst du die Domain in Resend hinzufügen + DNS-Einträge setzen

### „RESEND_API_KEY invalid"
Key wurde gelöscht/rotiert. Neuen in Resend-Dashboard erzeugen + `.env` updaten.

### Setup-Link in UI erscheint nicht
- War das **erstmalige** Anlegen des Pfleger-Accounts? Setup-Link wird nur dann gezeigt
- Bei „Einladung erneut senden": Link erscheint dann auch (alte Tokens werden invalidiert)
- Browser-Reload + URL-Param `?setup-link=...` muss da sein

---

## Production

### Health-Endpoint zeigt „unhealthy"
Schau in die JSON-Response:
```json
{ "status": "unhealthy", "checks": { "postgres": "timeout", "redis": "ok" }}
```
→ Postgres ist down oder überlastet.

```bash
ssh root@<server>
docker ps                          # Status
docker logs abp-postgres --tail 50
docker compose restart postgres
```

### „502 Bad Gateway" / „Application failed to respond"
- Web-Container down: `docker logs abp-web --tail 100`
- Crash beim Start? Häufige Ursachen:
  - Env-Var fehlt (z.B. ENCRYPTION_KEY) → Zod-Error im Log sichtbar
  - DB-Verbindung schlägt fehl
  - Out-of-Memory (Container zu klein)

### Let's Encrypt-Zertifikat erneuert sich nicht
Dokploy/Traefik macht das normalerweise automatisch. Check:
```bash
docker logs traefik --tail 100 | grep -i cert
```
Bei Problemen: DNS A-Record korrekt? Port 80 offen? Domain noch nicht woanders registriert?

### Cron läuft nicht
- GitHub-Action: Logs in `.github/actions/runs` checken
- CRON_SECRET in GitHub-Secrets gesetzt?
- Endpoint erreichbar: `curl -i ".../api/cron/nightly-status?key=..."` von außerhalb

---

## Build / Typecheck

### Typecheck schlägt fehl auf `Uint8Array<ArrayBufferLike>`
Bekannter TypeScript-5.7-Strictness-Issue mit Prisma `Bytes`-Typen. Workaround:
```ts
function bufToUint8(buf: Buffer): Uint8Array<ArrayBuffer> {
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}
```

### Build schlägt fehl mit „Cannot find module for page X"
Wahrscheinlich Cache-Problem nach Page-Löschung:
```bash
rm -rf apps/web/.next apps/web/tsconfig.tsbuildinfo
pnpm build
```

### `pnpm test` schlägt unerwartet fehl
- Snapshot veraltet? → `pnpm test --update`
- Crypto-Tests scheitern? → `ENCRYPTION_KEY` für Tests ist hardcoded — wenn jemand das Test-File geändert hat, prüfen

---

## Performance

### Termin-Wizard-Bulk-Vorschlag dauert >10 Sek
Auto-Background-Analyser läuft parallel → Last addiert sich. Mitarbeiter-Zahl pro Tenant: bei 50+ MA mit Hard-Filter-Check rechnet das System ~30 Sek. Phase-2-Optimierung: Distance-Cache aktivieren.

### Dashboard langsam zu laden
- N+1-Risiko in Klärungs-Queue-Card?
- DB-Index? `EXPLAIN ANALYZE` auf den langsamen Query
- Redis-Cache für aggregierte Dashboard-Daten (Phase 2)

### Karten-Page hängt
- Bei 30+ MA-Touren gleichzeitig: Leaflet rendert viele Polylines → Browser-Hang
- Lösung: Toggle „nur ein MA anzeigen" oder weniger Touren auf einmal
- Phase 3: virtuelle Layer-Rendering

### Worker arbeitet super langsam
Nominatim-Rate-Limit ist 1.1 s pro Call. Bei 100 Patienten initial: ~2 Min. Kein Bug.

---

## Sicherheits-Hinweise

### Verdächtige Login-Aktivität
- `/audit` → Filter `action=USER_LOGIN_FAILED` letzte 24h
- Hohe Frequenz pro IP → wahrscheinlich Bot-Brute-Force
- IP blocken in Traefik (oder Cloudflare wenn vorhanden)
- Bei Verdacht auf kompromittierte Credentials: Admin-Force-Reset

### Daten-Diebstahl-Verdacht
1. Service runterfahren (Maintenance-Modus)
2. AuditLog der letzten 7 Tage exportieren + sichern
3. Backups untersuchen — letzter saubere Stand vor Vorfall
4. DSB einschalten (DSGVO 72h-Meldepflicht!)
5. Forensik durchführen lassen (extern empfohlen)
6. Betroffene benachrichtigen wenn Risiko (Art. 34 DSGVO)
7. Audit-Bericht für Aufsichtsbehörde

---

## Wer hilft mir?

| Problem | Anlaufstelle |
|---|---|
| Lokale Entwicklung | [SETUP.md](./SETUP.md) + GitHub Issues |
| Hosting / Server | Hetzner Support |
| Mail | Resend Support |
| DB-Probleme | erst [TROUBLESHOOTING.md → Datenbank](#datenbank), dann Maintainer (Ben) |
| Datenschutz | DSB / Anwalt |
| Pflegekassen-Audit | DSB + Pflegeverband |
| Sicherheits-Vorfall | DSB + Sicherheitsdienstleister + Polizei (je nach Schwere) |

---

## Bekannte Limitationen (kein Bug, by Design)

- **ÖPNV-Wegzeiten sind Schätzung** (Fahrrad-Profil als Stellvertreter, bis Google-Integration Phase 2)
- **Mail-Versand abhängig von Resend** — wenn Service down, keine Mails (Setup-Link-Fallback funktioniert weiter)
- **Sessions sind nicht zwischen Server-Neustarts persistent**, wenn Redis flushed wird → User müssen neu anmelden
- **Audit-Retention läuft nicht automatisch** (Phase-2-Cron) → manuelle Cleanups
- **Kein Self-Service-Passwort-Change** in `/settings/security` (Phase-2) — User muss `/forgot-password` + Recovery-Key nutzen
