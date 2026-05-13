# Security · ab-planung

> Wie ab-planung Pflegekassen-relevante Daten schützt. PII, Auth, RBAC,
> Audit, Härtung gegen OWASP Top 10.

## Inhalt
- [Bedrohungs-Modell](#bedrohungs-modell)
- [Authentifizierung](#authentifizierung)
- [2FA](#zwei-faktor-authentifizierung)
- [Passwort-Reset](#passwort-reset)
- [Autorisierung (RBAC)](#autorisierung-rbac)
- [PII-Verschlüsselung](#pii-verschlüsselung)
- [Rate-Limiting + Lockout](#rate-limiting--lockout)
- [Audit-Log](#audit-log)
- [Security-Headers](#security-headers)
- [Multi-Mandant-Isolation](#multi-mandant-isolation)
- [Cron-Endpunkt-Schutz](#cron-endpunkt-schutz)
- [OWASP-Mapping](#owasp-top-10-mapping)

---

## Bedrohungs-Modell

**Schützenswerte Assets** (DSGVO + Pflegekassen-Compliance):
1. **Patient-Stammdaten** (Name + Adresse + Telefon + Versicherten-Nr + Geburtsdatum + Pflegegrad)
2. **Termin-Daten** (wer wann wo)
3. **Mitarbeiter-Daten** (auch PII)
4. **Auth-Credentials** (Passwörter, 2FA-Secrets, Recovery-Keys)

**Wahrscheinliche Angreifer-Profile**:
- Externe Web-Angriffe (Brute-Force, XSS, SQL-Injection, CSRF)
- Phishing → kompromittiertes Passwort eines Owners/Planers
- Insider-Threat (Pfleger sieht Daten anderer Pfleger)
- DB-Diebstahl (Backup-File, Volume-Klau)

**Bewusst NICHT im Threat-Model**:
- Nation-State / APT-Level-Angreifer
- Physical Access auf den Server (Hetzner = vertrauenswürdig)

---

## Authentifizierung

### Passwort-Hashing
**Argon2id** mit folgenden Parametern (Code: [`lib/auth/password.ts`](../apps/web/src/lib/auth/password.ts)):
```ts
type: argon2.argon2id,
timeCost: 3,
memoryCost: 1 << 16,   // 64 MB
parallelism: 1,
hashLength: 32,
```

Diese Parameter brauchen ~100 ms pro Verify → ausreichend Brute-Force-Schutz.

### Session-Management
- **Cookie-Name**: `abp-session`
- **JWT** (HS256) enthält **nur** `{ sub: globalUserId, sid: opaqueSessionId }`
- Echte Session-Daten (User-Profil, Tenant, Rollen, `pending2fa`) liegen in **Redis** unter `sid:<opaqueId>`
- **TTL**: 12 Stunden
- **Cookie-Flags**: `httpOnly` + `SameSite=Lax` + `Secure` (in Prod)

**Warum nicht Session im JWT?**
Logout muss serverseitig den Session-Eintrag entfernen können (revoke). Bei reinen JWT-Sessions ginge das nur mit Blacklist — überkomplex. Hier: Cookie hat nur ID, echte Daten in Redis → Logout = Redis-DEL.

### Login-Flow
1. POST `/api/auth/login` (Email + Passwort)
2. Rate-Limit-Check (Redis-Sliding-Window)
3. Lockout-Check (5 Fehlversuche / 15 min → Account-Sperre)
4. Dummy-Argon2-Verify wenn User nicht existiert (Timing-Attack-Schutz, verhindert User-Enumeration)
5. Bei `totpEnabled=true`: `pending2fa`-Session ausstellen + Redirect zu `/login/2fa`
6. Bei Erfolg: volle Session + Audit-Log-Eintrag

Code: [`apps/web/src/app/api/auth/login/route.ts`](../apps/web/src/app/api/auth/login/route.ts)

---

## Zwei-Faktor-Authentifizierung

### TOTP (Time-based One-Time Password)
- Lib: `otpauth` v9 (RFC 6238)
- Algorithmus: SHA1 (Standard für Authenticator-Apps)
- Stellen: 6
- Periode: 30 Sekunden
- Toleranz: ±1 Period (für Uhrenabweichung)

### Backup-Codes
- 10 Codes à 8 Zeichen (Format `XXXX-XXXX`)
- Alphabet **ohne Verwechslungs-Zeichen** (`0`/`O`/`1`/`I` raus)
- Single-Use, scrypt-gehashed in DB
- Bei Verbrauch: aus der Liste entfernt
- Owner kann jederzeit neue 10 erzeugen → alte werden ungültig

### Recovery-Key
- 12 BIP39-Wörter (kein-Hex, leichter zu schreiben)
- Wird beim **Setup einmalig** angezeigt
- In DB nur als Argon2-Hash, AES-verschlüsselt
- Kann das Passwort komplett ersetzen — funktioniert **auch ohne Mail-Versand**

### 2FA-Setup-Flow
```
/settings/security → "2FA einrichten"
1. Backend: TOTP-Secret generieren, encrypted speichern
2. QR-Code rendern (qrcode-Lib client-side)
3. User scannt mit Authenticator
4. User tippt aktuellen 6-stelligen Code
5. Server verifiziert → totpEnabled=true setzen
6. 10 Backup-Codes generieren, einmalig zeigen
```

### 2FA-Login-Challenge
Nach Passwort-Verify mit `totpEnabled=true`:
```
pending2fa-Cookie → /login/2fa
User wählt: TOTP-Code (6-stellig) ODER Backup-Code
Server verifiziert → volle Session
```

**Hardening**: Pending-2FA-Sessions dürfen NUR die Challenge-Page + Logout sehen.
Guard-Code in `lib/auth/guards.ts`:
```ts
if (s.pending2fa) redirect("/login/2fa");
```

---

## Passwort-Reset

3 parallele Wege — jeder einzeln ausreichend:

### Weg 1 — Email-Link (Standard)
- `/forgot-password` → E-Mail eingeben
- Server: bei existierendem User: ResetToken (1 h gültig) + Mail-Versand
- Bei unbekannter Mail: **silent success** — kein User-Enumeration
- Rate-Limit: max 3 aktive Tokens pro User
- Link `/reset/<token>` → neues Passwort setzen → Token wird `usedAt` gemarkt

### Weg 2 — Recovery-Key (Self-Service ohne Mail)
- `/forgot-password?tab=recovery` → E-Mail + 12 Wörter + neues Passwort
- Server: verifiziert Recovery-Key (Argon2 + AES-Unwrap)
- Konstante Verify-Zeit: Dummy-Verify wenn User nicht existiert
- Erfolg → Passwort gesetzt + **Recovery-Key invalidiert** (User muss neuen erzeugen in /settings/security)

### Weg 3 — Admin-Force-Reset
- Owner / Platform-Admin in `/admin/users`
- Setzt Temp-Passwort, das beim ersten Login geändert werden muss
- (Force-Change-Logik noch TODO — Endpoint existiert, UI fehlt)

---

## Autorisierung (RBAC)

### Rollen-Hierarchie
- **Platform-Admin** (`isPlatformAdmin=true` am GlobalUser)
  - Cross-Tenant-Sicht (`/admin/global`)
  - Tenant-Verwaltung, User-Verwaltung
- **OWNER** (pro Tenant)
  - Vollzugriff inkl. Stammdaten-Pflege, Settings, Audit
  - Team einladen
- **PLANER** (pro Tenant)
  - Kann Termine planen + Patienten lesen
  - Kein Settings-Zugriff (außer Archiv)
- **PFLEGER** (pro Tenant)
  - Nur `/me/*` — eigene Termine, Ausfall melden, Notizen
  - Kann fremde Patient-Daten **nicht** sehen

### Guard-Pattern
Code: [`lib/auth/guards.ts`](../apps/web/src/lib/auth/guards.ts)

```ts
// Pflicht-Login
await requireSession();

// Pflicht-Login + Mitgliedschaft im aktiven Tenant
await requireTenantContext();

// + spezifische Rolle
await requireTenantContext(["OWNER", "PLANER"]);
```

Jede Page + jede API-Route + jede Server-Action ruft eines dieser Guards auf.
**Pfleger werden bei Falsch-Nav** automatisch auf `/me/heute` umgeleitet.

### Pfleger-Härtung
- `/me/heute` + `/me/woche` filtern hart auf `mitarbeiterId = ma.id` + `status IN ["EINGEPLANT", "DURCHGEFUEHRT", "AUSFALL"]`
- `/me/termin/[id]` prüft `loadTerminWithAccess` zusätzlich
- ENTWURF-Termine sind für Pfleger **unsichtbar**
- Telefon-Decrypt passiert nur in `/me/*`-Pfaden für eigene Termine

---

## PII-Verschlüsselung

### Was wird verschlüsselt
| Tabelle | Spalte | Inhalt |
|---|---|---|
| `Patient` | `geburtsdatumEnc` | YYYY-MM-DD |
| `Patient` | `telefonEnc` | Telefonnummer |
| `Patient` | `versichertennummerEnc` | Krankenversicherten-Nr |
| `Mitarbeiter` | `telefonEnc` | Telefonnummer |
| `GlobalUser` | `totpSecretEnc` | TOTP-Secret (Base32) |
| `GlobalUser` | `backupCodesEnc` | JSON-Array der Backup-Code-Hashes |
| `GlobalUser` | `recoveryKeyWrapped` | Argon2-Hash des Recovery-Keys |
| `Tenant` | `dbUrlEnc` | Postgres-Connection-String |

### Algorithmus
**AES-256-GCM** via `pgcrypto`-Wrapper in [`@abp/core/crypto.ts`](../packages/core/src/crypto.ts).

Format der gespeicherten Bytes:
```
[12 Byte IV] [Ciphertext] [16 Byte Auth-Tag]
```

### Master-Key
- `ENCRYPTION_KEY` env (64 Hex-Zeichen = 32 Byte)
- Wird beim App-Start einmal mit `loadKey()` validiert + gecached
- **Key-Rotation**: aktuell nicht implementiert — Phase-3-TODO. Ein Rotations-Schritt würde alle encrypted Bytes neu wrappen (Skript-basiert).

### Entschlüsselung-Pfade
- Server-Side **nur** beim Anzeigen in legitimen Kontexten:
  - Patient-Detail-Page (Owner/Planer)
  - Pfleger-`/me/termin/[id]` (nur eigene Termine)
  - Excel-Export schreibt **keine** verschlüsselten Felder rein (bewusste PII-Reduktion)

---

## Rate-Limiting + Lockout

### Login-Rate-Limit
**Redis Sliding-Window** (Code: `lib/rate-limit.ts`):
- Pro **IP**: 20 Versuche / 15 Minuten
- Pro **E-Mail**: 5 Versuche / 15 Minuten
- Bei Überschreitung → 429

### Account-Lockout
- Nach 5 Fehl-Logins → Account für 15 Minuten gesperrt
- Status bleibt `ACTIVE`, aber Login-Endpoint lehnt ab
- Counter wird bei erfolgreichem Login + bei Password-Reset gecleared

### Reset-Request-Rate-Limit
- Max 3 aktive Reset-Tokens pro User → kein Spam möglich

### Bypass für E2E-Tests
- Optional via `RATELIMIT_BYPASS_USER` + `RATELIMIT_BYPASS_PASS` env
- Basic-Auth-Header umgeht Rate-Limit
- **Nie in Production aktivieren!**

---

## Audit-Log

### Was wird geloggt
Jede mutierende Aktion + alle Auth-Events. Konkret:
- Login (success / fail) + 2FA-Verify / Backup-Code-Used / Recovery-Used
- Account-Lockout
- 2FA enable/disable
- Passwort-Reset (requested / completed)
- Patient CRUD + Status-Wechsel + Archivierung
- Mitarbeiter CRUD + Status + Blockung + Archivierung
- Termin: zugewiesen, freigegeben (auch bulk), verschoben, Wiedervorlage, storniert, archiviert, Ausfall gemeldet, Notiz hinzugefügt, analysiert
- Serie erstellt
- Scoring-Config geändert
- Quali / Anstellungsart CRUD
- Team-Invite + Remove

### Struktur
```ts
{
  globalUserId: string,
  tenantId: string | null,    // null = Platform-Aktion
  action: AuditAction,         // Enum mit ~50 Werten
  entityType: string?,
  entityId: string?,
  ip: string?,
  userAgent: string?,
  metadata: Json,              // event-spezifische Daten
  createdAt: DateTime,
}
```

### Auswertung
- Owner-Sicht: `/audit` (Tabelle mit Filter)
- Platform-Admin: `/admin/global` (Cross-Tenant)
- Field-Diff-View pro Termin: `TerminHistory`-Tab

### Retention
- 10 Jahre (Pflegekassen-Pflicht)
- Cron-Cleanup Phase-3-TODO

---

## Security-Headers

Code: [`apps/web/next.config.ts`](../apps/web/next.config.ts)

| Header | Wert | Schutz gegen |
|---|---|---|
| `Content-Security-Policy` | restriktiv mit Whitelist | XSS, Data-Injection |
| `Strict-Transport-Security` (Prod) | `max-age=31536000; includeSubDomains; preload` | SSL-Stripping |
| `X-Frame-Options` | `DENY` | Clickjacking |
| `X-Content-Type-Options` | `nosniff` | MIME-Sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Privacy |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Browser-API-Missbrauch |

### CSP-Details (aktuell)
```
default-src 'self';
script-src 'self' 'unsafe-inline' 'unsafe-eval';  // Next.js braucht eval für RSC
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com data:;
img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com;
connect-src 'self' https://router.project-osrm.org https://nominatim.openstreetmap.org;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
```

Bei Google-Maps-Integration: `connect-src` + `img-src` werden um `maps.googleapis.com` + `*.googleusercontent.com` erweitert.

---

## Multi-Mandant-Isolation

### DB-Ebene
**Eine Tenant-DB pro Standort.** Es gibt **keine** „WHERE tenant_id = …"-Filter
auf Daten-Queries → kein Risiko, ihn zu vergessen. Cross-Tenant-Zugriff ist
strukturell unmöglich.

### Auth-Ebene
- `requireTenantContext()` prüft Membership des Users für den aktiven Tenant
- Falsch-Tenant in Cookie → Redirect zur Login mit `?msg=no-tenant`
- Platform-Admin ohne Membership im Cookie-Tenant → `/admin/global`

### Tenant-DB-Resolver
Verschlüsselter Connection-String wird per Anfrage entschlüsselt:
```ts
const tenant = await registry.tenant.findUnique({ where: { slug } });
const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), encryptionKey);
return getTenantClient(slug, dbUrl);
```

Falls jemand die Registry-DB klaut OHNE `ENCRYPTION_KEY` → kann keine Tenant-DB ansprechen.

---

## Cron-Endpunkt-Schutz

`/api/cron/nightly-status` + `/api/cron/geocode-backfill` brauchen `CRON_SECRET`:
- Bearer-Header: `Authorization: Bearer <secret>`
- ODER Query: `?key=<secret>`

Wenn der Secret nicht gesetzt ist → 503 (Endpoint disabled).
Bei falschem Secret → 401.

**Best Practice**: separater Secret pro Environment (Dev/Staging/Prod).

---

## OWASP Top 10 Mapping

| OWASP | Wie ab-planung schützt |
|---|---|
| **A01 Broken Access Control** | Guards in jeder Route, RBAC pro Rolle, Pfleger-Härtung, Tenant-Isolation auf DB-Ebene |
| **A02 Cryptographic Failures** | Argon2id (statt schwächere Algorithmen), AES-256-GCM für PII, JWT-HS256, kein Klartext-PII in Logs (Pino-Redaction) |
| **A03 Injection** | Prisma-ORM (parametrisiert), Zod-Validation auf allen Inputs, HTML-Escape in Leaflet-Popups |
| **A04 Insecure Design** | Multi-Mandant-Modell von Anfang an, Audit-by-Default, „Defense in Depth" bei 2FA-Bypass |
| **A05 Security Misconfig** | CSP / HSTS / X-Frame in next.config, .env nie eingecheckt, sichere Cookie-Flags |
| **A06 Vulnerable Components** | `pnpm audit` regelmäßig, automatische Dependabot-Alerts (nach Git-Push) |
| **A07 Identification & Auth Failures** | Argon2id + Rate-Limit + Lockout + 2FA + No-Enumeration bei Reset/Login |
| **A08 Software/Data Integrity** | Prisma-Migrations versioniert, Migrations-Review-Pflicht, Image-Build aus signed Repo |
| **A09 Security Logging** | AuditLog auf jede Mutation, Pino-Redaction für sensible Felder, IP+UA in Auth-Events |
| **A10 SSRF** | Externe URLs (Nominatim, OSRM) hard-coded, kein User-Input in Server-Side-Fetches |

---

## Hardening-TODOs (Phase 2)

| # | Was | Aufwand |
|---|---|---|
| 1 | **Sentry/Error-Tracking** für Production | 1 h |
| 2 | **Key-Rotation-Skript** für `ENCRYPTION_KEY` | 2 h |
| 3 | **Audit-Retention-Cron** (10 Jahre, dann hard-delete) | 1 h |
| 4 | **Force-Password-Change-Flag** für Admin-Reset | 1 h |
| 5 | **DSGVO-Datenexport pro Patient** (Self-Service) | 1 Tag |
| 6 | **Patient-Anonymisierung** nach Aufbewahrungs-Frist | 1 Tag |
| 7 | **CSRF-Token** für Server-Actions (Next.js hat SameSite-Cookie, reicht für 95% — Token wäre Bonus) | 0.5 Tag |
| 8 | **Penetration-Test** durch externen Anbieter | extern |
