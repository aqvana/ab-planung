/**
 * Sichere Token-Erzeugung + Hashing für Setup-/Reset-Links.
 *
 * Pattern:
 *  - Plain-Token (32 Byte hex) wird in URL eingebaut + an User geschickt
 *  - In der DB liegt nur der scrypt-Hash → Datenbankzugriff allein gibt
 *    keinen Login-Zugriff
 *  - Validierung: hashen + vergleichen
 */

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 16384; // Performance-OK, ausreichend stark für single-use Tokens
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
const SALT = Buffer.from("abp-token-v1");

export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  const buf = scryptSync(token, SALT, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return buf.toString("hex");
}

export function verifyToken(token: string, hash: string): boolean {
  const expected = hashToken(token);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Erzeugt einen menschenlesbaren Recovery-Key aus 12 BIP39-Wörtern.
 * Format: "apfel berg sonne ..." — leicht zu notieren + schwer zu vertippen.
 */
export async function generateRecoveryKey(): Promise<{
  plain: string;
  hint: string;
}> {
  const bip39 = await import("bip39");
  // 128 Bit Entropie → 12 Wörter
  const mnemonic = bip39.generateMnemonic(128, undefined, bip39.wordlists.english);
  return {
    plain: mnemonic,
    hint: mnemonic.split(" ").slice(0, 1).join(" "),
  };
}
