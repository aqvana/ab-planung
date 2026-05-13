"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { getRegistryClient } from "@abp/prisma-registry";
import { logAudit } from "@/lib/audit";

/**
 * Team-Administration: Mitglied einladen + Pfleger-Verknüpfung.
 *
 * Smart-Flow:
 *   - Owner/Planer: GlobalUser + Membership, fertig.
 *   - Pfleger: zusätzlich Mitarbeiter-Eintrag in Tenant-DB. Wenn bereits ein
 *     MA mit gleicher E-Mail existiert → automatisch verknüpfen.
 *     Sonst → Owner wird auf /mitarbeiter/neu mit Prefill geleitet, um
 *     Stammdaten (Personalnummer, Adresse, Anstellungsart, Quali) zu ergänzen.
 */

const InviteSchema = z.object({
  email: z.string().email("E-Mail ungültig").transform((s) => s.toLowerCase()),
  vorname: z.string().trim().min(1, "Vorname fehlt"),
  nachname: z.string().trim().min(1, "Nachname fehlt"),
  role: z.enum(["OWNER", "PLANER", "PFLEGER"]),
});

export async function inviteMember(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = InviteSchema.safeParse({
    email: formData.get("email"),
    vorname: formData.get("vorname"),
    nachname: formData.get("nachname"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Ungültige Eingabe";
    redirect(`/team?msg=${encodeURIComponent(msg)}`);
  }
  const data = parsed.data;
  const displayName = `${data.vorname} ${data.nachname}`;
  const registry = getRegistryClient();

  // 1) GlobalUser anlegen oder finden
  let user = await registry.globalUser.findUnique({ where: { email: data.email } });
  if (!user) {
    user = await registry.globalUser.create({
      data: {
        email: data.email,
        displayName,
        status: "INVITED",
      },
    });
  } else if (!user.displayName) {
    // Display-Name nachpflegen wenn fehlt (z.B. Bestands-User wurde via CLI angelegt)
    user = await registry.globalUser.update({
      where: { id: user.id },
      data: { displayName },
    });
  }

  // 2) Membership upsert
  await registry.membership.upsert({
    where: {
      globalUserId_tenantId_role: {
        globalUserId: user.id,
        tenantId: ctx.tenantId,
        role: data.role,
      },
    },
    create: {
      globalUserId: user.id,
      tenantId: ctx.tenantId,
      role: data.role,
    },
    update: {},
  });

  await logAudit({
    action: "USER_INVITED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Membership",
    entityId: user.id,
    metadata: {
      kind: "team-invite",
      email: data.email,
      role: data.role,
      displayName,
    },
  });

  // 3) Bei PFLEGER: Mitarbeiter-Verknüpfung herstellen
  if (data.role === "PFLEGER") {
    const tenantDb = await getTenantDb(ctx.tenantSlug);

    // Stufe 1: exakte E-Mail-Übereinstimmung → automatisch verknüpfen
    const exactEmailMatch = await tenantDb.mitarbeiter.findUnique({
      where: { email: data.email },
    });
    if (exactEmailMatch) {
      if (exactEmailMatch.globalUserId !== user.id) {
        await tenantDb.mitarbeiter.update({
          where: { id: exactEmailMatch.id },
          data: { globalUserId: user.id },
        });
      }
      redirect(
        `/team?msg=${encodeURIComponent(
          `${displayName} eingeladen und mit bestehendem Mitarbeiter-Eintrag verknüpft.`,
        )}`,
      );
    }

    // Stufe 2: Namens-Übereinstimmung (Vorname + Nachname, ohne Beachtung
    // der Groß-/Kleinschreibung) → Owner muss entscheiden, ob er den
    // bestehenden Eintrag verknüpfen oder neu anlegen will.
    const nameMatches = await tenantDb.mitarbeiter.findMany({
      where: {
        vorname: { equals: data.vorname, mode: "insensitive" },
        nachname: { equals: data.nachname, mode: "insensitive" },
      },
      select: {
        id: true,
        vorname: true,
        nachname: true,
        personalnummer: true,
        email: true,
        status: true,
        archived: true,
        globalUserId: true,
      },
      take: 5,
    });

    if (nameMatches.length > 0) {
      // Wahl-Dialog auf /team rendern
      const params = new URLSearchParams({
        confirmNamesMatch: "1",
        vorname: data.vorname,
        nachname: data.nachname,
        email: data.email,
        globalUserId: user.id,
        candidates: nameMatches.map((m) => m.id).join(","),
      });
      redirect(`/team?${params.toString()}`);
    }

    // Stufe 3: Niemand mit dieser E-Mail und niemand mit diesem Namen →
    // direkt zum Mitarbeiter-Anlegen mit Vorbelegung weiterleiten.
    const prefill = new URLSearchParams({
      vorname: data.vorname,
      nachname: data.nachname,
      email: data.email,
      globalUserId: user.id,
      from: "team",
    });
    redirect(`/mitarbeiter/neu?${prefill.toString()}`);
  }

  // Owner/Planer: fertig
  redirect(
    `/team?msg=${encodeURIComponent(`${displayName} als ${data.role} eingeladen.`)}`,
  );
}

// ─── Bestehenden Mitarbeiter mit GlobalUser verknüpfen ─────────────────────
// Wird von der Wahl-Karte auf /team aufgerufen, wenn ein Namens-Treffer
// existiert und der Owner ihn als richtigen Eintrag bestätigt.

const VerknuepfenSchema = z.object({
  mitarbeiterId: z.string().min(1),
  globalUserId: z.string().min(1),
});

export async function verknuepfeMitarbeiter(
  formData: FormData,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const parsed = VerknuepfenSchema.safeParse({
    mitarbeiterId: formData.get("mitarbeiterId"),
    globalUserId: formData.get("globalUserId"),
  });
  if (!parsed.success) {
    redirect(`/team?msg=${encodeURIComponent("Ungültige Auswahl")}`);
  }

  const tenantDb = await getTenantDb(ctx.tenantSlug);
  const ma = await tenantDb.mitarbeiter.findUnique({
    where: { id: parsed.data.mitarbeiterId },
    select: { id: true, vorname: true, nachname: true, globalUserId: true },
  });
  if (!ma) {
    redirect(`/team?msg=${encodeURIComponent("Mitarbeiter nicht gefunden")}`);
  }

  if (ma!.globalUserId && ma!.globalUserId !== parsed.data.globalUserId) {
    redirect(
      `/team?msg=${encodeURIComponent(
        "Dieser Mitarbeiter ist bereits mit einem anderen Konto verknüpft.",
      )}`,
    );
  }

  await tenantDb.mitarbeiter.update({
    where: { id: parsed.data.mitarbeiterId },
    data: { globalUserId: parsed.data.globalUserId },
  });

  await logAudit({
    action: "USER_INVITED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Mitarbeiter",
    entityId: parsed.data.mitarbeiterId,
    metadata: { kind: "team-verknuepft", globalUserId: parsed.data.globalUserId },
  });

  redirect(
    `/team?msg=${encodeURIComponent(
      `${ma!.vorname} ${ma!.nachname} wurde mit dem Anmelde-Konto verknüpft.`,
    )}`,
  );
}

export async function removeTeamMembership(formData: FormData): Promise<void> {
  const ctx = await requireTenantContext(["OWNER"]);
  const membershipId = String(formData.get("id"));
  const registry = getRegistryClient();

  const m = await registry.membership.findUnique({
    where: { id: membershipId },
    include: { globalUser: true },
  });
  if (!m || m.tenantId !== ctx.tenantId) {
    redirect(`/team?msg=${encodeURIComponent("Mitglied nicht gefunden")}`);
  }

  // Owner-Schutz: niemand darf den letzten Owner entfernen
  if (m && m.role === "OWNER") {
    const ownerCount = await registry.membership.count({
      where: { tenantId: ctx.tenantId, role: "OWNER" },
    });
    if (ownerCount <= 1) {
      redirect(
        `/team?msg=${encodeURIComponent("Der letzte Owner kann nicht entfernt werden.")}`,
      );
    }
  }

  await registry.membership.delete({ where: { id: membershipId } });

  // Bei Pfleger: optional Mitarbeiter-Verknüpfung lösen (Mitarbeiter-Eintrag bleibt)
  if (m && m.role === "PFLEGER") {
    const tenantDb = await getTenantDb(ctx.tenantSlug);
    await tenantDb.mitarbeiter.updateMany({
      where: { globalUserId: m.globalUserId },
      data: { globalUserId: null },
    });
  }

  await logAudit({
    action: "USER_REMOVED",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Membership",
    entityId: membershipId,
    metadata: { kind: "team-remove" },
  });

  redirect(`/team?msg=${encodeURIComponent("Mitglied entfernt.")}`);
}
