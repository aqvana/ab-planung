/**
 * Tenant-DB-Resolver. Liest verschlüsselten DB-URL aus Registry,
 * cached Prisma-Client pro Tenant-Slug.
 */
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantClient, type PrismaClient as TenantClient } from "@abp/prisma-tenant";
import { loadKey, decrypt } from "@abp/core";
import { env } from "./env";

let _key: Buffer | undefined;
function key(): Buffer {
  if (!_key) _key = loadKey(env().ENCRYPTION_KEY);
  return _key;
}

export async function getTenantDb(slug: string): Promise<TenantClient> {
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug } });
  if (!tenant) throw new Error(`Unknown tenant slug: ${slug}`);
  if (tenant.status !== "AKTIV") throw new Error(`Tenant ${slug} is not active`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key());
  return getTenantClient(slug, dbUrl);
}
