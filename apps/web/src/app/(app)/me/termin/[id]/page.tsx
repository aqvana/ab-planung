import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { loadKey, decrypt } from "@abp/core";
import { env } from "@/lib/env";
import {
  PflegerTerminCard,
  type PflegerTermin,
} from "@/components/PflegerTerminCard/PflegerTerminCard";

export const dynamic = "force-dynamic";

export default async function PflegerTerminDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantContext();
  const db = await getTenantDb(ctx.tenantSlug);

  // Pfleger-Profil ermitteln
  const ma =
    (await db.mitarbeiter.findFirst({
      where: { globalUserId: ctx.session.globalUserId },
    })) ??
    (await db.mitarbeiter.findFirst({ where: { email: ctx.session.email } }));

  if (!ma) {
    return (
      <PageScaffold title="Termin" description="">
        <div className="warn-card text-sm">
          Kein Mitarbeiter-Profil in diesem Standort gefunden.
        </div>
      </PageScaffold>
    );
  }

  const t = await db.termin.findUnique({
    where: { id },
    include: {
      patient: {
        include: { benötigteQualis: { include: { qualifikation: true } } },
      },
      coMitarbeiter: {
        include: {
          mitarbeiter: { select: { vorname: true, nachname: true } },
        },
      },
    },
  });

  if (!t) notFound();

  // Zugriffs-Check: Pfleger darf nur eigene Termine sehen
  const isOwner = ctx.role === "OWNER" || ctx.role === "PLANER";
  const isMyTermin =
    t!.mitarbeiterId === ma.id ||
    t!.coMitarbeiter.some((c) => c.mitarbeiterId === ma.id);

  if (!isOwner && !isMyTermin) {
    return (
      <PageScaffold title="Termin" description="">
        <div className="warn-card text-sm">
          Du bist für diesen Termin nicht berechtigt.
        </div>
      </PageScaffold>
    );
  }

  // Pfleger sieht nur freigegebene Termine
  if (
    !isOwner &&
    !["EINGEPLANT", "DURCHGEFUEHRT", "AUSFALL"].includes(t!.status)
  ) {
    return (
      <PageScaffold title="Termin" description="">
        <div className="info-card text-sm">
          Dieser Termin ist noch in Planung und für dich noch nicht sichtbar.
        </div>
      </PageScaffold>
    );
  }

  const key = loadKey(env().ENCRYPTION_KEY);

  const mapped: PflegerTermin = {
    id: t!.id,
    start: t!.start,
    ende: t!.ende,
    dauerMinuten: t!.dauerMinuten,
    wegzeitStart: t!.wegzeitStart,
    status: t!.status,
    pflegerNotiz: t!.pflegerNotiz,
    ausfallGrund: t!.ausfallGrund,
    patient: {
      vorname: t!.patient.vorname,
      nachname: t!.patient.nachname,
      strasse: t!.patient.strasse,
      plz: t!.patient.plz,
      ort: t!.patient.ort,
      pflegegrad: t!.patient.pflegegrad,
      besonderheiten: t!.patient.besonderheiten,
      benötigteQualis: t!.patient.benötigteQualis,
    },
    telefon: t!.patient.telefonEnc
      ? decrypt(Buffer.from(t!.patient.telefonEnc), key)
      : null,
    coMitarbeiter: t!.coMitarbeiter
      .filter((c) => c.mitarbeiterId !== ma.id)
      .map((c) => c.mitarbeiter),
  };

  const datumLabel = t!.start.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <PageScaffold
      title="Termin-Details"
      description={datumLabel}
      actions={
        <Link href="/me/heute" className="btn-secondary btn-sm">
          ← Zurück zum Tagesplan
        </Link>
      }
    >
      <div style={{ maxWidth: 640 }}>
        <PflegerTerminCard termin={mapped} variant="full" />
      </div>
    </PageScaffold>
  );
}
