import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import {
  encrypt,
  decrypt,
  loadKey,
  generateRecoveryKey,
  generateApiKey,
  sha256,
  constantTimeEqual,
} from "../crypto";

describe("crypto roundtrip", () => {
  const key = loadKey(randomBytes(32).toString("hex"));

  it("encrypt → decrypt roundtrips plaintext", () => {
    const ct = encrypt("hello world", key);
    expect(decrypt(ct, key)).toBe("hello world");
  });

  it("ciphertext differs each call (random IV)", () => {
    const a = encrypt("same", key);
    const b = encrypt("same", key);
    expect(a.equals(b)).toBe(false);
  });

  it("decrypt with wrong key throws", () => {
    const ct = encrypt("secret", key);
    const wrong = loadKey(randomBytes(32).toString("hex"));
    expect(() => decrypt(ct, wrong)).toThrow();
  });

  it("loadKey rejects bad length", () => {
    expect(() => loadKey("short")).toThrow();
    expect(() => loadKey(undefined)).toThrow();
  });
});

describe("token generators", () => {
  it("recovery key has correct prefix and length", () => {
    const k = generateRecoveryKey();
    expect(k).toMatch(/^abp_rk_[A-Za-z0-9]{26}$/);
  });

  it("api key has correct prefix", () => {
    const k = generateApiKey("live");
    expect(k).toMatch(/^abp_live_/);
  });

  it("sha256 is deterministic", () => {
    expect(sha256("hello")).toBe(sha256("hello"));
    expect(sha256("hello")).not.toBe(sha256("world"));
  });

  it("constantTimeEqual matches strings", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});
