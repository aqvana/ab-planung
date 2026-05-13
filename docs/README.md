# Dokumentation · ab-planung

Vollständige technische und fachliche Dokumentation des Alltagsbegleiter-Planungssystems.

> 🤝 **Du übernimmst das Projekt?** → Start mit [`HANDOFF.md`](./HANDOFF.md).
> Da steht alles was du wissen musst + alle offenen Action-Items.

## Für Maintainer

| Datei | Inhalt |
|---|---|
| **[HANDOFF.md](./HANDOFF.md)** | **Komplett-Übergabe an Ben — alle offenen Action-Items mit Aufwand** |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Systemarchitektur, Multi-Mandanten-Modell, Module |
| [SETUP.md](./SETUP.md) | Lokale Entwicklungsumgebung einrichten |
| [DATA_MODEL.md](./DATA_MODEL.md) | Datenbank-Schema (Registry + Tenant) |
| [SECURITY.md](./SECURITY.md) | Auth, Verschlüsselung, RBAC, Audit |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Production-Setup auf Hetzner mit Dokploy |
| [OPERATIONS.md](./OPERATIONS.md) | Backups, Cron-Jobs, Worker, Logs, Monitoring |
| [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) | Häufige Probleme und Fixes |

## Für Anwender / Stakeholder

| Datei | Inhalt |
|---|---|
| [FEATURES.md](./FEATURES.md) | Was das System kann, alle Funktionen aufgelistet |
| [USER_GUIDE.md](./USER_GUIDE.md) | Bedienungs-Handbuch für Owner, Planer und Pfleger |
| [COMPLIANCE.md](./COMPLIANCE.md) | DSGVO-Konformität, AVVs, Datenschutz, Aufbewahrungsfristen |

## Quick Links

- **Repository-Root** → [README.md](../README.md) (Einstieg + Schnellstart)
- **Tech-Stack** → [ARCHITECTURE.md → Stack](./ARCHITECTURE.md#tech-stack)
- **DB-Schema** → [DATA_MODEL.md](./DATA_MODEL.md)
- **Erste lokale Inbetriebnahme** → [SETUP.md](./SETUP.md)
- **Live-Deployment** → [DEPLOYMENT.md](./DEPLOYMENT.md)

## Konventionen in dieser Doku

- **`code`-Blöcke** sind direkt ausführbar
- 🔴 = kritisch / Pflicht
- 🟡 = empfohlen / Best Practice
- 🔵 = optional / Phase 2+
- Dateipfade werden relativ zum Repo-Root angegeben: `apps/web/src/...`
