# Datenmodell · ab-planung

> Vollständiges DB-Schema mit Erklärung pro Tabelle. Das Schema lebt in 2 Prisma-
> Files: [`packages/prisma-registry/prisma/schema.prisma`](../packages/prisma-registry/prisma/schema.prisma)
> für globale Daten, [`packages/prisma-tenant/prisma/schema.prisma`](../packages/prisma-tenant/prisma/schema.prisma)
> für Standort-Daten.

## Inhalt
- [Registry-DB](#registry-db)
- [Tenant-DB](#tenant-db)
- [Beziehungen + Cascades](#beziehungen--cascades)
- [Indizes + Performance](#indizes--performance)
- [Migrations-Strategie](#migrations-strategie)

---

## Registry-DB

Enthält alle Daten, die **standort-übergreifend** sind: Nutzer-Accounts,
Standort-Verzeichnis, Audit-Trail, Benachrichtigungen.

### `Tenant`
Ein „Standort" / „Mandant". Pro Tenant gibt es eine eigene Postgres-DB.

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | `cuid` | Primary Key |
| `slug` | `String @unique` | URL-tauglich: `berlin`, `dresden`, `schwerin`, `musterstandort` |
| `name` | `String` | Anzeigename („Berlin") |
| `dbUrlEnc` | `Bytes` | **AES-256-GCM-verschlüsselter** Postgres-Connection-String |
| `status` | `TenantStatus` | `AKTIV` / `DEAKTIVIERT` |
| `bundesland` | `String` | `BE` / `SN` / `MV` — für Feiertags-Logik |
| `createdAt` / `updatedAt` | `DateTime` | Standard |

### `GlobalUser`
Eine Identität die sich anmelden kann. Eine Person mit mehreren Tenant-Memberships ist ein einziger GlobalUser.

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | `cuid` | Primary Key |
| `email` | `String @unique` | Login-Identifier (lowercase) |
| `displayName` | `String?` | Anzeigename |
| `passwordHash` | `String?` | Argon2id, `null` bis Setup abgeschlossen |
| `totpSecretEnc` | `Bytes?` | AES-encrypted TOTP-Secret |
| `totpEnabled` | `Boolean` | 2FA aktiv? |
| `backupCodesEnc` | `Bytes?` | AES-encrypted JSON-Array der gehashten Backup-Codes |
| `recoveryKeyWrapped` | `Bytes?` | AES-encrypted Argon2-Hash des Recovery-Keys |
| `recoveryKeyHint` | `String?` | erste 1–4 Zeichen für Anzeige |
| `isPlatformAdmin` | `Boolean` | Sieht `/admin/global` Cross-Tenant-Sicht |
| `status` | `GlobalUserStatus` | `INVITED` / `ACTIVE` / `LOCKED` / `DISABLED` |
| `lastLoginAt` | `DateTime?` | Letzter erfolgreicher Login |

### `Membership`
Verbindet einen GlobalUser mit einem Tenant + einer Rolle.

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | `cuid` | |
| `globalUserId` | `String` | FK → GlobalUser |
| `tenantId` | `String` | FK → Tenant |
| `role` | `TenantRole` | `OWNER` / `PLANER` / `PFLEGER` |
| Unique | `[globalUserId, tenantId, role]` | Eine Rolle pro User pro Tenant |

**Cascade**: Tenant-Löschung → Memberships gehen mit (in Praxis nie gelöscht).

### `SetupToken`
Einladungs-Tokens für die Erst-Anmeldung neuer User. Plain-Token landet
in der Setup-URL, **nur scrypt-Hash** wird gespeichert.

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | `cuid` | |
| `globalUserId` | `String` | FK → GlobalUser |
| `tokenHash` | `String @unique` | scrypt-Hash des Plain-Tokens |
| `expiresAt` | `DateTime` | Default 7 Tage |
| `usedAt` | `DateTime?` | wird beim Submit gesetzt — Single-Use |
| `createdAt` | `DateTime` | |

### `PasswordResetToken`
Wie SetupToken, aber für Passwort-Reset.

| Feld | Typ | Besonderheit |
|---|---|---|
| `via` | `ResetVia` | `EMAIL_LINK` / `RECOVERY_KEY` / `ADMIN_FORCE` (informativ) |
| TTL | 1 h | Kürzer als SetupToken |

### `Invite`
Einladungen aus dem Team-Flow (`/settings/team`). Aktuell überschneidet sich
funktional mit der direkten Mitarbeiter-Anlage; bleibt für Owner-Bulk-Invite
relevant.

| Feld | Typ | Bedeutung |
|---|---|---|
| `email` | `String` | Empfänger |
| `tenantId` | `String?` | Zieltenant |
| `role` | `TenantRole` | Rolle |
| `tokenHash` | `String @unique` | scrypt-Hash |
| `invitedById` | `String` | FK → GlobalUser (Einlader) |
| `expiresAt` / `acceptedAt` | `DateTime` | |

### `LoginAttempt`
Rate-Limit-Audit. Wird bei jedem Login-Versuch geschrieben (Login-Endpoint).

| Feld | Typ |
|---|---|
| `email` | indiziert mit `createdAt` |
| `ip` | indiziert mit `createdAt` |
| `success` | `Boolean` |
| `reason` | `String?` z.B. `bad-password`, `not-found`, `locked` |
| `globalUserId` | `String?` (null wenn unbekannte E-Mail) |

**Lockout-Logik** läuft parallel über Redis (sliding window 15 min, max 5 Fails).
LoginAttempt ist nur fürs Audit.

### `AuditLog`
Strukturiertes Audit aller mutierenden Aktionen.

| Feld | Typ |
|---|---|
| `globalUserId` | wer hat's gemacht |
| `tenantId` | wo (null = Platform-Aktion) |
| `action` | `AuditAction` Enum mit ~50 Werten (USER_LOGIN, TERMIN_FREIGEGEBEN, …) |
| `entityType` / `entityId` | optionaler Bezug |
| `ip` / `userAgent` | Request-Metadaten |
| `metadata` | `Json` für event-spezifische Felder |
| `createdAt` | indiziert |

**Aufbewahrung**: 10 Jahre (Pflicht laut Pflege-Compliance). Cron-Cleanup
älterer Einträge ist Phase-3-TODO.

### `Notification`
Inbox-Einträge pro User. Wird beim Termin-Zuweisen, Verschieben, Ausfall etc.
geschrieben. InboxBell pollt alle 60 s.

| Feld | Typ |
|---|---|
| `globalUserId` | Empfänger |
| `tenantSlug` | optional, für Deep-Link |
| `type` | `NotificationType` Enum |
| `titel` / `text` / `href` | für UI |
| `payload` | `Json` für strukturierte Daten |
| `emailSentAt` | `DateTime?` (reserviert für Phase 2) |
| `readAt` | `DateTime?` |

---

## Tenant-DB

Identisches Schema pro Standort. Jeder Tenant lebt in eigener Postgres-DB
(z.B. `ab_planung_berlin`, `ab_planung_dresden`, …).

### `Patient`
Eine zu betreuende Person.

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | `cuid` | |
| `vorname` / `nachname` | `String` | |
| `geburtsdatumEnc` | `Bytes?` | **encrypted** (pgcrypto via @abp/core) |
| `strasse` / `plz` / `ort` | `String` | Klar-Adresse |
| `telefonEnc` | `Bytes?` | **encrypted** |
| `email` | `String?` | |
| `kundennummer` | `String? @unique` | Bestandsdaten-Identifier |
| `versichertennummerEnc` | `Bytes?` | **encrypted** |
| `versicherung` | `String?` | AOK / Barmer / TK / … |
| `pflegegrad` | `Int?` | 1–5 |
| `besonderheiten` | `String? @db.Text` | Hinweise für Pfleger (Schlüssel, Hund, …) |
| `notfallkontakt` | `String?` | |
| `status` | `PatientStatus` | `AKTIV` / `INAKTIV` / `GEKUENDIGT` / `GESTORBEN` |
| `latitude` / `longitude` | `Float?` | Geocoding-Ergebnis |
| `geocodedAddress` | `String?` | Normalisierte Adresse aus Geocoder |
| `zeitraumBeginn` | `DateTime` | Wird auto fortgeschrieben aus Terminen |
| `zeitraumEnde` | `DateTime?` | dito |
| `archived` | `Boolean` | Soft-Delete für Audit-Pflicht |
| `archivedAt` | `DateTime?` | |
| Indizes | `[status, zeitraumEnde]`, `[nachname, vorname]`, `[latitude, longitude]`, `[archived]` |

### `Mitarbeiter`
Pflegekraft. Verlinkt optional mit einem GlobalUser (für Pfleger-Anmeldung).

| Feld | Typ | Bedeutung |
|---|---|---|
| `globalUserId` | `String?` | Registry-User (1:N → Person kann an mehreren Standorten arbeiten) |
| `vorname` / `nachname` | `String` | |
| `personalnummer` | `String @unique` | Standort-intern, z.B. `BER-1001` |
| `email` | `String @unique` | |
| `telefonEnc` | `Bytes?` | **encrypted** |
| `strasse` / `plz` / `ort` | `String` | Wohnort (für Wegzeit-Berechnung) |
| `fahrzeug` | `Fahrzeug` | `PKW` / `OEPNV` |
| `anstellungsartId` | `String` | FK |
| `latitude` / `longitude` / `geocodedAddress` | wie Patient |
| `status` | `MitarbeiterStatus` | `AKTIV` / `INAKTIV` |
| `startdatumAZ` | `DateTime?` | Beschäftigungsbeginn |
| `archived` / `archivedAt` | Soft-Delete |

### `Qualifikation` + `QualifikationOnPatient` / `QualifikationOnMitarbeiter`
Many-to-Many: Patient benötigt N Qualifikationen, Mitarbeiter besitzt N
Qualifikationen. Hard-Filter in der Termin-Analyse.

| Quali | `rang` | Beispiel |
|---|:---:|---|
| Pflegefachkraft | 5 | für PG 4–5 |
| Pflegehilfskraft | 3 | für PG 2–3 |
| Hauswirtschaftliche Fachkraft | 2 | Standard |
| Betreuungsassistenz §43b | 1 | Basis |

### `Anstellungsart`
| Feld | Beispiel |
|---|---|
| `code` (unique) | `VZ40`, `TZ30`, `TZ20`, `GFB` |
| `stunden` | `40`, `30`, `20`, `10` |
| `label` | `Vollzeit 40h` |

Wird für die Wochen-Auslastungs-Berechnung im Scoring genutzt.

### `MitarbeiterBlockung`
Urlaub / Krankheit / Fortbildung.

| Feld | Bedeutung |
|---|---|
| `vonDatum` / `bisDatum` | Inklusiv |
| `grund` | `URLAUB` / `KRANKHEIT` / `FORTBILDUNG` / `ANDERES` |
| `notiz` | optional |

Hard-Filter im Scoring: MA kann während Blockung nicht zugewiesen werden.
Bei Anlage werden bereits geplante Termine im Zeitraum auf
`klärungsTyp=MA_BLOCKIERT` gesetzt (landet in Klärungs-Queue).

### `TerminSerie`
Wiederkehrender Termin-Plan für einen Patienten.

| Feld | Bedeutung |
|---|---|
| `patientId` | FK |
| `intervallWochen` | `1` / `2` / `4` |
| `wochentage` | `Int[]` z.B. `[1, 4]` für Mo+Do (1=Mo, 7=So) |
| `uhrzeit` | `"10:00"` |
| `dauerMinuten` | |
| `beginn` / `ende` | `DateTime` |
| `status` | `AKTIV` / `PAUSIERT` / `BEENDET` |

`generateSerieDates(beginn, ende, intervallWochen, wochentage, feiertage)`
in `@abp/core/date.ts` expandiert das zu konkreten Datums-Listen.

### `Termin`
Ein konkreter Pflegeeinsatz.

| Feld | Bedeutung |
|---|---|
| `patientId` / `serieId?` | FK; `serieId=null` bei Einzeltermin |
| `mitarbeiterId?` | Haupt-MA (null = OFFEN) |
| `coMitarbeiter` | Many-to-Many über `TerminMitarbeiter` für Doppel-Einsätze |
| `start` / `ende` | `DateTime` |
| `dauerMinuten` | |
| `wegzeitStart?` / `wegzeitEnde?` | `Int` (Minuten) |
| `status` | siehe State-Machine unten |
| `ampelStatus` | `NICHT_ANALYSIERT` / `GRUEN` / `GELB` / `ROT` |
| `zuweisungsTyp?` | `AUTOMATISCH` / `MANUELL` |
| `analyseScores?` | `Json` — Multi-Score-Ergebnisse (Top-10 Kandidaten) |
| `pflegerNotiz?` | Notiz vom Pfleger nach Einsatz |
| `ausfallGrund?` | bei Status `AUSFALL` |
| `klärungsTyp?` | `FEIERTAG` / `MA_BLOCKIERT` / `NEU_ANGELEGT_KEIN_MA` / `AUSFALL_NEUPLANUNG` / `PATIENT_STATUS_CHANGE` / `UEBERLAST` |
| `einmalig` | `Boolean` (true wenn ohne Serie) |
| `freigegebenAm` / `freigegebenVon` | wann + wer ENTWURF → EINGEPLANT |
| `archived` / `archivedAt` | Soft-Delete |

#### Status-State-Machine
```
OFFEN ─[zuweisen]→ ENTWURF ─[freigeben]→ EINGEPLANT
                                              │
                                              ├─[Cron 02:00]→ DURCHGEFUEHRT
                                              ├─[Pfleger]    → AUSFALL → erzeugt WIEDERVORLAGE-Folge
                                              └─[Planer]     → STORNIERT
```

Pfleger sieht in `/me/*` nur `EINGEPLANT`, `DURCHGEFUEHRT`, `AUSFALL`.

### `TerminMitarbeiter` (Co-Einsatz)
Many-to-Many für Doppel-Einsätze (z.B. Hebe-Hilfe).

| Feld | Bedeutung |
|---|---|
| `terminId` / `mitarbeiterId` | Composite PK |
| `rolle` | `HAUPT` / `UNTERSTUETZUNG` |

### `TerminHistory`
Field-Level-Änderungs-Log für Audit (G6-Anforderung der Pflegekassen).

| Feld | Bedeutung |
|---|---|
| `terminId` | FK |
| `globalUserId?` | wer |
| `diff` | `Json` z.B. `{ start: { from: "…", to: "…" } }` |

### `ScoringConfig` (Singleton)
Pro Tenant eine Zeile (`id="singleton"`).

| Feld | Bedeutung |
|---|---|
| `weightRoute` | Standard 0.40 |
| `weightKontinuität` | 0.25 |
| `weightAuslastung` | 0.15 |
| `weightQualiMatch` | 0.10 |
| `weightPräferenz` | 0.10 |
| `maxMinutenHomeFirst` | 30 (max Wegzeit vom Wohnort) |
| `maxMinutenZwischen` | 15 (max Wegzeit zw. 2 Terminen) |
| `maxMinutenLastHome` | 30 |
| `pufferMinuten` | 15 (Sicherheitspuffer) |

Bei Änderung werden alle Termin-Scores invalidiert → Background-Analyser rechnet neu.

### `DistanceCache`
Wegzeit-Cache zwischen 2 geocodierten Punkten.

| Feld | Bedeutung |
|---|---|
| `originType` / `originId` | `MITARBEITER_HOME` / `PATIENT` |
| `destType` / `destId` | dito |
| `mode` | `DRIVING` / `TRANSIT` |
| `durationSec` / `distanceM` | aus OSRM |
| `polyline` | encoded geometry für Karten-Anzeige |
| `expiresAt` | TTL 90 Tage |

Aktuell **nicht aktiv** — wird mit Google-Integration in Phase 2 hochgezogen, dann reduziert es API-Kosten massiv.

### `PatientMitarbeiterPräferenz`
| Feld | Bedeutung |
|---|---|
| `patientId` / `mitarbeiterId` | Composite PK |
| `art` | `BEVORZUGT` / `ABLEHNEND` |
| `grund` | optional |

Geht in den `präferenzScore` der Multi-Score-Analyse ein.

### `Feiertag`
Vorgeneriert für Berlin / Sachsen / MV (siehe `@abp/core/feiertage.ts`).

| Feld | Bedeutung |
|---|---|
| `datum` | `@db.Date` |
| `name` | „Tag der Deutschen Einheit" |
| `bundesland` | `BE` / `SN` / `MV` |
| Unique | `[datum, bundesland]` |

---

## Beziehungen + Cascades

### Cascade-Tabelle
| Eltern | Kind | Cascade |
|---|---|---|
| Patient | Termin | `RESTRICT` (Termine müssen erst weg) |
| Patient | TerminSerie | `CASCADE` (Serie hängt am Patient) |
| Patient | QualifikationOnPatient | `CASCADE` |
| Mitarbeiter | TerminMitarbeiter | `CASCADE` |
| Mitarbeiter | MitarbeiterBlockung | `CASCADE` |
| Termin | TerminHistory | `CASCADE` |
| GlobalUser | Membership | `CASCADE` |
| GlobalUser | SetupToken / ResetToken | `CASCADE` |
| Tenant | Membership | `CASCADE` |

### Soft-Delete-Pattern
Patient / Mitarbeiter / Termin haben `archived: Boolean`. Alle Listen-Queries
filtern auf `archived: false`. Im `/settings/archiv` kann der Owner archivierte
Records sehen + wiederherstellen.

**Warum kein Hard-Delete**: Pflegekassen-Aufbewahrung (10 Jahre).

---

## Indizes + Performance

### Wichtige Indizes

| Tabelle | Index | Begründung |
|---|---|---|
| `Termin` | `[start, status]` | Dashboard-Queries („Heute offen") |
| `Termin` | `[mitarbeiterId, start]` | MA-Tagesplan |
| `Termin` | `[patientId, start]` | Patient-Detail-Heatmap |
| `Termin` | `[ampelStatus]` | Auto-Analyse-Worker |
| `Termin` | `[archived]` | Listen-Filter |
| `Patient` | `[status, zeitraumEnde]` | Aktive Patienten |
| `Patient` | `[latitude, longitude]` | Karten-Bounds-Queries |
| `AuditLog` | `[createdAt]`, `[entityType, entityId]`, `[tenantId, createdAt]` | Audit-Suche |
| `Notification` | `[globalUserId, createdAt]`, `[globalUserId, readAt]` | InboxBell-Polling |
| `LoginAttempt` | `[email, createdAt]`, `[ip, createdAt]` | Rate-Limit-Sliding-Window |

### Erwartete Tabellen-Größen (3 Standorte)

| Tabelle | Zeilen | Wachstum |
|---|---|---|
| Patient | ~500 | langsam (15/Monat) |
| Mitarbeiter | ~50 | sehr langsam |
| TerminSerie | ~600 | mit Patienten |
| Termin | ~30k | 6k/Monat |
| TerminHistory | ~50k | mit Änderungen |
| AuditLog | ~100k | sehr stark (~30k/Monat) |
| LoginAttempt | ~5k | mit Logins |
| DistanceCache | ~10k | gecached |

AuditLog ist der schnellste Wachstums-Kandidat → Retention-Cron auf 10 Jahre.

---

## Migrations-Strategie

### Registry-DB
```bash
pnpm --filter @abp/prisma-registry exec prisma migrate dev --name=<beschreibung>
```

### Tenant-DB (rollt auf alle Tenants aus)
```bash
# 1. Schema ändern
# 2. Migration für einen Tenant generieren:
DATABASE_TENANT_URL=$DATABASE_BERLIN_URL pnpm --filter @abp/prisma-tenant exec prisma migrate dev --name=<beschreibung>

# 3. Auf alle Tenants ausrollen:
pnpm ab-planung migrate:tenants
```

### Zero-Downtime-Pattern
Jede Migration muss **rückwärtskompatibel** sein:
1. Spalte hinzufügen als `NULLABLE` (Release N)
2. Backfill mit Default-Werten (Release N)
3. Code beginnt die neue Spalte zu schreiben (Release N+1)
4. Code beginnt die neue Spalte zu lesen (Release N+1)
5. Falls jemals Pflicht: später `NOT NULL` setzen (Release N+2)

Niemals direkt `DROP COLUMN` in produktivem Schema — erst „deprecated" lassen, dann später entfernen wenn definitiv nichts mehr drauf zugreift.

### Aktuelle Migrations
**Registry**: 2 (init, audit_action_erweitert)
**Tenant**: 3 (init, add_archive, freigabe_workflow)

Bei Schema-Änderung **immer**: typecheck → migration dev → migrate:tenants → typecheck.
