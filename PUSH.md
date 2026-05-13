# Git-Push-Anleitung

> Schritt-für-Schritt vom blanken Repo bis zum GitHub-Push.
> **Du machst das einmalig.** Danach klassischer Workflow.

## Schritt 1 — Repo initialisieren

```bash
cd C:\Users\Kevin\ab-planung
git init
git branch -M main
```

## Schritt 2 — Was wird tracked / was nicht

Diese Datei + `.gitignore` schützen vor versehentlichem Commit. Aber **vor dem ersten Commit prüfen**:

```bash
git status --short | head -40   # sollte NICHT enthalten: .env, .next, node_modules, scripts/imports/sn/
```

Falls etwas auftaucht das nicht ins Repo gehört → `.gitignore` ergänzen, **NICHT** committen.

### Was MUSS rein (Whitelist-Check)
- `apps/web/` (ohne `.next/` + ohne `*.tsbuildinfo`)
- `apps/worker/` + `apps/api/`
- `packages/*/` (ohne `*/generated/`)
- `scripts/*.ts` + `scripts/imports/*.ts` (aber NICHT `scripts/imports/sn/`!)
- `docker/`
- `docs/`
- `apps/web/public/` (Logo + Favicons)
- `apps/web/emails/`
- Root-Files: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.gitignore`, `.prettierrc`, `.prettierignore`, `README.md`, `CHANGELOG.md`, `PUSH.md`, `.env.example`

### Was darf NICHT rein
- `.env` (real Secrets!)
- `node_modules/`
- `.next/` + `apps/*/dist/` + `*.tsbuildinfo`
- `.turbo/` + `.cache/`
- `scripts/imports/sn/` (Klartext-PII von Patienten!)
- `scripts/imports/sn/raw/`, `staged/`, `report.md`
- `PRODUCTION_READINESS.md`, `ROADMAP.md` (Auto-Memory-Style, in .gitignore)
- `.claude/` (lokale Notizen)
- `*.dump`, `*.sql.gz` (Backups)

## Schritt 3 — Initial-Commit

```bash
git add .
git status   # nochmal final reviewen
git commit -m "Initial release · ab-planung MVP

- Multi-Mandant-Webapp für ambulanten Pflegedienst Alltagsbegleiter
- Auth mit 2FA + 3-fach Passwort-Reset
- Termin-State-Machine mit Multi-Score-Routenanalyse
- Pfleger-Tagesplan (mobile-optimiert)
- Geocoding-Worker + Sync-Geocoding
- Excel-Export (Routenplan + Wochenkalender)
- Klärungs-Queue mit Smart-Vorschlägen
- Audit-Log auf jede mutierende Aktion
- 4 Tenants angelegt (Berlin, Dresden, Schwerin, Musterstandort)
- Schwerin-Daten via CSV-Import-Pipeline geladen (291 Patienten, 15 MA)
- Vollständige Doku in docs/ inkl. HANDOFF für Reviewer"
```

## Schritt 4 — GitHub-Repo anlegen

1. GitHub.com → **„New repository"**
   - Name: `ab-planung`
   - **Privat** wählen (PII!)
   - Keine README/`.gitignore`/License hinzufügen — wir haben schon alles
2. Auf der nächsten Seite den **„push existing repo"**-Befehl kopieren

## Schritt 5 — Remote setzen + pushen

```bash
git remote add origin git@github.com:<DEIN-USER>/ab-planung.git
# oder HTTPS: https://github.com/<DEIN-USER>/ab-planung.git
git push -u origin main
```

## Schritt 6 — Ben einladen

GitHub → Repo → **Settings → Collaborators → Add people**
- Bens GitHub-User suchen
- **Maintainer**-Rolle geben (Push + Branch-Settings)
- Mail-Einladung wird automatisch verschickt

## Schritt 7 — Bens Onboarding

Ben bekommt eine Einladungs-Mail. Sobald er angenommen hat:
1. `git clone <repo-url> ab-planung`
2. [`docs/HANDOFF.md`](./docs/HANDOFF.md) lesen
3. [`docs/SETUP.md`](./docs/SETUP.md) folgen (5 min Setup)
4. Loslegen mit den Punkten aus `HANDOFF.md → Was du machen sollst`

## Schritt 8 — Repo-Settings (optional aber empfohlen)

In GitHub-Repo-Settings:

**Branch Protection für `main`**:
- Require pull request reviews (mindestens 1)
- Require status checks (sobald GitHub Actions laufen)
- Include administrators (auch du musst PRs durchlaufen lassen)

**Secrets** (für GitHub Actions später):
- `CRON_SECRET` — für die Cron-Workflows
- `RESEND_API_KEY` — sobald Resend genutzt wird

**Dependabot**:
- Settings → Code security → Enable Dependabot alerts + security updates

---

## Was passiert dann

Ben übernimmt nach `git clone`. Du kannst:
- Auf eigenem Branch weiterarbeiten (z.B. `feature/google-maps` sobald Cloud-Keys da sind)
- Pull Requests gegen `main` öffnen
- Ben reviewt + merged

Bei kritischen Bugs / Fragen: Direct-Push auf `main` möglich, aber generell PR-Workflow.

---

## Sicherheits-Erinnerung

🔴 **Niemals** `.env` committen — auch nicht als „verschlüsselt".
🔴 **Niemals** PII (Schwerin-CSV) committen — auch nicht in Dev-Branches.
🔴 **Niemals** Produktion-Crypto-Keys gleich Dev-Keys → vor Live-Gang neu generieren.

Bei Verdacht „Secret accidentally committed":
```bash
# DEIN COMMIT IST NOCH NICHT GEPUSHT
git reset --soft HEAD~1
# .gitignore fixen
git add .
git commit ...

# COMMIT IST SCHON GEPUSHT
# → Secret als kompromittiert betrachten + sofort rotieren
# → BFG Repo Cleaner für History-Rewrite
# → force-push (alle Collaborators warnen)
```
