"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { getRegistryClient } from "@abp/prisma-registry";
import { logAudit } from "@/lib/audit";

// ─── Qualifikationen ──────────────────────────────────────────────────────

const QualiSchema = z.object({
  name: z.string().trim().min(2, "Name zu kurz"),
  rang: z.coerce.number().int().min(1).max(5),
});

export async function createQuali(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = QualiSchema.parse({
    name: formData.get("name"),
    rang: formData.get("rang"),
  });
  const db = await getTenantDb(ctx.tenantSlug);
  await db.qualifikation.create({ data: parsed });
  await logAudit({
    action: "QUALI_CREATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Qualifikation",
    metadata: { kind: "quali-created", name: parsed.name },
  });
  redirect("/settings/qualifikationen?msg=angelegt");
}

const QualiUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2),
  rang: z.coerce.number().int().min(1).max(5),
});

export async function updateQuali(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = QualiUpdateSchema.parse({
    id: formData.get("id"),
    name: formData.get("name"),
    rang: formData.get("rang"),
  });
  const db = await getTenantDb(ctx.tenantSlug);
  await db.qualifikation.update({
    where: { id: parsed.id },
    data: { name: parsed.name, rang: parsed.rang },
  });
  await logAudit({
    action: "QUALI_UPDATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Qualifikation",
    entityId: parsed.id,
    metadata: { kind: "quali-updated" },
  });
  redirect("/settings/qualifikationen?msg=aktualisiert");
}

export async function deleteQuali(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const id = String(formData.get("id"));
  const db = await getTenantDb(ctx.tenantSlug);
  // Check ob noch in Verwendung
  const [patUse, maUse] = await Promise.all([
    db.qualifikationOnPatient.count({ where: { qualifikationId: id } }),
    db.qualifikationOnMitarbeiter.count({ where: { qualifikationId: id } }),
  ]);
  if (patUse + maUse > 0) {
    redirect(
      `/settings/qualifikationen?msg=${encodeURIComponent(
        `Quali wird noch verwendet (${patUse} Patienten, ${maUse} Mitarbeiter)`,
      )}`,
    );
  }
  await db.qualifikation.delete({ where: { id } });
  await logAudit({
    action: "QUALI_DELETED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Qualifikation",
    entityId: id,
    metadata: { kind: "quali-deleted" },
  });
  redirect("/settings/qualifikationen?msg=geloescht");
}

// ─── Anstellungsarten ─────────────────────────────────────────────────────

const AnstellungSchema = z.object({
  code: z.string().trim().regex(/^[A-Z0-9]{2,8}$/, "Code: 2–8 Großbuchstaben/Ziffern"),
  label: z.string().trim().min(2),
  stunden: z.coerce.number().min(1).max(60),
});

export async function createAnstellung(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = AnstellungSchema.parse({
    code: formData.get("code"),
    label: formData.get("label"),
    stunden: formData.get("stunden"),
  });
  const db = await getTenantDb(ctx.tenantSlug);
  const dup = await db.anstellungsart.findUnique({ where: { code: parsed.code } });
  if (dup) {
    redirect(`/settings/anstellungsarten?msg=${encodeURIComponent("Code existiert bereits")}`);
  }
  const a = await db.anstellungsart.create({ data: parsed });
  await logAudit({
    action: "ANSTELLUNG_CREATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Anstellungsart",
    entityId: a.id,
    metadata: { kind: "anstellung-created", code: parsed.code },
  });
  redirect("/settings/anstellungsarten?msg=angelegt");
}

const AnstellungUpdateSchema = AnstellungSchema.extend({ id: z.string().min(1) });

export async function updateAnstellung(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = AnstellungUpdateSchema.parse({
    id: formData.get("id"),
    code: formData.get("code"),
    label: formData.get("label"),
    stunden: formData.get("stunden"),
  });
  const db = await getTenantDb(ctx.tenantSlug);
  await db.anstellungsart.update({
    where: { id: parsed.id },
    data: { code: parsed.code, label: parsed.label, stunden: parsed.stunden },
  });
  await logAudit({
    action: "ANSTELLUNG_UPDATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Anstellungsart",
    entityId: parsed.id,
    metadata: { kind: "anstellung-updated" },
  });
  redirect("/settings/anstellungsarten?msg=aktualisiert");
}

export async function deleteAnstellung(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const id = String(formData.get("id"));
  const db = await getTenantDb(ctx.tenantSlug);
  const inUse = await db.mitarbeiter.count({ where: { anstellungsartId: id } });
  if (inUse > 0) {
    redirect(
      `/settings/anstellungsarten?msg=${encodeURIComponent(
        `Anstellungsart wird von ${inUse} Mitarbeitern verwendet`,
      )}`,
    );
  }
  await db.anstellungsart.delete({ where: { id } });
  await logAudit({
    action: "ANSTELLUNG_DELETED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Anstellungsart",
    entityId: id,
    metadata: { kind: "anstellung-deleted" },
  });
  redirect("/settings/anstellungsarten?msg=geloescht");
}

// ─── ScoringConfig ────────────────────────────────────────────────────────

const ScoringSchema = z.object({
  weightRoute: z.coerce.number().min(0).max(1),
  weightKontinuität: z.coerce.number().min(0).max(1),
  weightAuslastung: z.coerce.number().min(0).max(1),
  weightQualiMatch: z.coerce.number().min(0).max(1),
  weightPräferenz: z.coerce.number().min(0).max(1),
  maxMinutenHomeFirst: z.coerce.number().int().min(5).max(120),
  maxMinutenZwischen: z.coerce.number().int().min(5).max(120),
  maxMinutenLastHome: z.coerce.number().int().min(5).max(120),
  pufferMinuten: z.coerce.number().int().min(0).max(60),
});

export async function updateScoringConfig(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = ScoringSchema.parse({
    weightRoute: formData.get("weightRoute"),
    weightKontinuität: formData.get("weightKontinuitaet"),
    weightAuslastung: formData.get("weightAuslastung"),
    weightQualiMatch: formData.get("weightQualiMatch"),
    weightPräferenz: formData.get("weightPraeferenz"),
    maxMinutenHomeFirst: formData.get("maxMinutenHomeFirst"),
    maxMinutenZwischen: formData.get("maxMinutenZwischen"),
    maxMinutenLastHome: formData.get("maxMinutenLastHome"),
    pufferMinuten: formData.get("pufferMinuten"),
  });

  // Gewichte normalisieren (Summe = 1)
  const sum =
    parsed.weightRoute +
    parsed.weightKontinuität +
    parsed.weightAuslastung +
    parsed.weightQualiMatch +
    parsed.weightPräferenz;
  if (sum <= 0) {
    redirect(`/settings/scoring?msg=${encodeURIComponent("Mindestens ein Gewicht > 0 setzen")}`);
  }
  const norm = (v: number) => v / sum;

  const db = await getTenantDb(ctx.tenantSlug);
  await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: {
      id: "singleton",
      weightRoute: norm(parsed.weightRoute),
      weightKontinuität: norm(parsed.weightKontinuität),
      weightAuslastung: norm(parsed.weightAuslastung),
      weightQualiMatch: norm(parsed.weightQualiMatch),
      weightPräferenz: norm(parsed.weightPräferenz),
      maxMinutenHomeFirst: parsed.maxMinutenHomeFirst,
      maxMinutenZwischen: parsed.maxMinutenZwischen,
      maxMinutenLastHome: parsed.maxMinutenLastHome,
      pufferMinuten: parsed.pufferMinuten,
    },
    update: {
      weightRoute: norm(parsed.weightRoute),
      weightKontinuität: norm(parsed.weightKontinuität),
      weightAuslastung: norm(parsed.weightAuslastung),
      weightQualiMatch: norm(parsed.weightQualiMatch),
      weightPräferenz: norm(parsed.weightPräferenz),
      maxMinutenHomeFirst: parsed.maxMinutenHomeFirst,
      maxMinutenZwischen: parsed.maxMinutenZwischen,
      maxMinutenLastHome: parsed.maxMinutenLastHome,
      pufferMinuten: parsed.pufferMinuten,
    },
  });

  // Alle bestehenden Analyse-Scores invalidieren → werden lazy beim
  // nächsten Anzeigen des Termins neu berechnet. So greift die neue
  // Gewichtung sofort auf Listen-Ampeln.
  await db.termin.updateMany({
    where: {
      status: { in: ["OFFEN", "ENTWURF", "EINGEPLANT"] },
    },
    data: {
      analyseScores: null as never,
      ampelStatus: "NICHT_ANALYSIERT",
    },
  });

  await logAudit({
    action: "SCORING_CONFIG_UPDATED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "ScoringConfig",
    metadata: { kind: "scoring-updated" },
  });

  redirect("/settings/scoring?msg=gespeichert");
}

// ─── Team / Membership ────────────────────────────────────────────────────

const InviteSchema = z.object({
  email: z.string().email("E-Mail ungültig"),
  role: z.enum(["OWNER", "PLANER", "PFLEGER"]),
});

export async function inviteTeamMember(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = InviteSchema.parse({
    email: formData.get("email"),
    role: formData.get("role"),
  });
  const email = parsed.email.toLowerCase();
  const registry = getRegistryClient();

  let user = await registry.globalUser.findUnique({ where: { email } });
  if (!user) {
    user = await registry.globalUser.create({
      data: { email, status: "INVITED" },
    });
  }

  try {
    await registry.membership.upsert({
      where: {
        globalUserId_tenantId_role: {
          globalUserId: user.id,
          tenantId: ctx.tenantId,
          role: parsed.role,
        },
      },
      create: {
        globalUserId: user.id,
        tenantId: ctx.tenantId,
        role: parsed.role,
      },
      update: {},
    });
  } catch (e) {
    redirect(`/settings/team?msg=${encodeURIComponent("Membership-Anlage fehlgeschlagen")}`);
  }

  await logAudit({
    action: "USER_INVITED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Membership",
    entityId: user.id,
    metadata: { kind: "invite", email, role: parsed.role },
  });

  redirect("/settings/team?msg=eingeladen");
}

export async function removeMembership(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const membershipId = String(formData.get("id"));
  const registry = getRegistryClient();

  const m = await registry.membership.findUnique({ where: { id: membershipId } });
  if (!m || m.tenantId !== ctx.tenantId) {
    redirect(`/settings/team?msg=${encodeURIComponent("Nicht gefunden")}`);
  }

  // Owner-Schutz: niemand darf den letzten Owner entfernen
  if (m && m.role === "OWNER") {
    const ownerCount = await registry.membership.count({
      where: { tenantId: ctx.tenantId, role: "OWNER" },
    });
    if (ownerCount <= 1) {
      redirect(
        `/settings/team?msg=${encodeURIComponent("Letzter Owner kann nicht entfernt werden")}`,
      );
    }
  }

  await registry.membership.delete({ where: { id: membershipId } });
  await logAudit({
    action: "USER_REMOVED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Membership",
    entityId: membershipId,
    metadata: {},
  });

  redirect("/settings/team?msg=entfernt");
}
