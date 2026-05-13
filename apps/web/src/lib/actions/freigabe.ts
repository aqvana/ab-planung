"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";
import { notify, findMaGlobalUserId } from "@/lib/notifications";

/**
 * Freigabe-Workflow-Actions für Termine.
 *
 * Workflow:
 *   OFFEN → ENTWURF (durch MA-Zuweisung, eigene Routes)
 *   ENTWURF → EINGEPLANT (freigeben, MA wird benachrichtigt)
 *   ENTWURF/EINGEPLANT → WIEDERVORLAGE (zurück in Planungs-Loop)
 *   ENTWURF/EINGEPLANT → STORNIERT (final abgesagt)
 *
 * Status-Wechsel laufen ausschließlich über diese Actions (Button-getriebene
 * State Machine, kein freies Dropdown).
 */

async function loadTerminOrRedirect(
  terminId: string,
  tenantSlug: string,
  back: string,
) {
  const db = await getTenantDb(tenantSlug);
  const t = await db.termin.findUnique({
    where: { id: terminId },
    select: {
      id: true,
      status: true,
      start: true,
      ende: true,
      dauerMinuten: true,
      mitarbeiterId: true,
      patientId: true,
      mitarbeiter: { select: { email: true, vorname: true, nachname: true } },
      patient: { select: { vorname: true, nachname: true, ort: true } },
    },
  });
  if (!t) redirect(`${back}?msg=termin-nicht-gefunden`);
  return { db, t: t! };
}

function formatTerminInfo(t: {
  start: Date;
  patient: { vorname: string; nachname: string };
}): string {
  const dateStr = t.start.toLocaleString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dateStr} bei ${t.patient.vorname} ${t.patient.nachname}`;
}

// ─── ENTWURF → EINGEPLANT ───────────────────────────────────────────────────

export async function freigebenTermin(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? `/termine/${id}`);
  const { db, t } = await loadTerminOrRedirect(id, ctx.tenantSlug, back);

  if (t.status !== "ENTWURF") {
    redirect(`${back}?msg=nur-entwurf-freigabbar`);
  }
  if (!t.mitarbeiterId) {
    redirect(`${back}?msg=kein-ma-zugewiesen`);
  }

  await db.termin.update({
    where: { id },
    data: {
      status: "EINGEPLANT",
      freigegebenAm: new Date(),
      freigegebenVon: ctx.session.globalUserId,
      // Mit Freigabe sind alle Klärungen geschlossen — wer freigibt sagt
      // explizit: "passt so". Feiertag wird nicht extra cleared, weil der
      // Planer bewusst den Feiertag-Termin freigeben kann.
      klärungsTyp: null,
    },
  });

  // MA per Mail + Inbox informieren
  if (t.mitarbeiter?.email) {
    const recipientId = await findMaGlobalUserId(
      ctx.tenantSlug,
      t.mitarbeiter.email,
    );
    if (recipientId) {
      await notify({
        globalUserIds: [recipientId],
        tenantSlug: ctx.tenantSlug,
        type: "TERMIN_ZUGEWIESEN",
        titel: "Neuer Termin eingeplant",
        text: `Du wurdest für einen Termin eingeplant: ${formatTerminInfo(t)}.`,
        href: "/me/heute",
        payload: { terminId: id },
      });
    }
  }

  await logAudit({
    action: "TERMIN_FREIGEGEBEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: { kind: "termin_freigegeben" },
  });

  revalidatePath("/termine");
  revalidatePath(`/termine/${id}`);
  revalidatePath("/dashboard");
  redirect(`${back}?msg=freigegeben`);
}

// ─── Bulk-Freigabe ──────────────────────────────────────────────────────────

export async function freigebenBulk(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const idsRaw = String(formData.get("ids") ?? "");
  const back = String(formData.get("back") ?? "/termine");
  const ids = idsRaw.split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.length === 0) redirect(`${back}?msg=keine-auswahl`);

  const db = await getTenantDb(ctx.tenantSlug);
  const targets = await db.termin.findMany({
    where: { id: { in: ids }, status: "ENTWURF" },
    select: {
      id: true,
      start: true,
      mitarbeiterId: true,
      mitarbeiter: { select: { email: true } },
      patient: { select: { vorname: true, nachname: true } },
    },
  });

  // Nur Termine mit zugewiesenem MA können freigegeben werden
  const eligible = targets.filter((t) => t.mitarbeiterId);
  if (eligible.length === 0) redirect(`${back}?msg=keine-freigabbar`);

  const now = new Date();
  await db.termin.updateMany({
    where: { id: { in: eligible.map((t) => t.id) }, status: "ENTWURF" },
    data: {
      status: "EINGEPLANT",
      freigegebenAm: now,
      freigegebenVon: ctx.session.globalUserId,
      klärungsTyp: null,
    },
  });

  // Eine zusammengefasste Notif pro MA
  const perMa = new Map<string, number>();
  for (const t of eligible) {
    if (!t.mitarbeiterId) continue;
    perMa.set(t.mitarbeiterId, (perMa.get(t.mitarbeiterId) ?? 0) + 1);
  }
  for (const [maId, count] of perMa) {
    const ma = await db.mitarbeiter.findUnique({
      where: { id: maId },
      select: { email: true },
    });
    if (!ma?.email) continue;
    const recipientId = await findMaGlobalUserId(ctx.tenantSlug, ma.email);
    if (!recipientId) continue;
    await notify({
      globalUserIds: [recipientId],
      tenantSlug: ctx.tenantSlug,
      type: "TERMIN_ZUGEWIESEN",
      titel:
        count === 1
          ? "Neuer Termin eingeplant"
          : `${count} neue Termine eingeplant`,
      text:
        count === 1
          ? "Ein neuer Termin wurde für dich eingeplant."
          : `${count} neue Termine wurden für dich eingeplant.`,
      href: "/me/heute",
      payload: { count },
    });
  }

  await logAudit({
    action: "TERMIN_BULK_FREIGEGEBEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    metadata: { kind: "bulk_freigabe", count: eligible.length },
  });

  revalidatePath("/termine");
  revalidatePath("/dashboard");
  redirect(`${back}?msg=bulk-freigegeben&n=${eligible.length}`);
}

// ─── → WIEDERVORLAGE ─────────────────────────────────────────────────────────

export async function inWiedervorlageGeben(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? `/termine/${id}`);
  const { db, t } = await loadTerminOrRedirect(id, ctx.tenantSlug, back);

  // Erlaubt aus ENTWURF, EINGEPLANT, OFFEN
  if (!["OFFEN", "ENTWURF", "EINGEPLANT"].includes(t.status)) {
    redirect(`${back}?msg=status-nicht-erlaubt`);
  }

  const wasEingeplant = t.status === "EINGEPLANT";

  // Wiedervorlage erhält keine Zuweisung mehr — Planer muss neu zuweisen
  await db.termin.update({
    where: { id },
    data: {
      status: "WIEDERVORLAGE",
      klärungsTyp: "AUSFALL_NEUPLANUNG",
      mitarbeiterId: null,
      freigegebenAm: null,
      freigegebenVon: null,
    },
  });

  // Nur MA benachrichtigen wenn er vorher EINGEPLANT war (er kannte den Termin)
  if (wasEingeplant && t.mitarbeiter?.email) {
    const recipientId = await findMaGlobalUserId(
      ctx.tenantSlug,
      t.mitarbeiter.email,
    );
    if (recipientId) {
      await notify({
        globalUserIds: [recipientId],
        tenantSlug: ctx.tenantSlug,
        type: "TERMIN_VERSCHOBEN",
        titel: "Termin aus deinem Plan genommen",
        text: `Der Termin ${formatTerminInfo(t)} wurde aus deinem Plan genommen und wird neu geplant.`,
        href: "/me/heute",
        payload: { terminId: id },
      });
    }
  }

  await logAudit({
    action: "TERMIN_WIEDERVORLAGE",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: { kind: "termin_wiedervorlage", fromStatus: t.status },
  });

  revalidatePath("/termine");
  revalidatePath(`/termine/${id}`);
  revalidatePath("/dashboard");
  redirect(`${back}?msg=wiedervorlage`);
}

// ─── → STORNIERT ─────────────────────────────────────────────────────────────

export async function stornieren(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? `/termine/${id}`);
  const { db, t } = await loadTerminOrRedirect(id, ctx.tenantSlug, back);

  if (!["OFFEN", "ENTWURF", "EINGEPLANT", "WIEDERVORLAGE"].includes(t.status)) {
    redirect(`${back}?msg=status-nicht-erlaubt`);
  }

  const wasEingeplant = t.status === "EINGEPLANT";

  await db.termin.update({
    where: { id },
    data: { status: "STORNIERT" },
  });

  if (wasEingeplant && t.mitarbeiter?.email) {
    const recipientId = await findMaGlobalUserId(
      ctx.tenantSlug,
      t.mitarbeiter.email,
    );
    if (recipientId) {
      await notify({
        globalUserIds: [recipientId],
        tenantSlug: ctx.tenantSlug,
        type: "TERMIN_STORNIERT",
        titel: "Termin entfällt",
        text: `Der Termin ${formatTerminInfo(t)} wurde abgesagt.`,
        href: "/me/heute",
        payload: { terminId: id },
      });
    }
  }

  await logAudit({
    action: "TERMIN_STORNIERT",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: { kind: "termin_storniert", fromStatus: t.status },
  });

  revalidatePath("/termine");
  revalidatePath(`/termine/${id}`);
  revalidatePath("/dashboard");
  redirect(`${back}?msg=storniert`);
}
