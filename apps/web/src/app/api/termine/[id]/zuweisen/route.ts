import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";
import { updateTerminWegzeiten } from "@/lib/geo/update-wegzeiten";

export const dynamic = "force-dynamic";

const Schema = z.object({
  mitarbeiterId: z.string().min(1),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const form = await req.formData();
  const parsed = Schema.safeParse({ mitarbeiterId: form.get("mitarbeiterId") });
  if (!parsed.success) {
    return NextResponse.redirect(new URL(`/termine/${id}?msg=invalid`, req.url), {
      status: 303,
    });
  }

  const db = await getTenantDb(ctx.tenantSlug);
  const [t, m] = await Promise.all([
    db.termin.findUnique({ where: { id }, include: { patient: true } }),
    db.mitarbeiter.findUnique({ where: { id: parsed.data.mitarbeiterId } }),
  ]);
  if (!t || !m) {
    return NextResponse.redirect(new URL(`/termine/${id}?msg=not-found`, req.url), {
      status: 303,
    });
  }

  const prev = {
    mitarbeiterId: t.mitarbeiterId,
    status: t.status,
    wegzeitStart: t.wegzeitStart,
  };
  // Wenn MA zugewiesen wird, sind alle planerischen Klärungs-Gründe behoben:
  //   NEU_ANGELEGT_KEIN_MA → MA jetzt da
  //   AUSFALL_NEUPLANUNG  → MA jetzt da, Wiedervorlage geklärt
  //   MA_BLOCKIERT        → neuer MA gewählt
  //   PATIENT_STATUS_CHANGE → Planer hat aktiv reagiert
  //   UEBERLAST           → Planer hat aktiv umverteilt
  // FEIERTAG bleibt — den Tag-Konflikt muss der Planer separat per Verschieben lösen.
  await db.termin.update({
    where: { id },
    data: {
      mitarbeiterId: m.id,
      status: "ENTWURF",
      zuweisungsTyp: "MANUELL",
      klärungsTyp: t.klärungsTyp === "FEIERTAG" ? "FEIERTAG" : null,
    },
  });

  // Echte Wegzeiten via OSRM mit Cache schreiben
  const { wegzeitStart } = await updateTerminWegzeiten({
    tenantSlug: ctx.tenantSlug,
    terminId: id,
  });
  await db.terminHistory.create({
    data: {
      terminId: id,
      globalUserId: ctx.session.globalUserId,
      diff: {
        mitarbeiterId: { from: prev.mitarbeiterId, to: m.id },
        status: { from: prev.status, to: "ENTWURF" },
        wegzeitStart: { from: prev.wegzeitStart, to: wegzeitStart },
      },
    },
  });
  await logAudit({
    action: "TERMIN_ZUGEWIESEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: {
      kind: "termin-zugewiesen",
      mitarbeiterId: m.id,
      mitarbeiterName: `${m.vorname} ${m.nachname}`,
      wegzeitMinuten: wegzeitStart,
    },
  });

  return NextResponse.redirect(new URL(`/termine/${id}?msg=zugewiesen`, req.url), {
    status: 303,
  });
}
