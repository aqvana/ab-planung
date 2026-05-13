/**
 * TOTP-Helper (Time-based One-Time Password) für 2FA.
 * Nutzt `otpauth` v9 — RFC 6238 mit 6-stelligen Codes, 30-Sekunden-Schritten.
 *
 * Backup-Codes sind 10× 8-stellige alphanumerische Codes; einzeln verbraucht
 * (in DB als JSON-Array von Hashes gespeichert).
 */
import { TOTP, Secret } from "otpauth";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const ISSUER = "ab-planung";

export function generateTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpUri(secret: string, email: string): string {
  const totp = new TOTP({
    issuer: ISSUER,
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
  return totp.toString();
}

export function verifyTotp(secret: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const totp = new TOTP({
    issuer: ISSUER,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
  // Window=1 → akzeptiert +/- eine Periode (30s) für Uhrenabweichung
  const delta = totp.validate({ token: code, window: 1 });
  return delta !== null;
}

// ─── Backup-Codes ─────────────────────────────────────────────────────────

const BACKUP_CODE_COUNT = 10;
const SALT = Buffer.from("abp-backup-v1");

export function generateBackupCodes(): string[] {
  const codes: string[] = [];
  // 8-stellige Codes mit ABCDEFGHJKMNPQRSTUVWXYZ23456789 (keine 0/O/1/I)
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
    let code = "";
    const bytes = randomBytes(8);
    for (let j = 0; j < 8; j++) {
      code += alphabet[bytes[j]! % alphabet.length];
    }
    codes.push(`${code.slice(0, 4)}-${code.slice(4)}`);
  }
  return codes;
}

export function hashBackupCode(code: string): string {
  const normalized = code.replace(/[-\s]/g, "").toUpperCase();
  return scryptSync(normalized, SALT, 32, { N: 16384, r: 8, p: 1 }).toString("hex");
}

export function verifyBackupCode(code: string, hashes: string[]): {
  ok: boolean;
  remainingHashes: string[];
} {
  const candidate = hashBackupCode(code);
  const cand = Buffer.from(candidate, "hex");
  const remaining: string[] = [];
  let matched = false;
  for (const h of hashes) {
    const b = Buffer.from(h, "hex");
    if (!matched && b.length === cand.length && timingSafeEqual(cand, b)) {
      matched = true;
      continue; // einmal-verbrauchen
    }
    remaining.push(h);
  }
  return { ok: matched, remainingHashes: remaining };
}
