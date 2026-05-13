"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";

/**
 * Archivierungs-Actions für Patient, Mitarbeiter und Termin.
 *
 * Archivierte Records bleiben in der DB (10-Jahre-Aufbewahrungspflicht),
 * werden aber aus allen Standard-Listen ausgeblendet. Restore via
 * Settings → Archiv.
 *
 * Wir setzen `archived = true` + `archivedAt = now()`. Beim Restore
 * `archived = false` + `archivedAt = null`.
 */

type Entity = "patient" | "mitarbeiter" | "termin";

async function setArchivedFlag(
  entity: Entity,
  id: string,
  archived: boolean,
): Promise<void> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const db = await getTenantDb(ctx.tenantSlug);
  const archivedAt = archived ? new Date() : null;

  if (entity === "patient") {
    await db.patient.update({
      where: { id },
      data: { archived, archivedAt },
    });
  } else if (entity === "mitarbeiter") {
    await db.mitarbeiter.update({
      where: { id },
      data: { archived, archivedAt },
    });
  } else {
    await db.termin.update({
      where: { id },
      data: { archived, archivedAt },
    });
  }

  const archiveAction =
    entity === "patient"
      ? (archived ? "PATIENT_ARCHIVED" : "PATIENT_UNARCHIVED")
      : entity === "mitarbeiter"
        ? (archived ? "MITARBEITER_ARCHIVED" : "MITARBEITER_UNARCHIVED")
        : (archived ? "TERMIN_ARCHIVIERT" : "TERMIN_UNARCHIVIERT");
  await logAudit({
    action: archiveAction as
      | "PATIENT_ARCHIVED"
      | "PATIENT_UNARCHIVED"
      | "MITARBEITER_ARCHIVED"
      | "MITARBEITER_UNARCHIVED"
      | "TERMIN_ARCHIVIERT"
      | "TERMIN_UNARCHIVIERT",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType:
      entity === "patient"
        ? "Patient"
        : entity === "mitarbeiter"
          ? "Mitarbeiter"
          : "Termin",
    entityId: id,
    metadata: { kind: archived ? "archived" : "unarchived" },
  });
}

export async function archivePatient(formData: FormData): Promise<void> {
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? "/patienten");
  await setArchivedFlag("patient", id, true);
  revalidatePath("/patienten");
  revalidatePath(`/patienten/${id}`);
  revalidatePath("/settings/archiv");
  redirect(`${back}?msg=archiviert`);
}

export async function unarchivePatient(formData: FormData): Promise<void> {
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? "/settings/archiv");
  await setArchivedFlag("patient", id, false);
  revalidatePath("/patienten");
  revalidatePath(`/patienten/${id}`);
  revalidatePath("/settings/archiv");
  redirect(`${back}?msg=wiederhergestellt`);
}

export async function archiveMitarbeiter(formData: FormData): Promise<void> {
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? "/mitarbeiter");
  await setArchivedFlag("mitarbeiter", id, true);
  revalidatePath("/mitarbeiter");
  revalidatePath(`/mitarbeiter/${id}`);
  revalidatePath("/settings/archiv");
  redirect(`${back}?msg=archiviert`);
}

export async function unarchiveMitarbeiter(formData: FormData): Promise<void> {
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? "/settings/archiv");
  await setArchivedFlag("mitarbeiter", id, false);
  revalidatePath("/mitarbeiter");
  revalidatePath(`/mitarbeiter/${id}`);
  revalidatePath("/settings/archiv");
  redirect(`${back}?msg=wiederhergestellt`);
}

export async function archiveTermin(formData: FormData): Promise<void> {
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? "/termine");
  await setArchivedFlag("termin", id, true);
  revalidatePath("/termine");
  revalidatePath(`/termine/${id}`);
  revalidatePath("/settings/archiv");
  redirect(`${back}?msg=archiviert`);
}

export async function unarchiveTermin(formData: FormData): Promise<void> {
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? "/settings/archiv");
  await setArchivedFlag("termin", id, false);
  revalidatePath("/termine");
  revalidatePath(`/termine/${id}`);
  revalidatePath("/settings/archiv");
  redirect(`${back}?msg=wiederhergestellt`);
}
