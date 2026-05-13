import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
} from "node:crypto";

const ALGO = "aes-256-gcm";

/** Erwartet ENCRYPTION_KEY als 64-hex-char String (32 Byte). */
export function loadKey(envValue: string | undefined): Buffer {
  if (!envValue || envValue.length !== 64) {
    throw new Error("ENCRYPTION_KEY must be 64-char hex (32 bytes)");
  }
  return Buffer.from(envValue, "hex");
}

/** Liefert iv(12) + tag(16) + ciphertext. Layout-stabil zum Speichern als Bytes. */
export function encrypt(plaintext: string, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]);
}

export function decrypt(blob: Buffer, key: Buffer): string {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const ct = blob.subarray(28);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}

/** sha256-hex von value */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Token-Generator: cryptographically random, base32-style URL-safe. */
export function randomToken(bytes: number = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Recovery-Key-Format: `abp_rk_<26 alnum>` (>130 bits). */
export function generateRecoveryKey(): string {
  // 20 Byte = 160 bits Entropie. Base64url ergibt ~27 alnum chars; slice auf 26.
  let s = "";
  while (s.length < 26) {
    s += randomBytes(20).toString("base64url").replace(/[^A-Za-z0-9]/g, "");
  }
  return `abp_rk_${s.slice(0, 26)}`;
}

/** API-Key-Format: `abp_<env>_<26 base32>` */
export function generateApiKey(env: "live" | "test" = "live"): string {
  const buf = randomBytes(24);
  return `abp_${env}_${buf.toString("base64url").replace(/[^A-Za-z0-9]/g, "").slice(0, 32)}`;
}

/** Setup-/Reset-Token: 32 Byte URL-safe */
export function generateSetupToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Konstantzeit-Vergleich für Tokens (DB-Hash vs. eingehend). */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Scrypt für Setup-Token-Hash-Storage (schneller als Argon2id; Tokens sind ohnehin hochentropisch). */
export function hashSetupToken(token: string): string {
  return scryptSync(token, "abp-setup-salt-v1", 32).toString("hex");
}
