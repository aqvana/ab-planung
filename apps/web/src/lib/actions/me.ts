"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";
import { notify, getPlannersForTenant } from "@/lib/notifications";

/**
 * Pfleger-Aktionen für /me/* Routen.
 *
 * Sicherheit: Nur der zugewiesene MA (Haupt oder Co) ODER ein Owner/Planer
 * darf die Aktion ausführen. Sonst → 403.
 */

const AusfallSchema = z.object({
  grund: z.string().trim().min(3, "Bitte einen Grund (mindestens 3 Zeichen) angeben."),
});

const NotizSchema = z.object({
  notiz: z.string().trim().min(1, "Notiz darf nicht leer sein.").max(2000),
});

async function findMyMaId(
  ctx: Awaited<ReturnType<typeof requireTenantContext>>,
  db: Awaited<ReturnType<typeof getTenantDb>>,
): Promise<string | null> {
  const ma =
    (await db.mitarbeiter.findFirst({
      where: { globalUserId: ctx.session.globalUserId },
    })) ??
    (await db.mitarbeiter.findFirst({ where: { email: ctx.session.email } }));
  return ma?.id ?? null;
}

async function loadTerminWithAccess(
  terminId: string,
  ctx: Awaited<ReturnType<typeof requireTenantContext>>,
  db: Awaited<ReturnType<typeof getTenantDb>>,
): Promise<{
  termin: NonNullable<Awaited<ReturnType<typeof db.termin.findUnique>>>;
  isOwner: boolean;
  isAssignedMa: boolean;
}> {
  const isOwner = ctx.role === "OWNER" || ctx.role === "PLANER";
  const myMaId = await findMyMaId(ctx, db);
  const t = await db.termin.findUnique({
    where: { id: terminId },
    include: {
      coMitarbeiter: true,
    },
  });
  if (!t) redirect("/me/heute?msg=termin-nicht-gefunden");
  const isAssignedMa =
    !!myMaId &&
    (t!.mitarbeiterId === myMaId ||
      t!.coMitarbeiter.some((c) => c.mitarbeiterId === myMaId));
  if (!isOwner && !isAssignedMa) {
    redirect("/me/heute?msg=nicht-berechtigt");
  }
  return { termin: t!, isOwner, isAssignedMa };
}

const RUECKWIRKUNG_TAGE_MS = 30 * 24 * 60 * 60 * 1000;

export async function meldeAusfall(
  terminId: string,
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext();
  const db = await getTenantDb(ctx.tenantSlug);
  await loadTerminWithAccess(terminId, ctx, db);

  const parsed = AusfallSchema.safeParse({ grund: formData.get("grund") });
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Ungültige Eingabe";
    redirect(`/me/termin/${terminId}/ausfall?msg=${encodeURIComponent(msg)}`);
  }

  const grund = parsed.data.grund;
  const t = await db.termin.findUnique({ where: { id: terminId } });
  if (!t) redirect("/me/heute?msg=termin-nicht-gefunden");

  // Status-Check: Ausfall darf gemeldet werden bei EINGEPLANT (klassischer Fall)
  // ODER nachträglich bei DURCHGEFUEHRT (Pfleger korrigiert Cron-Automatik
  // oder eigene frühere Bestätigung). 30-Tage-Limit für Korrektur.
  const tStatus = t!.status;
  const tAlterMs = Date.now() - t!.start.getTime();
  const istInnerhalbRueckwirkung = tAlterMs <= RUECKWIRKUNG_TAGE_MS;

  if (tStatus !== "EINGEPLANT" && tStatus !== "DURCHGEFUEHRT") {
    redirect(`/me/heute?msg=ausfall-nicht-moeglich`);
  }
  if (tStatus === "DURCHGEFUEHRT" && !istInnerhalbRueckwirkung) {
    redirect(`/me/heute?msg=zu-alt-fuer-korrektur`);
  }

  // Status auf AUSFALL setzen, Grund speichern
  await db.termin.update({
    where: { id: terminId },
    data: {
      status: "AUSFALL",
      ausfallGrund: grund,
    },
  });

  // Folge-Termin (WIEDERVORLAGE) NUR wenn der ausgefallene Termin in der
  // Zukunft lag — bei nachträglicher Korrektur eines vergangenen DURCHGEFUEHRT-
  // Termins macht es keinen Sinn, einen "Folgetag-Termin" in der noch-weiter-
  // zurückliegenden Vergangenheit zu erzeugen.
  const istZukunftig = t!.start.getTime() > Date.now();
  if (istZukunftig) {
    const followUpDate = nextWeekday(new Date(t!.start));
    followUpDate.setHours(t!.start.getHours(), t!.start.getMinutes(), 0, 0);
    const followUpEnd = new Date(
      followUpDate.getTime() + t!.dauerMinuten * 60_000,
    );
    await db.termin.create({
      data: {
        patientId: t!.patientId,
        serieId: t!.serieId,
        mitarbeiterId: null,
        start: followUpDate,
        ende: followUpEnd,
        dauerMinuten: t!.dauerMinuten,
        status: "WIEDERVORLAGE",
        klärungsTyp: "AUSFALL_NEUPLANUNG",
        ampelStatus: "NICHT_ANALYSIERT",
      },
    });
  }

  const istRueckwirkend = tStatus === "DURCHGEFUEHRT" || !istZukunftig;
  await logAudit({
    action: "TERMIN_AUSFALL_GEMELDET",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: terminId,
    metadata: {
      type: "TERMIN_AUSFALL_GEMELDET",
      grund,
      fromStatus: tStatus,
      rueckwirkend: istRueckwirkend,
    },
  });

  // Notification an alle Planer + Owner des Tenants
  const patientName = await db.patient
    .findUnique({ where: { id: t!.patientId }, select: { vorname: true, nachname: true } })
    .then((p) => (p ? `${p.vorname} ${p.nachname}` : "Patient"));
  const planners = await getPlannersForTenant(ctx.tenantId);
  const titel = istRueckwirkend
    ? `Nachtraeglich Ausfall: ${patientName}`
    : `Ausfall: ${patientName}`;
  await notify({
    globalUserIds: planners,
    tenantSlug: ctx.tenantSlug,
    type: "TERMIN_AUSFALL_GEMELDET",
    titel,
    text: `${t!.start.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · Grund: ${grund.slice(0, 80)}${istRueckwirkend ? " · nachtraeglich korrigiert" : ""}`,
    href: `/termine/${terminId}`,
    payload: { terminId, patientName, grund, rueckwirkend: istRueckwirkend },
  });

  redirect("/me/heute?msg=ausfall-gemeldet");
}

export async function speicherePflegerNotiz(
  terminId: string,
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext();
  const db = await getTenantDb(ctx.tenantSlug);
  await loadTerminWithAccess(terminId, ctx, db);

  // 30-Tage-Limit für nachträgliche Notizen (server-seitig absichern)
  const t = await db.termin.findUnique({
    where: { id: terminId },
    select: { start: true },
  });
  if (t && Date.now() - t.start.getTime() > RUECKWIRKUNG_TAGE_MS) {
    redirect("/me/heute?msg=zu-alt-fuer-korrektur");
  }

  const parsed = NotizSchema.safeParse({ notiz: formData.get("notiz") });
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Ungültige Eingabe";
    redirect(`/me/termin/${terminId}/notiz?msg=${encodeURIComponent(msg)}`);
  }

  await db.termin.update({
    where: { id: terminId },
    data: {
      pflegerNotiz: parsed.data.notiz,
    },
  });

  await logAudit({
    action: "TERMIN_NOTIZ_HINZUGEFUEGT",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: terminId,
    metadata: {
      type: "PFLEGER_NOTIZ_GESPEICHERT",
      length: parsed.data.notiz.length,
    },
  });

  redirect("/me/heute?msg=notiz-gespeichert");
}

function nextWeekday(d: Date): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + 1);
  while (r.getDay() === 0 || r.getDay() === 6) {
    r.setDate(r.getDate() + 1);
  }
  r.setHours(0, 0, 0, 0);
  return r;
}
