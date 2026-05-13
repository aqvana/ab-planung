import { getRegistryClient, AuditAction } from "@abp/prisma-registry";
import type { Prisma } from "@abp/prisma-registry";

export type AuditInput = {
  action: AuditAction;
  globalUserId?: string | null;
  tenantId?: string | null;
  entityType?: string;
  entityId?: string;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Prisma.InputJsonValue;
};

const SENSITIVE_KEYS = [
  "password",
  "passwordhash",
  "token",
  "tokenhash",
  "recovery",
  "totp",
  "secret",
  "encryption_key",
  "jwt_secret",
];

function maskBody(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(maskBody);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    const low = k.toLowerCase();
    if (SENSITIVE_KEYS.some((s) => low.includes(s))) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = maskBody(v);
    }
  }
  return out;
}

export async function logAudit(input: AuditInput): Promise<void> {
  const db = getRegistryClient();
  await db.auditLog.create({
    data: {
      action: input.action,
      globalUserId: input.globalUserId ?? null,
      tenantId: input.tenantId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      metadata: (maskBody(input.metadata ?? {}) as Prisma.InputJsonValue) ?? {},
    },
  });
}
