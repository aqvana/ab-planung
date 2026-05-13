-- CreateEnum
CREATE TYPE "PatientStatus" AS ENUM ('AKTIV', 'INAKTIV', 'GEKUENDIGT', 'GESTORBEN');

-- CreateEnum
CREATE TYPE "Fahrzeug" AS ENUM ('PKW', 'OEPNV');

-- CreateEnum
CREATE TYPE "MitarbeiterStatus" AS ENUM ('AKTIV', 'INAKTIV');

-- CreateEnum
CREATE TYPE "BlockungGrund" AS ENUM ('URLAUB', 'KRANKHEIT', 'FORTBILDUNG', 'ANDERES');

-- CreateEnum
CREATE TYPE "SerieStatus" AS ENUM ('AKTIV', 'PAUSIERT', 'BEENDET');

-- CreateEnum
CREATE TYPE "TerminStatus" AS ENUM ('OFFEN', 'MITARBEITER_ZUGEWIESEN', 'IN_ARBEIT', 'ANALYSE_ABGESCHLOSSEN', 'WIEDERVORLAGE', 'STORNIERT', 'DURCHGEFUEHRT', 'AUSFALL');

-- CreateEnum
CREATE TYPE "AmpelStatus" AS ENUM ('NICHT_ANALYSIERT', 'GRUEN', 'GELB', 'ROT');

-- CreateEnum
CREATE TYPE "ZuweisungsTyp" AS ENUM ('AUTOMATISCH', 'MANUELL');

-- CreateEnum
CREATE TYPE "KlärungsTyp" AS ENUM ('FEIERTAG', 'MA_BLOCKIERT', 'NEU_ANGELEGT_KEIN_MA', 'AUSFALL_NEUPLANUNG', 'PATIENT_STATUS_CHANGE', 'UEBERLAST');

-- CreateEnum
CREATE TYPE "CoRolle" AS ENUM ('HAUPT', 'UNTERSTUETZUNG');

-- CreateEnum
CREATE TYPE "CacheEntityType" AS ENUM ('PATIENT', 'MITARBEITER');

-- CreateEnum
CREATE TYPE "TravelMode" AS ENUM ('DRIVING', 'TRANSIT');

-- CreateEnum
CREATE TYPE "PräferenzArt" AS ENUM ('BEVORZUGT', 'ABLEHNEND');

-- CreateTable
CREATE TABLE "patienten" (
    "id" TEXT NOT NULL,
    "vorname" TEXT NOT NULL,
    "nachname" TEXT NOT NULL,
    "geburtsdatumEnc" BYTEA,
    "strasse" TEXT NOT NULL,
    "plz" TEXT NOT NULL,
    "ort" TEXT NOT NULL,
    "telefonEnc" BYTEA,
    "email" TEXT,
    "kundennummer" TEXT,
    "versichertennummerEnc" BYTEA,
    "versicherung" TEXT,
    "pflegegrad" INTEGER,
    "besonderheiten" TEXT,
    "notfallkontakt" TEXT,
    "status" "PatientStatus" NOT NULL DEFAULT 'AKTIV',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "geocodedAddress" TEXT,
    "zeitraumBeginn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zeitraumEnde" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patienten_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mitarbeiter" (
    "id" TEXT NOT NULL,
    "globalUserId" TEXT,
    "vorname" TEXT NOT NULL,
    "nachname" TEXT NOT NULL,
    "personalnummer" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefonEnc" BYTEA,
    "strasse" TEXT NOT NULL,
    "plz" TEXT NOT NULL,
    "ort" TEXT NOT NULL,
    "fahrzeug" "Fahrzeug" NOT NULL DEFAULT 'PKW',
    "anstellungsartId" TEXT NOT NULL,
    "status" "MitarbeiterStatus" NOT NULL DEFAULT 'AKTIV',
    "startdatumAZ" TIMESTAMP(3),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "geocodedAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mitarbeiter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mitarbeiter_blockungen" (
    "id" TEXT NOT NULL,
    "mitarbeiterId" TEXT NOT NULL,
    "vonDatum" TIMESTAMP(3) NOT NULL,
    "bisDatum" TIMESTAMP(3) NOT NULL,
    "grund" "BlockungGrund" NOT NULL,
    "notiz" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mitarbeiter_blockungen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qualifikationen" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rang" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "qualifikationen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quali_on_patient" (
    "patientId" TEXT NOT NULL,
    "qualifikationId" TEXT NOT NULL,

    CONSTRAINT "quali_on_patient_pkey" PRIMARY KEY ("patientId","qualifikationId")
);

-- CreateTable
CREATE TABLE "quali_on_mitarbeiter" (
    "mitarbeiterId" TEXT NOT NULL,
    "qualifikationId" TEXT NOT NULL,

    CONSTRAINT "quali_on_mitarbeiter_pkey" PRIMARY KEY ("mitarbeiterId","qualifikationId")
);

-- CreateTable
CREATE TABLE "anstellungsarten" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "stunden" DOUBLE PRECISION NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "anstellungsarten_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "termin_serien" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "intervallWochen" INTEGER NOT NULL,
    "wochentage" INTEGER[],
    "uhrzeit" TEXT NOT NULL,
    "dauerMinuten" INTEGER NOT NULL,
    "beginn" TIMESTAMP(3) NOT NULL,
    "ende" TIMESTAMP(3),
    "status" "SerieStatus" NOT NULL DEFAULT 'AKTIV',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "termin_serien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "termine" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "serieId" TEXT,
    "mitarbeiterId" TEXT,
    "start" TIMESTAMP(3) NOT NULL,
    "ende" TIMESTAMP(3) NOT NULL,
    "dauerMinuten" INTEGER NOT NULL,
    "wegzeitStart" INTEGER,
    "wegzeitEnde" INTEGER,
    "status" "TerminStatus" NOT NULL DEFAULT 'OFFEN',
    "ampelStatus" "AmpelStatus" NOT NULL DEFAULT 'NICHT_ANALYSIERT',
    "zuweisungsTyp" "ZuweisungsTyp",
    "analyseScores" JSONB,
    "pflegerNotiz" TEXT,
    "ausfallGrund" TEXT,
    "klärungsTyp" "KlärungsTyp",
    "einmalig" BOOLEAN NOT NULL DEFAULT false,
    "origDateBeforeMove" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "termine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "termin_mitarbeiter" (
    "terminId" TEXT NOT NULL,
    "mitarbeiterId" TEXT NOT NULL,
    "rolle" "CoRolle" NOT NULL DEFAULT 'UNTERSTUETZUNG',

    CONSTRAINT "termin_mitarbeiter_pkey" PRIMARY KEY ("terminId","mitarbeiterId")
);

-- CreateTable
CREATE TABLE "termin_history" (
    "id" TEXT NOT NULL,
    "terminId" TEXT NOT NULL,
    "globalUserId" TEXT,
    "diff" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "termin_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distance_cache" (
    "id" TEXT NOT NULL,
    "originType" "CacheEntityType" NOT NULL,
    "originId" TEXT NOT NULL,
    "destType" "CacheEntityType" NOT NULL,
    "destId" TEXT NOT NULL,
    "mode" "TravelMode" NOT NULL DEFAULT 'DRIVING',
    "durationSec" INTEGER NOT NULL,
    "distanceM" INTEGER NOT NULL,
    "polyline" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "distance_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "praeferenzen" (
    "patientId" TEXT NOT NULL,
    "mitarbeiterId" TEXT NOT NULL,
    "art" "PräferenzArt" NOT NULL,
    "grund" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "praeferenzen_pkey" PRIMARY KEY ("patientId","mitarbeiterId")
);

-- CreateTable
CREATE TABLE "scoring_config" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "weightRoute" DOUBLE PRECISION NOT NULL DEFAULT 0.40,
    "weightKontinuität" DOUBLE PRECISION NOT NULL DEFAULT 0.25,
    "weightAuslastung" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "weightQualiMatch" DOUBLE PRECISION NOT NULL DEFAULT 0.10,
    "weightPräferenz" DOUBLE PRECISION NOT NULL DEFAULT 0.10,
    "maxMinutenHomeFirst" INTEGER NOT NULL DEFAULT 30,
    "maxMinutenZwischen" INTEGER NOT NULL DEFAULT 15,
    "maxMinutenLastHome" INTEGER NOT NULL DEFAULT 30,
    "pufferMinuten" INTEGER NOT NULL DEFAULT 15,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scoring_config_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "patienten_kundennummer_key" ON "patienten"("kundennummer");

-- CreateIndex
CREATE INDEX "patienten_status_zeitraumEnde_idx" ON "patienten"("status", "zeitraumEnde");

-- CreateIndex
CREATE INDEX "patienten_nachname_vorname_idx" ON "patienten"("nachname", "vorname");

-- CreateIndex
CREATE INDEX "patienten_latitude_longitude_idx" ON "patienten"("latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "mitarbeiter_personalnummer_key" ON "mitarbeiter"("personalnummer");

-- CreateIndex
CREATE UNIQUE INDEX "mitarbeiter_email_key" ON "mitarbeiter"("email");

-- CreateIndex
CREATE INDEX "mitarbeiter_status_idx" ON "mitarbeiter"("status");

-- CreateIndex
CREATE INDEX "mitarbeiter_latitude_longitude_idx" ON "mitarbeiter"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "mitarbeiter_globalUserId_idx" ON "mitarbeiter"("globalUserId");

-- CreateIndex
CREATE INDEX "mitarbeiter_blockungen_mitarbeiterId_vonDatum_bisDatum_idx" ON "mitarbeiter_blockungen"("mitarbeiterId", "vonDatum", "bisDatum");

-- CreateIndex
CREATE UNIQUE INDEX "qualifikationen_name_key" ON "qualifikationen"("name");

-- CreateIndex
CREATE UNIQUE INDEX "anstellungsarten_code_key" ON "anstellungsarten"("code");

-- CreateIndex
CREATE INDEX "termin_serien_patientId_status_idx" ON "termin_serien"("patientId", "status");

-- CreateIndex
CREATE INDEX "termine_start_status_idx" ON "termine"("start", "status");

-- CreateIndex
CREATE INDEX "termine_mitarbeiterId_start_idx" ON "termine"("mitarbeiterId", "start");

-- CreateIndex
CREATE INDEX "termine_patientId_start_idx" ON "termine"("patientId", "start");

-- CreateIndex
CREATE INDEX "termine_serieId_idx" ON "termine"("serieId");

-- CreateIndex
CREATE INDEX "termine_klärungsTyp_idx" ON "termine"("klärungsTyp");

-- CreateIndex
CREATE INDEX "termine_ampelStatus_idx" ON "termine"("ampelStatus");

-- CreateIndex
CREATE INDEX "termin_history_terminId_createdAt_idx" ON "termin_history"("terminId", "createdAt");

-- CreateIndex
CREATE INDEX "distance_cache_expiresAt_idx" ON "distance_cache"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "distance_cache_originType_originId_destType_destId_mode_key" ON "distance_cache"("originType", "originId", "destType", "destId", "mode");

-- AddForeignKey
ALTER TABLE "mitarbeiter" ADD CONSTRAINT "mitarbeiter_anstellungsartId_fkey" FOREIGN KEY ("anstellungsartId") REFERENCES "anstellungsarten"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mitarbeiter_blockungen" ADD CONSTRAINT "mitarbeiter_blockungen_mitarbeiterId_fkey" FOREIGN KEY ("mitarbeiterId") REFERENCES "mitarbeiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quali_on_patient" ADD CONSTRAINT "quali_on_patient_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patienten"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quali_on_patient" ADD CONSTRAINT "quali_on_patient_qualifikationId_fkey" FOREIGN KEY ("qualifikationId") REFERENCES "qualifikationen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quali_on_mitarbeiter" ADD CONSTRAINT "quali_on_mitarbeiter_mitarbeiterId_fkey" FOREIGN KEY ("mitarbeiterId") REFERENCES "mitarbeiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quali_on_mitarbeiter" ADD CONSTRAINT "quali_on_mitarbeiter_qualifikationId_fkey" FOREIGN KEY ("qualifikationId") REFERENCES "qualifikationen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termin_serien" ADD CONSTRAINT "termin_serien_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patienten"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termine" ADD CONSTRAINT "termine_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patienten"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termine" ADD CONSTRAINT "termine_serieId_fkey" FOREIGN KEY ("serieId") REFERENCES "termin_serien"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termine" ADD CONSTRAINT "termine_mitarbeiterId_fkey" FOREIGN KEY ("mitarbeiterId") REFERENCES "mitarbeiter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termin_mitarbeiter" ADD CONSTRAINT "termin_mitarbeiter_terminId_fkey" FOREIGN KEY ("terminId") REFERENCES "termine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termin_mitarbeiter" ADD CONSTRAINT "termin_mitarbeiter_mitarbeiterId_fkey" FOREIGN KEY ("mitarbeiterId") REFERENCES "mitarbeiter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "termin_history" ADD CONSTRAINT "termin_history_terminId_fkey" FOREIGN KEY ("terminId") REFERENCES "termine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "praeferenzen" ADD CONSTRAINT "praeferenzen_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patienten"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "praeferenzen" ADD CONSTRAINT "praeferenzen_mitarbeiterId_fkey" FOREIGN KEY ("mitarbeiterId") REFERENCES "mitarbeiter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
