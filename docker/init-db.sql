-- Erzeugt die 5 DBs für lokale Entwicklung: Registry + 3 echte Tenants + Musterstandort.
-- Wird einmalig beim ersten Postgres-Start ausgeführt (compose Volume neu).
-- Reset: `pnpm db:reset` löscht Volume + erstellt neu.

CREATE DATABASE ab_planung_berlin;
CREATE DATABASE ab_planung_dresden;
CREATE DATABASE ab_planung_schwerin;
CREATE DATABASE ab_planung_musterstandort;

-- pgcrypto in jeder DB aktivieren (für PII-Spalten-Encryption)
\connect ab_planung_registry
CREATE EXTENSION IF NOT EXISTS pgcrypto;

\connect ab_planung_berlin
CREATE EXTENSION IF NOT EXISTS pgcrypto;

\connect ab_planung_dresden
CREATE EXTENSION IF NOT EXISTS pgcrypto;

\connect ab_planung_schwerin
CREATE EXTENSION IF NOT EXISTS pgcrypto;

\connect ab_planung_musterstandort
CREATE EXTENSION IF NOT EXISTS pgcrypto;
