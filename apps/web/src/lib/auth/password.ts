import argon2 from "argon2";

const OPTIONS = {
  type: argon2.argon2id,
  timeCost: 3,
  memoryCost: 1 << 16, // 64 MB
  parallelism: 1,
  hashLength: 32,
} as const;

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, OPTIONS);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}
